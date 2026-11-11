/* Run with: aside repl --file tests/browser/gallery-touch.browser.js
 * Exercises the browser TouchEvent path; it does not claim physical-device coverage.
 */
const gallery = await openTab('http://localhost:3000/gallery.html');
const checks = [];
function check(name, value) {
  checks.push({ name, pass: !!value });
  if (!value) throw new Error(name);
}
async function settled() {
  await gallery.evaluate(async () => {
    const start = Date.now();
    while (document.querySelector('[data-vw-stage]').getAttribute('aria-busy') === 'true') {
      if (Date.now() - start > 18000) throw new Error('Gallery did not finish loading');
      await new Promise(resolve => setTimeout(resolve, 25));
    }
  });
}
async function current() {
  return gallery.evaluate(() => Number(document.querySelector('[data-vw-shot]').textContent));
}
async function touchScenario(scenario) {
  return gallery.evaluate(mode => {
    const stage = document.querySelector('[data-vw-stage]');
    const image = document.querySelector('[data-vw-img]');
    const rect = image.getBoundingClientRect();
    const x = rect.left + rect.width * .75, y = rect.top + rect.height * .5;
    function finger(id, dx = 0, dy = 0) {
      return new Touch({ identifier: id, target: image, clientX: x + dx, clientY: y + dy });
    }
    function send(type, fingers, changed = fingers) {
      const event = new TouchEvent(type, { bubbles: true, cancelable: true,
        touches: fingers, targetTouches: fingers, changedTouches: changed });
      image.dispatchEvent(event);
      return event.defaultPrevented;
    }
    send('touchstart', [finger(7)]);
    if (mode === 'vertical') {
      const prevented = send('touchmove', [finger(7, 4, -100)]);
      send('touchend', [], [finger(7, 4, -100)]);
      return { prevented, transform: image.style.transform };
    }
    const direction = mode === 'reverse' ? 1 : -1;
    // Initial diagonal jitter must not lock a horizontal swipe to the wrong axis.
    send('touchmove', [finger(7, direction * 8, 6)]);
    const prevented = send('touchmove', [finger(7, direction * 100, 7)]);
    const followed = image.style.transform;
    if (mode === 'cancel') {
      send('touchcancel', [], [finger(7, direction * 100, 7)]);
      return { prevented, followed, cleared: !image.style.transform };
    }
    if (mode === 'multitouch') {
      send('touchstart', [finger(7, -100, 7), finger(8, -30, 8)]);
      send('touchend', [], [finger(7, -100, 7), finger(8, -30, 8)]);
      return { cleared: !image.style.transform };
    }
    // Some mobile browsers cancel the pointer stream while retaining touch events.
    stage.dispatchEvent(new PointerEvent('pointercancel', {
      bubbles: true, pointerType: 'touch', pointerId: 7, isPrimary: true
    }));
    send('touchmove', [finger(7, direction * 150, 8)]);
    // An unrelated finger ending cannot finish the tracked gesture.
    send('touchend', [finger(7, direction * 150, 8)], [finger(8)]);
    send('touchend', [], [finger(7, direction * 150, 8)]);
    document.querySelector('[data-vw-zoom]').click();
    return { prevented, followed, dialogOpened: document.querySelector('[data-vw-lb]').open };
  }, scenario);
}
try {
  await gallery.setViewportSize({ width: 390, height: 844 });
  console.log((await snapshot(gallery, { interactive: true })).tree);
  await settled();
  const total = await gallery.evaluate(() => Number(document.querySelector('.vw-stage__count .of').textContent.replace(/\D/g, '')));
  if (total < 2) throw new Error('This browser check needs a published project with at least two photographs');
  let before = await current();
  let result = await touchScenario('forward');
  await settled();
  console.log((await snapshot(gallery, { interactive: true })).diff);
  check('touchmove follows the finger and prevents horizontal browser scrolling', result.prevented && result.followed.includes('translateX(-'));
  check('touchend advances exactly one photograph despite pointer cancellation', await current() === before % total + 1);
  check('swipe does not trigger the enlargement click', !result.dialogOpened);
  before = await current();
  await touchScenario('reverse'); await settled();
  check('reverse touch returns to the previous photograph', await current() === (before - 2 + total) % total + 1);
  before = await current();
  result = await touchScenario('cancel');
  check('touchcancel clears the drag without changing the photograph', result.cleared && await current() === before);
  result = await touchScenario('multitouch');
  check('a second finger cancels cleanly', result.cleared && await current() === before);
  await touchScenario('forward'); await settled();
  check('the next swipe works after cancelled and multitouch gestures', await current() === before % total + 1);
  before = await current();
  result = await touchScenario('vertical');
  check('vertical movement is left to page scrolling', !result.prevented && !result.transform && await current() === before);
  await gallery.emulateMedia({ reducedMotion: 'reduce' });
  result = await touchScenario('forward'); await settled();
  check('reduced motion preserves touch navigation without finger-following movement', !result.followed && await current() === before % total + 1);
  console.log((await snapshot(gallery, { interactive: true })).diff);
  console.log('TOUCH_QA:' + JSON.stringify(checks));
} finally {
  await closeTab(gallery);
}
