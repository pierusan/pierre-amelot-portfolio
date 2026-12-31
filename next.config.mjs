import { fileURLToPath } from 'node:url';
import createMDX from '@next/mdx';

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
  images: {
    // Next.js only allows 75 by default, and silently lowers higher values
    qualities: [75, 100],
    // Defaults of Next.js 14. 16 was removed since then
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    // Keep optimized images for 31 days. The storage bucket only allows an hour,
    // so the same few images were optimized again all day long, which used up the
    // allowance of Vercel. To replace an image, upload it with another name.
    minimumCacheTTL: 60 * 60 * 24 * 31,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'storage.googleapis.com',
        port: '',
        pathname: '/pierre-portfolio-assets/pierre-portfolio-v2/**',
      },
    ],
  },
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
