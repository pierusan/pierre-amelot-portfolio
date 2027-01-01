# Visual comparison

Compares two versions of the website, for example the live one and a build with
upgraded dependencies. Not part of CI, only for big upgrades.

`capture.mjs` opens every page on desktop, tablet, and mobile, plays the
animations, clicks around, and saves screenshots and styles. `compare.mjs` lists
what differs between two captures, with side by side images in the last folder.

```bash
IMAGES=/tmp/images node tests/visual/capture.mjs https://www.pierreamelot.com /tmp/live

npm run build && npm run start
IMAGES=/tmp/images node tests/visual/capture.mjs http://localhost:3000 /tmp/local

node tests/visual/compare.mjs /tmp/live /tmp/local /tmp/differences
```

- **Capture the live website once, and reuse it.** Doing it again and again used
  up the image allowance of Vercel, and broke the live images (see `images` in
  `next.config.mjs`). `IMAGES` is where images are kept, to only load them once
- To only run some scenarios, add parts of their names at the end of a capture
  command, such as `home-motion,hypnovr-mobile`
- It doesn't tell if animations are smooth on a real device, and it replaces
  animated images and videos with a still image
