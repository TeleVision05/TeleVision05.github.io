import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let lenis: Lenis | null = null;

/**
 * Lenis is the site's only smooth-scroll engine, driven by GSAP's ticker and feeding
 * ScrollTrigger. Off under reduced motion.
 */
export function initSmoothScroll() {
  if (lenis || reducedMotion()) return;
  lenis = new Lenis({ duration: 1.05, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  const raf = (time: number) => lenis?.raf(time * 1000);
  gsap.ticker.add(raf);
  gsap.ticker.lagSmoothing(0);

  // In-page anchors go through Lenis so the header offset and easing stay consistent.
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href*="#"]');
    if (!a || a.origin !== location.origin || a.pathname !== location.pathname) return;
    const target = a.hash && document.querySelector(a.hash);
    if (!target) return;
    e.preventDefault();
    lenis?.scrollTo(target as HTMLElement, { offset: -80 });
    history.pushState(null, '', a.hash);
  });

  // Media and fonts change the page height after first layout.
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
  window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });

  window.addEventListener('pagehide', () => {
    gsap.ticker.remove(raf);
    lenis?.destroy();
    lenis = null;
    ScrollTrigger.killAll();
  });
}

/**
 * Splits a heading into words for a staggered reveal. The heading keeps its accessible
 * name through aria-label; the split words are hidden from assistive technology.
 */
export function splitWords(el: HTMLElement): HTMLElement[] {
  const text = el.textContent?.trim() ?? '';
  el.setAttribute('aria-label', text);
  el.textContent = '';
  return text.split(/\s+/).map((word, i, all) => {
    const mask = document.createElement('span');
    mask.className = 'word-mask';
    mask.setAttribute('aria-hidden', 'true');
    const inner = document.createElement('span');
    inner.className = 'word';
    inner.textContent = word;
    mask.append(inner);
    el.append(mask);
    if (i < all.length - 1) el.append(' ');
    return inner;
  });
}

/**
 * Section choreography: headings marked data-split (outside the hero) rise word by word as
 * they enter, and elements marked data-reveal rise in batches as they reach the viewport.
 * Content is visible without JS: the hidden start state applies only after the `motion`
 * class is set here.
 */
export function initReveals() {
  if (reducedMotion()) return;
  document.documentElement.classList.add('motion');
  document.querySelectorAll<HTMLElement>('.section-head [data-split]').forEach((heading) => {
    const words = splitWords(heading);
    gsap.from(words, {
      yPercent: 115,
      duration: 0.9,
      stagger: 0.07,
      ease: 'power3.out',
      scrollTrigger: { trigger: heading, start: 'top 88%', once: true },
    });
  });
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 92%',
    once: true,
    onEnter: (els) =>
      gsap.to(els, {
        opacity: 1,
        y: 0,
        duration: 0.8,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform',
      }),
  });
}
