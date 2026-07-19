#!/usr/bin/env node
/* ============================================================
   About 콘텐츠 = "단일 페이지 + 단일 데이터베이스" (멱등 — 여러 번 실행 안전)

   부모 페이지(NOTION_ABOUT_PAGE_ID) 아래에 데이터베이스 하나("About")만 둔다.
   각 행(row) = 화면의 한 조각. 컬럼:
     · 제목(Title) : 이 행이 무엇인지 (예: "큰 제목", "발견 단계", "영상 1")
     · 섹션(Select): 랜딩 / 소개 / 대표 / 과정 / 영상 / 오시는길
     · 종류(Select): 문구 / 문단 / 단계 / 구성요소 / 영상 / 교통 / 링크 / 이미지
     · 순서(Number): 같은 섹션·종류 안에서의 순서
     · 내용(Text)  : 값·본문
     · 보조(Text)  : 부가(영상 날짜, 이미지 설명 등)
     · 링크(URL)   : 영상/지도/링크 주소
     · 이미지(Files): 업로드 또는 외부 URL
     · 공개(Checkbox): 끄면 화면에서 숨김(삭제 없이)
   구분자(|)·유형 문법 없이 각 데이터가 별도 컬럼이라 비개발자도 안전하게 편집.

   사용:
     node scripts/seed-about.mjs            # dev+prod 둘 다
     node scripts/seed-about.mjs --only=prod
     node scripts/seed-about.mjs --only=dev
   완료 후 출력된 DB id 를 .env 의 NOTION_ABOUT_DB_ID / _DEV 에 기록 + Vercel 에 설정.
   ============================================================ */
'use strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const V = '2022-06-28';
const DB_TITLE = 'About';
const OLD_DB_TITLES = ['About 섹션', 'About 콘텐츠', 'About 페이지 콘텐츠', DB_TITLE];

function readEnv(p) {
  try { return Object.fromEntries(fs.readFileSync(p, 'utf8').split(/\n/)
    .filter((l) => l.trim() && !l.startsWith('#') && l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])); }
  catch { return {}; }
}
const ENV = readEnv(path.join(ROOT, '.env'));
const only = (process.argv.find((a) => a.startsWith('--only=')) || '').split('=')[1] || 'both';
function pageId(u) { const m = String(u || '').match(/([0-9a-f]{32}|[0-9a-f-]{36})/i); return m ? m[1].replace(/-/g, '') : null; }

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

/* **굵게** / *기울임* → rich_text annotations */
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

const SEC = ['랜딩', '소개', '대표', '과정', '영상', '오시는길'];
const KIND = ['문구', '문단', '단계', '구성요소', '영상', '교통', '링크', '이미지'];
const SEC_COLOR = { 랜딩: 'blue', 소개: 'green', 대표: 'orange', 과정: 'purple', 영상: 'pink', 오시는길: 'yellow' };
const KIND_COLOR = { 문구: 'default', 문단: 'gray', 단계: 'purple', 구성요소: 'brown', 영상: 'pink', 교통: 'yellow', 링크: 'blue', 이미지: 'green' };

