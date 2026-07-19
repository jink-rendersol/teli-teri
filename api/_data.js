/* ============================================================
   Notion 데이터 조회 — 공유 모듈 (라우트 아님, _ 접두어)
   gallery.js / content.js / about.js 와 SSR-lite 페이지 함수
   (page-home.js / page-about.js) 가 함께 사용한다.
   페이지 함수가 자기 배포 URL 을 self-fetch 하면 배포 보호(preview)에
   막히고 HTTP 홉이 생기므로, 여기서 직접 호출한다.
   ============================================================ */
'use strict';

const { notion, hasToken, pick, findProp, readValue } = require('./_notion');
const fs = require('fs');
const path = require('path');

/* ---------- 공용 유틸 ---------- */

function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/[\s_\-·.()/&]+/g, ''); }
function pad2(n) { const x = Number(n); return (x >= 0 && x < 10) ? ('0' + x) : String(x); }
function slug(s) {
  return String(s == null ? '' : s).toLowerCase().trim()
    .replace(/[^a-z0-9가-힣]+/g, '-').replace(/^-+|-+$/g, '') || 'all';
}

// 캡션은 그대로 설명으로 쓴다. 다만 예전 관례("Stair — 설명")로 앞에 짧은 라벨이
// 붙어 있으면 그 접두어만 떼고 설명만 남긴다. (라벨을 따로 표시하지 않음)
function splitCaption(cap) {
  if (!cap) return { label: '', note: '' };
  const m = cap.match(/^\s*[^\n—|:]{1,28}\s*[—|]\s*([\s\S]+)$/);
  return { label: '', note: (m ? m[1] : cap).trim() };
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

// 페이지 본문의 image 블록 → [{src, caption, id, isFile, ver}]
//   isFile: 노션 업로드(S3, 만료 URL) 여부. ver: 블록 수정시각(캐시 버전).
async function readBlocksImages(pageId) {
  const images = [];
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
      const caption = (img.caption || []).map(function (t) { return t.plain_text; }).join('').trim();
      const ver = String(b.last_edited_time || '').replace(/\D/g, '').slice(0, 17);
      images.push({ src: src, caption: caption, id: b.id, isFile: img.type === 'file', ver: ver });
    }
    cursor = data.has_more ? data.next_cursor : null;
  } while (cursor);
  return images;
}

// 노션 업로드(S3, 만료 URL) 이미지는 안정 프록시 URL 로 (Vercel 최적화가 영구 캐시).
// 외부/자체호스팅 URL 은 그대로 쓴다.
function stableSrc(im) {
  if (im.isFile && im.id) return '/api/gimg?b=' + im.id.replace(/-/g, '') + '&v=' + (im.ver || '0');
  return im.src;
}

/* ---------- 갤러리 ---------- */

// 한글 카테고리 라벨 → 내부 키. 매칭 실패 시 슬러그로 폴백. (룩업이 norm 기반이라 키도 norm)
const CAT_KEY = {};
Object.entries({
  '주거': 'residence', '아파트': 'residence',
  '카페 다이닝': 'fnb', '카페': 'fnb', '다이닝': 'fnb', 'f&b': 'fnb',
  '오피스': 'office', '사무실': 'office',
  '리테일': 'retail', '상업공간': 'retail', '상업': 'retail',
  '스테이': 'hospitality', '숙박': 'hospitality', '호스피탈리티': 'hospitality',
}).forEach(function (kv) { CAT_KEY[norm(kv[0])] = kv[1]; });

function galleryDbId() { return pick('NOTION_GALLERY_DB_ID') || pick('NOTION_GALLERY_DATABASE_ID'); }
function contentDbId() { return pick('NOTION_CONTENT_DB_ID') || pick('NOTION_CONTENT_DATABASE_ID'); }
function aboutPageId() { return pick('NOTION_ABOUT_PAGE_ID') || pick('NOTION_ABOUT_PAGE'); }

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
  try {
    shots = (await readBlocksImages(pageId)).map(function (im) {
      const parts = splitCaption(im.caption);
      return { src: stableSrc(im), label: parts.label, note: parts.note };
    });
  } catch (e) { console.error('[gallery] 블록 읽기 실패', pageId, e && e.message); }
  if (!shots.length) {
    if (!props) {
      try { const pg = await notion('pages/' + pageId); props = pg.properties || {}; }
      catch (e) { props = {}; }
    }
    shots = fileFallbackShots(props);
  }
  return shots;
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

