import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const file = (path) => new URL('../' + path, import.meta.url);
const config = JSON.parse(readFileSync(file('firebase.json'), 'utf8'));
const targets = JSON.parse(readFileSync(file('.firebaserc'), 'utf8')).targets;
const expected = { admin: 'admin-web', payment: 'payment-web' };
assert.deepEqual(config.hosting.map((entry) => entry.target).sort(), Object.keys(expected));
const [project] = Object.values(targets);
assert.ok(project?.hosting.admin?.length === 1 && project.hosting.payment?.length === 1);
assert.notEqual(project.hosting.admin[0], project.hosting.payment[0]);

const target = process.argv[2];
assert.ok(Object.hasOwn(expected, target), 'Pass admin or payment');
const site = config.hosting.find((entry) => entry.target === target);
const folder = expected[target];
assert.equal(site.public, folder + '/dist');
assert.ok(site.predeploy.includes('npm --prefix ' + folder + ' run build -- --mode firebase'));
assert.ok(site.rewrites.some((rule) => rule.source === '**' && rule.destination === '/index.html'));
const headersFor = (source) => Object.fromEntries(
  (site.headers?.find((rule) => rule.source === source)?.headers ?? []).map(({ key, value }) => [key, value]),
);
assert.equal(headersFor('**')['Cache-Control'], 'no-cache');
assert.equal(headersFor('**')['X-Content-Type-Options'], 'nosniff');
assert.match(headersFor('/assets/**')['Cache-Control'] ?? '', /\bimmutable\b/);
const index = readFileSync(file(site.public + '/index.html'), 'utf8');
const script = index.match(/<script[^>]*src="(\/assets\/[^"]+\.js)"/)?.[1];
assert.ok(script, 'Vite entry chunk is missing');
assert.ok(statSync(file(site.public + script)).isFile());
console.log('Verified Firebase Hosting target ' + target);
