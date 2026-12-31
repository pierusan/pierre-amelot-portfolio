# Visual comparison

Checks that two versions of the website look and move the same, for example the
live one and a build with upgraded dependencies.

`capture.mjs` opens every page on desktop, tablet, and mobile. It scrolls
through them, plays the animations, hovers, clicks, and changes page, and takes
a screenshot at each step. It also saves the position and the computed style of
every element. `compare.mjs` lists everything that differs between two of these
captures.

```bash
# The live website is captured twice: which frame of an animation ends up in a
# screenshot isn't always the same
IMAGES=/tmp/images node tests/visual/capture.mjs https://www.pierreamelot.com /tmp/live1
IMAGES=/tmp/images node tests/visual/capture.mjs https://www.pierreamelot.com /tmp/live2

npm run build && npm run start
node tests/visual/capture.mjs http://localhost:3000 /tmp/local

node tests/visual/compare.mjs /tmp/live1,/tmp/live2 /tmp/local /tmp/differences
```

**Go easy on the live website.** On December 31, 2026, these screenshots used up
the monthly image allowance of Vercel, and broke images for visitors (see
"Images" in the main README). `IMAGES` is the folder where images are kept, so
that each one is only requested once. It's required for anything that isn't
local. Keep the captures of the live website and reuse them, rather than making
new ones.

Side by side images of what changed are in the last folder. To only run some
scenarios, add parts of their names at the end of a capture command, separated
by commas, such as `home-motion,hypnovr-mobile`.

What isn't covered:

- Only three widths are captured: 390, 900, and 1440 pixels. After a change to
  Tailwind or its breakpoints, change `viewports` in `capture.mjs` to check
  others too, such as 1100 and 1920.
- The clock is controlled by the script, and there is no graphics card. It
  doesn't tell if the animations are smooth on a real device.
- Animated images and videos are replaced by a still image. It only checks that
  they are still animated.
- The number of years in the introduction is hidden, because it's computed when
  the website is built.
- Requests to `/stats` are blocked to leave the analytics alone.
