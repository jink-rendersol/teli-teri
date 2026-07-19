/* ============================================================
   GET /gallery.html  (vercel.json routes 로 연결)
   갤러리 SSR-lite — gallery.html 템플릿에 전체 갤러리 데이터(이미지 포함)를
   window.__TT_DATA__ 로 심어 반환한다. 클라이언트는 API 왕복 없이 즉시
   뷰어를 그리고 점진 로딩(프로젝트별 fetch)을 건너뛴다.

   완성 HTML 은 엣지에 5분 캐시(+1일 stale) 되므로 cold 는 드물고,
   cold 여도 2.5초 시간예산을 넘으면 정적 템플릿으로 강등(기존 방식).
   실패/미설정 시: 정적 gallery.html 원본 그대로 반환(폴백).

   데이터는 api/_data.js 를 직접 호출 (self-fetch 미사용).
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const { getGalleryFull } = require('./_data');

// 프로젝트가 이보다 많으면 전체를 HTML 에 심지 않고(payload·렌더 상한)
// 클라이언트 점진 로딩(meta + 프로젝트별 fetch)에 맡긴다. 이미지 많은 대형 갤러리 대비.
const INJECT_CAP = 120;

let TEMPLATE = null;
function template() {
  if (TEMPLATE == null) {
    TEMPLATE = fs.readFileSync(path.join(process.cwd(), 'gallery.html'), 'utf8');
  }
  return TEMPLATE;
}

// 인라인 <script> 에 안전하게 넣을 JSON (</script>·주석 인젝션 방지)
function safeJson(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/-->/g, '--\\u003e');
}

module.exports = async function handler(req, res) {
  let html;
  try {
    html = template();
  } catch (e) {
    console.error('[page-gallery] 템플릿 읽기 실패', e && e.message);
    return res.status(500).send('template_error');
  }

  try {
    // 시간예산 — cold 일 때 노션이 늦으면 데이터 없이 진행(정적 템플릿 = 기존 클라이언트 방식)
    const gallery = await Promise.race([
      getGalleryFull().catch(function (e) { console.error('[page-gallery] gallery 실패', e && e.message); return null; }),
      new Promise(function (resolve) { setTimeout(function () { resolve(null); }, 2500); }),
    ]);
    if (gallery && gallery.projects && gallery.projects.length && gallery.projects.length <= INJECT_CAP) {
      const blob = '<script>window.__TT_DATA__=' + safeJson({ gallery: gallery }) + '</script>\n';
      // 데이터 소비 스크립트(인라인 boot)보다 먼저 실행되도록 js/site.js 앞에 삽입
      html = html.replace('<script src="js/site.js"></script>', blob + '<script src="js/site.js"></script>');
    } else if (gallery && gallery.projects && gallery.projects.length > INJECT_CAP) {
      console.log('[page-gallery] 프로젝트 ' + gallery.projects.length + '개 > ' + INJECT_CAP + ' → 점진 로딩 강등');
    }
  } catch (e) {
    console.error('[page-gallery] SSR 실패 — 정적 템플릿으로 폴백', e && e.message);
    html = template();
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  res.setHeader('CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=86400');
  return res.status(200).send(html);
};
