/* ============================================================
   Notion API — 공유 헬퍼 (서버 전용, Vercel 서버리스 함수에서 require)
   언더스코어(_)로 시작하므로 Vercel 라우트로 노출되지 않음.
   의존성 없음 — Node 18+ 전역 fetch 사용.
   ============================================================ */
'use strict';

// 버전 핀: 레거시 DB 쿼리/페이지 생성 엔드포인트가 가장 안정적인 2022-06-28 기본값.
// 최신(2026-03-11 등) 기능이 필요하면 Vercel 환경변수 NOTION_VERSION 으로 덮어쓰기.
const NOTION_VERSION = process.env.NOTION_VERSION || '2022-06-28';
const API = 'https://api.notion.com/v1/';

// 운영 여부: Vercel production 배포에서만 true. 로컬/`vercel dev`/preview 는 false.
const IS_PROD = process.env.VERCEL_ENV === 'production';

/**
 * 환경변수 조회 — dev/로컬(운영이 아닐 때)에서는 `<이름>_DEV` 값을 우선 사용한다.
 * 그래서 로컬 테스트는 백업(구 워크스페이스) Notion 으로, 운영은 본 Notion 으로 각각 붙는다.
 * 운영에는 `_DEV` 변수가 없으므로 자연히 기본값을 쓴다.
 */
function pick(name) {
  if (!IS_PROD) {
    const dev = process.env[name + '_DEV'];
    if (dev != null && dev !== '') return dev;
  }
  return process.env[name] || '';
}

function token() {
  // 토큰 이름을 여러 후보로 허용 (사용자가 어떤 이름으로 넣어도 동작)
  return (
    pick('NOTION_TOKEN') ||
    pick('NOTION_API_KEY') ||
    pick('NOTION_SECRET') ||
    ''
  );
}

function hasToken() { return !!token(); }

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

/**
 * Notion REST 호출. 429(레이트리밋)·529(과부하)는 Retry-After 만큼 기다렸다 재시도.
 * @param {string} path  'databases/{id}/query' 처럼 v1/ 뒤 경로
 * @param {{method?:string, body?:object, version?:string}} [opts]
 */
async function notion(path, opts) {
  opts = opts || {};
  const method = opts.method || 'GET';
  const headers = {
    'Authorization': 'Bearer ' + token(),
    'Notion-Version': opts.version || NOTION_VERSION,
    'Content-Type': 'application/json',
  };
  const init = { method: method, headers: headers };
  if (opts.body !== undefined) init.body = JSON.stringify(opts.body);

  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    let res;
    try {
      res = await fetch(API + path, init);
    } catch (e) {
      lastErr = e;
      await sleep(400 * (attempt + 1));
      continue;
    }
    if (res.status === 429 || res.status === 529) {
      const ra = parseFloat(res.headers.get('Retry-After') || '1');
      await sleep(Math.min(8000, (isNaN(ra) ? 1 : ra) * 1000));
      continue;
    }
    let data;
    try {
      data = await res.json();
    } catch (e) {
      // 2xx 인데 본문이 JSON 이 아니면(프록시/CDN 오류 등) 조용히 성공으로 넘기지 않고 명확히 실패
      if (res.ok) {
        const perr = /** @type {AppError} */ (new Error('Notion 응답 파싱 실패 (' + res.status + ')'));
        perr.status = 502;
        throw perr;
      }
      data = {};
    }
    if (!res.ok) {
      const err = /** @type {AppError} */ (new Error(data.message || ('Notion API ' + res.status)));
      err.status = res.status;
      err.code = data.code;
      err.notion = data;
      throw err;
    }
    return data;
  }
  const err = /** @type {AppError} */ (lastErr || new Error('Notion API 요청 실패 (재시도 초과)'));
  err.status = err.status || 503;
  throw err;
}