// 전체 갤러리(이미지 포함). 미설정이면 null, Notion 오류는 throw.
async function getGalleryFull() {
  const dbId = galleryDbId();
  if (!hasToken() || !dbId) return null;
  const rows = await queryAllRows(dbId);
  let projects = rows.map(toMeta).filter(Boolean);
  await mapLimit(projects, 6, async function (p) { p.shots = await readShots(p.id, p._props); });
  projects = projects.filter(function (p) { return p.shots.length; });
  sortAndNumber(projects);
  projects.forEach(function (p) { delete p._props; });
  return { projects: projects, count: projects.length };
}

// 상위 n개 프로젝트만 이미지까지 로드 (홈: 커버+대표작 3개용).
// 프로젝트가 아무리 많아도 홈 SSR 은 n개 블록 읽기로 상한이 걸려 빠르다.
// 반환 형태는 getGalleryFull 과 동일({projects,count}) — count 는 전체 개수.
async function getGalleryTop(n) {
  const dbId = galleryDbId();
  if (!hasToken() || !dbId) return null;
  const rows = await queryAllRows(dbId);
  let projects = rows.map(toMeta).filter(Boolean);
  sortAndNumber(projects);
  const total = projects.length;
  const head = projects.slice(0, Math.max(1, n)); // 이미지 없는 행 대비 여유분 포함해 호출측이 n 넉넉히
  await mapLimit(head, 6, async function (p) { p.shots = await readShots(p.id, p._props); });
  const withShots = head.filter(function (p) { return p.shots.length; });
  withShots.forEach(function (p) { delete p._props; });
  return { projects: withShots, count: total };
}

/* ---------- 홈 문구 (키-값) ---------- */

// 미설정이면 null, Notion 오류는 throw.
async function getContent() {
  const dbId = contentDbId();
  if (!hasToken() || !dbId) return null;
  const rows = await queryAllRows(dbId);
  const content = {};
  for (let i = 0; i < rows.length; i++) {
    const props = rows[i].properties || {};
    const keyProp = findProp(props, ['키', 'Key', '항목', 'Name']);
    const key = readValue(keyProp && keyProp.prop);
    if (!key) continue;
    const valProp = findProp(props, ['값', 'Value', '내용', '문구', 'Text']);
    const val = readValue(valProp && valProp.prop);
    content[String(key).trim()] = (val == null) ? '' : String(val);
  }
  return { content: content };
}

/* ---------- About 섹션 ---------- */

/* ---- About: 섹션별 "페이지" + 데이터 종류별 미니 DB ----
   부모 페이지(NOTION_ABOUT_PAGE_ID) 아래 자식 페이지 하나 = 섹션 하나.
   각 섹션 페이지: 설명(콜아웃 무시) + "유형: <타입>" 문단 + 데이터 종류별 미니 DB 여러 개 + 이미지.
     · '문구' DB = 키/값(홈 문구와 동일 스키마) — 단일 문구(라벨/제목/서명 등)
     · '단계'/'구성요소'/'영상'/'교통'/'링크'/'문단' DB = 종류별 컬럼(제목·설명·URL…)
   구분자(|)를 값에 넣지 않고 각 데이터를 별도 컬럼으로 관리한다.
   섹션 순서 = 페이지 순서. 항목 순서 = 각 DB 의 '순서' 컬럼(있으면) 오름차순. */

/**
 * @typedef {Object.<string,string>} TableRow      한 DB 행: 컬럼명 → 값(문자열)
 * @typedef {{ title: string, rows: TableRow[] }} MiniDb   미니 DB(제목 + 행들)
 * @typedef {{ title: string, body: string }} AboutStep
 * @typedef {{ title: string, sub: string, url: string }} AboutVideo
 * @typedef {{ src: string, caption: string }} AboutImage
 * @typedef {{ type: string, dbs: MiniDb[], images: AboutImage[] }} ParsedSection
 * @typedef {{ section: string, order?: number, title: string, label: string, sub: string,
 *            body: string, meta: string, steps: AboutStep[], videos: AboutVideo[], images: AboutImage[] }} AboutSection
 */

