/* Tally's embed loader, with a direct iframe fallback if the widget cannot load. */
(function () {
  'use strict';
  var widgetUrl = 'https://tally.so/widgets/embed.js';
  function loadEmbeds() {
    if (typeof window.Tally !== 'undefined') window.Tally.loadEmbeds();
    else document.querySelectorAll('iframe[data-tally-src]:not([src])').forEach(function (frame) {
      frame.src = frame.dataset.tallySrc;
    });
  }
  if (typeof window.Tally !== 'undefined') loadEmbeds();
  else if (!document.querySelector('script[src="' + widgetUrl + '"]')) {
    var script = document.createElement('script');
    script.src = widgetUrl;
    script.onload = loadEmbeds;
    script.onerror = loadEmbeds;
    document.body.appendChild(script);
  } else loadEmbeds();
})();
