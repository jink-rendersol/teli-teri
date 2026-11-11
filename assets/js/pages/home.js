/* Home: fullscreen deck and featured work carousel. */
(function () {
  'use strict';
  /* ---- home — 한 장씩 넘기는 풀스크린 덱 ---- */
  function initHomeDeck() {
    var deck = document.querySelector('.home-deck');
    if (!deck) return;
    var panels = Array.prototype.slice.call(deck.querySelectorAll('.panel'));
    if (panels.length < 2) return;
    var cur = 0;

    // side dot navigation
    var nav = document.createElement('div');
    nav.className = 'deck-nav';
    panels.forEach(function (p, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', (i + 1) + ' / ' + panels.length);
      var lab = p.getAttribute('data-nav') || '';
      if (lab) { var s = document.createElement('span'); s.className = 'deck-nav__lab'; s.textContent = lab; b.appendChild(s); }
      b.addEventListener('click', function () { goTo(i); });
      nav.appendChild(b);
    });
    deck.appendChild(nav);
    var dots = Array.prototype.slice.call(nav.children);

    function goTo(i) {
      i = Math.max(0, Math.min(panels.length - 1, i));
      deck.scrollTo({ top: panels[i].offsetTop, behavior: window.TTMotion.scrollBehavior() });
    }

    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) {
            cur = panels.indexOf(e.target);
            dots.forEach(function (d, n) { d.classList.toggle('is-on', n === cur); if (n === cur) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
            deck.classList.toggle('is-scrolled', cur > 0);
            var navEl = document.getElementById('nav');
            if (navEl) navEl.classList.toggle('nav--over', cur === 0);
          }
        });
      }, { root: deck, threshold: 0.55 });
      panels.forEach(function (p) { io.observe(p); });
    } else { dots[0].classList.add('is-on'); }

    document.addEventListener('keydown', function (e) {
      if (!deck.isConnected) return;
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); goTo(cur + 1); }
      else if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); goTo(cur - 1); }
      else if (e.key === 'Home') { e.preventDefault(); goTo(0); }
      else if (e.key === 'End') { e.preventDefault(); goTo(panels.length - 1); }
    });

  }

  /* ---- home 대표작 — 한 섹션 안 좌우 캐러셀 ----
     세로 덱 스냅과 충돌 없이: 가로 스와이프/화살표/←→ 만 캐러셀이 갖고,
     세로 제스처는 preventDefault 하지 않아 그대로 덱으로 통과시킨다. */
  function initWorksCarousel() {
    var panel = document.querySelector('.panel--works');
    if (!panel || panel.dataset.carouselReady) return;
    var track = panel.querySelector('[data-works-track]');
    var vp = panel.querySelector('[data-works-viewport]');
    var slides = Array.prototype.slice.call(panel.querySelectorAll('.works__slide:not([hidden])'));
    if (!track || !vp || !slides.length) return;
    panel.dataset.carouselReady = 'true';
    var prev = panel.querySelector('[data-works-prev]');
    var next = panel.querySelector('[data-works-next]');
    var curEl = panel.querySelector('[data-works-cur]');
    var totEl = panel.querySelector('[data-works-total]');
    var i = 0;
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    if (totEl) totEl.textContent = pad(slides.length);

    function paint() {
      track.style.transition = '';
      track.style.transform = 'translateX(' + (-i * 100) + '%)';
      if (curEl) curEl.textContent = pad(i + 1);
      slides.forEach(function (slide, index) { slide.inert = index !== i; slide.setAttribute('aria-hidden', index === i ? 'false' : 'true'); });
      if (prev) prev.toggleAttribute('disabled', i <= 0);
      if (next) next.toggleAttribute('disabled', i >= slides.length - 1);
    }
    function go(n) { i = Math.max(0, Math.min(slides.length - 1, n)); paint(); schedule(); }
    if (prev) prev.addEventListener('click', function () { go(i - 1); });
    if (next) next.addEventListener('click', function () { go(i + 1); });

    // Browsing is manual by default. Automatic movement is an explicit, reversible choice.
    var play = panel.querySelector('[data-works-play]');
    var timer = null, visible = false, autoEnabled = false, hovered = false, touching = false;
    function stopTimer() { clearTimeout(timer); timer = null; }
    function syncPlay() {
      if (!play) return;
      play.textContent = autoEnabled ? '일시 정지' : '자동 넘김';
      play.setAttribute('aria-pressed', autoEnabled ? 'true' : 'false');
      play.setAttribute('aria-label', autoEnabled ? '대표작 자동 넘김 일시 정지' : '대표작 자동 넘김 시작');
    }
    function schedule() {
      stopTimer();
      if (!autoEnabled || window.TTMotion.reduced() || document.hidden || !visible || hovered || touching || vp.contains(document.activeElement) || slides.length < 2) return;
      timer = setTimeout(function () {
        if (i < slides.length - 1) go(i + 1);
        else { autoEnabled = false; syncPlay(); }
      }, 6000);
    }
    if (play) play.addEventListener('click', function () {
      autoEnabled = !autoEnabled; syncPlay();
      if (autoEnabled && i === slides.length - 1) go(0); else schedule();
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          visible = entry.isIntersecting && entry.intersectionRatio >= 0.5;
          schedule();
        });
      }, { threshold: [0, 0.5, 1] }).observe(panel);
    } else { visible = true; }
    vp.addEventListener('mouseenter', function () { hovered = true; schedule(); });
    vp.addEventListener('mouseleave', function () { hovered = false; schedule(); });
    vp.addEventListener('focusin', schedule);
    vp.addEventListener('focusout', function () { requestAnimationFrame(schedule); });
    syncPlay();

    // ←/→ 키 — 이 패널이 화면 중앙에 있을 때만 (덱의 ↑/↓ 와 역할 분리)
    function inView() {
      var r = panel.getBoundingClientRect();
      var mid = window.innerHeight * 0.5;
      return r.top < mid && r.bottom > mid;
    }
    document.addEventListener('keydown', function (e) {
      if (!panel.isConnected || !inView()) return;
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); go(i + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); go(i - 1); }
    }, true);

    // 터치 스와이프 — 가로만 잡고 세로는 통과
    var sx = 0, sy = 0, dx = 0, dy = 0, axis = null, dragging = false;
    function cancelTouch() { dragging = false; touching = false; axis = null; paint(); schedule(); }
    vp.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) { cancelTouch(); return; }
      touching = true;
      sx = e.touches[0].clientX; sy = e.touches[0].clientY;
      dx = dy = 0; axis = null; dragging = true;
      stopTimer();
    }, { passive: true });
    vp.addEventListener('touchmove', function (e) {
      if (!dragging) return;
      if (e.touches.length !== 1) { cancelTouch(); return; }
      dx = e.touches[0].clientX - sx; dy = e.touches[0].clientY - sy;
      if (!axis && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (axis === 'x') {
        e.preventDefault();
        if (!window.TTMotion.reduced()) {
          track.style.transition = 'none';
          track.style.transform = 'translateX(calc(' + (-i * 100) + '% + ' + dx + 'px))';
        }
      }
    }, { passive: false });
    vp.addEventListener('touchend', function () {
      if (!dragging) return;
      dragging = false; touching = false;
      if (axis === 'x') {
        var th = Math.min(80, vp.clientWidth * 0.12);
        if (dx <= -th) go(i + 1);
        else if (dx >= th) go(i - 1);
        else { paint(); schedule(); }
      } else { schedule(); }
      axis = null;
    });

    vp.addEventListener('touchcancel', cancelTouch);
    window.addEventListener('blur', cancelTouch);
    document.addEventListener('visibilitychange', function () { if (document.hidden) cancelTouch(); else schedule(); });
    window.TTMotion.onChange(function () { cancelTouch(); schedule(); });
    paint();
  }

  document.addEventListener('tt:works-ready', initWorksCarousel);
  document.addEventListener('DOMContentLoaded', function () {
    initHomeDeck();
    initWorksCarousel();
  });
})();

