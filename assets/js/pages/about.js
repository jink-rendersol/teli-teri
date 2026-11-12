/* About motion: a photograph settles; chapter rules and reading position follow scroll.
 * Text stays in the document's normal, fully readable state throughout.
 */
(function () {
  'use strict';

  function initAboutMotion() {
    var main = document.querySelector('[data-about-motion]');
    var motion = window.TTMotion;
    if (!main || !motion) return;

    var chapters = Array.prototype.map.call(main.querySelectorAll('.lede, .origin, .process, .films, .loc'), function (element) {
      return { element: element, complete: false };
    });
    var photos = Array.prototype.map.call(main.querySelectorAll('.origin__media'), function (frame) {
      var surface = frame.querySelector('.photo');
      return surface && surface.querySelector('img') ? { frame: frame, surface: surface, complete: false } : null;
    }).filter(Boolean);
    var rows = Array.prototype.slice.call(main.querySelectorAll('.step'));
    var hero = main.querySelector('.intro-hero__cover');
    var heroImage = hero && hero.querySelector('img');
    var heroPlayed = false, heroAnimation = null, frameId = 0;
    var nav = document.querySelector('.nav');

    function clamp(value) { return Math.max(0, Math.min(1, value)); }
    function arrival(top, height) {
      // Fully settled before a reader reaches the centre of the viewport.
      return clamp((height * 0.94 - top) / (height * 0.38));
    }
    function startHero(rect) {
      if (heroPlayed || !heroImage) return;
      if (motion.reduced() || rect.bottom <= 0) { heroPlayed = true; return; }
      if (rect.top >= window.innerHeight || !heroImage.complete || !heroImage.naturalWidth || document.hidden) return;
      heroPlayed = true;
      heroAnimation = motion.animate(heroImage, [
        { transform: 'scale(1.045)' },
        { transform: 'scale(1)' }
      ], { duration: 760, easing: 'cubic-bezier(.16,1,.3,1)' });
    }

    function render() {
      frameId = 0;
      if (document.hidden) return;
      var height = window.innerHeight;
      var reduced = motion.reduced();
      // Read stable layout boxes first. Transforms belong to child surfaces only.
      var chapterRects = chapters.map(function (chapter) { return chapter.element.getBoundingClientRect(); });
      var photoRects = photos.map(function (photo) { return photo.frame.getBoundingClientRect(); });
      var rowRects = rows.map(function (row) { return row.getBoundingClientRect(); });
      var heroRect = hero && hero.getBoundingClientRect();
      var navBottom = nav ? nav.getBoundingClientRect().bottom : 0;
      var readingLine = navBottom + (height - navBottom) * 0.42;
      var current = -1, nearest = Infinity;

      chapterRects.forEach(function (rect, index) {
        var chapter = chapters[index];
        var progress = reduced || chapter.complete ? 1 : arrival(rect.top, height);
        if (progress === 1) chapter.complete = true;
        chapter.element.style.setProperty('--about-chapter-progress', progress.toFixed(3));
      });
      photoRects.forEach(function (rect, index) {
        var photo = photos[index];
        var progress = reduced || photo.complete ? 1 : arrival(rect.top, height);
        if (progress === 1) photo.complete = true;
        var distance = window.innerWidth <= 860 ? 14 : 24;
        photo.surface.style.setProperty('--about-photo-y', ((1 - progress) * distance).toFixed(2) + 'px');
      });
      rowRects.forEach(function (rect, index) {
        var progress = reduced ? 1 : clamp((readingLine - rect.top) / Math.max(1, rect.height));
        rows[index].style.setProperty('--about-reading-progress', progress.toFixed(3));
        if (rect.bottom > navBottom && rect.top < height) {
          var distance = Math.abs(rect.top + rect.height / 2 - readingLine);
          if (distance < nearest) { nearest = distance; current = index; }
        }
      });
      rows.forEach(function (row, index) {
        row.toggleAttribute('data-reading-current', index === current);
      });
      if (heroRect) startHero(heroRect);
    }
    function schedule() {
      if (!frameId && !document.hidden) frameId = requestAnimationFrame(render);
    }

    // These classes add no hidden state: loss of JS leaves the complete page visible.
    chapters.forEach(function (chapter) { chapter.element.classList.add('about-chapter'); });
    photos.forEach(function (photo) { photo.surface.classList.add('about-photograph'); });
    if (heroImage) heroImage.addEventListener('load', schedule, { once: true });
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('pageshow', schedule);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (frameId) cancelAnimationFrame(frameId);
        frameId = 0;
        if (heroAnimation) heroAnimation.cancel();
      } else schedule();
    });
    motion.onChange(schedule);
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initAboutMotion, { once: true });
  else initAboutMotion();
})();
