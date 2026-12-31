/* eslint-disable no-console */
// Compares two folders written by capture.mjs. Exits with an error if anything
// differs. See README.md in this folder.
//
// node tests/visual/compare.mjs <reference folders> <candidate folder> [diff folder]
//
// Several reference folders are separated by commas. A capture then has to be
// identical to the same one in any of them, since the reference isn't always
// identical to itself.
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const [references, candidate, diffFolder] = process.argv.slice(2);
const [reference, ...otherReferences] = references.split(',');
// A pixel only counts as different above this difference (out of 255) in any
// channel. Everything below is still reported.
const visibleThreshold = Number(process.env.THRESHOLD ?? 8);
// Number of visibly different pixels tolerated in a screenshot. A few edge pixels
// of the navigation icons aren't always the same.
const tolerance = Number(process.env.TOLERANCE ?? 9);

async function listFiles(folder) {
  const files = await readdir(folder);
  return files.filter((file) => !file.startsWith('problems-'));
}
const files = await listFiles(reference);
const candidateFiles = await listFiles(candidate);
const extraFiles = candidateFiles.filter((file) => !files.includes(file));
if (diffFolder) await mkdir(diffFolder, { recursive: true });

const failures = [];
const imperceptible = [];
let identical = 0;

const readPixels = (folder, file) =>
  sharp(path.join(folder, file)).removeAlpha().raw().toBuffer();

async function compareImages(file) {
  for (const folder of otherReferences) {
    if (!existsSync(path.join(folder, file))) continue;
    const [a, b] = await Promise.all([
      readPixels(folder, file),
      readPixels(candidate, file),
    ]);
    if (a.equals(b)) {
      identical++;
      return;
    }
  }
  const [a, b] = await Promise.all(
    [reference, candidate].map((folder) =>
      sharp(path.join(folder, file))
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })
    )
  );
  if (a.data.equals(b.data)) {
    identical++;
    return;
  }
  const { width, height } = a.info;
  if (width !== b.info.width || height !== b.info.height) {
    failures.push(`${file}: different sizes`);
    return;
  }
  const diff = Buffer.alloc(width * height * 3);
  let visible = 0;
  let max = 0;
  const box = [width, height, 0, 0];
  for (let pixel = 0; pixel < width * height; pixel++) {
    const at = pixel * 3;
    const delta = Math.max(
      Math.abs(a.data[at] - b.data[at]),
      Math.abs(a.data[at + 1] - b.data[at + 1]),
      Math.abs(a.data[at + 2] - b.data[at + 2])
    );
    max = Math.max(max, delta);
    const isDifferent = delta > visibleThreshold;
    if (isDifferent) {
      visible++;
      const x = pixel % width;
      const y = Math.floor(pixel / width);
      box[0] = Math.min(box[0], x);
      box[1] = Math.min(box[1], y);
      box[2] = Math.max(box[2], x);
      box[3] = Math.max(box[3], y);
    }
    diff[at] = isDifferent ? 255 : a.data[at] >> 2;
    diff[at + 1] = isDifferent ? 0 : a.data[at + 1] >> 2;
    diff[at + 2] = isDifferent ? 80 : a.data[at + 2] >> 2;
  }
  const percent = (visible / (width * height)) * 100;
  if (visible <= tolerance) {
    imperceptible.push(
      `${file}: ${visible} visible pixels, max difference ${max}/255`
    );
    return;
  }
  failures.push(
    `${file}: ${percent.toFixed(3)}% of pixels, max ${max}/255, area ${box.join(
      ','
    )}`
  );
  if (diffFolder) {
    await sharp({
      create: { width: width * 3, height, channels: 3, background: '#000' },
    })
      .composite([
        { input: path.join(reference, file), left: 0, top: 0 },
        { input: path.join(candidate, file), left: width, top: 0 },
        {
          input: diff,
          raw: { width, height, channels: 3 },
          left: width * 2,
          top: 0,
        },
      ])
      .png()
      .toFile(path.join(diffFolder, file));
  }
}

