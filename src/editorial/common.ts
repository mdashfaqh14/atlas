import { gsap, ScrollTrigger, prefersReducedMotion } from '../kit/motion';

/** Local time in Lucknow, ticking once a second. */
export function startClock(): void {
  const short = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
  const full = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const tick = () => {
    const now = new Date();
    document.querySelectorAll('[data-clock]').forEach((el) => { el.textContent = `Lucknow ${short.format(now)}`; });
    document.querySelectorAll('[data-clock-full]').forEach((el) => { el.textContent = `${full.format(now)} IST`; });
  };
  tick();
  setInterval(tick, 1000);
}

/** Set an element's font size so its text fills its box from edge to edge. */
export function fitText(el: HTMLElement, max = Infinity): void {
  const range = document.createRange();
  const fit = () => {
    el.style.fontSize = '100px';
    el.style.whiteSpace = 'nowrap';
    range.selectNodeContents(el);
    const w = range.getBoundingClientRect().width;
    const cs = getComputedStyle(el);
    const box = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    el.style.fontSize = `${Math.min(max, (100 * box) / Math.max(1, w)) * 0.95}px`;
  };
  fit();
  document.fonts.ready.then(fit);
  new ResizeObserver(fit).observe(el.parentElement!);
}

/** Wrap each character in a span so it can move on its own. Screen readers keep the word. */
export function splitChars(el: HTMLElement): HTMLElement[] {
  const text = el.textContent ?? '';
  el.setAttribute('aria-label', text);
  el.innerHTML = [...text].map((c) => `<span class="ch" aria-hidden="true">${c === ' ' ? '&nbsp;' : c}</span>`).join('');
  return [...el.querySelectorAll<HTMLElement>('.ch')];
}

const VEIL_KEY = 'atlas:veil';

/**
 * A directed page change: an orange panel rises with the next page's title,
 * the browser moves on, and the next page lowers the same panel away.
 */
export function goTo(href: string, title: string): void {
  const veil = document.querySelector<HTMLElement>('[data-veil]');
  if (!veil || prefersReducedMotion()) { location.href = href; return; }
  const label = veil.querySelector<HTMLElement>('[data-veil-title]')!;
  label.textContent = title;
  sessionStorage.setItem(VEIL_KEY, title);
  veil.classList.add('is-on');
  gsap.timeline({ onComplete: () => { location.href = href; } })
    .fromTo(veil, { clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0% 0 0 0)', duration: 0.75, ease: 'expo.inOut' })
    .fromTo(label, { yPercent: 110 }, { yPercent: 0, duration: 0.6, ease: 'expo.out' }, 0.35);
}

/** On arrival, lower the panel the last page raised. */
export function arriveFromVeil(): Promise<void> {
  const veil = document.querySelector<HTMLElement>('[data-veil]');
  const title = sessionStorage.getItem(VEIL_KEY);
  sessionStorage.removeItem(VEIL_KEY);
  if (!veil || !title || prefersReducedMotion()) return Promise.resolve();
  veil.querySelector('[data-veil-title]')!.textContent = title;
  veil.classList.add('is-on');
  gsap.set(veil, { clipPath: 'inset(0% 0 0 0)' });
  return new Promise((resolve) => {
    gsap.timeline({ delay: 0.15, onComplete: () => { veil.classList.remove('is-on'); resolve(); } })
      .to(veil.querySelector('[data-veil-title]'), { yPercent: -110, duration: 0.5, ease: 'expo.in' })
      .to(veil, { clipPath: 'inset(0 0 100% 0)', duration: 0.8, ease: 'expo.inOut' }, 0.25);
  });
}

/** Send in-site links through the panel. */
export function routeLinks(root: ParentNode = document): void {
  root.querySelectorAll<HTMLAnchorElement>('a[data-go]').forEach((a) => {
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      goTo(a.href, a.dataset.go || a.textContent || '');
    });
  });
}

const EXPAND_KEY = 'atlas:expand';

function expandLayer(svg: string, title: string): { el: HTMLElement; label: HTMLElement } {
  const el = document.createElement('div');
  el.className = 'expand';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `${svg}<span class="expand__title"><span></span></span>`;
  const label = el.querySelector<HTMLElement>('.expand__title > span')!;
  label.textContent = title;
  document.body.appendChild(el);
  return { el, label };
}

/**
 * Open a project by growing its cover from where it sits until it fills the screen.
 * The project page then shrinks the same cover into its place.
 */
export function expandTo(href: string, title: string, from: HTMLElement | null, svg: string): void {
  const r = from?.getBoundingClientRect();
  if (!from || !r || r.width < 10 || prefersReducedMotion()) { goTo(href, title); return; }
  const { el, label } = expandLayer(svg, title);
  sessionStorage.setItem(EXPAND_KEY, title);
  gsap.set(el, { left: r.left, top: r.top, width: r.width, height: r.height, borderRadius: 6 });
  gsap.timeline({ onComplete: () => { location.href = href; } })
    .to(el, { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight, borderRadius: 0, duration: 0.95, ease: 'expo.inOut' })
    .fromTo(label, { yPercent: 110 }, { yPercent: 0, duration: 0.7, ease: 'expo.out' }, 0.45);
}

