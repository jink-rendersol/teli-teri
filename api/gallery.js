/* ============================================================
   GET /api/gallery            → 전체 프로젝트 + 이미지 (병렬 로드)
   GET /api/gallery?meta=1      → 프로젝트 목록만 (이미지 생략, 매우 빠름)
   GET /api/gallery?project=ID  → 한 프로젝트의 이미지·캡션만 (점진 로딩용)

   Notion "프로젝트" DB 를 읽음. 이미지·캡션은 각 프로젝트 페이지 본문의
   image 블록 + 캡션에서 추출(파일 속성은 이미지별 캡션 미지원).

   필요 환경변수: NOTION_TOKEN, NOTION_GALLERY_DB_ID  (선택: NOTION_VERSION)
   ============================================================ */
'use strict';

const { notion, hasToken, findProp, readValue } = require('./_notion');

function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/[\s_\-·.()/&]+/g, ''); }

// 한글 카테고리 라벨 → 내부 키. 매칭 실패 시 슬러그로 폴백. (룩업이 norm 기반이라 키도 norm)
const CAT_KEY = {};
Object.entries({
  '주거': 'residence', '아파트': 'residence',
  '카페 다이닝': 'fnb', '카페': 'fnb', '다이닝': 'fnb', 'f&b': 'fnb',
  '오피스': 'office', '사무실': 'office',
  '리테일': 'retail', '상업공간': 'retail', '상업': 'retail',
  '스테이': 'hospitality', '숙박': 'hospitality', '호스피탈리티': 'hospitality',
}).forEach(function (kv) { CAT_KEY[norm(kv[0])] = kv[1]; });

function pad2(n) { const x = Number(n); return (x >= 0 && x < 10) ? ('0' + x) : String(x); }
function slug(s) {
  return String(s == null ? '' : s).toLowerCase().trim()
    .replace(/[^a-z0-9가-힣]+/g, '-').replace(/^-+|-+$/g, '') || 'all';
}

// 캡션 "Label — note" / "Label | note" / "Label: note" 분리. 구분자 없으면 전체가 note.
function splitCaption(cap) {
  if (!cap) return { label: '', note: '' };
  const m = cap.match(/^\s*([^\n—|:]{1,28})\s*[—|:]\s*([\s\S]+)$/);
  if (m) return { label: m[1].trim(), note: m[2].trim() };
  return { label: '', note: cap.trim() };
}

// 동시성 제한 병렬 실행
async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) { const i = next++; results[i] = await fn(items[i], i); }
  }
  const n = Math.max(1, Math.min(limit, items.length || 1));
  await Promise.all(Array.from({ length: n }, worker));
  return results;
}

function getQuery(req) {
  if (req.query && typeof req.query === 'object') return req.query;
  try {
    const u = new URL(req.url, 'http://localhost');
    const o = {}; u.searchParams.forEach(function (v, k) { o[k] = v; });
    return o;
  } catch (e) { return {}; }
}

async function readBlocksShots(pageId) {
  const shots = [];
  let cursor;
  do {
    let path = 'blocks/' + pageId + '/children?page_size=100';
    if (cursor) path += '&start_cursor=' + encodeURIComponent(cursor);
    const data = await notion(path);
    const blocks = data.results || [];
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (b.type !== 'image' || !b.image) continue;
      const img = b.image;
      const src = img.type === 'external' ? (img.external && img.external.url) : (img.file && img.file.url);
      if (!src) continue;
      const cap = (img.caption || []).map(function (t) { return t.plain_text; }).join('').trim();
      const parts = splitCaption(cap);
      shots.push({ src: src, label: parts.label, note: parts.note });
    }
    cursor = data.has_more ? data.next_cursor : null;
  } while (cursor);
  return shots;
}

function fileFallbackShots(props) {
  const out = [];
  const fp = findProp(props, ['Images', '이미지', '사진', 'Photos', '갤러리', 'Gallery']);
  if (fp) {
    const urls = readValue(fp.prop);
    (Array.isArray(urls) ? urls : []).forEach(function (u) { if (u) out.push({ src: u, label: '', note: '' }); });
  }
  return out;
}