/* ---- About 전체 콘텐츠 (현재 사이트와 1:1) ---- */
const R = (sec, kind, title, extra) => Object.assign({ sec, kind, title }, extra || {});
const CONTENT = [
  // ── 랜딩 (intro-hero)
  R('랜딩', '문구', '상단 작은 문구', { body: 'teli teri' }),
  R('랜딩', '문구', '큰 제목', { body: 'Intelligence of Interior Design.' }),
  R('랜딩', '문구', '좌측 하단 문구 1', { body: 'Rendersol Inc.' }),
  R('랜딩', '문구', '좌측 하단 문구 2', { body: '강진선' }),
  R('랜딩', '문구', '우측 하단 안내', { body: 'Scroll' }),
  R('랜딩', '이미지', '커버 이미지', { img: 'https://teli-teri.vercel.app/about-studio.jpg', aux: '텔리테리(teli teri) 디자인 상담 — 도면과 자재를 앞에 두고 함께 검토하는 모습' }),
  // ── 소개 (lede)
  R('소개', '문구', '작은 라벨', { body: 'teli teri 소개' }),
  R('소개', '문구', '큰 제목', { body: '공간을 이해하는\n인테리어를 만듭니다.' }),
  R('소개', '문구', '서명', { body: '— 강진선, 대표' }),
  R('소개', '문단', '문단 1', { no: 1, body: 'teli teri는 **Rendersol Inc.(주식회사 렌더솔)**의 인테리어 디자인 브랜드입니다. 이름은 **intelligence**와 **interior**를 더해 지었습니다 — 공간을 멋있게 꾸미는 일을 넘어, 구조와 동선을 먼저 읽고 짓는 인테리어라는 뜻입니다.' }),
  R('소개', '문단', '문단 2', { no: 2, body: '라이프스타일의 새로운 기준을 제시하는 인테리어 디자인 브랜드입니다. 텔리테리는 여러분이 오래 가꾸어 오신 삶의 결과 향기를 소중하게 여기고, 그 위에 공간을 더합니다.' }),
  // ── 대표 (origin)
  R('대표', '문구', '강조 문구', { body: '강진선 대표는 17년간 가구와 제품을 디자인해 온 *메이커*입니다.' }),
  R('대표', '문단', '문단 1', { no: 1, body: '도면 앞에서 멈추지 않고, 직접 손으로 만들고 고치며 공간을 익혔습니다. 그 원점에는 오래 전 아버지와 함께 낡은 집 한 채를 1년 넘게 되살린 시간이 있습니다 — 썩어 내려앉은 문틀을 잘라 다시 세우고, 새는 물을 막고 바닥을 다시 잡던 경험에서 **공간은 손과 시간으로 되살아난다**는 믿음이 자랐습니다.' }),
  R('대표', '문단', '문단 2', { no: 2, body: '그래서 teli teri는 단순한 설계실이 아니라, 가구와 생활 소품, 인테리어까지 직접 만들고 연구하는 **‘생활 디자인 연구소’**를 지향합니다.' }),
  R('대표', '문구', '이미지 좌측 하단 문구', { body: '대표 · 작업실' }),
  R('대표', '이미지', '대표 이미지', { img: 'https://i.ytimg.com/vi/yX81PFtdpCg/hqdefault.jpg', aux: '대표 · 작업실 (임시 이미지 — 노션에서 교체하세요)' }),
  // ── 과정 (process)
  R('과정', '문구', '작은 라벨', { body: '상담부터 입주까지' }),
  R('과정', '문구', '큰 제목', { body: '화려한 마감보다,\n먼저 구조와 동선을 읽습니다.' }),
  R('과정', '문구', '설명', { body: '어떻게 생활하시는지 충분히 듣고, 그 결에 꼭 맞는 설계를 제안합니다. 보이지 않는 공정까지 먼저 설명드리고, 매일 현장을 공유하며 입주하시는 날까지 함께합니다.' }),
  R('과정', '단계', '상담 신청 후 개별 연락', { no: 1, body: '상담을 신청하시면 담당자가 직접 연락드려, 공간과 생활 방식·일정·예산을 차분히 듣습니다.' }),
  R('과정', '단계', '디자인 초안 및 견적 제공', { no: 2, body: '생활의 결에 맞춘 디자인 방향과 개략 견적을 먼저 제안드려, 부담 없이 그림을 함께 그려봅니다.' }),
  R('과정', '단계', '계약서 작성 후 실측', { no: 3, body: '계약과 함께 **영업배상·생산물 책임보험**에 가입하고, 현장을 직접 실측해 구조와 설비 상태를 꼼꼼히 확인합니다.' }),
  R('과정', '단계', '상세 견적 작성', { no: 4, body: '실측을 바탕으로 자재와 공정별 **상세 견적**을 항목까지 투명하게 정리해 드립니다. 보이지 않는 비용은 만들지 않습니다.' }),
  R('과정', '단계', '착공 및 공사', { no: 5, body: '외주에 넘기지 않고 **자체 시공팀이 직접 관리**하며, 그날의 진행 상황을 **매일 현장 리포트**로 공유합니다.' }),
  R('과정', '단계', '입주', { no: 6, body: '마감과 정리를 마친 뒤, 잔금 전 **하자보증이행증권**과 함께 완성된 공간을 인도합니다.' }),
  R('과정', '구성요소', '실내건축공사업 면허', { no: 1, body: '정식 등록 업체' }),
  R('과정', '구성요소', '책임보험 2종 가입', { no: 2, body: '영업배상 · 생산물' }),
  R('과정', '구성요소', '하자보증이행증권', { no: 3, body: '잔금 전 발행' }),
  R('과정', '구성요소', '자체 시공 · 매일 리포트', { no: 4, body: '외주 없이 직접 관리' }),
  // ── 영상 (films)
  R('영상', '문구', '작은 라벨', { body: '영상으로' }),
  R('영상', '문구', '큰 제목', { body: '현장의 이야기를 영상으로 전합니다' }),
  R('영상', '문구', '채널 버튼 문구', { body: '채널에서 더 많은 현장 보기' }),
  R('영상', '문구', '채널 링크', { body: 'https://www.youtube.com/@designerjinsun' }),
  R('영상', '영상', '18년차 전문가가 알려주는 인테리어 비용 확 줄이는 방법 4가지 100% 공개', { no: 1, aux: '2026. 04', link: 'https://www.youtube.com/watch?v=yX81PFtdpCg' }),
  R('영상', '영상', '전문가 눈에만 보이는 3배 고급스러운 인테리어 꿀팁 전격 대방출', { no: 2, aux: '2026. 03', link: 'https://www.youtube.com/watch?v=hW1kJHpJBgQ' }),
  R('영상', '영상', '드디어 미친놈이 출시됐습니다. 가성비 갑 전문가용 12v 드릴!', { no: 3, aux: '2026. 01', link: 'https://www.youtube.com/watch?v=uL3TT1QZWgg' }),
  // ── 오시는길 (loc)
  R('오시는길', '문구', '작은 라벨', { body: '오시는 길' }),
  R('오시는길', '문구', '큰 제목', { body: '서울시 송파구\n송파대로 222' }),
  R('오시는길', '문구', '지도 링크', { body: 'https://kko.to/gIyx1omcpV' }),
  R('오시는길', '교통', '지하철', { no: 1, body: '3호선·8호선 가락시장역과 문정역 사이에 있습니다.' }),
  R('오시는길', '교통', '버스', { no: 2, body: '문정 로데오거리 정류장이 가깝고, 문정 1동 주민센터에서 내려 조금 걸어오셔도 됩니다.' }),
  R('오시는길', '교통', '자가용', { no: 3, body: '차량으로 오실 때는 건물 뒤편 외부 주차장을 이용하실 수 있습니다.' }),
  R('오시는길', '링크', '카카오맵에서 보기', { no: 1, link: 'https://kko.to/gIyx1omcpV' }),
  R('오시는길', '링크', '네이버 지도에서 보기', { no: 2, link: 'https://naver.me/FJOsMZCs' }),
  R('오시는길', '이미지', '약도', { img: 'https://teli-teri.vercel.app/about-map.jpg', aux: '텔리테리 스튜디오 약도 — 가락시장역과 문정역 사이, 송파대로 222' }),
];

