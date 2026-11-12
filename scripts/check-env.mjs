#!/usr/bin/env node
// Presence/format check only. Never contacts Notion or prints environment values.
import { createRequire } from 'node:module';

const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log('node --env-file=.env.local scripts/check-env.mjs --environment=development');
  console.log('Environments: development, preview, production. Values are never printed; no network requests are made.');
  process.exit(0);
}
if (args.length > 1 || args.some(arg => !/^--environment=(development|preview|production)$/.test(arg))) {
  console.error('Use --environment=development, --environment=preview, or --environment=production.');
  process.exit(2);
}
const target = args.length ? args[0].split('=')[1] : 'development';
// Set the target before loading the same selector used by the server functions.
process.env.VERCEL_ENV = target;
const require = createRequire(import.meta.url);
const { pick } = require('../api/_notion.js');
const required = [
  ['NOTION_TOKEN', 'NOTION_API_KEY', 'NOTION_SECRET'],
  ['NOTION_GALLERY_DB_ID', 'NOTION_GALLERY_DATABASE_ID'],
  ['NOTION_CONSULT_DB_ID', 'NOTION_CONSULT_DATABASE_ID'],
  ['NOTION_CONTENT_DB_ID', 'NOTION_CONTENT_DATABASE_ID'],
  ['NOTION_ABOUT_DB_ID', 'NOTION_ABOUT_DATABASE_ID'],
];
const databaseId = /^(?:[a-f\d]{32}|[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12})$/i;
let failures = 0;
function failed(name, reason) { failures++; console.error('MISSING/INVALID ' + name + ': ' + reason); }
function placeholder(value) { return /여기에|^(?:placeholder|your[_ -]|replace[_ -]|change[_ -]?me|<)/i.test(value); }

console.log('Environment: ' + target);
for (const candidates of required) {
  const name = candidates.find(candidate => pick(candidate));
  if (!name) { failed(candidates[0], '값을 등록하세요.'); continue; }
  const value = pick(name);
  const source = target !== 'production' && process.env[name + '_DEV'] ? name + '_DEV' : name;
  if (value !== value.trim() || placeholder(value)) {
    failed(candidates[0], '앞뒤 공백 또는 예시 값을 실제 설정으로 바꾸세요.');
  } else if (candidates[0] !== 'NOTION_TOKEN' && !databaseId.test(value)) {
    failed(candidates[0], '전체 URL이 아닌 32자리 ID 또는 UUID가 필요합니다.');
  } else console.log('OK ' + candidates[0] + ' <- ' + source);
}

const webhook = process.env.CONSULT_WEBHOOK_URL;
if (webhook) {
  let valid = false;
  try { valid = ['https:', 'http:'].includes(new URL(webhook).protocol); } catch {}
  if (!valid || webhook !== webhook.trim() || placeholder(webhook)) failed('CONSULT_WEBHOOK_URL', '유효한 HTTP(S) 웹훅 URL이 필요합니다.');
  else console.log('OPTIONAL CONSULT_WEBHOOK_URL: configured (no _DEV override)');
} else console.log('OPTIONAL CONSULT_WEBHOOK_URL: not configured');

console.log('NOTION_VERSION: ' + (process.env.NOTION_VERSION ? 'explicitly configured' : 'project default'));
console.log('이 검사는 값의 유무와 형식만 확인합니다. DB 접근 권한·환경 분리·실제 접수는 별도로 검증하세요.');
process.exitCode = failures ? 1 : 0;
