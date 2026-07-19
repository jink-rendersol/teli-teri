/* ============================================================
   GET /api/gallery            → 전체 프로젝트 + 이미지 (병렬 로드)
   GET /api/gallery?meta=1      → 프로젝트 목록만 (이미지 생략, 매우 빠름)
   GET /api/gallery?project=ID  → 한 프로젝트의 이미지·캡션만 (점진 로딩용)

   데이터 로직은 api/_data.js 공유 모듈에 있다 (SSR 페이지 함수와 공용).
   필요 환경변수: NOTION_TOKEN, NOTION_GALLERY_DB_ID  (선택: NOTION_VERSION)
   ============================================================ */
'use strict';

const { hasToken } = require('./_notion');
const {
  galleryDbId, queryAllRows, readShots, toMeta, sortAndNumber, getGalleryFull,
} = require('./_data');

function getQuery(req) {
  if (req.query && typeof req.query === 'object') return req.query;
  try {
    const u = new URL(req.url, 'http://localhost');
    const o = {}; u.searchParams.forEach(function (v, k) { o[k] = v; });
    return o;
  } catch (e) { return {}; }
}

module.exports = async function handler(req, res) {
  try {
    const dbId = galleryDbId();
    if (!hasToken() || !dbId) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(501).json({ error: 'not_configured', projects: [] });
    }
    const q = getQuery(req);
    function cdnCache() {
      // 브라우저는 항상 재검증. CDN 은 5분 캐시(편집이 ~5분 내 반영) + SWR 로 버스트 흡수.
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      res.setHeader('CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    }

    // 단일 프로젝트 이미지 (점진 로딩)
    if (q.project) {
      const shots = await readShots(String(q.project), null);
      cdnCache();
      return res.status(200).json({ id: String(q.project), shots: shots });
    }

    // 목록만 — 이미지 생략(빠름). 점진 로딩의 1단계.
    if (q.meta) {
      const rows = await queryAllRows(dbId);
      const projects = rows.map(toMeta).filter(Boolean);
      sortAndNumber(projects);
      projects.forEach(function (p) { delete p._props; p.shots = []; });
      cdnCache();
      return res.status(200).json({ projects: projects, count: projects.length, partial: true });
    }

    // 전체 — SSR(page-home)과 같은 단일 소스(getGalleryFull) 사용
    const full = await getGalleryFull();
    cdnCache();
    return res.status(200).json(full);
  } catch (e) {
    console.error('[gallery] Notion 연동 실패', e && (e.code || e.status), e && e.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(e.status || 500).json({
      error: e.code || 'notion_error', message: e.message || String(e), projects: [],
    });
  }
};
