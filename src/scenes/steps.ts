/**
 * "How it works" for projects that have no screenshots yet: three steps, each
 * with a small drawn diagram that plays while it is on screen. The diagrams
 * are abstract on purpose (chips, tiles, a node), so nobody mistakes them for
 * the real interface.
 */
import { gsap, ScrollTrigger } from '../kit/motion';
import type { Project, StepMark } from '../content';

const W = 400;
const H = 300;

const chip = (w: number, h: number) =>
  `<rect width="${w}" height="${h}" rx="${h / 3.2}" class="s-fill"/>` +
  `<rect x="${h * 0.32}" y="${h * 0.3}" width="${h * 0.4}" height="${h * 0.4}" rx="${h * 0.1}" class="s-solid"/>` +
  `<line x1="${h}" y1="${h * 0.38}" x2="${w * 0.78}" y2="${h * 0.38}" class="s-line"/>` +
  `<line x1="${h}" y1="${h * 0.64}" x2="${w * 0.55}" y2="${h * 0.64}" class="s-line s-quiet"/>`;

const tile = (w: number, h: number) =>
  `<rect width="${w}" height="${h}" rx="5" class="s-fill"/>` +
  `<rect width="${w}" height="${h * 0.18}" rx="5" class="s-solid s-soft"/>` +
  `<line x1="${w * 0.14}" y1="${h * 0.45}" x2="${w * 0.7}" y2="${h * 0.45}" class="s-line"/>` +
  `<line x1="${w * 0.14}" y1="${h * 0.66}" x2="${w * 0.5}" y2="${h * 0.66}" class="s-line s-quiet"/>`;

// Where the chips land in the "save" pile, so "sort" can start from the same place.
const PILE = [
  { x: 70, y: 180, r: -7 }, { x: 190, y: 188, r: 5 }, { x: 120, y: 148, r: 3 },
  { x: 214, y: 142, r: -4 }, { x: 96, y: 112, r: 9 }, { x: 180, y: 102, r: -2 },
];

function svgFor(mark: StepMark): string {
  const g: string[] = [];
  if (mark === 'save') {
    g.push(`<line x1="40" y1="234" x2="360" y2="234" class="s-line s-quiet"/>`);
    PILE.forEach((p) => g.push(`<g class="s-chip" data-x="${p.x}" data-y="${p.y}" data-r="${p.r}">${chip(130, 36)}</g>`));
  } else if (mark === 'sort') {
    [40, 150, 260].forEach((x, c) => {
      g.push(`<g class="s-col"><circle cx="${x + 8}" cy="92" r="6" class="${c === 0 ? 's-solid' : c === 1 ? 's-solid s-soft' : 's-fill'}"/><line x1="${x + 22}" y1="92" x2="${x + 80}" y2="92" class="s-line"/><line x1="${x}" y1="108" x2="${x + 100}" y2="108" class="s-line s-quiet"/></g>`);
    });
    PILE.forEach((p, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      g.push(`<g class="s-chip" data-x="${40 + col * 110}" data-y="${126 + row * 44}" data-px="${p.x * 0.8 + 40}" data-py="${p.y * 0.5 + 130}" data-r="${p.r}">${chip(100, 30)}</g>`);
    });
  } else if (mark === 'return') {
    [0, 1, 2, 3].forEach((i) => g.push(`<g class="s-ghost" transform="translate(${40 + i * 84} 232)">${chip(72, 22)}</g>`));
    g.push(`<g class="s-hero">${chip(190, 52)}</g>`);
    g.push(`<g class="s-clock" transform="translate(316 98)"><circle r="26" class="s-fill"/><circle r="26" class="s-ring"/><line x1="0" y1="0" x2="0" y2="-15" class="s-line s-hand"/><circle r="3" class="s-solid"/></g>`);
  } else if (mark === 'collect') {
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      g.push(`<g class="s-tile" transform="translate(${36 + c * 84} ${40 + r * 76})">${tile(72, 60)}</g>`);
    }
  } else if (mark === 'connect') {
    for (let i = 0; i < 6; i++) {
      const x = 34 + (i % 2) * 74;
      const y = 40 + Math.floor(i / 2) * 78;
      g.push(`<path class="s-wire" d="M${x + 64} ${y + 26} C ${x + 150} ${y + 26}, 230 150, 286 150"/>`);
      g.push(`<g class="s-tile" transform="translate(${x} ${y})">${tile(64, 52)}</g>`);
    }
    g.push(`<g class="s-node" transform="translate(320 150)"><circle r="34" class="s-fill"/><circle r="34" class="s-ring"/><circle r="12" class="s-solid"/></g>`);
    g.push(`<circle class="s-pulse" cx="320" cy="150" r="34"/>`);
  } else {
    g.push(`<g transform="translate(90 24)"><rect width="220" height="252" rx="8" class="s-frame"/>`);
    g.push(`<g class="s-block"><rect x="14" y="14" width="192" height="16" rx="4" class="s-solid s-soft"/></g>`);
    g.push(`<g class="s-block"><rect x="14" y="42" width="192" height="92" rx="5" class="s-fill"/><line x1="30" y1="80" x2="150" y2="80" class="s-line"/><line x1="30" y1="98" x2="110" y2="98" class="s-line s-quiet"/></g>`);
    g.push(`<g class="s-block"><rect x="14" y="146" width="90" height="64" rx="5" class="s-fill"/></g>`);
    g.push(`<g class="s-block"><rect x="116" y="146" width="90" height="64" rx="5" class="s-fill"/></g>`);
    g.push(`<g class="s-block"><rect x="14" y="222" width="192" height="16" rx="4" class="s-solid"/></g></g>`);
  }
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true" data-mark="${mark}">${g.join('')}</svg>`;
}

