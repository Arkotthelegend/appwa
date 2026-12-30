import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { CurriculumSubject, SchoolGrade } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { seedRoles } from '../prisma/roles';
import { AppModule, configureApp } from '../src/app';
import { FirebaseAuth } from '../src/auth';
import { ENV, loadEnvironment } from '../src/config';
import { applicabilityFor } from '../src/curriculum';
import { DailyExamScheduler } from '../src/daily-exam-scheduler';
import { Database } from '../src/database';
import { LearningClock } from '../src/learning-clock';

describe.skipIf(process.env.RUN_DB_TESTS !== '1')('autonomous daily exam with PostgreSQL', () => {
  const project = 'daily-exam-integration';
  const schedulerSecret = 'test_daily_exam_scheduler_secret_12345';
  const author = randomUUID();
  const reviewer = randomUUID();
  const learnerBio1 = randomUUID();
  const learnerBio2 = randomUUID();
  const learnerEco1 = randomUUID();
  const learnerLate = randomUUID();
  const learnerG10 = randomUUID();
  const learnerActiveOther = randomUUID();

  const loadCount = process.env.RUN_DAILY_EXAM_LOAD === '1' ? 80 : 4;
  const loadLearners = Array.from({ length: loadCount }, () => randomUUID());

  const auth = (id: string) => ['Authorization', 'Bearer fixture.' + id + '.signature'] as const;
  let now = new Date('2027-03-15T17:59:59+06:30');
  let app: INestApplication;
  let db: Database;
  let scheduler: DailyExamScheduler;
  const api = () => request(app.getHttpServer());

  const subjects: CurriculumSubject[] = [
    'MYANMAR', 'ENGLISH', 'MATHEMATICS', 'PHYSICS', 'CHEMISTRY', 'BIOLOGY', 'ECONOMICS',
  ];

  async function seedDailyBankForGrade(grade: SchoolGrade, countPerSubject: number, includeDistractors = false) {
    for (const sub of subjects) {
      let subject = await db.subject.findFirst({ where: { schoolGrade: grade, curriculumSubject: sub } });
      if (!subject) {
        subject = await db.subject.create({
          data: {
            name: `${grade} ${sub} ${randomUUID().slice(0, 5)}`,
            schoolGrade: grade,
            curriculumSubject: sub,
            applicability: applicabilityFor(sub),
          },
        });
      }
      const topic = await db.topic.create({
        data: { subjectId: subject.id, chapterNumber: 1, name: `${grade} ${sub} Daily Topic ${randomUUID().slice(0, 4)}` },
      });

      for (let i = 0; i < countPerSubject; i++) {
        const qRes = await api()
          .post('/v1/admin/questions')
          .set(...auth(author))
          .send({
            topicId: topic.id,
            prompt: `${grade} ${sub} Daily MCQ #${i} ${randomUUID()}`,
            explanation: 'Daily MCQ explanation',
            options: [
              { text: 'Answer A', isCorrect: true },
              { text: 'Answer B', isCorrect: false },
              { text: 'Answer C', isCorrect: false },
            ],
          })
          .expect(201);
        const subRes = await api().post(`/v1/admin/questions/${qRes.body.questionId}/submit-review`).set(...auth(author)).send({ version: qRes.body.version ?? 1 }).expect(201);
        const appRes = await api().post(`/v1/admin/questions/${qRes.body.questionId}/approve`).set(...auth(reviewer)).send({ version: subRes.body.version }).expect(201);
        await api().post(`/v1/admin/questions/${qRes.body.questionId}/transitions`).set(...auth(reviewer)).send({ version: appRes.body.version, action: 'publish' }).expect(201);
      }

      if (includeDistractors && sub === 'MATHEMATICS') {
        // 1) TRUE_FALSE public question (must be excluded)
        const tf = await api().post('/v1/admin/questions').set(...auth(author)).send({
          topicId: topic.id, type: 'TRUE_FALSE', prompt: `${grade} TF ${randomUUID()}`, explanation: 'Exp',
          options: [{ text: 'မှန်', isCorrect: true }, { text: 'မှား', isCorrect: false }],
        }).expect(201);
        const tfSub = await api().post(`/v1/admin/questions/${tf.body.questionId}/submit-review`).set(...auth(author)).send({ version: tf.body.version ?? 1 }).expect(201);
        await api().post(`/v1/admin/questions/${tf.body.questionId}/approve-publish`).set(...auth(reviewer)).send({ version: tfSub.body.version }).expect(201);

        // 2) MULTIPLE_CHOICE public question (must be excluded)
        const mc = await api().post('/v1/admin/questions').set(...auth(author)).send({
          topicId: topic.id, type: 'MULTIPLE_CHOICE', prompt: `${grade} MC ${randomUUID()}`, explanation: 'Exp',
          options: [
            { text: 'Opt 1', isCorrect: true },
            { text: 'Opt 2', isCorrect: true },
            { text: 'Opt 3', isCorrect: false },
          ],
        }).expect(201);
        const mcSub = await api().post(`/v1/admin/questions/${mc.body.questionId}/submit-review`).set(...auth(author)).send({ version: mc.body.version ?? 1 }).expect(201);
        await api().post(`/v1/admin/questions/${mc.body.questionId}/approve-publish`).set(...auth(reviewer)).send({ version: mcSub.body.version }).expect(201);

        // 3) Fill-in-the-blank public question (must be excluded from Daily Exam)
        const blank = await api().post('/v1/admin/questions').set(...auth(author)).send({
          topicId: topic.id, type: 'SINGLE_CHOICE', tags: ['fill-blank'],
          prompt: `${grade} Fill Blank ${randomUUID()}`, explanation: '',
          options: [{ text: 'answer', isCorrect: true }, { text: '—', isCorrect: false }],
        }).expect(201);
        const blankSub = await api().post(`/v1/admin/questions/${blank.body.questionId}/submit-review`).set(...auth(author)).send({ version: blank.body.version ?? 1 }).expect(201);
        await api().post(`/v1/admin/questions/${blank.body.questionId}/approve-publish`).set(...auth(reviewer)).send({ version: blankSub.body.version }).expect(201);

        // 4) Protected ranked-only SINGLE_CHOICE (must remain reserved for Special Competitions and excluded from Daily Exam)
        const ranked = await api().post('/v1/admin/questions/ranked').set(...auth(author)).send({
          topicId: topic.id, prompt: `${grade} Protected Ranked ${randomUUID()}`, explanation: 'Exp',
          options: [{ text: 'Opt 1', isCorrect: true }, { text: 'Opt 2', isCorrect: false }],
        }).expect(201);
        const rankedSub = await api().post(`/v1/admin/questions/${ranked.body.questionId}/submit-review`).set(...auth(author)).send({ version: ranked.body.version ?? 1 }).expect(201);
        await api().post(`/v1/admin/questions/${ranked.body.questionId}/approve-publish`).set(...auth(reviewer)).send({ version: rankedSub.body.version }).expect(201);
      }
    }
  }

  beforeAll(async () => {
    vi.stubEnv('FIREBASE_PROJECT_ID', project);
    vi.stubEnv('FIREBASE_API_KEY', 'daily_exam_fixture_firebase_key');
    vi.stubEnv('MEMBERSHIP_POLICY_ENABLED', 'true');
    vi.stubEnv('CURRICULUM_REQUIRED', 'true');
    vi.stubEnv('DAILY_EXAM_SCHEDULER_SECRET', schedulerSecret);

    const config = {
      ...loadEnvironment(),
      MEMBERSHIP_POLICY_ENABLED: true,
      CURRICULUM_REQUIRED: true,
      DAILY_EXAM_SCHEDULER_SECRET: schedulerSecret,
    };
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV).useValue(config)
      .overrideProvider(FirebaseAuth).useValue({ verify: async (token: string) => ({ uid: token.split('.')[1] }) })
      .overrideProvider(LearningClock).useValue({ now: async () => now })
      .compile();
    app = module.createNestApplication();
    configureApp(app, config);
    await app.init();
    db = app.get(Database);
    scheduler = app.get(DailyExamScheduler);
    await seedRoles(db);

    const allUsers = [author, reviewer, learnerBio1, learnerBio2, learnerEco1, learnerLate, learnerG10, learnerActiveOther, ...loadLearners];
    await db.appUser.createMany({
      data: allUsers.map((id, idx) => ({
        id,
        firebaseProjectId: project,
        firebaseUid: id,
        displayName: `Learner ${idx}`,
      })),
    });
    await db.userRole.createMany({
      data: [
        { userId: author, roleCode: 'SUPER_ADMIN' },
        { userId: reviewer, roleCode: 'SUPER_ADMIN' },
      ],
    });

    // Seed Grade 11 with 4 public MCQs per subject (+ distractors), Grade 10 with 3 per subject, Grade 12 with insufficient (2)
    await seedDailyBankForGrade('G11', 4, true);
    await seedDailyBankForGrade('G10', 3, false);
    await seedDailyBankForGrade('G12', 2, false);

    await db.appUser.update({ where: { id: learnerBio1 }, data: { schoolGrade: 'G11', subjectCombination: 'BIO' } });
    await db.appUser.update({ where: { id: learnerBio2 }, data: { schoolGrade: 'G11', subjectCombination: 'BIO' } });
    await db.appUser.update({ where: { id: learnerEco1 }, data: { schoolGrade: 'G11', subjectCombination: 'ECO' } });
    await db.appUser.update({ where: { id: learnerLate }, data: { schoolGrade: 'G11', subjectCombination: 'BIO' } });
    await db.appUser.update({ where: { id: learnerG10 }, data: { schoolGrade: 'G10', subjectCombination: 'BIO' } });
    await db.appUser.update({ where: { id: learnerActiveOther }, data: { schoolGrade: 'G10', subjectCombination: 'BIO' } });
    for (const id of loadLearners) {
      await db.appUser.update({ where: { id }, data: { schoolGrade: 'G11', subjectCombination: 'BIO' } });
    }
  }, 60_000);

  afterAll(async () => {
    vi.unstubAllEnvs();
    await app?.close();
  });

  it('validates scheduler auth, generates fair BIO/ECO papers, marks insufficient grades unavailable, and enforces exact timing boundaries', async () => {
    // Scheduler endpoint requires valid bearer secret
    await api().post('/v1/internal/daily-exam/tick').expect(401);
    await api().post('/v1/internal/daily-exam/tick').set('Authorization', 'Bearer wrong').expect(401);

    // Run scheduler before 18:00 (at 17:59:59)
    const tickRes = await api()
      .post('/v1/internal/daily-exam/tick')
      .set('Authorization', `Bearer ${schedulerSecret}`)
      .expect(201);
    expect(tickRes.body.preparedToday).toEqual(
      expect.arrayContaining(['G10:SCHEDULED', 'G11:SCHEDULED', 'G12:UNAVAILABLE']),
    );

    // Verify readiness report explicitly identifies missing G12 questions
    const readyRes = await api().get('/v1/admin/daily-exam/readiness').set(...auth(author)).expect(200);
    const g12Ready = readyRes.body.grades.find((g: { schoolGrade: string }) => g.schoolGrade === 'G12');
    expect(g12Ready.ready).toBe(false);
    expect(g12Ready.warnings.length).toBeGreaterThan(0);

    // 17:59:59 -> Entry rejected (EXAM_NOT_OPEN)
    await api().post('/v1/daily-exam/enter').set(...auth(learnerBio1)).expect(409).expect(({ body }) => {
      expect(body.code).toBe('EXAM_NOT_OPEN');
    });

    // Exhaust learnerBio1's ordinary practice quota (10/10) to prove Daily Exam never requires or consumes quota
    await db.dailyQuestionAllowance.create({
      data: { userId: learnerBio1, day: new Date('2027-03-15T00:00:00Z'), used: 10 },
    });

    // 18:00:00 -> Entry accepted with full 60s deadline
    now = new Date('2027-03-15T18:00:00+06:30');
    const enterBio1 = await api().post('/v1/daily-exam/enter').set(...auth(learnerBio1)).expect(201);
    expect(enterBio1.body.items).toHaveLength(18);
    expect(enterBio1.body.deadline).toBe('2027-03-15T11:31:00.000Z'); // 18:01:00 +06:30
    expect(enterBio1.body.items[0].feedback).toBeNull();
    // Quota remains untouched at 10
    const allowance = await db.dailyQuestionAllowance.findFirstOrThrow({ where: { userId: learnerBio1 } });
    expect(allowance.used).toBe(10);

    // 18:02:30 -> ECO learner enters and receives identical 15 common questions at identical positions, plus 3 ECO electives
    now = new Date('2027-03-15T18:02:30+06:30');
    const enterEco1 = await api().post('/v1/daily-exam/enter').set(...auth(learnerEco1)).expect(201);
    expect(enterEco1.body.deadline).toBe('2027-03-15T11:33:30.000Z'); // 18:03:30 +06:30

    const bioPaper = await db.dailyExamPaper.findUniqueOrThrow({
      where: { id: enterBio1.body.dailyExamPaperId },
      include: { items: { orderBy: { position: 'asc' }, include: { revision: { include: { question: true } } } } },
    });
    const ecoPaper = await db.dailyExamPaper.findUniqueOrThrow({
      where: { id: enterEco1.body.dailyExamPaperId },
      include: { items: { orderBy: { position: 'asc' }, include: { revision: { include: { question: true } } } } },
    });

    let commonMatches = 0;
    let bioElectives = 0;
    let ecoElectives = 0;
    for (let i = 0; i < 18; i++) {
      const b = bioPaper.items[i]!;
      const e = ecoPaper.items[i]!;
      expect(b.revision.type).toBe('SINGLE_CHOICE');
      expect(b.revision.question.rankedOnly).toBe(false);
      if (b.curriculumSubject === 'BIOLOGY') {
        expect(e.curriculumSubject).toBe('ECONOMICS');
        expect(b.revisionId).not.toBe(e.revisionId);
        bioElectives += 1;
        ecoElectives += 1;
      } else {
        expect(b.curriculumSubject).toBe(e.curriculumSubject);
        expect(b.revisionId).toBe(e.revisionId);
        commonMatches += 1;
      }
    }
    expect(commonMatches).toBe(15);
    expect(bioElectives).toBe(3);
    expect(ecoElectives).toBe(3);

    // LearnerBio1 answers 2 questions correctly and submits manually before deadline (within 18:00..18:01? Wait, clock is 18:02:30 so Bio1 expired -> auto-graded with 0!)
    // Let's submit Eco1 while valid at 18:02:30!
    for (let i = 0; i < 3; i++) {
      const item = enterEco1.body.items[i];
      await api()
        .put(`/v1/exams/${enterEco1.body.id}/answers/${item.id}`)
        .set(...auth(learnerEco1))
        .send({ optionIds: [item.revision.options[0].id] }) // Note: created options had index 0 = isCorrect: true
        .expect(200);
    }
    now = new Date('2027-03-15T18:02:45+06:30');
    const subEco1 = await api().post('/v1/daily-exam/submit').set(...auth(learnerEco1)).expect(201);
    expect(subEco1.body.result.score).toBe(3);
    expect(subEco1.body.items[0].feedback).toBeNull(); // Answers remain hidden after submit

    // Duplicate entry / profile switch cannot grant a second attempt on the same date
    await api().post('/v1/daily-exam/enter').set(...auth(learnerEco1)).expect(409).expect(({ body }) => {
      expect(body.code).toBe('ALREADY_PARTICIPATED');
    });
    await api().put('/v1/me/curriculum').set(...auth(learnerEco1)).send({ schoolGrade: 'G10', subjectCombination: 'BIO' }).expect(200);
    await api().post('/v1/daily-exam/enter').set(...auth(learnerEco1)).expect(409).expect(({ body }) => {
      expect(body.code).toBe('ALREADY_PARTICIPATED');
    });

    // 18:04:59 -> Late entrant joins and receives full 60s until 18:05:59
    now = new Date('2027-03-15T18:04:59+06:30');
    const enterLate = await api().post('/v1/daily-exam/enter').set(...auth(learnerLate)).expect(201);
    expect(enterLate.body.deadline).toBe('2027-03-15T11:35:59.000Z');

    // 18:05:00 -> New entry rejected (ENTRY_CLOSED)
    now = new Date('2027-03-15T18:05:00+06:30');
    await api().post('/v1/daily-exam/enter').set(...auth(learnerBio2)).expect(409).expect(({ body }) => {
      expect(body.code).toBe('ENTRY_CLOSED');
    });

    // 18:05:30 -> Existing valid attempt (learnerLate) resumes cleanly even after entry cutoff!
    now = new Date('2027-03-15T18:05:30+06:30');
    const resumeLate = await api().post('/v1/daily-exam/enter').set(...auth(learnerLate)).expect(201);
    expect(resumeLate.body.id).toBe(enterLate.body.id);

    // Late entrant saves 1 answer at 18:05:40 via legacy PUT
    now = new Date('2027-03-15T18:05:40+06:30');
    await api()
      .put(`/v1/exams/${enterLate.body.id}/answers/${enterLate.body.items[0].id}`)
      .set(...auth(learnerLate))
      .send({ optionIds: [enterLate.body.items[0].revision.options[0].id] })
      .expect(200);

    // 18:06:00 -> Final event boundary: late per-question PUT rejected (410 EXAM_EXPIRED)
    now = new Date('2027-03-15T18:06:00+06:30');
    await api()
      .put(`/v1/exams/${enterLate.body.id}/answers/${enterLate.body.items[1].id}`)
      .set(...auth(learnerLate))
      .send({ optionIds: [enterLate.body.items[1].revision.options[0].id] })
      .expect(410);

    // Verify batch submit within 45s post-deadline grace window on a separate learner (G10)
    now = new Date('2027-03-15T18:04:00+06:30');
    const enterG10 = await api().post('/v1/daily-exam/enter').set(...auth(learnerG10)).expect(201);
    now = new Date('2027-03-15T18:05:30+06:30'); // 30s past G10 deadline (18:05:00), within 45s grace
    const g10GraceSubmit = await api()
      .post('/v1/daily-exam/submit')
      .set(...auth(learnerG10))
      .send({ answers: [{ itemId: enterG10.body.items[0].id, optionIds: [enterG10.body.items[0].revision.options[0].id] }] })
      .expect(201);
    expect(g10GraceSubmit.body.result.score).toBe(1);
    expect(g10GraceSubmit.body.result.durationSeconds).toBe(60);

    // Before 21:00 -> personal score is returned immediately, while leaderboard reports calculating
    now = new Date('2027-03-15T18:10:00+06:30');
    const finalizeTick = await scheduler.tick('SCHEDULER');
    expect(finalizeTick.skipped).toBe(false);
    if (!finalizeTick.skipped) {
      expect(finalizeTick.finalizedOccurrences).toContain('2027-03-15:G11');
      expect(finalizeTick.preparedTomorrow).toEqual(
        expect.arrayContaining(['G10:SCHEDULED', 'G11:SCHEDULED', 'G12:UNAVAILABLE']),
      );
    }

    const preReleaseResult = await api()
      .get('/v1/daily-exam/result')
      .query({ day: '2027-03-15' })
      .set(...auth(learnerLate))
      .expect(200);
    expect(preReleaseResult.body.score).toBe(1);
    expect(preReleaseResult.body.rank).toBeNull();
    expect(preReleaseResult.body.leaderboardReady).toBe(false);

    const preReleaseBoard = await api()
      .get('/v1/daily-exam/leaderboard')
      .query({ day: '2027-03-15', grade: 'G11' })
      .set(...auth(learnerLate))
      .expect(200);
    expect(preReleaseBoard.body.leaderboardReady).toBe(false);
    expect(preReleaseBoard.body.rows).toEqual([]);
    expect(preReleaseBoard.body.me).toBeNull();

    // At 21:00:00 -> G11 leaderboard releases: Eco1 (#1, 3 pts), Late (#2, 1 pt), Bio1 (#3, 0 pts)
    now = new Date('2027-03-15T21:00:00+06:30');
    const g11Board = await api()
      .get('/v1/daily-exam/leaderboard')
      .query({ day: '2027-03-15', grade: 'G11' })
      .set(...auth(learnerLate))
      .expect(200);
    expect(g11Board.body.leaderboardReady).toBe(true);
    expect(g11Board.body.rankingStatus).toBe('FINAL');
    expect(g11Board.body.rows.map((r: { score: number }) => r.score)).toEqual([3, 1, 0]);
    expect(g11Board.body.me.rank).toBe(2);

    const g10Board = await api()
      .get('/v1/daily-exam/leaderboard')
      .query({ day: '2027-03-15', grade: 'G10' })
      .set(...auth(learnerG10))
      .expect(200);
    expect(g10Board.body.leaderboardReady).toBe(true);
    expect(g10Board.body.rows).toHaveLength(1);
    expect(g10Board.body.rows[0].score).toBe(1);
    expect(g10Board.body.rows[0].durationMs).toBe(60_000);

    // Next morning before 18:00 -> default leaderboard retains yesterday's 9:00 PM standings
    now = new Date('2027-03-16T10:00:00+06:30');
    const morningBoard = await api()
      .get('/v1/daily-exam/leaderboard')
      .query({ grade: 'G11' })
      .set(...auth(learnerLate))
      .expect(200);
    expect(morningBoard.body.eventDate).toBe('2027-03-15');
    expect(morningBoard.body.leaderboardReady).toBe(true);
    expect(morningBoard.body.rows.map((r: { score: number }) => r.score)).toEqual([3, 1, 0]);

    // Active ordinary exam prevents joining tomorrow's Daily Exam, and default leaderboard switches to today at 18:00
    now = new Date('2027-03-16T18:01:00+06:30');
    const startedDayBoard = await api()
      .get('/v1/daily-exam/leaderboard')
      .query({ grade: 'G11' })
      .set(...auth(learnerLate))
      .expect(200);
    expect(startedDayBoard.body.eventDate).toBe('2027-03-16');
    expect(startedDayBoard.body.leaderboardReady).toBe(false);
    expect(startedDayBoard.body.rows).toEqual([]);
    const g10Math = await db.subject.findFirstOrThrow({ where: { schoolGrade: 'G10', curriculumSubject: 'MATHEMATICS' } });
    const g10Topic = await db.topic.findFirstOrThrow({ where: { subjectId: g10Math.id } });
    const pubQ = await api().post('/v1/admin/questions').set(...auth(author)).send({
      topicId: g10Topic.id, prompt: `Public G10 ${randomUUID()}`, explanation: 'Exp',
      options: [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: false }],
    }).expect(201);
    const pubSub = await api().post(`/v1/admin/questions/${pubQ.body.questionId}/submit-review`).set(...auth(author)).send({ version: pubQ.body.version ?? 1 }).expect(201);
    await api().post(`/v1/admin/questions/${pubQ.body.questionId}/approve-publish`).set(...auth(reviewer)).send({ version: pubSub.body.version }).expect(201);

    await api().post('/v1/exams').set(...auth(learnerActiveOther)).send({
      subjectId: g10Math.id, requestId: randomUUID(), questionCount: 1, durationMinutes: 10,
    }).expect(201);
    await api().post('/v1/daily-exam/enter').set(...auth(learnerActiveOther)).expect(409).expect(({ body }) => {
      expect(body.code).toBe('ACTIVE_EXAM_EXISTS');
    });

    // Admin config versioning & optimistic concurrency check
    const cfg = await api().get('/v1/admin/daily-exam/config').set(...auth(author)).expect(200);
    await api().put('/v1/admin/daily-exam/config').set(...auth(author)).send({
      version: cfg.body.version,
      enabled: true,
      startTime: '18:00',
      entryWindowSeconds: 300,
      durationSeconds: 60,
      questionCount: 20,
      correctPoints: 1,
      incorrectPoints: 0,
      unansweredPoints: 0,
    }).expect(200);
    // Stale version fails with 409
    await api().put('/v1/admin/daily-exam/config').set(...auth(author)).send({
      version: cfg.body.version,
      enabled: true,
      startTime: '18:00',
      entryWindowSeconds: 300,
      durationSeconds: 60,
      questionCount: 18,
      correctPoints: 1,
      incorrectPoints: 0,
      unansweredPoints: 0,
    }).expect(409);

    // Verify 20-question balanced allocation on next unfrozen day (2027-03-17)
    now = new Date('2027-03-17T17:00:00+06:30');
    await scheduler.tick('SCHEDULER');
    const occ17 = await db.dailyExamOccurrence.findUniqueOrThrow({
      where: { eventDate_schoolGrade: { eventDate: '2027-03-17', schoolGrade: 'G11' } },
      include: { papers: true },
    });
    expect(occ17.questionCount).toBe(20);
    const allocValues = Object.values(occ17.subjectAllocation as Record<string, number>);
    expect(allocValues.reduce((a, b) => a + b, 0)).toBe(20);
    expect(Math.max(...allocValues) - Math.min(...allocValues)).toBeLessThanOrEqual(1);
  }, 60_000);

  it('handles concurrent Daily Exam entry, answer saving, submission, and leaderboard bursts', async () => {
    // Prepare 2027-03-18 with 18 questions
    const cfg = await api().get('/v1/admin/daily-exam/config').set(...auth(author)).expect(200);
    await api().put('/v1/admin/daily-exam/config').set(...auth(author)).send({
      version: cfg.body.version,
      enabled: true,
      startTime: '18:00',
      entryWindowSeconds: 300,
      durationSeconds: 60,
      questionCount: 18,
      correctPoints: 1,
      incorrectPoints: 0,
      unansweredPoints: 0,
    }).expect(200);

    now = new Date('2027-03-18T17:45:00+06:30');
    await scheduler.tick('SCHEDULER');
    now = new Date('2027-03-18T18:00:10+06:30');

    // Concurrent double-tap race from the same learner creates exactly 1 entry
    const [r1, r2] = await Promise.all([
      api().post('/v1/daily-exam/enter').set(...auth(loadLearners[0]!)),
      api().post('/v1/daily-exam/enter').set(...auth(loadLearners[0]!)),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([201, 201]);
    expect(r1.body.id).toBe(r2.body.id);

    async function runBurst<T>(label: string, items: string[], work: (id: string, idx: number) => Promise<T>) {
      const start = performance.now();
      const latencies: number[] = [];
      const results = await Promise.all(
        items.map(async (id, idx) => {
          const t0 = performance.now();
          const res = await work(id, idx);
          latencies.push(performance.now() - t0);
          return res;
        }),
      );
      latencies.sort((a, b) => a - b);
      if (process.env.RUN_DAILY_EXAM_LOAD === '1') {
        console.info(label, {
          count: items.length,
          p95Ms: Math.round(latencies[Math.ceil(0.95 * latencies.length) - 1]!),
          totalMs: Math.round(performance.now() - start),
        });
      }
      return results;
    }

    const sessions = await runBurst('DailyExam enter burst', loadLearners, (id) =>
      api().post('/v1/daily-exam/enter').set(...auth(id)).expect(201),
    );
    expect(new Set(sessions.map((s) => s.body.id)).size).toBe(loadLearners.length);

    await runBurst('DailyExam batch submit burst (within 45s grace)', loadLearners, (id, idx) => {
      const sess = sessions[idx]!.body;
      const item = sess.items[0];
      return api()
        .post(`/v1/exams/${sess.id}/submit`)
        .set(...auth(id))
        .send({ answers: [{ itemId: item.id, optionIds: [item.revision.options[0].id] }] })
        .expect(201);
    });

    await runBurst('DailyExam result + pre-release leaderboard burst', loadLearners, (id) =>
      Promise.all([
        api().get('/v1/daily-exam/result').set(...auth(id)).expect(200),
        api().get('/v1/daily-exam/leaderboard').set(...auth(id)).expect(200),
      ]),
    );

    // Verify 9:00 PM leaderboard burst after finalization
    now = new Date('2027-03-18T21:00:00+06:30');
    await scheduler.tick('SCHEDULER');
    await runBurst('DailyExam 9PM leaderboard burst', loadLearners, (id) =>
      api().get('/v1/daily-exam/leaderboard').set(...auth(id)).expect(200).expect(({ body }) => {
        expect(body.leaderboardReady).toBe(true);
        expect(body.rankingStatus).toBe('FINAL');
      }),
    );
  }, 90_000);
});
