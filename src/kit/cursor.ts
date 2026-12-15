import { gsap, prefersReducedMotion } from './motion';

export interface Cursor { setLabel(text: string): void; destroy(): void }

/** A ring that follows fine pointers. Elements with [data-cursor] enlarge it. */
export function createCursor(): Cursor | null {
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!fine || prefersReducedMotion()) return null;

  const ring = document.createElement('div');
  ring.className = 'cursor';
  ring.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  label.className = 'cursor__label';
  ring.append(label);
  document.body.append(ring);

  const x = gsap.quickTo(ring, 'x', { duration: 0.35, ease: 'power3.out' });
  const y = gsap.quickTo(ring, 'y', { duration: 0.35, ease: 'power3.out' });
  const move = (e: PointerEvent) => { x(e.clientX); y(e.clientY); };
  const over = (e: PointerEvent) => {
    const hit = (e.target as Element | null)?.closest('[data-cursor], a, button');
    ring.classList.toggle('is-hover', Boolean(hit));
    const word = (e.target as Element | null)?.closest<HTMLElement>('[data-cursor-label]')?.dataset.cursorLabel ?? '';
    if (word) label.textContent = word;
    ring.classList.toggle('is-label', Boolean(word));
  };
  window.addEventListener('pointermove', move, { passive: true });
  window.addEventListener('pointerover', over, { passive: true });

  return {
    setLabel(text) { label.textContent = text; },
    destroy() {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerover', over);
      ring.remove();
    },
  };
}
