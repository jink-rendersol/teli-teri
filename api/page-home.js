/* ============================================================
   GET /  (vercel.json routes 로 연결)
   홈 SSR-lite — index.html 템플릿에 노션 데이터를 서버에서 주입해
   "완성된 HTML"을 반환한다. 엣지(CDN)에 5분 캐시되므로 대부분의
   방문은 함수 실행 없이 즉시 응답된다.

   주입하는 것:
     1) 커버 <img> 에 실제 노션 커버 src  → 첫 페인트에 바로 이미지 로드
     2) 커버 preload href 교체            → HTML 파싱과 동시에 다운로드
     3) window.__TT_DATA__ (갤러리+문구)  → 클라이언트 fetch 대기 제거
   실패 시: 템플릿을 그대로 반환 (기존 클라이언트 하이드레이션이 폴백)

   데이터는 api/_data.js 를 직접 호출 (self-fetch 는 preview 배포 보호에
   막히고 HTTP 홉이 생기므로 사용하지 않는다).
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const { getGalleryTop, getContent } = require('./_data');

// 홈은 커버(1) + 대표작(3)만 쓰지만, 상위 항목에 이미지 없는 경우 대비 넉넉히 로드.
// 프로젝트가 많아도 이 상한으로 렌더 시간이 고정된다(클라 폴백 getGalleryFull 과의 3번째 대표작 불일치 방지).
const HOME_TOP = 10;

let TEMPLATE = null;
function template() {
  if (TEMPLATE == null) {
    TEMPLATE = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
  }
  return TEMPLATE;
}

// 인라인 <script> 에 안전하게 넣을 JSON (</script>·주석 인젝션 방지)
function safeJson(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/-->/g, '--\\u003e');
}

function escAttr(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

// Vercel 이미지 최적화 URL (원본 리사이즈·WebP·엣지캐시). 상대경로/빈값은 그대로.
function opt(url, w) {
  const s = String(url == null ? '' : url);
  if (!/^https?:\/\//.test(s) && s.indexOf('/api/gimg') !== 0) return s;
  return '/_vercel/image?url=' + encodeURIComponent(s) + '&w=' + w + '&q=72';
}

// 실패해도 페이지는 떠야 하므로 개별 오류는 null 로 흡수
function quiet(promise, tag) {
  return promise.catch(function (e) {
    console.error('[page-home] ' + tag + ' 실패', e && e.message);
    return null;
  });
}

// 시간예산 — cold 일 때 노션 조회가 늦으면 데이터 없이(null) 진행해
// 정적 템플릿을 즉시 반환한다(기존 클라이언트 방식으로 강등). 빈 화면 상한선.
function withBudget(promise, ms) {
  return Promise.race([
    promise,
    new Promise(function (resolve) { setTimeout(function () { resolve(null); }, ms); }),
  ]);
}

module.exports = async function handler(req, res) {
  let html;
  try {
    html = template();
  } catch (e) {
    // 템플릿 자체를 못 읽으면 페이지를 만들 수 없음 (includeFiles 설정 확인)
    console.error('[page-home] 템플릿 읽기 실패', e && e.message);
    return res.status(500).send('template_error');
  }

  try {
    const [gallery, content] = await withBudget(Promise.all([
      quiet(getGalleryTop(HOME_TOP), 'gallery'),
      quiet(getContent(), 'content'),
    ]), 2500).then(function (r) { return r || [null, null]; });

    const ps = (gallery && gallery.projects) || [];
    const sh0 = ps.length && ps[0].shots && ps[0].shots[0];

    if (sh0 && sh0.src) {
      // 1) 커버 이미지 — 서버에서 src 주입 (회색 로딩 없이 첫 페인트부터 로드 시작)
      const coverLabel = escAttr(ps[0].title + (sh0.label ? ' — ' + sh0.label : ''));
      const coverAlt = escAttr(ps[0].title + ' — ' + (sh0.note || sh0.label || '인테리어'));
      // 교체값은 함수로 반환 — 값 안의 '$' 가 replace 특수패턴($&,$` 등)으로 해석되지 않게
      html = html.replace(
        '<div class="photo has-img" data-label="Cover"><img alt="" fetchpriority="high" decoding="async" /></div>',
        function () {
          return '<div class="photo has-img" data-label="' + coverLabel + '"><img src="' + escAttr(opt(sh0.src, 1600)) +
            '" alt="' + coverAlt + '" fetchpriority="high" decoding="async" onload="this.style.opacity=1" /></div>';
        }
      );
      // 2) preload 도 실제 커버(최적화본)로
      html = html.replace(
        /(<link rel="preload" as="image" href=")[^"]*(" fetchpriority="high" \/>)/,
        function (_, a, b) { return a + escAttr(opt(sh0.src, 1600)) + b; }
      );
    }

    // 3) 데이터 블롭 — 클라이언트 하이드레이션이 fetch 없이 즉시 사용
    if (gallery || content) {
      // 각 값은 해당 API 응답과 동일한 형태({projects,..}/{content:{..}}) — 클라이언트가 구분 없이 사용
      const blob = '<script>window.__TT_DATA__=' +
        safeJson({ gallery: gallery || null, content: content || null }) + '</script>';
      html = html.replace('<script src="js/site.js"></script>', blob + '\n<script src="js/site.js"></script>');
    }
  } catch (e) {
    console.error('[page-home] SSR 실패 — 정적 템플릿으로 폴백', e && e.message);
    html = template();
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  // 브라우저는 항상 재검증, 엣지는 5분, stale 은 1일 허용(방문 뜸해도 즉시 응답 + 백그라운드 갱신) — /api 와 동일 정책
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  res.setHeader('CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=86400');
  return res.status(200).send(html);
};
