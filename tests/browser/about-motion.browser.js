/* Run with: aside repl --file tests/browser/about-motion.browser.js
 * Guards against visible copy disappearing when scroll-driven motion starts.
 */
const about = await openTab('http://localhost:3000/about.html');
const checks = [];
function check(name, value) {
  checks.push({ name, pass: !!value });
  if (!value) throw new Error(name);
}
async function inspectScroll(selector, placement, frameCount = 10) {
  return about.evaluate(async options => {
    const target = document.querySelector(options.selector);
    window.scrollTo({ top: scrollY + target.getBoundingClientRect().top - innerHeight * options.placement, behavior: 'instant' });
    const samples = [];
    for (let frame = 0; frame < options.frameCount; frame++) {
      await new Promise(resolve => requestAnimationFrame(resolve));
      samples.push(Array.from(document.querySelectorAll('.intro-hero__top, .intro__cap, .lede__grid, .origin__body, .process__head, .step, .process__trust, .films__head, .film__t, .loc__info')).every(element => {
        const style = getComputedStyle(element);
        return style.opacity === '1' && style.transform === 'none' && style.clipPath === 'none';
      }));
    }
    return samples.every(Boolean);
  }, { selector, placement, frameCount });
}
try {
  await about.setViewportSize({ width: 1440, height: 900 });
  await about.emulateMedia({ reducedMotion: 'no-preference' });
  console.log((await snapshot(about, { interactive: true })).tree);
  check('new controller owns the chapter rules', await about.evaluate(() => document.querySelectorAll('.about-chapter').length > 0));
  check('copy never becomes transparent while its section enters', await inspectScroll('.lede__grid', .9));
  check('copy remains stable after a fast jump to the last section', await inspectScroll('.loc', .3));
  check('copy remains stable while scrolling back', await inspectScroll('.origin__body', .7));
  check('photographs have no clipping masks', await about.evaluate(() => Array.from(document.querySelectorAll('[data-about-motion] .photo, .intro-hero__cover, .origin__media, .loc__map')).every(element => getComputedStyle(element).clipPath === 'none')));
  await inspectScroll('.process', .1);
  check('work sequence has one reading focus', await about.evaluate(() => document.querySelectorAll('.step[data-reading-current]').length === 1));
  const completed = await about.evaluate(() => document.querySelector('.lede').style.getPropertyValue('--about-chapter-progress'));
  await inspectScroll('.intro-hero', 0);
  check('settled chapter rules do not reset on reverse scroll', completed === '1.000' && await about.evaluate(() => document.querySelector('.lede').style.getPropertyValue('--about-chapter-progress') === '1.000'));
  await about.setViewportSize({ width: 390, height: 844 });
  check('closed mobile navigation does not flash over the story on resize', await about.evaluate(() => getComputedStyle(document.querySelector('.nav__links')).visibility === 'hidden'));
  check('mobile paragraphs stay readable through entry', await inspectScroll('.origin__body', .85));
  check('mobile page stays within viewport width', await about.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await about.emulateMedia({ reducedMotion: 'reduce' });
  await inspectScroll('.process', .25);
  check('reduced motion removes photo travel and animated rule progress', await about.evaluate(() =>
    Array.from(document.querySelectorAll('.about-photograph')).every(element => getComputedStyle(element).transform === 'none') &&
    Array.from(document.querySelectorAll('.step')).every(element => element.style.getPropertyValue('--about-reading-progress') === '1.000') &&
    Array.from(document.querySelectorAll('.about-chapter')).every(element => element.style.getPropertyValue('--about-chapter-progress') === '1.000')));
  check('text stays visible with reduced motion', await inspectScroll('.loc__info', .5));
  await about.locator('.nav__burger').click();
  console.log((await snapshot(about, { interactive: true })).diff);
  check('mobile menu still opens visibly', await about.evaluate(() => getComputedStyle(document.querySelector('.nav__links')).visibility === 'visible'));
  await about.keyboard.press('Escape');
  console.log((await snapshot(about, { interactive: true })).diff);
  check('mobile menu closes without leaving an overlay', await about.evaluate(() => getComputedStyle(document.querySelector('.nav__links')).visibility === 'hidden'));
  console.log((await snapshot(about, { interactive: true })).diff);
  console.log('ABOUT_MOTION_QA:' + JSON.stringify(checks));
} finally {
  await closeTab(about);
}
