import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/inter-tight';
import '@fontsource-variable/jetbrains-mono';
import './styles/base.css';
import './styles/atlas.css';
import './styles/world.css';
import { initSmoothScroll, revealHeadings, ScrollTrigger, gsap, prefersReducedMotion } from './kit/motion';
import { runLoader } from './kit/loader';
import { createCursor, type Cursor } from './kit/cursor';
import { createStage, type Stage } from './kit/stage';
import { maybeShowFps } from './kit/fps';
import { loadActivity, projectFractions, formatDay } from './scenes/activity';
import { renderMap } from './scenes/map';
import { coverSvg } from './scenes/cover';
import { initWorkPreview } from './scenes/preview';
import { buildWorld, type WorldHandle } from './world';
import { describeError, forceIsland, note, renderDebug, showIslandOff } from './kit/diag';
import { SplitText } from 'gsap/SplitText';
import { person, projects, reportPlaceholders } from './content';
import { fillShared } from './shared';

const activity = loadActivity();
const fractions = projectFractions(activity, projects.map((p) => p.date));
/** The island needs motion; under reduced motion the plain page is the site, unless ?island asks for it. */
const canWorld = !prefersReducedMotion() || forceIsland;

function fillPage() {
  fillShared();
  document.querySelector('[data-name]')!.textContent = person.name;
  document.querySelector('[data-statement]')!.textContent = person.statement;
  document.querySelector('[data-first-repo]')!.textContent = person.firstRepo.name
    ? `It starts with ${person.firstRepo.name}, ${person.firstRepo.date}.` : '';
  document.querySelector('[data-total]')!.textContent =
    `${activity.total.toLocaleString('en')} contributions from ${formatDay(activity.from)} to ${formatDay(activity.to)}.`;

  document.querySelector('[data-work]')!.innerHTML = projects.map((p, i) => `
    <li class="work__item" style="--accent-p:${p.accent}">
      <a href="./project.html?p=${p.slug}" class="work__link" data-cursor>
        <span class="work__thumb" aria-hidden="true">${coverSvg(p, { index: i, label: false })}</span>
        <span class="work__index">${String(i + 1).padStart(2, '0')}</span>
        <span class="work__title">${p.title}</span>
        <span class="work__summary">${p.summary}</span>
        <span class="work__year">${p.year}</span>
      </a>
    </li>`).join('');

  const about = document.querySelector('[data-bio]')!;
  about.innerHTML = person.bio.map((b) => `<p>${b}</p>`).join('');
  document.querySelector('[data-tools]')!.innerHTML = person.tools.map((t) => `<li>${t}</li>`).join('');
  const photo = document.querySelector<HTMLElement>('[data-photo]')!;
  photo.innerHTML = person.photo.src
    ? `<img src="${person.photo.src}" alt="${person.photo.alt}" width="600" height="750" loading="lazy">`
    : `<span class="about__mark" aria-hidden="true"><span>${person.name.split(' ').map((w) => w[0]).join('')}</span><i>26.85° N · 80.95° E</i></span>`;

  if (activity.sample && import.meta.env.DEV) {
    const badge = document.createElement('p');
    badge.className = 'sample-badge';
    badge.textContent = 'Sample data. Run npm run data to draw your real history.';
    document.body.append(badge);
  }
}

async function boot() {
  fillPage();
  reportPlaceholders();
  renderMap(document.querySelector('[data-map]')!, activity, projects, fractions);
  const root = document.documentElement;
  root.classList.add('is-flat');
  const lenis = initSmoothScroll();
  const cursor = createCursor();

  let world: WorldHandle | null = null;
  if (canWorld) {
    // A slow shader compile must not leave the visitor on the loader: give up after 15 s.
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('the 3D scene took too long to start')), 15000));
    const ready = Promise.race([startWorld(cursor), timeout]).catch((err) => {
      console.warn('The island could not start, showing the plain page instead.', err);
      root.classList.remove('is-world');
      root.classList.add('is-flat');
      showIslandOff(err instanceof Error && err.message.startsWith('the 3D') ? err.message : describeError(err));
      return null;
    });
    await runLoader(activity.total, ready);
    world = await ready;
  } else {
    await runLoader(activity.total, Promise.resolve());
    const q = new URLSearchParams(location.search); q.set('island', '');
    showIslandOff('your device is set to reduce motion', { retry: `?${q.toString().replace(/=(&|$)/g, '$1')}` });
  }
  renderDebug({ island: world ? `running (${root.dataset.backend})` : 'off' });

  const back = document.querySelector<HTMLButtonElement>('[data-back-island]')!;
  back.hidden = !world;

  const enterList = (section?: string) => {
    if (!world) return;
    world.pause(); world.hud.hide();
    root.classList.remove('is-world');
    root.classList.add('is-flat');
    lenis?.start();
    ScrollTrigger.refresh();
    const el = section ? document.querySelector<HTMLElement>(section) : null;
    if (el) { lenis ? lenis.scrollTo(el, { immediate: true }) : el.scrollIntoView(); el.querySelector<HTMLElement>('h2')?.focus?.(); }
    else window.scrollTo(0, 0);
  };
  const enterWorld = () => {
    if (!world) return;
    window.scrollTo(0, 0);
    lenis?.scrollTo(0, { immediate: true });
    lenis?.stop();
    root.classList.add('is-world');
    root.classList.remove('is-flat');
    world.hud.show(); world.resume();
  };
  worldNav = { enterList, enterWorld };
  back.addEventListener('click', enterWorld);
  document.querySelector('.skip-link')?.addEventListener('click', (e) => {
    if (!root.classList.contains('is-world')) return;
    e.preventDefault(); enterList('#work');
  });
  if (world) { lenis?.stop(); }

  playFlatOpening();
  revealHeadings();
  initWorkPreview(projects);
  revealPanels();
  maybeShowFps();
  ScrollTrigger.refresh();
}

