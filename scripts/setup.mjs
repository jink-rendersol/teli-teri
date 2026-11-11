#!/usr/bin/env node
/* ============================================================
   teli teri — 갤러리·상담·홈 문구 초기 설정
   다른 사람의 Notion + Vercel 로 이 사이트를 옮길 때 사용.

   하는 일 (멱등 — 여러 번 돌려도 안전):
     1) 부모 페이지 아래 DB 3개 생성: 갤러리 / 상담 신청 / 홈 문구
        (이미 같은 이름의 DB가 있으면 재사용)
     2) 초기 데이터 시딩 (갤러리 9개 + 홈 문구 6개; 행이 이미 있으면 건너뜀)
     3) 로컬 .env 작성 (토큰 + DB ID 3개)
     4) (--deploy) Vercel 환경변수 등록 + 배포  /  아니면 명령만 출력

   사전 준비 (수동, 약 2분):
     A) https://www.notion.so/my-integrations → New integration(Internal) → 토큰 복사
     B) Notion 에 빈 페이지 1개 생성 → ••• → 연결(Connections) 로 위 인테그레이션 추가
        → 그 페이지 URL 복사

   사용:
     NOTION_TOKEN=ntn_xxx NOTION_PARENT_URL="https://notion.so/..." \
       node scripts/setup.mjs
     옵션:
       --base-url=https://<your>.vercel.app   갤러리 이미지가 가리킬 도메인
                                              (기본: https://teli-teri.vercel.app)
       --deploy                               Vercel env 등록 + 배포까지 실행
       --webhook=https://hooks.slack.com/...  새 상담 알림 웹훅(Slack/Discord)
       --env-out=.env                         .env 출력 경로(기본 .env)
   ============================================================ */
'use strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const V = '2022-06-28';

// ---- 인자/환경 ----
const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const m = a.match(/^--([^=]+)=?(.*)$/);
  return m ? [m[1], m[2] === '' ? true : m[2]] : [a, true];
}));
function readEnvFile(p) {
  try { return Object.fromEntries(fs.readFileSync(p, 'utf8').split(/\n/)
    .filter((l) => l.trim() && !l.startsWith('#') && l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])); }
  catch { return {}; }
}
const fileEnv = readEnvFile(path.join(ROOT, '.env'));
const TOKEN = process.env.NOTION_TOKEN || args.token || fileEnv.NOTION_TOKEN;
const PARENT_URL = process.env.NOTION_PARENT_URL || args['parent-url'] || fileEnv.NOTION_URL || fileEnv.NOTION_PARENT_URL;
const BASE_URL = (args['base-url'] || process.env.BASE_URL || 'https://teli-teri.vercel.app').replace(/\/$/, '');
const WEBHOOK = args.webhook || process.env.CONSULT_WEBHOOK_URL || '';
const ENV_OUT = path.resolve(ROOT, (args['env-out'] || '.env'));
const DO_DEPLOY = !!args.deploy;

function die(msg) { console.error('\n✗ ' + msg + '\n'); process.exit(1); }
if (!TOKEN) die('NOTION_TOKEN 이 필요합니다. (예: NOTION_TOKEN=ntn_... node scripts/setup.mjs)');
if (!PARENT_URL) die('NOTION_PARENT_URL 이 필요합니다. 인테그레이션을 연결한 빈 페이지의 URL.');

function parsePageId(u) {
  const seg = String(u).split('?')[0].split('#')[0].replace(/\/$/, '').split('/').pop().replace(/-/g, '');
  const m = seg.match(/[0-9a-f]{32}$/i);
  if (!m) die('부모 페이지 ID 를 URL 에서 찾지 못했습니다: ' + u);
  return m[0];
}
const PARENT = parsePageId(PARENT_URL);