/* 홈 — 갤러리 DB(Notion) 데이터로 콘텐츠 하이드레이션.
   커버는 첫 프로젝트의 첫 이미지, 대표작은 상위 3개를 사용한다.
   실패 시 샘플 작업 대신 상태 안내를 표시한다. */
(function () {
  // 이미지 실제 비율 → 레이아웃 방향. 노션엔 치수가 없으니 로드 후 측정한다.
  function orientOf(w, h) {
    if (!w || !h) return 'landscape';
    var r = w / h;
    return r < 0.85 ? 'portrait' : (r > 1.2 ? 'landscape' : 'square');
  }
  function setOrient(piece, w, h) {
    if (piece) piece.setAttribute('data-orient', orientOf(w, h));
  }
  // 이미지를 미리 로드한 뒤 교체 — 깨진 이미지 깜빡임 방지, 실패 시 기존 사진 유지.
  // 프리로더의 치수로 방향까지 같이 갱신(cb)한다.
  // Vercel 이미지 최적화 URL (원본 리사이즈·WebP·엣지캐시). 상대경로/빈값은 그대로.
  var opt = window.TTUtils.imageUrl;
  function swapImg(img, src, alt, cb) {
    if (!img || !src) return;
    // 정적 src 가 이미 API 가 줄 이미지와 같으면(운영: 절대 URL 일치) 다시 받지 않고 그대로 둔다.
    if (img.src === src) {
      img.style.opacity = '1';
      if (cb && img.naturalWidth) cb(img.naturalWidth, img.naturalHeight);
      return;
    }
    var pre = new Image();
    pre.onload = function () {
      img.src = src; if (alt) img.alt = alt;
      // 빈 배경 위로 이미지가 부드럽게 떠오르게 페이드인
      requestAnimationFrame(function () { img.style.opacity = '1'; });
      if (cb) cb(pre.naturalWidth, pre.naturalHeight);
    };
    pre.src = src;
  }
  function locShort(loc) { var w = String(loc || '').trim().split(/\s+/); return w[w.length - 1] || ''; }
  function pieceMeta(p) {
    var parts = [];
    if (p.catLabel) parts.push(p.catLabel);
    var ls = locShort(p.loc); if (ls) parts.push(ls);
    String(p.meta || '').split(' · ').slice(-2).forEach(function (s) { if (s) parts.push(s); });
    return parts.join(' · ');
  }

  // SSR-lite: 서버가 이미 데이터를 심어줬으면(__TT_DATA__) fetch 없이 즉시 사용
  (window.__TT_DATA__ && window.__TT_DATA__.gallery
    ? Promise.resolve(window.__TT_DATA__.gallery)
    : fetch('/api/gallery', { headers: { 'Accept': 'application/json' } })
        .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); }))
    .then(function (d) {
      var ps = (d && d.projects) || [];
      var status = document.querySelector('[data-works-status]');
      if (!ps.length) {
        if (status) status.textContent = '아직 공개된 프로젝트가 없습니다.';
        swapImg(document.querySelector('.panel--cover .photo img'), '/assets/images/photo-01.jpg', '텔리테리 인테리어');
        return;
      }
      if (status) status.hidden = true;

      // 1) 커버 — 첫 프로젝트의 첫 컷
      var cover = document.querySelector('.panel--cover .photo');
      var sh0 = ps[0].shots[0];
      if (cover && sh0) {
        swapImg(cover.querySelector('img'), opt(sh0.src, 1600), ps[0].title + ' — ' + (sh0.note || sh0.label || '인테리어'));
        cover.setAttribute('data-label', ps[0].title + (sh0.label ? ' — ' + sh0.label : ''));
      }

      // 커버 하단 라벨 — 좌: 대표작 캡션(제목 · 지역 · 연도), 우: 컬렉션 규모
      var cb = ps[0];
      var place = document.querySelector('.cover__bar .place');
      var idx = document.querySelector('.cover__bar .idx');
      if (place && cb) {
        var ls = locShort(cb.loc);
        place.textContent = cb.title + (ls ? ' — ' + ls : '');
      }
      if (idx) {
        if (cb && cb.meta) idx.textContent = cb.meta;
      }

      // 2) 대표작 3개 — 순서 1–3 (캐러셀 슬라이드). 이제 한 패널을 공유하므로
      //    패널 data-nav 는 "대표작" 으로 두고, 슬라이드 콘텐츠만 교체한다.
      var pieces = document.querySelectorAll('.home-deck .piece');
      var navLabs = document.querySelectorAll('.deck-nav .deck-nav__lab');
      Array.prototype.slice.call(pieces).slice(0, 3).forEach(function (el, i) {
        var p = ps[i];
        if (!p) return;
        el.closest('.works__slide').hidden = false;
        var t = el.querySelector('.piece__title');
        var m = el.querySelector('.piece__meta');
        var n = el.querySelector('.piece__note');
        var ph = el.querySelector('.photo');
        var s = p.shots[0];
        if (t) t.textContent = p.title;
        if (m) m.textContent = pieceMeta(p);
        if (n) { n.textContent = (s && s.note) || ''; n.hidden = !n.textContent; }
        if (ph && s) {
          swapImg(ph.querySelector('img'), opt(s.src, 1200), p.title + ' — ' + (s.note || s.label || '인테리어'),
            function (w, h) { setOrient(el, w, h); });
          ph.setAttribute('data-label', p.title);
        }
      });
      document.dispatchEvent(new Event('tt:works-ready'));
      // 점 내비 라벨 동기화 (이미 생성돼 있으므로 직접 갱신)
      var panels = document.querySelectorAll('.home-deck > .panel');
      panels.forEach(function (pn, k) {
        if (navLabs[k]) navLabs[k].textContent = pn.getAttribute('data-nav') || '';
      });
    })
    .catch(function () {
      var status = document.querySelector('[data-works-status]');
      if (status) status.textContent = '대표 프로젝트를 불러오지 못했습니다. 갤러리에서 다시 확인해 주세요.';
      // 커버는 브랜드 이미지로 표시한다.
      var img = document.querySelector('.panel--cover .photo img');
      if (img && !img.getAttribute('src')) swapImg(img, '/assets/images/photo-01.jpg', '텔리테리 인테리어');
    });
})();

