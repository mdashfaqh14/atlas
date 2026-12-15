import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/inter-tight';
import '@fontsource-variable/jetbrains-mono';
import './styles/base.css';
import './styles/editorial.css';
import { gsap, prefersReducedMotion } from './kit/motion';
import { createCursor } from './kit/cursor';
import { startClock, fitText, splitChars, magnetic, rollLinks } from './editorial/common';

const path = location.pathname.replace(/^\/[^/]+\//, '/');
document.querySelector('[data-lost-path]')!.textContent = path.length > 28 ? `${path.slice(0, 27)}…` : path;

startClock();
createCursor();
rollLinks('.bar__nav a');
magnetic('.lost__home');

const code = document.querySelector<HTMLElement>('[data-lost-code]')!;
fitText(code, Math.round(window.innerHeight * 0.42));

if (!prefersReducedMotion()) {
  const chars = splitChars(code);
  code.setAttribute('aria-label', '404');
  gsap.timeline()
    .from(chars, { yPercent: 110, duration: 1.3, ease: 'expo.out', stagger: 0.08 }, 0.1)
    .from('.lost__meta > *, .lost__foot > *, .bar > *', { y: 24, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.06 }, 0.4);
  // The digits lean away from the pointer, as if the page were looking for the way back.
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    window.addEventListener('pointermove', (e) => {
      chars.forEach((c) => {
        const r = c.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) / window.innerWidth;
        const dy = (e.clientY - (r.top + r.height / 2)) / window.innerHeight;
        const near = Math.max(0, 1 - Math.hypot(dx, dy) * 2.2);
        gsap.to(c, { x: -dx * 60 * near, rotate: -dx * 12 * near, '--w': 800 - 520 * near, color: near > 0.75 ? '#ff5a1f' : '', duration: 0.8, ease: 'expo.out', overwrite: 'auto' });
      });
    });
  }
}
