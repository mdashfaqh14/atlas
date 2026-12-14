import { gsap, prefersReducedMotion } from '../kit/motion';
import { SplitText } from 'gsap/SplitText';
import { person } from '../content';
import type { Landmark } from './index';

export interface Hud {
  map: HTMLCanvasElement;
  stick: HTMLElement;
  labels: HTMLElement[];
  onStart(fn: () => void): void;
  onList(fn: () => void): void;
  onOpen(fn: () => void): void;
  startDriving(instant?: boolean): void;
  hideKeys(): void;
  setNear(l: Landmark | null): void;
  setReadout(date: string, count: string): void;
  /** A short message that floats up and fades. */
  toast(text: string, accent?: string): void;
  setCount(done: number, total: number): void;
  onHop(fn: () => void): void;
  wipe(accent: string, done: () => void): void;
  unwipe(): void;
  show(): void;
  hide(): void;
}

const touch = () => window.matchMedia('(pointer: coarse)').matches;

/** Everything drawn over the island: the title, the instruments, the beacon card and the touch stick. */
export function buildHud(landmarks: Landmark[]): Hud {
  const root = document.createElement('div');
  root.className = 'w';
  root.dataset.worldUi = '';
  const keysHint = touch()
    ? 'Thumb down on the lower left and point where to go. Push all the way to go faster. Tap Jump to hop, and knock things over.'
    : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows to drive · <kbd>Shift</kbd> to boost · <kbd>Space</kbd> to jump · <kbd>R</kbd> to reset · knock everything over';
  root.innerHTML = `
    <section class="w-title" aria-labelledby="w-name">
      <p class="w-title__eyebrow">Atlas · a survey of work · Lucknow</p>
      <h1 class="w-title__name" id="w-name">${person.name}</h1>
      <p class="w-title__line">${person.statement}</p>
      <p class="w-title__how">This island is my commit history. The first day is at the centre and the ground winds outward, rising wherever I worked. Each beacon is something I built.</p>
      <div class="w-title__actions">
        <button class="w-btn w-btn--solid" type="button" data-w-start data-cursor>Start driving</button>
        <button class="w-btn" type="button" data-w-list data-cursor>See the list instead</button>
      </div>
    </section>
    <header class="w-bar">
      <span class="w-bar__brand">Atlas<span>/ ${person.name}</span></span>
      <span class="w-bar__actions">
        <button class="w-btn w-btn--small w-sound" type="button" data-w-sound aria-pressed="true" data-cursor><i aria-hidden="true"><b></b><b></b><b></b><b></b></i><span>Sound on</span></button>
        <button class="w-btn w-btn--small" type="button" data-w-list data-cursor>List view</button>
      </span>
    </header>
    <div class="w-labels" aria-hidden="true">${landmarks.map((l) => `
      <span class="w-label" style="--accent-p:${l.accent}">
        ${l.index !== undefined ? `<i>${String(l.index + 1).padStart(2, '0')}</i>` : ''}<b>${l.title}</b>
      </span>`).join('')}
    </div>
    <div class="w-card" data-w-card aria-live="polite"></div>
    <p class="w-readout" data-w-readout aria-hidden="true"><span></span><span></span></p>
    <p class="w-keys" data-w-keys>${keysHint}</p>
    <p class="w-count" data-w-count aria-live="polite"></p>
    <div class="w-toasts" aria-live="polite"></div>
    <button class="w-hop" type="button" data-w-hop aria-label="Jump">Jump</button>
    <canvas class="w-map" aria-label="Map of the island" role="img"></canvas>
    <div class="w-stick" aria-hidden="true"><i></i></div>
    <div class="w-wipe" aria-hidden="true"></div>`;
  document.body.append(root);

  const $ = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const card = $('[data-w-card]');
  const readout = $('[data-w-readout]');
  const wipe = $('.w-wipe');
  const startFns: (() => void)[] = [], listFns: (() => void)[] = [], openFns: (() => void)[] = [], hopFns: (() => void)[] = [];
  $('[data-w-hop]').addEventListener('pointerdown', (e) => { e.preventDefault(); hopFns.forEach((f) => f()); });
  const toasts = $('.w-toasts');
  const count = $('[data-w-count]');
  $('[data-w-start]').addEventListener('click', () => startFns.forEach((f) => f()));
  root.querySelectorAll('[data-w-list]').forEach((b) => b.addEventListener('click', () => listFns.forEach((f) => f())));
  card.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('[data-w-open]')) openFns.forEach((f) => f()); });

  // Title: name rises letter by letter.
  if (!prefersReducedMotion()) {
    const split = SplitText.create($('.w-title__name'), { type: 'chars', mask: 'chars' });
    gsap.timeline({ delay: 0.5 })
      .from(split.chars, { yPercent: 115, rotate: 6, duration: 1.4, ease: 'expo.out', stagger: 0.04 }, 0)
      .from('.w-title > :not(h1)', { autoAlpha: 0, y: 20, duration: 1.2, ease: 'expo.out', stagger: 0.1 }, 0.5)
      .from('.w-bar', { autoAlpha: 0, duration: 1 }, 0.8);
  }

  let current: Landmark | null = null;
  const hud: Hud = {
    map: $('.w-map'),
    stick: $('.w-stick'),
    labels: [...root.querySelectorAll<HTMLElement>('.w-label')],
    onStart: (fn) => startFns.push(fn),
    onList: (fn) => listFns.push(fn),
    onOpen: (fn) => openFns.push(fn),
    startDriving(instant) {
      root.classList.add('is-driving');
      if (instant) { gsap.set('.w-title', { autoAlpha: 0 }); return; }
      gsap.to('.w-title', { autoAlpha: 0, y: -30, duration: 0.9, ease: 'expo.in' });
      gsap.from('.w-map, .w-keys, .w-stick', { autoAlpha: 0, duration: 1.2, delay: 1.8, ease: 'power2.out' });
      setTimeout(() => (document.activeElement as HTMLElement | null)?.blur(), 0);
    },
    hideKeys() { gsap.to('.w-keys', { autoAlpha: 0, duration: 1.2, delay: 2.5 }); },
    setNear(l) {
      if (l === current) return;
      current = l;
      if (!l) { card.classList.remove('is-on'); return; }
      const key = touch() ? '' : '<kbd>E</kbd> ';
      let body = '';
      if (l.kind === 'project') {
        const p = l.project!;
        body = `<p class="w-card__kicker"><i>${String(l.index! + 1).padStart(2, '0')}</i> ${p.year} · ${p.role}</p>
          <h2 class="w-card__title">${p.title}</h2><p class="w-card__text">${p.summary}</p>
          <button class="w-btn w-btn--solid" type="button" data-w-open data-cursor>${key}Open the project</button>`;
      } else if (l.kind === 'about') {
        body = `<p class="w-card__kicker">Day one · the centre</p><h2 class="w-card__title">Where it starts</h2>
          <p class="w-card__text">${person.bio[0]}</p>
          <button class="w-btn w-btn--solid" type="button" data-w-open data-cursor>${key}Read about me</button>`;
      } else {
        const links = [
          person.links.email && !person.links.email.startsWith('[') ? `<a href="mailto:${person.links.email}">Email</a>` : '',
          `<a href="${person.links.github}" target="_blank" rel="noopener">GitHub</a>`,
          `<a href="${person.links.x}" target="_blank" rel="noopener">X</a>`,
        ].filter(Boolean).join('');
        body = `<p class="w-card__kicker">The lighthouse</p><h2 class="w-card__title">Say hello</h2>
          <p class="w-card__links">${links}</p>
          <button class="w-btn w-btn--solid" type="button" data-w-open data-cursor>${key}Contact</button>`;
      }
      card.style.setProperty('--accent-p', l.accent);
      card.innerHTML = body;
      card.classList.add('is-on');
    },
    setReadout(date, count) {
      const [a, b] = readout.querySelectorAll('span');
      a.textContent = date; b.textContent = count;
      readout.classList.toggle('is-on', Boolean(date));
    },
    toast(text, accent) {
      const el = document.createElement('p');
      el.className = 'w-toast';
      el.textContent = text;
      if (accent) el.style.setProperty('--accent-p', accent);
      toasts.append(el);
      gsap.timeline({ onComplete: () => el.remove() })
        .fromTo(el, { autoAlpha: 0, y: 16, scale: 0.94 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.5, ease: 'back.out(2)' })
        .to(el, { autoAlpha: 0, y: -12, duration: 0.6, ease: 'power2.in' }, '+=2.6');
    },
    setCount(done, total) {
      count.innerHTML = `<b>${done}</b> / ${total} knocked over`;
      count.classList.toggle('is-on', done > 0);
    },
    onHop(fn) { hopFns.push(fn); },
    wipe(accent, done) {
      wipe.style.background = accent;
      gsap.fromTo(wipe, { clipPath: 'circle(0% at 50% 50%)', autoAlpha: 1 },
        { clipPath: 'circle(75% at 50% 50%)', duration: 1, ease: 'expo.inOut', delay: 0.35, onComplete: done });
    },
    unwipe() { gsap.to(wipe, { clipPath: 'circle(0% at 50% 50%)', duration: 0.9, ease: 'expo.inOut' }); },
    show() { root.hidden = false; },
    hide() { root.hidden = true; },
  };
  return hud;
}
