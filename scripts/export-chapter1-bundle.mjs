import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const apiBase = (process.env.REED_API_URL || 'https://reed-v0z7.onrender.com').replace(/\/+$/, '');
const token = process.env.REED_ADMIN_TOKEN;
const output = process.argv[2] || 'android-app/app/src/main/assets/chapter1_bundle.json';

if (!token) {
  console.error('Set REED_ADMIN_TOKEN to a Superadmin Firebase ID token.');
  console.error('Or download chapter1_bundle.json from Admin -> App settings -> App updates.');
  process.exit(1);
}

const url = `${apiBase}/v1/admin/app-release/chapter1-bundle`;
const res = await fetch(url, {
  headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
});
if (!res.ok) {
  throw new Error(`Export failed: HTTP ${res.status} ${await res.text()}`);
}

const data = await res.json();
if (data.formatVersion !== 1 || !Array.isArray(data.topics)) {
  throw new Error('Unexpected chapter1_bundle.json format');
}
for (const entry of data.topics) {
  if (entry?.topic?.chapterNumber !== 1) {
    throw new Error(`Refusing non-Chapter-1 topic in bundle: ${entry?.topic?.id}`);
  }
}

const json = JSON.stringify(data);
writeFileSync(output, json + '\n', 'utf8');
const gzBytes = gzipSync(Buffer.from(json)).length;
console.log(
  `Saved ${output}: ${data.topicCount} topics, ${data.questionCount} questions, ` +
    `${(Buffer.byteLength(json) / 1024).toFixed(1)} KiB raw, ${(gzBytes / 1024).toFixed(1)} KiB gzip`,
);
