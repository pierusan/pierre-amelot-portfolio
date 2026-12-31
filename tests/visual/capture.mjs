/* eslint-disable no-console */
// Captures screenshots, layout and computed styles of every page of a deployed
// version of the portfolio, so that two versions can be compared with
// compare.mjs. See README.md in this folder.
//
// node tests/visual/capture.mjs <base url> <output folder> [scenario filter]
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import * as playwright from 'playwright';
import sharp from 'sharp';

const [baseUrl, outputFolder, filter = ''] = process.argv.slice(2);
const browserName = process.env.BROWSER ?? 'chromium';

const viewports = {
  desktop: { viewport: { width: 1440, height: 900 } },
  tablet: { viewport: { width: 900, height: 1100 } },
  mobile: {
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    ...(browserName !== 'firefox' && { isMobile: true }),
  },
};

const projects = [
  'ouster-studio',
  'ouster-data-app',
  'fleetguide-360-view',
  'nrec-ar',
  'hypnovr',
];

// Styles compared on every element, on top of its position and size
const comparedStyles = [
  'color',
  'backgroundColor',
  'backgroundImage',
  'borderTopWidth',
  'borderTopColor',
  'borderTopStyle',
  'borderRadius',
  'boxShadow',
  'cursor',
  'display',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'letterSpacing',
  'lineHeight',
  'opacity',
  'outlineColor',
  'outlineOffset',
  'pointerEvents',
  'position',
  'textDecorationLine',
  'textTransform',
  'transform',
  'transformOrigin',
  'transitionProperty',
  'transitionDuration',
  'transitionTimingFunction',
  'animationName',
  'animationDuration',
  'animationDelay',
  'animationTimingFunction',
  'backdropFilter',
  'filter',
  'zIndex',
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class Session {
  constructor(page, name) {
    this.page = page;
    this.name = name;
    this.problems = [];
  }

  // Let the page's own clock (timers, requestAnimationFrame, GSAP, Three.js)
  // advance by an exact amount
  async advance(ms) {
    await this.settle();
    await this.page.clock.runFor(ms);
    await this.settle();
  }

  // Scroll events, intersection observers and React don't follow the fake clock.
  // Wait for the browser to really draw a few frames, so that they are done.
  async settle() {
    for (let round = 0; round < 2; round++) {
      await this.page.evaluate(async () => {
        for (let frame = 0; frame < 3; frame++) {
          await new Promise((resolve) => window.waitForRealFrame(resolve));
        }
      });
      await sleep(40);
    }
  }

  async scrollTo(y) {
    await this.page.evaluate(
      (top) => window.scrollTo({ top, behavior: 'instant' }),
      Math.round(y)
    );
  }

  // Smooth scrolling is done by the browser, in real time
  async waitForScrollEnd() {
    let previous;
    let current = await this.page.evaluate(() => scrollY);
    do {
      await this.advance(100);
      await sleep(250);
      previous = current;
      current = await this.page.evaluate(() => scrollY);
    } while (current !== previous);
  }

  async shot(label, { styles = false, cssTime } = {}) {
    // CSS animations and transitions don't follow the fake clock. Move them all
    // to the same point: the end, or `cssTime` ms if given.
    // Until none is running, because the end of one can start another.
    let running = 1;
    for (let round = 0; running > 0 && round < 10; round++) {
      running = await this.page.evaluate((time) => {
        const moving = document
          .getAnimations()
          .filter(({ playState }) => playState === 'running');
        for (const animation of moving) {
          const { endTime } = animation.effect.getComputedTiming();
          if (time === undefined && Number.isFinite(endTime)) {
            animation.finish();
          } else {
            animation.pause();
            animation.currentTime = Math.min(time ?? 0, endTime);
          }
        }
        // Those of the previous captures
        for (const animation of document.getAnimations()) {
          const { endTime } = animation.effect.getComputedTiming();
          if (animation.playState !== 'paused') continue;
          if (time === undefined && Number.isFinite(endTime)) {
            animation.finish();
          } else {
            animation.currentTime = Math.min(time ?? 0, endTime);
          }
        }
        return moving.length;
      }, cssTime);
      await this.settle();
    }
    const file = path.join(outputFolder, `${this.name}--${label}`);
    await this.page.screenshot({ path: `${file}.png`, timeout: 60_000 });
    if (styles) {
      await writeFile(
        `${file}.json`,
        JSON.stringify(await this.readElements(), undefined, 1)
      );
    }
  }

  // GIFs are frozen in the screenshots, so check that they really are animated
  async checkAnimatedImages() {
    const types = await this.page.evaluate(() =>
      Promise.all(
        [...document.images]
          .filter((image) => /\.gif(&|$)/.test(image.currentSrc))
          .map(async (image) => {
            const response = await fetch(image.currentSrc, {
              headers: { 'x-check-animated': '1' },
            });
            const { searchParams, href } = new URL(image.currentSrc);
            return {
              src: searchParams.get('url') ?? href,
              type: response.headers.get('content-type'),
            };
          })
      )
    );
    await writeFile(
      path.join(outputFolder, `${this.name}--animated-images.json`),
      JSON.stringify(types, undefined, 1)
    );
  }

  readElements() {
    return this.page.evaluate((properties) => {
      // This runs in the page, so it can't be declared outside
      // eslint-disable-next-line unicorn/consistent-function-scoping
      const isSet = (value) => value && value !== 'none';
      const read = (element, pseudo) => {
        const style = getComputedStyle(element, pseudo);
        const styles = Object.fromEntries(properties.map((p) => [p, style[p]]));
        // Tailwind 4 moves, turns, and scales with separate properties. Combine
        // them to compare what is really applied. Browsers don't give the transform
        // of hidden elements.
        const parts = [style.translate, style.rotate, style.scale];
        if (
          element.getClientRects().length > 0 &&
          parts.some((part) => isSet(part))
        ) {
          const [x, y = '0px'] = isSet(style.translate)
            ? style.translate.split(' ')
            : ['0px'];
          const toPixels = (value, size) =>
            value.endsWith('%')
              ? (Number.parseFloat(value) / 100) * size
              : Number.parseFloat(value);
          const matrix = new DOMMatrix()
            .translate(
              toPixels(x, Number.parseFloat(style.width)),
              toPixels(y, Number.parseFloat(style.height))
            )
            .multiply(
              new DOMMatrix(
                [
                  isSet(style.rotate) && `rotate(${style.rotate})`,
                  isSet(style.scale) &&
                    `scale(${style.scale.split(' ').join(',')})`,
                  isSet(style.transform) && style.transform,
                ]
                  .filter(Boolean)
                  .join(' ')
              )
            );
          const { a, b, c, d, e, f } = matrix;
          const values = [a, b, c, d, e, f].map(
            (n) => Math.round(n * 10_000) / 10_000 + 0
          );
          styles.transform = `matrix(${values.join(', ')})`;
        }
        return styles;
      };
      return [...document.querySelectorAll('body *')]
        .filter((element) => !element.closest('script, next-route-announcer'))
        .map((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return {
            tag: element.tagName.toLowerCase(),
            text: [...element.childNodes]
              .filter((node) => node.nodeType === Node.TEXT_NODE)
              .map((node) => node.data)
              .join('')
              .trim()
              .slice(0, 60),
            href: element.getAttribute('href'),
            // Embedded players are not loaded, so compare where they point to
            src: element.tagName === 'IFRAME' ? element.src : undefined,
            media:
              element.tagName === 'VIDEO'
                ? [
                    element.currentSrc,
                    element.autoplay,
                    element.loop,
                    element.muted,
                    element.controls,
                  ]
                : undefined,
            box: [x, y, width, height].map((n) => Math.round(n * 100) / 100),
            style: read(element),
          };
        });
    }, comparedStyles);
  }
}

// Animated GIFs are never on the same frame, so only show the first one. It's
// read from the original file: Next.js serves GIFs as they are, and Vercel's bot
// protection rejects requests to the site which don't come from the browser.
const firstFrames = new Map();
async function readFirstFrame(source) {
  const response = await fetch(source);
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${source}`);
  return sharp(Buffer.from(await response.arrayBuffer()))
    .png()
    .toBuffer();
}
async function freezeGif(route, session) {
  const request = route.request();
  if (request.headers()['x-check-animated']) return route.continue();
  const { href, searchParams } = new URL(request.url());
  const source = searchParams.get('url') ?? href;
  if (!firstFrames.has(source)) firstFrames.set(source, readFirstFrame(source));
  try {
    const body = await firstFrames.get(source);
    await route.fulfill({ contentType: 'image/png', body });
  } catch (error) {
    session.problems.push(`HTTP failure: ${error.message}`);
    await route.abort();
  }
}

// Vercel and `next start` don't compress images in the exact same way. To compare
// a local build with a deployment, save the images of the deployment with
// SAVE_IMAGES=<folder> and use them for the local build with
// REUSE_IMAGES=<same folder>
const imageFile = (folder, url) =>
  path.join(
    folder,
    createHash('sha1').update(new URL(url).search).digest('hex')
  );
async function saveImage(response) {
  if (!response.url().includes('/_next/image') || !response.ok()) return;
  await mkdir(process.env.SAVE_IMAGES, { recursive: true });
  const file = imageFile(process.env.SAVE_IMAGES, response.url());
  if (existsSync(file)) return;
  try {
    await writeFile(file, await response.body());
  } catch {
    // The page was closed in the meantime
  }
}
async function reuseImage(route, session) {
  const file = imageFile(process.env.REUSE_IMAGES, route.request().url());
  if (existsSync(file))
    return route.fulfill({ path: file, contentType: 'image/*' });
  session.problems.push(`Image not in the reference: ${route.request().url()}`);
  return route.continue();
}

// Load all the images up front and stop the videos, so that network speed doesn't
// affect a screenshot
const prepareMedia = (page) =>
  page.evaluate(async () => {
    for (const image of document.images) image.loading = 'eager';
    const loaded = (image) =>
      image.complete ||
      new Promise((resolve) => {
        image.addEventListener('load', resolve, { once: true });
        image.addEventListener('error', resolve, { once: true });
      });
    await Promise.all([...document.images].map((image) => loaded(image)));
    for (const video of document.querySelectorAll('video')) {
      video.pause();
      video.style.visibility = 'hidden';
    }
  });

async function openPage(browser, viewportName, pathname, name) {
  const context = await browser.newContext(viewports[viewportName]);
  // Don't pollute the analytics, and leave third-party players out
  await context.route('**/stats/**', (route) => route.abort());
  await context.route(/youtube\.com|vimeo\.com/, (route) =>
    route.fulfill({ contentType: 'text/html', body: '' })
  );
  const page = await context.newPage();
  const session = new Session(page, name);
  if (process.env.SAVE_IMAGES) page.on('response', saveImage);
  if (process.env.REUSE_IMAGES) {
    await context.route(/\/_next\/image/, (route) =>
      reuseImage(route, session)
    );
  }
  await context.route(/\.gif(&|$)/, (route) => freezeGif(route, session));
  page.on('pageerror', (error) =>
    session.problems.push(`page error: ${error.message.slice(0, 300)}`)
  );
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('ERR_FAILED')) {
      session.problems.push(`console: ${message.text().slice(0, 300)}`);
    }
  });
  page.on('response', (response) => {
    if (response.status() >= 400) {
      session.problems.push(`HTTP ${response.status()}: ${response.url()}`);
    }
  });

  // Before the clock is replaced
  await context.addInitScript(() => {
    window.waitForRealFrame = window.requestAnimationFrame.bind(window);
  });
  await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') });
  // 20 frames per second are enough to check the animations, and rendering the
  // 3D scene without a graphics card is slow
  await page.addInitScript(() => {
    // On a fixed grid, so that frames are at the same time in every run
    window.requestAnimationFrame = (callback) =>
      setTimeout(() => callback(performance.now()), 50 - (Date.now() % 50));
    window.cancelAnimationFrame = (id) => clearTimeout(id);
  });
  const isHome = pathname === '/';
  const rocksLoaded =
    isHome &&
    page.waitForEvent('requestfinished', {
      predicate: (request) => request.url().includes('rocks_stack.gltf'),
      timeout: 45_000,
    });
  await page.goto(new URL(pathname, baseUrl).href, {
    waitUntil: 'domcontentloaded',
    timeout: 45_000,
  });
  await rocksLoaded;
  await page.evaluate(async () => {
    // The number of years is computed when the site is built
    const walker = document.createTreeWalker(document.body, 4);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (/^\d+$/.test(node.data)) {
        const before = node.previousSibling?.previousSibling?.data ?? '';
        if (
          before.endsWith('been ') ||
          /been \d+ years/.test(node.parentElement.textContent)
        ) {
          node.data = 'N';
        }
      }
    }
    await document.fonts.ready;
  });
  await prepareMedia(page);
  await sleep(1500);
  // From here on, time only passes when we say so
  await page.clock.pauseAt(new Date('2026-01-01T12:02:00Z'));
  await session.advance(500);
  return session;
}

const maxScroll = (session) =>
  session.page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight
  );
const topOf = (session, selector) =>
  session.page.evaluate(
    (s) => document.querySelector(s).getBoundingClientRect().top + scrollY,
    selector
  );

const scenarios = {};

for (const viewport of Object.keys(viewports)) {
  // The home page at rest, on the way down and then back up
  scenarios[`home-scroll-${viewport}`] = {
    viewport,
    pathname: '/',
    async run(session) {
      await session.shot('00-top', { styles: true });
      const max = await maxScroll(session);
      const steps = 14;
      for (let step = 1; step <= steps; step++) {
        await session.scrollTo((max * step) / steps);
        await session.advance(1300);
        await session.shot(`down-${String(step).padStart(2, '0')}`, {
          styles: step % 7 === 0,
        });
      }
      for (let step = steps - 3; step >= 0; step -= 3) {
        await session.scrollTo((max * step) / steps);
        await session.advance(2200);
        await session.shot(`up-${String(step).padStart(2, '0')}`);
      }
    },
  };

  // Frames in the middle of the animations
  scenarios[`home-motion-${viewport}`] = {
    viewport,
    pathname: '/',
    async run(session) {
      const height = viewports[viewport].viewport.height;
      const cardTop = await session.page.evaluate(
        () =>
          document
            .querySelector('article a[rel=bookmark]')
            .closest('article')
            .getBoundingClientRect().top + scrollY
      );
      // Rock drop (time based) and card entrance (scroll based)
      await session.scrollTo(cardTop - height * 0.85);
      for (const [index, ms] of [50, 150, 150, 150, 300].entries()) {
        await session.advance(ms);
        await session.shot(`rock-drop-${index}`);
      }
      await session.advance(1000);
      for (const fraction of [0.95, 0.75, 0.6]) {
        await session.scrollTo(cardTop - height * fraction);
        await session.advance(150);
        await session.shot(`card-entrance-${fraction}`);
      }
      // Rock lifted back when scrolling up
      await session.scrollTo(Math.max(0, cardTop - height * 1.05));
      for (const [index, ms] of [150, 500, 650].entries()) {
        await session.advance(ms);
        await session.shot(`rock-lift-${index}`);
      }
      // Lessons learned: word by word reveal, then subtitle and camera zoom
      const lessons = await topOf(session, '#lessons-learned');
      await session.scrollTo(lessons - height);
      await session.advance(1300);
      for (const fraction of [0.2, 0.6, 0.95]) {
        await session.scrollTo(lessons + height * fraction);
        await session.advance(150);
        await session.shot(`lessons-words-${fraction}`);
      }
      await session.scrollTo(lessons + height * 1.02);
      for (const [index, ms] of [50, 150, 150, 150, 300].entries()) {
        await session.advance(ms);
        await session.shot(`lessons-zoom-${index}`);
      }
      for (const fraction of [1.3, 1.7]) {
        await session.scrollTo(lessons + height * fraction);
        await session.advance(150);
        await session.shot(`lessons-paragraph-${fraction}`);
      }
      await session.scrollTo(lessons + height * 2.05);
      for (const [index, ms] of [100, 150, 650].entries()) {
        await session.advance(ms);
        await session.shot(`lessons-content-${index}`);
      }
      // Curtain
      const max = await maxScroll(session);
      const about = await topOf(session, '#about');
      for (const fraction of [0.3, 0.6, 0.9, 1.15]) {
        await session.scrollTo(
          Math.min(max, about - height * (1.2 - fraction))
        );
        await session.advance(300);
        await session.shot(`curtain-${fraction}`);
      }
    },
  };

  scenarios[`home-interactions-${viewport}`] = {
    viewport,
    pathname: '/',
    async run(session) {
      const { page } = session;
      const isTouch = viewport === 'mobile';
      // Caption teaser, which starts by itself after a few seconds
      await session.advance(6500);
      for (const cssTime of [150, 600, 1100, 3000]) {
        await session.shot(`teaser-${cssTime}`, { cssTime });
      }
      // The hint to scroll fades in at some point during these captures. It has
      // its own capture afterwards.
      const hideScrollCta = await page.addStyleTag({
        content: '[class*="scroll-cta"] { visibility: hidden }',
      });
      const captions = page.locator('#intro article span[data-open]');
      const count = await captions.count();
      for (let index = 0; index < count; index++) {
        const caption = captions.nth(index);
        const box = await caption.evaluate((element) => {
          const rect = element.getClientRects()[0];
          return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
        });
        await (isTouch
          ? page.touchscreen.tap(box.x, box.y)
          : page.mouse.move(box.x, box.y, { steps: 3 }));
        await session.advance(700);
        if (index === 0) {
          for (const cssTime of [40, 110, 200]) {
            await session.shot(`caption-${index}-at-${cssTime}`, { cssTime });
          }
        }
        await session.shot(`caption-${index}`, { styles: true });
      }
      await hideScrollCta.evaluate((style) => style.remove());
      await (isTouch ? page.touchscreen.tap(8, 780) : page.mouse.move(1, 1));
      await session.advance(2600);
      await session.shot('scroll-cta', { styles: true });

      // Rocks turning with the mouse, over a project card
      const cardTop = await page.evaluate(
        () =>
          document
            .querySelector('article a[rel=bookmark]')
            .closest('article')
            .getBoundingClientRect().top + scrollY
      );
      const { width, height } = viewports[viewport].viewport;
      await session.scrollTo(cardTop - 60);
      await session.advance(1300);
      if (isTouch) {
        await page.locator('button[aria-haspopup=dialog]:visible').tap();
        await session.advance(400);
        await session.shot('menu', { styles: true });
        await page.locator('[role=dialog] a').first().tap();
        await session.waitForScrollEnd();
        await session.advance(2000);
        await session.shot('menu-link-followed');
        return;
      }
      for (const [x, y] of [
        [0.15, 0.3],
        [0.95, 0.9],
      ]) {
        await page.mouse.move(width * x, height * y, { steps: 3 });
        await session.advance(150);
        await session.shot(`mouse-${x}-turning`);
        await session.advance(1300);
        await session.shot(`mouse-${x}`, { styles: true });
      }
      // Secondary images previewed in the main slot
      const thumbnails = page.locator(
        'a[rel=bookmark] li:not(.col-span-3) img'
      );
      for (const index of [0, 2]) {
        await thumbnails.nth(index).scrollIntoViewIfNeeded();
        await session.advance(800);
        await thumbnails.nth(index).hover({ force: true });
        await session.advance(800);
        await session.shot(`thumbnail-${index}`);
      }
      // Navigation hover and keyboard focus
      await page.locator('nav:visible li').nth(1).hover({ force: true });
      await session.advance(500);
      await session.shot('nav-hover', { styles: true });
      await page.mouse.move(1, 1);
      await page.keyboard.press('Tab');
      await session.advance(800);
      await session.shot('keyboard-focus');
    },
  };

  // From the home page to a project, to the next one, and back
  scenarios[`navigation-${viewport}`] = {
    viewport,
    pathname: '/',
    async run(session) {
      const { page } = session;
      const positions = [];
      const arrive = async (pathname, label) => {
        // Without a full page load, but the network takes real time
        for (let wait = 0; wait < 100; wait++) {
          await session.advance(50);
          if (new URL(page.url()).pathname === pathname) break;
        }
        await page.locator(pathname === '/' ? '#intro' : 'main h1').waitFor();
        await session.advance(50);
        // Changing page jumps to the top, even though anchors scroll smoothly
        const isBack = label.includes('back');
        const scrollYAtFirst = await page.evaluate(() => scrollY);
        await prepareMedia(page);
        await session.waitForScrollEnd();
        await session.advance(2000);
        await session.waitForScrollEnd();
        const scrollYInTheEnd = await page.evaluate(() => scrollY);
        positions.push({
          label,
          pathname,
          scrollYAtFirst: isBack ? undefined : scrollYAtFirst,
          scrollYInTheEnd,
        });
        await session.shot(label);
      };
      const card = page.locator('a[rel=bookmark]').first();
      await card.scrollIntoViewIfNeeded();
      await session.advance(1300);
      const first = await card.getAttribute('href');
      await card.click({ position: { x: 20, y: 20 } });
      await arrive(first, '1-first-project');
      const next = page.locator('nav.justify-between > a').last();
      const second = await next.getAttribute('href');
      // Leave from a known position, to check that going back restores it
      await session.scrollTo(2000);
      await session.advance(1000);
      await next.evaluate((link) => link.click());
      await arrive(second, '2-next-project');
      await page.goBack();
      await arrive(first, '3-back');
      await page.locator('a[href="/"]:visible').first().click();
      await arrive('/', '4-home');
      await writeFile(
        path.join(outputFolder, `${session.name}--positions.json`),
        JSON.stringify(positions, undefined, 1)
      );
    },
  };

  for (const project of projects) {
    scenarios[`${project}-${viewport}`] = {
      viewport,
      pathname: `/${project}`,
      async run(session) {
        const { page } = session;
        await session.shot('00-top', { styles: true });
        const max = await maxScroll(session);
        const { height } = viewports[viewport].viewport;
        const steps = Math.ceil(max / height);
        for (let step = 1; step <= steps; step++) {
          await session.scrollTo(Math.min(max, step * height));
          await session.advance(300);
          await session.shot(`down-${String(step).padStart(2, '0')}`);
        }
        if (viewport === 'desktop') {
          await page.locator('main nav a').nth(1).hover();
          await session.advance(300);
          await session.shot('toc-hover', { styles: true });
        } else {
          await page.locator('button[aria-haspopup=dialog]:visible').click();
          await session.advance(400);
          await session.shot('menu', { styles: true });
        }
      },
    };
  }
}

scenarios['icons-desktop'] = {
  viewport: 'desktop',
  pathname: '/',
  async run(session) {
    const icons = await session.page.evaluate(() =>
      [...document.querySelectorAll('svg')].map((svg) => svg.innerHTML)
    );
    await writeFile(
      path.join(outputFolder, `${session.name}--svgs.json`),
      JSON.stringify(
        icons.map((svg) => ({ svg })),
        undefined,
        1
      )
    );
  },
};

// No filter gives [''], which is part of every name
const nameParts = filter.split(',');
const names = Object.keys(scenarios).filter((name) =>
  nameParts.some((part) => name.includes(part))
);
if (names.length === 0) throw new Error(`No scenario matches ${filter}`);
await mkdir(outputFolder, { recursive: true });
const browser = await playwright[browserName].launch(
  browserName === 'chromium'
    ? {
        args: [
          '--use-gl=angle',
          '--use-angle=swiftshader',
          '--enable-unsafe-swiftshader',
        ],
      }
    : {}
);
const queue = [...names];
let failed = false;
const report = {};
async function work() {
  while (queue.length > 0) {
    const name = queue.shift();
    const { viewport, pathname, run } = scenarios[name];
    const start = Date.now();
    let session;
    try {
      session = await openPage(browser, viewport, pathname, name);
      await run(session);
      if (pathname !== '/') await session.checkAnimatedImages();
    } catch (error) {
      failed = true;
      report[`${name} FAILED`] = error.message;
      console.error(`FAILED ${name}: ${error.message}`);
    }
    if (session?.problems.length) report[name] = [...new Set(session.problems)];
    await session?.page
      .context()
      .close()
      .catch(() => {});
    console.log(`${name} (${((Date.now() - start) / 1000).toFixed(0)}s)`);
  }
}
await Promise.all(
  Array.from({ length: Number(process.env.WORKERS ?? 3) }, () => work())
);
await browser.close();
await writeFile(
  path.join(
    outputFolder,
    `problems-${filter.replaceAll(/\W/g, '_').slice(0, 100)}.json`
  ),
  JSON.stringify(report, undefined, 2)
);
if (Object.keys(report).length > 0)
  console.log(JSON.stringify(report, undefined, 2));
// A comparison is worthless if images are broken in both versions
const isBroken = Object.values(report)
  .flat()
  .some((p) => p.startsWith('HTTP'));
process.exitCode = failed || isBroken ? 1 : 0;
