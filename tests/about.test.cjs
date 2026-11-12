'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const helper = require('../api/_notion');
const rich = value => ({ type: 'rich_text', rich_text: [{ plain_text: value }] });
function row(section, kind, title, body = '', aux = '', link = '') {
  return { id: section + kind + title, properties: { '섹션': { type: 'select', select: { name: section } }, '종류': { type: 'select', select: { name: kind } }, '제목': rich(title), '내용': rich(body), '보조': rich(aux), '링크': { type: 'url', url: link }, '공개': { type: 'checkbox', checkbox: true } } };
}
test('About single DB keeps text, steps, links, videos and hidden rows after removing pseudo rows', async () => {
  const pages = [row('랜딩', '문구', '큰 제목', 'Studio'), row('소개', '문단', '문단 1', '소개 본문'), row('대표', '문구', '강조 문구', '메이커'), row('과정', '단계', '실측', '현장 확인'), row('과정', '구성요소', '보험', '가입'), row('영상', '영상', '영상 제목', '', '2026.11', 'https://youtu.be/12345678901'), row('오시는길', '교통', '지하철', '역에서 도보'), row('오시는길', '링크', '지도', '', '', 'https://example.com/map')];
  const hidden = row('소개', '문단', '숨김', '표시하면 안 됨'); hidden.properties['공개'].checkbox = false; pages.push(hidden);
  const box = { module: { exports: {} }, console, require: () => ({ ...helper, hasToken: () => true, pick: () => 'about-db', notion: async () => ({ results: [...pages].reverse() }) }) };
  vm.runInNewContext(fs.readFileSync(require.resolve('../api/_data'), 'utf8'), box);
  const { sections } = await box.module.exports.getAboutSections();
  assert.equal(sections.length, 6);
  assert.equal(sections[0].title, 'Studio'); assert.equal(sections[1].body, '소개 본문');
  assert.equal(sections[2].sub, '메이커'); assert.equal(sections[3].steps[0].body, '현장 확인');
  assert.match(sections[3].meta, /trust: 보험 \| 가입/);
  assert.equal(sections[4].videos[0].sub, '2026.11'); assert.equal(sections[4].videos[0].url, 'https://youtu.be/12345678901');
  assert.match(sections[5].meta, /way: 지하철 \| 역에서 도보/); assert.match(sections[5].meta, /link: 지도 \| https:\/\/example.com\/map/);
});

test('About map remains named when optional mapAria metadata is missing', async () => {
  const section = { section: 'loc', label: '오시는 길', title: '스튜디오', body: '',
    images: [{ src: '/assets/images/about-map.jpg', caption: '스튜디오 약도' }],
    meta: 'mapUrl: https://example.com/map' };
  const box = { module: { exports: {} }, console, setTimeout: () => 0,
    process: { cwd: () => require('node:path').resolve(__dirname, '..') },
    require: name => name === './_data'
      ? { getAboutSections: async () => ({ sections: [section] }), pad2: n => String(n).padStart(2, '0') }
      : name === '../assets/js/utils' ? require('../assets/js/utils') : require(name) };
  vm.runInNewContext(fs.readFileSync(require.resolve('../api/page-about'), 'utf8'), box);
  const response = { setHeader() {}, status(code) { this.code = code; return this; }, send(html) { this.html = html; } };
  await box.module.exports({}, response);
  assert.equal(response.code, 200);
  assert.match(response.html, /href="https:\/\/example.com\/map"[^>]*aria-label="지도에서 스튜디오 위치 보기"/);
  assert.ok(response.html.includes('/assets/js/pages/about.js'));
});
