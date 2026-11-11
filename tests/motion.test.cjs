'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function motionRuntime(reduced = false) {
  let change;
  const preference = { matches: reduced, addEventListener(type, handler) { change = handler; } };
  const window = { matchMedia: () => preference };
  // The preference service is available before DOMContentLoaded/page initialization.
  vm.runInNewContext(fs.readFileSync(require.resolve('../assets/js/site'), 'utf8'), {
    window, document: { addEventListener() {} }, Set, Object
  });
  return { motion: window.TTMotion, change(value) { preference.matches = value; change(); } };
}

test('reduced motion preserves opacity feedback without spatial keyframes or smooth scrolling', async () => {
  const { motion } = motionRuntime(true);
  let received;
  const element = { animate(frames, options) {
    received = { frames, options };
    return { finished: Promise.resolve(), cancel() {} };
  } };
  motion.animate(element, [
    { opacity: 0, transform: 'translateX(48px)' },
    { opacity: 1, transform: 'translateX(0)' }
  ], { duration: 280 });
  assert.deepEqual(Array.from(received.frames, frame => ({ ...frame })), [{ opacity: 0 }, { opacity: 1 }]);
  assert.equal(received.options.duration, 90);
  assert.equal(motion.scrollBehavior(), 'auto');
});

test('changing motion preference cancels in-flight animation and updates subscribers immediately', async () => {
  const runtime = motionRuntime();
  let cancelled = 0, observed, complete;
  const element = { animate() {
    return { finished: new Promise(resolve => { complete = resolve; }), cancel() { cancelled++; complete(); } };
  } };
  const unsubscribe = runtime.motion.onChange(value => { observed = value; });
  runtime.motion.animate(element, [{ transform: 'scale(.5)' }, { transform: 'scale(1)' }], { duration: 280 });
  assert.equal(runtime.motion.scrollBehavior(), 'smooth');
  runtime.change(true);
  assert.equal(cancelled, 1);
  assert.equal(observed, true);
  assert.equal(runtime.motion.reduced(), true);
  assert.equal(runtime.motion.scrollBehavior(), 'auto');
  unsubscribe();
  await Promise.resolve();
  runtime.change(false);
  assert.equal(observed, true);
  assert.equal(cancelled, 1);
});
