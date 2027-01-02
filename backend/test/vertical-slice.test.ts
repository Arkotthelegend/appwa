import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { seedRoles } from '../prisma/roles';
import { AppModule, configureApp } from '../src/app';
import { FirebaseIdTokens } from '../src/auth';
import { ENV, loadEnvironment } from '../src/config';
import { Database } from '../src/database';
import { LearningClock } from '../src/learning-sessions';
import { sha256 } from '../src/offline-cursors';

describe.skipIf(process.env.RUN_DB_TESTS !== '1')('admin-to-learner workflow with PostgreSQL', () => {
  const rankedIds = Array.from({ length: 3 }, () => randomUUID()).sort();
  const accounts = {
    editor: randomUUID(), reviewer: randomUUID(), learner: randomUUID(), stranger: randomUUID(),
    root: randomUUID(), manager: randomUUID(), writer: randomUUID(), explainer: randomUUID(),
    upgrade: 'aa000000-0000-4000-8000-000000000001', candidate: randomUUID(), offline: randomUUID(),
    rankedA: rankedIds[0]!, rankedB: rankedIds[1]!, rankedC: rankedIds[2]!, rankedD: randomUUID(), rankedLate: randomUUID(),
  };
  const project = 'practice-integration';
  const key = 'firebase_integration_fixture';
  const profiles = new Map<string, { displayName: string; email: string }>();
  function authHeaders(account: keyof typeof accounts | 'fresh') {
    const now = Math.floor(Date.now() / 1000);
    const payload = { iss: 'https://securetoken.google.com/' + project, aud: project, sub: account,
      exp: now + 3600, iat: now, auth_time: now, firebase: { sign_in_provider: 'password' } };
    return ['Authorization', 'Bearer test.' + Buffer.from(JSON.stringify(payload)).toString('base64url') + '.signature'] as const;
  }
  let app: INestApplication | undefined;
  let db: Database;
  const subjectName = 'စမ်းသပ် ဘာသာရပ် ' + randomUUID();

  beforeAll(async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input));
      expect(url.origin + url.pathname).toBe('https://identitytoolkit.googleapis.com/v1/accounts:lookup');
      expect(url.searchParams.get('key')).toBe(key);
      const token = JSON.parse(String(init?.body)).idToken as string;
      const account = JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()).sub as string;
      if (account === 'fresh' || Object.hasOwn(accounts, account)) {
        return Response.json({ users: [{ localId: account, ...profiles.get(account) }] });
      }
      return Response.json({ error: { message: 'INVALID_ID_TOKEN' } }, { status: 400 });
    });
    vi.stubEnv('FIREBASE_PROJECT_ID', project);
    vi.stubEnv('FIREBASE_API_KEY', key);
    vi.stubEnv('CORS_ORIGINS', 'https://test-admin.pages.dev');
    vi.stubEnv('ENABLE_SWAGGER', 'true');
    vi.stubEnv('CURRICULUM_REQUIRED', 'false');
    const config = loadEnvironment();
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV).useValue(config)
      .overrideProvider(FirebaseIdTokens).useValue({
        verify: async (token: string) => JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()),
      }).compile();
    app = module.createNestApplication();
    configureApp(app, config);
    await app.init();
    db = app.get(Database);
    await seedRoles(db);
    await db.appUser.createMany({
      data: Object.entries(accounts).filter(([uid]) => uid !== 'upgrade')
        .map(([firebaseUid, id]) => ({ id, firebaseUid, firebaseProjectId: project })),
    });
    if (process.env.RUN_UPGRADE_TEST === '1') {
      await db.appUser.update({ where: { id: accounts.upgrade }, data: { firebaseUid: 'upgrade', firebaseProjectId: project } });
    }
    await db.userRole.createMany({ data: [
      { userId: accounts.editor, roleCode: 'QUESTION_AUTHOR' },
      { userId: accounts.reviewer, roleCode: 'SUPER_ADMIN' },
      { userId: accounts.root, roleCode: 'SUPER_ADMIN' },
      { userId: accounts.manager, roleCode: 'SUPER_ADMIN' },
      { userId: accounts.writer, roleCode: 'SUPER_ADMIN' },
      { userId: accounts.explainer, roleCode: 'QUESTION_EDITOR' },
    ] });
  }, 30_000);

  afterAll(async () => {
    await app?.close();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('assigns one internal UUID to concurrent sign-ins with the same Firebase UID', async () => {
    const api = request(app!.getHttpServer());
    const users = await Promise.all(Array.from({ length: 3 }, () => api.get('/v1/me').set(...authHeaders('fresh')).expect(200)));
    const id = users[0]!.body.id;
    expect(id).toMatch(/^[a-f0-9-]{36}$/);
    expect(users.map(({ body }) => body)).toMatchObject(Array(3).fill({ id, displayName: null, permissions: [], superadmin: false }));
    expect(await db.appUser.count({ where: { firebaseProjectId: project, firebaseUid: 'fresh' } })).toBe(1);
  });

  it('validates, replaces and removes private profile photos by authenticated owner', async () => {
    const api = request(app!.getHttpServer());
    const route = '/v1/me/profile-photo';
    const owner = authHeaders('learner');
    const stranger = authHeaders('stranger');
    const png = await sharp({ create: { width: 1024, height: 640, channels: 3, background: '#304096' } })
      .withMetadata({ exif: { IFD0: { Artist: 'Fixture photographer' } } }).png().toBuffer();
    const jpeg = await sharp({ create: { width: 512, height: 512, channels: 3, background: '#dc5050' } }).jpeg().toBuffer();

    await api.get(route).expect(401);
    await api.put(route).attach('photo', png, 'profile.png').expect(401);
    await api.delete(route).expect(401);
    await api.get(route).set(...owner).expect(404);
    const added = await api.put(route).set(...owner).attach('photo', png, 'profile.png').expect(200)
      .expect('Content-Type', 'image/webp').expect('Cache-Control', 'no-store');
    const metadata = await sharp(added.body).metadata();
    expect(metadata).toMatchObject({ width: 256, height: 256, format: 'webp' });
    expect(metadata.exif).toBeUndefined();
    expect(added.body.length).toBeLessThanOrEqual(65536);
    expect((await api.get(route).set(...owner).expect(200)).body).toEqual(added.body);
    await api.get(route).query({ userId: accounts.learner }).set(...stranger).expect(404);
    await api.delete(route).query({ userId: accounts.learner }).set(...stranger).expect(204);
    await api.put(route).set(...owner).attach('photo', png, 'profile.jpg').expect(400);
    await api.put(route).set(...owner).attach('photo', Buffer.from('invalid'), 'profile.png').expect(400);
    await api.put(route).set(...owner).attach('photo', Buffer.alloc(1_048_577), 'profile.jpg').expect(413);
    expect((await api.get(route).set(...owner).expect(200)).body).toEqual(added.body);

    const [replacement, repeat] = await Promise.all([
      api.put(route).set(...owner).attach('photo', jpeg, 'profile.jpg').expect(200),
      api.put(route).set(...owner).attach('photo', jpeg, 'profile.jpg').expect(200),
    ]);
    expect(replacement.body).not.toEqual(added.body);
    expect(repeat.body).toEqual(replacement.body);
    expect((await api.get(route).set(...owner).expect(200)).body).toEqual(replacement.body);
    expect(await db.profilePhoto.count({ where: { userId: accounts.learner } })).toBe(1);

    await api.delete(route).set(...owner).expect(204);
    await api.delete(route).set(...owner).expect(204);
    await api.get(route).set(...owner).expect(404);
    expect(await db.profilePhoto.count({ where: { userId: accounts.learner } })).toBe(0);
  });

  it('counts unique online accounts by Myanmar day and restricts directory profiles', async () => {
    const api = request(app!.getHttpServer());
    const overview = '/v1/admin/dashboard';
    const directory = '/v1/admin/users';
    const profile = { displayName: 'Test Manager', email: 'manager@example.invalid' };
    profiles.set('manager', profile);
    try {
      vi.setSystemTime(new Date('2025-08-15T17:29:59Z'));
      const initial = (await api.get(overview).set(...authHeaders('root')).expect(200)).body.accountActivity;
      expect(initial).toMatchObject({ day: '2025-08-15', dailyOnlineUsers: 1 });
      expect(initial.totalUsers).toBeGreaterThanOrEqual(Object.keys(accounts).length);
      expect(initial.totalAdmins).toBeGreaterThanOrEqual(6);

      await Promise.all(Array.from({ length: 3 }, () => api.get('/v1/me').set(...authHeaders('manager')).expect(200)));
      const summary = (await api.get(overview).set(...authHeaders('manager')).expect(200)).body.accountActivity;
      expect(summary).toMatchObject({ day: '2025-08-15', dailyOnlineUsers: 2 });
      expect(summary).not.toHaveProperty('email');

      await api.get(directory).expect(401);
      await api.get(directory).set(...authHeaders('learner')).expect(403);
      const { body: admins } = await api.get(directory + '?admins=true').set(...authHeaders('manager')).expect(200)
        .expect('Cache-Control', 'no-store');
      expect(admins.items.filter(({ id }: { id: string }) => id === accounts.manager)).toEqual([
        expect.objectContaining({ ...profile, roles: [{ roleCode: 'SUPER_ADMIN' }] }),
      ]);
      expect(admins.items.every((item: { roles: unknown[] }) => item.roles.length > 0)).toBe(true);
      let after: string | undefined;
      let foundLearner;
      do {
        const { body: all } = await api.get(directory).query(after ? { after } : {}).set(...authHeaders('root')).expect(200);
        foundLearner = all.items.find(({ id }: { id: string }) => id === accounts.learner);
        after = all.next ?? undefined;
      } while (!foundLearner && after);
      expect(foundLearner).toMatchObject({ id: accounts.learner, displayName: null, email: null, roles: [] });
      for (const q of ['TEST MANAGER', 'MANAGER@EXAMPLE']) {
        const filtered = await api.get(directory).query({ q }).set(...authHeaders('manager')).expect(200);
        expect(filtered.body.items).toEqual([expect.objectContaining({ id: accounts.manager, ...profile })]);
      }
      const literal = await api.get(directory).query({ q: '%' }).set(...authHeaders('manager')).expect(200);
      expect(literal.body.items).toEqual([]);
      const { body: assignees } = await api.get('/v1/admin/assignees?kind=report').set(...authHeaders('manager')).expect(200);
      const assignee = assignees.items.find(({ id }: { id: string }) => id === accounts.manager);
      expect(assignee).toMatchObject({ id: accounts.manager, ...profile });

      profiles.set('manager', { ...profile, email: 'updated@example.invalid' });
      await api.get('/v1/me').set(...authHeaders('manager')).expect(200);
      expect(await db.appUser.findUnique({ where: { id: accounts.manager }, select: { email: true } }))
        .toEqual({ email: 'updated@example.invalid' });

      vi.setSystemTime(new Date('2025-08-15T17:30:00Z'));
      const next = (await api.get(overview).set(...authHeaders('root')).expect(200)).body.accountActivity;
      expect(next).toMatchObject({ day: '2025-08-16', dailyOnlineUsers: 1 });
    } finally {
      vi.useRealTimers();
      profiles.delete('manager');
    }
  });

  it('exposes health and the OpenAPI document and applies the CORS allowlist', async () => {
    const api = request(app!.getHttpServer());
    await api.get('/health').expect(200, { status: 'ok' });
    const live = await api.get('/health/live').expect(200, { status: 'ok' });
    const ready = await api.get('/health/ready').expect(200, { status: 'ok' });
    expect(live.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(ready.headers['x-request-id']).not.toBe(live.headers['x-request-id']);
    const unavailable = vi.spyOn(db, '$queryRaw').mockRejectedValueOnce(new Error('private connection details'));
    try {
      await api.get('/health/live').expect(200, { status: 'ok' });
      await api.get('/health/ready').expect(503, {
        statusCode: 503, code: 'HTTP_503', message: 'Database unavailable',
      });
    } finally {
      unavailable.mockRestore();
    }
    const spec = await api.get('/docs/openapi.json').expect(200);
    expect(spec.body.paths['/v1/practice/sessions']).toBeDefined();
    const allowed = await api.options('/v1/subjects').set('Origin', 'https://test-admin.pages.dev')
      .set('Access-Control-Request-Method', 'GET');
    expect(allowed.headers['access-control-allow-origin']).toBe('https://test-admin.pages.dev');
    const denied = await api.options('/v1/subjects').set('Origin', 'https://unrelated.example')
      .set('Access-Control-Request-Method', 'GET');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('publishes a draft, hides the answer key, and records a score once across retries', async () => {
    const api = request(app!.getHttpServer());
    const admin = authHeaders('reviewer');
    const editor = authHeaders('editor');
    const learner = authHeaders('learner');
    await api.post('/v1/admin/subjects').send({ name: subjectName }).expect(401);
    await api.post('/v1/admin/subjects').set(...learner).send({ name: subjectName }).expect(403);
    const subject = (await api.post('/v1/admin/subjects').set(...admin).send({ name: subjectName }).expect(201)).body;
    const topic = (await api.post('/v1/admin/subjects/' + subject.id + '/topics').set(...admin)
      .send({ chapterNumber: 1, name: 'အခြေခံ' }).expect(201)).body;

    const input = {
      topicId: topic.id, prompt: '၅ နှင့် ၃ ပေါင်းလျှင် ဘယ်လောက် ရသနည်း။', explanation: '၅ + ၃ = ၈ ဖြစ်သည်။',
      options: [{ text: '၈', isCorrect: true }, { text: '၇', isCorrect: false }],
    };
    const created = (await api.post('/v1/admin/questions').set(...editor).send(input).expect(201)).body;
    const questionUrl = '/v1/admin/questions/' + created.questionId;
    const transition = questionUrl + '/transitions';
    const startInput = { subjectId: subject.id, requestId: randomUUID() };
    await api.post('/v1/practice/sessions').set(...learner).send(startInput).expect(404);
    const saved = (await api.put(questionUrl).set(...editor).send({ ...input, version: created.version }).expect(200)).body;
    await api.put(questionUrl).set(...editor).send({ ...input, version: created.version }).expect(409);
    const reviewed = (await api.post(transition).set(...editor).send({ version: saved.version, action: 'submit' }).expect(201)).body;
    await api.post(questionUrl + '/approve').set(...learner).send({ version: reviewed.version }).expect(403);
    await api.post('/v1/practice/sessions').set(...learner).send(startInput).expect(404);
    await api.post(transition).set(...admin).send({ version: reviewed.version, action: 'publish' }).expect(409);
    const approved = (await api.post(questionUrl + '/approve').set(...admin).send({ version: reviewed.version }).expect(201)).body;
    const published = (await api.post(transition).set(...admin).send({ version: approved.version, action: 'publish' }).expect(201)).body;

    const started = (await api.post('/v1/practice/sessions').set(...learner).send(startInput).expect(201)).body;
    const repeatedStart = (await api.post('/v1/practice/sessions').set(...learner).send(startInput).expect(201)).body;
    expect(repeatedStart).toEqual(started);
    const item = started.items[0];
    expect(item.revision).not.toHaveProperty('explanation');
    expect(item.revision.options[0]).not.toHaveProperty('isCorrect');

    // Republish a changed key before answering. The active session keeps the original revision.
    const revision = (await api.post(transition).set(...editor).send({ version: published.version, action: 'revise' }).expect(201)).body;
    const changed = (await api.put(questionUrl).set(...editor).send({
      ...input, options: input.options.map((option) => ({ ...option, isCorrect: !option.isCorrect })), version: revision.version,
    }).expect(200)).body;
    const nextReview = (await api.post(transition).set(...editor).send({ version: changed.version, action: 'submit' }).expect(201)).body;
    const nextApproved = (await api.post(questionUrl + '/approve').set(...admin).send({ version: nextReview.version }).expect(201)).body;
    await api.post(transition).set(...admin).send({ version: nextApproved.version, action: 'publish' }).expect(201);

    const resultUrl = '/v1/practice/sessions/' + started.id;
    const answerUrl = resultUrl + '/items/' + item.id + '/answer';
    const answer = { optionId: item.revision.options[0].id };
    await api.put(answerUrl).set(...authHeaders('stranger')).send(answer).expect(404);
    await api.put(answerUrl).set(...learner).send({ optionId: randomUUID() }).expect(400);
    const grades = await Promise.all([
      api.put(answerUrl).set(...learner).send(answer).expect(200),
      api.put(answerUrl).set(...learner).send(answer).expect(200),
    ]);
    expect(grades.map(({ body }) => body.isCorrect)).toEqual([true, true]);
    await api.put(answerUrl).set(...learner).send({ optionId: item.revision.options[1].id }).expect(409);
    await api.get(resultUrl).set(...authHeaders('stranger')).expect(404);
    const result = (await api.get(resultUrl).set(...learner).expect(200)).body;
    expect(result).toMatchObject({ total: 1, answered: 1, correct: 1 });
    expect(result.completedAt).toBeTruthy();
    const progress = (await api.get('/v1/progress').set(...learner).expect(200)).body;
    expect(progress).toEqual([{ subject: { id: subject.id, name: subjectName }, answered: 1, correct: 1 }]);
  }, 30_000);

  it('allows and publishes selected revisions atomically with the single-question rules', async () => {
    const api = request(app!.getHttpServer());
    const reviewer = authHeaders('reviewer');
    const editor = authHeaders('editor');
    const questions = '/v1/admin/questions';
    const approve = questions + '/batch-approve';
    const publish = questions + '/batch-publish';
    const subject = (await api.post('/v1/admin/subjects').set(...reviewer)
      .send({ name: 'Bulk publication ' + randomUUID() }).expect(201)).body;
    const topic = (await api.post('/v1/admin/subjects/' + subject.id + '/topics').set(...reviewer)
      .send({ chapterNumber: 1, name: 'Bulk review' }).expect(201)).body;

    async function draft(actor: typeof reviewer, title: string): Promise<{ questionId: string; version: number }> {
      const { body } = await api.post(questions).set(...actor).send({
        topicId: topic.id, prompt: title, explanation: 'One is the correct answer.',
        options: [{ text: 'One', isCorrect: true }, { text: 'Two', isCorrect: false }],
      }).expect(201);
      return { questionId: body.questionId, version: body.version };
    }

    const drafts = [await draft(editor, 'First review item'), await draft(editor, 'Second review item')];
    const ownDraft = await draft(reviewer, 'Reviewer’s own item');
    await api.post(questions + '/batch-submit').set(...editor).send({ items: drafts }).expect(201, { submitted: 2 });
    await api.post(questions + '/batch-submit').set(...reviewer).send({ items: [ownDraft] }).expect(201, { submitted: 1 });

    async function list(status: string) {
      const { body } = await api.get(questions).set(...reviewer).query({ status, subjectId: subject.id }).expect(200);
      return body.items as { questionId: string; version: number; reviewAction: string | null }[];
    }
    const pending = await list('IN_REVIEW');
    expect(pending.find(({ questionId }) => questionId === ownDraft.questionId)?.reviewAction).toBe('approve');
    const items = pending.filter(({ questionId }) => questionId !== ownDraft.questionId)
      .map(({ questionId, version }) => ({ questionId, version }));
    expect(items).toHaveLength(2);
    await api.post(approve).set(...editor).send({ items: [{ questionId: ownDraft.questionId, version: ownDraft.version + 1 }] }).expect(403);
    await api.post(publish).set(...authHeaders('learner')).send({ items }).expect(403);
    await api.post(approve).set(...reviewer).send({ items: [items[0], items[0]] }).expect(400);
    await api.post(publish).set(...reviewer).send({ items }).expect(409);
    expect(await list('IN_REVIEW')).toEqual(pending);

    await api.post(approve).set(...reviewer).send({ items }).expect(201, { approved: 2 });
    const approved = await list('APPROVED');
    expect(approved).toHaveLength(2);
    expect(approved.every(({ reviewAction }) => reviewAction === 'publish')).toBe(true);
    const toPublish = approved.map(({ questionId, version }) => ({ questionId, version }));
    const [first, last] = toPublish;
    await api.post(publish).set(...reviewer).send({ items: [first, { ...last, version: last!.version - 1 }] }).expect(409);
    expect(await list('APPROVED')).toEqual(approved);
    expect(await list('PUBLISHED')).toEqual([]);
    await api.post(publish).set(...reviewer).send({ items: toPublish }).expect(201, { published: 2 });
    await api.post(publish).set(...reviewer).send({ items: toPublish }).expect(409);
    const published = await list('PUBLISHED');
    expect(published.map(({ questionId }) => questionId)).toEqual(items.map(({ questionId }) => questionId));
    for (const { questionId } of published) {
      const { body } = await api.get(questions + '/' + questionId).set(...reviewer).expect(200);
      expect(body.question.publishedRevisionId).toBe(body.id);
      expect(body).toMatchObject({ reviewerId: accounts.reviewer, publisherId: accounts.reviewer });
      const audits = await db.adminAuditLog.findMany({ where: { entityId: questionId,
        action: { in: ['question.approve', 'question.publish'] } }, orderBy: { action: 'asc' } });
      expect(audits.map(({ action }) => action)).toEqual(['question.approve', 'question.publish']);
    }
  }, 30_000);

  it('lets Superadmins approve and publish their own submitted questions with atomic, audited decisions', async () => {
    const api = request(app!.getHttpServer());
    const root = authHeaders('root');
    const editor = authHeaders('editor');
    const questions = '/v1/admin/questions';
    await api.get('/v1/me').set(...root).expect(200).expect(({ body }) => expect(body.superadmin).toBe(true));
    await api.get('/v1/me').set(...editor).expect(200).expect(({ body }) => expect(body.superadmin).toBe(false));
    const { body: subject } = await api.post('/v1/admin/subjects').set(...root)
      .send({ name: 'Superadmin question workflow ' + randomUUID() }).expect(201);
    const { body: topic } = await api.post('/v1/admin/subjects/' + subject.id + '/topics').set(...root)
      .send({ chapterNumber: 1, name: 'Review and publish' }).expect(201);
    const commonPrompt = 'Bank conflict ' + randomUUID();
    async function submitted(actor: typeof root, prompt: string, ranked = true) {
      const { body: draft } = await api.post(questions + (ranked ? '/ranked' : '')).set(...actor).send({
        topicId: topic.id, prompt, explanation: 'The first choice is correct.',
        options: [{ text: 'First', isCorrect: true }, { text: 'Second', isCorrect: false }],
      }).expect(201);
      const path = questions + '/' + draft.questionId;
      const { body: revision } = await api.post(path + '/submit-review').set(...actor).send({ version: draft.version }).expect(201);
      return { path, version: revision.version as number, questionId: draft.questionId as string };
    }

    const own = await submitted(root, 'Superadmin ranked question ' + randomUUID());
    const regular = await submitted(editor, 'Author public question ' + randomUUID(), false);
    await api.post(own.path + '/approve').set(...editor).send({ version: own.version }).expect(404);
    await api.post(own.path + '/approve-publish').set(...editor).send({ version: own.version }).expect(404);
    await api.post(questions + '/batch-approve-publish').set(...editor)
      .send({ items: [{ questionId: own.questionId, version: own.version }] }).expect(404);
    await api.get(questions).set(...editor).query({ status: 'IN_REVIEW', topicId: topic.id }).expect(200)
      .expect(({ body }) => expect(body.items).toEqual(expect.arrayContaining([
        expect.objectContaining({ questionId: regular.questionId, reviewAction: 'approve' }),
      ])));
    await api.get(questions).set(...root).query({ status: 'IN_REVIEW', topicId: topic.id }).expect(200)
      .expect(({ body }) => expect(body.items).toEqual(expect.arrayContaining([
        expect.objectContaining({ questionId: own.questionId, reviewAction: 'approve' }),
      ])));
    await api.post(own.path + '/approve-publish').set(...root).send({ version: own.version, note: 'Reviewed by Superadmin' })
      .expect(201).expect(({ body }) => {
        expect(body).toMatchObject({ status: 'PUBLISHED', version: own.version + 2,
          reviewerId: accounts.root, publisherId: accounts.root,
          question: { rankedOnly: true, publishedRevisionId: body.id } });
      });
    const audit = await db.adminAuditLog.findMany({ where: { entityId: own.questionId,
      action: { in: ['question.approve', 'question.publish'] } }, orderBy: { action: 'asc' } });
    expect(audit).toEqual([
      expect.objectContaining({ actorId: accounts.root, action: 'question.approve', data: expect.objectContaining({ selfApproval: true }) }),
      expect.objectContaining({ actorId: accounts.root, action: 'question.publish' }),
    ]);

    const ordinary = await submitted(root, commonPrompt, false);
    const { body: approved } = await api.post(ordinary.path + '/approve').set(...root).send({ version: ordinary.version }).expect(201);
    await api.post(ordinary.path + '/publish').set(...root).send({ version: approved.version }).expect(201);
    const conflicting = await submitted(root, commonPrompt);
    const batch = questions + '/batch-approve-publish';
    const regularItem = { questionId: regular.questionId, version: regular.version };
    await api.post(batch).set(...root).send({ items: [regularItem,
      { questionId: conflicting.questionId, version: conflicting.version }] }).expect(409);
    for (const item of [regular, conflicting]) {
      await api.get(item.path).set(...root).expect(200).expect(({ body }) =>
        expect(body).toMatchObject({ status: 'IN_REVIEW', version: item.version, approvedAt: null, reviewerId: null }));
    }
    await api.post(batch).set(...root).send({ items: [regularItem] }).expect(201, { published: 1 });
  }, 30_000);

  it('assigns multiple specialist roles, enforces exclusive Superadmin, and audits changes', async () => {
    const api = request(app!.getHttpServer());
    const root = authHeaders('root');
    const editorRole = authHeaders('explainer');
    const target = '/v1/admin/users/' + accounts.stranger + '/roles';
    await api.post(target).set(...editorRole).send({ roleCode: 'QUESTION_AUTHOR' }).expect(403);
    await api.put(target).set(...editorRole).send({ roleCodes: ['QUESTION_AUTHOR', 'NOTES_ADMIN'] }).expect(403);
    await api.post('/v1/admin/users/' + accounts.root + '/roles').set(...root).send({ roleCode: 'QUESTION_EDITOR' }).expect(403);
    await api.put('/v1/admin/users/' + accounts.root + '/roles').set(...root).send({ roleCodes: ['QUESTION_EDITOR'] }).expect(403);
    const learner = authHeaders('stranger');

    // Cumulative specialist grants via POST
    await api.post(target).set(...root).send({ roleCode: 'QUESTION_AUTHOR' }).expect(201)
      .expect({ userId: accounts.stranger, roles: [{ roleCode: 'QUESTION_AUTHOR' }] });
    await api.get('/v1/admin/questions').set(...learner).expect(200);
    await api.get('/v1/admin/notes').set(...learner).expect(403);

    await api.post(target).set(...root).send({ roleCode: 'NOTES_ADMIN' }).expect(201)
      .expect({ userId: accounts.stranger, roles: [{ roleCode: 'NOTES_ADMIN' }, { roleCode: 'QUESTION_AUTHOR' }] });
    await api.get('/v1/admin/questions').set(...learner).expect(200);
    await api.get('/v1/admin/notes').set(...learner).expect(200);
    await api.get('/v1/admin/grammar-notes/topics').set(...learner).expect(200);
    await api.get('/v1/admin/reports').set(...learner).expect(403);
    await api.get('/v1/admin/payments').set(...learner).expect(403);

    // Replace with all 3 specialist roles via PUT
    await api.put(target).set(...root).send({ roleCodes: ['QUESTION_EDITOR', 'QUESTION_AUTHOR', 'NOTES_ADMIN'] }).expect(200)
      .expect({
        userId: accounts.stranger,
        roles: [{ roleCode: 'NOTES_ADMIN' }, { roleCode: 'QUESTION_AUTHOR' }, { roleCode: 'QUESTION_EDITOR' }],
      });
    await api.get('/v1/admin/questions').set(...learner).expect(200);
    await api.get('/v1/admin/reports').set(...learner).expect(200);
    await api.get('/v1/admin/explanation-assignments').set(...learner).expect(200);
    await api.get('/v1/admin/notes').set(...learner).expect(200);
    await api.get('/v1/admin/payments').set(...learner).expect(403);

    // Single-role DELETE preserves the remaining specialist roles
    await api.delete(target + '/NOTES_ADMIN').set(...root).expect(200)
      .expect({ userId: accounts.stranger, roles: [{ roleCode: 'QUESTION_AUTHOR' }, { roleCode: 'QUESTION_EDITOR' }] });
    await api.get('/v1/admin/notes').set(...learner).expect(403);
    await api.get('/v1/admin/reports').set(...learner).expect(200);

    // Option A: SUPER_ADMIN supersedes specialist roles
    await api.put(target).set(...root).send({ roleCodes: ['SUPER_ADMIN', 'NOTES_ADMIN'] }).expect(200)
      .expect({ userId: accounts.stranger, roles: [{ roleCode: 'SUPER_ADMIN' }] });
    await api.get('/v1/admin/payments').set(...learner).expect(200);
    await api.delete(target + '/SUPER_ADMIN').set(...editorRole).expect(403);

    // Clearing all roles via PUT
    await api.put(target).set(...root).send({ roleCodes: [] }).expect(200)
      .expect({ userId: accounts.stranger, roles: [] });
    await api.get('/v1/admin/notes').set(...learner).expect(403);
    await api.get('/v1/admin/explanation-assignments').set(...learner).expect(403);
    const history = (await api.get('/v1/admin/audit-logs').set(...root).expect(200)).body.items;
    expect(history.map((entry: { action: string }) => entry.action)).toEqual(
      expect.arrayContaining(['admin.role.grant', 'admin.role.update', 'admin.role.revoke']),
    );
    await expect(db.adminAuditLog.update({ where: { id: history[0].id }, data: { action: 'altered' } })).rejects.toThrow();
  }, 30_000);

  it('assigns and reviews an explanation, grades multiple choices, and resolves a report for the exact revision', async () => {
    const api = request(app!.getHttpServer());
    const manager = authHeaders('manager');
    const writer = authHeaders('writer');
    const explainer = authHeaders('explainer');
    const reviewer = authHeaders('reviewer');
    const learner = authHeaders('learner');
    const subject = (await api.post('/v1/admin/subjects').set(...manager).send({ name: 'အဖြေများရွေး ' + randomUUID() }).expect(201)).body;
    const topic = (await api.post('/v1/admin/subjects/' + subject.id + '/topics').set(...manager)
      .send({ chapterNumber: 1, name: 'ကိန်းဂဏန်းများ' }).expect(201)).body;
    const image = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#166758' } }).png().toBuffer();
    await api.post('/v1/admin/assets').set(...writer).field('alt', 'ပုံ').attach('image', Buffer.from('fake'), {
      filename: 'unsafe.png', contentType: 'image/png',
    }).expect(400);
    const uploaded = (await api.post('/v1/admin/assets').set(...writer).field('alt', 'ပုံ')
      .attach('image', image, { filename: 'diagram.png', contentType: 'image/png' }).expect(201)).body;
    await api.get('/v1/admin/assets/' + uploaded.id).set(...learner).expect(403);
    const original = (await api.post('/v1/admin/questions').set(...writer).send({
      topicId: topic.id, type: 'MULTIPLE_CHOICE', difficulty: 'HARD', tags: ['ကိန်းစုံ'],
      prompt: 'ကိန်းစုံများ ရွေးပါ။', explanation: '', imageId: uploaded.id,
      options: [{ text: '၂', isCorrect: true }, { text: '၃', isCorrect: false }, { text: '၄', isCorrect: true }],
    }).expect(201)).body;
    const path = '/v1/admin/questions/' + original.questionId;
    const alien = (await api.post('/v1/admin/questions').set(...manager).send({
      topicId: topic.id, prompt: 'အခြား မေးခွန်း', explanation: 'ဥပမာ',
      options: [{ text: 'မှန်', isCorrect: true }, { text: 'မှား', isCorrect: false }],
    }).expect(201)).body;
    await api.patch('/v1/admin/questions/' + alien.questionId).set(...learner)
      .send({ version: alien.version, prompt: 'Unauthorized' }).expect(403);
    const races = await Promise.all(['ပထမ ပြင်ဆင်ချက်', 'ဒုတိယ ပြင်ဆင်ချက်'].map((prompt) =>
      api.patch('/v1/admin/questions/' + alien.questionId).set(...manager).send({ version: alien.version, prompt })));
    expect(races.map((response) => response.status).sort()).toEqual([200, 409]);
    const newAlien = races.find((response) => response.status === 200)!.body;
    const reviewAlien = (await api.post('/v1/admin/questions/' + alien.questionId + '/submit-review').set(...manager)
      .send({ version: newAlien.version }).expect(201)).body;
    await api.post('/v1/admin/questions/' + alien.questionId + '/approve').set(...manager)
      .send({ version: reviewAlien.version }).expect(403);

    const task = (await api.post('/v1/admin/explanation-assignments').set(...manager).send({
      questionId: original.questionId, revisionId: original.id, assigneeId: accounts.explainer, note: 'ကိန်းစုံကို ရှင်းပြပါ။',
    }).expect(201)).body;
    const taskPath = '/v1/admin/explanation-assignments/' + task.id;
    const myAssignments = '/v1/admin/explanation-assignments?mine=true';
    await api.get(myAssignments).set(...explainer).expect(200).expect(({ body }) =>
      expect(body.items).toContainEqual(expect.objectContaining({ id: task.id })));
    await api.get(myAssignments).set(...manager).expect(200).expect(({ body }) =>
      expect(body.items).not.toContainEqual(expect.objectContaining({ id: task.id })));
    await api.get(path).set(...explainer).expect(200);
    await api.patch(taskPath).set(...explainer).send({
      action: 'save', version: task.version, explanation: 'x', prompt: 'Tampered',
    }).expect(400);
    await api.patch(path).set(...writer).send({ version: original.version, prompt: 'Blocked' }).expect(409);
    const first = (await api.patch(taskPath).set(...explainer)
      .send({ action: 'save', version: task.version, explanation: '၂ နှင့် ၄ သည် ကိန်းစုံများဖြစ်သည်။' }).expect(200)).body;
    expect(first.workingRevision.id).not.toBe(original.id);
    expect(first.workingRevision.prompt).toBe(original.prompt);
    expect(first.workingRevision.options.map(({ isCorrect }: { isCorrect: boolean }) => isCorrect)).toEqual([true, false, true]);
    await api.patch(taskPath).set(...explainer).send({ action: 'submit', version: task.version }).expect(409);
    const submitted = (await api.patch(taskPath).set(...explainer)
      .send({ action: 'submit', version: first.version }).expect(200)).body;
    await api.post(path + '/publish').set(...reviewer).send({ version: submitted.workingRevision.version }).expect(409);
    await api.post(path + '/request-changes').set(...reviewer)
      .send({ version: submitted.workingRevision.version, note: '၂ ဖြင့် စားနိုင်ကြောင်း ထည့်ပါ။' }).expect(201);
    const changedTask = (await api.get('/v1/admin/explanation-assignments').set(...explainer).expect(200)).body.items
      .find((entry: { id: string }) => entry.id === task.id);
    const revised = (await api.patch(taskPath).set(...explainer).send({
      action: 'save', version: changedTask.version, explanation: '၂ ဖြင့် အကြွင်းမရှိ စားနိုင်သော ၂ နှင့် ၄ သည် ကိန်းစုံများ ဖြစ်သည်။',
    }).expect(200)).body;
    const resubmitted = (await api.patch(taskPath).set(...explainer)
      .send({ action: 'submit', version: revised.version }).expect(200)).body;
    expect(resubmitted.decisions.map((decision: { action: string }) => decision.action)).toContain('CHANGES_REQUESTED');
    const approved = (await api.post(path + '/approve').set(...reviewer)
      .send({ version: resubmitted.workingRevision.version }).expect(201)).body;
    const published = (await api.post(path + '/publish').set(...reviewer).send({ version: approved.version }).expect(201)).body;
    const history = (await api.get(path + '/revisions').set(...reviewer).expect(200)).body.items;
    expect(history).toHaveLength(3);
    const initial = (await api.get(path + '/revisions/' + original.id).set(...reviewer).expect(200)).body;
    expect(initial.explanation).toBe('');
    const matches = (await api.post('/v1/admin/questions/duplicate-check').set(...writer).send({ prompt: original.prompt }).expect(201)).body;
    expect(matches).toContainEqual({ id: original.questionId });
    const rows = (await api.get('/v1/admin/questions?type=MULTIPLE_CHOICE&tag=' + encodeURIComponent('ကိန်းစုံ'))
      .set(...writer).expect(200)).body.items;
    expect(rows.map((row: { questionId: string }) => row.questionId)).toContain(original.questionId);
    await api.post('/v1/practice/sessions').set(...learner).send({ subjectId: subject.id, requestId: randomUUID() }).expect(404);
    const session = (await api.post('/v1/practice/sessions').set(...learner)
      .send({ subjectId: subject.id, requestId: randomUUID(), allowMultiple: true }).expect(201)).body;
    const item = session.items[0];
    expect(item.revision.id).toBe(published.id);
    expect(item.revision.options[0]).not.toHaveProperty('isCorrect');
    const itemUrl = '/v1/practice/sessions/' + session.id + '/items/' + item.id;
    const diagram = await api.get(itemUrl + '/assets/' + uploaded.id).set(...learner).expect(200);
    expect(diagram.headers['content-type']).toBe('image/webp');
    await api.get(itemUrl + '/assets/' + uploaded.id).set(...authHeaders('stranger')).expect(404);
    const optionIds = [item.revision.options[2].id, item.revision.options[0].id];
    const grade = (await api.put(itemUrl + '/answer').set(...learner).send({ optionIds }).expect(200)).body;
    expect(grade).toMatchObject({ isCorrect: true, correctOptionIds: [...optionIds].reverse() });
    await api.put(itemUrl + '/answer').set(...learner).send({ optionIds: [...optionIds].reverse() }).expect(200);

    const startPath = '/v1/practice/sessions';
    const skipped = (await api.post(startPath).set(...learner)
      .send({ subjectId: subject.id, requestId: randomUUID(), allowMultiple: true }).expect(201)).body;
    const retry = { subjectId: subject.id, requestId: randomUUID(), retrySessionId: skipped.id };
    await api.post(startPath).set(...learner).send(retry).expect(404);
    await api.post(startPath + '/' + skipped.id + '/complete').set(...learner).expect(201)
      .expect(({ body }) => expect(body.retryQuestionCount).toBe(1));
    await api.post(startPath).set(...authHeaders('stranger')).send(retry).expect(404);
    const retried = (await api.post(startPath).set(...learner).send(retry).expect(201)).body;
    expect(retried.items.map((entry: typeof item) => entry.revision.id)).toEqual([published.id]);
    expect(retried.items[0].id).not.toBe(skipped.items[0].id);
    await api.post(startPath).set(...learner).send(retry).expect(201)
      .expect(({ body }) => expect(body).toEqual(retried));
    await api.post(startPath).set(...learner)
      .send({ ...retry, requestId: randomUUID(), retrySessionId: session.id }).expect(404);

    const reportPath = '/v1/questions/' + original.questionId + '/reports';
    const reportBody = { revisionId: published.id, reason: 'TYPO', details: 'စာလုံးပေါင်း စစ်ဆေးပါ။' };
    await api.post(reportPath).set(...authHeaders('stranger')).send(reportBody).expect(404);
    await api.post(reportPath).set(...learner).send({ ...reportBody, revisionId: original.id }).expect(404);
    const report = (await api.post(reportPath).set(...learner).send(reportBody).expect(201)).body;
    await api.post(reportPath).set(...learner).send(reportBody).expect(409);
    for (const reason of ['OTHER', 'DUPLICATE', 'WRONG_ANSWER', 'WRONG_EXPLANATION']) {
      await api.post(reportPath).set(...learner).send({ ...reportBody, reason }).expect(201);
    }
    await api.post(reportPath).set(...learner).send({ ...reportBody, reason: 'UNCLEAR_QUESTION' }).expect(429);
    const adminReport = '/v1/admin/reports/' + report.id;
    const assigned = (await api.patch(adminReport).set(...manager).send({
      version: report.version ?? 1, assigneeId: accounts.reviewer, priority: 'HIGH',
    }).expect(200)).body;
    const myOpenReports = '/v1/admin/reports?mine=true&status=OPEN';
    await api.get(myOpenReports).set(...reviewer).expect(200).expect(({ body }) =>
      expect(body.items).toContainEqual(expect.objectContaining({ id: report.id })));
    await api.get(myOpenReports).set(...manager).expect(200).expect(({ body }) =>
      expect(body.items).not.toContainEqual(expect.objectContaining({ id: report.id })));
    await api.post(adminReport + '/resolve').set(...reviewer).send({
      version: assigned.version, status: 'RESOLVED', note: 'စစ်ဆေးပြီးပါပြီ။',
    }).expect(201);
    const userReports = (await api.get('/v1/me/question-reports').set(...learner).expect(200)).body.items;
    expect(userReports).toEqual(expect.arrayContaining([expect.objectContaining({ id: report.id, status: 'RESOLVED' })]));
    const otherReports = (await api.get('/v1/me/question-reports').set(...authHeaders('stranger')).expect(200)).body.items;
    expect(otherReports).toEqual([]);
    await api.get('/v1/me/question-reports?after=' + report.id).set(...authHeaders('stranger')).expect(404);
    const details = (await api.get(adminReport).set(...reviewer).expect(200)).body;
    expect(details.revisionId).toBe(published.id);
    expect(details.events.map((event: { action: string }) => event.action)).toEqual(['SUBMITTED', 'UPDATED', 'RESOLVED']);
    await api.post(path + '/archive').set(...manager).send({ version: published.version }).expect(201);
    await api.get(startPath + '/' + skipped.id + '/result').set(...learner).expect(200)
      .expect(({ body }) => expect(body.retryQuestionCount).toBe(0));
    await api.get('/v1/practice/sessions/' + session.id).set(...learner).expect(200);
  }, 30_000);

  it('finalizes timed exams once, protects keys, and updates learning from published snapshots', async () => {
    const api = request(app!.getHttpServer());
    const candidate = authHeaders('candidate');
    const stranger = authHeaders('stranger');
    const admin = authHeaders('reviewer');
    const author = authHeaders('editor');
    const subject = (await api.post('/v1/admin/subjects').set(...admin)
      .send({ name: 'Phase 3 ' + randomUUID() }).expect(201)).body;
    const topic = (await api.post('/v1/admin/subjects/' + subject.id + '/topics').set(...admin)
      .send({ chapterNumber: 1, name: 'အခြေခံ' }).expect(201)).body;
    const choices = (correct: boolean, text: string) => ({ text, isCorrect: correct });
    const inputs = [
      { type: 'SINGLE_CHOICE', prompt: 'Which option is right?', difficulty: 'EASY', options: [choices(true, 'A'), choices(false, 'B')] },
      { type: 'MULTIPLE_CHOICE', prompt: 'Choose two even numbers', difficulty: 'MEDIUM',
        options: [choices(true, '2'), choices(false, '3'), choices(true, '4')] },
      { type: 'TRUE_FALSE', prompt: '၅ သည် ကိန်းစုံဖြစ်သည်။', difficulty: 'HARD', options: [choices(false, 'မှန်'), choices(true, 'မှား')] },
    ];
    async function publish(path: string, version: number) {
      const review = (await api.post(path + '/submit-review').set(...author).send({ version }).expect(201)).body;
      const approval = (await api.post(path + '/approve').set(...admin).send({ version: review.version }).expect(201)).body;
      return (await api.post(path + '/publish').set(...admin).send({ version: approval.version }).expect(201)).body;
    }
    const publications = [];
    for (const input of inputs) {
      const draft = (await api.post('/v1/admin/questions').set(...author)
        .send({ ...input, topicId: topic.id, explanation: 'Original explanation' }).expect(201)).body;
      publications.push(await publish('/v1/admin/questions/' + draft.questionId, draft.version));
    }
    await api.get('/v1/subjects/' + subject.id + '/topics').set(...candidate).expect(200, [{ id: topic.id, name: topic.name, chapterNumber: 1, locked: false }]);
    await api.get('/v1/questions/available-count').set(...candidate)
      .query({ subjectId: subject.id, topicIds: topic.id, difficulties: 'EASY,HARD' }).expect(200, { count: 2 });
    await api.get('/v1/questions/available-count').set(...candidate)
      .query({ subjectId: subject.id, topicIds: randomUUID() }).expect(400);

    const clock = app!.get(LearningClock);
    let now = new Date('2024-11-10T17:29:30.000Z');
    const mocked = vi.spyOn(clock, 'now').mockImplementation(async () => now);
    const examInput = { subjectId: subject.id, questionCount: 10, durationMinutes: 1, requestId: randomUUID() };
    try {
      const exam = (await api.post('/v1/exams').set(...candidate).send(examInput).expect(201)).body;
      const url = '/v1/exams/' + exam.id;
      expect(exam.items).toHaveLength(3);
      expect(exam.deadline).toBe('2024-11-10T17:30:30.000Z');
      expect(exam.items.map((item: { position: number }) => item.position)).toEqual([0, 1, 2]);
      for (const item of exam.items) {
        expect(item.feedback).toBeNull();
        expect(item.revision).not.toHaveProperty('explanation');
        expect(item.revision.options[0]).not.toHaveProperty('isCorrect');
      }
      await api.get(url).set(...stranger).expect(404);
      await api.post(url + '/submit').set(...stranger).expect(404);
      await api.get(url + '/result').set(...candidate).expect(409);
      const active = (await api.get('/v1/learning/active?mode=EXAM').set(...candidate).expect(200)).body.session;
      expect(active.id).toBe(exam.id);
      await api.post('/v1/exams').set(...candidate).send(examInput).expect(201, exam);
      await api.post('/v1/exams').set(...candidate).send({ ...examInput, requestId: randomUUID() }).expect(409);

      const multi = exam.items.find((item: { revision: { type: string } }) => item.revision.type === 'MULTIPLE_CHOICE');
      const single = exam.items.find((item: { revision: { type: string } }) => item.revision.type === 'SINGLE_CHOICE');
      const multiUrl = url + '/answers/' + multi.id;
      await api.put(multiUrl).set(...stranger).send({ optionIds: [], marked: true }).expect(404);
      await api.put(multiUrl).set(...candidate).send({ optionIds: [single.revision.options[0].id], marked: false }).expect(400);
      await api.put('/v1/practice/sessions/' + exam.id + '/items/' + multi.id + '/answer').set(...candidate)
        .send({ optionIds: [multi.revision.options[0].id] }).expect(404);
      const marked = (await api.put(multiUrl).set(...candidate).send({
        optionIds: [multi.revision.options[0].id, multi.revision.options[2].id], marked: true,
      }).expect(200)).body;
      expect(marked.items[multi.position]).toMatchObject({ marked: true, visited: true, feedback: null });
      const visited = (await api.put(multiUrl).set(...candidate).send({}).expect(200)).body;
      expect(visited.items[multi.position]).toEqual(marked.items[multi.position]);
      await api.put(url + '/answers/' + single.id).set(...candidate)
        .send({ optionIds: [single.revision.options[1].id], marked: false }).expect(200);
      expect((await api.get('/v1/progress/summary').set(...candidate).expect(200)).body.answered).toBe(0);

      const published = publications[1];
      const path = '/v1/admin/questions/' + published.questionId;
      const next = (await api.post(path + '/transitions').set(...author).send({ version: published.version, action: 'revise' }).expect(201)).body;
      const edit = (await api.patch(path).set(...author)
        .send({ version: next.version, explanation: 'Changed explanation', options: [choices(true, '2'), choices(true, '3'), choices(false, '4')] })
        .expect(200)).body;
      await publish(path, edit.version);
      now = new Date(exam.deadline);
      await api.put(multiUrl).set(...candidate).send({ optionIds: [], marked: false }).expect(410);
      const expired = (await api.get(url + '/result').set(...candidate).expect(200)).body;
      expect(expired.status).toBe('EXPIRED');
      expect(expired.result).toMatchObject({ total: 3, answered: 2, correct: 1, incorrect: 1, unanswered: 1, score: 1, durationSeconds: 60 });
      expect(expired.items[multi.position].feedback).toMatchObject({ isCorrect: true, explanation: 'Original explanation' });
      expect(expired.items[multi.position].revision.id).toBe(published.id);
      expect((await api.get('/v1/progress/summary').set(...candidate).expect(200)).body)
        .toMatchObject({ answered: 2, correct: 1, completedSessions: 1, todayAnswered: 2, todayCorrect: 1, studyStreak: 1 });

      const second = (await api.post('/v1/exams').set(...candidate)
        .send({ ...examInput, questionCount: 1, requestId: randomUUID() }).expect(201)).body;
      const secondUrl = '/v1/exams/' + second.id;
      const pending = { itemId: second.items[0].id, optionIds: [second.items[0].revision.options[0].id] };
      await api.post(secondUrl + '/submit').set(...candidate).send({ expectedAnswers: [pending, pending] }).expect(400);
      const mismatch = await api.post(secondUrl + '/submit').set(...candidate).send({ expectedAnswers: [pending] }).expect(409);
      expect(mismatch.body.code).toBe('EXAM_ANSWERS_PENDING');
      expect((await api.get(secondUrl).set(...candidate).expect(200)).body.result).toBeNull();
      now = new Date(second.deadline);
      const [firstSubmit, secondSubmit] = await Promise.all([
        api.post(secondUrl + '/submit').set(...candidate).send({ expectedAnswers: [pending] }).expect(201),
        api.post(secondUrl + '/submit').set(...candidate).expect(201),
      ]);
      expect(firstSubmit.body).toEqual(secondSubmit.body);
      expect(firstSubmit.body.result).toMatchObject({ unanswered: 1, correct: 0, score: 0 });
      expect(await db.answer.count({ where: { item: { session: { userId: accounts.candidate } } } })).toBe(2);
    } finally {
      mocked.mockRestore();
    }

    const questionId = publications[0].questionId;
    const collection = { subjectId: subject.id, questionCount: 1, questionId, requestId: randomUUID() };
    await api.post('/v1/bookmarks/sessions').set(...stranger).send(collection).expect(404);
    await Promise.all([1, 2].map(() => api.post('/v1/bookmarks').set(...candidate).send({ questionId }).expect(201)));
    await api.delete('/v1/bookmarks/' + questionId).set(...stranger).expect(200);
    expect((await api.get('/v1/bookmarks').set(...candidate).query({ subjectId: subject.id }).expect(200)).body.items)
      .toMatchObject([{ questionId, available: true }]);
    const saved = (await api.post('/v1/bookmarks/sessions').set(...candidate).send(collection).expect(201)).body;
    const item = saved.items[0];
    const practice = '/v1/practice/sessions/' + saved.id;
    await api.get(practice + '/state').set(...stranger).expect(404);
    await api.put(practice + '/items/' + item.id + '/answer').set(...candidate)
      .send({ optionIds: [item.revision.options[0].id] }).expect(200);
    const result = (await api.get(practice + '/result').set(...candidate).expect(200)).body;
    expect(result.result).toMatchObject({ correct: 1, score: 1 });
    const currentStats = (await api.get('/v1/progress/summary').set(...candidate).expect(200)).body;
    expect(Math.abs(Date.now() - Date.parse(currentStats.lastPracticedAt))).toBeLessThan(60_000);
    const afterPractice = new Date(Date.now() + 1_000);
    await db.practiceSession.createMany({
      data: Array.from({ length: 21 }, () => ({
        userId: accounts.candidate, subjectId: subject.id, createdAt: afterPractice, completedAt: afterPractice,
      })),
    });
    expect((await api.get('/v1/progress/summary').set(...candidate).expect(200)).body.completedSessions)
      .toBe(currentStats.completedSessions);
    expect((await api.get('/v1/review/wrong-answers').set(...candidate).query({ topicId: topic.id }).expect(200)).body.items)
      .toMatchObject([{ questionId, mastered: true }]);
    await api.post('/v1/review/sessions').set(...candidate)
      .send({ ...collection, questionId: undefined, requestId: randomUUID() }).expect(404);
    await api.post('/v1/review/sessions').set(...candidate)
      .send({ ...collection, requestId: randomUUID() }).expect(201);
    expect((await api.get('/v1/progress/topics').set(...candidate).expect(200)).body)
      .toMatchObject([{ id: topic.id, answered: 3, correct: 2 }]);
    const history = (await api.get('/v1/progress/history').set(...candidate).expect(200)).body;
    expect(history.items).toEqual(expect.arrayContaining([expect.objectContaining({ id: saved.id, status: 'COMPLETED' })]));
    expect(history.items.every((item: { total: number }) => item.total > 0)).toBe(true);
    expect(history.next).toBeNull();
    await api.get('/v1/progress/history').set(...stranger).query({ after: saved.id }).expect(404);
  }, 30_000);

  it('downloads published practice packs and reconciles offline events exactly once', async () => {
    const api = request(app!.getHttpServer());
    const learner = authHeaders('offline');
    const stranger = authHeaders('stranger');
    const admin = authHeaders('reviewer');
    const writer = authHeaders('editor');
    const name = 'Offline ' + randomUUID();
    const subject = (await api.post('/v1/admin/subjects').set(...admin).send({ name }).expect(201)).body;
    const topic = (await api.post('/v1/admin/subjects/' + subject.id + '/topics')
      .set(...admin).send({ chapterNumber: 1, name: 'မြန်မာ' }).expect(201)).body;
    const png = await sharp({ create: { width: 32, height: 32, channels: 3, background: 'white' } }).png().toBuffer();
    const asset = (await api.post('/v1/admin/assets').set(...writer).field('alt', 'Offline diagram')
      .attach('image', png, { filename: 'diagram.png', contentType: 'image/png' }).expect(201)).body;
    const input = { topicId: topic.id, prompt: 'မေးခွန်း အော့ဖ်လိုင်း', explanation: 'Original explanation',
      imageId: asset.id, options: [{ text: 'Correct', isCorrect: true }, { text: 'Incorrect', isCorrect: false }] };
    const draft = (await api.post('/v1/admin/questions').set(...writer).send(input).expect(201)).body;
    const questionUrl = '/v1/admin/questions/' + draft.questionId;
    async function publish(version: number) {
      const submitted = (await api.post(questionUrl + '/submit-review').set(...writer).send({ version }).expect(201)).body;
      const approved = (await api.post(questionUrl + '/approve').set(...admin).send({ version: submitted.version }).expect(201)).body;
      return (await api.post(questionUrl + '/publish').set(...admin).send({ version: approved.version }).expect(201)).body;
    }
    await api.get('/v1/offline/packs').expect(401);
    await api.get('/v1/offline/packs').set(...learner).query({ q: name }).expect(200, { items: [], next: null });
    const original = await publish(draft.version);
    const packs = (await api.get('/v1/offline/packs').set(...learner).query({ q: name }).expect(200)).body.items;
    expect(packs).toHaveLength(2);
    await api.get('/v1/offline/packs').set(...learner).set('X-Reed-Catalog-Size', '100')
      .query({ q: name }).expect(200, { items: packs, next: null });
    const id = 't.' + topic.id + '.0.v2';
    expect(packs).toContainEqual(expect.objectContaining({ id, count: 1 }));
    const filtered = (await api.get('/v1/offline/packs').set(...learner).query({ q: name, difficulty: 'MEDIUM' }).expect(200)).body;
    expect(filtered.items).toContainEqual(expect.objectContaining({ id: id.replace('.v2', '.MEDIUM.v2'), count: 1 }));
    await api.get('/v1/offline/packs').set(...learner).query({ q: name, difficulty: 'EASY' }).expect(200, { items: [], next: null });
    const pack = '/v1/offline/packs/' + id;
    const manifest = (await api.get(pack + '/manifest').set(...learner).expect(200)).body;
    const response = await api.get(pack + '/content').set(...learner).set('Accept-Encoding', 'gzip')
      .query({ version: manifest.version, revisions: original.id }).expect(200);
    expect(response.headers['content-encoding']).toBe('gzip');
    const entry = response.body.items[0];
    expect(sha256(entry.payload)).toBe(manifest.items[0].checksum);
    expect(sha256(original.id + ':' + entry.checksum)).toBe(manifest.checksum);
    const content = JSON.parse(entry.payload);
    expect(content.options[0].isCorrect).toBe(true);
    expect(content.explanation).toBe('Original explanation');
    const diagram = await api.get(pack + '/assets/' + asset.id).set(...learner).expect(200);
    expect(sha256(diagram.body)).toBe(manifest.assets[0].checksum);
    await api.get('/v1/offline/changes').set(...stranger).query({ packId: id, cursor: manifest.cursor }).expect(409);
    const unchanged = await api.get('/v1/offline/changes').set(...learner).query({ packId: id, cursor: manifest.cursor }).expect(200);
    expect(unchanged.body.unchanged).toBe(true);

    const next = (await api.post(questionUrl + '/transitions').set(...writer)
      .send({ version: original.version, action: 'revise' }).expect(201)).body;
    const revised = (await api.patch(questionUrl).set(...writer)
      .send({ version: next.version, explanation: 'Updated explanation' }).expect(200)).body;
    const current = await publish(revised.version);
    const delta = (await api.get('/v1/offline/changes').set(...learner).query({ packId: id, cursor: manifest.cursor }).expect(200)).body;
    expect(delta.removedRevisionIds).toEqual([original.id]);
    expect(delta.manifest.items).toMatchObject([{ revisionId: current.id }]);
    await api.get(pack + '/content').set(...learner).query({ version: manifest.version, revisions: original.id }).expect(409);

    const eventUrl = '/v1/sync/events';
    const time = new Date().toISOString();
    const sessionId = randomUUID();
    const itemId = randomUUID();
    const start = { eventId: randomUUID(), type: 'PRACTICE_START', sessionId, subjectId: subject.id,
      startedAt: time, items: [{ itemId, revisionId: original.id }] };
    const answer = { eventId: randomUUID(), type: 'PRACTICE_ANSWER', sessionId, itemId,
      optionIds: [content.options[0].id], answeredAt: time };
    const finish = { eventId: randomUUID(), type: 'PRACTICE_COMPLETE', sessionId, completedAt: time };
    const bookmark = { eventId: randomUUID(), type: 'BOOKMARK_SET', questionId: draft.questionId, bookmarked: true };
    const invalid = { eventId: randomUUID(), type: 'EXAM_RESULT' };
    const batch = { events: [start, invalid, answer, finish, bookmark] };
    const [first, replay] = await Promise.all([
      api.post(eventUrl).set(...learner).send(batch).expect(201),
      api.post(eventUrl).set(...learner).send(batch).expect(201),
    ]);
    expect(first.body).toEqual(replay.body);
    expect(first.body.results.map((ack: { status: string }) => ack.status))
      .toEqual(['ACCEPTED', 'REJECTED', 'ACCEPTED', 'ACCEPTED', 'ACCEPTED']);
    expect(await db.practiceSession.findUnique({ where: { id: sessionId }, select: { source: true } })).toEqual({ source: 'OFFLINE' });
    expect(await db.answer.count({ where: { itemId } })).toBe(1);
    await api.get('/v1/practice/sessions/' + sessionId + '/result').set(...stranger).expect(404);
    const historical = (await api.get('/v1/practice/sessions/' + sessionId + '/result').set(...learner).expect(200)).body;
    expect(historical.items[0].feedback.explanation).toBe('Original explanation');
    expect(historical.result).toMatchObject({ answered: 1, correct: 1 });
    await api.put('/v1/practice/sessions/' + sessionId + '/items/' + itemId + '/answer').set(...learner)
      .send({ optionIds: answer.optionIds }).expect(404);
    const foreign = (await api.post(eventUrl).set(...stranger).send({ events: [answer] }).expect(201)).body.results;
    expect(foreign).toMatchObject([{ eventId: answer.eventId, status: 'REJECTED', code: 'SESSION_UNAVAILABLE' }]);
    const state = (await api.get('/v1/progress/sync').set(...learner).expect(200)).body;
    expect(state.summary).toMatchObject({ answered: 1, correct: 1 });
    expect(state.bookmarks).toEqual([{ questionId: draft.questionId, bookmarked: true }]);
    await api.get('/v1/progress/sync').set(...stranger).query({ cursor: state.cursor }).expect(409);
    await api.delete('/v1/bookmarks/' + draft.questionId).set(...learner).expect(200);
    const updates = (await api.get('/v1/progress/sync').set(...learner).query({ cursor: state.cursor }).expect(200)).body;
    expect(updates.bookmarks).toEqual([{ questionId: draft.questionId, bookmarked: false }]);
    const mutated = (await api.post(eventUrl).set(...learner).send({ events: [{ ...bookmark, bookmarked: false }] }).expect(201)).body;
    expect(mutated.results).toMatchObject([{ status: 'REJECTED', code: 'EVENT_ID_REUSED' }]);
    await api.post(questionUrl + '/archive').set(...admin).send({ version: current.version }).expect(201);
    const tombstone = (await api.get('/v1/offline/changes').set(...learner)
      .query({ packId: id, cursor: delta.manifest.cursor }).expect(200)).body;
    expect(tombstone.manifest.count).toBe(0);
    expect(tombstone.removedRevisionIds).toEqual([current.id]);
  }, 30_000);

  it('verifies one official entry per learner and rates actual peers exactly once after Yangon midnight', async () => {
    const api = request(app!.getHttpServer());
    const admin = authHeaders('root');
    const reviewer = authHeaders('reviewer');
    const ranked = ['rankedA', 'rankedB', 'rankedC', 'rankedD', 'rankedLate'] as const;
    const clock = app!.get(LearningClock);
    const day = '2026-09-13'; // Sunday in Myanmar
    let now = new Date('2026-09-12T17:29:59.000Z');
    const mocked = vi.spyOn(clock, 'now').mockImplementation(async () => now);
    try {
      const subject = (await api.post('/v1/admin/subjects').set(...admin).send({ name: 'Ranked ' + randomUUID() }).expect(201)).body;
      const topic = (await api.post('/v1/admin/subjects/' + subject.id + '/topics').set(...admin).send({ chapterNumber: 1, name: 'အဆင့်သတ်မှတ်' }).expect(201)).body;
      const question = { topicId: topic.id, prompt: 'Ranked နမူနာ ' + randomUUID(), explanation: 'Protected answer key',
        options: [{ text: 'မှန်', isCorrect: true }, { text: 'မှား', isCorrect: false }] };
      await api.post('/v1/admin/questions/ranked').set(...authHeaders('learner')).send(question).expect(403);
      const draft = (await api.post('/v1/admin/questions/ranked').set(...admin).send(question).expect(201)).body;
      const cms = '/v1/admin/questions/' + draft.questionId;
      const submitted = (await api.post(cms + '/submit-review').set(...admin).send({ version: draft.version }).expect(201)).body;
      const approved = (await api.post(cms + '/approve').set(...reviewer).send({ version: submitted.version }).expect(201)).body;
      const published = (await api.post(cms + '/publish').set(...reviewer).send({ version: approved.version }).expect(201)).body;
      await api.get(cms).set(...authHeaders('writer')).expect(200);
      await api.get(cms + '/revisions/' + published.id).set(...authHeaders('writer')).expect(200);
      const publicCopy = (await api.post('/v1/admin/questions').set(...admin).send(question).expect(201)).body;
      const publicPath = '/v1/admin/questions/' + publicCopy.questionId;
      const publicReview = (await api.post(publicPath + '/submit-review').set(...admin).send({ version: publicCopy.version }).expect(201)).body;
      const publicApproved = (await api.post(publicPath + '/approve').set(...reviewer).send({ version: publicReview.version }).expect(201)).body;
      await api.post(publicPath + '/publish').set(...reviewer).send({ version: publicApproved.version }).expect(409);
      const learner = authHeaders('rankedA');
      const count = (await api.get('/v1/questions/available-count').set(...learner).query({ subjectId: subject.id }).expect(200)).body;
      expect(count.count).toBe(0);
      const packs = (await api.get('/v1/offline/packs').set(...learner).query({ q: subject.name }).expect(200)).body;
      expect(packs.items).toEqual([]);
      const forged = { type: 'PRACTICE_START', eventId: randomUUID(), sessionId: randomUUID(), subjectId: subject.id,
        startedAt: new Date().toISOString(), items: [{ itemId: randomUUID(), revisionId: published.id }] };
      const offline = (await api.post('/v1/sync/events').set(...learner).send({ events: [forged, {
        ...forged, eventId: randomUUID(), competitionEventId: randomUUID(),
      }] }).expect(201)).body;
      expect(offline.results.map((item: { status: string }) => item.status)).toEqual(['REJECTED', 'REJECTED']);

      const desk = '/v1/admin/competitions';
      await api.get(desk).set(...authHeaders('writer')).expect(200);
      const seasonInput = { name: 'ရာသီ ၁', startDay: '2026-09-01', endDayExclusive: '2026-10-01' };
      const season = (await api.post(desk + '/seasons').set(...admin).send(seasonInput).expect(201)).body;
      await api.post(desk + '/seasons').set(...admin).send(seasonInput).expect(409);
      const eventInput = { title: 'နေ့စဉ် အမှတ်ပြိုင်ပွဲ', day, seasonId: season.id, subjectId: subject.id,
        revisionIds: [published.id], durationMinutes: 1, scoring: { correct: 2, incorrect: -1, unanswered: 0 } };
      await api.post(desk).set(...admin).send({ ...eventInput, revisionIds: [publicApproved.id] }).expect(409);
      const event = (await api.post(desk).set(...admin).send(eventInput).expect(201)).body;
      const duplicate = (await api.post(desk).set(...admin).send({ ...eventInput, title: 'Duplicate' }).expect(201)).body;
      const adminEvent = desk + '/' + event.id;
      const competitions = '/v1/competitions';
      const url = competitions + '/' + event.id;
      await api.get(url).set(...learner).expect(404);
      await api.post(adminEvent + '/publish').set(...admin).expect(201);
      await api.post(desk + '/' + duplicate.id + '/publish').set(...admin).expect(409);
      await api.patch(adminEvent).set(...admin).send(eventInput).expect(409);
      await api.get(competitions + '/active').expect(401);
      expect((await api.get(competitions + '/active').set(...learner).expect(200)).body.event).toBeNull();
      expect((await api.get(competitions + '/upcoming').set(...learner).expect(200)).body.event.id).toBe(event.id);
      await api.post(url + '/enter').set(...learner).expect(409);

      now = new Date('2026-09-12T17:30:00.000Z');
      const active = (await api.get(competitions + '/active').set(...learner).expect(200)).body.event;
      expect(active).toMatchObject({ id: event.id, status: 'ACTIVE', startsAt: now.toISOString(),
        endsAt: '2026-09-13T17:30:00.000Z', canEnter: true });
      expect(active).not.toHaveProperty('questions');
      const config = app!.get<ReturnType<typeof loadEnvironment>>(ENV);
      const priorPolicy = config.MEMBERSHIP_POLICY_ENABLED;
      config.MEMBERSHIP_POLICY_ENABLED = true;
      const [first, replay] = await (async () => {
        try {
          await db.dailyQuestionAllowance.create({ data: { userId: accounts[ranked[0]], day: new Date(day), used: 10 } });
          return await Promise.all([
            api.post(url + '/enter').set(...learner).expect(201),
            api.post(url + '/enter').set(...learner).expect(201),
          ]);
        } finally {
          config.MEMBERSHIP_POLICY_ENABLED = priorPolicy;
        }
      })();
      const spent = await db.dailyQuestionAllowance.findUniqueOrThrow({
        where: { userId_day: { userId: accounts[ranked[0]], day: new Date(day) } },
      });
      expect(spent.used).toBe(10);
      expect(replay.body.id).toBe(first.body.id);
      expect(first.body).toMatchObject({ competitionEventId: event.id, deadline: '2026-09-12T17:31:00.000Z' });
      const sessions = [first.body];
      for (const account of ranked.slice(1, 4)) sessions.push((await api.post(url + '/enter').set(...authHeaders(account)).expect(201)).body);
      const activeItem = first.body.items[0];
      expect(activeItem.revision.id).toBe(published.id);
      expect(activeItem.revision).not.toHaveProperty('explanation');
      expect(activeItem.revision.options[0]).not.toHaveProperty('isCorrect');
      await api.get('/v1/exams/' + first.body.id).set(...authHeaders('rankedB')).expect(404);
      await api.get(url + '/result').set(...authHeaders('rankedLate')).expect(404);
      await api.put('/v1/exams/' + first.body.id + '/answers/' + activeItem.id).set(...learner)
        .send({ optionIds: [randomUUID()] }).expect(400);
      for (const [index, session] of sessions.entries()) {
        const item = session.items[0];
        expect(item.revision.id).toBe(published.id);
        await api.put('/v1/exams/' + session.id + '/answers/' + item.id).set(...authHeaders(ranked[index]!))
          .send({ optionIds: [item.revision.options[index === 1 ? 1 : 0].id] }).expect(200);
      }
      const examSubmit = '/v1/exams/' + first.body.id + '/submit';
      await api.post(examSubmit).set(...learner)
        .send({ expectedAnswers: [{ itemId: activeItem.id, optionIds: [] }] }).expect(409);
      const checkedSubmit = { expectedAnswers: [{ itemId: activeItem.id, optionIds: [activeItem.revision.options[0].id] }] };
      const submits = await Promise.all([
        api.post(url + '/submit').set(...learner).expect(201),
        api.post(examSubmit).set(...learner).send(checkedSubmit).expect(201),
      ]);
      expect(submits[0]!.body).toMatchObject({ entry: { status: 'VERIFIED', score: 2 }, ratingStatus: 'PENDING' });
      expect(submits[1]!.body.items[0].feedback).toBeNull();
      await api.post(url + '/submit').set(...authHeaders('rankedB')).expect(201);
      const disqualified = (await api.post(url + '/submit').set(...authHeaders('rankedD')).expect(201)).body.entry;
      await api.post('/v1/admin/competition-entries/' + disqualified.id + '/invalidate').set(...admin)
        .send({ reason: 'Evidence reviewed' }).expect(201);
      await api.get('/v1/leaderboards/daily').set(...learner).query({ limit: 101 }).expect(400);
      const provisional = (await api.get('/v1/leaderboards/daily').set(...learner)
        .query({ eventId: event.id, limit: 1 }).expect(200)).body;
      expect(provisional).toMatchObject({ status: 'ACTIVE', rows: [{ rank: 1, points: 2, isMe: true }], next: 1 });
      expect((await api.get('/v1/leaderboards/daily').set(...learner).query({ eventId: event.id, limit: 1, offset: 1 }).expect(200))
        .body).toMatchObject({ rows: [{ rank: 2, points: -1, isMe: false }], me: { rank: 1 } });
      expect(await db.userRating.count({ where: { seasonId: season.id } })).toBe(0);

      now = new Date('2026-09-13T17:29:59.000Z');
      await api.post(url + '/enter').set(...authHeaders('rankedLate')).expect(410);
      now = new Date('2026-09-13T17:30:00.000Z');
      await Promise.all([
        api.post(adminEvent + '/reconcile').set(...admin).expect(201),
        api.post(adminEvent + '/reconcile').set(...admin).expect(201),
        api.get('/v1/leaderboards/elo').set(...learner).expect(200),
      ]);
      expect(await db.ratedMatch.count({ where: { eventId: event.id } })).toBe(1);
      expect(await db.ratingEvent.count({ where: { match: { eventId: event.id } } })).toBe(2);
      expect(await db.competitionEntry.count({ where: { eventId: event.id, status: 'VERIFIED' } })).toBe(3);
      const final = (await api.get('/v1/leaderboards/daily').set(...learner)
        .query({ eventId: event.id, near: true, limit: 10 }).expect(200)).body;
      expect(final).toMatchObject({ status: 'FINALIZED', rows: [{ points: 2 }, { points: 2 }, { points: -1 }], me: { rank: 1 } });
      const pastWeek = (await api.get('/v1/leaderboards/weekly').set(...learner).query({ day }).expect(200)).body;
      expect(pastWeek).toMatchObject({ status: 'FINALIZED', endsAt: now.toISOString(), rows: [
        { points: 2, participation: 1 }, { points: 2, participation: 1 }, { points: -1, participation: 1 },
      ] });
      const newWeek = (await api.get('/v1/leaderboards/weekly').set(...learner).expect(200)).body;
      expect(newWeek).toMatchObject({ rows: [], startsAt: now.toISOString() });
      expect((await api.get('/v1/leaderboards/elo').set(...learner).query({ seasonId: season.id }).expect(200)).body.rows)
        .toMatchObject([{ rank: 1, rating: 1012, isMe: true }, { rank: 2, rating: 988, isMe: false }]);
      const photoRoute = '/v1/me/profile-photo';
      const sharingRoute = photoRoute + '/ranking-visibility';
      const shareOwner = authHeaders('rankedB');
      const photo = await sharp({ create: { width: 256, height: 256, channels: 3, background: '#304096' } }).png().toBuffer();
      const upload = await api.put(photoRoute).set(...shareOwner).attach('photo', photo, 'profile.png').expect(200)
        .expect('X-Reed-Photo-Shared', 'false');
      const version = upload.headers.etag;
      if (!version) throw new Error('Ranking photo upload must return an ETag');
      const dailyPhotoBoard = () => api.get('/v1/leaderboards/daily').set(...learner).set('X-Reed-Ranking-Photos', 'true')
        .query({ eventId: event.id }).expect(200);
      expect((await dailyPhotoBoard()).body.rows.every((row: object) => !Object.hasOwn(row, 'photoThumbnail'))).toBe(true);
      await api.put(sharingRoute).set(...learner).set('If-Match', version).send({ shared: true }).expect(404);
      await api.put(sharingRoute).set(...shareOwner).send({ shared: true }).expect(409);
      await api.put(sharingRoute).set(...shareOwner).set('If-Match', version).send({ shared: true }).expect(200, { shared: true });
      await api.get(photoRoute).set(...shareOwner).expect('X-Reed-Photo-Shared', 'true').expect('ETag', version).expect(200);
      await api.get(photoRoute).set(...learner).expect(404);
      const sharedBoards = await Promise.all([
        dailyPhotoBoard(),
        api.get('/v1/leaderboards/weekly').set(...learner).set('X-Reed-Ranking-Photos', 'true').query({ day }).expect(200),
        api.get('/v1/leaderboards/elo').set(...learner).set('X-Reed-Ranking-Photos', 'true').query({ seasonId: season.id }).expect(200),
      ]);
      for (const { body } of sharedBoards) {
        const sharedRows = body.rows.filter((row: { photoThumbnail?: string }) => row.photoThumbnail);
        expect(sharedRows).toHaveLength(1);
        expect(sharedRows[0]).not.toHaveProperty('userId');
        const thumbnail = Buffer.from(sharedRows[0].photoThumbnail, 'base64');
        expect(thumbnail.length).toBeLessThan(upload.body.length);
        expect(await sharp(thumbnail).metadata()).toMatchObject({ format: 'webp', width: 80, height: 80 });
      }
      const plain = await api.get('/v1/leaderboards/daily').set(...learner).query({ eventId: event.id }).expect(200);
      expect(plain.body.rows).toEqual((await dailyPhotoBoard()).body.rows.map(({ photoThumbnail: _photo, ...row }: {
        photoThumbnail?: string;
      }) => row));
      await api.put(sharingRoute).set(...shareOwner).send({ shared: false }).expect(200, { shared: false });
      expect((await dailyPhotoBoard()).body.rows.every((row: object) => !Object.hasOwn(row, 'photoThumbnail'))).toBe(true);
      await api.put(sharingRoute).set(...shareOwner).set('If-Match', version).send({ shared: true }).expect(200);
      const replacement = await sharp(photo).negate().png().toBuffer();
      const replaced = await api.put(photoRoute).set(...shareOwner).attach('photo', replacement, 'profile.png').expect(200)
        .expect('X-Reed-Photo-Shared', 'false');
      await api.put(sharingRoute).set(...shareOwner).set('If-Match', version).send({ shared: true }).expect(409);
      expect((await dailyPhotoBoard()).body.rows.every((row: object) => !Object.hasOwn(row, 'photoThumbnail'))).toBe(true);
      const replacementVersion = replaced.headers.etag;
      if (!replacementVersion) throw new Error('Replacement photo must return an ETag');
      await api.put(sharingRoute).set(...shareOwner).set('If-Match', replacementVersion).send({ shared: true }).expect(200);
      // The previous API only updated the full bytes. A rollback must still clear the thumbnail on replacement.
      await db.profilePhoto.update({ where: { userId: accounts.rankedB }, data: { bytes: new Uint8Array(upload.body) } });
      expect((await dailyPhotoBoard()).body.rows.every((row: object) => !Object.hasOwn(row, 'photoThumbnail'))).toBe(true);
      expect((await api.get('/v1/ratings/me/history').set(...learner).expect(200)).body.items).toMatchObject([
        { ratingBefore: 1000, ratingAfter: 1012, delta: 12, calculationVersion: 1, outcome: 1, event: { id: event.id } },
      ]);
      expect((await api.get('/v1/ratings/seasons').set(...learner).expect(200)).body.items).toMatchObject([{ id: season.id }]);
      const results = await Promise.all(ranked.slice(0, 4).map((account) => api.get(url + '/result').set(...authHeaders(account)).expect(200)));
      expect(results.map(({ body }) => body.ratingStatus).sort()).toEqual(['RATED', 'RATED', 'UNRATED', 'UNRATED']);
      const profile = (await api.get('/v1/competitive-profile/me').set(...learner).expect(200)).body;
      expect(profile).toMatchObject({ season: { id: season.id }, rating: 1012, league: { name: 'Silver' },
        achievements: expect.arrayContaining([expect.objectContaining({ code: 'FIRST_COMPETITION' }),
          expect.objectContaining({ code: 'FIRST_WIN' })]) });
      expect((await api.get('/v1/ratings/me').set(...learner).expect(200)).body).toEqual(profile);
      const [entries, logs] = await Promise.all([
        api.get(adminEvent + '/entries').set(...admin).expect(200), api.get(adminEvent + '/audit').set(...admin).expect(200),
      ]);
      const observed = entries.body.find((row: { userId: string }) => row.userId === accounts.rankedA).signals;
      expect(observed.map((row: { kind: string }) => row.kind)).toEqual(expect.arrayContaining([
        'SHORT_DURATION', 'ENTRY_REPLAY', 'SUBMISSION_REPLAY', 'INVALID_ANSWER',
      ]));
      expect(logs.body).toEqual(expect.arrayContaining([expect.objectContaining({
        action: 'COMPETITION_INVALIDATE', data: { reason: 'Evidence reviewed', entryId: disqualified.id },
      })]));
      await api.post(adminEvent + '/cancel').set(...admin).send({ reason: 'Too late' }).expect(409);
      await api.post('/v1/admin/competition-entries/' + results[0]!.body.entry.id + '/invalidate').set(...admin)
        .send({ reason: 'Too late' }).expect(409);
      expect(await db.progression.count({ where: { subjectId: subject.id } })).toBe(0);
      const history = (await api.get('/v1/competitive-profile/me/history').set(...learner).expect(200)).body;
      expect(history.items).toMatchObject([{ event: { id: event.id }, status: 'VERIFIED' }]);
      await expect(db.competitionQuestion.deleteMany({ where: { eventId: event.id } })).rejects.toThrow();
      await expect(db.competitionEntry.update({ where: { id: results[0]!.body.entry.id }, data: { score: 90 } })).rejects.toThrow();
      await expect(db.ratedMatch.updateMany({ where: { eventId: event.id }, data: { result: 0 } })).rejects.toThrow();
      await expect(db.ratingEvent.deleteMany({ where: { match: { eventId: event.id } } })).rejects.toThrow();

      const monday = (await api.post(desk).set(...admin).send({
        ...eventInput, day: '2026-09-14', title: 'Cancellation and eligibility', minimumCompletedPractice: 1,
      }).expect(201)).body;
      const mondayAdmin = desk + '/' + monday.id;
      const mondayEvent = competitions + '/' + monday.id;
      await api.post(mondayAdmin + '/publish').set(...admin).expect(201);
      await api.post(mondayEvent + '/enter').set(...learner).expect(403);
      const ordinary = (await api.post('/v1/admin/questions').set(...admin)
        .send({ ...question, prompt: 'Public ' + randomUUID() }).expect(201)).body;
      const ordinaryUrl = '/v1/admin/questions/' + ordinary.questionId;
      const queued = (await api.post(ordinaryUrl + '/submit-review').set(...admin).send({ version: ordinary.version }).expect(201)).body;
      const accepted = (await api.post(ordinaryUrl + '/approve').set(...reviewer).send({ version: queued.version }).expect(201)).body;
      await api.post(ordinaryUrl + '/publish').set(...reviewer).send({ version: accepted.version }).expect(201);
      const practice = (await api.post('/v1/practice/sessions').set(...learner)
        .send({ subjectId: subject.id, questionCount: 1, requestId: randomUUID() }).expect(201)).body;
      await api.put('/v1/practice/sessions/' + practice.id + '/items/' + practice.items[0].id + '/answer')
        .set(...learner).send({ optionId: practice.items[0].revision.options[0].id }).expect(200);
      const admitted = (await api.post(mondayEvent + '/enter').set(...learner).expect(201)).body;
      await api.post(mondayAdmin + '/cancel').set(...admin).send({ reason: 'Defective question across all seats' }).expect(201);
      expect((await api.get(mondayEvent + '/result').set(...learner).expect(200)).body)
        .toMatchObject({ event: { status: 'CANCELLED' }, entry: { status: 'INVALIDATED' }, ratingStatus: 'UNRATED' });
      expect(await db.practiceSession.findUnique({ where: { id: admitted.id }, select: { completedAt: true } }))
        .toEqual({ completedAt: now });
      await api.post(mondayEvent + '/enter').set(...authHeaders('rankedLate')).expect(410);
      expect(await db.ratedMatch.count({ where: { eventId: monday.id } })).toBe(0);

      const tuesday = (await api.post(desk).set(...admin).send({
        ...eventInput, day: '2026-09-15', title: 'Tuesday',
      }).expect(201)).body;
      const wednesdayInput = { ...eventInput, day: '2026-09-16', title: 'Wednesday' };
      const wednesday = (await api.post(desk).set(...admin).send(wednesdayInput).expect(201)).body;
      await api.post(desk + '/' + tuesday.id + '/publish').set(...admin).expect(201);
      await api.post(desk + '/' + wednesday.id + '/publish').set(...admin).expect(409);
      const alternative = (await api.post('/v1/admin/questions/ranked').set(...admin)
        .send({ ...question, prompt: 'Different ranked prompt ' + randomUUID() }).expect(201)).body;
      const alternativeUrl = '/v1/admin/questions/' + alternative.questionId;
      const alternativeQueued = (await api.post(alternativeUrl + '/submit-review').set(...admin)
        .send({ version: alternative.version }).expect(201)).body;
      const alternativeApproved = (await api.post(alternativeUrl + '/approve').set(...reviewer)
        .send({ version: alternativeQueued.version }).expect(201)).body;
      const alternativePublished = (await api.post(alternativeUrl + '/publish').set(...reviewer)
        .send({ version: alternativeApproved.version }).expect(201)).body;
      await api.patch(desk + '/' + wednesday.id).set(...admin)
        .send({ ...wednesdayInput, revisionIds: [alternativePublished.id] }).expect(200);
      await api.post(desk + '/' + wednesday.id + '/publish').set(...admin).expect(201);
      const sit = async (id: string, account: 'rankedA' | 'rankedB', option: number) => {
        const path = competitions + '/' + id;
        const actor = authHeaders(account);
        const run = (await api.post(path + '/enter').set(...actor).expect(201)).body;
        await api.put('/v1/exams/' + run.id + '/answers/' + run.items[0].id).set(...actor)
          .send({ optionIds: [run.items[0].revision.options[option].id] }).expect(200);
        await api.post(path + '/submit').set(...actor).expect(201);
      };
      now = new Date('2026-09-14T17:30:00.000Z');
      await sit(tuesday.id, 'rankedA', 0);
      now = new Date('2026-09-15T17:30:00.000Z');
      await sit(wednesday.id, 'rankedA', 0);
      await sit(wednesday.id, 'rankedB', 1);
      now = new Date('2026-09-16T17:30:00.000Z');
      expect((await api.post(desk + '/' + wednesday.id + '/reconcile').set(...admin).expect(201)).body.status)
        .toBe('FINALIZING');
      await api.post(desk + '/' + tuesday.id + '/reconcile').set(...admin).expect(201);
      const totals = (await api.get('/v1/leaderboards/weekly').set(...learner).expect(200)).body;
      expect(totals.rows).toMatchObject([{ points: 4, participation: 2, isMe: true }, { points: -1, participation: 1 }]);
      expect(await db.ratedMatch.count({ where: { eventId: tuesday.id } })).toBe(0);
      expect(await db.ratedMatch.count({ where: { eventId: wednesday.id, processedAt: { not: null } } })).toBe(1);
      expect(await db.competitionSignal.count({ where: { kind: 'REPEAT_OPPONENT', entry: { eventId: wednesday.id } } })).toBe(2);
      expect(await db.competitionAchievement.count({
        where: { seasonId: season.id, userId: accounts.rankedA, code: 'THREE_COMPETITIONS' },
      })).toBe(1);
    } finally { mocked.mockRestore(); }
  }, 45_000);

  it.skipIf(process.env.RUN_UPGRADE_TEST !== '1')('backfills a Phase 1 publication, selection, report, and result', async () => {
    const api = request(app!.getHttpServer());
    const prefix = 'aa000000-0000-4000-8000-0000000000';
    const head = await db.question.findUniqueOrThrow({ where: { id: prefix + '04' }, include: { publishedRevision: true } });
    expect(head.publishedRevisionId).toBe(prefix + '05');
    expect(head.headRevisionId).toBe(prefix + '05');
    expect(head.publishedRevision?.approvedAt).toBeInstanceOf(Date);
    expect(head.publishedRevision?.reviewerId).toBeNull();
    expect(head.publishedRevision?.topicId).toBe(prefix + '03');
    const outcome = (await api.get('/v1/practice/sessions/' + prefix + '08').set(...authHeaders('upgrade')).expect(200)).body;
    expect(outcome).toMatchObject({ total: 1, answered: 1, correct: 1 });
    // The Phase 1 fixture predates chapter access. Verify the gate before assigning its free chapter.
    await api.put('/v1/practice/sessions/' + prefix + '08' + '/items/' + prefix + '09' + '/answer')
      .set(...authHeaders('upgrade')).send({ optionId: prefix + '06' }).expect(403);
    await db.topic.update({ where: { id: prefix + '03' }, data: { chapterNumber: 1 } });
    const repeated = (await api.put('/v1/practice/sessions/' + prefix + '08' + '/items/' + prefix + '09' + '/answer')
      .set(...authHeaders('upgrade')).send({ optionId: prefix + '06' }).expect(200)).body;
    expect(repeated.isCorrect).toBe(true);
    const legacyReports = (await api.get('/v1/me/question-reports').set(...authHeaders('upgrade')).expect(200)).body.items;
    expect(legacyReports[0]).toMatchObject({ id: prefix + '10', reasonCode: 'OTHER', reason: 'စာလုံးပေါင်း စစ်ပေးပါ။' });
  });
});
