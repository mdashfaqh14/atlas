import { gsap, prefersReducedMotion } from './motion';

/**
 * Counts up to `target` while `work` finishes, never longer than maxMs.
 * The awards checklist asks for a loader under 2 seconds.
 */
export async function runLoader(target: number, work: Promise<unknown>, minMs = 900, maxMs = 2000): Promise<void> {
  const root = document.querySelector<HTMLElement>('[data-loader]');
  const out = document.querySelector<HTMLElement>('[data-loader-count]');
  if (!root || !out) { await work; return; }

  const fmt = new Intl.NumberFormat('en');
  if (prefersReducedMotion()) {
    out.textContent = fmt.format(target);
    await work;
  } else {
    const state = { n: 0 };
    const count = gsap.to(state, {
      n: target,
      duration: minMs / 1000,
      ease: 'power3.out',
      onUpdate: () => { out.textContent = fmt.format(Math.round(state.n)); },
    });
    const cap = new Promise((resolve) => setTimeout(resolve, maxMs));
    await Promise.race([Promise.all([work, count.then()]), cap]);
    out.textContent = fmt.format(target);
  }
  root.classList.add('is-done');
}