/**
 * rich_text 배열 → 마커 문자열(굵게 **…**, 이탤릭 *…*)
 * @param {Array<{plain_text?:string, annotations?:{bold?:boolean, italic?:boolean}}>} [rich]
 * @returns {string}
 */
function richToMarker(rich) {
  return (rich || []).map(function (t) {
    let s = t.plain_text || '';
    if (!s) return '';
    const an = t.annotations || {};
    if (an.bold) s = '**' + s + '**';
    else if (an.italic) s = '*' + s + '*';
    return s;
  }).join('');
}

/**
 * 속성 → 값(볼드 마커 보존, url/number 는 원값)
 * @param {any} prop  Notion property object
 * @returns {string}
 */
function readPropMarked(prop) {
  if (!prop) return '';
  switch (prop.type) {
    case 'title': return richToMarker(prop.title);
    case 'rich_text': return richToMarker(prop.rich_text);
    case 'url': return prop.url || '';
    case 'number': return prop.number == null ? '' : String(prop.number);
    case 'select': return prop.select ? prop.select.name : '';
    case 'checkbox': return prop.checkbox ? 'true' : 'false';
    default: {
      // 항상 문자열로 강제 (files 등은 배열 → 콤마 결합) — TableRow 계약(문자열) 보장
      const v = readValue(prop);
      return Array.isArray(v) ? v.filter(Boolean).join(', ') : String(v == null ? '' : v);
    }
  }
}
/**
 * 행 객체에서 컬럼 값 — 후보 이름(공백·대소문자 무시) 중 첫 비어있지 않은 값
 * @param {TableRow} row
 * @param {string[]} names
 * @returns {string}
 */
function col(row, names) {
  const keys = Object.keys(row);
  for (const n of names) {
    const nn = norm(n);
    for (const k of keys) if (norm(k) === nn && row[k] !== '' && row[k] != null) return row[k];
  }
  return '';
}

/**
 * 미니 DB → 행 배열. '순서' 컬럼 있으면 오름차순 정렬.
 * @param {string} dbId
 * @returns {Promise<TableRow[]>}
 */
async function readTable(dbId) {
  const rows = await queryAllRows(dbId);
  const out = rows.map(function (r) {
    /** @type {TableRow} */
    const o = {};
    const props = r.properties || {};
    for (const name of Object.keys(props)) o[name] = readPropMarked(props[name]);
    return o;
  });
  const hasOrder = out.some(function (o) { return col(o, ['순서', 'Order', 'No']) !== ''; });
  if (hasOrder) {
    out.sort(function (a, b) {
      const na = parseFloat(col(a, ['순서', 'Order', 'No'])); const nb = parseFloat(col(b, ['순서', 'Order', 'No']));
      return (isNaN(na) ? 9999 : na) - (isNaN(nb) ? 9999 : nb);
    });
  }
  return out;
}

/**
 * 한 섹션 페이지의 구조만 파싱(행은 읽지 않음) → 유형 + 미니DB 블록 + 이미지.
 * blocks/{page}/children 1회. DB-map 생성과 라이브 파싱이 공유한다.
 * @param {string} pageId
 * @returns {Promise<{ type: string, dbBlocks: {id:string,title:string}[], images: AboutImage[] }>}
 */
async function parseSectionStructure(pageId) {
  let type = ''; const dbBlocks = []; const images = [];
  let cursor;
  do {
    let path = 'blocks/' + pageId + '/children?page_size=100';
    if (cursor) path += '&start_cursor=' + encodeURIComponent(cursor);
    const data = await notion(path);
    for (const b of data.results || []) {
      if (b.type === 'child_database') { dbBlocks.push({ id: b.id, title: (b.child_database && b.child_database.title || '').trim() }); }
      else if (b.type === 'image' && b.image) {
        const src = b.image.type === 'external' ? (b.image.external && b.image.external.url) : (b.image.file && b.image.file.url);
        if (src) images.push({ src: src, caption: (b.image.caption || []).map(function (t) { return t.plain_text; }).join('').trim() });
      } else if (b.type === 'paragraph' && !type) {
        const line = richToMarker(b.paragraph.rich_text).trim();
        const mm = line.match(/^유형\s*:\s*(.+)$/);
        if (mm) type = mm[1].trim();
      }
    }
    cursor = data.has_more ? data.next_cursor : null;
  } while (cursor);
  return { type: type, dbBlocks: dbBlocks, images: images };
}

