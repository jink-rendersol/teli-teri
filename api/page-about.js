/* ============================================================
   GET /about.html  (vercel.json routes 로 연결)
   About SSR-lite — about.html 템플릿의 <main>…</main> 안쪽만
   Notion "About 페이지 콘텐츠"(부모 페이지) 아래 섹션별 페이지에서
   서버가 생성해 반환한다. 각 섹션 페이지의 "문구" 키/값 DB + 이미지로 렌더.
   섹션 순서 = 페이지 순서(드래그), 항목 순서 = DB 행 순서.
   문구를 노션에서 편집하면 ~5분(엣지 캐시) 내 반영된다.

   head(SEO/JSON-LD)·nav·footer·<style>·<script> 는 템플릿 그대로 유지.
   실패/미설정 시: 정적 about.html 원본 그대로 반환 (폴백).
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const { getAboutSections, aboutMapActive, pad2 } = require('./_data');

let TEMPLATE = null;
function template() {
  if (TEMPLATE == null) {
    TEMPLATE = fs.readFileSync(path.join(process.cwd(), 'about.html'), 'utf8');
  }
  return TEMPLATE;
}

/* ---------- 텍스트 헬퍼 (이스케이프 후 마커만 복원 → XSS 차단) ---------- */

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
// **…** → <strong>, *…* → <em> (이스케이프 이후에만 적용)
function inline(s) {
  return esc(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
}
function br(s) { return inline(s).replace(/\n/g, '<br>'); }
function paras(s, firstStyle) {
  return String(s == null ? '' : s).split('\n')
    .map(function (l) { return l.trim(); })
    .filter(Boolean)
    .map(function (l, i) {
      return '<p' + (i === 0 && firstStyle ? ' style="' + firstStyle + '"' : '') + '>' + inline(l) + '</p>';
    }).join('\n        ');
}
// "키: 값" 줄들 → { one: {키:값}, many: {키:[값...]} } (way/link/trust 는 누적)
function parseMeta(s) {
  const one = {}, many = {};
  String(s == null ? '' : s).split('\n').forEach(function (line) {
    const i = line.indexOf(': ');
    if (i < 0) return;
    const k = line.slice(0, i).trim(), v = line.slice(i + 2).trim();
    if (!k) return;
    if (k === 'way' || k === 'link' || k === 'trust') { (many[k] = many[k] || []).push(v); }
    else one[k] = v;
  });
  return { one: one, many: many };
}
// "a | b" 하위 구분
function pipe2(v) {
  const i = v.indexOf(' | ');
  if (i < 0) return [v.trim(), ''];
  return [v.slice(0, i).trim(), v.slice(i + 3).trim()];
}
// href 에 넣을 URL — 안전한 스킴만 허용 (javascript: 등 차단). 아니면 '#'.
function safeUrl(u) {
  const s = String(u == null ? '' : u).trim();
  return /^(https?:|mailto:|tel:|\/|#)/i.test(s) ? s : '#';
}
// 유튜브 URL → video id → hqdefault 썸네일. 못 뽑으면 '' (렌더러가 onerror 로 숨김).
// id 는 [A-Za-z0-9_-]{11} 화이트리스트로만 추출 → 인젝션 불가.
function ytThumb(u) {
  const s = String(u == null ? '' : u).trim();
  if (!s) return '';
  const ID = '[A-Za-z0-9_-]{11}';
  let id = '';
  let m = s.match(new RegExp('(?:youtu\\.be/|/(?:shorts|embed|live|v)/)(' + ID + ')(?![A-Za-z0-9_-])', 'i'));
  if (m) id = m[1];
  if (!id) { m = s.match(new RegExp('[?&]v=(' + ID + ')(?![A-Za-z0-9_-])', 'i')); if (m) id = m[1]; }
  if (!id || !new RegExp('^' + ID + '$').test(id)) return '';
  return 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg';
}
// Vercel 이미지 최적화 URL (원본 리사이즈·WebP·엣지캐시). 상대경로/빈값은 그대로.
function opt(url, w) {
  const s = String(url == null ? '' : url);
  if (!/^https?:\/\//.test(s) && s.indexOf('/api/gimg') !== 0) return s;
  return '/_vercel/image?url=' + encodeURIComponent(s) + '&w=' + w + '&q=72';
}

const YT_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="yt-mark" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z"></path></svg>';

/* ---------- 섹션 렌더러 (about.html 의 기존 골격·클래스 그대로) ---------- */

function secNo(no, label) {
  return '<div class="sec-no reveal"><span class="n">' + esc(no) + '</span><span class="t">' + esc(label) + '</span></div>';
}

function rIntroHero(row) {
  const m = parseMeta(row.meta).one;
  const img = row.images[0];
  const cover = img
    ? '<div class="photo has-img" data-label="' + esc(m.imageLabel || 'Studio') + '"><img src="' + esc(opt(img.src, 1600)) + '" alt="' + esc(img.caption) + '" decoding="async"></div>'
    : '<div class="photo" data-label="' + esc(m.imageLabel || 'Studio') + '"></div>';
  return '<section class="intro-hero wrap wrap--wide">\n' +
    '    <div class="intro-hero__top">\n' +
    '      <span class="eyebrow">' + esc(row.label) + '</span>\n' +
    '      <h1 class="reveal">' + br(row.title) + '</h1>\n' +
    '    </div>\n' +
    '    <div class="intro-hero__cover">' + cover + '</div>\n' +
    '    <div class="intro__cap reveal" data-delay="60">\n' +
    '      <div class="intro__cap-meta">\n' +
    '        <span><span class="k">Operated by</span>' + esc(m['Operated by'] || '') + '</span>\n' +
    '        <span class="sep">·</span>\n' +
    '        <span><span class="k">Director</span>' + esc(m.Director || '') + '</span>\n' +
    '      </div>\n' +
    '      <div class="intro-hero__scroll"><span class="line"></span>' + esc(m.scroll || 'Scroll') + '</div>\n' +
    '    </div>\n' +
    '  </section>';
}

function rLede(row, no) {
  const sig = row.sub ? '\n        <p class="lede__sig">' + inline(row.sub) + '</p>' : '';
  return '<section class="lede wrap wrap--wide">\n' +
    '    ' + secNo(no, row.label) + '\n' +
    '    <div class="lede__grid">\n' +
    '      <h2 class="reveal">' + br(row.title) + '</h2>\n' +
    '      <div class="lede__body reveal" data-delay="100">\n' +
    '        ' + paras(row.body) + sig + '\n' +
    '      </div>\n' +
    '    </div>\n' +
    '  </section>';
}

function rOrigin(row) {
  const m = parseMeta(row.meta).one;
  const img = row.images[0];
  const media = img
    ? '<div class="photo has-img" data-label="' + esc(m.imageLabel || '') + '"><img src="' + esc(opt(img.src, 1200)) + '" alt="' + esc(img.caption) + '" loading="lazy" decoding="async"></div>'
    : '<div class="photo" data-tone="' + esc(m.imageTone || '2') + '" data-label="' + esc(m.imageLabel || '') + '"></div>';
  return '<section class="origin wrap wrap--wide">\n' +
    '    <div class="origin__grid">\n' +
    '      <div class="origin__media reveal">' + media + '</div>\n' +
    '      <div class="origin__body reveal" data-delay="100">\n' +
    '        <p class="origin__pull">' + inline(row.sub) + '</p>\n' +
    '        ' + paras(row.body, 'margin-top:1.4em;') + '\n' +
    '      </div>\n' +
    '    </div>\n' +
    '  </section>';
}

function rProcess(row, no) {
  const steps = row.steps || [];
  const stepsHtml = steps.map(function (st, i) {
    return '<div class="step reveal">' +
      '<span class="step__n">' + pad2(i + 1) + '</span>' +
      '<span class="step__t">' + inline(st.title) + '</span>' +
      '<span class="step__d">' + inline(st.body) + '</span></div>';
  }).join('\n      ');
  const trust = (parseMeta(row.meta).many.trust || []).map(function (v) {
    const p = pipe2(v);
    return '<div class="ti"><b>' + esc(p[0]) + '</b><span>' + esc(p[1]) + '</span></div>';
  }).join('\n      ');
  return '<section class="process wrap wrap--wide">\n' +
    '    ' + secNo(no, row.label) + '\n' +
    '    <div class="process__head reveal">\n' +
    '      <h2>' + br(row.title) + '</h2>\n' +
    '      <p>' + inline(row.body) + '</p>\n' +
    '    </div>\n' +
    '    <div class="process__steps">\n      ' + stepsHtml + '\n    </div>\n' +
    (trust ? '    <div class="process__trust reveal">\n      ' + trust + '\n    </div>\n' : '') +
    '  </section>';
}

function rFilms(row, no) {
  const m = parseMeta(row.meta).one;
  const films = row.videos || [];
  const cards = films.map(function (f, i) {
    // 영상 url → 유튜브 썸네일. 홈/갤러리와 동일하게 Vercel 이미지 최적화(webp·1년 캐시)로 서빙.
    const thumb = opt(ytThumb(f.url), 640);
    return '<a class="film reveal"' + (i > 0 ? ' data-delay="' + (i * 80) + '"' : '') +
      ' href="' + esc(safeUrl(f.url)) + '" target="_blank" rel="noopener">' +
      '<div class="photo film__thumb"><img src="' + esc(thumb) + '" alt="" loading="lazy" onerror="this.style.display=\'none\'">' +
      '<span class="film__lbl">Film ' + pad2(i + 1) + '</span><span class="film__play"></span></div>' +
      '<div class="film__t">' + inline(f.title) + '</div>' +
      '<div class="film__d">' + esc(f.sub) + '</div></a>';
  }).join('\n      ');
  return '<section class="films wrap wrap--wide">\n' +
    '    ' + secNo(no, row.label) + '\n' +
    '    <div class="films__head reveal"><h2>' + inline(row.title) + '</h2></div>\n' +
    '    <div class="films__grid" id="films-grid">\n      ' + cards + '\n    </div>\n' +
    '    <div class="films__cta reveal">\n' +
    '      <a class="yt-link" href="' + esc(safeUrl(m.ctaUrl)) + '" target="_blank" rel="noopener" aria-label="' + esc(m.ctaAria || '') + '">' +
    YT_SVG + '<span class="yt-handle">' + esc(row.sub) + '</span></a>\n' +
    '    </div>\n' +
    '  </section>';
}

function rLoc(row, no) {
  const pm = parseMeta(row.meta);
  const m = pm.one;
  const img = row.images[0];
  const mapHtml = img
    ? '<img src="' + esc(opt(img.src, 1200)) + '" alt="' + esc(img.caption) + '" loading="lazy" decoding="async">\n' +
      '        <a href="' + esc(safeUrl(m.mapUrl)) + '" target="_blank" rel="noopener" aria-label="' + esc(m.mapAria || '') + '"></a>'
    : '';
  const ways = (pm.many.way || []).map(function (v) {
    const p = pipe2(v);
    return '<div><dt>' + esc(p[0]) + '</dt><dd>' + inline(p[1]) + '</dd></div>';
  }).join('\n          ');
  const links = (pm.many.link || []).map(function (v) {
    const p = pipe2(v);
    return '<a class="link-arrow map-link" href="' + esc(safeUrl(p[1])) + '" target="_blank" rel="noopener">' +
      '<span class="dot"></span>' + esc(p[0]) + '<span class="arrow">→</span></a>';
  }).join('\n          ');
  return '<section class="loc wrap wrap--wide">\n' +
    '    ' + secNo(no, row.label) + '\n' +
    '    <div class="loc__grid">\n' +
    '      <div class="loc__map reveal has-img">\n        ' + mapHtml + '\n      </div>\n' +
    '      <div class="loc__info reveal" data-delay="100">\n' +
    '        <h2>' + br(row.title) + '</h2>\n' +
    '        <dl>\n          ' + ways + '\n        </dl>\n' +
    (links ? '        <div class="loc__maps reveal" data-delay="160">\n          ' + links + '\n        </div>\n' : '') +
    '      </div>\n' +
    '    </div>\n' +
    '  </section>';
}

/* ---------- 조립 ---------- */

const NUMBERED = { lede: 1, process: 1, films: 1, loc: 1 }; // sec-no 를 갖는 섹션 타입

function renderMain(sections) {
  if (!sections.length) return null;
  let counter = 0;
  const out = sections.map(function (row) {
    let no = '';
    if (NUMBERED[row.section]) { counter++; no = pad2(counter); }
    switch (row.section) {
      case 'intro-hero': return rIntroHero(row);
      case 'lede':       return rLede(row, no);
      case 'origin':     return rOrigin(row);
      case 'process':    return rProcess(row, no);
      case 'films':      return rFilms(row, no);
      case 'loc':        return rLoc(row, no);
      default:           return ''; // 알 수 없는 타입은 건너뜀
    }
  }).filter(Boolean);
  if (!out.length) return null;
  return '\n  ' + out.join('\n\n  ') + '\n';
}

module.exports = async function handler(req, res) {
  let html;
  try {
    html = template();
  } catch (e) {
    console.error('[page-about] 템플릿 읽기 실패', e && e.message);
    return res.status(500).send('template_error');
  }

  try {
    // 시간예산 — cold 일 때 노션 조회가 늦으면 정적 <main> 그대로 반환(빈 화면 상한선).
    // About 은 섹션별 미니DB가 많아 cold ~3.5s → 7s 로 여유(함수 타임아웃 10s 안).
    const data = await Promise.race([
      getAboutSections(),
      new Promise(function (resolve) { setTimeout(function () { resolve(null); }, 7000); }),
    ]);
    const inner = data && data.sections && data.sections.length ? renderMain(data.sections) : null;
    if (inner) {
      // <main> 안쪽만 교체 — head/nav/footer/script 는 그대로
      const open = html.indexOf('<main');
      const openEnd = open >= 0 ? html.indexOf('>', open) : -1;
      const close = html.lastIndexOf('</main>');
      if (open >= 0 && openEnd >= 0 && close > openEnd) {
        html = html.slice(0, openEnd + 1) + inner + html.slice(close);
      }
    }
  } catch (e) {
    console.error('[page-about] SSR 실패 — 정적 템플릿으로 폴백', e && e.message);
    html = template();
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  res.setHeader('CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=86400');
  // 진단: DB-map fast path 활성 여부(map=children 왕복 스킵, live=전체 순회 폴백)
  try { res.setHeader('x-tt-about', aboutMapActive() ? 'map' : 'live'); } catch (e) { /* noop */ }
  return res.status(200).send(html);
};
