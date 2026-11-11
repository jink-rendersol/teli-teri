(function () {
  var opt = window.TTUtils.imageUrl;
  var esc = window.TTUtils.escapeHtml;
  function mapShots(raw) {
    return (raw || []).map(function (shot) { return { src: shot.src, label: shot.label || '', note: shot.note || '' }; });
  }
  function showUnavailable(empty) {
    var root = document.querySelector('[data-viewer]');
    root.removeAttribute('data-loading');
    root.setAttribute('data-unavailable', '');
    var box = root.querySelector('.vw-loading');
    box.replaceChildren();
    var message = document.createElement('p');
    message.textContent = empty ? '아직 공개된 프로젝트가 없습니다.' : '프로젝트를 불러오지 못했습니다.';
    box.appendChild(message);
    if (!empty) {
      var retry = document.createElement('button');
      retry.type = 'button'; retry.className = 'btn'; retry.textContent = '다시 불러오기';
      retry.addEventListener('click', start); box.appendChild(retry);
    }
  }

  function boot(PROJECTS, progressive) {
  var root = document.querySelector('[data-viewer]');
  if (!root) return;
  root.removeAttribute('data-loading');
  var progressiveMode = !!progressive;
  if (!progressiveMode) PROJECTS.forEach(function (p) { p._loaded = true; });
  var listEl  = root.querySelector('[data-vw-list]');
  var plateEl = root.querySelector('[data-vw-plate]');
  var titleEl = root.querySelector('[data-vw-title]');
  var metaEl  = root.querySelector('[data-vw-meta]');
  var noteEl  = root.querySelector('[data-vw-note]');
  var stageEl = root.querySelector('[data-vw-stage]');
  var zoomEl  = root.querySelector('[data-vw-zoom]');
  var imgEl   = root.querySelector('[data-vw-img]');
  var prevEl  = root.querySelector('[data-vw-prev]');
  var nextEl  = root.querySelector('[data-vw-next]');
  var stripEl = root.querySelector('[data-vw-strip]');
  var dotsEl  = root.querySelector('[data-vw-dots]');
  var hintEl  = root.querySelector('[data-vw-hint]');
  var shotEl  = root.querySelector('[data-vw-shot]');
  var ofEl    = root.querySelector('.vw-stage__count .of');
  var lb      = document.querySelector('[data-vw-lb]');
  var lbImg   = lb.querySelector('img');

  var curP = 0, curS = 0;

  function pad(n){ return ('0'+n).slice(-2); }

  // 왼쪽 목록 렌더
  function renderList() {
    listEl.innerHTML = '';
    PROJECTS.forEach(function (p, idx) {
      var li = document.createElement('li');
      var b = document.createElement('button');
      b.className = 'vw-proj' + (idx===curP ? ' is-current' : '');
      b.type = 'button';
      b.innerHTML =
        '<span class="vw-proj__no">'+esc(p.no)+'</span>'+
        '<span class="vw-proj__b"><span class="vw-proj__t">'+esc(p.title)+'</span>'+
        '<span class="vw-proj__m">'+esc(p.catLabel)+' · '+esc(p.meta.split(' · ').slice(-2).join(' · '))+'</span></span>';
      b.addEventListener('click', function(){ selectProject(idx, true); });
      li.appendChild(b);
      listEl.appendChild(li);
    });
  }

  // 사진 스트립 렌더
  function renderStrip(p) {
    // count 요소는 유지, 썸네일만 갈아끼움
    Array.prototype.slice.call(stripEl.querySelectorAll('.vw-thumb')).forEach(function(t){ t.remove(); });
    p.shots.forEach(function (sh, k) {
      var b = document.createElement('button');
      b.className = 'vw-thumb' + (k===curS ? ' is-on' : '');
      b.type = 'button';
      var thumb = document.createElement('img');
      thumb.src = opt(sh.src, 384); thumb.alt = ''; thumb.loading = 'lazy';
      setFb(thumb, sh.src);
      b.setAttribute('aria-label', p.title + ' — ' + (k + 1) + '번째 사진' + (sh.note ? ': ' + sh.note : ''));
      b.appendChild(thumb);
      if (sh.label) { var label = document.createElement('span'); label.className = 'vw-thumb__lab'; label.textContent = sh.label; b.appendChild(label); }
      b.addEventListener('click', function(){ selectShot(k); });
      stripEl.appendChild(b);
    });
    // 모바일 도트 — 같은 사진 개수만큼
    if (dotsEl) {
      dotsEl.innerHTML = '';
      p.shots.forEach(function (sh, k) {
        var d = document.createElement('button');
        d.type = 'button';
        d.className = (k===curS ? 'is-on' : '');
        d.setAttribute('aria-label', (k+1)+'번째 사진');
        d.addEventListener('click', function(){ selectShot(k); });
        dotsEl.appendChild(d);
      });
    }
  }

  // 컷마다 따라붙는 한 줄 캡션 — 사진이 바뀔 때마다 떠오르며 들어옴
  function paintNote(p) {
    if (!noteEl) return;
    var sh = p.shots[curS];
    noteEl.classList.remove('is-in');
    noteEl.textContent = (sh && sh.note) || '';
    noteEl.hidden = !noteEl.textContent.trim();
    void noteEl.offsetWidth; // 리플로우 강제 → 전환 재생
    requestAnimationFrame(function(){ noteEl.classList.add('is-in'); });
  }

  function paintShotState(p) {
    if (!p.shots.length) { if (shotEl) shotEl.textContent = '–'; if (ofEl) ofEl.textContent = ''; return; }
    Array.prototype.slice.call(stripEl.querySelectorAll('.vw-thumb')).forEach(function(t,k){
      t.classList.toggle('is-on', k===curS);
    });
    if (dotsEl) Array.prototype.slice.call(dotsEl.children).forEach(function(d,k){
      d.classList.toggle('is-on', k===curS);
    });
    if (shotEl) shotEl.textContent = pad(curS+1);
    if (ofEl) ofEl.textContent = '/ ' + pad(p.shots.length);
  }

  // 가운데 이미지 교체 (부드러운 크로스페이드)
  // 깜빡임 방지: ① 옛 이미지를 opacity 0까지 완전히 페이드아웃한 뒤 교체하고,
  //            ② 새 이미지는 로드가 끝난 뒤에야 0에서부터 페이드인한다.
  // 하이브리드 전환 — 데스크톱(>1024px): 빠른 크로스페이드.
  //                  태블릿·모바일(≤1024px): 진행 방향으로 슬라이드(밀림).
  var fadeT, fadeToken = 0;
  // 최적화 이미지 실패 시 같은 이미지의 원본으로 한 번 재시도한다.
  function setFb(el, orig) {
    var retried = false;
    el.onerror = function () {
      if (!retried && orig) { retried = true; el.src = orig; }
      else { el.onerror = null; el.removeAttribute('src'); el.alt = '사진을 불러오지 못했습니다.'; }
    };
  }
  // 인접 이미지(다음·이전·다다음)를 미리 브라우저 캐시에 올려둠 → 넘길 때 네트워크 대기 없이 즉각.
  function preloadAround(p) {
    var shots = (p && p.shots) || [];
    if (shots.length < 2) return;
    [1, -1, 2].forEach(function (d) {
      var s = shots[((curS + d) % shots.length + shots.length) % shots.length];
      if (s && s.src) { var im = new Image(); im.decoding = 'async'; im.src = opt(s.src, 1600); }
    });
  }
  // iOS Safari: 슬라이드 transform 정착 후 drop-shadow가 다시 안 그려지는 버그 →
  // 필터를 한 프레임 비웠다 복원해 강제 리페인트.
  function repaintShadow() {
    imgEl.style.filter = 'saturate(.92)';
    void imgEl.offsetHeight;
    requestAnimationFrame(function () { imgEl.style.filter = ''; });
  }
  // 이미지 전환 — 겹침·페이드 없이 "얌전한 슬라이드": 프리로드된 새 이미지로 즉시 교체하고
  // 작은 거리(20px)에서 제자리로 부드럽게 미끄러져 들어온다. 단일 이미지라 잔상(겹침)이 없다.
  // 방향 없는 이동(썸네일·첫 표시)은 슬라이드 없이 즉시 교체.
  function showImage(p, instant, dir) {
    var sh = p.shots[curS];
    if (!sh) { imgEl.removeAttribute('src'); imgEl.alt = ''; return; }
    var token = ++fadeToken;
    clearTimeout(fadeT);
    setFb(imgEl, sh.src);
    imgEl.alt = p.title + (sh.note ? ' — ' + sh.note : '');
    var url = opt(sh.src, 1600);
    preloadAround(p);
    imgEl.style.transition = 'none';
    imgEl.src = url;                       // 프리로드돼 있어 즉시 교체(대기 없음)
    if (instant || !dir) { imgEl.style.transform = ''; return; }
    // 작은 오프셋에서 제자리로 슬라이드인
    imgEl.style.transform = 'translate3d(' + (dir > 0 ? 20 : -20) + 'px,0,0)';
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      if (token !== fadeToken) return;
      imgEl.style.transition = 'transform .3s cubic-bezier(.22,.61,.36,1)';
      imgEl.style.transform = 'translate3d(0,0,0)';
      var done = function () {
        imgEl.removeEventListener('transitionend', done);
        imgEl.style.transition = '';
        if (token === fadeToken) repaintShadow();
      };
      imgEl.addEventListener('transitionend', done);
      fadeT = setTimeout(done, 500);       // 안전망
    }); });
  }

  // ── 점진 로딩: 프로젝트별 이미지를 처음 볼 때 가져옴 ──────────────
  function ensureShots(p, cb) {
    if (!progressiveMode || p._loaded || !p.id) { p._loaded = true; if (cb) cb(); return; }
    if (p._loading) { (p._waiters = p._waiters || []).push(cb); return; }
    p._loading = true; p._waiters = cb ? [cb] : [];
    fetch('/api/gallery?project=' + encodeURIComponent(p.id), { headers: { 'Accept': 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
      .then(function (d) { p.shots = mapShots(d && d.shots); })
      .catch(function () { p.shots = []; })
      .then(function () {
        p._loaded = p.shots.length > 0; p._loading = false;
        var w = p._waiters || []; p._waiters = [];
        w.forEach(function (fn) { if (fn) { try { fn(); } catch (e) {} } });
      });
  }
  // 나머지 프로젝트를 백그라운드에서 동시 2개씩 미리 받아둠 → 전환이 즉각적
  function kickPrefetch() {
    if (!progressiveMode) return;
    var idx = 0;
    function pump() {
      while (idx < PROJECTS.length) {
        var p = PROJECTS[idx++];
        if (p.id && !p._loaded && !p._loading) { ensureShots(p, pump); return; }
      }
    }
    pump(); pump();
  }
  function setStageLoading(on) {
    stageEl.classList.toggle('is-loading', on);
    if (on) { imgEl.removeAttribute('src'); imgEl.alt = ''; }
  }
  function clearStrip() {
    Array.prototype.slice.call(stripEl.querySelectorAll('.vw-thumb')).forEach(function (t) { t.remove(); });
    if (dotsEl) dotsEl.innerHTML = '';
    if (shotEl) shotEl.textContent = '–';
    if (ofEl) ofEl.textContent = '';
  }
  function renderShots(p, fromClick, dir) {
    renderStrip(p);
    paintShotState(p);
    paintNote(p);
    showImage(p, !fromClick, dir);
  }

  function selectProject(idx, fromClick, dir) {
    curP = idx; curS = 0;
    var p = PROJECTS[idx];
    plateEl.textContent = 'Pl. ' + p.no + ' — ' + p.catLabel;
    titleEl.textContent = p.title;
    metaEl.innerHTML = esc(p.meta).replace(/ · /g, '<span class="dot">·</span>') +
                       '<span class="dot">·</span>' + esc(p.loc);
    // 현재 표시 갱신
    Array.prototype.slice.call(listEl.querySelectorAll('.vw-proj')).forEach(function(b,k){
      b.classList.toggle('is-current', k===idx);
    });
    scrollIndexTo(idx);
    if (p._loaded) {
      setStageLoading(false);
      renderShots(p, fromClick, dir);
    } else {
      setStageLoading(true);
      clearStrip();
      paintNote(p);
      ensureShots(p, function () {
        if (curP !== idx) return;            // 그새 다른 프로젝트로 이동
        setStageLoading(false);
        renderShots(p, true, undefined);     // 로드 직후엔 instant
      });
    }
  }

  // 상단 인덱스가 가로 스크롤될 때(모바일·태블릿), 현재 프로젝트 칩이
  // 항상 보이도록 컨테이너를 가운데로 맞춰 따라오게 한다.
  // (scrollIntoView 는 미리보기를 깨므로 scrollLeft 만 직접 조정)
  function scrollIndexTo(idx) {
    if (!listEl) return;
    if (listEl.scrollWidth <= listEl.clientWidth + 4) return; // 스크롤 없으면 패스(데스크톱)
    var li = listEl.children[idx];
    if (!li) return;
    var cRect = listEl.getBoundingClientRect();
    var iRect = li.getBoundingClientRect();
    var delta = (iRect.left - cRect.left) - (listEl.clientWidth - iRect.width) / 2;
    var target = listEl.scrollLeft + delta;
    var max = listEl.scrollWidth - listEl.clientWidth;
    target = Math.max(0, Math.min(max, target));
    try { listEl.scrollTo({ left: target, behavior: 'smooth' }); }
    catch (e) { listEl.scrollLeft = target; }
  }

  function selectShot(k, dir) {
    if (k===curS) return;
    if (dir === undefined) dir = (k > curS) ? 1 : -1;  // 썸네일·점 클릭은 위치로 방향 추정
    curS = k;
    var p = PROJECTS[curP];
    paintShotState(p);
    paintNote(p);
    showImage(p, false, dir);
  }

  // ‹ › 화살표 — 사진 넘기기
  function step(d) {
    var p = PROJECTS[curP];
    selectShot((curS + d + p.shots.length) % p.shots.length, d);
  }
  if (prevEl) prevEl.addEventListener('click', function(e){ e.stopPropagation(); step(-1); });
  if (nextEl) nextEl.addEventListener('click', function(e){ e.stopPropagation(); step(1); });

  // 모바일 스와이프 — 사진을 넘기고, 끝에 닿으면 다음/이전 프로젝트로 이어짐
  function stepGlobal(d) {
    var vis = PROJECTS;
    if (!vis.length) return;
    var p = PROJECTS[curP];
    var ns = curS + d;
    if (ns >= 0 && ns < p.shots.length) { selectShot(ns, d); return; }
    var pos = vis.indexOf(p); if (pos < 0) pos = 0;
    pos = (pos + (d > 0 ? 1 : -1) + vis.length) % vis.length;
    var nextIdx = PROJECTS.indexOf(vis[pos]);
    if (d < 0) { // 이전으로 넘어갈 땐 그 프로젝트의 마지막 사진부터
      selectProject(nextIdx, true);
      var lp = PROJECTS[nextIdx];
      selectShot(lp.shots.length - 1, d);
    } else {
      selectProject(nextIdx, true, d);
    }
  }
  var swX = null, swY = null, swept = false;
  stageEl.addEventListener('touchstart', function (e) {
    var t = e.changedTouches[0]; swX = t.clientX; swY = t.clientY;
  }, { passive: true });
  stageEl.addEventListener('touchend', function (e) {
    if (swX === null) return;
    var t = e.changedTouches[0];
    var dx = t.clientX - swX, dy = t.clientY - swY;
    swX = null;
    if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy) * 1.3) return; // 세로 스크롤은 통과
    if (!swept && hintEl) { hintEl.classList.add('is-hidden'); swept = true; }
    stepGlobal(dx < 0 ? 1 : -1);
  }, { passive: true });

  // 라이트박스 — 이미지 영역 클릭에만 (화살표 제외)
  zoomEl.addEventListener('click', function () {
    var csh = PROJECTS[curP].shots[curS];
    // 확대뷰는 2048 최적화본을 사용하고, 실패 시 같은 원본으로 재시도한다.
    setFb(lbImg, csh && csh.src);
    lbImg.src = (csh && csh.src) ? opt(csh.src, 2048) : imgEl.src;
    lbImg.alt = imgEl.alt;
    lb.classList.add('is-open'); document.body.style.overflow='hidden';
  });
  function closeLb(){ lb.classList.remove('is-open'); document.body.style.overflow=''; }
  lb.addEventListener('click', function(e){ if (e.target===lb || e.target.closest('.vw-lb__x')) closeLb(); });

  // 키보드 — ←/→ 사진, ↑/↓ 프로젝트
  document.addEventListener('keydown', function (e) {
    if (lb.classList.contains('is-open')) { if (e.key==='Escape') closeLb(); return; }
    var p = PROJECTS[curP];
    if (e.key==='ArrowRight') { e.preventDefault(); selectShot((curS+1) % p.shots.length, 1); }
    else if (e.key==='ArrowLeft') { e.preventDefault(); selectShot((curS-1+p.shots.length) % p.shots.length, -1); }
    else if (e.key==='ArrowDown' || e.key==='ArrowUp') {
      var vis = PROJECTS;
      if (!vis.length) return;
      var pos = vis.indexOf(p);
      pos = (e.key==='ArrowDown') ? (pos+1)%vis.length : (pos-1+vis.length)%vis.length;
      e.preventDefault();
      selectProject(PROJECTS.indexOf(vis[pos]), true);
    }
  });

  // init
  renderList();
  selectProject(0, true);
  kickPrefetch();          // 나머지 프로젝트 이미지 백그라운드 프리페치
  } // ── boot() 끝

  // ---- 1단계: 목록만 빠르게 받아 뷰어를 즉시 띄우고, 이미지는 프로젝트별로 점진 로딩 ----
  function mapMeta(apiProjects) {
    return apiProjects.map(function (p, i) {
      return {
        id: p.id,
        no: p.no || ('0' + (i + 1)).slice(-2),
        cat: p.cat || 'all',
        catLabel: p.catLabel || '',
        title: p.title || '',
        meta: p.meta || '',
        loc: p.loc || '',
        shots: [],
        _loaded: false,
      };
    }).filter(function (p) { return p.title; });
  }
  // 전체 데이터(이미지 포함)를 뷰어 프로젝트로 — 점진 로딩 없이 바로 사용.
  // 공통 이미지 모델로 변환한다.
  function mapFull(apiProjects) {
    return apiProjects.map(function (p, i) {
      return {
        id: p.id,
        no: p.no || ('0' + (i + 1)).slice(-2),
        cat: p.cat || 'all',
        catLabel: p.catLabel || '',
        title: p.title || '',
        meta: p.meta || '',
        loc: p.loc || '',
        shots: mapShots(p.shots),
        _loaded: true,
      };
    }).filter(function (p) { return p.title && p.shots.length; });
  }
  function start() {
    var root = document.querySelector('[data-viewer]');
    root.removeAttribute('data-unavailable'); root.setAttribute('data-loading', '');
    root.querySelector('.vw-loading').textContent = '불러오는 중';
    var TT = window.__TT_DATA__ && window.__TT_DATA__.gallery;
    if (TT && Array.isArray(TT.projects)) {
      var full = mapFull(TT.projects);
      if (full.length) boot(full, false); else showUnavailable(true);
      return;
    }
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, 8000);
    fetch('/api/gallery?meta=1', { headers: { 'Accept': 'application/json' }, signal: controller.signal })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
      .then(function (d) {
        var projects = mapMeta(d.projects || []);
        if (projects.length) boot(projects, true); else showUnavailable(true);
      })
      .catch(function () { showUnavailable(false); })
      .finally(function () { clearTimeout(timeout); });
  }
  start();
})();