/**
 * 미니DB 블록들 → {title,rows}[] (동시성 3). 실패한 DB 는 rows:[] 로 흡수.
 * @param {{id:string,title:string}[]} dbBlocks
 * @returns {Promise<MiniDb[]>}
 */
async function readSectionDbs(dbBlocks) {
  return mapLimit(dbBlocks || [], 3, async function (d) {
    try { return { title: d.title, rows: await readTable(d.id) }; }
    catch (e) { console.error('[about] 미니DB 읽기 실패', d.id, e && e.message); return { title: d.title, rows: [] }; }
  });
}

/**
 * 한 섹션 페이지 파싱 → 유형 + 미니 DB들 + 이미지
 * @param {string} pageId
 * @returns {Promise<ParsedSection>}
 */
async function parseSectionPage(pageId) {
  const st = await parseSectionStructure(pageId);
  const dbs = await readSectionDbs(st.dbBlocks);
  return { type: st.type, dbs: dbs, images: st.images };
}

/**
 * dbs 중 제목이 후보 중 하나인 DB 의 rows
 * @param {MiniDb[]} dbs
 * @param {string[]} names
 * @returns {TableRow[]}
 */
function tableRows(dbs, names) {
  for (const d of dbs) if (names.some(function (n) { return norm(n) === norm(d.title); })) return d.rows;
  return [];
}

/**
 * type + dbs + images → 렌더러 섹션 모델. 파이프 없이 컬럼에서 직접.
 * @param {string} rawType
 * @param {MiniDb[]} dbs
 * @param {AboutImage[]} images
 * @returns {AboutSection | null}
 */
