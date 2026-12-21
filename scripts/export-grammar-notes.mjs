import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const DEFAULT_SOURCE_DIR = 'C:\\Users\\stephen\\Documents\\ChatGPT\\New project\\reference';
const DEFAULT_OUT_PATH = 'backend/prisma/grammar_notes.json';
const ANDROID_NOTES = 'android-app/app/src/main/assets/grammar_notes.json';

const PAST_EXAM_TITLE_FIXES = new Map([
  ['Introductory phases', 'Introductory Phrases'],
  ['Owning to', 'Owing To'],
  ['Participal phrases', 'Participle Phrases'],
  ['Linking Word', 'Linking Words'],
  ['Both And', 'Both ... and'],
  ['It is/ It was', 'It is / It was'],
  ['The more the less', 'The more / The less'],
  ['So that such that', 'So that / Such that'],
]);

function parseArgs(argv) {
  let sourceDir = DEFAULT_SOURCE_DIR;
  let outPath = DEFAULT_OUT_PATH;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--source' && argv[i + 1]) sourceDir = argv[++i];
    else if (arg === '--out' && argv[i + 1]) outPath = argv[++i];
  }
  return { sourceDir: resolve(sourceDir), outPath: resolve(outPath) };
}

function readGitCommit(sourceDir) {
  try {
    return execFileSync('git', ['-C', sourceDir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

function extractTopics(sourceText, marker) {
  const start = sourceText.indexOf(marker);
  if (start < 0) throw new Error(`Marker not found: ${marker}`);
  const end = sourceText.indexOf('];', start);
  if (end < 0) throw new Error(`Array terminator not found for: ${marker}`);
  const block = sourceText.slice(start, end);
  const topics = [];
  for (const match of block.matchAll(/\{\s*title:\s*"([^"]+)",\s*id:\s*"([^"]+)"\s*\}/g)) {
    topics.push({ title: match[1].trim(), id: match[2].trim() });
  }
  if (topics.length === 0) throw new Error(`No topics extracted for: ${marker}`);
  return topics;
}

function extractRulesMap(rewriteJsText) {
  const start = rewriteJsText.indexOf('var RULES = {');
  if (start < 0) return new Map();
  const end = rewriteJsText.indexOf('};', start);
  const block = end > start ? rewriteJsText.slice(start, end) : rewriteJsText.slice(start);
  const rules = new Map();
  for (const match of block.matchAll(/^\s*([a-z0-9_]+)\s*:\s*'((?:\\'|[^'])*)'\s*,?\s*$/gm)) {
    rules.set(match[1], match[2].replace(/\\'/g, "'"));
  }
  return rules;
}

function decodeHtmlEntities(text) {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function cleanInlineHtml(html, { keepBold = true } = {}) {
  let out = html
    .replace(/<\s*br\s*\/?>/gi, '\n');

  if (keepBold) {
    out = out
      .replace(/<\s*b\b[^>]*>/gi, '**')
      .replace(/<\s*\/\s*b\s*>/gi, '**');
  } else {
    out = out.replace(/<\s*\/?\s*b\b[^>]*>/gi, '');
  }

  out = out.replace(/<[^>]+>/g, '');
  out = decodeHtmlEntities(out);

  return out
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line, index, arr) => line.length > 0 || (index > 0 && index < arr.length - 1))
    .join('\n')
    .trim();
}

function parseNoteHtmlToBlocks(rawHtml) {
  const html = rawHtml.replace(/\r\n?/g, '\n').trim();
  const blocks = [];
  const tokenRegex = /<h4\b[^>]*>([\s\S]*?)<\/h4>|<div\b[^>]*class\s*=\s*['"]math-scroll-container['"][^>]*>([\s\S]*?)<\/div>|<li\b[^>]*>([\s\S]*?)<\/li>|<p\b[^>]*>([\s\S]*?)<\/p>/gi;

  let match;
  while ((match = tokenRegex.exec(html)) !== null) {
    if (match[1] !== undefined) {
      const text = cleanInlineHtml(match[1], { keepBold: false });
      if (text) blocks.push({ type: 'heading', text });
    } else if (match[2] !== undefined) {
      const inner = match[2];
      const pMatches = [...inner.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)];
      if (pMatches.length > 0) {
        for (const pMatch of pMatches) {
          const text = cleanInlineHtml(pMatch[1], { keepBold: true });
          if (text) blocks.push({ type: 'example', text });
        }
      } else {
        const text = cleanInlineHtml(inner, { keepBold: true });
        if (text) blocks.push({ type: 'example', text });
      }
    } else if (match[3] !== undefined) {
      const text = cleanInlineHtml(match[3], { keepBold: true });
      if (text) blocks.push({ type: 'bullet', text });
    } else if (match[4] !== undefined) {
      const text = cleanInlineHtml(match[4], { keepBold: true });
      if (text) blocks.push({ type: 'paragraph', text });
    }
  }

  return blocks;
}

function loadNoteBlocks(notePath) {
  if (!existsSync(notePath)) return [];
  const raw = readFileSync(notePath, 'utf8').replace(/^\uFEFF/, '').trim();
  let html = '';
  try {
    const parsed = JSON.parse(raw);
    html = typeof parsed?.content === 'string' ? parsed.content : '';
  } catch {
    // Recover malformed JSON such as unescaped quotes inside HTML content (e.g., grammar_inversion_full_verb.json).
    const recovered = raw.match(/"content"\s*:\s*"([\s\S]*)"\s*\}\s*$/);
    if (!recovered) {
      throw new Error(`Unable to parse or recover note file: ${notePath}`);
    }
    html = recovered[1]
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '\r')
      .replace(/\\t/g, '\t')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\');
  }
  return parseNoteHtmlToBlocks(html);
}

function loadQuizItems(quizPath) {
  if (!existsSync(quizPath)) {
    throw new Error(`Missing quiz file: ${quizPath}`);
  }
  const raw = readFileSync(quizPath, 'utf8').replace(/^\uFEFF/, '').trim();
  let arr;
  try {
    arr = JSON.parse(raw);
  } catch {
    const arrStart = raw.indexOf('[');
    if (arrStart < 0) throw new Error(`Invalid JSON array in quiz file: ${quizPath}`);
    arr = JSON.parse(raw.slice(arrStart));
  }
  if (!Array.isArray(arr) || arr.length === 0) {
    throw new Error(`Expected non-empty array in quiz file: ${quizPath}`);
  }
  return arr.map((item, idx) => {
    const q = typeof item?.q === 'string' ? item.q.trim() : '';
    const a = typeof item?.a === 'string' ? item.a.trim() : '';
    if (!q || !a) {
      throw new Error(`Invalid item at index ${idx} in ${quizPath}`);
    }
    return { q, a };
  });
}

function main() {
  const { sourceDir, outPath } = parseArgs(process.argv.slice(2));
  const gradesJs = readFileSync(join(sourceDir, 'grades.js'), 'utf8');
  const indexHtml = readFileSync(join(sourceDir, 'index.html'), 'utf8');
  const rewriteJs = readFileSync(join(sourceDir, 'grammar-rewrite.js'), 'utf8');

  const sourceCommit = readGitCommit(sourceDir);
  const rulesMap = extractRulesMap(rewriteJs);
  const standardRaw = extractTopics(gradesJs, 'const EN_GRAMMAR_TOPICS');
  const pastExamRaw = extractTopics(indexHtml, 'const oldENGrammarTopics');

  const topics = [];
  let standardNotesCount = 0;
  let standardItemsCount = 0;
  let pastExamItemsCount = 0;

  for (const raw of standardRaw) {
    const notePath = join(sourceDir, 'notes', `grammar_${raw.id}.json`);
    const quizPath = join(sourceDir, 'quizzes', `${raw.id}.json`);
    const noteBlocks = loadNoteBlocks(notePath);
    if (noteBlocks.length > 0) standardNotesCount++;
    const items = loadQuizItems(quizPath);
    standardItemsCount += items.length;
    topics.push({
      id: raw.id,
      group: 'standard',
      title: raw.title,
      rule: rulesMap.get(raw.id) ?? null,
      noteBlocks,
      items,
    });
  }

  for (const raw of pastExamRaw) {
    const cleanTitle = PAST_EXAM_TITLE_FIXES.get(raw.title) ?? raw.title;
    const quizPath = join(sourceDir, 'quizzes', `old_${raw.id}.json`);
    const items = loadQuizItems(quizPath);
    pastExamItemsCount += items.length;
    topics.push({
      id: `old_${raw.id}`,
      group: 'past_exam',
      title: cleanTitle,
      rule: null,
      noteBlocks: [],
      items,
    });
  }

  const catalog = {
    sourceCommit,
    topics,
  };

  const save = (path, data) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  };
  const notes = { ...catalog, topics: topics.map(topic => ({
    ...topic, items: [], exerciseCount: topic.items.length,
  })) };
  save(outPath, outPath === resolve(ANDROID_NOTES) ? notes : catalog);
  if (outPath === resolve(DEFAULT_OUT_PATH)) save(ANDROID_NOTES, notes);

  console.log(
    JSON.stringify({
      sourceCommit,
      outPath,
      standardTopics: standardRaw.length,
      standardNotes: standardNotesCount,
      standardItems: standardItemsCount,
      pastExamTopics: pastExamRaw.length,
      pastExamItems: pastExamItemsCount,
      totalTopics: topics.length,
      totalItems: standardItemsCount + pastExamItemsCount,
    }, null, 2),
  );
}

main();
