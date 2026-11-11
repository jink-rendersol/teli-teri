'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const parent = '11111111111111111111111111111111';
const db = '22222222222222222222222222222222';
async function mockSeed(existing, configured, discovery = true) {
  const { seed } = await import('../scripts/seed-about.mjs');
  const previous = global.fetch; const calls = [];
  global.fetch = async (url, options = {}) => {
    const path = url.replace('https://api.notion.com/v1', ''); calls.push({ path, method: options.method || 'GET' });
    let value;
    if (path.startsWith('/blocks/')) value = { results: discovery ? [{ id: db, type: 'child_database', child_database: { title: 'About' } }] : [] };
    else if (path.endsWith('/query')) value = { results: existing ? [{ id: 'existing-row' }] : [] };
    else value = { id: db, parent: { page_id: parent } };
    return { ok: true, status: 200, json: async () => value };
  };
  try { await seed('dev', 'mock-token', parent, configured ? db : undefined); } finally { global.fetch = previous; }
  return calls;
}
test('configured About DB with content is reused without content changes', async () => {
  const calls = await mockSeed(true, true);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(c => c.method === 'GET' || c.path.endsWith('/query')));
});
test('discover and reuse existing About DB without archiving it', async () => {
  const calls = await mockSeed(true, false);
  assert.ok(!calls.some(c => c.method === 'PATCH' || c.path === '/databases'));
  assert.ok(!calls.some(c => c.path === '/pages'));
});
test('new empty DB gets initial rows; no archive or delete requests', async () => {
  const calls = await mockSeed(false, false, false);
  assert.equal(calls.filter(c => c.path === '/databases').length, 1);
  assert.ok(calls.some(c => c.path === '/pages'));
  assert.ok(calls.every(c => !['PATCH', 'DELETE'].includes(c.method)));
});
test('default execution does not access production credentials', () => {
  const output = execFileSync(process.execPath, ['--input-type=module', '-e', "globalThis.fetch = () => { throw Error('unexpected network'); }; const {main} = await import('./scripts/seed-about.mjs'); await main();"], {
    cwd: require('node:path').resolve(__dirname, '..'), encoding: 'utf8',
    env: { PATH: process.env.PATH, NOTION_TOKEN: 'prod-must-not-be-used', NOTION_ABOUT_PAGE_ID: parent },
  });
  assert.match(output, /dev: 토큰 또는 부모 페이지 없음/);
});
