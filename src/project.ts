import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/inter-tight';
import '@fontsource-variable/jetbrains-mono';
import './styles/base.css';
import './styles/editorial.css';
import { initSmoothScroll, gsap, prefersReducedMotion } from './kit/motion';
import { createCursor } from './kit/cursor';
import { projects, reportPlaceholders } from './content';
import { fillShared } from './shared';
import { coverSvg } from './scenes/cover';
import { startClock, fitText, splitChars, routeLinks, arriveFromVeil, rollLinks, magnetic, arriveFromExpand, scrollProgress } from './editorial/common';

const slug = new URLSearchParams(location.search).get('p');
const index = projects.findIndex((p) => p.slug === slug);
if (index < 0) location.replace('./404.html');
const p = projects[Math.max(0, index)];
const next = projects[(index + 1) % projects.length];

document.title = `${p.title} · Md Ashfaq`;
document.querySelector('meta[name="description"]')?.setAttribute('content', p.summary);

const set = (sel: string, text: string) => document.querySelectorAll(sel).forEach((el) => { el.textContent = text; });
set('[data-p-index]', `${String(index + 1).padStart(2, '0')} / ${String(projects.length).padStart(2, '0')}`);
set('[data-p-title]', p.title);
set('[data-p-summary]', p.summary);
set('[data-p-year], [data-p-year2]', p.year);
set('[data-p-role], [data-p-role2]', p.role);
set('[data-p-problem]', p.problem);
set('[data-p-built]', p.built);
set('[data-p-learned]', p.learned);
set('[data-p-tools]', p.tools.join(', '));

const live = document.querySelector<HTMLAnchorElement>('[data-p-link]')!;
if (p.link) { live.href = p.link; if (p.linkLabel) live.textContent = p.linkLabel; } else live.hidden = true;

const media = (m: { src: string; alt: string }) => m.src.endsWith('.mp4')
  ? `<video src="${m.src}" muted loop playsinline autoplay aria-label="${m.alt}"></video>`
  : `<img src="${m.src}" alt="${m.alt}" loading="lazy">`;
const hero = document.querySelector('[data-p-hero]')!;
const gallery = document.querySelector('[data-p-gallery]')!;
if (p.media.length) {
  hero.innerHTML = `<figure>${media(p.media[0])}</figure>`;
  gallery.innerHTML = p.media.slice(1).map((m) => `<figure>${media(m)}</figure>`).join('');
} else {
  hero.innerHTML = `<figure>${coverSvg(p, { index, variant: 0, label: true })}</figure>`;
  gallery.innerHTML = [1, 2, 3].map((v) => `<figure>${coverSvg(p, { index, variant: v, label: false })}</figure>`).join('');
}

const nextLink = document.querySelector<HTMLAnchorElement>('[data-p-next]')!;
nextLink.href = `./project.html?p=${next.slug}`;
nextLink.dataset.go = next.title;
nextLink.querySelector('[data-p-next-title]')!.textContent = next.title;

fillShared();
reportPlaceholders();
startClock();
initSmoothScroll();
createCursor();
rollLinks('.bar__nav a, .contact__list a, .contact__base a');
magnetic('.contact__list a, .contact__base a, .case__link');
routeLinks();
scrollProgress();

const title = document.querySelector<HTMLElement>('[data-p-title]')!;
fitText(title);

(async () => {
  const expanded = await arriveFromExpand(document.querySelector<HTMLElement>('.case__hero figure'));
  if (!expanded) await arriveFromVeil();
  if (prefersReducedMotion()) return;
  const chars = splitChars(title);
  gsap.timeline()
    .from(chars, { yPercent: 110, duration: 1.2, ease: 'expo.out', stagger: 0.035 }, 0)
    .from('.case__meta > *, .case__lede > *', { y: 30, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.08 }, 0.3);
  if (!expanded) gsap.from('.case__hero figure', { clipPath: 'inset(18% 8% 0 8% round 6px)', duration: 1.6, ease: 'expo.out', delay: 0.4 });
  gsap.utils.toArray<HTMLElement>('.case__block, .case__gallery figure').forEach((el) => {
    gsap.from(el, { y: 60, autoAlpha: 0, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 88%', once: true } });
  });
  gsap.to('.case__hero figure > *', { yPercent: 8, scale: 1.08, ease: 'none', scrollTrigger: { trigger: '.case__hero', start: 'top bottom', end: 'bottom top', scrub: true } });
})();
