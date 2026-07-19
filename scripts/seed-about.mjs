#!/usr/bin/env node
/* ============================================================
   About 콘텐츠 구성 (멱등 — 여러 번 실행 안전)
   부모 페이지("About 콘텐츠 관리") 아래에 섹션마다 페이지 1개.
   각 섹션 페이지 = 설명(콜아웃) + "유형: <타입>" 줄 + 데이터 종류별 미니 DB 여러 개 + 이미지.
     · '문구' DB = 키/값(홈 문구와 동일). 단일 문구.
     · '단계'/'구성요소'/'영상'/'교통'/'링크'/'문단' DB = 종류별 타입 컬럼.
   구분자(|)를 값에 넣지 않고 각 데이터를 별도 컬럼(메타데이터)으로 관리.

   사용:
     node scripts/seed-about.mjs             # 둘 다
     node scripts/seed-about.mjs --only=prod
     node scripts/seed-about.mjs --only=dev
   완료 후 .env 에 NOTION_ABOUT_PAGE_ID / NOTION_ABOUT_PAGE_ID_DEV 기록.
   ============================================================ */
'use strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const V = '2022-06-28';
const BASE_URL = 'https://teli-teri.vercel.app';
const PARENT_TITLE = 'About 콘텐츠 관리';
const OLD_TITLES = ['About 콘텐츠 관리 안내', 'About 섹션', 'About 콘텐츠', 'About 페이지 콘텐츠'];

function readEnv(p) {
  try { return Object.fromEntries(fs.readFileSync(p, 'utf8').split(/\n/)
    .filter((l) => l.trim() && !l.startsWith('#') && l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])); }
  catch { return {}; }
}
const ENV = readEnv(path.join(ROOT, '.env'));
const BKP = readEnv(path.join(ROOT, '.env.bkup'));
const only = (process.argv.find((a) => a.startsWith('--only=')) || '').split('=')[1] || 'both';
function parsePageId(u) { const m = String(u || '').match(/([0-9a-f]{32})/i); return m ? m[1] : null; }
function die(msg) { console.error('✗ ' + msg); process.exit(1); }