/* The statement stays readable on first arrival and every revisit. */
(function () {
  var element = document.querySelector('.manifesto p[data-statement]');
  if (!element) return;
  window.__ttManifestoRefresh = function () {
    var lines = (element.getAttribute('data-lines') || element.textContent).split('|');
    element.replaceChildren();
    lines.forEach(function (line, index) {
      if (index) element.appendChild(document.createElement('br'));
      element.appendChild(document.createTextNode(line));
    });
  };
  window.__ttManifestoRefresh();
})();

/* 홈 문구 — Notion "홈 문구" DB(/api/content)로 STATEMENT·상담·STUDIO 문구 교체.
   [data-content="키"] 요소에 적용. API 실패/미설정이면 정적 문구 유지. */
(function () {
  var els = document.querySelectorAll('[data-content]');
  if (!els.length) return;
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  // SSR-lite: 서버가 이미 데이터를 심어줬으면(__TT_DATA__) fetch 없이 즉시 사용
  (window.__TT_DATA__ && window.__TT_DATA__.content
    ? Promise.resolve(window.__TT_DATA__.content)
    : fetch('/api/content', { headers: { 'Accept': 'application/json' } })
        .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); }))
    .then(function (d) {
      var c = (d && d.content) || {};
      els.forEach(function (el) {
        var key = el.getAttribute('data-content');
        if (!key || !(key in c)) return;
        var val = c[key];
        if (val == null || String(val).trim() === '') return;
        if (el.hasAttribute('data-statement')) {
          el.setAttribute('data-lines', String(val).split('\n').join('|'));
          if (window.__ttManifestoRefresh) window.__ttManifestoRefresh();
          else el.innerHTML = esc(val).replace(/\n/g, '<br>');
        } else {
          el.innerHTML = esc(val).replace(/\n/g, '<br>');
        }
      });
    })
    .catch(function () { /* 실패 시 정적 문구 유지 */ });
})();
