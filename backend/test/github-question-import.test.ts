import 'reflect-metadata';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { seedRoles } from '../prisma/roles';
import { AppModule, configureApp } from '../src/app';
import { FirebaseIdTokens } from '../src/auth';
import { ENV, loadEnvironment } from '../src/config';
import { Database } from '../src/database';
import { describeSource } from '../src/github-question-source';
import { Questions } from '../src/questions';

const route = '/v1/admin/question-imports/github';
const repository = 'https://github.com/arkotthelegend/reference';
const grade = '11';
const mapping = { grade, subject: 'Chemistry', chapter: '3', subsection: '3.1' };
const path = (suffix: string) => 'quizzes/G11/G11_chem_Chapter_3' + suffix + '.json';
const kinds = ['MCQ', 'True_False', 'Fill_Blank'];
const paths = (subsection: string) => kinds.map((kind) => path(subsection + '_' + kind));
const selection = (files: string[]) => files.map((path) => ({ path, kind: describeSource(path).kind }));
const issuePath = path('_3.2_issues_MCQ');
const malformedPath = path('_3.2_malformed_MCQ');
const unavailablePath = path('_3.2_unavailable_MCQ');
const notePath = 'notes/grammar_active_passive_voice.json';
const nextChapter = kinds.map((kind) => 'quizzes/G11/G11_chem_Chapter_4_4.1_' + kind + '.json');
const knownIssuePath = 'quizzes/bio_Chapter_2_2.4_MCQ.json';
const fixture = process.env.REED_GITHUB_IMPORT_FIXTURE;
const empty = process.env.RUN_GITHUB_IMPORT_EMPTY === '1';
const project = 'github-import-fixture';
const roleNames = ['root', 'manager', 'writer', 'reviewer', 'learner'] as const;
const tree = 'a'.repeat(40);
const nextCommit = 'b'.repeat(40);

function synthetic(section: number, kind: number, count: number) {
  return Array.from({ length: count }, (_, index) => {
    const prompt = 'မြန်မာ $x^2$ — ' + [section, kind, index].join('.');
    const explanation = 'အဖြေကို $x^2$ ဖြင့် ရှင်းပြသည်။';
    if (kind === 0) return { type: 'mcq', q: prompt, a: ['မှန်ကန်သော အဖြေ', 'အခြားအဖြေ'], c: 0, e: explanation };
    if (kind === 1) return { type: 'tf', q: prompt, c: [true, 'false', 'true', false][index % 4], e: explanation };
    return { type: 'blank', q: prompt, c: 'deferred' };
  });
}

function git(args: string[]) {
  return execFileSync('git', ['-C', fixture!, ...args], { maxBuffer: 8 * 1024 * 1024 });
}