/**
 * 파일 업로드(3단계): file_upload 생성 → 바이트 전송(multipart) → file_upload id 반환.
 * 반환된 id 로 페이지의 files 속성에 { type:'file_upload', file_upload:{id} } 형태로 첨부한다.
 * (단일 파트 업로드: 개당 20MB 이내. 실제 상한은 Vercel 요청 본문 한도 4.5MB 가 먼저 걸림.)
 * @param {Buffer|Uint8Array} buffer  파일 바이트
 * @param {string} filename           파일명
 * @param {string} contentType        MIME 타입
 * @returns {Promise<string>} file_upload id
 */
async function uploadFile(buffer, filename, contentType) {
  const name = filename || 'file';
  const mime = contentType || 'application/octet-stream';
  const created = await notion('file_uploads', {
    method: 'POST',
    body: { filename: name, content_type: mime },
  });
  if (!created || !created.upload_url || !created.id) {
    const err = /** @type {AppError} */ (new Error('file_upload 생성 실패')); err.status = 502; throw err;
  }
  const form = new FormData();
  form.append('file', new Blob([/** @type {any} */ (buffer)], { type: mime }), name);
  // 멀티파트 전송이라 Content-Type 은 fetch 가 boundary 와 함께 자동 설정(수동 지정 금지)
  const res = await fetch(created.upload_url, {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + token(), 'Notion-Version': NOTION_VERSION },
    body: form,
  });
  if (!res.ok) {
    let d = {}; try { d = await res.json(); } catch (e) { /* noop */ }
    const err = /** @type {AppError} */ (new Error(d.message || ('파일 전송 실패 ' + res.status)));
    err.status = res.status; err.code = d.code || 'file_send_failed';
    throw err;
  }
  return created.id;
}

/* ---- 속성 이름 매칭 (대소문자·공백·구분자 무시) ---- */
function norm(s) {
  return String(s == null ? '' : s).toLowerCase().replace(/[\s_\-·.()/]+/g, '');
}

/** props 객체에서 후보 이름 중 첫 번째로 일치하는 속성을 찾음 → {key, prop} | null */
function findProp(props, candidates) {
  if (!props) return null;
  const keys = Object.keys(props);
  for (let i = 0; i < candidates.length; i++) {
    const n = norm(candidates[i]);
    for (let j = 0; j < keys.length; j++) {
      if (norm(keys[j]) === n) return { key: keys[j], prop: props[keys[j]] };
    }
  }
  return null;
}

/** 타입과 무관하게 속성에서 표시용 평문 값을 추출 (문자열/숫자/불리언/URL배열) */
function readValue(prop) {
  if (!prop) return '';
  switch (prop.type) {
    case 'title':       return (prop.title || []).map(function (t) { return t.plain_text; }).join('').trim();
    case 'rich_text':   return (prop.rich_text || []).map(function (t) { return t.plain_text; }).join('').trim();
    case 'select':      return prop.select ? prop.select.name : '';
    case 'status':      return prop.status ? prop.status.name : '';
    case 'multi_select':return (prop.multi_select || []).map(function (s) { return s.name; }).join(', ');
    case 'number':      return prop.number == null ? '' : prop.number;
    case 'url':         return prop.url || '';
    case 'email':       return prop.email || '';
    case 'phone_number':return prop.phone_number || '';
    case 'checkbox':    return !!prop.checkbox;
    case 'date':        return prop.date ? prop.date.start : '';
    case 'created_time':return prop.created_time || '';
    case 'formula':     return prop.formula ? (prop.formula.string || prop.formula.number || '') : '';
    case 'files':       return (prop.files || []).map(function (f) {
                          return f.type === 'external' ? (f.external && f.external.url) : (f.file && f.file.url);
                        }).filter(Boolean);
    default:            return '';
  }
}

module.exports = {
  notion: notion,
  hasToken: hasToken,
  uploadFile: uploadFile,
  pick: pick,
  findProp: findProp,
  readValue: readValue,
  norm: norm,
};
