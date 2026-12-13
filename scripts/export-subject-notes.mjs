import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const [source, output = 'android-app/app/src/main/assets/subject_notes.json'] = process.argv.slice(2);
if (!source) throw new Error('Usage: node scripts/export-subject-notes.mjs <reference checkout> [output]');

const git = (...args) => execFileSync('git', ['-C', source, ...args], { encoding: 'utf8' });
const sourceCommit = git('rev-parse', 'HEAD').trim();
const read = (path) => git('show', `${sourceCommit}:${path}`).replace(/^\uFEFF/, '');
const readJson = (path) => JSON.parse(read(path));

function sanitize(raw) {
  let text = String(raw ?? '')
    .replace(/\u000c/g, '\\f')
    .replace(/\t(?=[a-zA-Z])/g, '\\t')
    .trim();
  // One Chemistry Chapter 5 definition includes an undelimited LaTeX concentration expression.
  if (!text.includes('$') && text.includes('1.0 \\times 10^{-7} \\text{ mol dm}^{-3}')) {
    text = text.replace(
      '1.0 \\times 10^{-7} \\text{ mol dm}^{-3}',
      '$1.0 \\times 10^{-7} \\text{ mol dm}^{-3}$',
    );
  }
  return text;
}

function hasDelimiters(text) {
  return (text.match(/\$/g) || []).length >= 2 ||
    (text.includes('\\(') && text.includes('\\)')) ||
    (text.includes('\\[') && text.includes('\\]'));
}

function wrapLatex(raw) {
  const text = sanitize(raw);
  return hasDelimiters(text) ? text : `$${text}$`;
}

const topics = [];
const seenIds = new Set();

function pushTopic(topic) {
  if (!topic.id || !topic.group || !topic.title?.trim()) {
    throw new Error(`Invalid topic metadata: ${JSON.stringify(topic)}`);
  }
  if (seenIds.has(topic.id)) {
    throw new Error(`Duplicate topic id: ${topic.id}`);
  }
  seenIds.add(topic.id);

  const items = topic.items || [];
  const noteBlocks = topic.noteBlocks || [];
  if (items.length === 0 && noteBlocks.length === 0) {
    throw new Error(`Empty topic: ${topic.id}`);
  }
  const seenItems = new Set();
  for (const item of items) {
    if (!item.q?.trim() || !item.a?.trim()) {
      throw new Error(`Blank card in ${topic.id}: ${JSON.stringify(item)}`);
    }
    const sig = `${item.q}\u0000${item.a}`;
    if (seenItems.has(sig)) {
      throw new Error(`Duplicate card in ${topic.id}: ${item.q}`);
    }
    seenItems.add(sig);
  }
  for (const block of noteBlocks) {
    if (!block.type?.trim() || !block.text?.trim()) {
      throw new Error(`Blank note block in ${topic.id}: ${JSON.stringify(block)}`);
    }
  }
  topics.push(topic);
}

function addDefinitions(grade, subject, chapters) {
  for (const { chapter, path } of chapters) {
    const rows = readJson(path);
    pushTopic({
      id: `${grade}/${subject}/definitions/ch${chapter}`,
      group: `${grade}/${subject}/definitions`,
      title: `Chapter ${chapter}`,
      items: rows.map((row) => ({
        q: sanitize(row.title),
        a: sanitize(row.content),
      })),
    });
  }
}

function addFormulas(grade, subject, chapters) {
  for (const { chapter, path } of chapters) {
    const rows = readJson(path);
    pushTopic({
      id: `${grade}/${subject}/formulas/ch${chapter}`,
      group: `${grade}/${subject}/formulas`,
      title: `Chapter ${chapter}`,
      items: rows.map((row) => ({
        q: sanitize(row.content),
        a: wrapLatex(row.name),
      })),
    });
  }
}

function addDialogues(grade, path) {
  const rows = readJson(path);
  for (const [index, row] of rows.entries()) {
    const title = sanitize(row.title);
    const lines = sanitize(row.content)
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    pushTopic({
      id: `${grade}/en/dialogues/${index + 1}`,
      group: `${grade}/en/dialogues`,
      title,
      noteBlocks: lines.map((text) => ({ type: 'paragraph', text })),
      items: [],
    });
  }
}

// Physics (G10 Ch 1-11, G11 Ch 1-12, G12 Ch 1-13)
addDefinitions('G10', 'phy', Array.from({ length: 11 }, (_, i) => ({
  chapter: i + 1,
  path: `quizzes/G10/G10_phy_Chapter_${i + 1}_Def.json`,
})));
addFormulas('G10', 'phy', Array.from({ length: 11 }, (_, i) => ({
  chapter: i + 1,
  path: `quizzes/G10/G10_phy_Chapter_${i + 1}_Formula.json`,
})));
addDefinitions('G11', 'phy', Array.from({ length: 12 }, (_, i) => ({
  chapter: i + 1,
  path: `quizzes/G11/G11_phy_Chapter_${i + 1}_Def.json`,
})));
addFormulas('G11', 'phy', Array.from({ length: 12 }, (_, i) => ({
  chapter: i + 1,
  path: `quizzes/G11/G11_phy_Chapter_${i + 1}_Formula.json`,
})));
addDefinitions('G12', 'phy', Array.from({ length: 13 }, (_, i) => ({
  chapter: i + 1,
  path: `quizzes/phy_Chapter_${i + 1}_definition.json`,
})));
addFormulas('G12', 'phy', Array.from({ length: 13 }, (_, i) => ({
  chapter: i + 1,
  path: `quizzes/phy_Chapter_${i + 1}_formula.json`,
})));

