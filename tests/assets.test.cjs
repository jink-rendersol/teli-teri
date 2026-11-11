'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const routes = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')).routes;
test('legacy image addresses still resolve to their relocated assets', () => {
  const names = ['about-map.jpg', 'about-studio.jpg', ...Array.from({ length: 5 }, (_, i) => `photo-0${i + 1}.jpg`)];
  for (let project = 3; project <= 9; project++) for (let shot = 1; shot <= 4; shot++) names.push(`gallery/p0${project}-${shot}.jpg`);
  const files = names.map(name => [name, name]);
  for (const [oldName, newName] of files) {
    const url = '/' + oldName;
    const route = routes.find(route => route.dest && new RegExp('^' + route.src + '$').test(url));
    assert.ok(route, url);
    const target = url.replace(new RegExp('^' + route.src + '$'), route.dest);
    assert.equal(target, '/assets/images/' + newName);
    assert.ok(fs.existsSync(path.join(root, target)));
  }
});