function rowProps(r) {
  const p = {
    '제목': { title: [{ text: { content: String(r.title || '') } }] },
    '섹션': { select: { name: r.sec } },
    '종류': { select: { name: r.kind } },
    '공개': { checkbox: true },
  };
  if (r.no != null) p['순서'] = { number: r.no };
  if (r.body != null) p['내용'] = { rich_text: mkRich(r.body) };
  if (r.aux != null) p['보조'] = { rich_text: mkRich(r.aux) };
  if (r.link != null) p['링크'] = { url: r.link };
  if (r.img != null) p['이미지'] = { files: [{ type: 'external', name: '이미지', external: { url: r.img } }] };
  return p;
}

const DB_SCHEMA = {
  '제목': { title: {} },
  '섹션': { select: { options: SEC.map((n) => ({ name: n, color: SEC_COLOR[n] })) } },
  '종류': { select: { options: KIND.map((n) => ({ name: n, color: KIND_COLOR[n] })) } },
  '순서': { number: {} },
  '내용': { rich_text: {} },
  '보조': { rich_text: {} },
  '링크': { url: {} },
  '이미지': { files: {} },
  '공개': { checkbox: {} },
};

async function archiveOld(token, parentId, includePages) {
  // 항상: 옛/중복 About DB 아카이브(재실행 시 DB 중복 방지). includePages 면 옛 자식 페이지도 정리.
  let cursor, n = 0;
  do {
    const url = '/blocks/' + parentId + '/children?page_size=100' + (cursor ? '&start_cursor=' + cursor : '');
    const data = await api(token, url);
    for (const b of data.results || []) {
      if (b.type === 'child_page' && includePages) {
        try { await api(token, '/pages/' + b.id, { method: 'PATCH', body: { archived: true } }); n++; } catch (e) { /* skip */ }
      } else if (b.type === 'child_database') {
        const t = (b.child_database && b.child_database.title || '').trim();
        if (OLD_DB_TITLES.includes(t)) { try { await api(token, '/blocks/' + b.id, { method: 'PATCH', body: { archived: true } }); n++; } catch (e) { /* skip */ } }
      }
    }
    cursor = data.has_more ? data.next_cursor : null;
  } while (cursor);
  return n;
}