// ---- Notion REST ----
async function notion(p, method = 'GET', body) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch('https://api.notion.com/v1/' + p, {
      method,
      headers: { Authorization: 'Bearer ' + TOKEN, 'Notion-Version': V, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 429 || res.status === 529) { await new Promise(r => setTimeout(r, 1500)); continue; }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error((data.code || '') + ' ' + (data.message || res.status)); e.status = res.status; throw e; }
    return data;
  }
  throw new Error('Notion API 재시도 초과: ' + p);
}
const rt = (s) => [{ type: 'text', text: { content: String(s) } }];

// ---- 데이터 정의 ----
const SELECT = (names) => ({ select: { options: names.map((n, i) => ({ name: n, color: ['brown','orange','gray','yellow','green','blue','purple','red','pink','default'][i % 10] })) } });

const GALLERY_SCHEMA = {
  '제목': { title: {} },
  '카테고리': SELECT(['주거', '카페 다이닝', '오피스', '리테일', '스테이']),
  '메타': { rich_text: {} },
  '위치': { rich_text: {} },
  '순서': { number: { format: 'number' } },
  '공개': { checkbox: {} },
};
const CONSULT_SCHEMA = {
  '이름': { title: {} },
  '연락처': { phone_number: {} },
  '이메일': { email: {} },
  '공간 형태': SELECT(['아파트', '빌라 · 연립', '단독주택', '오피스텔', '상가 · 상업공간', '기타']),
  '면적': { rich_text: {} },
  '방 갯수': SELECT(['원룸 · 오픈형', '1개', '2개', '3개', '4개 이상']),
  '화장실': SELECT(['1개', '2개', '3개 이상']),
  '주소': { rich_text: {} },
  '예산': SELECT(['3천만 원 이하', '3 – 7천만 원', '7천 – 1.5억 원', '1.5억 원 이상', '아직 미정']),
  '착공 희망일': { date: {} },
  '통화 가능 시간': SELECT(['오전 (9 – 12시)', '점심 (12 – 14시)', '오후 (14 – 18시)', '저녁 (18시 이후)', '아무 때나 괜찮아요']),
  '첨부 도면': { files: {} },
  '개인정보 동의': { checkbox: {} },
  '상태': SELECT(['신규 접수', '연락 완료', '상담 진행', '계약', '보류']),
  '메모': { rich_text: {} },
  '접수 일시': { created_time: {} },
};
const CONTENT_SCHEMA = { '키': { title: {} }, '값': { rich_text: {} }, '설명': { rich_text: {} } };

