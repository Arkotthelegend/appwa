import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const [source, output = 'android-app/app/src/main/assets/myanmar_notes.json'] = process.argv.slice(2);
if (!source) throw new Error('Usage: node scripts/export-myanmar-notes.mjs <reference checkout> [output]');
const git = (...args) => execFileSync('git', ['-C', source, ...args], { encoding: 'utf8' });
const sourceCommit = git('rev-parse', 'HEAD').trim();
const read = path => git('show', sourceCommit + ':' + path).replace(/^\uFEFF/, '');
const grades = read('grades.js');
const topics = [];
const figures = ['ဥပမာ', 'ရူပက', 'ဝင်္ကဝုတ္တိ', 'အတိသယဝုတ္တိ', 'မြည်သံစွဲ'];
const clean = text => text.normalize().replace(/[_\s]/gu, '');

for (const grade of ['G10', 'G11', 'G12']) {
  const folder = grade === 'G12' ? 'quizzes/' : 'quizzes/' + grade + '/';
  const prefix = grade === 'G12' ? 'mm_' : grade + '_mm_';
  const config = grades.split(new RegExp('^    ' + grade.slice(1) + ': \\{', 'm'))[1].split(/^    \},/m)[0];
  const titles = kind => [...config.match(new RegExp('mm' + kind + 'Titles: \\[([^\\]]+)\\]'))[1]
    .matchAll(/['"]([^'"]+)['"]/gu)].map(match => match[1]);
  const play = config.match(/mmPlayCategory: ['"]([^'"]+)['"]/u)?.[1];
  const files = git('ls-tree', '-z', '--name-only', sourceCommit, folder).split('\0')
    .filter(path => path.startsWith(folder + prefix) && /(?:ခက်ဆစ်|အလင်္ကာ).*\.json$/u.test(path));
  function add(group, title, stem, optional = false) {
    const index = files.findIndex(path => clean(path) === clean(folder + prefix + stem + '.json'));
    if (optional && index < 0) return;
    if (index < 0) throw new Error('Missing ' + grade + ' ' + stem);
    const [path] = files.splice(index, 1);
    const rows = JSON.parse(read(path));
    if (!rows.length || rows.some(row => row.type || !row.q?.trim() || !row.a?.trim())) throw new Error(path);
    const items = rows.map(({ q, a }) => ({ q: q.trim(), a: a.trim() }));
    topics.push({ id: grade + '/' + group + '/' + title, group: grade + '/' + group, title, items });
  }
  for (const title of titles('Poetry')) add('poetry', title, 'ကဗျာ_ခက်ဆစ်_' + title);
  for (const title of titles('Prose')) add('prose', title, 'စကားပြေ_ခက်ဆစ်_' + title, grade === 'G11' && title === 'အလုပ်');
  if (play) add('play', play, play + '_ခက်ဆစ်');
  if (grade === 'G12') {
    for (const name of figures) add('figures', name + 'အလင်္ကာ', name + 'အလင်္ကာ');
    const duplicate = 'quizzes/mm_ရေသည်ပြဇာတ်_ခက်ဆစ်_ရေသည်.json';
    if (files.includes(duplicate) && JSON.stringify(JSON.parse(read(duplicate))) ===
        JSON.stringify(JSON.parse(read('quizzes/mm_ရေသည်_ခက်ဆစ်.json')))) files.splice(files.indexOf(duplicate), 1);
  }
  if (files.length) throw new Error('Unclassified: ' + files.join(', '));
  const selected = topics.filter(topic => topic.group.startsWith(grade + '/'));
  console.log(grade, selected.length, selected.flatMap(topic => topic.items).length);
}
writeFileSync(output, JSON.stringify({ sourceCommit, topics }, null, 2) + '\n');