async function api(token, p, opts = {}) {
  for (let i = 0; i < 5; i++) {
    const r = await fetch('https://api.notion.com/v1' + p, {
      method: opts.method || 'GET',
      headers: { Authorization: 'Bearer ' + token, 'Notion-Version': V, 'Content-Type': 'application/json' },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    if (r.status === 429 || r.status >= 500) { await new Promise((s) => setTimeout(s, 1000 * (i + 1))); continue; }
    const j = await r.json();
    if (!r.ok) throw new Error(p + ' → ' + r.status + ' ' + (j.message || ''));
    return j;
  }
  throw new Error('재시도 초과: ' + p);
}

/* ---- rich_text: **굵게** / *기울임* → annotations ---- */
function mkRich(text) {
  const out = []; const re = /(\*\*[^*]+\*\*|\*[^*\n]+\*)/g;
  let last = 0, m; const s = String(text == null ? '' : text);
  while ((m = re.exec(s))) {
    if (m.index > last) out.push({ text: { content: s.slice(last, m.index) } });
    const t = m[0];
    if (t.slice(0, 2) === '**') out.push({ text: { content: t.slice(2, -2) }, annotations: { bold: true } });
    else out.push({ text: { content: t.slice(1, -1) }, annotations: { italic: true } });
    last = m.index + t.length;
  }
  if (last < s.length) out.push({ text: { content: s.slice(last) } });
  return out.length ? out : [{ text: { content: '' } }];
}
const callout = (text, emoji, color) => ({ object: 'block', type: 'callout', callout: { rich_text: mkRich(text), icon: { type: 'emoji', emoji: emoji || '💡' }, color: color || 'gray_background' } });
const para = (text) => ({ object: 'block', type: 'paragraph', paragraph: { rich_text: [{ text: { content: text } }] } });
const image = (im) => ({ object: 'block', type: 'image', image: { type: 'external', external: { url: /^https?:/.test(im.src) ? im.src : BASE_URL + '/' + im.src }, caption: im.caption ? [{ text: { content: im.caption } }] : [] } });

/* ---- 셀 값 → Notion property ---- */
function cell(type, v) {
  switch (type) {
    case 'title': return { title: [{ text: { content: String(v == null ? '' : v) } }] };
    case 'rich_text': return { rich_text: mkRich(v) };
    case 'url': return { url: v ? String(v) : null };
    case 'number': return { number: (v === '' || v == null) ? null : Number(v) };
    default: return { rich_text: mkRich(v) };
  }
}
function schemaOf(columns) { const o = {}; for (const [name, type] of columns) o[name] = { [type]: {} }; return o; }

/* ---- 섹션 정의 (데이터 종류별 미니 DB) ----
   kv  : 문구 DB(키/값)   rows=[[키,값]]
   table: 종류별 DB       columns=[[이름,타입]], rows=[[값,값,...]] (순서 자동) */
const SECTIONS = [
  {
    title: '① 랜딩 화면', type: 'intro-hero',
    intro: 'About을 열면 가장 먼저 보이는 큰 화면입니다. "문구" 표에서 각 위치의 값을 고치세요. 커버 이미지는 이 페이지 맨 아래 이미지 블록을 교체하면 됩니다.',
    dbs: [{ title: '문구', kind: 'kv', rows: [
      ['작은 라벨', 'teli teri'], ['큰 제목', 'Intelligence of Interior Design.'],
      ['좌측 하단 문구 1', 'Rendersol Inc.'], ['좌측 하단 문구 2', '강진선'], ['우측 하단 안내', 'Scroll'],
    ] }],
    images: [{ src: 'about-studio.jpg', caption: '텔리테리(teli teri) 디자인 상담 — 도면과 자재를 앞에 두고 함께 검토하는 모습' }],
  },
  {
    title: '② TeliTeri 소개', type: 'lede',
    intro: '브랜드 소개 구역입니다. "문구" 표에서 라벨·제목·서명을, "문단" 표에서 본문 문단들을 관리합니다. 굵게는 값 안에서 글자를 굵게(Cmd+B) 하면 됩니다.',
    dbs: [
      { title: '문구', kind: 'kv', rows: [['작은 라벨', 'teli teri 소개'], ['큰 제목', '공간을 이해하는\n인테리어를 만듭니다.'], ['서명', '— 강진선, 대표']] },
      { title: '문단', kind: 'table', columns: [['내용', 'title']], rows: [
        ['teli teri는 **Rendersol Inc.(주식회사 렌더솔)**의 인테리어 디자인 브랜드입니다. 이름은 **intelligence**와 **interior**를 더해 지었습니다 — 공간을 멋있게 꾸미는 일을 넘어, 구조와 동선을 먼저 읽고 짓는 인테리어라는 뜻입니다.'],
        ['라이프스타일의 새로운 기준을 제시하는 인테리어 디자인 브랜드입니다. 텔리테리는 여러분이 오래 가꾸어 오신 삶의 결과 향기를 소중하게 여기고, 그 위에 공간을 더합니다.'],
      ] },
    ],
    images: [],
  },
  {
    title: '③ 대표 소개', type: 'origin',
    intro: '대표 소개 구역입니다. "문구" 표의 "강조 문구"는 크게 강조되는 한 문장, "이미지 좌측 하단 문구"는 사진 위에 겹쳐 보이는 라벨입니다. "문단" 표는 일반 문단(여러 행). 사진은 맨 아래 이미지 블록을 교체하세요.',
    dbs: [
      { title: '문구', kind: 'kv', rows: [
        ['강조 문구', '강진선 대표는 17년간 가구와 제품을 디자인해 온 *메이커*입니다.'],
        ['이미지 좌측 하단 문구', '대표 · 작업실'],
      ] },
      { title: '문단', kind: 'table', columns: [['내용', 'title']], rows: [
        ['도면 앞에서 멈추지 않고, 직접 손으로 만들고 고치며 공간을 익혔습니다. 그 원점에는 오래 전 아버지와 함께 낡은 집 한 채를 1년 넘게 되살린 시간이 있습니다 — 썩어 내려앉은 문틀을 잘라 다시 세우고, 새는 물을 막고 바닥을 다시 잡던 경험에서 **공간은 손과 시간으로 되살아난다**는 믿음이 자랐습니다.'],
        ['그래서 teli teri는 단순한 설계실이 아니라, 가구와 생활 소품, 인테리어까지 직접 만들고 연구하는 **‘생활 디자인 연구소’**를 지향합니다.'],
      ] },
    ],
    images: [{ src: 'https://i.ytimg.com/vi/yX81PFtdpCg/hqdefault.jpg', caption: '대표 · 작업실 (임시 이미지 — 노션에서 교체하세요)' }],
  },
  {
    title: '④ 상담부터 입주까지', type: 'process',
    intro: '상담~입주 과정 구역입니다. "문구" 표에 라벨·제목·설명, "단계" 표에 과정 단계(제목·설명 컬럼), "구성요소" 표에 하단 신뢰 배지(라벨·설명 컬럼)를 관리합니다. 행을 추가·삭제해 개수를 조절하세요.',
    dbs: [
      { title: '문구', kind: 'kv', rows: [
        ['작은 라벨', '상담부터 입주까지'], ['큰 제목', '화려한 마감보다,\n먼저 구조와 동선을 읽습니다.'],
        ['설명', '어떻게 생활하시는지 충분히 듣고, 그 결에 꼭 맞는 설계를 제안합니다. 보이지 않는 공정까지 먼저 설명드리고, 매일 현장을 공유하며 입주하시는 날까지 함께합니다.'],
      ] },
      { title: '단계', kind: 'table', columns: [['제목', 'title'], ['설명', 'rich_text']], rows: [
        ['상담 신청 후 개별 연락', '상담을 신청하시면 담당자가 직접 연락드려, 공간과 생활 방식·일정·예산을 차분히 듣습니다.'],
        ['디자인 초안 및 견적 제공', '생활의 결에 맞춘 디자인 방향과 개략 견적을 먼저 제안드려, 부담 없이 그림을 함께 그려봅니다.'],
        ['계약서 작성 후 실측', '계약과 함께 **영업배상·생산물 책임보험**에 가입하고, 현장을 직접 실측해 구조와 설비 상태를 꼼꼼히 확인합니다.'],
        ['상세 견적 작성', '실측을 바탕으로 자재와 공정별 **상세 견적**을 항목까지 투명하게 정리해 드립니다. 보이지 않는 비용은 만들지 않습니다.'],
        ['착공 및 공사', '외주에 넘기지 않고 **자체 시공팀이 직접 관리**하며, 그날의 진행 상황을 **매일 현장 리포트**로 공유합니다.'],
        ['입주', '마감과 정리를 마친 뒤, 잔금 전 **하자보증이행증권**과 함께 완성된 공간을 인도합니다.'],
      ] },
      { title: '구성요소', kind: 'table', columns: [['라벨', 'title'], ['설명', 'rich_text']], rows: [
        ['실내건축공사업 면허', '정식 등록 업체'], ['책임보험 2종 가입', '영업배상 · 생산물'],
        ['하자보증이행증권', '잔금 전 발행'], ['자체 시공 · 매일 리포트', '외주 없이 직접 관리'],
      ] },
    ],
    images: [],
  },
  {
    title: '⑤ 영상으로', type: 'films',
    intro: '유튜브 영상 구역입니다. "문구" 표에 라벨·제목·채널 링크, "영상" 표에 각 영상(제목·날짜·URL 컬럼)을 관리합니다. URL만 정확히 넣으면 썸네일은 자동입니다.',
    dbs: [
      { title: '문구', kind: 'kv', rows: [
        ['작은 라벨', '영상으로'], ['큰 제목', '현장의 이야기를 영상으로 전합니다'],
        ['채널 버튼 문구', '채널에서 더 많은 현장 보기'], ['채널 링크', 'https://www.youtube.com/@designerjinsun'],
      ] },
      { title: '영상', kind: 'table', columns: [['제목', 'title'], ['날짜', 'rich_text'], ['URL', 'url']], rows: [
        ['18년차 전문가가 알려주는 인테리어 비용 확 줄이는 방법 4가지 100% 공개', '2026. 04', 'https://www.youtube.com/watch?v=yX81PFtdpCg'],
        ['전문가 눈에만 보이는 3배 고급스러운 인테리어 꿀팁 전격 대방출', '2026. 03', 'https://www.youtube.com/watch?v=hW1kJHpJBgQ'],
        ['드디어 미친놈이 출시됐습니다. 가성비 갑 전문가용 12v 드릴!', '2026. 01', 'https://www.youtube.com/watch?v=uL3TT1QZWgg'],
      ] },
    ],
    images: [],
  },
  {
    title: '⑥ 오시는 길', type: 'loc',
    intro: '위치 안내 구역입니다. "문구" 표에 라벨·제목(주소)·지도 링크, "교통" 표에 교통편(수단·설명), "링크" 표에 지도 링크(이름·주소)를 관리합니다. 지도 이미지는 맨 아래 이미지 블록을 교체하세요.',
    dbs: [
      { title: '문구', kind: 'kv', rows: [
        ['작은 라벨', '오시는 길'], ['큰 제목', '서울시 송파구\n송파대로 222'], ['지도 링크', 'https://kko.to/gIyx1omcpV'],
      ] },
      { title: '교통', kind: 'table', columns: [['수단', 'title'], ['설명', 'rich_text']], rows: [
        ['지하철', '3호선·8호선 가락시장역과 문정역 사이에 있습니다.'],
        ['버스', '문정 로데오거리 정류장이 가깝고, 문정 1동 주민센터에서 내려 조금 걸어오셔도 됩니다.'],
        ['자가용', '차량으로 오실 때는 건물 뒤편 외부 주차장을 이용하실 수 있습니다.'],
      ] },
      { title: '링크', kind: 'table', columns: [['이름', 'title'], ['주소', 'url']], rows: [
        ['카카오맵에서 보기', 'https://kko.to/gIyx1omcpV'], ['네이버 지도에서 보기', 'https://naver.me/FJOsMZCs'],
      ] },
    ],
    images: [{ src: 'about-map.jpg', caption: '텔리테리 스튜디오 약도 — 가락시장역과 문정역 사이, 송파대로 222' }],
  },
];

function pageBodyBlocks(sec) {
  return [
    callout(sec.intro, '💡', 'blue_background'),
    callout('아래 "유형" 줄은 시스템이 어떤 구역인지 알아보는 표시입니다. 지우거나 바꾸지 마세요.', '⚙️', 'gray_background'),
    para('유형: ' + sec.type),
  ];
}

/* ---- 노션 조작 ---- */
async function findChild(token, parentId, predicate) {
  let cursor;
  do {
    let p = '/blocks/' + parentId + '/children?page_size=100';
    if (cursor) p += '&start_cursor=' + encodeURIComponent(cursor);
    const data = await api(token, p);
    for (const b of data.results || []) { if (predicate(b)) return b; }
    cursor = data.has_more ? data.next_cursor : null;
  } while (cursor);
  return null;
}
async function ensureParent(token, workspaceParentId) {
  const found = await findChild(token, workspaceParentId, (b) => b.type === 'child_page' && b.child_page.title === PARENT_TITLE);
  if (found) { console.log('  부모 페이지 재사용:', found.id); return found.id; }
  const pg = await api(token, '/pages', { method: 'POST', body: {
    parent: { type: 'page_id', page_id: workspaceParentId },
    properties: { title: { title: [{ text: { content: PARENT_TITLE } }] } },
    children: [callout('여기 아래 페이지 하나가 About 페이지의 한 구역입니다. 편집할 구역 페이지를 열어 표(데이터베이스)의 값을 고치세요. 구역 순서를 바꾸려면 아래 페이지들을 위아래로 드래그하면 됩니다. 저장 후 약 5분 뒤 사이트에 반영됩니다.', '💡', 'blue_background')],
  } });
  console.log('  부모 페이지 생성:', pg.id);
  return pg.id;
}
async function createDb(token, pageId, spec) {
  const properties = spec.kind === 'kv'
    ? { '키': { title: {} }, '값': { rich_text: {} } }
    : Object.assign({ '순서': { number: {} } }, schemaOf(spec.columns));
  const db = await api(token, '/databases', { method: 'POST', body: { parent: { type: 'page_id', page_id: pageId }, title: [{ text: { content: spec.title } }], properties } });
  return db.id;
}
async function seedDbRows(token, dbId, spec) {
  if (spec.kind === 'kv') {
    for (const [k, v] of spec.rows) {
      await api(token, '/pages', { method: 'POST', body: { parent: { database_id: dbId }, properties: { '키': cell('title', k), '값': cell('rich_text', v) } } });
    }
  } else {
    for (let i = 0; i < spec.rows.length; i++) {
      const props = { '순서': cell('number', i + 1) };
      spec.columns.forEach(([name, type], ci) => { props[name] = cell(type, spec.rows[i][ci]); });
      await api(token, '/pages', { method: 'POST', body: { parent: { database_id: dbId }, properties: props } });
    }
  }
}
async function ensureSection(token, parentId, sec) {
  let page = await findChild(token, parentId, (b) => b.type === 'child_page' && b.child_page.title === sec.title);
  let created = false;
  if (!page) {
    const c = await api(token, '/pages', { method: 'POST', body: { parent: { type: 'page_id', page_id: parentId }, properties: { title: { title: [{ text: { content: sec.title } }] } }, children: pageBodyBlocks(sec) } });
    page = { id: c.id }; created = true;
    console.log('  구역 생성:', sec.title, '(' + sec.type + ')');
  } else { console.log('  구역 재사용:', sec.title); }
  for (const spec of sec.dbs) {
    const existing = await findChild(token, page.id, (b) => b.type === 'child_database' && b.child_database.title === spec.title);
    if (existing) { console.log('    표 있음 → 생략:', spec.title); continue; }
    const dbId = await createDb(token, page.id, spec);
    await seedDbRows(token, dbId, spec);
    console.log('    표 생성:', spec.title, '행 ' + spec.rows.length);
  }
  // 이미지: 페이지에 이미지 블록이 없을 때만 추가(멱등 — 재사용 페이지에도 누락 시 보강)
  if (sec.images && sec.images.length) {
    const hasImg = await findChild(token, page.id, (b) => b.type === 'image');
    if (!hasImg) {
      const blocks = [callout('아래 이미지를 교체하면 사이트 이미지가 바뀝니다. 이미지 아래 캡션(Caption)은 대체텍스트(alt)로 쓰입니다.', '🖼', 'gray_background')].concat(sec.images.map(image));
      await api(token, '/blocks/' + page.id + '/children', { method: 'PATCH', body: { children: blocks } });
      console.log('    이미지', sec.images.length + '장');
    } else { console.log('    이미지 있음 → 생략'); }
  }
  void created;
}
async function archiveOldStructures(token, workspaceParentId, oldDbId) {
  for (const title of OLD_TITLES) {
    try {
      // 같은 제목이 여러 개 남아있을 수 있어 전부 보관
      let cursor, all = [];
      do {
        let p = '/blocks/' + workspaceParentId + '/children?page_size=100';
        if (cursor) p += '&start_cursor=' + encodeURIComponent(cursor);
        const d = await api(token, p);
        (d.results || []).forEach((x) => all.push(x));
        cursor = d.has_more ? d.next_cursor : null;
      } while (cursor);
      for (const b of all) {
        if (b.type === 'child_page' && b.child_page.title === title) {
          await api(token, '/pages/' + b.id, { method: 'PATCH', body: { archived: true } });
          console.log('  이전 페이지 보관:', title);
        } else if (b.type === 'child_database' && b.child_database.title === title) {
          await api(token, '/databases/' + b.id, { method: 'PATCH', body: { archived: true } });
          console.log('  이전 DB 보관:', title);
        }
      }
    } catch (e) { /* 무시 */ }
  }
  if (oldDbId) { try { await api(token, '/databases/' + oldDbId, { method: 'PATCH', body: { archived: true } }); console.log('  이전 DB 보관:', oldDbId); } catch (e) { /* 무시 */ } }
}

const results = {};
async function run(token, parentUrl, label, oldDbKey) {
  const wp = parsePageId(parentUrl); if (!wp) die(label + ': 부모 페이지 URL 없음');
  console.log('[' + label + ']');
  await archiveOldStructures(token, wp, ENV[oldDbKey]);
  const parentId = await ensureParent(token, wp);
  for (const sec of SECTIONS) await ensureSection(token, parentId, sec);
  return parentId;
}

if (only === 'both' || only === 'prod') {
  const token = ENV.NOTION_TOKEN; if (!token) die('.env NOTION_TOKEN 없음');
  results.NOTION_ABOUT_PAGE_ID = await run(token, ENV.NOTION_URL, '운영 워크스페이스', 'NOTION_ABOUT_DB_ID');
}
if (only === 'both' || only === 'dev') {
  const token = ENV.NOTION_TOKEN_DEV || BKP.NOTION_TOKEN; if (!token) die('NOTION_TOKEN_DEV 없음');
  results.NOTION_ABOUT_PAGE_ID_DEV = await run(token, BKP.NOTION_URL, '백업(dev) 워크스페이스', 'NOTION_ABOUT_DB_ID_DEV');
}
if (Object.keys(results).length) {
  const p = path.join(ROOT, '.env'); let lines = fs.readFileSync(p, 'utf8').split('\n');
  for (const [k, v] of Object.entries(results)) { const i = lines.findIndex((l) => l.startsWith(k + '=')); if (i >= 0) lines[i] = k + '=' + v; else lines.push(k + '=' + v); }
  fs.writeFileSync(p, lines.join('\n').replace(/\n*$/, '\n'));
  console.log('\n.env 기록:', Object.entries(results).map(([k, v]) => k + '=' + v).join(', '));
}