/**
 * On a project page reached by expandTo: start with the cover filling the screen,
 * then shrink it into the hero figure. Resolves part-way, so the title can rise as it lands.
 */
export function arriveFromExpand(target: HTMLElement | null): Promise<boolean> {
  const title = sessionStorage.getItem(EXPAND_KEY);
  sessionStorage.removeItem(EXPAND_KEY);
  document.documentElement.classList.remove('is-arriving');
  if (!title || !target || prefersReducedMotion()) return Promise.resolve(false);
  const { el, label } = expandLayer(target.innerHTML, title);
  gsap.set(el, { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight, borderRadius: 0 });
  target.style.visibility = 'hidden';
  return new Promise((resolve) => {
    document.fonts.ready.then(() => {
      const r = target.getBoundingClientRect();
      gsap.timeline({ delay: 0.1, onComplete: () => { target.style.visibility = ''; el.remove(); } })
        .to(label, { yPercent: -110, duration: 0.5, ease: 'expo.in' }, 0)
        .to(el, { left: r.left, top: r.top, width: r.width, height: r.height, borderRadius: 6, duration: 1.15, ease: 'expo.inOut' }, 0.2)
        .call(() => resolve(true), [], 0.55);
    });
  });
}

/** A thin orange line along the top that fills as you read down the page. */
export function scrollProgress(): void {
  const bar = document.createElement('span');
  bar.className = 'progress';
  bar.setAttribute('aria-hidden', 'true');
  document.body.appendChild(bar);
  ScrollTrigger.create({
    start: 0, end: 'max',
    onUpdate: (st) => { bar.style.transform = `scaleX(${st.progress.toFixed(4)})`; },
  });
}

/** Coming back with the browser's back button: clear any panel left up. */
window.addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  document.querySelectorAll('.expand').forEach((x) => x.remove());
  const veil = document.querySelector<HTMLElement>('[data-veil]');
  if (veil) { veil.classList.remove('is-on'); gsap.set(veil, { clipPath: 'inset(100% 0 0 0)' }); }
});

/** Headings rise into place, word by word, as they come into view. */
export function revealOnScroll(selector = '[data-reveal]'): void {
  if (prefersReducedMotion()) return;
  document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
    const chars = splitChars(el);
    gsap.from(chars, {
      yPercent: 105, duration: 1, ease: 'expo.out', stagger: 0.025,
      scrollTrigger: { trigger: el, start: 'top 88%', once: true },
    });
  });
}

/** Links whose words roll up to a second copy on hover. */
export function rollLinks(selector: string): void {
  document.querySelectorAll<HTMLElement>(selector).forEach((a) => {
    if (a.querySelector('.roll')) return;
    const text = a.textContent?.trim() ?? '';
    a.setAttribute('aria-label', a.getAttribute('aria-label') ?? text);
    a.innerHTML = `<span class="roll" aria-hidden="true"><span>${text}</span><span>${text}</span></span>`;
  });
}

/** Buttons that lean toward a nearby pointer and settle back when it leaves. */
export function magnetic(selector: string, pull = 0.35): void {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches || prefersReducedMotion()) return;
  document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
    const x = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'elastic.out(1, 0.45)' });
    const y = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'elastic.out(1, 0.45)' });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      x((e.clientX - (r.left + r.width / 2)) * pull);
      y((e.clientY - (r.top + r.height / 2)) * pull);
    });
    el.addEventListener('pointerleave', () => { x(0); y(0); });
  });
}

/** "Say hello" rises letter by letter, and its letters swell toward the pointer. */
export function sayHello(): void {
  const el = document.querySelector<HTMLElement>('[data-hello]');
  if (!el) return;
  const target = el.querySelector<HTMLElement>('a') ?? el;
  fitText(target, 420);
  if (prefersReducedMotion()) return;
  const chars = splitChars(target);
  gsap.from(chars, { yPercent: 100, duration: 1.1, ease: 'expo.out', stagger: 0.04, scrollTrigger: { trigger: el, start: 'top 85%', once: true } });
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    chars.forEach((c) => {
      const cr = c.getBoundingClientRect();
      const d = Math.abs(e.clientX - (cr.left + cr.width / 2)) / r.width;
      gsap.to(c, { '--w': 300 + 600 * Math.max(0, 1 - d * 3), color: d < 0.08 ? '#ff5a1f' : '', duration: 0.5, ease: 'expo.out', overwrite: 'auto' });
    });
  });
  el.addEventListener('pointerleave', () => gsap.to(chars, { '--w': 800, color: '', duration: 0.8, ease: 'expo.out' }));
}

/** The top bar slides away while you read down the page and comes back when you scroll up. */
export function autoHideBar(): void {
  const bar = document.querySelector<HTMLElement>('.bar');
  if (!bar) return;
  let last = window.scrollY;
  let hidden = false;
  const show = (yes: boolean) => {
    if (hidden === !yes) return;
    hidden = !yes;
    gsap.to(bar, { yPercent: yes ? 0 : -110, duration: prefersReducedMotion() ? 0 : 0.6, ease: 'expo.out' });
  };
  window.addEventListener('scroll', () => {
    const y = window.scrollY;
    if (Math.abs(y - last) < 6) return;
    show(y < last || y < 120);
    last = y;
  }, { passive: true });
  bar.addEventListener('focusin', () => show(true));
}