export function stepsHtml(p: Project): string {
  const steps = p.steps ?? [];
  return `<header class="steps__head mono"><span>How it works</span><span>Drawn, not a screenshot</span></header>` +
    steps.map((s, i) => `
      <article class="step">
        <div class="step__text">
          <span class="step__num">${String(i + 1).padStart(2, '0')}</span>
          <h3 class="step__word"><span>${s.word}</span></h3>
          <p class="step__line">${s.line}</p>
        </div>
        <figure class="step__stage" style="--c:${p.accent}">${svgFor(s.mark)}</figure>
      </article>`).join('');
}

/** Builds each diagram's loop. The "held" label is the finished picture, used under reduced motion. */
function timeline(svg: SVGSVGElement): gsap.core.Timeline {
  const mark = svg.dataset.mark as StepMark;
  const q = (sel: string) => Array.from(svg.querySelectorAll<SVGGElement>(sel));
  const tl = gsap.timeline({ paused: true, repeat: -1, repeatDelay: 0.4 });
  const chips = q('.s-chip');
  const num = (el: Element, k: string) => Number((el as HTMLElement).dataset[k]);
  if (mark === 'save') {
    chips.forEach((c, i) => {
      tl.fromTo(c, { x: num(c, 'x'), y: -60, rotation: 0, autoAlpha: 0, svgOrigin: '65 18' },
        { y: num(c, 'y'), rotation: num(c, 'r'), autoAlpha: 1, duration: 0.9, ease: 'bounce.out' }, i * 0.32);
    });
  } else if (mark === 'sort') {
    tl.from(q('.s-col'), { autoAlpha: 0, y: -10, duration: 0.6, stagger: 0.1, ease: 'expo.out' }, 0);
    chips.forEach((c, i) => {
      tl.fromTo(c, { x: num(c, 'px'), y: num(c, 'py'), rotation: num(c, 'r'), svgOrigin: '50 15' },
        { x: num(c, 'x'), y: num(c, 'y'), rotation: 0, duration: 1.1, ease: 'expo.inOut' }, 0.5 + i * 0.12);
    });
  } else if (mark === 'return') {
    tl.from(q('.s-ghost'), { autoAlpha: 0, y: 12, duration: 0.6, stagger: 0.08, ease: 'expo.out' }, 0)
      .fromTo(q('.s-hero'), { x: 124, y: 232, scale: 0.38, autoAlpha: 0.4, transformOrigin: '0 0' },
        { x: 60, y: 84, scale: 1, autoAlpha: 1, duration: 1.3, ease: 'expo.inOut' }, 0.5)
      .to(q('.s-ghost'), { autoAlpha: 0.25, duration: 0.8 }, 0.6)
      .from(q('.s-clock'), { scale: 0, transformOrigin: '50% 50%', duration: 0.8, ease: 'back.out(2)' }, 1.2)
      .fromTo(svg.querySelector('.s-hand'), { rotation: -120, svgOrigin: '0 0' }, { rotation: 240, duration: 1.4, ease: 'expo.inOut' }, 1.3);
  } else if (mark === 'collect') {
    tl.from(q('.s-tile'), { scale: 0, autoAlpha: 0, transformOrigin: '50% 50%', duration: 0.7, ease: 'back.out(1.8)', stagger: { each: 0.09, from: 'random' } }, 0);
  } else if (mark === 'connect') {
    const wires = Array.from(svg.querySelectorAll<SVGPathElement>('.s-wire'));
    wires.forEach((w) => { const l = w.getTotalLength(); w.style.strokeDasharray = `${l}`; w.dataset.len = `${l}`; });
    tl.from(q('.s-tile'), { autoAlpha: 0, x: -14, duration: 0.6, stagger: 0.07, ease: 'expo.out' }, 0)
      .from(q('.s-node'), { scale: 0, transformOrigin: '50% 50%', duration: 0.8, ease: 'back.out(2)' }, 0.3)
      .fromTo(wires, { strokeDashoffset: (_i: number, w: SVGPathElement) => Number(w.dataset.len) }, { strokeDashoffset: 0, duration: 1, ease: 'expo.inOut', stagger: 0.08 }, 0.6)
      .fromTo(svg.querySelector('.s-pulse'), { attr: { r: 34 }, autoAlpha: 0.9 }, { attr: { r: 70 }, autoAlpha: 0, duration: 1.1, ease: 'expo.out' }, 1.5);
  } else {
    tl.from(q('.s-block'), { y: -60, autoAlpha: 0, duration: 0.8, ease: 'expo.out', stagger: 0.16 }, 0);
  }
  tl.addLabel('held').to({}, { duration: 1.6 }).to(svg.children, { autoAlpha: 0, duration: 0.45, ease: 'power2.in' });
  return tl;
}

export function playSteps(root: HTMLElement, reduced: boolean): void {
  root.querySelectorAll<SVGSVGElement>('.step__stage svg').forEach((svg) => {
    const tl = timeline(svg);
    if (reduced) { tl.seek('held').pause(); return; }
    tl.seek('held').pause(); // a finished picture until it scrolls in
    ScrollTrigger.create({
      trigger: svg, start: 'top 85%', end: 'bottom 10%',
      onToggle: (self) => { if (self.isActive) tl.restart(); else tl.pause(); },
    });
  });
  if (reduced) return;
  gsap.utils.toArray<HTMLElement>('.step', root).forEach((el) => {
    gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 80%', once: true } })
      .from(el.querySelector('.step__word > span'), { yPercent: 110, duration: 1.2, ease: 'expo.out' }, 0)
      .from(el.querySelectorAll('.step__num, .step__line'), { y: 24, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.08 }, 0.15)
      .fromTo(el.querySelector('.step__stage'), { clipPath: 'inset(0% 0% 100% 0% round 6px)' }, { clipPath: 'inset(0% 0% 0% 0% round 6px)', duration: 1.3, ease: 'expo.inOut' }, 0);
  });
}
