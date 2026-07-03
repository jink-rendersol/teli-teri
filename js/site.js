/* Teli teri — 공유 인터랙션 (내비 + 스크롤 리빌) */
(function () {
  'use strict';

  /* ---- mobile nav toggle ---- */
  function initNav() {
    var nav = document.querySelector('.nav');
    if (!nav) return;
    var burger = nav.querySelector('.nav__burger');
    if (!burger) return;
    burger.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      document.body.style.overflow = open ? 'hidden' : '';
    });
    // close on link tap (mobile)
    nav.querySelectorAll('.nav__links a').forEach(function (a) {
      a.addEventListener('click', function () {
        nav.classList.remove('is-open');
        document.body.style.overflow = '';
      });
    });
  }

  /* ---- scroll reveal ---- */
  function initReveal() {
    var els = document.querySelectorAll('.reveal');
    if (!els.length) return;
    if (!('IntersectionObserver' in window)) {
      els.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          var delay = e.target.getAttribute('data-delay') || 0;
          e.target.style.transitionDelay = delay + 'ms';
          e.target.classList.add('is-in');
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    els.forEach(function (el) { io.observe(el); });
  }

  /* ---- gallery filter (gallery list page) ---- */
  function initFilter() {
    var bar = document.querySelector('[data-filter-bar]');
    if (!bar) return;
    var items = Array.prototype.slice.call(document.querySelectorAll('[data-cat]'))
      .filter(function (it) { return !bar.contains(it); });
    var countEl = document.querySelector('[data-filter-count]');
    function apply(cat) {
      var shown = 0;
      items.forEach(function (it) {
        var match = cat === 'all' || it.getAttribute('data-cat') === cat;
        it.style.display = match ? '' : 'none';
        if (match) shown++;
      });
      if (countEl) countEl.textContent = ('0' + shown).slice(-2);
      document.dispatchEvent(new CustomEvent('tt:filter', { detail: { cat: cat } }));
    }
    bar.querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () {
        bar.querySelectorAll('button').forEach(function (x) { x.classList.remove('is-active'); });
        b.classList.add('is-active');
        apply(b.getAttribute('data-cat'));
      });
    });
  }

  /* ---- gallery index (전시 도록 — 2단: 목록 ↔ 미리보기) ---- */
  function initGalleryIndex() {
    var idx = document.querySelector('[data-gindex]');
    if (!idx) return;
    var view = idx.querySelector('[data-gi-view]');
    var rows = Array.prototype.slice.call(idx.querySelectorAll('[data-gi-row]'));
    if (!view || !rows.length) return;

    var capT = view.querySelector('[data-gi-capt]');
    var capN = view.querySelector('[data-gi-capn]');

    // 각 행 이미지를 미리보기 스택으로 복제 (onerror 폴백 속성까지 보존)
    var shots = rows.map(function (row) {
      var img = row.querySelector('img');
      var shot = document.createElement('div');
      shot.className = 'gi__shot';
      if (img) shot.appendChild(img.cloneNode(true));
      view.querySelector('[data-gi-stage]').appendChild(shot);
      return shot;
    });

    var active = -1;
    function activate(n) {
      if (n < 0 || n === active) return;
      active = n;
      idx.classList.add('has-active');
      shots.forEach(function (s, k) { s.classList.toggle('is-on', k === n); });
      rows.forEach(function (r, k) { r.classList.toggle('is-active', k === n); });
      var row = rows[n];
      if (capT) capT.textContent = row.getAttribute('data-title') || '';
      if (capN) capN.textContent = 'Pl. ' + (row.getAttribute('data-no') || '');
    }
    rows.forEach(function (row, n) {
      row.addEventListener('mouseenter', function () { activate(n); });
      row.addEventListener('focus', function () { activate(n); });
    });

    function firstVisible() {
      for (var k = 0; k < rows.length; k++) {
        if (rows[k].offsetParent !== null) return k;
      }
      return 0;
    }
    function reset() { active = -1; activate(firstVisible()); }
    reset();
    document.addEventListener('tt:filter', reset);
  }

  /* ---- gallery detail lightbox ---- */
  function initLightbox() {
    var thumbs = document.querySelectorAll('[data-lightbox]');
    if (!thumbs.length) return;
    var box = document.createElement('div');
    box.className = 'lightbox';
    box.innerHTML = '<button class="lightbox__close" aria-label="닫기">✕</button><div class="lightbox__stage"></div>';
    document.body.appendChild(box);
    var stage = box.querySelector('.lightbox__stage');
    function open(node) {
      var clone = node.cloneNode(true);
      clone.classList.add('lightbox__photo');
      stage.innerHTML = '';
      stage.appendChild(clone);
      box.classList.add('is-open');
      document.body.style.overflow = 'hidden';
    }
    function close() { box.classList.remove('is-open'); document.body.style.overflow = ''; }
    thumbs.forEach(function (t) { t.addEventListener('click', function () { open(t); }); });
    box.addEventListener('click', function (e) {
      if (e.target === box || e.target.classList.contains('lightbox__close')) close();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  }

  /* ---- consulting form ---- */
  function initForm() {
    var form = document.querySelector('[data-consult-form]');
    if (!form) return;
    var steps = Array.prototype.slice.call(form.querySelectorAll('[data-step]'));
    var dots = Array.prototype.slice.call(document.querySelectorAll('[data-step-dot]'));
    var done = form.querySelector('[data-consult-done]');
    var prevBtn = form.querySelector('[data-prev]');
    var nextBtn = form.querySelector('[data-next]');
    var submitBtn = form.querySelector('[type="submit"]');
    var cur = 0;
    function show(i) {
      cur = Math.max(0, Math.min(steps.length - 1, i));
      steps.forEach(function (s, n) { s.hidden = n !== cur; });
      dots.forEach(function (d, n) {
        d.classList.toggle('is-active', n === cur);
        d.classList.toggle('is-done', n < cur);
      });
      var isLast = cur === steps.length - 1;
      if (prevBtn) prevBtn.style.visibility = cur === 0 ? 'hidden' : 'visible';
      if (nextBtn) { nextBtn.hidden = isLast; nextBtn.style.display = isLast ? 'none' : ''; }
      if (submitBtn) { submitBtn.hidden = !isLast; submitBtn.style.display = isLast ? '' : 'none'; }
    }
    form.querySelectorAll('[data-next]').forEach(function (b) {
      b.addEventListener('click', function () {
        // simple required-field check within current step
        var bad = false;
        steps[cur].querySelectorAll('[required]').forEach(function (f) {
          if (!f.value.trim()) { f.classList.add('is-bad'); bad = true; }
          else f.classList.remove('is-bad');
        });
        if (bad) return;
        show(cur + 1);
      });
    });
    form.querySelectorAll('[data-prev]').forEach(function (b) {
      b.addEventListener('click', function () { show(cur - 1); });
    });
    // budget / type chips
    form.querySelectorAll('[data-chip-group]').forEach(function (group) {
      group.addEventListener('click', function (e) {
        var chip = e.target.closest('.chip');
        if (!chip) return;
        if (group.hasAttribute('data-multi')) {
          chip.classList.toggle('is-on');
        } else {
          group.querySelectorAll('.chip').forEach(function (c) { c.classList.remove('is-on'); });
          chip.classList.add('is-on');
        }
      });
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var bad = false;
      steps[cur].querySelectorAll('[required]').forEach(function (f) {
        if (!f.value.trim()) { f.classList.add('is-bad'); bad = true; }
        else f.classList.remove('is-bad');
      });
      if (bad) return;
      form.querySelector('[data-form-body]').hidden = true;
      if (done) done.hidden = false;
      window.scrollTo({ top: form.getBoundingClientRect().top + window.scrollY - 120, behavior: 'smooth' });
    });
    show(0);
  }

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
      deck.scrollTo({ top: panels[i].offsetTop, behavior: 'smooth' });
    }
    dots.forEach(function (d, i) { d.addEventListener('click', function () { goTo(i); }); });

    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) {
            cur = panels.indexOf(e.target);
            dots.forEach(function (d, n) { d.classList.toggle('is-on', n === cur); });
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
    // 하단 여백 버그: OD 미리보기는 다른 탭으로 가면 Home 패널을 display:none 으로 숨겼다가
    // 돌아오면 같은 크기로 다시 보여준다. 이때 scroll-snap 상태가 풀려 scrollTop 이 패널
    // 경계와 어긋난 채 남아 하단에 여백이 생긴다. 사후 보정은 어긋난 프레임이 먼저 그려져
    // 튕김이 보이므로, 탭 복귀 시 그냥 맨 위(0)로 되돌린다 — 0 은 항상 유효한 패널 경계라
    // 어긋날 여백이 없고, 커버부터 다시 보게 된다.
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && deck.isConnected && deck.scrollTop !== 0) {
        var sb = deck.style.scrollBehavior;
        deck.style.scrollBehavior = 'auto';
        deck.scrollTop = 0;
        deck.style.scrollBehavior = sb;
      }
    });
  }

  /* ---- home 대표작 — 한 섹션 안 좌우 캐러셀 ----
     세로 덱 스냅과 충돌 없이: 가로 스와이프/화살표/←→ 만 캐러셀이 갖고,
     세로 제스처는 preventDefault 하지 않아 그대로 덱으로 통과시킨다. */
  function initWorksCarousel() {
    var panel = document.querySelector('.panel--works');
    if (!panel) return;
    var track = panel.querySelector('[data-works-track]');
    var vp = panel.querySelector('[data-works-viewport]');
    var slides = Array.prototype.slice.call(panel.querySelectorAll('.works__slide'));
    if (!track || !vp || slides.length < 2) return;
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
      if (prev) prev.toggleAttribute('disabled', i <= 0);
      if (next) next.toggleAttribute('disabled', i >= slides.length - 1);
    }
    function go(n) { i = Math.max(0, Math.min(slides.length - 1, n)); paint(); schedule(); }
    if (prev) prev.addEventListener('click', function () { go(i - 1); });
    if (next) next.addEventListener('click', function () { go(i + 1); });

    /* 자동 넘김 — 3초마다 다음 작품으로(끝에서 처음으로 순환).
       화면에 보일 때만 돌고, 호버·터치 중에는 멈춘다. 어떤 조작이든 타이머를 리셋. */
    var AUTO = 3000, timer = null, visible = false, paused = false;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function stopTimer() { if (timer) { clearTimeout(timer); timer = null; } }
    function schedule() {
      stopTimer();
      if (reduce || !visible || paused || slides.length < 2) return;
      timer = setTimeout(function () { go(i + 1 >= slides.length ? 0 : i + 1); }, AUTO);
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (ents) {
        ents.forEach(function (en) {
          visible = en.isIntersecting && en.intersectionRatio >= 0.5;
          visible ? schedule() : stopTimer();
        });
      }, { threshold: [0, 0.5, 1] }).observe(panel);
    } else { visible = true; schedule(); }
    vp.addEventListener('mouseenter', function () { paused = true; stopTimer(); });
    vp.addEventListener('mouseleave', function () { paused = false; schedule(); });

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
    vp.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) return;
      sx = e.touches[0].clientX; sy = e.touches[0].clientY;
      dx = dy = 0; axis = null; dragging = true;
      stopTimer();
    }, { passive: true });
    vp.addEventListener('touchmove', function (e) {
      if (!dragging) return;
      dx = e.touches[0].clientX - sx; dy = e.touches[0].clientY - sy;
      if (!axis && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (axis === 'x') {
        e.preventDefault();
        track.style.transition = 'none';
        track.style.transform = 'translateX(calc(' + (-i * 100) + '% + ' + dx + 'px))';
      }
    }, { passive: false });
    vp.addEventListener('touchend', function () {
      if (!dragging) return;
      dragging = false;
      if (axis === 'x') {
        var th = Math.min(80, vp.clientWidth * 0.12);
        if (dx <= -th) go(i + 1);
        else if (dx >= th) go(i - 1);
        else { paint(); schedule(); }
      } else { schedule(); }
      axis = null;
    });

    paint();
  }

  /* ---- consulting — Typeform형 한 질문씩 흐름 ---- */
  function initTypeform() {
    var root = document.querySelector('[data-tf]');
    if (!root) return;
    var view = root.querySelector('.tf__viewport');
    var track = root.querySelector('[data-tf-track]');
    var qs = Array.prototype.slice.call(track.querySelectorAll('[data-q]'));
    var bar = root.querySelector('[data-tf-bar]');
    var curEl = root.querySelector('[data-tf-cur]');
    var totEl = root.querySelector('[data-tf-total]');
    var content = qs.filter(function (q) { return !q.hasAttribute('data-done') && !q.hasAttribute('data-intro'); });
    if (totEl) totEl.textContent = content.length;
    var i = 0;

    function ph() { return view.clientHeight; }
    function layout() { qs.forEach(function (q) { q.style.height = ph() + 'px'; }); move(); }
    function move() {
      track.style.transform = 'translateY(' + (-i * ph()) + 'px)';
      qs.forEach(function (q, n) { q.classList.toggle('is-active', n === i); });
      var q = qs[i];
      var ci = content.indexOf(q);
      var chrome = ci > -1;
      root.classList.toggle('is-chrome-off', !chrome);
      root.classList.toggle('is-done', q.hasAttribute('data-done'));
      if (chrome) {
        if (curEl) curEl.textContent = ci + 1;
        if (bar) bar.style.width = (content.length > 1 ? (ci / (content.length - 1) * 100) : 100) + '%';
      } else if (q.hasAttribute('data-done') && bar) { bar.style.width = '100%'; }
      var inp = q.querySelector('input, textarea');
      if (inp) setTimeout(function () { try { inp.focus(); } catch (_) {} }, 440);
    }
    function warn(q, on) {
      var w = q.querySelector('[data-warn]');
      if (!w) return;
      if (on) { w.hidden = false; requestAnimationFrame(function () { w.classList.add('is-in'); }); }
      else { w.classList.remove('is-in'); w.hidden = true; }
    }
    function flag(q, inp, showWarn) {
      q.classList.add('shake');
      if (inp) inp.classList.add('is-bad');
      setTimeout(function () { q.classList.remove('shake'); }, 460);
      if (showWarn) warn(q, true);
    }
    function validPhone(v) {
      return /^01[016789]-\d{3,4}-\d{4}$/.test(v)                          // 휴대폰
        || /^02-\d{3,4}-\d{4}$/.test(v)                                    // 서울
        || /^0(3[1-3]|4[1-4]|5[1-5]|6[1-4]|70)-\d{3,4}-\d{4}$/.test(v);    // 지역 · 인터넷전화
    }
    function validDate(v) {
      var m = v.match(/^(\d{4})\s*\.\s*(\d{2})\s*\.\s*(\d{2})$/);
      if (!m) return false;
      var y = +m[1], mo = +m[2], d = +m[3];
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
      var dt = new Date(y, mo - 1, d);
      if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return false; // 존재하지 않는 날짜 (예: 2.30)
      var today = new Date(); today.setHours(0, 0, 0, 0);
      if (dt < today) return false;                                        // 과거 날짜
      var max = new Date(today.getFullYear() + 5, today.getMonth(), today.getDate());
      if (dt > max) return false;                                          // 5년 이후 — 비현실적
      return true;
    }
    function valid(q) {
      var t = q.getAttribute('data-type');
      var required = q.hasAttribute('data-required');
      if (t === 'single' || t === 'multi') { return q.querySelectorAll('.tf__opt.is-on').length > 0 || (required ? (flag(q), false) : true); }
      var inp = q.querySelector('input, textarea');
      if (!inp) return true;
      var v = inp.value.trim();
      if (!v) { if (!required) { inp.classList.remove('is-bad'); warn(q, false); return true; } flag(q, inp); return false; }
      if (t === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { flag(q, inp, true); return false; }
      if (t === 'tel' && !validPhone(v)) { flag(q, inp, true); return false; }
      if (t === 'date' && !validDate(v)) { flag(q, inp, true); return false; }
      inp.classList.remove('is-bad');
      warn(q, false);
      return true;
    }
    /* ---- 제출 (Notion 저장) ---- */
    var loadingEl = root.querySelector('[data-tf-loading]');
    var submitting = false;
    function setLoading(on) {
      if (!loadingEl) return;
      loadingEl.classList.toggle('is-on', on);
      loadingEl.setAttribute('aria-hidden', on ? 'false' : 'true');
    }
    // 파일 → base64 문자열(data URL 접두어 제거). 실패 시 빈 문자열.
    function readFileB64(file) {
      return new Promise(function (resolve) {
        var reader = new FileReader();
        reader.onload = function () {
          var res = String(reader.result || '');
          var comma = res.indexOf(',');
          resolve(comma >= 0 ? res.slice(comma + 1) : res);
        };
        reader.onerror = function () { resolve(''); };
        reader.readAsDataURL(file);
      });
    }
    var MAX_FILE = 3 * 1024 * 1024; // 3MB — 서버리스 본문 한도(4.5MB) 안전선
    // 폼 답변을 data-field 기준으로 수집 → /api/consult 페이로드 (파일은 base64로 첨부).
    // 파일 읽기가 비동기라 Promise 를 반환한다.
    function gather() {
      var out = {};
      var fileTask = null;
      qs.forEach(function (q) {
        var f = q.getAttribute('data-field');
        if (!f) return;
        var t = q.getAttribute('data-type');
        if (f === 'consent') { out.consent = !!q.querySelector('.tf__opt.is-on'); return; }
        if (f === 'area') { // 숫자 + 단위(평/㎡) 결합
          var num = q.querySelector('.tf__input--num');
          var unit = q.querySelector('.tf__unit');
          var nv = num ? num.value.trim() : '';
          out.area = nv ? (nv + (unit ? unit.value : '')) : '';
          return;
        }
        if (t === 'single' || t === 'multi') {
          var ons = Array.prototype.slice.call(q.querySelectorAll('.tf__opt.is-on'));
          out[f] = ons.map(function (o) { return o.textContent.trim(); }).join(', ');
          return;
        }
        if (t === 'file') {
          var fi = q.querySelector('input[type=file]');
          if (fi && fi.files && fi.files.length) {
            var file = fi.files[0];
            out[f] = file.name; // 파일명(알림·백업용)
            if (file.size > MAX_FILE) {
              out.attachmentOversize = true; // 용량 초과 → 업로드 생략, 제출 단계에서 안내
            } else {
              fileTask = readFileB64(file).then(function (b64) {
                out.attachmentData = b64;           // 실제 바이트(base64)
                out.attachmentType = file.type || ''; // MIME
              });
            }
          } else { out[f] = ''; }
          return;
        }
        var inp = q.querySelector('input, textarea');
        out[f] = inp ? inp.value.trim() : '';
      });
      return Promise.resolve(fileTask).then(function () { return out; });
    }
    function doneIndex() {
      for (var k = 0; k < qs.length; k++) { if (qs[k].hasAttribute('data-done')) return k; }
      return qs.length - 1;
    }
    function showSubmitError(q, msg) {
      var e = q.querySelector('[data-submit-error]');
      if (!e) return;
      if (e._defaultHtml == null) e._defaultHtml = e.innerHTML; // 기본 문구 1회 보관
      if (msg) e.textContent = msg; else e.innerHTML = e._defaultHtml;
      e.hidden = false;
      e.classList.remove('is-in');
      void e.offsetWidth; // 리플로우 → 전환 재생
      e.classList.add('is-in');
    }
    function doSubmit(q) {
      if (submitting) return;
      var e = q.querySelector('[data-submit-error]');
      if (e) { e.hidden = true; e.classList.remove('is-in'); }
      submitting = true;
      setLoading(true);
      gather().then(function (payload) {
        if (payload.attachmentOversize) {
          submitting = false; setLoading(false);
          showSubmitError(q, '첨부 파일은 3MB 이하만 가능합니다. 파일을 줄이거나 빼고 다시 제출해 주세요.');
          return null;
        }
        return fetch('/api/consult', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        })
          .then(function (r) {
            return r.json().then(function (j) { return { ok: r.ok, j: j }; },
                                 function () { return { ok: r.ok, j: {} }; });
          })
          .then(function (res) {
            if (!res.ok || !res.j || !res.j.ok) throw new Error((res.j && res.j.message) || 'submit_failed');
            submitting = false; setLoading(false);
            i = doneIndex(); move();
          });
      })
        .catch(function () {
          submitting = false; setLoading(false);
          showSubmitError(q);
        });
    }

    function next() {
      var q = qs[i];
      if (!valid(q)) return;
      if (q.hasAttribute('data-submit-step')) { doSubmit(q); return; } // 마지막: 제출
      if (i < qs.length - 1) { i++; move(); }
    }
    function prev() { if (i > 0) { i--; move(); } }

    track.querySelectorAll('[data-chip-group]').forEach(function (group) {
      var multi = group.hasAttribute('data-multi');
      group.addEventListener('click', function (e) {
        var opt = e.target.closest('.tf__opt');
        if (!opt) return;
        if (multi) { opt.classList.toggle('is-on'); }
        else {
          group.querySelectorAll('.tf__opt').forEach(function (c) { c.classList.remove('is-on'); });
          opt.classList.add('is-on');
          var q = opt.closest('[data-q]');
          setTimeout(function () { if (qs.indexOf(q) === i) next(); }, 300);
        }
      });
    });
    track.querySelectorAll('[data-ok]').forEach(function (b) { b.addEventListener('click', next); });

    // 선택 항목: 비어 있으면 '건너뛰기', 입력하면 '확인'으로 CTA 라벨 전환
    track.querySelectorAll('[data-ok][data-optional]').forEach(function (b) {
      var q = b.closest('[data-q]');
      var inp = q && q.querySelector('input, textarea');
      var lab = b.querySelector('[data-ok-label]');
      if (!inp || !lab) return;
      function sync() {
        var filled = inp.type === 'file' ? (inp.files && inp.files.length) : inp.value.trim();
        lab.textContent = filled ? '확인' : '건너뛰기';
      }
      inp.addEventListener('input', sync);
      inp.addEventListener('change', sync);
      sync();
    });
    var up = root.querySelector('[data-tf-up]');
    var dn = root.querySelector('[data-tf-down]');
    if (up) up.addEventListener('click', prev);
    if (dn) dn.addEventListener('click', next);

    document.addEventListener('keydown', function (e) {
      if (!root.isConnected) return;
      var inTa = e.target && e.target.tagName === 'TEXTAREA';
      if (e.key === 'Enter') { if (inTa && e.shiftKey) return; e.preventDefault(); next(); }
      else if (e.key === 'ArrowDown' || e.key === 'PageDown') { if (inTa) return; e.preventDefault(); next(); }
      else if (e.key === 'ArrowUp' || e.key === 'PageUp') { if (inTa) return; e.preventDefault(); prev(); }
      else if (/^[a-jA-J]$/.test(e.key)) {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        var opts = qs[i].querySelectorAll('.tf__opt');
        var idx = 'abcdefghij'.indexOf(e.key.toLowerCase());
        if (idx > -1 && opts[idx]) opts[idx].click();
      }
    });

    // ---- 마우스 휠 / 터치 스와이프로 이전·다음 ----
    function blocked() { return submitting || qs[i].hasAttribute('data-done'); }
    function scrollable(el) {
      if (!el) return false;
      var oy = getComputedStyle(el).overflowY;
      return (oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 2;
    }
    // dir>0: 다음(아래) / dir<0: 이전(위). 내부 스크롤 여지가 있으면 그쪽을 먼저 쓰게 false.
    function atEdge(el, dir) {
      if (!scrollable(el)) return true;
      return dir > 0 ? (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) : (el.scrollTop <= 2);
    }
    var wheelLock = false, wheelIdle = null;
    root.addEventListener('wheel', function (e) {
      if (blocked() || Math.abs(e.deltaY) < 12) return;
      var dir = e.deltaY > 0 ? 1 : -1;
      if (!atEdge(qs[i], dir)) return;             // 패널 안에서 스크롤할 게 남았으면 양보
      e.preventDefault();
      clearTimeout(wheelIdle);
      wheelIdle = setTimeout(function () { wheelLock = false; }, 220); // 스크롤이 멈춰야 다음 단계 허용
      if (wheelLock) return;
      wheelLock = true;
      if (dir > 0) next(); else prev();
    }, { passive: false });

    var swY = null, swScroll = false;
    root.addEventListener('touchstart', function (e) {
      var t = e.changedTouches[0]; swY = t.clientY; swScroll = scrollable(qs[i]);
    }, { passive: true });
    root.addEventListener('touchend', function (e) {
      if (swY === null) return;
      var dy = e.changedTouches[0].clientY - swY; swY = null;
      if (blocked() || Math.abs(dy) < 50) return;
      var dir = dy < 0 ? 1 : -1;                    // 위로 스와이프 = 다음
      if (swScroll && !atEdge(qs[i], dir)) return;
      if (dir > 0) next(); else prev();
    }, { passive: true });

    window.addEventListener('resize', layout);
    layout();
  }

  document.addEventListener('DOMContentLoaded', function () {
    initNav();
    initReveal();
    initFilter();
    initGalleryIndex();
    initLightbox();
    initForm();
    initHomeDeck();
    initWorksCarousel();
    initTypeform();
  });
})();
