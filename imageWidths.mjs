// Widths that every image is available in. The browser picks the best one for its
// screen. Used by next.config.mjs and scripts/optimizeImages.mjs
export const smallImageWidths = [16, 32, 48, 64, 96, 128, 256, 384];
export const screenImageWidths = [640, 750, 828, 1080, 1200, 1920, 2048, 3840];
export const imageWidths = [...smallImageWidths, ...screenImageWidths];
