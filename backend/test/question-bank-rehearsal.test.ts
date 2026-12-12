import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { runCurriculumBackfill } from '../prisma/backfill-curriculum';
import { AppModule, configureApp } from '../src/app';
import { FirebaseAuth } from '../src/auth';
import { ENV, loadEnvironment } from '../src/config';
import { Database } from '../src/database';

describe.skipIf(process.env.REED_FULL_BANK_VERIFY !== '1')('question-bank full rehearsal verification', () => {
  const project = 'rehearsal-verify-project';
  let app: INestApplication;
  let db: Database;
  const api = () => request(app.getHttpServer());
  const auth = (uid: string) => ['Authorization', `Bearer fixture.${uid}.signature`] as const;

  let superAdminUid: string;
  let superAdminUserId: string;

  beforeAll(async () => {
    vi.stubEnv('FIREBASE_PROJECT_ID', project);
    vi.stubEnv('FIREBASE_API_KEY', 'rehearsal_firebase_api_key_2026');
    vi.stubEnv('CURRICULUM_REQUIRED', 'true');

    const config = loadEnvironment();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue(config)
      .overrideProvider(FirebaseAuth)
      .useValue({ verify: async (token: string) => ({ uid: token.split('.')[1]! }) })
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app, config);
    await app.init();
    db = app.get(Database);

    superAdminUid = 'rehearsal-admin-' + randomUUID();
    const me = (await api().get('/v1/me').set(...auth(superAdminUid)).expect(200)).body as { id: string };
    superAdminUserId = me.id;
    await db.userRole.create({ data: { userId: superAdminUserId, roleCode: 'SUPER_ADMIN' } });
  }, 30_000);

  afterAll(async () => {
    await app?.close();
    vi.unstubAllEnvs();
  });

  it('verifies 21-subject curriculum mapping, explanation-free publications, learner flows, exam, offline, and CMS publish', async () => {
    // 1. Curriculum backfill & catalog summary
    const backfill = await runCurriculumBackfill(db, false);
    expect(backfill.totalSubjects).toBe(21);
    expect(backfill.counts).toMatchObject({ already_mapped: 21, mappable: 0, ambiguous: 0, conflict: 0, unmapped: 0 });

    const summary = (await api().get('/v1/admin/catalog/summary').set(...auth(superAdminUid)).expect(200)).body;
    expect(summary).toMatchObject({ totalSubjects: 21, mappedCount: 21, unmappedCount: 0, missingSlots: [] });

    // 2. Zero non-empty explanations in imported published bank
    const nonEmptyExplanations = await db.questionRevision.count({
      where: { status: 'PUBLISHED', explanation: { not: '' } },
    });
    expect(nonEmptyExplanations).toBe(0);

    // 3. >500-char encoded Myanmar GitHub reference URLs preserved
    const longRefRows = await db.$queryRaw<Array<{ cnt: number }>>`
      SELECT count(*)::int AS cnt FROM "QuestionRevision"
      WHERE status = 'PUBLISHED' AND EXISTS (SELECT 1 FROM unnest("references") r WHERE char_length(r) > 500)
    `;
    expect(longRefRows[0]?.cnt ?? 0).toBeGreaterThan(100);

    // 4. Create test learners and grant Premium ALL to one G12 learner
    const g10FreeUid = 'rehearsal-g10-' + randomUUID();
    const g11FreeUid = 'rehearsal-g11-' + randomUUID();
    const g12FreeUid = 'rehearsal-g12-free-' + randomUUID();
    const g12PremUid = 'rehearsal-g12-prem-' + randomUUID();

    await api().get('/v1/me').set(...auth(g10FreeUid)).expect(200);
    await api().get('/v1/me').set(...auth(g11FreeUid)).expect(200);
    await api().get('/v1/me').set(...auth(g12FreeUid)).expect(200);
    const premMe = (await api().get('/v1/me').set(...auth(g12PremUid)).expect(200)).body;

    const product = await db.premiumProduct.findFirstOrThrow();
    const recipient = await db.paymentRecipientAccount.findFirstOrThrow();
    const submission = await db.paymentSubmission.create({
      data: {
        userId: premMe.id,
        requestId: randomUUID(),
        productId: product.id,
        recipientId: recipient.id,
        productSnapshot: { sku: product.sku, name: product.name, scope: 'ALL' },
        amountExpectedMmk: product.priceMmk,
        status: 'APPROVED',
        reviewedAt: new Date(),
        verificationAt: new Date(),
        receiptFingerprint: 'rehearsal-' + randomUUID(),
        verifiedReference: 'REF-' + randomUUID().slice(0, 8),
      },
    });
    await db.userEntitlement.create({
      data: {
        userId: premMe.id,
        productId: product.id,
        sourceSubmissionId: submission.id,
        name: 'Rehearsal Full Access',
        scope: 'ALL',
        startsAt: new Date(Date.now() - 60_000),
        expiresAt: new Date(Date.now() + 86_400_000),
        status: 'ACTIVE',
        grantedBy: superAdminUserId,
      },
    });

    await api().put('/v1/me/curriculum').set(...auth(g10FreeUid)).send({ schoolGrade: 'G10', subjectCombination: 'BIO' }).expect(200);
    await api().put('/v1/me/curriculum').set(...auth(g11FreeUid)).send({ schoolGrade: 'G11', subjectCombination: 'ECO' }).expect(200);
    await api().put('/v1/me/curriculum').set(...auth(g12FreeUid)).send({ schoolGrade: 'G12', subjectCombination: 'BIO' }).expect(200);
    await api().put('/v1/me/curriculum').set(...auth(g12PremUid)).send({ schoolGrade: 'G12', subjectCombination: 'BIO' }).expect(200);

    // 5. Verify curriculum filtering per grade & combination
    const g10Subjects = (await api().get('/v1/subjects').set(...auth(g10FreeUid)).expect(200)).body as Array<{ id: string; name: string }>;
    expect(g10Subjects).toHaveLength(6);
    expect(g10Subjects.every((s) => s.name.startsWith('Grade 10 '))).toBe(true);
    expect(g10Subjects.some((s) => s.name.includes('Economics'))).toBe(false);

    const g11Subjects = (await api().get('/v1/subjects').set(...auth(g11FreeUid)).expect(200)).body as Array<{ id: string; name: string }>;
    expect(g11Subjects).toHaveLength(6);
    expect(g11Subjects.every((s) => s.name.startsWith('Grade 11 '))).toBe(true);
    expect(g11Subjects.some((s) => s.name.includes('Biology'))).toBe(false);

    const g12Subjects = (await api().get('/v1/subjects').set(...auth(g12FreeUid)).expect(200)).body as Array<{ id: string; name: string }>;
    expect(g12Subjects).toHaveLength(6);
    expect(g12Subjects.every((s) => s.name.startsWith('Grade 12 '))).toBe(true);

    // 6. Free vs Premium locking across Chapter 1, later chapters, and Past Questions
    const g12Bio = g12Subjects.find((s) => s.name === 'Grade 12 Biology')!;
    const freeG12Topics = (await api().get(`/v1/subjects/${g12Bio.id}/topics`).set(...auth(g12FreeUid)).expect(200)).body as Array<{
      id: string; name: string; chapterNumber: number | null; locked: boolean;
    }>;
    expect(freeG12Topics.find((t) => t.chapterNumber === 1)?.locked).toBe(false);
    const pastBioFree = freeG12Topics.find((t) => t.name.startsWith('Past Questions'))!;
    expect(pastBioFree.locked).toBe(true);
    await api().post('/v1/practice/sessions').set(...auth(g12FreeUid)).send({
      subjectId: g12Bio.id, topicIds: [pastBioFree.id], requestId: randomUUID(), questionCount: 5,
    }).expect(404);

    const g10Math = g10Subjects.find((s) => s.name === 'Grade 10 Mathematics')!;
    const g10MathTopics = (await api().get(`/v1/subjects/${g10Math.id}/topics`).set(...auth(g10FreeUid)).expect(200)).body as Array<{
      id: string; name: string; locked: boolean;
    }>;
    expect(g10MathTopics.find((t) => t.name === 'Chapter 10')?.locked).toBe(true);

    const g11Chem = g11Subjects.find((s) => s.name === 'Grade 11 Chemistry')!;
    const g11ChemTopics = (await api().get(`/v1/subjects/${g11Chem.id}/topics`).set(...auth(g11FreeUid)).expect(200)).body as Array<{
      id: string; name: string; locked: boolean;
    }>;
    expect(g11ChemTopics.find((t) => t.name === 'Chapter 3')?.locked).toBe(true);

    // 7. Representative practice sessions across G10, G11, G12, G12_OLD, math ($...$), Myanmar, True/False
    async function verifyPracticeSession(
      uid: string,
      subjectName: string,
      topicPrefix: string,
      requireMathDollar = false,
      requireTrueFalse = false,
    ) {
      const subs = (await api().get('/v1/subjects').set(...auth(uid)).expect(200)).body as Array<{ id: string; name: string }>;
      const sub = subs.find((s) => s.name === subjectName)!;
      expect(sub).toBeTruthy();
      const topics = (await api().get(`/v1/subjects/${sub.id}/topics`).set(...auth(uid)).expect(200)).body as Array<{
        id: string; name: string; locked: boolean;
      }>;
      const topic = topics.find((t) => t.name.startsWith(topicPrefix))!;
      expect(topic).toBeTruthy();
      expect(topic.locked).toBe(false);

      if (requireMathDollar) {
        expect(await db.questionRevision.count({ where: { topicId: topic.id, status: 'PUBLISHED', prompt: { contains: '$' } } })).toBeGreaterThan(0);
        const unnormalized = await db.$queryRaw<Array<{ cnt: number }>>`
          SELECT count(*)::int AS cnt FROM "QuestionRevision"
          WHERE "topicId" = ${topic.id}::uuid AND status = 'PUBLISHED' AND strpos(prompt, ${'\\('}) > 0
        `;
        expect(unnormalized[0]?.cnt ?? 0).toBe(0);
      }
      if (requireTrueFalse) {
        expect(await db.questionRevision.count({ where: { topicId: topic.id, status: 'PUBLISHED', type: 'TRUE_FALSE' } })).toBeGreaterThan(0);
      }

      const started = (await api().post('/v1/practice/sessions').set(...auth(uid)).send({
        subjectId: sub.id, topicIds: [topic.id], requestId: randomUUID(), questionCount: 5,
      }).expect(201)).body;
      expect(started.items).toHaveLength(5);

      for (const [idx, item] of started.items.entries()) {
        expect(item.revision.options[0]).not.toHaveProperty('isCorrect');
        const rev = await db.questionRevision.findUniqueOrThrow({
          where: { id: item.revision.id },
          include: { options: { orderBy: { position: 'asc' } } },
        });
        expect(rev.explanation).toBe('');
        const pickCorrect = idx % 2 === 0;
        const opt = rev.options.find((o) => o.isCorrect === pickCorrect)!;
        const grade = (await api().put(`/v1/practice/sessions/${started.id}/items/${item.id}/answer`).set(...auth(uid)).send({
          optionId: opt.id,
        }).expect(200)).body;
        expect(grade.isCorrect).toBe(pickCorrect);
        expect(grade.explanation).toBe('');
      }

      const state = (await api().get(`/v1/practice/sessions/${started.id}/result`).set(...auth(uid)).expect(200)).body;
      expect(state.result).toMatchObject({ total: 5, answered: 5, correct: 3 });
      return topic;
    }

    await verifyPracticeSession(g10FreeUid, 'Grade 10 Mathematics', 'Chapter 1', true, false);
    await verifyPracticeSession(g10FreeUid, 'Grade 10 Myanmar', 'အပြော', false, true);
    const g11Ch1Topic = await verifyPracticeSession(g11FreeUid, 'Grade 11 Chemistry', 'Chapter 1', false, true);
    await verifyPracticeSession(g12PremUid, 'Grade 12 Physics', 'Chapter 1', true, true);
    await verifyPracticeSession(g12PremUid, 'Grade 12 Mathematics', 'Chapter 7', true, false);
    await verifyPracticeSession(g12PremUid, 'Grade 12 Myanmar', 'စကားပြေ', false, true);
    await verifyPracticeSession(g12PremUid, 'Grade 12 Biology', 'Past Questions — Chapter 1', false, true);

    // 8. Timed exam session
    const exam = (await api().post('/v1/exams').set(...auth(g11FreeUid)).send({
      subjectId: g11Chem.id, topicIds: [g11Ch1Topic.id], requestId: randomUUID(), questionCount: 4, durationMinutes: 10,
    }).expect(201)).body;
    expect(exam.items).toHaveLength(4);
    for (const [idx, item] of exam.items.entries()) {
      const rev = await db.questionRevision.findUniqueOrThrow({ where: { id: item.revision.id }, include: { options: true } });
      const opt = rev.options.find((o) => o.isCorrect === (idx < 3))!;
      await api().put(`/v1/exams/${exam.id}/answers/${item.id}`).set(...auth(g11FreeUid)).send({
        optionIds: [opt.id],
      }).expect(200);
    }
    const examResult = (await api().post(`/v1/exams/${exam.id}/submit`).set(...auth(g11FreeUid)).expect(201)).body;
    expect(examResult.status).toBe('COMPLETED');
    expect(examResult.result.correct).toBe(3);
    expect(examResult.items[0].feedback.explanation).toBe('');

    // 9. Offline pack catalog, manifest, and content download
    const packs = (await api().get('/v1/offline/packs').set(...auth(g12PremUid)).expect(200)).body as {
      items: Array<{ id: string }>;
    };
    expect(packs.items.length).toBeGreaterThan(0);
    const packId = packs.items[0]!.id;
    const manifest = (await api().get(`/v1/offline/packs/${packId}/manifest`).set(...auth(g12PremUid)).expect(200)).body;
    expect(manifest.items.length).toBeGreaterThan(0);
    const revIds = manifest.items.slice(0, 3).map((x: { revisionId: string }) => x.revisionId).join(',');
    const packContent = (await api().get(`/v1/offline/packs/${packId}/content`).set(...auth(g12PremUid)).query({
      version: manifest.version, revisions: revIds,
    }).expect(200)).body;
    expect(JSON.parse(packContent.items[0].payload).explanation).toBe('');

    // 10. Admin CMS explanation-free create -> submit-review -> approve-publish
    const adminCreated = (await api().post('/v1/admin/questions').set(...auth(superAdminUid)).send({
      topicId: g11Ch1Topic.id,
      prompt: 'Rehearsal explanation-free admin draft ' + randomUUID(),
      explanation: '',
      options: [{ text: 'မှန်သော အဖြေ', isCorrect: true }, { text: 'မှားသော အဖြေ', isCorrect: false }],
    }).expect(201)).body;
    const adminSubmitted = (await api().post(`/v1/admin/questions/${adminCreated.questionId}/submit-review`).set(...auth(superAdminUid)).send({
      version: adminCreated.version,
    }).expect(201)).body;
    const adminPublished = (await api().post(`/v1/admin/questions/${adminCreated.questionId}/approve-publish`).set(...auth(superAdminUid)).send({
      version: adminSubmitted.version,
    }).expect(201)).body;
    expect(adminPublished.status).toBe('PUBLISHED');
    expect(adminPublished.explanation).toBe('');
  }, 60_000);
});