function buildSectionModel(rawType, dbs, images) {
  const type = String(rawType == null ? '' : rawType).trim().toLowerCase();
  const TYPES = ['intro-hero', 'lede', 'origin', 'process', 'films', 'loc'];
  if (!type) return null;
  if (TYPES.indexOf(type) < 0) { console.warn('[about] 알 수 없는 유형:', rawType); return null; }

  // '문구' 키/값 DB → 스칼라 조회
  const kvRows = tableRows(dbs, ['문구', '설정', '기본', '기본 문구']);
  const kv = {};
  kvRows.forEach(function (r) { const k = col(r, ['키', 'Key', '위치', '항목']); if (k) kv[String(k).trim()] = col(r, ['값', 'Value', '내용', '문구']); });
  if (/^(아니오|no|false|off|숨김|비공개)$/i.test(String(kv['공개'] || kv['노출'] || '').trim())) return null;
  function single(names) { for (const n of names) if (kv[n] != null && kv[n] !== '') return kv[n]; return ''; }

  const m = { section: type, images: images, title: '', label: '', sub: '', body: '', meta: '', steps: [], videos: [] };
  // 내부 meta 는 줄바꿈으로 항목을 나누므로, 컬럼 값의 개행은 공백으로 접어 유실 방지
  const meta = []; const put = function (k, v) { const s = String(v == null ? '' : v).replace(/\s*\n\s*/g, ' ').trim(); if (s) meta.push(k + ': ' + s); };
  const LBL = ['작은 라벨', '라벨', 'label']; const TTL = ['큰 제목', '제목', 'title'];

  switch (type) {
    case 'intro-hero':
      m.label = single(['상단 작은 문구'].concat(LBL));
      m.title = single(TTL);
      put('Operated by', single(['좌측 하단 문구 1', '운영사', 'Operated by']));
      put('Director', single(['좌측 하단 문구 2', '대표', 'Director']));
      put('scroll', single(['우측 하단 안내', '스크롤', 'scroll']));
      put('imageLabel', single(['이미지 라벨', 'imageLabel']));
      break;
    case 'lede':
      m.label = single(LBL); m.title = single(TTL); m.sub = single(['서명', '부제', 'sub']);
      m.body = tableRows(dbs, ['문단', '본문']).map(function (r) { return col(r, ['내용', '문단', '본문', 'text', '제목']); }).filter(Boolean).join('\n');
      break;
    case 'origin':
      m.sub = single(['강조 문구', '인용', '부제', 'sub']);
      m.body = tableRows(dbs, ['문단', '본문']).map(function (r) { return col(r, ['내용', '문단', '본문', 'text', '제목']); }).filter(Boolean).join('\n');
      put('imageTone', single(['이미지 톤', 'imageTone']));
      put('imageLabel', single(['이미지 좌측 하단 문구', '이미지 라벨', 'imageLabel']));
      break;
    case 'process':
      m.label = single(LBL); m.title = single(TTL); m.body = single(['설명', '본문', 'body']);
      m.steps = tableRows(dbs, ['단계', 'step', 'steps']).map(function (r) {
        return { title: col(r, ['제목', '단계', '이름', 'title']), body: col(r, ['설명', '내용', 'desc', 'body']) };
      }).filter(function (s) { return s.title || s.body; });
      tableRows(dbs, ['구성요소', '하단 배지', '배지', 'trust']).forEach(function (r) {
        put('trust', col(r, ['라벨', '제목', '이름', 'title']) + ' | ' + col(r, ['설명', '내용', 'desc']));
      });
      break;
    case 'films':
      m.label = single(LBL); m.title = single(TTL);
      m.sub = single(['채널 버튼 문구', '채널버튼', '부제', 'sub']);
      put('ctaUrl', single(['채널 링크', '채널링크', 'ctaUrl']));
      put('ctaAria', single(['채널 링크 설명', '채널설명', 'ctaAria']));
      m.videos = tableRows(dbs, ['영상', 'video', 'videos']).map(function (r) {
        return { title: col(r, ['제목', '영상', 'title']), sub: col(r, ['날짜', 'date', '부제']), url: col(r, ['url', '링크', '주소', 'link']) };
      }).filter(function (v) { return v.url || v.title; });
      break;
    case 'loc':
      m.label = single(LBL); m.title = single(TTL);
      put('mapUrl', single(['지도 링크', '지도링크', 'mapUrl']));
      put('mapAria', single(['지도 링크 설명', '지도설명', 'mapAria']));
      tableRows(dbs, ['교통', 'way']).forEach(function (r) {
        put('way', col(r, ['수단', '제목', 'title']) + ' | ' + col(r, ['설명', '내용', 'desc']));
      });
      tableRows(dbs, ['링크', 'link', 'links']).forEach(function (r) {
        put('link', col(r, ['이름', '제목', 'title']) + ' | ' + col(r, ['주소', 'url', '링크', 'link']));
      });
      break;
    default: return null;
  }
  m.meta = meta.join('\n');
  return m;
}

/** 부모 페이지의 자식 페이지 id 목록(노션 순서 유지).
 * @param {string} pageId @returns {Promise<string[]>} */
async function listChildPageIds(pageId) {
  const childIds = [];
  let cursor;
  do {
    let path = 'blocks/' + pageId + '/children?page_size=100';
    if (cursor) path += '&start_cursor=' + encodeURIComponent(cursor);
    const data = await notion(path);
    for (const b of data.results || []) if (b.type === 'child_page') childIds.push(b.id);
    cursor = data.has_more ? data.next_cursor : null;
  } while (cursor);
  return childIds;
}

/* ---------- About DB-map (콜드 단축) ----------
   섹션 순서·유형·미니DB id·이미지를 미리 굳힌 맵. 있으면 런타임이
   blocks/children 왕복(부모1+섹션6)을 건너뛰고 DB 행만 라이브로 병렬 조회 →
   의존 왕복이 3단(부모→섹션→DB)에서 1단(DB)으로 줄어 콜드가 크게 단축된다.
   텍스트/행은 여전히 라이브라 5분 반영 유지. 구조·순서·이미지 변경만 재생성 필요.
   맵이 없거나(dev·미생성) 현재 워크스페이스(parentId)와 안 맞으면 라이브 폴백. */
