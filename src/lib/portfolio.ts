import type { Project } from './projects';
import { mediaFor } from './media';

/** The `site` from astro.config.mjs, without a trailing slash. */
export const SITE = String(import.meta.env.SITE).replace(/\/$/, '');

/** Where the printable portfolio lives, and the PDF that is printed from it at build time. */
export const PORTFOLIO_PAGE = '/portfolio/';
export const PORTFOLIO_PDF = '/portfolio.pdf';

export type DocLink = { label: string; href: string; text: string };

/** A URL as a reader would type it from paper: no scheme, no trailing slash. */
export function shortUrl(href: string): string {
  return href.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
}

/**
 * Links for one project in the document. They are absolute, because a PDF has no site
 * to resolve a relative link against, and each shows its URL so it still works on paper.
 */
export function docLinksFor(p: Project): DocLink[] {
  const d = p.data;
  const page = `${SITE}/projects/${p.id}/`;
  const out: DocLink[] = [];
  const hasVideo = mediaFor(p.id).videos.length > 0;
  if (d.play) out.push({ label: 'Play in browser', href: `${page}#demo`, text: shortUrl(page) });
  else if (d.live) out.push({ label: 'Live demo', href: `${page}#demo`, text: shortUrl(page) });
  else out.push({ label: hasVideo ? 'Video' : 'Project page', href: page, text: shortUrl(page) });
  if (d.repo && !d.repoPrivate) out.push({ label: 'Source', href: d.repo, text: shortUrl(d.repo) });
  return out;
}
