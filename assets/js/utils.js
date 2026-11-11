/* 브라우저와 서버 렌더러가 함께 쓰는 표시용 유틸리티. */
(function (root) {
  'use strict';
  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function isLocalDevelopment() {
    if (typeof window !== 'undefined') {
      var host = window.location.hostname;
      var localName = /(?:^|\.)localhost$|\.local$/i.test(host);
      var privateIPv4 = /^(?:10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})$/.test(host);
      return ['127.0.0.1', '0.0.0.0', '[::1]', '::1'].indexOf(host) >= 0 || localName || privateIPv4;
    }
    // 이 정적 사이트의 vercel dev는 플랫폼 환경변수를 넣지 않을 수도 있다.
    return typeof process !== 'undefined' && (process.env.VERCEL_ENV === 'development' ||
      (!process.env.VERCEL_ENV && process.env.NODE_ENV !== 'production'));
  }
  function imageUrl(value, width) {
    var url = String(value == null ? '' : value);
    if (isLocalDevelopment()) return url;
    if (!/^https?:\/\//.test(url) && !/^\/api\/(?:gimg|aimg)(?:\?|$)/.test(url)) return url;
    return '/_vercel/image?url=' + encodeURIComponent(url) + '&w=' + width + '&q=72';
  }
  function safeJson(value) { return JSON.stringify(value).replace(/</g, '\\u003c'); }
  var utils = { escapeHtml: escapeHtml, imageUrl: imageUrl, safeJson: safeJson };
  if (typeof module !== 'undefined' && module.exports) module.exports = utils;
  else Object.assign(root, { TTUtils: utils });
})(typeof globalThis !== 'undefined' ? globalThis : this);
