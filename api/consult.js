/* ============================================================
   POST /api/consult
   상담 신청 폼 답변을 Notion "상담 신청" 데이터베이스에 새 페이지(행)로 저장.
   - DB 스키마를 먼저 읽어, 우리 필드를 "실제 존재하는 속성"에만,
     "그 속성의 실제 타입"에 맞춰 기록 → 속성명/타입이 조금 달라도 견고.
   - 첨부 파일은 v1에서 파일명만 텍스트로 저장 (실제 업로드는 README 참고).

   필요한 환경변수: NOTION_TOKEN, NOTION_CONSULT_DB_ID
   (선택: NOTION_VERSION — 기본 2022-06-28)
   ============================================================ */
'use strict';

const { notion, hasToken, findProp } = require('./_notion');

// 폼 필드 → (Notion 속성 후보 이름들). title/date/checkbox 는 kind 로 표시.
const FIELDS = [
  { key: 'name',       kind: 'title', names: ['이름', '성함', '신청자', 'Name', '고객명'] },
  { key: 'phone',      names: ['연락처', '전화번호', '휴대폰', '전화', 'Phone', 'Tel'] },
  { key: 'email',      names: ['이메일', '메일', 'Email', 'E-mail'] },
  { key: 'spaceType',  names: ['공간 형태', '공간형태', '주거 형태', '형태', '공간 유형', 'Space Type', 'Type'] },
  { key: 'area',       names: ['면적', '평수', 'Area', 'Size'] },
  { key: 'rooms',      names: ['방', '방 개수', '방 갯수', '방 수', 'Rooms'] },
  { key: 'bathrooms',  names: ['화장실', '화장실 수', '화장실 개수', 'Bathrooms', 'Bath'] },
  { key: 'address',    names: ['주소', '공간 주소', '위치', 'Address'] },
  { key: 'budget',     names: ['예산', '공사 예산', 'Budget'] },
  { key: 'startDate',  kind: 'date', names: ['착공 희망일', '착공일', '공사 시작', '시작일', '희망 착공일', 'Start Date'] },
  { key: 'callTime',   names: ['통화 가능 시간', '통화 시간', '통화시간', '연락 시간', 'Call Time'] },
  { key: 'attachment', names: ['첨부', '도면', '첨부 도면', '파일', 'Attachment', 'File'] },
  { key: 'consent',    kind: 'bool', names: ['개인정보 동의', '동의', '개인정보', 'Consent'] },
  { key: 'memo',       names: ['메모', '비고', '요청 사항', 'Memo', 'Note'] },
];

function pickTitleKey(props) {
  const keys = Object.keys(props || {});
  for (let i = 0; i < keys.length; i++) {
    if (props[keys[i]].type === 'title') return keys[i];
  }
  return null;
}

function toISODate(v) {
  // "YYYY . MM . DD" / "YYYY.MM.DD" / "YYYY-MM-DD" 등 → "YYYY-MM-DD"
  const m = String(v == null ? '' : v).match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  if (!m) return null;
  const mo = parseInt(m[2], 10), d = parseInt(m[3], 10);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null; // 잘못된 월/일은 기록하지 않음
  const mm = ('0' + m[2]).slice(-2);
  const dd = ('0' + m[3]).slice(-2);
  return m[1] + '-' + mm + '-' + dd;
}

// 속성 "타입"에 맞춰 Notion 쓰기 값으로 변환. 변환 불가 시 null(=건너뜀).
function formatByType(type, v) {
  const s = (v == null ? '' : String(v)).slice(0, 1900);
  switch (type) {
    case 'title':        return { title: [{ text: { content: s } }] };
    case 'rich_text':    return { rich_text: [{ text: { content: s } }] };
    case 'select':       return s ? { select: { name: s.slice(0, 100) } } : null;
    case 'status':       return s ? { status: { name: s.slice(0, 100) } } : null;
    case 'multi_select': return s ? { multi_select: [{ name: s.slice(0, 100) }] } : null;
    case 'number': {
      const n = parseFloat(String(v).replace(/[^\d.\-]/g, ''));
      return isNaN(n) ? null : { number: n };
    }
    case 'phone_number': return s ? { phone_number: s } : null;
    case 'email':        return s ? { email: s } : null;
    case 'url':          return s ? { url: s } : null;
    case 'checkbox':     return { checkbox: v === true || v === 'true' || v === 'on' || v === '동의' || v === 1 };
    case 'date': {
      const iso = toISODate(v);
      return iso ? { date: { start: iso } } : null;
    }
    default:             return s ? { rich_text: [{ text: { content: s } }] } : null;
  }
}

