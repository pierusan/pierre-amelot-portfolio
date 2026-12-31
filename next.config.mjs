import { fileURLToPath } from 'node:url';
import createMDX from '@next/mdx';
import { screenImageWidths, smallImageWidths } from './imageWidths.mjs';

const withMDX = createMDX({
  extension: /\.mdx?$/,
  options: {
    remarkPlugins: [],
    // Turbopack needs the names of the plugins rather than their functions
    rehypePlugins: [
      // Add ids to headings (to link to them in the ToC)
      'rehype-slug',
      // Export the file table of contents during compilation. This is more
      // flexible than the approach of https://github.com/remarkjs/remark-toc
      // which injects it directly as a unordered list in the markdown. If we
      // need to use the ToC in the markdown, it can be still be passed as a
      // prop to the MDX component.
      [
        fileURLToPath(new URL('rehypeExportToc.mjs', import.meta.url)),
        { namedExport: 'tableOfContents' },
      ],
    ],
  },
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Configure `pageExtensions` to include MDX files
  pageExtensions: ['js', 'jsx', 'mdx', 'ts', 'tsx'],
  // It should have been enabled by default by Next 13 but it doesn't seem to be
  // the case. Enabling it to follow the best practices from React 18 (e.g.
  // mounting components twice to catch bugs)
  reactStrictMode: true,
  // https://docs.pmnd.rs/react-three-fiber/getting-started/installation#next.js-13.1-or-latest-version
  transpilePackages: ['three'],
  // Images are resized once by scripts/optimizeImages.mjs and served as plain
  // files, instead of being optimized by Vercel on demand (which is what
  // `next/image` does by default).
  //
  // Don't go back to the default. On December 31, 2026 it broke most images of the
  // live website on phones and Retina screens. What happened:
  // - Vercel's free plan allows 5,000 transformations and 100,000 "cache writes"
  //   (blocks of stored data) a month, shared by all the projects of the account
  // - the storage bucket sends `cache-control: max-age=3600`, so Vercel threw the
  //   results away after an hour and did it all again for the next visitor. A
  //   hundred images that never change were enough to reach 80,000 cache writes
  // - comparing the live website with an upgrade (tests/visual) then loaded every
  //   image dozens of times in an afternoon: 103,000 cache writes and 5,100
  //   transformations
  // - above the allowance, Vercel answers "402 Payment Required" for every size
  //   that isn't in its cache, and the image is broken
  // A longer cache (`minimumCacheTTL`) only makes this slower to happen.
  images: {
    loader: 'custom',
    loaderFile: './imageLoader.ts',
    imageSizes: smallImageWidths,
    deviceSizes: screenImageWidths,
  },
  // The names of these files change with their content, so browsers can keep them
  // forever
  headers: () => [
    {
      source: '/images/:path*',
      headers: [
        {
          key: 'Cache-Control',
          value: 'public, max-age=31536000, immutable',
        },
      ],
    },
  ],
  typedRoutes: true,
  turbopack: {
    rules: {
      // SVG files are imported as React components with SVGR, except for the ones
      // ending in ?url
      '*.svg': [
        {
          condition: { not: { query: /url/ } },
          loaders: ['@svgr/webpack'],
          as: '*.js',
        },
      ],
    },
  },
};

export default withMDX(nextConfig);
