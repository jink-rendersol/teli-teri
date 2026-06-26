/* ============================================================
   GET /api/content
   Notion "홈 문구" 키-값 데이터베이스를 읽어 { content: { 키: 값 } } 반환.
   홈 화면의 STATEMENT·상담 문구·STUDIO 등을 노션에서 편집 가능하게.

   필요 환경변수: NOTION_TOKEN, NOTION_CONTENT_DB_ID  (선택: NOTION_VERSION)
   ============================================================ */
'use strict';

const { notion, hasToken, findProp, readValue } = require('./_notion');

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

module.exports = async function handler(req, res) {
  try {
    const dbId = process.env.NOTION_CONTENT_DB_ID || process.env.NOTION_CONTENT_DATABASE_ID;
    if (!hasToken() || !dbId) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(501).json({ error: 'not_configured', content: {} });
    }

    const rows = await queryAllRows(dbId);
    const content = {};
    for (let i = 0; i < rows.length; i++) {
      const props = rows[i].properties || {};
      // 키 = title 속성, 값 = "값"/Value rich_text 속성
      const keyProp = findProp(props, ['키', 'Key', '항목', 'Name']);
      const key = readValue(keyProp && keyProp.prop);
      if (!key) continue;
      const valProp = findProp(props, ['값', 'Value', '내용', '문구', 'Text']);
      const val = readValue(valProp && valProp.prop);
      content[String(key).trim()] = (val == null) ? '' : String(val);
    }

    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    res.setHeader('CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({ content: content });
  } catch (e) {
    console.error('[content] Notion 연동 실패', e && (e.code || e.status), e && e.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(e.status || 500).json({ error: e.code || 'notion_error', message: e.message || String(e), content: {} });
  }
};