function buildProperties(schema, data) {
  const props = (schema && schema.properties) || {};
  const out = {};
  const titleKey = pickTitleKey(props);

  for (let i = 0; i < FIELDS.length; i++) {
    const f = FIELDS[i];
    let val = data[f.key];

    if (f.kind === 'bool') {
      // consent 는 값이 없어도 false 로 기록 (해당 속성이 있을 때만)
      const found = findProp(props, f.names);
      if (found && found.prop.type === 'checkbox') {
        out[found.key] = formatByType('checkbox', val);
      }
      continue;
    }

    if (val == null || String(val).trim() === '') continue;

    const found = findProp(props, f.names);
    let key = found && found.key;
    let type = found && found.prop.type;

    // 이름 필드는 매칭 실패 시 DB의 title 속성으로 강제 매핑
    if (f.kind === 'title' && (!key || type !== 'title') && titleKey) {
      key = titleKey; type = 'title';
    }
    if (!key) continue;

    const formatted = formatByType(type, val);
    if (formatted) out[key] = formatted;
  }

  // 제목 속성이 비었으면 신청자 이름으로 채움 (없으면 "상담 신청")
  if (titleKey && !out[titleKey]) {
    out[titleKey] = formatByType('title', data.name || '상담 신청');
  }

  // 상태(Status) 속성이 있으면 기본값 "신규 접수"
  const st = findProp(props, ['상태', '진행', '진행 상태', 'Status', 'State']);
  if (st) {
    if (st.prop.type === 'status') out[st.key] = { status: { name: '신규 접수' } };
    else if (st.prop.type === 'select') out[st.key] = { select: { name: '신규 접수' } };
  }

  return out;
}

async function readBody(req) {
  // Vercel은 application/json 본문을 req.body 로 자동 파싱(게터는 throw 가능 → try)
  try {
    if (req.body && typeof req.body === 'object') return req.body;
    if (typeof req.body === 'string' && req.body) return JSON.parse(req.body);
  } catch (e) { /* 아래 스트림 폴백 */ }
  try {
    const chunks = [];
    let size = 0;
    const MAX = 262144; // 256KB — 상담 폼엔 충분, 과도한 본문은 차단
    for await (const c of req) {
      size += c.length;
      if (size > MAX) { const e = new Error('payload_too_large'); e.status = 413; e.code = 'payload_too_large'; throw e; }
      chunks.push(c);
    }
    if (!chunks.length) return {};
    const raw = Buffer.concat(chunks).toString('utf8');
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    if (e && e.status === 413) throw e;
    return {};
  }
}

// 새 상담 알림 — CONSULT_WEBHOOK_URL(Slack/Discord 등) 이 있으면 요약을 보냄.
// Slack 은 {text}, Discord 는 {content} 를 읽으므로 둘 다 담아 호환.
async function notifyWebhook(data) {
  const url = process.env.CONSULT_WEBHOOK_URL;
  if (!url) return;
  const L = [];
  function add(label, v) { if (v != null && String(v).trim() !== '') L.push(label + ': ' + String(v).trim()); }
  add('이름', data.name);
  add('연락처', data.phone);
  add('이메일', data.email);
  const space = [data.spaceType, data.area, data.rooms && ('방 ' + data.rooms), data.bathrooms && ('화장실 ' + data.bathrooms)]
    .filter(function (x) { return x && String(x).trim(); }).join(' · ');
  add('공간', space);
  add('주소', data.address);
  add('예산', data.budget);
  add('착공 희망', data.startDate);
  add('통화 가능', data.callTime);
  add('첨부', data.attachment);
  if (data.memo) add('메모', data.memo);
  const msg = '🔔 새 상담 신청\n' + L.join('\n');
  const ctrl = new AbortController();
  const t = setTimeout(function () { ctrl.abort(); }, 4000);
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: msg, content: msg }),
      signal: ctrl.signal,
    });
  } finally { clearTimeout(t); }
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'method_not_allowed' });
  }
  try {
    const dbId = process.env.NOTION_CONSULT_DB_ID || process.env.NOTION_CONSULT_DATABASE_ID;
    if (!hasToken() || !dbId) {
      return res.status(501).json({ error: 'not_configured', message: 'Notion 환경변수가 설정되지 않았습니다.' });
    }

    const data = await readBody(req);
    // 봇/빈 제출 최소 방어 — 이름과 연락처 중 하나는 있어야 함
    if (!data || (!String(data.name || '').trim() && !String(data.phone || '').trim())) {
      return res.status(400).json({ error: 'missing_fields', message: '필수 정보가 비어 있습니다.' });
    }
    // 허니팟(있다면) — 값이 차 있으면 봇으로 간주하고 조용히 성공 응답
    if (data._hp) return res.status(200).json({ ok: true, skipped: true });

    const schema = await notion('databases/' + dbId);
    const properties = buildProperties(schema, data);
    const page = await notion('pages', {
      method: 'POST',
      body: { parent: { database_id: dbId }, properties: properties },
    });

    // 알림(설정돼 있으면) — 실패해도 제출 자체는 성공 처리
    await notifyWebhook(data).catch(function (e) { console.error('[consult] 웹훅 실패', e && e.message); });

    return res.status(200).json({ ok: true, id: page.id });
  } catch (e) {
    console.error('[consult] 저장 실패', e && (e.code || e.status), e && e.message);
    return res.status(e.status || 500).json({
      ok: false,
      error: e.code || 'notion_error',
      message: e.message || String(e),
    });
  }
};