// 본문 이미지 우선, 없으면 파일 속성 폴백. props 가 없으면 페이지를 조회해 폴백 시도.
async function readShots(pageId, props) {
  let shots = [];
  try { shots = await readBlocksShots(pageId); }
  catch (e) { console.error('[gallery] 블록 읽기 실패', pageId, e && e.message); }
  if (!shots.length) {
    if (!props) {
      try { const pg = await notion('pages/' + pageId); props = pg.properties || {}; }
      catch (e) { props = {}; }
    }
    shots = fileFallbackShots(props);
  }
  return shots;
}

async function queryAllRows(dbId) {
  const rows = [];
  let cursor;
  do {
    const body = { page_size: 100 };
    if (cursor) body.start_cursor = cursor;
    const data = await notion('databases/' + dbId + '/query', { method: 'POST', body: body });
    (data.results || []).forEach(function (r) { rows.push(r); });
    cursor = data.has_more ? data.next_cursor : null;
  } while (cursor);
  return rows;
}

// 프로젝트 행 → 메타데이터(이미지 제외). 비공개/제목없음은 null.
function toMeta(row) {
  const props = row.properties || {};
  const pub = findProp(props, ['Published', '공개', '게시', '노출', 'Visible']);
  if (pub && readValue(pub.prop) === false) return null;
  const titleF = findProp(props, ['Title', '제목', '프로젝트', '프로젝트명', 'Name', '이름']);
  const title = readValue(titleF && titleF.prop) || '';
  if (!title) return null;
  const catLabel = readValue((findProp(props, ['Category', '카테고리', '분류', '유형', 'Type']) || {}).prop) || '';
  const meta = readValue((findProp(props, ['Meta', '메타', '정보', '요약', 'Info']) || {}).prop) || '';
  const loc = readValue((findProp(props, ['Location', '위치', '지역', '주소', 'Place']) || {}).prop) || '';
  const orderRaw = readValue((findProp(props, ['Order', '순서', '번호', 'No', 'Sort']) || {}).prop);
  return {
    id: row.id,
    order: (typeof orderRaw === 'number') ? orderRaw : null,
    no: '',
    cat: CAT_KEY[norm(catLabel)] || (catLabel ? slug(catLabel) : 'all'),
    catLabel: catLabel, title: title, meta: meta, loc: loc,
    _props: props,
  };
}

function sortAndNumber(projects) {
  projects.sort(function (a, b) {
    if (a.order == null && b.order == null) return 0;
    if (a.order == null) return 1;
    if (b.order == null) return -1;
    return a.order - b.order;
  });
  projects.forEach(function (p, idx) { p.no = (p.order != null) ? pad2(p.order) : pad2(idx + 1); });
  return projects;
}

module.exports = async function handler(req, res) {
  try {
    const dbId = process.env.NOTION_GALLERY_DB_ID || process.env.NOTION_GALLERY_DATABASE_ID;
    if (!hasToken() || !dbId) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(501).json({ error: 'not_configured', projects: [] });
    }
    const q = getQuery(req);
    function cdnCache() {
      // 브라우저는 항상 재검증. CDN 은 15초만 캐시(편집이 ~15초 내 반영) + 60초 SWR 로 버스트 흡수.
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      res.setHeader('CDN-Cache-Control', 'public, s-maxage=15, stale-while-revalidate=60');
    }

    // 단일 프로젝트 이미지 (점진 로딩)
    if (q.project) {
      const shots = await readShots(String(q.project), null);
      cdnCache();
      return res.status(200).json({ id: String(q.project), shots: shots });
    }

    const rows = await queryAllRows(dbId);
    let projects = rows.map(toMeta).filter(Boolean);

    // 목록만 — 이미지 생략(빠름). 점진 로딩의 1단계.
    if (q.meta) {
      sortAndNumber(projects);
      projects.forEach(function (p) { delete p._props; p.shots = []; });
      cdnCache();
      return res.status(200).json({ projects: projects, count: projects.length, partial: true });
    }

    // 전체 — 각 프로젝트 이미지를 병렬(동시성 4)로 읽음 (N+1 직렬 → 빠르게)
    await mapLimit(projects, 4, async function (p) { p.shots = await readShots(p.id, p._props); });
    projects = projects.filter(function (p) { return p.shots.length; });
    sortAndNumber(projects);
    projects.forEach(function (p) { delete p._props; });
    cdnCache();
    return res.status(200).json({ projects: projects, count: projects.length });
  } catch (e) {
    console.error('[gallery] Notion 연동 실패', e && (e.code || e.status), e && e.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(e.status || 500).json({
      error: e.code || 'notion_error', message: e.message || String(e), projects: [],
    });
  }
};