async function seed(label, token, parentRaw) {
  const parent = pageId(parentRaw);
  if (!token) { console.log(`· ${label}: 토큰 없음 → 건너뜀`); return; }
  if (!parent) { console.log(`· ${label}: NOTION_ABOUT_PAGE_ID 없음 → 건너뜀`); return; }
  console.log(`\n▶ ${label} (parent=${parent})`);
  // 항상 옛/중복 About DB 는 정리(재실행 안전). 옛 멀티페이지는 새 파서 배포·검증 후 --clean 으로만 정리.
  const clean = process.argv.includes('--clean');
  const archived = await archiveOld(token, parent, clean);
  if (archived) console.log(`  ${clean ? '옛 구조' : '옛/중복 DB'} ${archived}개 아카이브`);

  const db = await api(token, '/databases', { method: 'POST', body: {
    parent: { type: 'page_id', page_id: parent },
    title: [{ text: { content: DB_TITLE } }],
    description: [{ text: { content: 'About 페이지 콘텐츠. 행마다 섹션·종류를 고르고 내용을 채우세요. 공개를 끄면 화면에서 숨겨집니다.' } }],
    properties: DB_SCHEMA,
  } });
  console.log(`  DB 생성: ${db.id}`);

  let ok = 0;
  for (const r of CONTENT) {
    await api(token, '/pages', { method: 'POST', body: { parent: { database_id: db.id }, properties: rowProps(r) } });
    ok++;
  }
  console.log(`  행 ${ok}개 시딩 완료`);
  console.log(`  → NOTION_ABOUT_DB_ID${label === 'dev' ? '_DEV' : ''} = ${db.id.replace(/-/g, '')}`);
}

(async () => {
  if (only === 'both' || only === 'prod') await seed('prod', ENV.NOTION_TOKEN, ENV.NOTION_ABOUT_PAGE_ID);
  if (only === 'both' || only === 'dev') await seed('dev', ENV.NOTION_TOKEN_DEV, ENV.NOTION_ABOUT_PAGE_ID_DEV);
  console.log('\n완료. 출력된 DB id 를 .env(NOTION_ABOUT_DB_ID / _DEV) + Vercel 에 설정하세요.');
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
