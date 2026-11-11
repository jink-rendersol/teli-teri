(function () {
  var opt = window.TTUtils.imageUrl;
  var esc = window.TTUtils.escapeHtml;
  function mapShots(raw) {
    return (raw || []).filter(function (shot) { return shot && typeof shot.src === 'string' && shot.src.trim(); }).map(function (shot) { return { src: shot.src, label: shot.label || '', note: shot.note || '' }; });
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
    var motion = window.TTMotion;
    var listEl = root.querySelector('[data-vw-list]');
    var plateEl = root.querySelector('[data-vw-plate]');
    var titleEl = root.querySelector('[data-vw-title]');
    var metaEl = root.querySelector('[data-vw-meta]');
    var noteEl = root.querySelector('[data-vw-note]');
    var stageEl = root.querySelector('[data-vw-stage]');
    var zoomEl = root.querySelector('[data-vw-zoom]');
    var imgEl = root.querySelector('[data-vw-img]');
    var prevEl = root.querySelector('[data-vw-prev]');
    var nextEl = root.querySelector('[data-vw-next]');
    var stripEl = root.querySelector('[data-vw-strip]');
    var dotsEl = root.querySelector('[data-vw-dots]');
    var hintEl = root.querySelector('[data-vw-hint]');
    var shotEl = root.querySelector('[data-vw-shot]');
    var ofEl = root.querySelector('.vw-stage__count .of');
    var statusEl = root.querySelector('[data-vw-status]');
    var messageEl = root.querySelector('[data-vw-message]');
    var retryEl = root.querySelector('[data-vw-retry]');
    var lb = document.querySelector('[data-vw-lb]');
    var lbImg = lb.querySelector('img');
    var closeEl = lb.querySelector('.vw-lb__x');
    var curP = -1, curS = 0, wantedP = 0, wantedS = 0, revision = 0;
    var loadTimer, activeAnimations = [], previousImage;
    var imageCache = new Map();
    var drag = null, suppressClickUntil = 0;
    var modalOrigin, modalOverflow, modalRevision = 0, closing = false, modalAnimations = [];
    var isolated = [];

    function pad(n) { return ('0' + n).slice(-2); }
    function animate(el, frames, duration) {
      var animation = motion.animate(el, frames, { duration: duration, easing: 'cubic-bezier(.16,1,.3,1)' });
      if (animation) activeAnimations.push(animation);
      if (animation) animation.finished.then(function () {
        activeAnimations = activeAnimations.filter(function (item) { return item !== animation; });
      }, function () {});
      return animation;
    }
    function cancelTransition() {
      activeAnimations.forEach(function (animation) { animation.cancel(); });
      activeAnimations = [];
      if (previousImage) { previousImage.remove(); previousImage = null; }
      imgEl.style.transform = '';
    }
    function status(message, retry) {
      messageEl.textContent = message;
      retryEl.hidden = !retry;
      statusEl.hidden = !message;
    }
    function finishLoading() {
      clearTimeout(loadTimer);
      stageEl.setAttribute('aria-busy', 'false');
      status('', false);
    }
    function beginLoading() {
      clearTimeout(loadTimer);
      stageEl.setAttribute('aria-busy', 'true');
      status('', false);
      loadTimer = setTimeout(function () { status('사진을 불러오는 중입니다.', false); }, 180);
    }

    // Keep a decoded photograph on the wall until its replacement is ready.
    function loadAsset(url) {
      return new Promise(function (resolve, reject) {
        var image = new Image();
        var timeout = setTimeout(function () { done(new Error('image timeout')); }, 8000);
        function done(error) {
          clearTimeout(timeout); image.onload = null; image.onerror = null;
          if (error) reject(error); else resolve(image);
        }
        image.decoding = 'async';
        image.onerror = function () { done(new Error('image unavailable')); };
        image.onload = function () {
          var decoded = image.decode ? image.decode() : Promise.resolve();
          decoded.then(function () { done(); }, function () {
            done(image.naturalWidth ? null : new Error('image decode failed'));
          });
        };
        image.src = url;
      });
    }
    function prepareImage(src, width) {
      var url = opt(src, width || 1600);
      if (imageCache.has(url)) return imageCache.get(url);
      var ready = loadAsset(url).catch(function (error) {
        if (url !== src) return loadAsset(src);
        throw error;
      }).catch(function (error) { imageCache.delete(url); throw error; });
      imageCache.set(url, ready);
      if (imageCache.size > 10) imageCache.delete(imageCache.keys().next().value);
      return ready;
    }
    function preloadAround(p) {
      if (p.shots.length < 2) return;
      [1, -1].forEach(function (d) {
        var shot = p.shots[(curS + d + p.shots.length) % p.shots.length];
        prepareImage(shot.src).catch(function () {});
      });
    }
    function thumbnailFallback(image, original) {
      image.onerror = function () {
        image.onerror = null;
        if (image.src !== new URL(original, location.href).href) image.src = original;
      };
    }
    function renderList() {
      PROJECTS.forEach(function (p, index) {
        var li = document.createElement('li');
        var button = document.createElement('button');
        button.className = 'vw-proj'; button.type = 'button';
        button.innerHTML = '<span class="vw-proj__no">' + esc(p.no) + '</span><span class="vw-proj__b"><span class="vw-proj__t">' + esc(p.title) + '</span></span>';
        button.addEventListener('click', function () { selectProject(index); });
        li.appendChild(button); listEl.appendChild(li);
      });
    }
    function renderStrip(p) {
      stripEl.replaceChildren(); dotsEl.replaceChildren();
      p.shots.forEach(function (shot, index) {
        var button = document.createElement('button');
        button.className = 'vw-thumb'; button.type = 'button';
        button.setAttribute('aria-label', p.title + ' — ' + (index + 1) + '번째 사진' + (shot.note ? ': ' + shot.note : ''));
        var image = document.createElement('img');
        image.alt = ''; image.loading = 'lazy';
        thumbnailFallback(image, shot.src); image.src = opt(shot.src, 384);
        button.appendChild(image);
        button.addEventListener('click', function () { selectShot(index); });
        stripEl.appendChild(button);
        var dot = document.createElement('button');
        dot.type = 'button'; dot.setAttribute('aria-label', (index + 1) + '번째 사진');
        dot.addEventListener('click', function () { selectShot(index); });
        dotsEl.appendChild(dot);
      });
    }
    function paintInformation(p) {
      plateEl.textContent = 'Pl. ' + p.no + ' — ' + p.catLabel;
      titleEl.textContent = p.title;
      metaEl.textContent = [p.meta, p.loc].filter(Boolean).join(' · ');
      var shot = p.shots[curS];
      noteEl.textContent = shot.note || ''; noteEl.hidden = !noteEl.textContent.trim();
      shotEl.textContent = pad(curS + 1); ofEl.textContent = '/ ' + pad(p.shots.length);
      zoomEl.setAttribute('aria-label', p.title + ' — ' + (curS + 1) + '번째 사진 확대 보기');
      [stripEl, dotsEl].forEach(function (container) {
        Array.prototype.forEach.call(container.children, function (button, index) {
          button.classList.toggle('is-on', index === curS);
          if (index === curS) button.setAttribute('aria-current', 'true'); else button.removeAttribute('aria-current');
        });
      });
      Array.prototype.forEach.call(listEl.querySelectorAll('button'), function (button, index) {
        button.classList.toggle('is-current', index === curP);
        if (index === curP) button.setAttribute('aria-current', 'true'); else button.removeAttribute('aria-current');
      });
      prevEl.disabled = nextEl.disabled = p.shots.length < 2;
      zoomEl.disabled = false;
      var item = listEl.children[curP];
      if (item && listEl.scrollWidth > listEl.clientWidth + 4) {
        var target = item.offsetLeft - listEl.offsetLeft - (listEl.clientWidth - item.offsetWidth) / 2;
        listEl.scrollTo({ left: Math.max(0, target), behavior: motion.scrollBehavior() });
      }
    }
    function commit(projectIndex, shotIndex, image, swipeDirection) {
      cancelTransition();
      var hadPhoto = curP >= 0 && imgEl.naturalWidth > 0;
      if (hadPhoto) {
        var bounds = imgEl.getBoundingClientRect(), parent = zoomEl.getBoundingClientRect();
        previousImage = imgEl.cloneNode(false);
        previousImage.removeAttribute('data-vw-img'); previousImage.alt = '';
        previousImage.setAttribute('aria-hidden', 'true'); previousImage.className = 'vw-stage__previous';
        Object.assign(previousImage.style, { width: bounds.width + 'px', height: bounds.height + 'px',
          left: (bounds.left - parent.left) + 'px', top: (bounds.top - parent.top) + 'px' });
        zoomEl.appendChild(previousImage);
      }
      var projectChanged = curP !== projectIndex;
      curP = projectIndex; curS = shotIndex;
      var p = PROJECTS[curP];
      imgEl.src = image.src;
      imgEl.alt = p.title + (p.shots[curS].note ? ' — ' + p.shots[curS].note : '');
      if (projectChanged) renderStrip(p);
      paintInformation(p); finishLoading();
      if (hadPhoto) {
        var distance = swipeDirection && !motion.reduced() ? swipeDirection * 48 : 0;
        var old = previousImage;
        var outgoing = animate(old, [{ opacity: 1, transform: 'translateX(0)' }, { opacity: 0, transform: 'translateX(' + (-distance) + 'px)' }], 260);
        animate(imgEl, [{ opacity: 0, transform: 'translateX(' + distance + 'px)' }, { opacity: 1, transform: 'translateX(0)' }], 260);
        animate(noteEl, [{ opacity: 0.3 }, { opacity: 1 }], 180);
        if (projectChanged) animate(root.querySelector('.vw-cap__l'), [{ opacity: 0.4 }, { opacity: 1 }], 180);
        function removeOld() { old.remove(); if (previousImage === old) previousImage = null; }
        if (outgoing) outgoing.finished.then(removeOld, removeOld); else removeOld();
      }
      preloadAround(p);
    }
    function ensureShots(p) {
      if (!progressive || p._loaded) return Promise.resolve(p);
      if (p._promise) return p._promise;
      var controller = new AbortController();
      var timeout = setTimeout(function () { controller.abort(); }, 8000);
      p._promise = fetch('/api/gallery?project=' + encodeURIComponent(p.id), {
        headers: { Accept: 'application/json' }, signal: controller.signal
      }).then(function (r) { if (!r.ok) throw new Error('project unavailable'); return r.json(); })
        .then(function (data) {
          p.shots = mapShots(data && data.shots);
          if (!p.shots.length) throw new Error('empty project');
          p._loaded = true; return p;
        }).finally(function () { clearTimeout(timeout); p._promise = null; });
      return p._promise;
    }
    function requestSelection(projectIndex, shotIndex, swipeDirection) {
      var token = ++revision;
      wantedP = projectIndex; wantedS = shotIndex;
      beginLoading();
      ensureShots(PROJECTS[projectIndex]).then(function (p) {
        if (token !== revision) return;
        var index = ((shotIndex % p.shots.length) + p.shots.length) % p.shots.length;
        return prepareImage(p.shots[index].src).then(function (image) {
          if (token !== revision) return;
          wantedS = index;
          commit(projectIndex, index, image, swipeDirection);
        });
      }).catch(function () {
        if (token !== revision) return;
        finishLoading();
        status('사진을 불러오지 못했습니다. 다시 시도해 주세요.', true);
      });
    }
    function selectProject(index) {
      if (index === curP && wantedP === curP && stageEl.getAttribute('aria-busy') !== 'true') return;
      requestSelection(index, 0);
    }
    function selectShot(index, direction, fromSwipe) {
      if (curP < 0) return;
      if (wantedP === curP && wantedS === index && stageEl.getAttribute('aria-busy') !== 'true') return;
      requestSelection(curP, index, fromSwipe ? direction : 0);
    }
    function step(direction, fromSwipe) {
      if (curP < 0 || PROJECTS[curP].shots.length < 2) return;
      var base = wantedP === curP ? wantedS : curS;
      selectShot((base + direction + PROJECTS[curP].shots.length) % PROJECTS[curP].shots.length, direction, fromSwipe);
    }
    prevEl.disabled = nextEl.disabled = true;
    prevEl.addEventListener('click', function () { step(-1); });
    nextEl.addEventListener('click', function () { step(1); });
    retryEl.addEventListener('click', function () { requestSelection(wantedP, wantedS); });

    // Touch uses its own identifier-based stream; pointer capture is reserved for
    // mouse/pen so a browser's native touch cancellation cannot swallow a swipe.
    function settleDrag() {
      var transform = imgEl.style.transform;
      if (!transform) return;
      imgEl.style.transform = '';
      animate(imgEl, [{ transform: transform }, { transform: 'translateX(0)' }], 180);
    }
    function cancelDrag() {
      if (!drag) return;
      if (drag.axis === 'x') suppressClickUntil = performance.now() + 400;
      var previous = drag; drag = null;
      stageEl.classList.remove('is-dragging');
      if (previous.kind === 'pointer' && stageEl.hasPointerCapture(previous.id)) stageEl.releasePointerCapture(previous.id);
      settleDrag();
    }
    function canDrag(target) {
      return curP >= 0 && !lb.open && !target.closest('.vw-arrow, [data-vw-retry]');
    }
    function beginDrag(kind, id, x, y) {
      cancelTransition();
      drag = { kind: kind, id: id, x: x, y: y, dx: 0, axis: null, started: performance.now() };
    }
    function moveDrag(x, y, event) {
      drag.dx = x - drag.x;
      var dy = y - drag.y;
      if (!drag.axis && Math.max(Math.abs(drag.dx), Math.abs(dy)) > 10) {
        if (Math.abs(drag.dx) > Math.abs(dy) * 1.2) drag.axis = 'x';
        else if (Math.abs(dy) > Math.abs(drag.dx) * 1.2) drag.axis = 'y';
        if (drag.axis === 'x') {
          if (drag.kind === 'pointer') stageEl.setPointerCapture(drag.id);
          stageEl.classList.add('is-dragging');
        }
      }
      if (drag.axis === 'x') {
        if (event.cancelable) event.preventDefault();
        if (!motion.reduced()) imgEl.style.transform = 'translateX(' + Math.max(-100, Math.min(100, drag.dx * 0.55)) + 'px)';
      }
    }
    function finishDrag(x) {
      drag.dx = x - drag.x;
      var completed = drag; cancelDrag();
      if (completed.axis !== 'x') return;
      var distance = Math.abs(completed.dx);
      var flick = distance >= 24 && distance / Math.max(1, performance.now() - completed.started) >= 0.35;
      if (distance >= Math.min(56, stageEl.clientWidth * 0.12) || flick) {
        step(completed.dx < 0 ? 1 : -1, true);
        hintEl.classList.add('is-hidden');
      }
    }
    stageEl.addEventListener('pointerdown', function (event) {
      if (event.pointerType === 'touch') return;
      if (drag) { cancelDrag(); return; }
      if (!event.isPrimary || event.button !== 0 || !canDrag(event.target)) return;
      beginDrag('pointer', event.pointerId, event.clientX, event.clientY);
    });
    stageEl.addEventListener('pointermove', function (event) {
      if (!drag || drag.kind !== 'pointer' || drag.id !== event.pointerId) return;
      moveDrag(event.clientX, event.clientY, event);
    }, { passive: false });
    stageEl.addEventListener('pointerup', function (event) {
      if (drag && drag.kind === 'pointer' && drag.id === event.pointerId) finishDrag(event.clientX);
    });
    function cancelPointer(event) {
      if (drag && drag.kind === 'pointer' && drag.id === event.pointerId) cancelDrag();
    }
    stageEl.addEventListener('pointercancel', cancelPointer);
    stageEl.addEventListener('lostpointercapture', cancelPointer);
    stageEl.addEventListener('touchstart', function (event) {
      if (event.touches.length !== 1 || drag) { cancelDrag(); return; }
      if (!canDrag(event.target)) return;
      var touch = event.touches[0];
      beginDrag('touch', touch.identifier, touch.clientX, touch.clientY);
    }, { passive: true });
    function trackedTouch(list) {
      for (var index = 0; index < list.length; index++) if (list[index].identifier === drag.id) return list[index];
      return null;
    }
    stageEl.addEventListener('touchmove', function (event) {
      if (!drag || drag.kind !== 'touch') return;
      if (event.touches.length !== 1) { cancelDrag(); return; }
      var touch = trackedTouch(event.touches);
      if (touch) moveDrag(touch.clientX, touch.clientY, event);
    }, { passive: false });
    stageEl.addEventListener('touchend', function (event) {
      if (!drag || drag.kind !== 'touch') return;
      var touch = trackedTouch(event.changedTouches);
      if (touch) finishDrag(touch.clientX);
    }, { passive: true });
    stageEl.addEventListener('touchcancel', function () { if (drag && drag.kind === 'touch') cancelDrag(); }, { passive: true });
    stageEl.addEventListener('dragstart', function (event) { event.preventDefault(); });
    // Trackpads emit horizontal wheel events, not touch/pointer swipes.
    var wheelDistance = 0, wheelLocked = false, wheelIdle;
    stageEl.addEventListener('wheel', function (event) {
      if (lb.open || curP < 0 || Math.abs(event.deltaX) < 1 || Math.abs(event.deltaX) <= Math.abs(event.deltaY) * 1.1) return;
      event.preventDefault();
      clearTimeout(wheelIdle);
      wheelIdle = setTimeout(function () { wheelDistance = 0; wheelLocked = false; }, 180);
      if (wheelLocked) return;
      var multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stageEl.clientWidth : 1;
      wheelDistance += event.deltaX * multiplier;
      if (Math.abs(wheelDistance) >= 48) {
        wheelLocked = true;
        cancelDrag(); step(wheelDistance > 0 ? 1 : -1, true);
        hintEl.classList.add('is-hidden');
      }
    }, { passive: false });
    window.addEventListener('blur', cancelDrag);
    document.addEventListener('visibilitychange', function () { if (document.hidden) cancelDrag(); });

    // A native dialog supplies modal focus isolation; preserve the originating button.
    function modalFrames(opening) {
      var source = imgEl.getBoundingClientRect(), target = lbImg.getBoundingClientRect();
      var transform = 'translate(' + (source.left + source.width / 2 - target.left - target.width / 2) + 'px,' +
        (source.top + source.height / 2 - target.top - target.height / 2) + 'px) scale(' +
        (target.width ? source.width / target.width : 1) + ',' + (target.height ? source.height / target.height : 1) + ')';
      var frames = [{ transform: transform }, { transform: 'translate(0,0) scale(1)' }];
      return opening ? frames : frames.reverse();
    }
    function restoreModal() {
      modalAnimations.forEach(function (animation) { if (animation) animation.cancel(); });
      modalAnimations = [];
      isolated.forEach(function (entry) { entry.element.inert = entry.inert; }); isolated = [];
      document.body.style.overflow = modalOverflow || '';
      if (modalOrigin && modalOrigin.isConnected) modalOrigin.focus({ preventScroll: true });
      closing = false;
    }
    function closeModal() {
      if (!lb.open || closing) return;
      closing = true; ++modalRevision;
      var current = getComputedStyle(lbImg).transform, opacity = getComputedStyle(lb).opacity;
      var destination = modalFrames(false)[1];
      modalAnimations.forEach(function (animation) { if (animation) animation.cancel(); });
      var transform = motion.animate(lbImg, [{ transform: current }, destination], { duration: 180, easing: 'cubic-bezier(.4,0,1,1)' });
      var fade = motion.animate(lb, [{ opacity: opacity }, { opacity: 0 }], { duration: 180, easing: 'ease-out' });
      modalAnimations = [transform, fade];
      function finish() { if (lb.open) lb.close(); }
      if (fade) fade.finished.then(finish, finish); else finish();
    }
    zoomEl.addEventListener('click', function (event) {
      if (performance.now() < suppressClickUntil) { event.preventDefault(); return; }
      if (curP < 0 || lb.open) return;
      cancelDrag(); cancelTransition();
      modalOrigin = document.activeElement; modalOverflow = document.body.style.overflow;
      lbImg.src = imgEl.src; lbImg.alt = imgEl.alt;
      lb.setAttribute('aria-label', PROJECTS[curP].title + ' — 사진 확대 보기');
      lb.showModal(); document.body.style.overflow = 'hidden';
      document.querySelectorAll('body > header, body > main').forEach(function (element) {
        isolated.push({ element: element, inert: element.inert }); element.inert = true;
      });
      closeEl.focus({ preventScroll: true });
      var backdrop = motion.animate(lb, [{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' });
      var expansion = motion.animate(lbImg, modalFrames(true), { duration: 280, easing: 'cubic-bezier(.16,1,.3,1)' });
      modalAnimations = [backdrop, expansion];
      var token = ++modalRevision, shot = PROJECTS[curP].shots[curS];
      Promise.all([prepareImage(shot.src, 2048), expansion ? expansion.finished.catch(function () {}) : Promise.resolve()])
        .then(function (results) { if (lb.open && token === modalRevision && !closing) lbImg.src = results[0].src; })
        .catch(function () {}); // The decoded stage image remains a usable full-screen fallback.
    });
    closeEl.addEventListener('click', closeModal);
    lb.addEventListener('click', function (event) { if (event.target === lb) closeModal(); });
    lb.addEventListener('cancel', function (event) { event.preventDefault(); closeModal(); });
    lb.addEventListener('close', restoreModal);
    lb.addEventListener('keydown', function (event) {
      if (event.key === 'Tab') { event.preventDefault(); closeEl.focus(); }
    });
    document.addEventListener('keydown', function (event) {
      if (lb.open || event.altKey || event.metaKey || event.ctrlKey) return;
      var target = event.target;
      if (target.closest('input, textarea, select, [contenteditable="true"], header')) return;
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault(); step(event.key === 'ArrowRight' ? 1 : -1);
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        selectProject((wantedP + (event.key === 'ArrowDown' ? 1 : -1) + PROJECTS.length) % PROJECTS.length);
      }
    });
    motion.onChange(function () {
      cancelDrag(); cancelTransition();
      listEl.scrollTo({ left: listEl.scrollLeft, behavior: 'instant' });
    });
    renderList(); requestSelection(0, 0);
    // Fetch metadata lazily, with bounded concurrency; failures remain retryable.
    if (progressive) {
      var index = 1;
      function prefetch() {
        if (index >= PROJECTS.length) return;
        ensureShots(PROJECTS[index++]).catch(function () {}).then(prefetch);
      }
      prefetch(); prefetch();
    }
  }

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