// Chemistry (G10 Ch 1-8, G11 Ch 1-8 reconciled, G12 Ch 1-8)
addDefinitions('G10', 'chem', Array.from({ length: 8 }, (_, i) => ({
  chapter: i + 1,
  path: i + 1 === 8
    ? 'quizzes/G10/G10_chem_Chapter_8_definition_.json'
    : `quizzes/G10/G10_chem_Chapter_${i + 1}_definition.json`,
})));

// Reconcile G11 Chem Ch 1: quizzes/G11/G11_chem_Chapter_1_definition.json accidentally duplicates Ch 8;
// the genuine Ch 1 Gas Laws glossary lives at quizzes/G10/G11_chem_Chapter_1_Key_Terms.json.
if (read('quizzes/G11/G11_chem_Chapter_1_definition.json').trim() !==
    read('quizzes/G11/G11_chem_Chapter_8_definition.json').trim()) {
  throw new Error('Expected G11_chem_Chapter_1_definition.json to match G11_chem_Chapter_8_definition.json');
}
addDefinitions('G11', 'chem', [
  { chapter: 1, path: 'quizzes/G10/G11_chem_Chapter_1_Key_Terms.json' },
  ...Array.from({ length: 7 }, (_, i) => ({
    chapter: i + 2,
    path: `quizzes/G11/G11_chem_Chapter_${i + 2}_definition.json`,
  })),
]);

addDefinitions('G12', 'chem', Array.from({ length: 8 }, (_, i) => ({
  chapter: i + 1,
  path: i + 1 === 6
    ? 'quizzes/chem_charter_6 _definition.json'
    : `quizzes/chem_Chapter_${i + 1}_definition.json`,
})));

// Economics (G12 Ch 1-5, 7-8; Ch 6 skipped per grades.js ecoSkip: [6])
addDefinitions('G12', 'eco', [1, 2, 3, 4, 5, 7, 8].map((chapter) => ({
  chapter,
  path: `quizzes/eco_Chapter_${chapter}_definition.json`,
})));

// English Dialogues (G10, G11, G12) & Q&A (G12)
addDialogues('G10', 'quizzes/G10/G10_en_dialogues.json');
addDialogues('G11', 'quizzes/G11/G11_en_dialogues.json');
addDialogues('G12', 'quizzes/en_dialogues.json');

const qaUnits = readJson('quizzes/en_qa.json');
for (const [index, unit] of qaUnits.entries()) {
  pushTopic({
    id: `G12/en/qa/${index + 1}`,
    group: 'G12/en/qa',
    title: sanitize(unit.title),
    items: unit.items.map((item) => ({
      q: sanitize(item.q),
      a: sanitize(item.a),
    })),
  });
}

// Validate every LaTeX expression against bundled KaTeX + mhchem
const sandbox = { console };
sandbox.window = sandbox;
sandbox.self = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(readFileSync('android-app/app/src/main/assets/katex/katex.min.js', 'utf8'), sandbox);
vm.runInContext(readFileSync('android-app/app/src/main/assets/katex/mhchem.min.js', 'utf8'), sandbox);
const preProcess = (tex) => tex.replace(/_{2,}/g, '\\underline{\\phantom{000}}');

let exprCount = 0;
const katexErrors = [];
for (const topic of topics) {
  const texts = [
    topic.title,
    ...(topic.noteBlocks || []).map((b) => b.text),
    ...(topic.items || []).flatMap((it) => [it.q, it.a]),
  ];
  for (const t of texts) {
    const matches = [...String(t).matchAll(/\$\$([\s\S]+?)\$\$|\$([^$]+?)\$|\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]/g)];
    for (const m of matches) {
      const tex = m[1] || m[2] || m[3] || m[4];
      exprCount++;
      const html = sandbox.katex.renderToString(preProcess(tex), {
        throwOnError: false, strict: 'ignore', trust: false, maxExpand: 500, maxSize: 12,
      });
      if (html.includes('katex-error')) {
        katexErrors.push({ topicId: topic.id, tex });
      }
    }
  }
}
if (katexErrors.length > 0) {
  throw new Error(`KaTeX validation failed (${katexErrors.length}): ${JSON.stringify(katexErrors.slice(0, 5))}`);
}

const byGroup = {};
for (const topic of topics) {
  byGroup[topic.group] = byGroup[topic.group] || { topics: 0, items: 0, noteBlocks: 0 };
  byGroup[topic.group].topics++;
  byGroup[topic.group].items += (topic.items || []).length;
  byGroup[topic.group].noteBlocks += (topic.noteBlocks || []).length;
}
console.log('Total topics:', topics.length, '| Total cards:', topics.reduce((a, t) => a + (t.items || []).length, 0), '| LaTeX checked:', exprCount, '| Errors: 0');
console.log(byGroup);

writeFileSync(output, JSON.stringify({ sourceCommit, topics }, null, 2) + '\n');