let worldNav: { enterList(section?: string): void; enterWorld(): void } | null = null;

/** The island: built on the WebGPU stage (WebGL 2 fallback), shown over the page until the visitor asks for the list. */
async function startWorld(cursor: Cursor | null): Promise<WorldHandle> {
  const root = document.documentElement;
  root.classList.add('is-world');
  root.classList.remove('is-flat');
  const canvas = document.querySelector<HTMLCanvasElement>('[data-stage]')!;
  const stage: Stage = await createStage(canvas);
  const handle = buildWorld({
    stage, activity, fractions, projects, cursor,
    onList: (section) => worldNav?.enterList(section),
    onFail: (err) => { note(`island stopped: ${describeError(err)}`); showIslandOff(`it stopped while running (${describeError(err)})`); },
  });
  root.dataset.backend = stage.backend;
  note(`island started on ${stage.backend}`);
  return handle;
}

/** Without 3D: contour rings drift behind the name and the map draws itself in. */
function playFlatOpening() {
  const host = document.querySelector<HTMLElement>('.opening')!;
  const bg = document.createElement('div');
  bg.className = 'opening__contours';
  bg.setAttribute('aria-hidden', 'true');
  bg.innerHTML = coverSvg({ ...projects[1], slug: 'atlas-opening', accent: '#f2b36b' }, { index: 0, label: false });
  host.prepend(bg);
  if (prefersReducedMotion()) return;
  const name = document.querySelector<HTMLElement>('[data-name]')!;
  delete name.dataset.split;
  const split = SplitText.create(name, { type: 'chars', mask: 'chars' });
  gsap.timeline({ delay: 0.4 })
    .from(split.chars, { yPercent: 115, rotate: 6, duration: 1.4, ease: 'expo.out', stagger: 0.035 }, 0)
    .from('.opening__statement, .opening__meta, .eyebrow', { autoAlpha: 0, y: 24, duration: 1.2, ease: 'expo.out', stagger: 0.1 }, 0.4)
    .from('.opening__contours path', { autoAlpha: 0, scale: 0.85, transformOrigin: '55% 52%', duration: 2.4, ease: 'expo.out', stagger: 0.04 }, 0);
  gsap.to('.opening__contours svg', { yPercent: 18, scale: 1.12, ease: 'none',
    scrollTrigger: { trigger: host, start: 'top top', end: 'bottom top', scrub: true } });
  gsap.from('.map__canvas svg', { clipPath: 'inset(0 100% 0 0)', duration: 2.4, ease: 'expo.inOut',
    scrollTrigger: { trigger: '.map', start: 'top 80%', once: true } });
  gsap.from('.map__peak', { autoAlpha: 0, duration: 1.2, ease: 'expo.out', stagger: 0.1, delay: 1,
    scrollTrigger: { trigger: '.map', start: 'top 80%', once: true } });
}

/** Work rows, the photo and contact links ease in once as they scroll into view. */
function revealPanels() {
  if (prefersReducedMotion()) return;
  gsap.utils.toArray<HTMLElement>('.work__item').forEach((el, i) => {
    gsap.from(el, { autoAlpha: 0, y: 30, duration: 1, ease: 'expo.out', delay: (i % 4) * 0.06,
      scrollTrigger: { trigger: el, start: 'top 90%', once: true } });
  });
  gsap.from('.about__photo', { clipPath: 'inset(100% 0 0 0)', duration: 1.6, ease: 'expo.inOut',
    scrollTrigger: { trigger: '.about', start: 'top 70%', once: true } });
  gsap.from('.contact__list li', { autoAlpha: 0, y: 40, duration: 1.1, ease: 'expo.out', stagger: 0.08,
    scrollTrigger: { trigger: '.contact', start: 'top 80%', once: true } });
}

boot().catch((err) => {
  console.error(err);
  document.querySelector('[data-loader]')?.classList.add('is-done');
});
