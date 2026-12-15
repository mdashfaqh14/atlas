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
    root.classList.add('is-done');
    return;
  }
  // A line along the foot fills with the count.
  const line = document.createElement('span');
  line.className = 'loader__line';
  root.appendChild(line);
  const state = { n: 0 };
  const count = gsap.to(state, {
    n: target,
    duration: minMs / 1000,
    ease: 'power3.out',
    onUpdate: () => {
      out.textContent = fmt.format(Math.round(state.n));
      line.style.transform = `scaleX(${(state.n / target).toFixed(4)})`;
    },
  });
  const cap = new Promise((resolve) => setTimeout(resolve, maxMs));
  await Promise.race([Promise.all([work, count.then()]), cap]);
  out.textContent = fmt.format(target);
  line.style.transform = 'scaleX(1)';
  // The number and caption drop out, then the screen lifts. The page starts as it lifts.
  root.style.transition = 'none';
  const parts = [...root.children].filter((c) => c !== line);
  await new Promise<void>((resolve) => {
    gsap.timeline({ onComplete: () => root.classList.add('is-done') })
      .to(parts, { yPercent: -60, autoAlpha: 0, duration: 0.45, ease: 'expo.in', stagger: 0.05 })
      .to(line, { scaleY: 0, transformOrigin: 'bottom', duration: 0.3, ease: 'expo.in' }, 0.1)
      .add(() => resolve(), 0.4)
      .to(root, { clipPath: 'inset(0 0 100% 0)', duration: 1, ease: 'expo.inOut' }, 0.4);
  });
}
