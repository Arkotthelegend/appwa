import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { seedRoles } from '../prisma/roles';
import { runCurriculumBackfill } from '../prisma/backfill-curriculum';
import { AppModule, configureApp } from '../src/app';
import { FirebaseAuth } from '../src/auth';
import { ENV, loadEnvironment } from '../src/config';
import { Database } from '../src/database';
import { LearningClock } from '../src/learning-clock';

describe.skipIf(process.env.RUN_DB_TESTS !== '1')('curriculum grade and combination integration', () => {
  const project = 'curriculum-integration';
  const adminId = randomUUID();
  const reviewerId = randomUUID();
  const learnerBio10 = randomUUID();
  const learnerEco11 = randomUUID();
  const learnerHistory = randomUUID();
  const auth = (id: string) => ['Authorization', 'Bearer fixture.' + id + '.signature'] as const;
  let now = new Date('2026-12-08T10:00:00+06:30');
  let app: INestApplication;
  let db: Database;
  const api = () => request(app.getHttpServer());

  const subjectIds: Record<string, string> = {};
  const topicIds: Record<string, string> = {};
  const questionIds: Record<string, string> = {};

  async function seedSubjectWithQuestion(
    key: string,
    name: string,
    schoolGrade: 'G10' | 'G11' | 'G12',
    curriculumSubject: 'MATHEMATICS' | 'BIOLOGY' | 'ECONOMICS',
  ) {
    const subRes = await api()
      .post('/v1/admin/subjects')
      .set(...auth(adminId))
      .send({ name, schoolGrade, curriculumSubject })
      .expect(201);
    subjectIds[key] = subRes.body.id;

    const topicRes = await api()
      .post(`/v1/admin/subjects/${subRes.body.id}/topics`)
      .set(...auth(adminId))
      .send({ name: `${name} Topic`, chapterNumber: 1 })
      .expect(201);
    topicIds[key] = topicRes.body.id;

    const qRes = await api()
      .post('/v1/admin/questions')
      .set(...auth(adminId))
      .send({
        topicId: topicRes.body.id,
        prompt: `Curriculum test question for ${key} ${randomUUID()}`,
        explanation: 'Explanation text.',
        options: [
          { text: 'Correct choice', isCorrect: true },
          { text: 'Wrong choice', isCorrect: false },
        ],
      })
      .expect(201);
    questionIds[key] = qRes.body.questionId;

    const sub = await api()
      .post(`/v1/admin/questions/${qRes.body.questionId}/submit-review`)
      .set(...auth(adminId))
      .send({ version: qRes.body.version ?? 1 })
      .expect(201);
    await api()
      .post(`/v1/admin/questions/${qRes.body.questionId}/approve-publish`)
      .set(...auth(reviewerId))
      .send({ version: sub.body.version })
      .expect(201);
  }

  beforeAll(async () => {
    vi.stubEnv('FIREBASE_PROJECT_ID', project);
    vi.stubEnv('FIREBASE_API_KEY', 'curriculum_fixture_firebase_key');
    vi.stubEnv('CURRICULUM_REQUIRED', 'true');
    const config = { ...loadEnvironment(), CURRICULUM_REQUIRED: true };
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV).useValue(config)
      .overrideProvider(FirebaseAuth).useValue({ verify: async (token: string) => ({ uid: token.split('.')[1] }) })
      .overrideProvider(LearningClock).useValue({ now: async () => now })
      .compile();
    app = module.createNestApplication();
    configureApp(app, config);
    await app.init();
    db = app.get(Database);
    await seedRoles(db);
    await db.appUser.createMany({
      data: [adminId, reviewerId, learnerBio10, learnerEco11, learnerHistory].map((id) => ({
        id,
        firebaseProjectId: project,
        firebaseUid: id,
      })),
    });
    await db.userRole.createMany({
      data: [
        { userId: adminId, roleCode: 'SUPER_ADMIN' },
        { userId: reviewerId, roleCode: 'SUPER_ADMIN' },
      ],
    });

    const suffix = randomUUID().slice(0, 6);
    // Clean any pre-existing curriculum slot collisions from earlier runs by picking unique grade/subject slots or reusing existing
    const existingG10Math = await db.subject.findFirst({ where: { schoolGrade: 'G10', curriculumSubject: 'MATHEMATICS' }, include: { topics: true } });
    if (existingG10Math) {
      subjectIds['G10_MATH'] = existingG10Math.id;
      const t = existingG10Math.topics.find((topic) => topic.chapterNumber === 1) ?? await db.topic.create({ data: { subjectId: existingG10Math.id, name: `T-${suffix}`, chapterNumber: 1 } });
      topicIds['G10_MATH'] = t.id;
      const q = await api().post('/v1/admin/questions').set(...auth(adminId)).send({
        topicId: t.id, prompt: `G10 Math ${suffix}`, explanation: 'Exp',
        options: [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: false }],
      }).expect(201);
      questionIds['G10_MATH'] = q.body.questionId;
      const sub = await api().post(`/v1/admin/questions/${q.body.questionId}/submit-review`).set(...auth(adminId)).send({ version: q.body.version ?? 1 }).expect(201);
      await api().post(`/v1/admin/questions/${q.body.questionId}/approve-publish`).set(...auth(reviewerId)).send({ version: sub.body.version }).expect(201);
    } else {
      await seedSubjectWithQuestion('G10_MATH', `G10 Math ${suffix}`, 'G10', 'MATHEMATICS');
    }

    for (const [key, label, grade, sub] of [
      ['G10_BIO', `G10 Bio ${suffix}`, 'G10', 'BIOLOGY'],
      ['G10_ECO', `G10 Eco ${suffix}`, 'G10', 'ECONOMICS'],
      ['G11_MATH', `G11 Math ${suffix}`, 'G11', 'MATHEMATICS'],
      ['G11_BIO', `G11 Bio ${suffix}`, 'G11', 'BIOLOGY'],
      ['G11_ECO', `G11 Eco ${suffix}`, 'G11', 'ECONOMICS'],
      ['G12_MATH', `G12 Math ${suffix}`, 'G12', 'MATHEMATICS'],
      ['G12_BIO', `G12 Bio ${suffix}`, 'G12', 'BIOLOGY'],
      ['G12_ECO', `G12 Eco ${suffix}`, 'G12', 'ECONOMICS'],
    ] as const) {
      const existing = await db.subject.findFirst({ where: { schoolGrade: grade, curriculumSubject: sub }, include: { topics: true } });
      if (existing) {
        subjectIds[key] = existing.id;
        const t = existing.topics.find((topic) => topic.chapterNumber === 1) ?? await db.topic.create({ data: { subjectId: existing.id, name: `T-${suffix}`, chapterNumber: 1 } });
        topicIds[key] = t.id;
        const q = await api().post('/v1/admin/questions').set(...auth(adminId)).send({
          topicId: t.id, prompt: `${label} Q ${suffix}`, explanation: 'Exp',
          options: [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: false }],
        }).expect(201);
        questionIds[key] = q.body.questionId;
        const sub = await api().post(`/v1/admin/questions/${q.body.questionId}/submit-review`).set(...auth(adminId)).send({ version: q.body.version ?? 1 }).expect(201);
        await api().post(`/v1/admin/questions/${q.body.questionId}/approve-publish`).set(...auth(reviewerId)).send({ version: sub.body.version }).expect(201);
      } else {
        await seedSubjectWithQuestion(key, label, grade, sub);
      }
    }
  }, 30_000);

  afterAll(async () => {
    vi.unstubAllEnvs();
    await app?.close();
  });

  it('requires learners to configure grade and combination before learning activities', async () => {
    const me = await api().get('/v1/me').set(...auth(learnerBio10)).expect(200);
    expect(me.body.schoolGrade).toBeNull();
    expect(me.body.subjectCombination).toBeNull();
    expect(me.body.curriculumRequired).toBe(true);

    await api().get('/v1/subjects').set(...auth(learnerBio10)).expect(409).expect(({ body }) => {
      expect(body.code).toBe('PROFILE_REQUIRED');
    });
    await api().get('/v1/offline/packs').set(...auth(learnerBio10)).expect(409).expect(({ body }) => {
      expect(body.code).toBe('PROFILE_REQUIRED');
    });

    await api()
      .put('/v1/me/curriculum')
      .set(...auth(learnerBio10))
      .send({ schoolGrade: 'G10', subjectCombination: 'BIO' })
      .expect(200)
      .expect(({ body }) => {
        expect(body.schoolGrade).toBe('G10');
        expect(body.subjectCombination).toBe('BIO');
        expect(body.allowedSubjects).toContain('BIOLOGY');
        expect(body.allowedSubjects).not.toContain('ECONOMICS');
      });

    const subjects = await api().get('/v1/subjects').set(...auth(learnerBio10)).expect(200);
    const ids = (subjects.body as { id: string }[]).map((s) => s.id);
    expect(ids).toContain(subjectIds['G10_MATH']);
    expect(ids).toContain(subjectIds['G10_BIO']);
    expect(ids).not.toContain(subjectIds['G10_ECO']);
    expect(ids).not.toContain(subjectIds['G11_MATH']);
    expect(ids).not.toContain(subjectIds['G12_BIO']);
  });

  it('enforces cross-grade and cross-combination access controls on backend endpoints', async () => {
    await api()
      .put('/v1/me/curriculum')
      .set(...auth(learnerEco11))
      .send({ schoolGrade: 'G11', subjectCombination: 'ECO' })
      .expect(200);

    // G11 ECO learner cannot access G11 BIO, G10 MATH, or G12 ECO
    for (const forbiddenKey of ['G11_BIO', 'G10_MATH', 'G12_ECO'] as const) {
      const subId = subjectIds[forbiddenKey]!;
      await api().get(`/v1/subjects/${subId}/topics`).set(...auth(learnerEco11)).expect(403).expect(({ body }) => {
        expect(body.code).toBe('CURRICULUM_FORBIDDEN');
      });
      await api().get('/v1/questions/available-count').query({ subjectId: subId }).set(...auth(learnerEco11)).expect(403);
      await api().post('/v1/practice/sessions').set(...auth(learnerEco11)).send({
        subjectId: subId,
        requestId: randomUUID(),
      }).expect(403);
      await api().post('/v1/exams').set(...auth(learnerEco11)).send({
        subjectId: subId,
        requestId: randomUUID(),
        questionCount: 1,
        durationMinutes: 5,
      }).expect(403);
      await api().get(`/v1/offline/packs/s.${subId}.0.v2/manifest`).set(...auth(learnerEco11)).expect(403);
    }

    // Eligible G11 ECO offline packs are visible, ineligible packs are excluded
    const packs = await api().get('/v1/offline/packs').set(...auth(learnerEco11)).expect(200);
    const packSubjects = new Set((packs.body.items as { subjectId: string }[]).map((p) => p.subjectId));
    expect(packSubjects.has(subjectIds['G11_ECO']!)).toBe(true);
    expect(packSubjects.has(subjectIds['G11_BIO']!)).toBe(false);
    expect(packSubjects.has(subjectIds['G10_MATH']!)).toBe(false);
  });

  it('blocks curriculum change during an active exam and preserves historical results after profile change', async () => {
    await api()
      .put('/v1/me/curriculum')
      .set(...auth(learnerHistory))
      .send({ schoolGrade: 'G10', subjectCombination: 'BIO' })
      .expect(200);

    const examRes = await api()
      .post('/v1/exams')
      .set(...auth(learnerHistory))
      .send({
        subjectId: subjectIds['G10_BIO'],
        requestId: randomUUID(),
        questionCount: 1,
        durationMinutes: 5,
      })
      .expect(201);

    // Changing curriculum while exam is active is blocked
    await api()
      .put('/v1/me/curriculum')
      .set(...auth(learnerHistory))
      .send({ schoolGrade: 'G11', subjectCombination: 'ECO' })
      .expect(409)
      .expect(({ body }) => {
        expect(body.code).toBe('ACTIVE_EXAM_EXISTS');
      });

    // Submit the exam
    await api().post(`/v1/exams/${examRes.body.id}/submit`).set(...auth(learnerHistory)).expect(201);

    // Now profile change succeeds
    await api()
      .put('/v1/me/curriculum')
      .set(...auth(learnerHistory))
      .send({ schoolGrade: 'G11', subjectCombination: 'ECO' })
      .expect(200);

    // Historical exam result and progress remain accessible
    await api().get(`/v1/exams/${examRes.body.id}/result`).set(...auth(learnerHistory)).expect(200);
    const history = await api().get('/v1/progress/history').set(...auth(learnerHistory)).expect(200);
    expect((history.body.items as { id: string }[]).some((r) => r.id === examRes.body.id)).toBe(true);
  });

  it('runs backfill dry-run and detects unmapped or conflicting subjects safely', async () => {
    const suffix = randomUUID().slice(0, 6);
    const unmapped = await db.subject.create({ data: { name: `Grade 12 Chemistry ${suffix}` } });
    // Even if G12 CHEMISTRY slot is empty, verify dry-run does not mutate until apply=true
    const dryRun = await runCurriculumBackfill(db, false);
    const foundDry = dryRun.items.find((item) => item.subjectId === unmapped.id);
    expect(foundDry).toBeDefined();
    expect(foundDry?.classification === 'mappable' || foundDry?.classification === 'conflict').toBe(true);

    const afterDry = await db.subject.findUniqueOrThrow({ where: { id: unmapped.id } });
    expect(afterDry.schoolGrade).toBeNull();

    if (foundDry?.classification === 'mappable') {
      const applied = await runCurriculumBackfill(db, true);
      expect(applied.appliedCount).toBeGreaterThanOrEqual(1);
      const afterApply = await db.subject.findUniqueOrThrow({ where: { id: unmapped.id } });
      expect(afterApply.schoolGrade).toBe('G12');
      expect(afterApply.curriculumSubject).toBe('CHEMISTRY');
      expect(afterApply.applicability).toBe('COMMON');
    }
  });
});