describe.skipIf(process.env.RUN_DB_TESTS !== '1')('GitHub import with PostgreSQL', () => {
  const accounts = Object.fromEntries(roleNames.map((role) => [role, role + '-' + randomUUID()])) as Record<typeof roleNames[number], string>;
  const subjectName = 'Grade 11 Chemistry' + (empty ? '' : ' ' + randomUUID());
  const destination = { subject: { name: subjectName }, topic: { name: 'Chapter 3.1' } };
  const commit = fixture ? git(['rev-parse', 'HEAD']).toString().trim() : '7'.repeat(40);
  let head = commit;
  const files = new Map<string, Buffer>();
  const rows = (file: string): { q: string; a?: string[]; c: number | string | boolean }[] => JSON.parse(files.get(file)!.toString());
  for (const [subsection, counts] of [[1, [25, 30, 19]], [2, [15, 15, 9]], [3, [15, 15, 8]], [4, [16, 15, 7]], [5, [16, 15, 7]]] as const) {
    paths('_3.' + subsection).forEach((file, kind) => files.set(file, fixture
      ? git(['show', commit + ':' + file]) : Buffer.from(JSON.stringify(synthetic(subsection, kind, counts[kind]!)))));
  }
  paths('').forEach((file, kind) => files.set(file, fixture ? git(['show', commit + ':' + file]) : Buffer.from(
    JSON.stringify([1, 2, 3, 4, 5].flatMap((section) => rows(paths('_3.' + section)[kind]!))))));
  files.set(issuePath, Buffer.from(JSON.stringify([
    { q: rows(paths('_3.1')[0]!)[0]!.q, a: ['Different answer', 'Other'], c: 0, e: 'Check the revision' },
    { q: 'မြန်မာ $x^2$ အသစ်', a: ['ပထမ', '$2$'], c: 0, e: '' },
    { q: 'Missing key', a: ['A', 'B'] }, { q: 'Bad index', a: ['A', 'B'], c: 9 },
    { q: 'Duplicate choices', a: ['Same', 'same'], c: 0 },
  ])));
  files.set(malformedPath, Buffer.from('[{'));
  files.set(unavailablePath, Buffer.from('[]'));
  files.set(notePath, Buffer.from('{"content":"Future study material"}'));
  nextChapter.forEach((file, kind) => files.set(file, fixture ? git(['show', commit + ':' + file])
    : Buffer.from(JSON.stringify(synthetic(41, kind, [27, 29, 25][kind]!)))));
  files.set(knownIssuePath, fixture ? git(['show', commit + ':' + knownIssuePath]) : Buffer.from(JSON.stringify([
    ...synthetic(24, 0, 23), { q: 'Malformed choice', a: ['First', 'Second\u0007'], c: 0, e: 'Invalid control character' },
  ])));

  let app: INestApplication;
  let db: Database;
  let api: ReturnType<typeof request>;
  let subjectId: string;
  let topicId: string;
  let batchId: string;
  let draftIds: string[];
  const headers = (role: keyof typeof accounts) => {
    const now = Math.floor(Date.now() / 1000);
    const payload = { iss: 'https://securetoken.google.com/' + project, aud: project, sub: accounts[role], exp: now + 3600,
      iat: now, auth_time: now, firebase: { sign_in_provider: 'password' } };
    return ['Authorization', 'Bearer test.' + Buffer.from(JSON.stringify(payload)).toString('base64url') + '.signature'] as const;
  };
  const discover = (role: keyof typeof accounts = 'manager') => api.post(route + '/discover').set(...headers(role)).send({ repository });
  const preview = (discoveryId: string, fields: object = {}, role: keyof typeof accounts = 'manager') =>
    api.post(route + '/preview').set(...headers(role)).send({ discoveryId, mapping, files: selection(paths('_3.1')), destination, ...fields });
  const confirm = (previewId: string, approveCatalog: boolean, role: keyof typeof accounts = 'manager') =>
    api.post(route + '/confirm').set(...headers(role)).send({ previewId, approveCatalog });

  beforeAll(async () => {
    vi.stubEnv('FIREBASE_PROJECT_ID', project);
    vi.stubEnv('FIREBASE_API_KEY', 'github_import_test_api_key');
    vi.stubEnv('CURRICULUM_REQUIRED', 'false');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input));
      if (url.hostname === 'identitytoolkit.googleapis.com') {
        const { idToken } = JSON.parse(String(init?.body));
        const { sub } = JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString());
        return Response.json({ users: [{ localId: sub }] });
      }
      if (url.hostname === 'api.github.com') {
        if (url.pathname.endsWith('/reference')) return Response.json({ private: false, default_branch: 'main' });
        if (url.pathname.endsWith('/commits/main')) return Response.json({ sha: head, commit: { tree: { sha: tree } } });
        if (url.pathname.endsWith('/git/trees/' + tree)) return Response.json({ truncated: false, tree: [...files].map(([path, bytes]) => ({
          type: 'blob', mode: '100644', path, size: bytes.length, sha: createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex'),
        })) });
      }
      if (url.hostname === 'raw.githubusercontent.com') {
        const [, , , pinned, ...parts] = url.pathname.split('/');
        expect(pinned).toBe(commit);
        const path = parts.join('/');
        const bytes = files.get(path);
        if (path !== unavailablePath && bytes) return new Response(new Uint8Array(bytes));
        return new Response(null, { status: 404 });
      }
      throw new Error('Unexpected fixture URL ' + url.origin + url.pathname);
    });
    const config = loadEnvironment();
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV).useValue(config)
      .overrideProvider(FirebaseIdTokens).useValue({ verify: async (token: string) =>
        JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()) }).compile();
    app = module.createNestApplication();
    configureApp(app, config);
    await app.init();
    db = app.get(Database);
    api = request(app.getHttpServer());
    if (!empty) await seedRoles(db);

    const root = (await api.get('/v1/me').set(...headers('root')).expect(200)).body.id as string;
    if (empty) {
      expect(await Promise.all([db.subject.count(), db.topic.count(), db.question.count()])).toEqual([0, 0, 0]);
      const args = [resolve('node_modules/tsx/dist/cli.mjs'), 'prisma/bootstrap-super-admin.ts', root, '--confirm-first-super-admin'];
      expect(execFileSync(process.execPath, args, { encoding: 'utf8' })).toContain('First Super Admin assigned');
      expect(() => execFileSync(process.execPath, args, { encoding: 'utf8', stdio: 'pipe' })).toThrow('A Super Admin already exists');
    } else {
      await db.userRole.create({ data: { userId: root, roleCode: 'SUPER_ADMIN' } });
    }
    for (const [role, code] of [['manager', 'SUPER_ADMIN'], ['writer', 'QUESTION_AUTHOR'], ['reviewer', 'QUESTION_EDITOR']] as const) {
      const id = (await api.get('/v1/me').set(...headers(role)).expect(200)).body.id;
      if (empty) await api.post('/v1/admin/users/' + id + '/roles').set(...headers('root')).send({ roleCode: code }).expect(201);
      else await db.userRole.create({ data: { userId: id, roleCode: code } });
    }
  }, 30_000);

  afterAll(async () => {
    await app?.close();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('previews the real source shape, authorizes catalog creation, rolls back a partial attempt and imports once across concurrent previews', async () => {
    await api.post(route + '/discover').send({ repository }).expect(401);
    await discover('learner').expect(403);
    await discover('reviewer').expect(403);
    const discovery = (await discover().expect(201)).body;
    expect(discovery.commit).toBe(commit);
    expect(discovery.files.filter(({ path }: { path: string }) => paths('_3.1').includes(path))).toHaveLength(3);
    const first = (await preview(discovery.discoveryId).expect(201)).body;
    const second = (await preview(discovery.discoveryId).expect(201)).body;
    expect(first.counts).toMatchObject({ source: 74, eligible: 74, deferred: 0, created: 0 });
    expect(first.files.map(({ count }: { count: number }) => count).sort((a: number, b: number) => a - b)).toEqual([19, 25, 30]);
    expect(first.destination.subject.name).toBe(subjectName);
    expect(first.destination.topic).toEqual({ id: null, name: 'Chapter 3.1' });
    expect(await db.subject.count({ where: { name: subjectName } })).toBe(0);
    if (empty) expect(await Promise.all([db.subject.count(), db.topic.count(), db.question.count()])).toEqual([0, 0, 0]);
    const writerDiscovery = (await discover('writer').expect(201)).body;
    await preview(discovery.discoveryId, {}, 'writer').expect(404);
    const writerPreview = (await preview(writerDiscovery.discoveryId, {}, 'writer').expect(201)).body.previewId;
    await confirm(writerPreview, true, 'learner').expect(403);
    await confirm(first.previewId, true, 'writer').expect(404);
    await confirm(first.previewId, false).expect(400);
    const writer = app.get(Questions);
    const realCreate = writer.createDraftIn.bind(writer);
    const fault = vi.spyOn(writer, 'createDraftIn').mockImplementationOnce(realCreate)
      .mockRejectedValueOnce(new Error('injected second draft failure'));
    await confirm(first.previewId, true).expect(500);
    fault.mockRestore();
    expect(await db.subject.count({ where: { name: subjectName } })).toBe(0);
    expect(await db.questionImport.count({ where: { previewId: first.previewId } })).toBe(0);

    head = nextCommit;
    const githubRequests = () => vi.mocked(globalThis.fetch).mock.calls.filter(([url]) =>
      ['api.github.com', 'raw.githubusercontent.com'].includes(new URL(String(url)).hostname));
    const fetchCount = githubRequests().length;
    const both = await Promise.all([confirm(first.previewId, true), confirm(second.previewId, true)]);
    expect(both.map(({ status }) => status), JSON.stringify(both.map(({ body }) => body.message))).toEqual([201, 201]);
    expect(githubRequests()).toHaveLength(fetchCount);
    expect(both.map(({ body }) => body.counts.created).sort((a, b) => a - b)).toEqual([0, 74]);
    const original = both.find(({ body }) => !body.repeated)!.body;
    batchId = original.id;
    draftIds = original.questionIds;
    ({ subject: { id: subjectId }, topic: { id: topicId } } = original.destination);
    expect(original).toMatchObject({ commit, counts: { source: 74, created: 74, alreadyPresent: 0, deferred: 0 } });
    expect(new Set(draftIds).size).toBe(74);
    expect(await db.question.count({ where: { topicId, headRevision: { status: 'DRAFT' }, publishedRevisionId: null } })).toBe(74);
    expect(await db.questionImport.count({ where: { topicId } })).toBe(1);
    expect((await confirm(first.previewId, true).expect(201)).body.counts.created).toBe(0);
    expect((await confirm(second.previewId, true).expect(201)).body.counts.created).toBe(0);
    const history = (await api.get(route).set(...headers('manager')).expect(200)).body;
    expect(history).toContainEqual(expect.objectContaining({ id: batchId, commit, counts: original.counts }));
    const { body: receipt } = await api.get(route + '/' + batchId).set(...headers('manager')).expect(200);
    expect(receipt.createdItems).toHaveLength(74);
    expect(receipt.issues.filter(({ category }: { category: string }) => category === 'deferred')).toHaveLength(0);
    await api.get(route + '/' + batchId).set(...headers('writer')).expect(404);
    expect(await db.adminAuditLog.count({ where: { action: 'question.create', entityId: { in: draftIds } } })).toBe(74);
    head = commit;
    const again = (await preview(discovery.discoveryId, { destination: { subject: { id: subjectId }, topic: { id: topicId } } }).expect(201)).body;
    expect(again.counts).toMatchObject({ eligible: 0, alreadyPresent: 74 });
    expect((await confirm(again.previewId, false).expect(201)).body.counts.created).toBe(0);
  }, 45_000);

  it('keeps drafts hidden, submits batches of at most 200, and publishes a sample for online and offline learners', async () => {
    const learner = headers('learner');
    const reviewer = headers('reviewer');
    const manager = headers('manager');
    await api.get('/v1/subjects/' + subjectId + '/topics').set(...learner).expect(200, []);
    await api.get('/v1/offline/packs').set(...learner).query({ q: subjectName }).expect(200, { items: [], next: null });
    const drafts = await db.questionRevision.findMany({ where: { questionId: { in: draftIds }, number: 1 },
      include: { options: { orderBy: { position: 'asc' } } } });
    const sample = [
      drafts.find((draft) => draft.type === 'SINGLE_CHOICE' && draft.options[0]?.isCorrect)!,
      drafts.find((draft) => draft.type === 'TRUE_FALSE' && draft.options[0]?.isCorrect)!,
      drafts.find((draft) => draft.type === 'TRUE_FALSE' && draft.options[1]?.isCorrect)!,
    ];
    expect(sample.every(Boolean)).toBe(true);
    expect(sample.every((draft) => draft.tags.includes('subsection:3.1'))).toBe(true);
    const blankDrafts = drafts.filter((draft) => draft.tags.includes('fill-blank'));
    expect(blankDrafts).toHaveLength(19);
    expect(blankDrafts.every((draft) => draft.tags.includes('subsection:3.1'))).toBe(true);
    const all = drafts.map(({ questionId, version }) => ({ questionId, version }));
    const batch = '/v1/admin/questions/batch-submit';
    const oversized = Array.from({ length: 201 }, (_, idx) => ({
      questionId: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, '0')}`,
      version: 1,
    }));
    await api.post(batch).set(...manager).send({ items: oversized }).expect(400);
    await api.post(batch).set(...manager).send({ items: all }).expect(201, { submitted: all.length });
    for (const [index, item] of sample.entries()) {
      const base = '/v1/admin/questions/' + item.questionId;
      if (index === 0) await api.post(base + '/approve').set(...headers('writer')).send({ version: item.version + 1 }).expect(403);
      const approved = (await api.post(base + '/approve').set(...reviewer).send({ version: item.version + 1 }).expect(201)).body;
      await api.post(base + '/publish').set(...reviewer).send({ version: approved.version }).expect(201);
    }
    await api.get('/v1/subjects/' + subjectId + '/topics').set(...learner).expect(200, [{ id: topicId, name: 'Chapter 3.1', chapterNumber: 3, locked: true }]);
    await api.post('/v1/practice/sessions').set(...learner)
      .send({ subjectId, topicIds: [topicId], requestId: randomUUID() }).expect(404);
    await api.patch('/v1/admin/topics/' + topicId).set(...manager)
      .send({ name: 'Chapter 3.1', chapterNumber: 1 }).expect(200);
    const filtered = { subjectId, bank: 'CURRENT', quizType: 'SINGLE_CHOICE', subsection: '3.1' };
    const chapters = await api.get('/v1/subjects/' + subjectId + '/topics').set(...learner).query({ bank: 'CURRENT' }).expect(200);
    expect(chapters.body[0].practiceOptions).toContainEqual({ type: 'SINGLE_CHOICE', subsections: ['3.1'] });
    await api.get('/v1/questions/available-count').set(...learner)
      .query({ ...filtered, topicIds: topicId }).expect(200, { count: 1 });
    const selected = await api.post('/v1/practice/sessions').set(...learner)
      .send({ ...filtered, topicIds: [topicId], requestId: randomUUID() }).expect(201);
    expect(selected.body.items.map((item: { revision: { id: string } }) => item.revision.id)).toEqual([sample[0]!.id]);
    const started = (await api.post('/v1/practice/sessions').set(...learner)
      .send({ subjectId, topicIds: [topicId], requestId: randomUUID() }).expect(201)).body;
    expect(started.items).toHaveLength(3);
    for (const item of started.items) {
      const source = sample.find(({ id }) => id === item.revision.id)!;
      expect(item.revision.options[0]).not.toHaveProperty('isCorrect');
      expect(item.revision.prompt).toBe(source.prompt);
      const optionId = source.options.find((option) => option.isCorrect)!.id;
      const grade = (await api.put('/v1/practice/sessions/' + started.id + '/items/' + item.id + '/answer')
        .set(...learner).send({ optionId }).expect(200)).body;
      expect(grade).toMatchObject({ isCorrect: true, explanation: '' });
    }
    const pack = '/v1/offline/packs/t.' + topicId + '.0.v2';
    const manifest = (await api.get(pack + '/manifest').set(...learner).expect(200)).body;
    expect(manifest.items).toHaveLength(3);
    const content = (await api.get(pack + '/content').set(...learner).query({
      version: manifest.version, revisions: sample.map(({ id }) => id).join(','),
    }).expect(200)).body.items.map(({ payload }: { payload: string }) => JSON.parse(payload));
    expect(content).toEqual(expect.arrayContaining(sample.map(({ prompt, options }) => expect.objectContaining({
      prompt, explanation: '', practiceTags: ['subsection:3.1'], options: options.map(({ id, text, isCorrect }) => ({ id, text, isCorrect })),
    }))));
    const occurredAt = new Date().toISOString();
    const sessionId = randomUUID();
    const itemId = randomUUID();
    const events = [
      { eventId: randomUUID(), type: 'PRACTICE_START', sessionId, subjectId, startedAt: occurredAt, items: [{ itemId, revisionId: sample[0]!.id }] },
      { eventId: randomUUID(), type: 'PRACTICE_ANSWER', sessionId, itemId, answeredAt: occurredAt, optionIds: [sample[0]!.options[0]!.id] },
      { eventId: randomUUID(), type: 'PRACTICE_COMPLETE', sessionId, completedAt: occurredAt },
    ];
    const sync = (await api.post('/v1/sync/events').set(...learner).send({ events }).expect(201)).body;
    expect(sync.results.map(({ status }: { status: string }) => status)).toEqual(['ACCEPTED', 'ACCEPTED', 'ACCEPTED']);
    await api.post('/v1/sync/events').set(...learner).send({ events }).expect(201, sync);
    expect(await db.answer.count({ where: { itemId } })).toBe(1);
  }, 30_000);

  it('compares chapter-wide sets, imports another subsection and reconciles errors and deferred notes', async () => {
    for (const [kind, total] of [87, 90, 50].entries()) {
      const key = ({ q, a, c }: ReturnType<typeof rows>[number]) => JSON.stringify([
        q.normalize().trim().replace(/\s+/gu, ' '), typeof c === 'number' && a ? a[c] : String(c),
      ]);
      const whole = rows(paths('')[kind]!);
      const sections = [1, 2, 3, 4, 5].flatMap((index) => rows(paths('_3.' + index)[kind]!));
      expect(whole).toHaveLength(total);
      expect(sections).toHaveLength(total);
      expect(whole.map(key).sort()).toEqual(sections.map(key).sort());
    }
    const discoveryId = (await discover().expect(201)).body.discoveryId;
    const mapped = { subject: { id: subjectId }, topic: { name: 'Chapter 3.2' } };
    const chapter2 = { ...mapping, subsection: '3.2' };
    const whole = (await preview(discoveryId, { files: selection(paths('')), mapping: { ...mapping, subsection: null },
      destination: { ...mapped, topic: { name: 'Chapter 3' } } }).expect(201)).body;
    expect(whole.counts.alreadyPresent).toBeGreaterThanOrEqual(74);
    const failed = (await preview(discoveryId, { mapping: chapter2, destination: mapped,
      files: selection([...paths('_3.2'), malformedPath, unavailablePath]) }).expect(201)).body;
    expect(failed.previewId).toBeNull();
    expect(failed.counts.fileErrors).toBe(2);
    expect(failed.files).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: malformedPath, count: null, error: expect.stringContaining('malformed JSON') }),
      expect.objectContaining({ path: unavailablePath, count: null, error: expect.stringContaining('could not find') }),
    ]));
    const next = (await preview(discoveryId, { mapping: chapter2, destination: mapped,
      files: selection([...paths('_3.2'), issuePath, notePath]) }).expect(201)).body;
    expect(next.counts).toMatchObject({ conflict: 1, invalid: 3, missingExplanation: 0, fileErrors: 0 });
    expect(next.issues).toContainEqual(expect.objectContaining({ path: notePath, number: 1, category: 'deferred' }));
    const receipt = (await confirm(next.previewId, true).expect(201)).body;
    const counts = receipt.counts;
    expect(counts.created).toBe(next.counts.eligible);
    expect(counts.source).toBe(counts.created + counts.alreadyPresent + counts.invalid + counts.conflict + counts.deferred);
    const needs = receipt.createdItems.find(({ path }: { path: string }) => path === issuePath).questionId;
    const submitted = (await api.post('/v1/admin/questions/' + needs + '/submit-review').set(...headers('manager')).send({ version: 1 }).expect(201)).body;
    const approved = (await api.post('/v1/admin/questions/' + needs + '/approve').set(...headers('reviewer')).send({ version: submitted.version }).expect(201)).body;
    await api.post('/v1/admin/questions/' + needs + '/publish').set(...headers('reviewer')).send({ version: approved.version }).expect(201);
    const topic = receipt.destination.topic.id;
    const writerDiscovery = (await discover('writer').expect(201)).body.discoveryId;
    const writerPreview = (await preview(writerDiscovery, { mapping: chapter2, destination: { ...mapped, topic: { id: topic } },
      files: selection([issuePath]) }, 'writer').expect(201)).body;
    expect(writerPreview.counts).toMatchObject({ alreadyPresent: 1, conflict: 1, invalid: 3 });
    await confirm(writerPreview.previewId, false, 'writer').expect(201);
    await preview(writerDiscovery, { mapping: { ...chapter2, grade: '10' }, destination: { ...mapped, topic: { id: topic } },
      files: selection([issuePath]) }, 'writer').expect(409);
  }, 30_000);

  it('rehearses a new chapter, retains the original prompt after an edit, and previews a source with known issues', async () => {
    const discoveryId = (await discover().expect(201)).body.discoveryId;
    const fields = {
      mapping: { ...mapping, chapter: '4', subsection: '4.1' },
      destination: { subject: { id: subjectId }, topic: { name: 'Chapter 4.1' } },
      files: selection(nextChapter),
    };
    const chapter = (await preview(discoveryId, fields).expect(201)).body;
    expect(chapter.counts).toMatchObject({ source: 81, eligible: 81, deferred: 0, invalid: 0 });
    const receipt = (await confirm(chapter.previewId, true).expect(201)).body;
    expect(receipt.counts).toMatchObject({ source: 81, created: 81, deferred: 0 });
    const questionId = receipt.createdItems[0].questionId;
    await api.patch('/v1/admin/questions/' + questionId).set(...headers('manager'))
      .send({ version: 1, prompt: 'Revised prompt for this existing question' }).expect(200);
    const afterEdit = (await preview(discoveryId, {
      ...fields, destination: { ...fields.destination, topic: { id: receipt.destination.topic.id } },
    }).expect(201)).body;
    expect(afterEdit.counts).toMatchObject({ eligible: 0, alreadyPresent: 81 });
    const knownIssue = (await preview(discoveryId, {
      mapping: { grade: '12', subject: 'Biology', chapter: '2', subsection: '2.4' },
      destination: { subject: { name: subjectName + ' Biology' }, topic: { name: 'Chapter 2.4' } },
      files: selection([knownIssuePath]),
    }).expect(201)).body;
    expect(knownIssue.counts).toMatchObject({ source: 24, eligible: 23, invalid: 1 });
    expect(knownIssue.issues).toContainEqual(expect.objectContaining({
      path: knownIssuePath, category: 'invalid', reason: expect.stringContaining('Unsupported control character'),
    }));
    const cleaned = (await confirm(knownIssue.previewId, true).expect(201)).body;
    expect(cleaned.counts).toMatchObject({ source: 24, created: 23, invalid: 1 });
  }, 30_000);

  it('imports one or several ranked questions from a pinned preview selection', async () => {
    const { body: discovery } = await discover().expect(201);
    const destination = { subject: { id: subjectId }, topic: { name: 'Ranked selection ' + randomUUID() } };
    const options = { rankedOnly: true, selectQuestions: true, files: selection(paths('_3.1').slice(0, 2)), destination };
    const { body: first } = await preview(discovery.discoveryId, options).expect(201);
    expect(first.questions.length).toBeGreaterThan(3);
    const [one] = first.questions.map(({ path, number }: { path: string; number: number }) => ({ path, number }));
    const finish = (previewId: string, selectedQuestions: object[]) =>
      api.post(route + '/confirm').set(...headers('manager')).send({ previewId, approveCatalog: true, selectedQuestions });
    await finish(first.previewId, [{ ...one, number: 500 }]).expect(400);
    const { body: single } = await finish(first.previewId, [one]).expect(201);
    expect(single.counts).toMatchObject({ source: 1, created: 1 });
    expect(single.createdItems).toEqual([expect.objectContaining(one)]);
    expect(single.selectedQuestions).toEqual([one]);
    await finish(first.previewId, [one]).expect(201).expect(({ body }) => expect(body.repeated).toBe(true));

    const { body: second } = await preview(discovery.discoveryId, {
      ...options, destination: { subject: { id: subjectId }, topic: { id: single.destination.topic.id } },
    }).expect(201);
    const more = second.questions.slice(0, 2).map(({ path, number }: { path: string; number: number }) => ({ path, number }));
    await finish(second.previewId, more).expect(201).expect(({ body }) => {
      expect(body.counts).toMatchObject({ source: 2, created: 2 });
      expect(body.createdItems).toEqual(more.map((item: object) => expect.objectContaining(item)));
    });
    expect(await db.question.count({ where: { topicId: single.destination.topic.id, rankedOnly: true } })).toBe(3);
  });

  it('imports drafts into the protected ranked bank when rankedOnly is enabled', async () => {
    const discoveryId = (await discover().expect(201)).body.discoveryId;
    const rankedFields = {
      mapping: { ...mapping, chapter: '3', subsection: '3.1' },
      destination: { subject: { name: subjectName + ' Ranked' }, topic: { name: 'Ranked 3.1' } },
      files: selection(paths('_3.1')),
      rankedOnly: true,
    };
    const learnerDiscovery = (await api.post(route + '/discover').set(...headers('learner')).send({ repository }).expect(403));
    expect(learnerDiscovery.status).toBe(403);
    const rankedPreview = (await preview(discoveryId, rankedFields).expect(201)).body;
    expect(rankedPreview.rankedOnly).toBe(true);
    expect(rankedPreview.counts).toMatchObject({ eligible: 25, deferred: 49 });
    const receipt = (await confirm(rankedPreview.previewId, true).expect(201)).body;
    expect(receipt.rankedOnly).toBe(true);
    expect(receipt.counts.created).toBe(25);
    const createdIds = receipt.createdItems.map(({ questionId }: { questionId: string }) => questionId);
    expect(await db.question.count({ where: { id: { in: createdIds }, rankedOnly: true } })).toBe(25);
  }, 30_000);
});
