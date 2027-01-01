export { generateStaticParams, ProjectPage as default } from './ProjectPage';

// Every project page is generated at build time. Any other URL is a 404.
export const dynamicParams = false;
