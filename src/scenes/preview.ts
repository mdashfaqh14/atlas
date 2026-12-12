import { gsap, prefersReducedMotion } from '../kit/motion';
import type { Project } from '../content';
import { coverSvg } from './cover';

/**
 * Hovering a row in the work list brings up that project's survey card, which
 * trails the pointer and tilts with its speed. Fine pointers only; on touch the
 * rows show a small thumbnail instead.
 */
export function initWorkPreview(projects: Project[]): void {
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const list = document.querySelector<HTMLElement>('[data-work]');
  if (!fine || !list) return;

  const card = document.createElement('div');
  card.className = 'preview';
  card.setAttribute('aria-hidden', 'true');
  card.innerHTML = `<div class="preview__track">${projects.map((p, i) =>
    `<div class="preview__slide">${coverSvg(p, { index: i })}</div>`).join('')}</div>`;
  document.body.append(card);
  const track = card.querySelector<HTMLElement>('.preview__track')!;
  const still = prefersReducedMotion();

  const xTo = gsap.quickTo(card, 'x', { duration: still ? 0 : 0.7, ease: 'power3.out' });
  const yTo = gsap.quickTo(card, 'y', { duration: still ? 0 : 0.7, ease: 'power3.out' });
  const rTo = gsap.quickTo(card, 'rotate', { duration: 0.9, ease: 'power3.out' });
  let lastX = 0;

  list.addEventListener('pointermove', (e) => {
    xTo(e.clientX + 32);
    yTo(e.clientY - card.offsetHeight / 2);
    if (!still) rTo(gsap.utils.clamp(-8, 8, (e.clientX - lastX) * 0.6));
    lastX = e.clientX;
  });

  list.querySelectorAll<HTMLElement>('.work__item').forEach((item, i) => {
    item.addEventListener('pointerenter', (e) => {
      if (!card.classList.contains('is-on')) {
        gsap.set(card, { x: e.clientX + 32, y: e.clientY - card.offsetHeight / 2 });
        lastX = e.clientX;
      }
      card.classList.add('is-on');
      list.classList.add('is-previewing');
      gsap.to(track, { yPercent: -100 * i, duration: still ? 0 : 0.8, ease: 'expo.out' });
    });
  });
  list.addEventListener('pointerleave', () => {
    card.classList.remove('is-on');
    list.classList.remove('is-previewing');
    rTo(0);
  });
}
