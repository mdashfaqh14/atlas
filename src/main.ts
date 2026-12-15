import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/inter-tight';
import '@fontsource-variable/jetbrains-mono';
import './styles/base.css';
import './styles/editorial.css';
import { initSmoothScroll, ScrollTrigger, gsap, prefersReducedMotion } from './kit/motion';
import { runLoader } from './kit/loader';
import { createCursor } from './kit/cursor';
import { loadActivity, formatDay } from './scenes/activity';
import { coverHtml, coverSource } from './scenes/cover';
import { createCommitName } from './editorial/commits';
import { goTo, startClock, splitChars, routeLinks, revealOnScroll, arriveFromVeil, rollLinks, magnetic, expandTo, scrollProgress, sayHello, autoHideBar } from './editorial/common';
import { person, projects, lab, reportPlaceholders } from './content';
import { fillShared } from './shared';
import { siteMenu } from './editorial/menu';

const activity = loadActivity();
const still = prefersReducedMotion();
const touch = window.matchMedia('(hover: none), (pointer: coarse)').matches;
const ACCENT = '#ff5a1f';

/** Says plainly what the squares are, and what is lit. */
function graphCaption() {
  const total = activity.total.toLocaleString('en');
  if (activity.sample) return `Sample data, not mine yet · ${total} made-up contributions`;
  const first = activity.days.find((d) => d.count > 0);
  const lit = first ? ` · lit up since ${formatDay(first.date)}` : '';
  return `Every square is a day on my GitHub · ${total} contributions in the last year${lit}`;
}

function fillPage() {
  fillShared();
  document.querySelector('[data-name]')!.textContent = person.name;
  // One word of the statement in italic serif.
  document.querySelector('[data-statement]')!.innerHTML = person.statement.replace(/\bmove\b/, '<em>move</em>');
  document.querySelector('[data-graph-caption]')!.textContent = graphCaption();
  document.querySelector('[data-work-count]')!.textContent = `${projects.length} projects`;

  document.querySelector('[data-work]')!.innerHTML = projects.map((p, i) => `
    <li class="index__item">
      <a class="row" href="./project.html?p=${p.slug}" data-i="${i}" data-cursor data-cursor-label="View">
        <span class="row__n mono">${String(i + 1).padStart(2, '0')}</span>
        <span class="row__title"><span class="row__word">${p.title}</span></span>
        <span class="row__sum">${p.summary}</span>
        <span class="row__year mono">${p.year}</span>
        <span class="row__thumb" aria-hidden="true">${coverHtml(p, { index: i, label: false })}</span>
      </a>
    </li>`).join('');
  document.querySelector('[data-float-stack]')!.innerHTML = projects.map((p, i) =>
    `<figure class="float__item">${coverHtml(p, { index: i, label: false })}<figcaption class="mono">${p.role} · ${p.year}</figcaption></figure>`).join('');

  document.querySelector('[data-lab-count]')!.textContent = `${lab.length} live sites`;
  document.querySelector('[data-lab]')!.innerHTML = lab.map((l, i) => `
    <li class="lab__card">
      <a class="lab__link" href="${l.link}" target="_blank" rel="noopener" data-cursor data-cursor-label="Open ↗">
        <span class="lab__shot"><img src="${l.src}" alt="The ${l.title} home page" width="1024" height="641" loading="lazy" decoding="async" draggable="false"></span>
        <span class="lab__meta mono"><span>${String(i + 1).padStart(2, '0')}</span><span>${l.kind}</span><span>${l.year}</span></span>
        <span class="lab__title">${l.title}<span class="lab__arrow" aria-hidden="true">↗</span></span>
        <span class="lab__note">${l.note}</span>
      </a>
    </li>`).join('') + `
    <li class="lab__card lab__card--end">
      <a class="lab__link lab__more" href="${person.links.github}" target="_blank" rel="noopener" data-cursor data-cursor-label="GitHub ↗">
        <span class="lab__more-big">More on<br><em>GitHub</em> ↗</span>
        <span class="mono">Every site here is an open repository</span>
      </a>
    </li>`;

  document.querySelector('[data-bio]')!.innerHTML = person.bio.map((b) => `<p>${b}</p>`).join('');
  document.querySelector('[data-tools]')!.textContent = person.tools.join(', ');
  const photo = document.querySelector<HTMLElement>('[data-photo]')!;
  photo.innerHTML = person.photo.src
    ? `<img src="${person.photo.src}" alt="${person.photo.alt}" width="600" height="750" loading="lazy">`
    : `<span class="about__initials" aria-hidden="true">${person.name.split(' ').map((w) => w[0]).join('')}</span><span class="mono">26.85° N · 80.95° E</span>`;

  // The manifesto, word by word, from the first line of the bio's craft.
  const manifesto = 'Type that reacts. Pictures that bend under your hand. Transitions that carry you from one idea to the next.';
  document.querySelector('[data-manifesto]')!.innerHTML = manifesto.split(' ').map((w) =>
    `<span class="w${/reacts|bend|carry/.test(w) ? ' w--em' : ''}">${w}</span>`).join(' ');

  const words = ['Websites that move', 'Tools for people who build them', 'Made in Lucknow', 'Open to work in 2027'];
  const run = words.map((w) => `<span>${w}</span><i aria-hidden="true">✳</i>`).join('');
  document.querySelector('[data-marquee-track]')!.innerHTML = `<div class="marquee__run">${run}</div><div class="marquee__run">${run}</div>`;
}