const img = (file, cap) => ({ object: 'block', type: 'image', image: { type: 'external', external: { url: BASE_URL + '/' + file }, caption: rt(cap) } });
const GALLERY_SEED = [
  { title: '한남 레지던스', cat: '주거', meta: '단독주택 · 198㎡ · 2024', loc: '서울 용산구 한남동', order: 1, shots: [
    ['assets/images/photo-01.jpg', 'Living — 오후의 빛이 오래 머무는 자리.'], ['assets/images/photo-04.jpg', 'Kitchen — 담백한 선들이 손길을 기다린다.'], ['assets/images/photo-05.jpg', 'Lounge — 비움으로 넓어진 집.'] ] },
  { title: '성수 아틀리에 카페', cat: '카페 다이닝', meta: '카페 · 132㎡ · 2023', loc: '서울 성동구 성수동', order: 2, shots: [
    ['assets/images/photo-03.jpg', 'Counter — 마감을 덜어, 재료가 말하게 두었다.'], ['assets/images/photo-02.jpg', 'Seating — 머무는 시간이 길어지는 자리.'] ] },
  { title: '청담 펜트하우스', cat: '주거', meta: '펜트하우스 · 214㎡ · 2025', loc: '서울 강남구 청담동', order: 3, shots: [
    ['assets/images/gallery/p03-1.jpg', 'Living — 도시의 소음이 멎고, 빛만 남는 거실.'], ['assets/images/gallery/p03-2.jpg', 'Kitchen — 군더더기 없는 선이 하루를 정돈한다.'], ['assets/images/gallery/p03-3.jpg', 'View — 창이 도시를 한 폭의 그림으로 들인다.'], ['assets/images/gallery/p03-4.jpg', 'Bath — 물소리마저 가라앉는 고요.'] ] },
  { title: '서래마을 듀플렉스', cat: '주거', meta: '복층 · 168㎡ · 2024', loc: '서울 서초구 반포동', order: 4, shots: [
    ['assets/images/gallery/p04-1.jpg', 'Stair — 두 층을 잇는 빛의 동선.'], ['assets/images/gallery/p04-2.jpg', 'Living — 모이고 흩어지는 너른 면.'], ['assets/images/gallery/p04-3.jpg', 'Study — 생각이 머무는 단정한 구석.'], ['assets/images/gallery/p04-4.jpg', 'Bedroom — 하루의 끝이 가만히 내려앉는다.'] ] },
  { title: '한남 갤러리 카페', cat: '카페 다이닝', meta: '카페 · 119㎡ · 2024', loc: '서울 용산구 한남동', order: 5, shots: [
    ['assets/images/gallery/p05-1.jpg', 'Counter — 한 잔이 건네지는 짧은 거리.'], ['assets/images/gallery/p05-2.jpg', 'Hall — 작품과 커피가 나란히 머문다.'], ['assets/images/gallery/p05-3.jpg', 'Window — 거리의 빛이 천천히 스며든다.'], ['assets/images/gallery/p05-4.jpg', 'Nook — 혼자가 편안해지는 모퉁이.'] ] },
  { title: '가회동 한옥 스테이', cat: '스테이', meta: '한옥 · 82㎡ · 2023', loc: '서울 종로구 가회동', order: 6, shots: [
    ['assets/images/gallery/p06-1.jpg', 'Maru — 마루에 앉아 계절을 듣는다.'], ['assets/images/gallery/p06-2.jpg', 'Room — 창호지 너머로 빛이 부드러워진다.'], ['assets/images/gallery/p06-3.jpg', 'Yard — 마당이 하늘을 들여놓는다.'], ['assets/images/gallery/p06-4.jpg', 'Corridor — 처마를 따라 걷는 느린 길.'] ] },
  { title: '도산 플래그십', cat: '리테일', meta: '쇼룸 · 176㎡ · 2025', loc: '서울 강남구 신사동', order: 7, shots: [
    ['assets/images/gallery/p07-1.jpg', 'Display — 제품이 주인공이 되는 무대.'], ['assets/images/gallery/p07-2.jpg', 'Entry — 들어서는 순간의 첫인상.'], ['assets/images/gallery/p07-3.jpg', 'Aisle — 시선이 머무는 동선의 리듬.'], ['assets/images/gallery/p07-4.jpg', 'Detail — 마감 하나까지 브랜드가 된다.'] ] },
  { title: '판교 크리에이티브 오피스', cat: '오피스', meta: '오피스 · 430㎡ · 2025', loc: '경기 성남시 분당구 판교', order: 8, shots: [
    ['assets/images/gallery/p08-1.jpg', 'Lobby — 일이 시작되는 환한 첫 장면.'], ['assets/images/gallery/p08-2.jpg', 'Work — 집중이 머무는 단정한 면.'], ['assets/images/gallery/p08-3.jpg', 'Lounge — 숨을 고르는 열린 여백.'], ['assets/images/gallery/p08-4.jpg', 'Meeting — 생각이 모이는 둥근 시간.'] ] },
  { title: '망원 다이닝 바', cat: '카페 다이닝', meta: '다이닝 · 72㎡ · 2024', loc: '서울 마포구 망원동', order: 9, shots: [
    ['assets/images/gallery/p09-1.jpg', 'Bar — 어둠이 맛을 감싸 안는 밤.'], ['assets/images/gallery/p09-2.jpg', 'Hall — 낮은 조도가 걸음을 늦춘다.'], ['assets/images/gallery/p09-3.jpg', 'Seat — 대화가 깊어지는 자리.'], ['assets/images/gallery/p09-4.jpg', 'Light — 불빛 아래, 손끝의 리듬.'] ] },
];
const CONTENT_SEED = [
  ['statement.eyebrow', 'Intelligence of Interior Design', '홈 STATEMENT 윗 라벨(영문)'],
  ['statement.body', '공간을 꾸미기 전에,\n삶을 읽습니다.', '홈 STATEMENT 큰 문구 (줄바꿈 가능, 타이핑)'],
  ['cta.title', '당신의 공간을 함께 그려볼까요.', '홈 하단 상담 유도 제목'],
  ['cta.line', '도면 한 장, 사진 한 컷이면 충분합니다.', '홈 하단 상담 유도 보조 문구'],
  ['studio.eyebrow', 'About the Studio', '홈 맨 끝 About 윗 라벨(영문)'],
  ['studio.title', '우리가 공간을\n대하는 방식', '홈 맨 끝 About 안내 문구 (줄바꿈 가능)'],
];

