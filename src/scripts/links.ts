/**
 * Every link that leaves this site opens in a new tab, including links written inside the
 * project write-ups. Same-site links, in-page anchors and mailto: links are left alone.
 */
// Other apps live on the same host (television05.github.io/lumina/ and /Relighting/), so a
// same-host link only counts as part of this site when it is one of these routes.
const OWN_PAGES = /^\/(?:$|projects\/|play\/|media\/|404)/;

export function initExternalLinks() {
  document.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((a) => {
    if (!/^https?:$/.test(a.protocol)) return;
    if (a.origin === location.origin && OWN_PAGES.test(a.pathname)) return;
    a.target = '_blank';
    const rel = new Set(a.rel.split(/\s+/).filter(Boolean));
    rel.add('noopener');
    a.rel = [...rel].join(' ');
  });
}
