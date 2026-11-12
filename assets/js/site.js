/* Teli teri — 공유 인터랙션 (내비 + 스크롤 리빌) */
(function () {
  'use strict';

  // One preference for CSS, scripted transitions, and scrolling. Changes apply live.
  var preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  var animations = new Set(), listeners = new Set();
  window.TTMotion = {
    reduced: function () { return preference.matches; },
    scrollBehavior: function () { return preference.matches ? 'auto' : 'smooth'; },
    onChange: function (listener) { listeners.add(listener); return function () { listeners.delete(listener); }; },
    animate: function (element, frames, options) {
      if (!element || !element.animate) return null;
      if (preference.matches) {
        frames = frames.map(function (frame) {
          var quiet = {};
          if (frame.opacity !== undefined) quiet.opacity = frame.opacity;
          return quiet;
        });
        if (frames.every(function (frame) { return Object.keys(frame).length === 0; })) return null;
        options = Object.assign({}, options, { duration: Math.min(options.duration || 0, 90) });
      }
      var animation = element.animate(frames, options);
      animations.add(animation);
      function release() { animations.delete(animation); }
      animation.finished.then(release, release);
      return animation;
    }
  };
  function preferenceChanged() {
    animations.forEach(function (animation) { animation.cancel(); });
    listeners.forEach(function (listener) { listener(preference.matches); });
  }
  if (preference.addEventListener) preference.addEventListener('change', preferenceChanged);
  else preference.addListener(preferenceChanged);

  /* ---- mobile nav toggle ---- */
  function initNav() {
    var nav = document.querySelector('.nav');
    if (!nav) return;
    var burger = nav.querySelector('.nav__burger');
    if (!burger) return;
    var deck = document.querySelector('.home-deck');
    var links = nav.querySelector('.nav__links');
    var mobile = window.matchMedia('(max-width: 860px)');
    var menuOverflow = '';
    function setMenu(open) {
      var wasOpen = nav.classList.contains('is-open');
      if (open && !wasOpen) { menuOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden'; }
      else if (!open && wasOpen) document.body.style.overflow = menuOverflow;
      nav.classList.toggle('is-open', open);
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      burger.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
      links.inert = mobile.matches && !open;
    }
    var scrollRoot = deck || window;
    function updateSurface() {
      var offset = deck ? deck.scrollTop : window.scrollY;
      nav.classList.toggle('is-scrolled', offset > (deck ? deck.clientHeight / 2 : 4));
    }
    scrollRoot.addEventListener('scroll', updateSurface, { passive: true });
    window.addEventListener('resize', function () {
      updateSurface();
      if (!mobile.matches) setMenu(false);
      else links.inert = !nav.classList.contains('is-open');
    });
    updateSurface();
    links.inert = mobile.matches;
    burger.addEventListener('click', function () {
      setMenu(!nav.classList.contains('is-open'));
    });
    nav.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && nav.classList.contains('is-open')) {
        setMenu(false); burger.focus();
      }
    });
    // close on link tap (mobile)
    nav.querySelectorAll('.nav__links a').forEach(function (a) {
      a.addEventListener('click', function () {
        setMenu(false);
      });
    });
  }

  /* ---- scroll reveal ---- */
  function initReveal() {
    var els = Array.prototype.filter.call(document.querySelectorAll('.reveal'), function (element) {
      return !element.closest('[data-about-motion]');
    });
    if (!els.length) return;
    if (!('IntersectionObserver' in window)) {
      els.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          var delay = Math.min(Number(e.target.getAttribute('data-delay')) || 0, 80);
          if (!preference.matches && !e.target.closest('.panel--cover')) {
            window.TTMotion.animate(e.target, [{ opacity: 0.55 }, { opacity: 1 }], {
              duration: 240, delay: delay, easing: 'cubic-bezier(.16,1,.3,1)'
            });
          }
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    els.forEach(function (el) { io.observe(el); });
  }

  document.addEventListener('DOMContentLoaded', function () {
    initNav();
    initReveal();
  });
})();
