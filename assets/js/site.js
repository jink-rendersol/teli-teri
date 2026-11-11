/* Teli teri — 공유 인터랙션 (내비 + 스크롤 리빌) */
(function () {
  'use strict';

  /* ---- mobile nav toggle ---- */
  function initNav() {
    var nav = document.querySelector('.nav');
    if (!nav) return;
    var burger = nav.querySelector('.nav__burger');
    if (!burger) return;
    var deck = document.querySelector('.home-deck');
    var scrollRoot = deck || window;
    function updateSurface() {
      var offset = deck ? deck.scrollTop : window.scrollY;
      nav.classList.toggle('is-scrolled', offset > (deck ? deck.clientHeight / 2 : 4));
    }
    scrollRoot.addEventListener('scroll', updateSurface, { passive: true });
    window.addEventListener('resize', updateSurface);
    updateSurface();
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

  document.addEventListener('DOMContentLoaded', function () {
    initNav();
    initReveal();
  });
})();