/** The commit graph gathers into the name, then spreads back as the hero scrolls away. */
async function startHero() {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-cells]')!;
  await document.fonts.load('800 100px "Inter Tight Variable"').catch(() => undefined);
  const name = createCommitName(canvas, activity, 'ASHFAQ', {
    empty: '#242322',
    levels: ['#5a2a17', '#9a3b18', '#d8501c', ACCENT],
  }, still);
  const tip = document.querySelector<HTMLElement>('[data-tip]')!;
  name.onHover((label, x, y) => {
    tip.textContent = label ?? '';
    tip.classList.toggle('is-on', !!label);
    if (label) tip.style.transform = `translate(${x}px, ${y}px)`;
  });
  if (!still) {
    ScrollTrigger.create({
      trigger: '[data-hero]', start: 'top top', end: 'bottom bottom', scrub: true,
      onUpdate: (st) => {
        const p = st.progress;
        name.setMorph(Math.min(1, p * 1.6));
        document.documentElement.style.setProperty('--hero-p', p.toFixed(3));
      },
    });
  }
  return name;
}

/** Size every work title the same, so the longest one still fits at its boldest. */
function fitRows() {
  const index = document.querySelector<HTMLElement>('[data-work]')!;
  const fit = () => {
    index.classList.add('is-measuring');
    let k = Infinity;
    index.querySelectorAll<HTMLElement>('.row__word').forEach((w) => {
      const box = w.parentElement!.clientWidth;
      k = Math.min(k, (100 * box) / Math.max(1, w.scrollWidth));
    });
    index.classList.remove('is-measuring');
    const cap = Math.min(190, Math.max(41.6, 16 + 0.1 * window.innerWidth));
    index.style.setProperty('--row-size', `${Math.min(cap, k * 0.98).toFixed(1)}px`);
  };
  fit();
  document.fonts.ready.then(fit);
  new ResizeObserver(fit).observe(index);
}

