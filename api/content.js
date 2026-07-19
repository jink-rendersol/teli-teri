/* ============================================================
   GET /api/content
   Notion "홈 문구" 키-값 데이터베이스를 읽어 { content: { 키: 값 } } 반환.
   홈 화면의 STATEMENT·상담 문구·STUDIO 등을 노션에서 편집 가능하게.

   데이터 로직은 api/_data.js 공유 모듈에 있다 (SSR 페이지 함수와 공용).
   필요 환경변수: NOTION_TOKEN, NOTION_CONTENT_DB_ID  (선택: NOTION_VERSION)
   ============================================================ */
'use strict';

const { getContent } = require('./_data');

module.exports = async function handler(req, res) {
  try {
    const data = await getContent();
    if (!data) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(501).json({ error: 'not_configured', content: {} });
    }
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    res.setHeader('CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json(data);
  } catch (e) {
    console.error('[content] Notion 연동 실패', e && (e.code || e.status), e && e.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(e.status || 500).json({ error: e.code || 'notion_error', message: e.message || String(e), content: {} });
  }
};