// What Tailwind 4 transitions on top of Tailwind 3. The outline always has the
// color of the text, transforms are split in several properties, and browsers
// don't animate the others.
const newTransitionProperties =
  /, (?:-webkit-backdrop-filter|outline-color|translate|scale|rotate|display|content-visibility|overlay|pointer-events|--tw-gradient-\w+)(?=[",])/g;

// The domain, and the way Next.js names assets and animations, don't matter
const normalize = (value, property) => {
  let text = JSON.stringify(value)?.replaceAll(
    /https?:\/\/[^"/]+\/_next\/static\/(?:media|immutable)\/([\w-]+)\.[^"\\]*\.(\w+)/g,
    '$1.$2'
  );
  if (property === 'animationName') {
    text = text?.replaceAll(
      /[\w-]+?_([a-z][\w-]*?)__\w+|[\w-]{6}_([a-z][\w-]*)/gi,
      '$1$2'
    );
  }
  if (property === 'transitionProperty') {
    text = text?.replaceAll(newTransitionProperties, '');
  }
  // Fully transparent shadows
  if (property === 'boxShadow') {
    text = text?.replaceAll('rgba(0, 0, 0, 0) 0px 0px 0px 0px, ', '');
  }
  // New lines in the source are the same as spaces in the page
  if (property === 'text') text = text?.replaceAll(String.raw`\n`, ' ');
  return text;
};

// Libraries leave empty elements without a size in the page, which can't be seen
const isVisible = ({ text, href, src, box }) =>
  Boolean(text || href || src || !box || box[2] > 0 || box[3] > 0);

async function compareElements(file) {
  const [a, b] = await Promise.all(
    [reference, candidate].map(async (folder) => {
      const list = JSON.parse(await readFile(path.join(folder, file), 'utf8'));
      return list.filter((element) => isVisible(element));
    })
  );
  if (a.length !== b.length) {
    failures.push(`${file}: ${a.length} elements became ${b.length}`);
    return;
  }
  const changes = new Map();
  for (const [index, before] of a.entries()) {
    const after = b[index];
    for (const key of Object.keys(before)) {
      const pairs =
        key === 'style'
          ? Object.keys(before.style).map((property) => [
              property,
              before.style[property],
              after.style[property],
            ])
          : [[key, before[key], after[key]]];
      const isAnimated = [before, after].some(
        ({ style }) => style && style.animationName !== 'none'
      );
      for (const [property, x, y] of pairs) {
        // How long an animation takes doesn't matter when there is none
        if (/^animation(Duration|Delay|Timing)/.test(property) && !isAnimated) {
          continue;
        }
        if (normalize(x, property) === normalize(y, property)) continue;
        const change = `${property}: ${normalize(x, property)} -> ${normalize(
          y,
          property
        )}`;
        const where = changes.get(change) ?? [];
        where.push(`<${before.tag}> ${before.text ?? ''}`.trim());
        changes.set(change, where);
      }
    }
  }
  if (changes.size === 0) {
    identical++;
    return;
  }
  failures.push(
    `${file}: ${changes.size} different values\n` +
      [...changes]
        .sort((x, y) => y[1].length - x[1].length)
        .slice(0, 12)
        .map(
          ([change, where]) =>
            `      ${change.slice(0, 220)} (${
              where.length
            }x, e.g. ${where[0].slice(0, 60)})`
        )
        .join('\n')
  );
}

for (const file of files) {
  if (!existsSync(path.join(candidate, file))) {
    failures.push(`${file}: missing`);
    continue;
  }
  const compare = file.endsWith('.png') ? compareImages : compareElements;
  await compare(file);
}
failures.push(...extraFiles.map((file) => `${file}: not in the reference`));

console.log(`${identical} of ${files.length} captures are identical`);
if (imperceptible.length > 0) {
  console.log(
    `\n${
      imperceptible.length
    } are practically identical:\n  ${imperceptible.join('\n  ')}`
  );
}
if (failures.length > 0) {
  console.log(`\n${failures.length} DIFFERENT:\n  ${failures.join('\n  ')}`);
  process.exitCode = 1;
}
if (files.length === 0) {
  console.log('Nothing to compare');
  process.exitCode = 1;
}