/** Each title in the work list: covers follow the pointer, the row fills orange. */
function startWork() {
  const float = document.querySelector<HTMLElement>('[data-float]')!;
  const stack = document.querySelector<HTMLElement>('[data-float-stack]')!;
  if (still) return;
  if (touch) { startWorkTouch(); return; }
  const fx = gsap.quickTo(float, 'x', { duration: 0.6, ease: 'power3.out' });
  const fy = gsap.quickTo(float, 'y', { duration: 0.6, ease: 'power3.out' });
  const rot = gsap.quickTo(float, 'rotation', { duration: 0.8, ease: 'power3.out' });
  let lastX = 0, lastY = 0, shown = false;
  let gl: import('./editorial/coverfx').CoverFx | null = null;
  // The WebGL cover is fetched only here, for mouse users, after the page is up.
  import('./editorial/coverfx').then(({ createCoverFx }) =>
    createCoverFx(float, projects.map((p, i) => coverSource(p, i)), gsap))
    .then((fxLayer) => { gl = fxLayer; })
    .catch(() => undefined);
  window.addEventListener('pointermove', (e) => {
    fx(e.clientX); fy(e.clientY);
    rot(Math.max(-12, Math.min(12, (e.clientX - lastX) * 0.6)));
    gl?.push(e.clientX - lastX, e.clientY - lastY);
    lastX = e.clientX; lastY = e.clientY;
  }, { passive: true });
  document.querySelectorAll<HTMLAnchorElement>('.row').forEach((row) => {
    const i = Number(row.dataset.i);
    const chars = splitChars(row.querySelector('.row__word')!);
    row.addEventListener('pointerenter', () => {
      gl?.show(i);
      gsap.to(stack, { yPercent: -100 * i, duration: shown ? 0.7 : 0, ease: 'expo.out' });
      if (!shown) gsap.fromTo(float, { scale: 0.6, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.5, ease: 'expo.out' });
      shown = true;
      gsap.to(chars, { '--w': 820, yPercent: -6, duration: 0.5, ease: 'expo.out', stagger: { each: 0.02, from: 'start' } });
    });
    row.addEventListener('pointerleave', () => {
      gsap.to(chars, { '--w': 420, yPercent: 0, duration: 0.6, ease: 'expo.out', stagger: { each: 0.015, from: 'end' } });
    });
  });
  document.querySelector('[data-work]')!.addEventListener('pointerleave', () => {
    shown = false;
    gsap.to(float, { scale: 0.6, autoAlpha: 0, duration: 0.35, ease: 'power2.in' });
  });
}

/**
 * Phones: the cover in the middle of the screen comes alive. Its title goes
 * heavy, the picture bends with the speed of the scroll and with sideways
 * swipes, the last cover melts into the new one, and a tap sends a ripple out.
 * One WebGL canvas moves from cover to cover, fetched once the page is idle.
 */
function startWorkTouch() {
  const rows = [...document.querySelectorAll<HTMLAnchorElement>('.row')];
  const thumbs = rows.map((r) => r.querySelector<HTMLElement>('.row__thumb')!);
  if (!thumbs.length || thumbs.some((t) => !t)) return;
  const words = rows.map((r) => splitChars(r.querySelector('.row__word')!));
  let gl: import('./editorial/coverfx').CoverFx | null = null;
  let active = -1;
  const focus = (i: number) => {
    if (i === active) return;
    if (active >= 0) {
      rows[active].classList.remove('is-live');
      gsap.to(words[active], { '--w': 420, yPercent: 0, duration: 0.6, ease: 'expo.out', stagger: { each: 0.015, from: 'end' } });
    }
    active = i;
    rows[i].classList.add('is-live');
    gsap.to(words[i], { '--w': 820, yPercent: -6, duration: 0.5, ease: 'expo.out', stagger: { each: 0.02, from: 'start' } });
    if (gl) { gl.moveTo(thumbs[i]); gl.show(i); }
  };
  // A thin line across the middle of the screen picks the live row.
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) focus(rows.indexOf(e.target as HTMLAnchorElement));
  }, { rootMargin: '-48% 0px -48% 0px' });
  rows.forEach((r) => io.observe(r));

  const load = () => import('./editorial/coverfx').then(({ createCoverFx }) =>
    createCoverFx(thumbs[Math.max(0, active)], projects.map((p, i) => coverSource(p, i)), gsap))
    .then((fxLayer) => {
      gl = fxLayer;
      if (gl && active >= 0) { gl.moveTo(thumbs[active]); gl.show(active); }
    })
    .catch(() => undefined);
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  const later = () => (idle ? idle(() => load(), { timeout: 1500 }) : setTimeout(load, 800));
  if (document.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true });

  let lastY = window.scrollY;
  window.addEventListener('scroll', () => {
    const dy = window.scrollY - lastY;
    lastY = window.scrollY;
    if (Math.abs(dy) < 200) gl?.push(0, -dy * 0.9);
  }, { passive: true });
  let tx = 0;
  window.addEventListener('touchstart', (e) => { tx = e.touches[0].clientX; }, { passive: true });
  window.addEventListener('touchmove', (e) => {
    const x = e.touches[0].clientX;
    gl?.push((x - tx) * 1.4, 0);
    tx = x;
  }, { passive: true });
  thumbs.forEach((t) => t.addEventListener('pointerdown', (e) => {
    if (gl && t.classList.contains('has-gl')) gl.press(e.clientX, e.clientY);
  }));
}

