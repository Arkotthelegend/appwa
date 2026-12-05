import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule, configureApp } from '../src/app';
import { FirebaseAuth } from '../src/auth';
import { ENV, loadEnvironment } from '../src/config';
import { Database } from '../src/database';
import { LearningClock } from '../src/learning-clock';

describe.skipIf(process.env.RUN_DB_TESTS !== '1')('scheduled competition with PostgreSQL', () => {
  const date = '2028-05-10';
  const project = 'scheduled-competition-fixture';
  const author = randomUUID();
  const reviewer = randomUUID();
  const capacity = process.env.RUN_COMPETITION_LOAD === '1' ? 250 : 8;
  const learners = Array.from({ length: capacity }, () => randomUUID());
  const overflow = randomUUID();
  const auth = (id: string) => ['Authorization', 'Bearer fixture.' + id + '.signature'] as const;
  let now = new Date(date + 'T17:00:00+06:30');
  let app: INestApplication;
  let db: Database;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    vi.stubEnv('FIREBASE_PROJECT_ID', project);
    vi.stubEnv('FIREBASE_API_KEY', 'scheduled_competition_fixture_key');
    const config = { ...loadEnvironment(), MEMBERSHIP_POLICY_ENABLED: true };
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV).useValue(config)
      .overrideProvider(FirebaseAuth).useValue({ verify: async (token: string) => ({ uid: token.split('.')[1] }) })
      .overrideProvider(LearningClock).useValue({ now: async () => now })
      .compile();
    app = module.createNestApplication();
    configureApp(app, config);
    await app.listen(0, '127.0.0.1');
    db = app.get(Database);
    await db.appUser.createMany({ data: [author, reviewer, ...learners, overflow].map((id) =>
      ({ id, firebaseProjectId: project, firebaseUid: id })) });
    await db.userRole.createMany({ data: [author, reviewer].map(userId => ({ userId, roleCode: 'SUPER_ADMIN' })) });
  }, 30_000);
  afterAll(async () => {
    vi.unstubAllEnvs();
    await app?.close();
  });

  it('imports ranked drafts, enforces the window, and handles a full capacity burst', async () => {
    const base = '/v1/admin/competitions';
    const name = 'Schedule fixture ' + randomUUID();
    const { body: subject } = await api().post('/v1/admin/subjects').set(...auth(author)).send({ name }).expect(201);
    const { body: topic } = await api().post('/v1/admin/subjects/' + subject.id + '/topics')
      .set(...auth(author)).send({ name: 'Schedule topic' }).expect(201);
    const questions = Array.from({ length: 20 }, (_, i) => ({
      topicId: topic.id, prompt: 'Window question ' + i + ' ' + name,
      explanation: 'First option is correct.',
      options: [{ text: 'First', isCorrect: true }, { text: 'Second', isCorrect: false }],
    }));
    await api().post(base + '/import-questions').set(...auth(overflow)).send({ questions }).expect(403);
    await api().post(base + '/import-questions').set(...auth(author))
      .send({ questions: [...questions.slice(0, 1), { ...questions[1], topicId: randomUUID() }] }).expect(400);
    expect(await db.question.count({ where: { topicId: topic.id } })).toBe(0);
    await api().post(base + '/import-questions').set(...auth(author)).send({ questions }).expect(201, { created: 20, skipped: 0 });
    await api().post(base + '/import-questions').set(...auth(author)).send({ questions }).expect(201, { created: 0, skipped: 20 });
    const candidates = () => api().get(base + '/candidates').set(...auth(author)).query({ subjectId: subject.id }).expect(200);
    expect((await candidates()).body).toEqual([]);
    const drafts = await db.questionRevision.findMany({ where: { topicId: topic.id }, select: { questionId: true, version: true } });
    for (const [actor, action] of [[author, 'batch-submit'], [reviewer, 'batch-approve'], [reviewer, 'batch-publish']] as const) {
      const revisions = await db.questionRevision.findMany({ where: { headOf: { is: { topicId: topic.id } } },
        select: { questionId: true, version: true } });
      expect(revisions).toHaveLength(drafts.length);
      await api().post('/v1/admin/questions/' + action).set(...auth(actor)).send({ items: revisions }).expect(201);
    }
    const { body: published } = await candidates();
    expect(published).toHaveLength(20);
    const results = await api().get(base + '/candidates').set(...auth(author)).query({ subjectId: subject.id, q: 'QUESTION 19' }).expect(200);
    expect(results.body).toHaveLength(1);
    const { body: season } = await api().post(base + '/seasons').set(...auth(author))
      .send({ name, startDay: '2028-05-01', endDayExclusive: '2028-06-01' }).expect(201);
    const template = { title: name, day: date, subjectId: subject.id, seasonId: season.id,
      revisionIds: published.map((item: { id: string }) => item.id), durationMinutes: 60, capacity };
    await api().post(base).set(...auth(author)).send({ ...template, window: { opens: '19:00', closes: '18:00' } }).expect(400);
    const { body: event } = await api().post(base).set(...auth(author))
      .send({ ...template, window: { opens: '18:00', closes: '19:00' } }).expect(201);
    expect(event).toMatchObject({ format: 'SCHEDULED_WINDOW', startsAt: date + 'T11:30:00.000Z', endsAt: date + 'T12:30:00.000Z' });
    await api().post(base + '/' + event.id + '/publish').set(...auth(author)).expect(201);
    const daily = (await api().post(base).set(...auth(author)).send(template).expect(201)).body;
    await api().post(base + '/' + daily.id + '/publish').set(...auth(author)).expect(409);
    const eventPath = '/v1/competitions/' + event.id;
    await api().post(eventPath + '/enter').set(...auth(overflow)).expect(409);
    await db.dailyQuestionAllowance.create({ data: { userId: learners[0]!, day: new Date(date), used: 10 } });
    now = new Date(date + 'T18:59:30+06:30');

    async function burst<T>(label: string, work: (user: string, index: number) => PromiseLike<T>) {
      const overall = performance.now();
      const elapsed: number[] = [];
      const responses: PromiseSettledResult<T>[] = new Array(learners.length);
      let cursor = 0;
      const concurrency = Math.min(learners.length, 100);
      await Promise.all(Array.from({ length: concurrency }, async () => {
        while (cursor < learners.length) {
          const index = cursor++;
          const start = performance.now();
          try {
            responses[index] = { status: 'fulfilled', value: await work(learners[index]!, index) };
          } catch (reason) {
            responses[index] = { status: 'rejected', reason };
          }
          elapsed.push(performance.now() - start);
        }
      }));
      elapsed.sort((a, b) => a - b);
      const failures = responses.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
      expect(failures, label + ' failed requests: ' + failures.slice(0, 3).map((item) => String(item.reason)).join('; '))
        .toHaveLength(0);
      if (process.env.RUN_COMPETITION_LOAD === '1') console.info(label, {
        users: learners.length, p95Ms: Math.round(elapsed[Math.ceil(0.95 * learners.length) - 1]!),
        elapsedMs: Math.round(performance.now() - overall),
      });
      return responses.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
    }

    const entered = await burst('Enter 20-question exam', user => api().post(eventPath + '/enter').set(...auth(user)).expect(201));
    const runs = entered.map(response => response.body);
    expect(runs[0]).toMatchObject({ deadline: event.endsAt, competitionEventId: event.id });
    expect(runs[0].items).toHaveLength(20);
    expect(new Set(runs.map(run => run.id)).size).toBe(capacity);
    expect((await db.dailyQuestionAllowance.findFirstOrThrow({ where: { userId: learners[0]! } })).used).toBe(10);
    await api().post(eventPath + '/enter').set(...auth(overflow)).expect(409);
    await api().post(eventPath + '/enter').set(...auth(learners[0]!)).expect(201).expect(({ body }) => expect(body.id).toBe(runs[0].id));
    await api().get(eventPath).set(...auth(learners[0]!)).expect(200).expect(({ body }) =>
      expect(body.viewerEntry.status).toBe('IN_PROGRESS'));
    await burst('Save one answer', (user, i) => {
      const run = runs[i];
      const item = run.items[0];
      return api().put('/v1/exams/' + run.id + '/answers/' + item.id).set(...auth(user))
        .send({ optionIds: [item.revision.options[0].id] }).expect(200);
    });
    const submitted = await burst('Submit and read result', user =>
      api().post(eventPath + '/submit').set(...auth(user)).expect(201));
    expect(submitted.every(({ body }) => body.entry.answeredCount === 1)).toBe(true);
    expect(await db.competitionEntry.count({ where: { eventId: event.id, status: 'VERIFIED' } })).toBe(capacity);
    const board = await api().get('/v1/leaderboards/daily').query({ day: date }).set(...auth(overflow)).expect(200);
    expect(board.body.title).toBe(name);
    now = new Date(event.endsAt);
    await api().post(eventPath + '/enter').set(...auth(overflow)).expect(410);
    await api().put('/v1/exams/' + runs[0].id + '/answers/' + runs[0].items[0].id).set(...auth(learners[0]!))
      .send({ optionIds: [runs[0].items[0].revision.options[1].id] }).expect(409);
  }, 90_000);

  it('allows multiple scheduled competitions per day, up to 1000 capacity, and entryCloses window cutoff', async () => {
    const base = '/v1/admin/competitions';
    const day = '2028-06-15';
    const name = 'Multi schedule ' + randomUUID();
    const { body: subject } = await api().post('/v1/admin/subjects').set(...auth(author)).send({ name }).expect(201);
    const { body: topic } = await api().post('/v1/admin/subjects/' + subject.id + '/topics')
      .set(...auth(author)).send({ name: 'Multi schedule topic' }).expect(201);
    const { body: article } = await api().post('/v1/admin/subjects/' + subject.id + '/topics')
      .set(...auth(author)).send({ name: 'Ranked article' }).expect(201);
    await api().post(base + '/import-questions').set(...auth(author)).send({ topicId: article.id, questions: [
      { q: 'A question from local JSON', c: true, e: 'A valid explanation' },
      { prompt: 'A question in Reed format', explanation: 'A valid explanation',
        options: [{ text: 'First', isCorrect: true }, { text: 'Second', isCorrect: false }] },
    ] }).expect(201).expect(({ body }) => expect(body).toEqual({ created: 2, skipped: 0 }));
    const created: { questionId: string; version: number }[] = [];
    for (let i = 0; i < 4; i++) {
      const q = (await api().post('/v1/admin/questions/ranked').set(...auth(author)).send({
        topicId: i === 3 ? article.id : topic.id, prompt: 'Multi window question ' + i + ' ' + name, explanation: 'Explanation',
        options: [{ text: 'True', isCorrect: true }, { text: 'False', isCorrect: false }],
      }).expect(201)).body;
      created.push({ questionId: q.questionId, version: q.version });
    }
    await api().post('/v1/admin/questions/batch-submit').set(...auth(author)).send({ items: created }).expect(201);
    const submitted = created.map(({ questionId, version }) => ({ questionId, version: version + 1 }));
    await api().post('/v1/admin/questions/batch-approve').set(...auth(reviewer)).send({ items: submitted }).expect(201);
    const approved = submitted.map(({ questionId, version }) => ({ questionId, version: version + 1 }));
    await api().post('/v1/admin/questions/batch-publish').set(...auth(reviewer)).send({ items: approved }).expect(201);
    const revisions = (await api().get(base + '/candidates').set(...auth(author)).query({ subjectId: subject.id }).expect(200)).body;
    expect(revisions).toHaveLength(4);
    await api().get(base + '/candidates').set(...auth(author)).query({ subjectId: subject.id, topicId: article.id })
      .expect(200).expect(({ body }) => {
        expect(body).toHaveLength(1);
        expect(body[0].prompt).toContain('Multi window question 3');
      });
    const { body: season } = await api().post(base + '/seasons').set(...auth(author))
      .send({ name, startDay: '2028-06-01', endDayExclusive: '2028-07-01' }).expect(201);

    const draftBase = { title: name + ' Slot 1', day, subjectId: subject.id, seasonId: season.id,
      revisionIds: revisions.slice(0, 2).map((r: { id: string }) => r.id), durationMinutes: 20, capacity: 500 };
    await api().post(base).set(...auth(author)).send({ ...draftBase, capacity: 1001 }).expect(400);
    await api().post(base).set(...auth(author)).send({ ...draftBase, dailyStart: '23:41' }).expect(400);
    await api().post(base).set(...auth(author)).send({ ...draftBase, window: { opens: '18:00', entryCloses: '17:59', closes: '19:00' } }).expect(400);
    await api().post(base).set(...auth(author)).send({ ...draftBase, window: { opens: '18:00', entryCloses: '19:01', closes: '19:00' } }).expect(400);

    const slot1 = (await api().post(base).set(...auth(author))
      .send({ ...draftBase, window: { opens: '18:00', entryCloses: '18:30', closes: '19:00' } }).expect(201)).body;
    const slot2 = (await api().post(base).set(...auth(author)).send({
      ...draftBase, title: name + ' Slot 2', revisionIds: revisions.slice(2, 4).map((r: { id: string }) => r.id),
      window: { opens: '20:00', entryCloses: '20:30', closes: '21:00' },
    }).expect(201)).body;
    const daily1 = (await api().post(base).set(...auth(author)).send({
      ...draftBase, title: name + ' Daily 1', dailyStart: '18:30', revisionIds: [revisions[0].id, revisions[3].id],
    }).expect(201)).body;
    expect(daily1).toMatchObject({ format: 'DAILY', startsAt: day + 'T12:00:00.000Z', endsAt: day + 'T17:30:00.000Z' });
    const daily2 = (await api().post(base).set(...auth(author)).send({
      ...draftBase, title: name + ' Daily 2', revisionIds: [revisions[1].id, revisions[2].id],
    }).expect(201)).body;

    now = new Date(day + 'T17:00:00+06:30');
    await api().post(base + '/' + slot1.id + '/publish').set(...auth(author)).expect(201);
    await api().post(base + '/' + slot2.id + '/publish').set(...auth(author)).expect(201);
    await api().post(base + '/' + daily1.id + '/publish').set(...auth(author)).expect(201);
    await api().post(base + '/' + daily2.id + '/publish').set(...auth(author)).expect(409);
    await api().post('/v1/competitions/' + daily1.id + '/enter').set(...auth(learners[1]!)).expect(409);

    now = new Date(day + 'T18:20:00+06:30');
    const entered = (await api().post('/v1/competitions/' + slot1.id + '/enter').set(...auth(learners[0]!)).expect(201)).body;
    expect(entered.deadline).toBe(day + 'T12:10:00.000Z');

    now = new Date(day + 'T18:35:00+06:30');
    await api().post('/v1/competitions/' + slot1.id + '/enter').set(...auth(learners[1]!)).expect(410);
    await api().get('/v1/competitions/' + slot1.id).set(...auth(learners[1]!)).expect(200)
      .expect(({ body }) => expect(body.canEnter).toBe(false));
    await api().post('/v1/competitions/' + slot1.id + '/enter').set(...auth(learners[0]!)).expect(201);
    await api().put('/v1/exams/' + entered.id + '/answers/' + entered.items[0].id).set(...auth(learners[0]!))
      .send({ optionIds: [entered.items[0].revision.options[0].id] }).expect(200);
    await api().post('/v1/competitions/' + slot1.id + '/submit').set(...auth(learners[0]!)).expect(201)
      .expect(({ body }) => expect(body.entry.status).toBe('VERIFIED'));

    const listed = (await api().get('/v1/competitions').set(...auth(learners[1]!)).expect(200)).body.items;
    expect(listed.map((e: { id: string }) => e.id)).toEqual(expect.arrayContaining([slot1.id, slot2.id]));
  }, 60_000);
});
