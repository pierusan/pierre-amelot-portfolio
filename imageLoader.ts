// Gives the URL of an image for each width, see `images` in next.config.mjs.
// `src` comes from RemoteImage, either
// - https://<bucket>/<folder>?full=<width of the original>
// - https://<bucket>/<folder>/animated.webp, which only has one size
export default function imageLoader({
  src,
  width,
}: {
  src: string;
  width: number;
}) {
  const [folder, fullWidth] = src.split('?full=');
  if (!fullWidth) return src;
  return `${folder}/${width >= Number(fullWidth) ? 'full' : width}.webp`;
}
