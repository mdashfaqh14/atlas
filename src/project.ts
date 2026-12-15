import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/inter-tight';
import '@fontsource-variable/jetbrains-mono';
import './styles/base.css';
import './styles/editorial.css';
import { initSmoothScroll, gsap, prefersReducedMotion, revealHeadings } from './kit/motion';
import { createCursor } from './kit/cursor';
import { person, projects, lab, reportPlaceholders } from './content';
import { siteMenu } from './editorial/menu';
import { fillShared } from './shared';
import { coverHtml, coverSvg } from './scenes/cover';
import { stepsHtml, playSteps } from './scenes/steps';
import { goTo, startClock, fitText, splitChars, routeLinks, arriveFromVeil, rollLinks, magnetic, arriveFromExpand, scrollProgress, expandTo, sayHello, autoHideBar } from './editorial/common';

const slug = new URLSearchParams(location.search).get('p');
const index = projects.findIndex((p) => p.slug === slug);
if (index < 0) location.replace('./404.html');
const p = projects[Math.max(0, index)];
const nextIndex = (Math.max(0, index) + 1) % projects.length;
const next = projects[nextIndex];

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

const media = (m: { src: string; alt: string }, eager = false) => m.src.endsWith('.mp4')
  ? `<video src="${m.src}" muted loop playsinline autoplay aria-label="${m.alt}"></video>`
  : `<img src="${m.src}" alt="${m.alt}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" width="1380" height="864">`;
const hero = document.querySelector('[data-p-hero]')!;
const gallery = document.querySelector('[data-p-gallery]')!;
const fig = (inner: string, n: number, caption: string) =>
  `<figure>${inner}<figcaption class="mono"><span>Fig. ${String(n).padStart(2, '0')}</span><span>${caption}</span></figcaption></figure>`;
if (p.media.length) {
  hero.innerHTML = `<figure>${media(p.media[0], true)}</figure>`;
  gallery.innerHTML = p.media.slice(1).map((m, i) => fig(media(m), i + 1, m.alt)).join('');
} else if (p.steps?.length) {
  hero.innerHTML = `<figure>${coverSvg(p, { index, variant: 0, label: true })}</figure>`;
  gallery.classList.replace('case__gallery', 'case__steps');
  gallery.innerHTML = stepsHtml(p);
  playSteps(gallery as HTMLElement, prefersReducedMotion());
} else {
  hero.innerHTML = `<figure>${coverSvg(p, { index, variant: 0, label: true })}</figure>`;
  const studies = ['Contour study, wide', 'Contour study, near', 'Contour study, far'];
  gallery.innerHTML = [1, 2, 3].map((v, i) => fig(coverSvg(p, { index, variant: v, label: false }), i + 1, studies[i])).join('');
}

const nextLink = document.querySelector<HTMLAnchorElement>('[data-p-next]')!;
const nextCover = document.querySelector<HTMLElement>('[data-p-next-cover]')!;
const nextSvg = coverHtml(next, { index: nextIndex, variant: 0, label: false });
nextLink.href = `./project.html?p=${next.slug}`;
nextLink.setAttribute('aria-label', `Next project: ${next.title}`);
nextLink.querySelector('[data-p-next-title]')!.textContent = next.title;
nextLink.querySelector('[data-p-next-index]')!.textContent = `${String(nextIndex + 1).padStart(2, '0')} / ${String(projects.length).padStart(2, '0')}`;
nextCover.innerHTML = nextSvg;
nextLink.addEventListener('click', (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  expandTo(nextLink.href, next.title, nextCover, nextSvg);
});

fillShared();
reportPlaceholders();
startClock();
const lenis = initSmoothScroll();
createCursor();
siteMenu({ projects, lab, links: person.links, goTo, lock: lenis });
rollLinks('.bar__nav a, .contact__list a, .contact__base a');
magnetic('.contact__list a, .contact__base a, .case__link');
routeLinks();
scrollProgress();
autoHideBar();
sayHello();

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
  // The story: rule lines draw across, labels rise, each paragraph comes in line by line.
  gsap.utils.toArray<HTMLElement>('.case__block').forEach((el) => {
    gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 85%', once: true } })
      .from(el, { '--rule': 0, duration: 1.4, ease: 'expo.out' }, 0)
      .from(el.querySelectorAll('h2 > *'), { yPercent: 120, duration: 1, ease: 'expo.out', stagger: 0.06 }, 0.1);
  });
  revealHeadings('.case__block p');
  // Pictures open like a shutter while the image inside settles from close up.
  gsap.utils.toArray<HTMLElement>('.case__gallery figure').forEach((el) => {
    const inner = el.firstElementChild as HTMLElement;
    gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 88%', once: true } })
      .fromTo(el, { clipPath: 'inset(100% 0% 0% 0% round 6px)' }, { clipPath: 'inset(0% 0% 0% 0% round 6px)', duration: 1.4, ease: 'expo.inOut' }, 0)
      .fromTo(inner, { scale: 1.4 }, { scale: 1, duration: 1.9, ease: 'expo.out' }, 0.15)
      .from(el.querySelectorAll('figcaption > *'), { yPercent: 120, autoAlpha: 0, duration: 0.9, ease: 'expo.out', stagger: 0.06 }, 0.7);
    gsap.fromTo(inner, { yPercent: -5 }, { yPercent: 5, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
  });
  gsap.to('.case__hero figure > *', { yPercent: 8, scale: 1.08, ease: 'none', scrollTrigger: { trigger: '.case__hero', start: 'top bottom', end: 'bottom top', scrub: true } });
  // The next project waits at the end: its cover opens as you reach it, its name rises.
  const nextChars = splitChars(document.querySelector<HTMLElement>('[data-p-next-title]')!);
  gsap.from(nextChars, { yPercent: 110, duration: 1.1, ease: 'expo.out', stagger: 0.03, scrollTrigger: { trigger: '.case__next', start: 'top 80%', once: true } });
  gsap.fromTo(nextCover, { clipPath: 'inset(22% 30% 22% 30% round 6px)' }, {
    clipPath: 'inset(0% 0% 0% 0% round 6px)', ease: 'none',
    scrollTrigger: { trigger: nextCover, start: 'top bottom', end: 'center 60%', scrub: true },
  });
})();
