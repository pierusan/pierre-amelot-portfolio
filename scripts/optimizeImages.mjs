/* eslint-disable no-console */
// Resizes images of the storage bucket to every width that the website uses, and
// saves them in public/images. They're committed to the repository and served as
// they are, so that Vercel has nothing to optimize. See "Images" in README.md
//
// npm run images -- <image name> [<other image name> ...]
//
// The names are the ones of remoteMedia.json. Running it again for an image
// replaces its files.
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { imageWidths } from '../imageWidths.mjs';

const root = path.join(import.meta.dirname, '..');
const outputFolder = path.join(root, 'public/images');
const mediaFolder = path.join(root, 'app/_common/components/RemoteMedia');
const manifestFile = path.join(mediaFolder, 'optimizedImages.json');

// Same as what Next.js and Vercel use by default
const defaultQuality = 75;
const qualities = { oust_da_10_calibrated_reflectivity: 100 };

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const { images } = readJson(path.join(mediaFolder, 'remoteMedia.json'));
const manifest = existsSync(manifestFile) ? readJson(manifestFile) : {};

async function download(name) {
  // To reuse images that were already downloaded
  const file = path.basename(decodeURIComponent(images[name].src));
  const local = process.env.ORIGINALS && path.join(process.env.ORIGINALS, file);
  if (local && existsSync(local)) return readFileSync(local);
  const response = await fetch(images[name].src);
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

async function optimize(name) {
  const original = await download(name);
  const { width, pages = 1 } = await sharp(original).metadata();
  const quality = qualities[name] ?? defaultQuality;
  // Files are cached forever by browsers, so a new image needs a new name
  const hash = createHash('sha256')
    .update(original)
    .update(`${quality}`)
    .digest('hex')
    .slice(0, 8);
  const folder = `${name}-${hash}`;
  const files = {};
  if (pages > 1) {
    // Resizing animations makes them blurry and heavy, so keep all their pixels
    files.animated = await sharp(original, { animated: true })
      .webp({ lossless: true, effort: 4 })
      .toBuffer();
  } else {
    for (const targetWidth of imageWidths) {
      // Images are never enlarged, so all the larger widths use the same file
      const isLast = targetWidth >= width;
      files[isLast ? 'full' : targetWidth] = await sharp(original)
        .rotate()
        .resize({ width: Math.min(targetWidth, width) })
        .webp({ quality })
        .toBuffer();
      if (isLast) break;
    }
  }
  if (manifest[name]) {
    rmSync(path.join(outputFolder, manifest[name].folder), {
      recursive: true,
      force: true,
    });
  }
  mkdirSync(path.join(outputFolder, folder), { recursive: true });
  let size = 0;
  for (const [file, content] of Object.entries(files)) {
    size += content.length;
    writeFileSync(path.join(outputFolder, folder, `${file}.webp`), content);
  }
  manifest[name] =
    pages > 1 ? { folder, animated: true } : { folder, fullWidth: width };
  console.log(`${name}: ${Math.round(size / 1000)} kB`);
}

const names = process.argv.slice(2);
if (names.length === 0) throw new Error('Pass the names of the images');
const unknown = names.filter((name) => !(name in images));
if (unknown.length > 0) {
  throw new Error(`Not in remoteMedia.json: ${unknown.join(', ')}`);
}

const queue = [...names];
await Promise.all(
  Array.from({ length: availableParallelism() }, async () => {
    while (queue.length > 0) await optimize(queue.shift());
  })
);
const sorted = Object.fromEntries(
  Object.entries(manifest).toSorted(([a], [b]) => a.localeCompare(b))
);
writeFileSync(manifestFile, `${JSON.stringify(sorted, undefined, 2)}\n`);
