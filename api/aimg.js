/* ============================================================
   GET /api/aimg?p=<pageId>&v=<version>
   About 단일 DB(About) 행에 "업로드"된 이미지(S3, 만료 URL)를 안정 URL 뒤에 숨긴다.
   pageId(=행 id)로 그 행의 '이미지' 파일 URL 을 매번 새로 받아 스트리밍한다.

   - URL 이 안정적(pageId+version)이라 앞단 Vercel 이미지 최적화가 거의 영구
     캐시(immutable) 할 수 있다 → 저트래픽에도 가볍고 빠름.
   - v(version=행 수정시각)가 이미지 교체 시 바뀌므로, 노션에서 이미지를 바꾸면
     새 URL → 자동으로 새 이미지가 반영된다.

   외부 URL 이미지는 프록시가 필요 없어 파서가 원본 URL 을 그대로 쓴다(이 함수는
   업로드 이미지에만 쓰인다). 보통 /_vercel/image 최적화가 소스로 호출한다.
   필요 환경변수: NOTION_TOKEN
   ============================================================ */
'use strict';

const { notion, hasToken } = require('./_notion');

const IMG_PROP = '이미지';

function getQuery(req) {
  if (req.query && typeof req.query === 'object') return req.query;
  try { const u = new URL(req.url, 'http://localhost'); const o = {}; u.searchParams.forEach((v, k) => { o[k] = v; }); return o; }
  catch (e) { return {}; }
}

module.exports = async function handler(req, res) {
  try {
    const q = getQuery(req);
    const p = String(q.p || '').replace(/[^a-f0-9-]/gi, ''); // pageId 화이트리스트
    if (!hasToken() || !p) { res.setHeader('Cache-Control', 'no-store'); return res.status(400).send('bad_request'); }

    const page = await notion('pages/' + p);
    const prop = page && page.properties && page.properties[IMG_PROP];
    const files = (prop && prop.files) || [];
    const f = files[0];
    const url = f ? (f.type === 'external' ? (f.external && f.external.url) : (f.file && f.file.url)) : '';
    if (!url) { res.setHeader('Cache-Control', 'no-store'); return res.status(404).send('no_image'); }

    const r = await fetch(url);
    if (!r.ok) { res.setHeader('Cache-Control', 'no-store'); return res.status(502).send('upstream_' + r.status); }
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader('Content-Type', r.headers.get('content-type') || 'image/jpeg');
    // v(버전)가 내용 변경 시 바뀌므로 이 응답은 영구 캐시해도 안전(불변).
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return res.status(200).send(buf);
  } catch (e) {
    console.error('[aimg] 실패', e && (e.code || e.status), e && e.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(e && e.status === 404 ? 404 : 500).send('error');
  }
};