const ABOUT_MAP_PATH = path.join(process.cwd(), 'api', '_about-map.json');
/** @type {any} undefined=미로드, null=없음/무효, obj=로드됨 */
let ABOUT_MAP = undefined;
/** 맵 파일 1회 로드(캐시). 손상·부재 시 null. @returns {any} */
function loadAboutMap() {
  if (ABOUT_MAP !== undefined) return ABOUT_MAP;
  try {
    const m = JSON.parse(fs.readFileSync(ABOUT_MAP_PATH, 'utf8'));
    ABOUT_MAP = (m && m.parentId && Array.isArray(m.sections) && m.sections.length) ? m : null;
  } catch (e) { ABOUT_MAP = null; }
  return ABOUT_MAP;
}

/** 현재 워크스페이스에 대해 DB-map fast path 가 활성인가 (진단/헤더용). @returns {boolean} */
function aboutMapActive() {
  const m = loadAboutMap();
  return !!(m && m.parentId && m.parentId === aboutPageId());
}

/**
 * About 구조 맵 생성(라이브 순회) — scripts/build-about-map.mjs 가 호출해 파일로 굳힌다.
 * 행(rows)은 담지 않는다(런타임 라이브 조회). @returns {Promise<any|null>}
 */
async function buildAboutMap() {
  const pageId = aboutPageId();
  if (!hasToken() || !pageId) return null;
  const childIds = await listChildPageIds(pageId);
  const sections = await mapLimit(childIds, 6, async function (id) {
    const st = await parseSectionStructure(id);
    return { pageId: id, type: st.type, dbs: st.dbBlocks, images: st.images };
  });
  return { parentId: pageId, generatedAt: '', sections: sections };
}

/**
 * About 섹션(페이지들) → { sections }. 미설정이면 null, Notion 오류는 throw.
 *
 * FAST PATH: _about-map.json 이 현재 워크스페이스(parentId 일치)에 대한 것이면
 *   구조(순서·유형·dbId·이미지)는 맵에서, DB 행만 라이브 조회 → children 왕복 제거.
 * LIVE PATH: 맵이 없거나 parentId 불일치면 전체 순회(dev·폴백, 정확).
 * @returns {Promise<{ sections: AboutSection[] } | null>}
 */
async function getAboutSections() {
  const pageId = aboutPageId();
  if (!hasToken() || !pageId) return null;

  const map = loadAboutMap();
  /** @type {ParsedSection[]} */
  let parsed;
  if (map && map.parentId === pageId) {
    parsed = await mapLimit(map.sections, 6, async function (s) {
      try { return { type: s.type || '', dbs: await readSectionDbs(s.dbs), images: s.images || [] }; }
      catch (e) { console.error('[about] 맵 섹션 조회 실패', s.pageId, e && e.message); return { type: '', dbs: [], images: [] }; }
    });
  } else {
    const childIds = await listChildPageIds(pageId);
    parsed = await mapLimit(childIds, 6, async function (id) {
      try { return await parseSectionPage(id); }
      catch (e) { console.error('[about] 섹션 페이지 파싱 실패', id, e && e.message); return { type: '', dbs: [], images: [] }; }
    });
  }

  const sections = [];
  parsed.forEach(function (pr, i) {
    const model = buildSectionModel(pr.type, pr.dbs, pr.images);
    if (model) { model.order = i; sections.push(model); }
  });
  return { sections: sections };
}

// 외부에서 실제 import 되는 것만 export (나머지는 파일 내부용)
module.exports = {
  pad2: pad2,
  galleryDbId: galleryDbId,
  queryAllRows: queryAllRows,
  readShots: readShots,
  toMeta: toMeta,
  sortAndNumber: sortAndNumber,
  getGalleryFull: getGalleryFull,
  getGalleryTop: getGalleryTop,
  getContent: getContent,
  getAboutSections: getAboutSections,
  buildAboutMap: buildAboutMap,
  aboutMapActive: aboutMapActive,
};