/** Opening a project: its cover grows out of the list to fill the screen. */
function openRows() {
  const float = document.querySelector<HTMLElement>('[data-float]')!;
  document.querySelectorAll<HTMLAnchorElement>('.row').forEach((row) => {
    row.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      const i = Number(row.dataset.i);
      const p = projects[i];
      const cs = getComputedStyle(float);
      const floatShown = cs.visibility !== 'hidden' && Number(cs.opacity) > 0.5;
      const thumb = row.querySelector<HTMLElement>('.row__thumb');
      const from = floatShown ? float : thumb && thumb.offsetWidth > 0 ? thumb : null;
      if (floatShown) gsap.to(float, { autoAlpha: 0, duration: 0.2, delay: 0.1 });
      if (p.media[0] && !p.media[0].src.endsWith('.mp4')) new Image().src = p.media[0].src;
      expandTo(row.href, p.title, from, coverHtml(p, { index: i, variant: 0, label: false }));
    });
  });
}

/**
 * The lab, on a mouse: the section holds still and the row of sites slides
 * sideways as you scroll. Cards lean with the speed and each picture drifts
 * inside its frame. On phones it is a row you swipe, snapping card by card.
 */
function startLab() {
  const section = document.querySelector<HTMLElement>('[data-lab-section]')!;
  const pin = document.querySelector<HTMLElement>('[data-lab-pin]')!;
  const track = document.querySelector<HTMLElement>('[data-lab]')!;
  const bar = document.querySelector<HTMLElement>('[data-lab-bar]')!;
  const cards = [...track.querySelectorAll<HTMLElement>('.lab__card')];
  const imgs = cards.map((c) => c.querySelector<HTMLElement>('img'));
  const touchBar = () => {
    const max = pin.scrollWidth - pin.clientWidth;
    bar.style.transform = `scaleX(${max > 0 ? (0.08 + 0.92 * pin.scrollLeft / max).toFixed(3) : 1})`;
  };
  pin.addEventListener('scroll', touchBar, { passive: true });
  touchBar();
  if (still) return;
  gsap.from(cards, {
    y: 80, autoAlpha: 0, duration: 1.2, ease: 'expo.out', stagger: 0.08,
    scrollTrigger: { trigger: section, start: 'top 70%', once: true },
  });
  const mm = gsap.matchMedia();
  mm.add('(hover: hover) and (pointer: fine) and (min-width: 761px)', () => {
    section.classList.add('is-pinned');
    const skew = gsap.quickTo(cards, 'skewX', { duration: 0.6, ease: 'power3.out' });
    const distance = () => Math.max(0, track.scrollWidth - window.innerWidth);
    const drift = () => {
      const mid = window.innerWidth / 2;
      cards.forEach((c, i) => {
        const img = imgs[i];
        if (!img) return;
        const r = c.getBoundingClientRect();
        const off = (r.left + r.width / 2 - mid) / window.innerWidth;
        gsap.set(img, { xPercent: Math.max(-1, Math.min(1, off)) * -7 });
      });
    };
    const tween = gsap.to(track, {
      x: () => -distance(), ease: 'none',
      scrollTrigger: {
        trigger: section, start: 'top top', end: () => `+=${distance()}`,
        pin: true, scrub: 0.6, invalidateOnRefresh: true, anticipatePin: 1,
        onUpdate: (st) => {
          bar.style.transform = `scaleX(${(0.08 + 0.92 * st.progress).toFixed(3)})`;
          skew(Math.max(-8, Math.min(8, st.getVelocity() / -250)));
          drift();
        },
        onLeave: () => skew(0), onLeaveBack: () => skew(0),
      },
    });
    drift();
    return () => {
      tween.scrollTrigger?.kill(); tween.kill();
      section.classList.remove('is-pinned');
      gsap.set([track, ...cards], { clearProps: 'transform' });
      imgs.forEach((img) => img && gsap.set(img, { clearProps: 'transform' }));
    };
  });
}

