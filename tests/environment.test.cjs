'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const secret = 'mock-integration-value-do-not-print';
const base = () => ({ NOTION_TOKEN: secret, NOTION_GALLERY_DB_ID: '1'.repeat(32), NOTION_CONSULT_DB_ID: '2'.repeat(32),
  NOTION_CONTENT_DB_ID: '3'.repeat(32), NOTION_ABOUT_DB_ID: '4'.repeat(32) });
function run(env, target = 'development') {
  return spawnSync(process.execPath, ['scripts/check-env.mjs', '--environment=' + target], {
    cwd: root, env: { PATH: process.env.PATH, ...env }, encoding: 'utf8'
  });
}
test('environment check accepts canonical settings and never prints secret values', () => {
  const result = run(base());
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /OK NOTION_ABOUT_DB_ID/);
  for (const value of Object.values(base())) assert.ok(!(result.stdout + result.stderr).includes(value));
});
test('Preview resolves DEV overrides using the server selector, even when base IDs are invalid', () => {
  const env = Object.fromEntries(Object.entries(base()).map(([key, value]) => [key + '_DEV', value]));
  const result = run({ ...env, NOTION_GALLERY_DB_ID: 'invalid-base' }, 'preview');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /NOTION_GALLERY_DB_ID <- NOTION_GALLERY_DB_ID_DEV/);
});
test('Production rejects DEV-only settings instead of silently using test credentials', () => {
  const env = Object.fromEntries(Object.entries(base()).map(([key, value]) => [key + '_DEV', value]));
  const result = run(env, 'production');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /NOTION_TOKEN/);
  assert.ok(!(result.stdout + result.stderr).includes(secret));
});
test('environment check reports missing settings and malformed IDs without exposing their values', () => {
  const badId = 'https://example.com/private-database-id';
  const env = { ...base(), NOTION_ABOUT_DB_ID: badId };
  delete env.NOTION_CONSULT_DB_ID;
  const result = run(env);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /NOTION_ABOUT_DB_ID/);
  assert.match(result.stderr, /NOTION_CONSULT_DB_ID/);
  assert.ok(!result.stderr.includes(badId));
});
test('environment check rejects unsupported targets and validates optional webhook syntax', () => {
  assert.equal(run(base(), 'prodution').status, 2);
  const result = run({ ...base(), CONSULT_WEBHOOK_URL: 'not-a-url' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /CONSULT_WEBHOOK_URL/);
  assert.ok(!result.stderr.includes('not-a-url'));
});