// ---- 멱등 헬퍼 ----
async function findChildDatabases(parentId) {
  const map = {};
  let cursor;
  do {
    let p = 'blocks/' + parentId + '/children?page_size=100';
    if (cursor) p += '&start_cursor=' + cursor;
    const d = await notion(p);
    for (const b of d.results || []) {
      if (b.type === 'child_database') map[(b.child_database.title || '').trim()] = b.id;
    }
    cursor = d.has_more ? d.next_cursor : null;
  } while (cursor);
  return map;
}
async function ensureDb(existing, title, properties, icon) {
  if (existing[title]) { console.log('  • 재사용:', title, '(' + existing[title].slice(0, 8) + '…)'); return existing[title]; }
  const db = await notion('databases', 'POST', {
    parent: { type: 'page_id', page_id: PARENT },
    icon: icon ? { type: 'emoji', emoji: icon } : undefined,
    title: rt(title), properties,
  });
  console.log('  ✓ 생성:', title);
  return db.id;
}
async function rowCount(dbId) { const d = await notion('databases/' + dbId + '/query', 'POST', { page_size: 1 }); return (d.results || []).length; }

// ---- 메인 ----
(async () => {
  console.log('\n[teli teri 셋업]\n부모 페이지:', PARENT, '\n이미지 BASE_URL:', BASE_URL, '\n.env 출력:', ENV_OUT, '\n');

  // 0) 접근 확인
  await notion('pages/' + PARENT).catch((e) => die('부모 페이지 접근 실패(' + e.message + ').\n   → 그 페이지 ••• → 연결 에서 인테그레이션을 추가했는지 확인하세요.'));
  console.log('✓ 부모 페이지 접근 OK\n');

  // 1) DB 생성/재사용
  console.log('DB 준비:');
  const existing = await findChildDatabases(PARENT);
  const galleryDb = await ensureDb(existing, '갤러리 — 프로젝트', GALLERY_SCHEMA, '🖼️');
  const consultDb = await ensureDb(existing, '상담 신청', CONSULT_SCHEMA, '📥');
  const contentDb = await ensureDb(existing, '홈 문구', CONTENT_SCHEMA, '✍️');

  // 2) 시딩 (행 있으면 건너뜀)
  console.log('\n초기 데이터:');
  if (await rowCount(galleryDb) === 0) {
    for (const p of GALLERY_SEED) {
      await notion('pages', 'POST', {
        parent: { database_id: galleryDb },
        properties: { '제목': { title: rt(p.title) }, '카테고리': { select: { name: p.cat } }, '메타': { rich_text: rt(p.meta) }, '위치': { rich_text: rt(p.loc) }, '순서': { number: p.order }, '공개': { checkbox: true } },
        children: p.shots.map(([f, c]) => img(f, c)),
      });
      process.stdout.write('.');
      await new Promise(r => setTimeout(r, 250));
    }
    console.log(' 갤러리 ' + GALLERY_SEED.length + '개 시딩');
  } else console.log('  • 갤러리: 이미 데이터 있음 — 건너뜀');

  if (await rowCount(contentDb) === 0) {
    for (const [k, v, d] of CONTENT_SEED) {
      await notion('pages', 'POST', { parent: { database_id: contentDb }, properties: { '키': { title: rt(k) }, '값': { rich_text: rt(v) }, '설명': { rich_text: rt(d) } } });
    }
    console.log('  ✓ 홈 문구 ' + CONTENT_SEED.length + '개 시딩');
  } else console.log('  • 홈 문구: 이미 데이터 있음 — 건너뜀');
  console.log('  • 상담 신청: 빈 채로 둠 (제출이 쌓일 자리)');

  // 3) .env 작성 (기존 값 보존하며 병합)
  const merged = { ...readEnvFile(ENV_OUT), ...fileEnv,
    NOTION_TOKEN: TOKEN, NOTION_URL: PARENT_URL,
    NOTION_ABOUT_PAGE_ID: fileEnv.NOTION_ABOUT_PAGE_ID || PARENT,
    NOTION_GALLERY_DB_ID: galleryDb, NOTION_CONSULT_DB_ID: consultDb, NOTION_CONTENT_DB_ID: contentDb,
  };
  if (WEBHOOK) merged.CONSULT_WEBHOOK_URL = WEBHOOK;
  const order = ['NOTION_TOKEN', 'NOTION_URL', 'NOTION_GALLERY_DB_ID', 'NOTION_CONSULT_DB_ID', 'NOTION_CONTENT_DB_ID', 'CONSULT_WEBHOOK_URL', 'NOTION_VERSION'];
  const keys = [...order.filter(k => k in merged), ...Object.keys(merged).filter(k => !order.includes(k))];
  fs.writeFileSync(ENV_OUT, keys.map(k => k + '=' + merged[k]).join('\n') + '\n');
  console.log('\n✓ .env 작성:', ENV_OUT);

  // 4) Vercel
  const vEnv = { NOTION_TOKEN: TOKEN, NOTION_GALLERY_DB_ID: galleryDb, NOTION_CONSULT_DB_ID: consultDb, NOTION_CONTENT_DB_ID: contentDb };
  if (WEBHOOK) vEnv.CONSULT_WEBHOOK_URL = WEBHOOK;
  if (DO_DEPLOY) {
    console.log('\nVercel 환경변수 등록 + 배포:');
    const vercel = (a, input) => execFileSync('vercel', a, { cwd: ROOT, input, stdio: ['pipe', 'inherit', 'inherit'] });
    try { vercel(['link', '--yes']); } catch {}
    for (const [k, v] of Object.entries(vEnv)) {
      try { vercel(['env', 'rm', k, 'production', '--yes']); } catch {}
      vercel(['env', 'add', k, 'production'], v);
    }
    vercel(['--prod', '--yes']);
    console.log('✓ 배포 완료');
  } else {
    console.log('\n다음 명령으로 Vercel 에 반영하세요 (또는 --deploy 로 자동):');
    for (const [k] of Object.entries(vEnv)) console.log('  vercel env add ' + k + ' production');
    console.log('  vercel --prod');
  }

  // 5) 마무리 안내
  const nu = (id) => 'https://notion.so/' + id.replace(/-/g, '');
  console.log('\n────────────────────────────────────────');
  console.log('완료 ✅');
  console.log('  갤러리 DB :', nu(galleryDb));
  console.log('  상담 DB   :', nu(consultDb));
  console.log('  홈 문구 DB:', nu(contentDb));
  console.log('\n새 상담 알림:');
  console.log('  · 웹훅(자동): --webhook=https://hooks.slack.com/... 로 다시 실행하면 끝');
  console.log('  · Notion 푸시(수동, 1클릭): 상담 DB → ⚡자동화 → "페이지 추가됨 → 나에게 알림"');
  console.log('\n갤러리 이미지는 ' + BASE_URL + '/... 를 가리킵니다. 실제 사진으로 바꾸려면');
  console.log('Notion 갤러리 각 프로젝트 본문의 이미지 블록을 교체하세요.\n');
})().catch((e) => die(e.message));
