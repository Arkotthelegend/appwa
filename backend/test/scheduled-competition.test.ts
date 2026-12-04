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
  const capacity = process.env.RUN_COMPETITION_LOAD === '1' ? 200 : 8;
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
    await app.init();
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
      const responses = await Promise.allSettled(learners.map(async (user, index) => {
        const start = performance.now();
        const result = await work(user, index);
        elapsed.push(performance.now() - start);
        return result;
      }));
      elapsed.sort((a, b) => a - b);
      const failures = responses.filter(result => result.status === 'rejected');
      expect(failures, label + ' failed requests').toHaveLength(0);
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
});
