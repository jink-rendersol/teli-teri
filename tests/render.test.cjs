'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const utils = require('../assets/js/utils');
test('display strings and script data preserve text without becoming markup', () => {
  const raw = `제목 <img src=x onerror="alert(1)"> & 'detail'`;
  assert.ok(!utils.escapeHtml(raw).includes('<img'));
  const data = { title: '</script><script>alert(1)</script>' };
  assert.ok(!utils.safeJson(data).includes('</script>'));
  assert.deepEqual(JSON.parse(utils.safeJson(data)), data);
});
test('SSR uses the shared browser-safe image URL and JSON serializer', async () => {
  const box = { module: { exports: {} }, process: { cwd: () => require('node:path').resolve(__dirname, '..') },
    console, setTimeout: () => 0, require: name => name === './_data' ? { getGalleryFull: async () => ({ projects: [{ title: '</script>', shots: [{ src: '/photo-01.jpg' }] }] }) } : name === '../assets/js/utils' ? utils : require(name) };
  vm.runInNewContext(fs.readFileSync(require.resolve('../api/page-gallery'), 'utf8'), box);
  const res = { setHeader() {}, status(code) { this.code = code; return this; }, send(html) { this.html = html; } };
  await box.module.exports({}, res);
  assert.equal(res.code, 200); assert.ok(res.html.includes('\\u003c/script>'));
  assert.ok(res.html.indexOf('window.__TT_DATA__') > 0);
  assert.ok(res.html.indexOf('window.__TT_DATA__') < res.html.indexOf('/assets/js/pages/gallery.js'));
});
test('all JavaScript sources and inline HTML scripts parse', () => {
  function checkDirectory(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const filename = require('node:path').join(directory, entry.name);
      if (entry.isDirectory()) checkDirectory(filename);
      else if (/\.(js|mjs)$/.test(entry.name)) require('node:child_process').execFileSync(process.execPath, ['--check', filename]);
    }
  }
  for (const directory of ['api', 'assets/js', 'scripts']) checkDirectory(require('node:path').join(__dirname, '..', directory));
  for (const name of ['index', 'gallery', 'about', 'consulting']) {
    const html = fs.readFileSync(require('node:path').join(__dirname, '..', 'pages', name + '.html'), 'utf8');
    for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) if (!/src=|application\/ld\+json/.test(match[1])) new vm.Script(match[2]);
  }
});

test('page templates reference existing styles and scripts and keep executable JS external', () => {
  const root = require('node:path').resolve(__dirname, '..');
  for (const page of ['index', 'gallery', 'about', 'consulting']) {
    const html = fs.readFileSync(require('node:path').join(root, 'pages', page + '.html'), 'utf8');
    assert.ok(!/<style[ >]/i.test(html), page + ': inline stylesheet');
    for (const match of html.matchAll(/(?:src|href)="(\/?assets\/[^"?#]+\.(?:css|js))"/g)) assert.ok(fs.existsSync(require('node:path').join(root, match[1])), match[1]);
    for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) assert.ok(/src=|application\/ld\+json/.test(match[1]), page + ': inline executable script');
  }
});

test('image URLs use originals locally and retain optimization in deployed environments', () => {
  const previous = process.env.VERCEL_ENV;
  const source = 'https://example.com/space.jpg';
  try {
    delete process.env.VERCEL_ENV;
    assert.equal(utils.imageUrl(source, 1600), source);
    process.env.VERCEL_ENV = 'development';
    assert.equal(utils.imageUrl(source, 1600), source);
    assert.equal(utils.imageUrl('/api/gimg?b=test', 1600), '/api/gimg?b=test');
    for (const environment of ['production', 'preview']) {
      process.env.VERCEL_ENV = environment;
      assert.ok(utils.imageUrl(source, 1600).startsWith('/_vercel/image?'));
    }
  } finally { if (previous == null) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = previous; }
  for (const hostname of ['localhost', '127.0.0.1', '[::1]', '0.0.0.0', 'studio.local', '192.168.0.66', '10.0.0.2', '172.16.0.2', '172.31.255.254']) {
    const box = { window: { location: { hostname } } };
    vm.runInNewContext(fs.readFileSync(require.resolve('../assets/js/utils'), 'utf8'), box);
    assert.equal(box.TTUtils.imageUrl(source, 1600), source);
  }
  for (const hostname of ['teliteri.com', 'preview.vercel.app', '172.15.0.1', '172.32.0.1']) {
    const box = { window: { location: { hostname } } };
    vm.runInNewContext(fs.readFileSync(require.resolve('../assets/js/utils'), 'utf8'), box);
    assert.ok(box.TTUtils.imageUrl(source, 1600).startsWith('/_vercel/image?'), hostname);
  }
});