/** About: the first paragraph lights up as you read it, the initials drift up. */
function startAbout() {
  if (still) return;
  const first = document.querySelector<HTMLElement>('[data-bio] p');
  if (first) {
    first.innerHTML = (first.textContent ?? '').split(' ').map((w) => `<span class="w">${w}</span>`).join(' ');
    gsap.fromTo(first.querySelectorAll('.w'), { opacity: 0.15 }, {
      opacity: 1, stagger: 0.1, ease: 'none',
      scrollTrigger: { trigger: first, start: 'top 80%', end: 'bottom 50%', scrub: true },
    });
  }
  gsap.fromTo('.about__initials', { yPercent: 35 }, {
    yPercent: 0, ease: 'none',
    scrollTrigger: { trigger: '.about__mark', start: 'top bottom', end: 'bottom 60%', scrub: true },
  });
  // Contact rises from under the page as you reach it.
  gsap.fromTo('.contact > *', { y: () => -window.innerHeight * 0.18 }, {
    y: 0, ease: 'none',
    scrollTrigger: { trigger: '.contact', start: 'top bottom', end: 'bottom bottom', scrub: true, invalidateOnRefresh: true },
  });
}

/** The marquee runs on its own and speeds up, leans and turns round with the scroll. */
function startMarquee() {
  const track = document.querySelector<HTMLElement>('[data-marquee-track]')!;
  if (still) return;
  let x = 0, dir = -1, extra = 0;
  ScrollTrigger.create({
    trigger: '[data-marquee]', start: 'top bottom', end: 'bottom top',
    onUpdate: (st) => { const v = st.getVelocity(); dir = v < 0 ? 1 : -1; extra = Math.min(14, Math.abs(v) / 180); },
  });
  gsap.ticker.add((_, delta) => {
    const half = track.scrollWidth / 2;
    x += dir * (1.2 + extra) * (delta / 16.7);
    if (x < -half) x += half; if (x > 0) x -= half;
    extra *= 0.92;
    gsap.set(track, { x, skewX: -dir * extra * 0.8 });
  });
}

/** The manifesto lights up word by word as it passes the middle of the screen. */
function startManifesto() {
  if (still) return;
  gsap.fromTo('[data-manifesto] .w', { opacity: 0.12 }, {
    opacity: 1, stagger: 0.1, ease: 'none',
    scrollTrigger: { trigger: '[data-manifesto]', start: 'top 80%', end: 'bottom 45%', scrub: true },
  });
}

async function boot() {
  fillPage();
  reportPlaceholders();
  startClock();
  const lenis = initSmoothScroll();
  createCursor();
  siteMenu({
    projects, lab, links: person.links, goTo, lock: lenis,
    openProject: (i) => document.querySelector<HTMLElement>(`.row[data-i="${i}"]`)?.click(),
    scrollTo: (id) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (lenis) lenis.scrollTo(el, { duration: 1.6 }); else el.scrollIntoView();
    },
  });
  rollLinks('.bar__nav a, .contact__list a, .contact__base a');
  magnetic('.contact__list a, .contact__base a');
  routeLinks();
  openRows();
  scrollProgress();
  autoHideBar();
  const fonts = document.fonts.ready;
  const arriving = arriveFromVeil();
  const hero = startHero();
  await runLoader(activity.days.length, Promise.all([fonts, hero]), 700, 1600);
  await arriving;
  const name = await hero;
  // The opening: the bar and lines come in while the squares gather into the name.
  if (!still) {
    gsap.timeline()
      .from('.bar > *', { y: -30, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.08 }, 0.2)
      .from('.hero__top span', { y: 20, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.06 }, 0.3)
      .from('.hero__foot > *', { y: 30, autoAlpha: 0, duration: 1.2, ease: 'expo.out', stagger: 0.1, clearProps: 'opacity,visibility,transform' }, 1.4);
  }
  name.intro(2.4);
  startWork();
  fitRows();
  startLab();
  startMarquee();
  startManifesto();
  sayHello();
  startAbout();
  revealOnScroll();
}

boot();
