/* Consulting: question navigation, validation and submission. */
(function () {
  'use strict';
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
    function layout() { qs.forEach(function (q) { q.style.height = ph() + 'px'; }); move(false); }
    var focusTimer;
    qs.forEach(function (q, n) {
      var title = q.querySelector('.tf__qtitle');
      if (!title) return;
      title.id = 'question-' + n;
      title.tabIndex = -1;
      q.querySelectorAll('input, textarea, select').forEach(function (input) { input.setAttribute('aria-labelledby', title.id); });
      q.querySelectorAll('.tf__opt').forEach(function (option) { option.setAttribute('aria-pressed', option.classList.contains('is-on') ? 'true' : 'false'); });
    });
    function move(shouldFocus) {
      clearTimeout(choiceTimer);
      track.style.transform = 'translateY(' + (-i * ph()) + 'px)';
      qs.forEach(function (q, n) { q.classList.toggle('is-active', n === i); q.inert = n !== i; q.setAttribute('aria-hidden', n !== i ? 'true' : 'false'); });
      var q = qs[i];
      var ci = content.indexOf(q);
      var chrome = ci > -1;
      root.classList.toggle('is-chrome-off', !chrome);
      root.classList.toggle('is-done', q.hasAttribute('data-done'));
      if (chrome) {
        if (curEl) curEl.textContent = ci + 1;
        if (bar) bar.style.transform = 'scaleX(' + (content.length > 1 ? ci / (content.length - 1) : 1) + ')';
      } else if (q.hasAttribute('data-done') && bar) { bar.style.transform = 'scaleX(1)'; }
      clearTimeout(focusTimer);
      if (shouldFocus !== false) {
        var target = q.hasAttribute('data-done') ? q.querySelector('.tf__qtitle') : q.querySelector('input, textarea, button, select');
        if (target) focusTimer = setTimeout(function () { if (qs[i] === q) target.focus({ preventScroll: true }); }, window.TTMotion.reduced() ? 0 : 140);
      }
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
    // 파일 → base64 문자열. 읽기 실패 시 제출 전에 사용자에게 알린다.
    function readFileB64(file) {
      return new Promise(function (resolve, reject) {
        var reader = new FileReader();
        reader.onload = function () {
          var res = String(reader.result || '');
          var comma = res.indexOf(',');
          resolve(comma >= 0 ? res.slice(comma + 1) : res);
        };
        reader.onerror = function () { reject(Object.assign(new Error('file_read_failed'), { userMessage: '첨부 파일을 읽지 못했습니다. 다시 선택해 주세요.' })); };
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
            if (!res.ok || !res.j || !res.j.ok) {
              var error = new Error('submit_failed');
              if (res.j && ['invalid_input', 'invalid_attachment', 'attachment_too_large'].indexOf(res.j.error) >= 0) error.userMessage = res.j.message;
              throw error;
            }
            submitting = false; setLoading(false);
            var warning = root.querySelector('[data-attachment-warning]');
            if (warning) {
              var status = res.j.attachment && res.j.attachment.status;
              warning.hidden = !status || status === 'none' || status === 'uploaded';
              warning.textContent = status === 'filename_only' ? '상담은 접수되었지만 파일명만 저장되었습니다. 첨부 파일은 biz@rendersol.com으로 보내 주세요.' : '상담은 접수되었지만 첨부 파일을 저장하지 못했습니다. 파일은 biz@rendersol.com으로 보내 주세요.';
            }
            i = doneIndex(); move();
          });
      })
        .catch(function (error) {
          submitting = false; setLoading(false);
          showSubmitError(q, error.userMessage);
        });
    }

    function next() {
      if (submitting || qs[i].hasAttribute('data-done')) return;
      var q = qs[i];
      if (!valid(q)) return;
      if (q.hasAttribute('data-submit-step')) { doSubmit(q); return; } // 마지막: 제출
      if (i < qs.length - 1) { i++; move(); }
    }
    function prev() { if (!submitting && !qs[i].hasAttribute('data-done') && i > 0) { i--; move(); } }

    var choiceTimer;
    track.querySelectorAll('[data-chip-group]').forEach(function (group) {
      var multi = group.hasAttribute('data-multi');
      group.addEventListener('click', function (e) {
        var opt = e.target.closest('.tf__opt');
        if (!opt || submitting) return;
        if (multi) { opt.classList.toggle('is-on'); }
        else {
          group.querySelectorAll('.tf__opt').forEach(function (c) { c.classList.remove('is-on'); });
          opt.classList.add('is-on');
          var q = opt.closest('[data-q]');
          clearTimeout(choiceTimer);
          choiceTimer = setTimeout(function () { if (qs.indexOf(q) === i) next(); }, 180);
        }
        group.querySelectorAll('.tf__opt').forEach(function (option) { option.setAttribute('aria-pressed', option.classList.contains('is-on') ? 'true' : 'false'); });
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
      if (!root.isConnected || !root.contains(e.target) || submitting) return;
      var inTa = e.target && e.target.tagName === 'TEXTAREA';
      if (e.target.closest('button, a, select') && ['Enter', ' ', 'ArrowDown', 'ArrowUp'].indexOf(e.key) >= 0) return;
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
      wheelIdle = setTimeout(function () { wheelLock = false; }, 260); // 스크롤이 멈춰야 다음 단계 허용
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

  document.addEventListener('DOMContentLoaded', initTypeform);
})();

(function () {
  // 입력을 고치기 시작하면 붉은 경고를 조용히 거둠
  function clearWarn(inp) {
    var q = inp.closest('[data-q]');
    var w = q && q.querySelector('[data-warn]');
    if (w && !w.hidden) { w.classList.remove('is-in'); w.hidden = true; }
  }
  // 착공 예정일: YYYY . MM . DD 자동 정렬
  var d = document.querySelector('[data-datefmt]');
  if (d) d.addEventListener('input', function () {
    var n = d.value.replace(/\D/g, '').slice(0, 8);
    var out = n.slice(0, 4);
    if (n.length > 4) out += ' . ' + n.slice(4, 6);
    if (n.length > 6) out += ' . ' + n.slice(6, 8);
    d.value = out;
    clearWarn(d);
    if (d.classList.contains('is-bad') && /^\d{4} \. \d{2} \. \d{2}$/.test(out)) d.classList.remove('is-bad');
  });
  // 연락처: 숫자만 입력해도 자동으로 하이픈 삽입 (010-0000-0000 / 02-000-0000)
  var p = document.querySelector('[data-phonefmt]');
  if (p) p.addEventListener('input', function () {
    var n = p.value.replace(/\D/g, '').slice(0, 11);
    var out;
    if (n.slice(0, 2) === '02') {
      if (n.length < 3) out = n;
      else if (n.length < 6) out = n.slice(0, 2) + '-' + n.slice(2);
      else if (n.length < 10) out = n.slice(0, 2) + '-' + n.slice(2, 5) + '-' + n.slice(5);
      else out = n.slice(0, 2) + '-' + n.slice(2, 6) + '-' + n.slice(6, 10);
    } else {
      if (n.length < 4) out = n;
      else if (n.length < 8) out = n.slice(0, 3) + '-' + n.slice(3);
      else if (n.length < 11) out = n.slice(0, 3) + '-' + n.slice(3, 6) + '-' + n.slice(6);
      else out = n.slice(0, 3) + '-' + n.slice(3, 7) + '-' + n.slice(7, 11);
    }
    p.value = out;
    clearWarn(p);
    if (p.classList.contains('is-bad') && n.length >= 9) p.classList.remove('is-bad');
  });
  // 이메일: 입력을 고치기 시작하면 붉은 경고를 거둠
  var em = document.querySelector('[data-q][data-type="email"] input');
  if (em) em.addEventListener('input', function () { clearWarn(em); if (em.classList.contains('is-bad')) em.classList.remove('is-bad'); });
  // 도면 첨부: 선택 즉시 형식·용량 검증 + 파일명/용량 표시(에러는 빨강)
  var f = document.querySelector('[data-file]');
  if (f) {
    var MAX_FILE = 3 * 1024 * 1024; // 3MB — 서버 업로드 한도와 일치
    var OK_EXT = ['pdf', 'png', 'jpg', 'jpeg', 'heic', 'webp'];
    function fmtSize(b) { return b >= 1048576 ? (b / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(b / 1024)) + 'KB'; }
    f.addEventListener('change', function () {
      var label = f.closest('.tf__file');
      var name = label && label.querySelector('[data-file-name]');
      function show(msg, state) { // state: 'ok' | 'bad' | 'empty'
        if (name) name.textContent = msg;
        if (label) { label.classList.toggle('has-file', state === 'ok'); label.classList.toggle('is-bad', state === 'bad'); }
      }
      var file = f.files && f.files[0];
      if (!file) { show('선택된 파일 없음', 'empty'); return; }
      var ext = (file.name.split('.').pop() || '').toLowerCase();
      if (OK_EXT.indexOf(ext) < 0) {
        f.value = ''; show('PDF · JPG · PNG · HEIC · WEBP 만 첨부할 수 있어요', 'bad');
        f.dispatchEvent(new Event('input')); return;
      }
      if (file.size > MAX_FILE) {
        f.value = ''; show('파일이 너무 커요 — 최대 3MB (현재 ' + fmtSize(file.size) + ')', 'bad');
        f.dispatchEvent(new Event('input')); return;
      }
      show(file.name + ' · ' + fmtSize(file.size), 'ok');
    });
  }
  // 개인정보 동의: 동의는 '선택'만, 별도 제출 버튼으로 완료. 거절/미동의 시 붉은 경고.
  var consentBtn = document.querySelector('[data-consent]');
  var declineBtn = document.querySelector('[data-decline]');
  var declMsg = document.querySelector('[data-declined]');
  var submitBtn = document.querySelector('[data-submit]');
  var submitHint = document.querySelector('[data-submit-hint]');
  function setConsent(on) {
    if (consentBtn) { consentBtn.classList.toggle('is-on', on); consentBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    if (submitBtn) submitBtn.classList.toggle('is-ready', on);
    if (submitHint) {
      submitHint.classList.toggle('is-ready', on);
      submitHint.textContent = on ? '제출할 준비가 되었어요' : '동의하시면 제출할 수 있어요';
    }
    if (on && declMsg) { declMsg.hidden = true; declMsg.classList.remove('is-in'); }
  }
  function showDecline() {
    if (!declMsg) return;
    declMsg.hidden = false;
    // 재클릭 시에도 트랜지션이 다시 보이도록 클래스 토글
    declMsg.classList.remove('is-in');
    void declMsg.offsetWidth;
    declMsg.classList.add('is-in');
  }
  if (consentBtn) consentBtn.addEventListener('click', function () {
    setConsent(!consentBtn.classList.contains('is-on'));
  });
  if (declineBtn) declineBtn.addEventListener('click', function () {
    setConsent(false);
    showDecline();
  });
  // 동의 전 제출 시도 → 붉은 경고 (실제 진행 차단은 공유 검증 로직이 담당)
  if (submitBtn) submitBtn.addEventListener('click', function () {
    if (!consentBtn || !consentBtn.classList.contains('is-on')) showDecline();
  });
})();
