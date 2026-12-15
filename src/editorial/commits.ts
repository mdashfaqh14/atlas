import type { Activity } from '../scenes/activity';
import { formatDay } from '../scenes/activity';

/**
 * The signature moment: every day of code is one square. On arrival the
 * squares sit in the familiar contribution graph, then gather into the name.
 * Scrolling spreads them back out into the graph. The pointer pushes them
 * aside, and the square under it says which day it is.
 *
 * Drawn with plain 2D canvas, so it works on every phone and browser.
 */
export interface CommitName {
  /** 0 shows the name, 1 shows the graph. */
  setMorph(v: number): void;
  /** Play the gathering from graph into name. */
  intro(duration?: number): Promise<void>;
  /** Day under the pointer, if any. */
  onHover(fn: (label: string | null, x: number, y: number) => void): void;
  onBurst(fn: () => void): void;
  layout(): void;
}

interface Cell {
  day: number; level: number;
  nx: number; ny: number;   // in the name
  gx: number; gy: number;   // in the graph
  ox: number; oy: number; vx: number; vy: number;  // pushed by the pointer
  order: number;            // 0..1, left to right, staggers the morph
  x: number; y: number; s: number;
}

const FONT = '"Inter Tight Variable", "Inter Tight", system-ui, sans-serif';

export function createCommitName(canvas: HTMLCanvasElement, activity: Activity, word: string, colours: { empty: string; levels: string[] }, still: boolean): CommitName {
  const ctx = canvas.getContext('2d')!;
  const days = activity.days;
  const N = days.length;
  // Levels like GitHub's: quartiles of the busy days.
  const busy = days.map((d) => d.count).filter((c) => c > 0).sort((a, b) => a - b);
  const q = (p: number) => busy[Math.min(busy.length - 1, Math.floor(busy.length * p))] ?? 1;
  const cuts = [q(0.25), q(0.5), q(0.75)];
  const levelOf = (c: number) => (c === 0 ? 0 : c <= cuts[0] ? 1 : c <= cuts[1] ? 2 : c <= cuts[2] ? 3 : 4);
  const firstDow = new Date(days[0].date + 'T00:00:00Z').getUTCDay();

  let cells: Cell[] = [];
  let W = 0, H = 0, dpr = 1, nameSize = 8, graphSize = 8;
  let morph = 0, introT = still ? 1 : 0;
  const pointer = { x: -1e4, y: -1e4, inside: false };
  const hoverFns: ((label: string | null, x: number, y: number) => void)[] = [];
  const burstFns: (() => void)[] = [];
  let loose = 0;
  let lastHover = -1;

  function sampleName(step: number, off: HTMLCanvasElement) {
    const o = off.getContext('2d', { willReadFrequently: true })!;
    const data = o.getImageData(0, 0, off.width, off.height).data;
    const pts: { x: number; y: number }[] = [];
    for (let y = step / 2; y < off.height; y += step)
      for (let x = step / 2; x < off.width; x += step)
        if (data[(Math.floor(y) * off.width + Math.floor(x)) * 4 + 3] > 140) pts.push({ x, y });
    return pts;
  }

  function layout() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W || !H) return;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);

    // Draw the word as large as fits, then find a grid step that gives about one square per day.
    const off = document.createElement('canvas');
    off.width = Math.round(W); off.height = Math.round(H);
    const o = off.getContext('2d', { willReadFrequently: true })!;
    // On a tall screen the word breaks into two lines so each square stays big enough to see.
    const tall = H > W * 1.15;
    const lines = tall && word.length > 3 ? [word.slice(0, Math.ceil(word.length / 2)), word.slice(Math.ceil(word.length / 2))] : [word];
    o.font = `800 100px ${FONT}`;
    const widest = Math.max(...lines.map((l) => o.measureText(l).width));
    const capH = (o.measureText(word).actualBoundingBoxAscent || 72);
    const gap = 0.18;
    const fs = Math.min((W * 0.97) / widest * 100, (H * 0.92) / (capH * (lines.length + gap * (lines.length - 1))) * 100);
    o.font = `800 ${fs}px ${FONT}`;
    o.textAlign = 'center'; o.textBaseline = 'alphabetic';
    o.fillStyle = '#fff';
    const asc = o.measureText(word).actualBoundingBoxAscent || fs * 0.72;
    const block = asc * (lines.length + gap * (lines.length - 1));
    lines.forEach((l, i) => o.fillText(l, W / 2, H / 2 - block / 2 + asc + i * asc * (1 + gap)));

    let lo = 1.5, hi = 80, pts = sampleName(lo, off);
    for (let i = 0; i < 22; i++) {
      const mid = (lo + hi) / 2;
      const p = sampleName(mid, off);
      if (p.length >= N) { lo = mid; pts = p; } else hi = mid;
    }
    const step = lo;
    nameSize = step * 0.84;
    // Keep exactly one square per day, dropping the few extra spots evenly.
    const keep: { x: number; y: number }[] = [];
    const extra = pts.length - N;
    for (let i = 0, dropped = 0; i < pts.length; i++) {
      if (dropped < extra && Math.floor(((i + 1) * extra) / pts.length) > dropped) { dropped++; continue; }
      keep.push(pts[i]);
    }
    keep.sort((a, b) => a.x - b.x || a.y - b.y);

    // The contribution graph: a column per week, a row per weekday.
    // On a tall screen the graph folds into stacked bands, like pages of a calendar.
    const weeks = Math.ceil((N + firstDow) / 7);
    const bands = tall ? 3 : 1;
    const perBand = Math.ceil(weeks / bands);
    const bandH = 7 + (bands > 1 ? 2 : 0);
    const gStep = Math.min((W * 0.96) / perBand, (H * 0.6) / (bands * bandH - (bands > 1 ? 2 : 0)));
    graphSize = gStep * 0.8;
    const gx0 = (W - perBand * gStep) / 2 + gStep / 2;
    const gy0 = H / 2 - ((bands * bandH - (bands > 1 ? 2 : 0)) * gStep) / 2 + gStep / 2;
    const gridAt = (slot: number) => {
      const wk = Math.floor(slot / 7), band = Math.floor(wk / perBand);
      return { gx: gx0 + (wk - band * perBand) * gStep, gy: gy0 + (band * bandH + (slot % 7)) * gStep };
    };

    const prev = cells;
    cells = days.map((d, i) => {
      const p = keep[Math.min(keep.length - 1, i)];
      const slot = i + firstDow;
      const c: Cell = {
        day: i, level: levelOf(d.count), nx: p.x, ny: p.y,
        ...gridAt(slot),
        ox: prev[i]?.ox ?? 0, oy: prev[i]?.oy ?? 0, vx: 0, vy: 0,
        order: p.x / W, x: 0, y: 0, s: 0,
      };
      return c;
    });
  }

  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  function frame(dt: number) {
    if (!W) return;
    // Pointer pushes squares away; springs bring them home.
    // After a click the springs go loose for a moment, so the scatter hangs in the air before it settles.
    loose = Math.max(0, loose - dt / 1.6);
    const L = loose * loose;
    const R = Math.max(60, W * 0.07), k = 90 - 72 * L, damp = Math.exp(-(11 - 8.5 * L) * dt);
    let hover = -1, hoverD = Infinity;
    // Morph from name (0) to graph (1). On arrival, introT runs the other way, graph to name.
    const m = Math.max(morph, 1 - introT);
    for (const c of cells) {
      const local = Math.min(1, Math.max(0, m * 1.5 - c.order * 0.5));
      const t = ease(local);
      const lift = Math.sin(Math.PI * t) * (H * 0.06) * (c.order - 0.5);
      let x = c.nx + (c.gx - c.nx) * t;
      let y = c.ny + (c.gy - c.ny) * t + lift;
      if (!still) {
        const dx = x + c.ox - pointer.x, dy = y + c.oy - pointer.y;
        const d2 = dx * dx + dy * dy;
        if (pointer.inside && d2 < R * R) {
          const d = Math.sqrt(d2) || 1, f = (1 - d / R) * 2400;
          c.vx += (dx / d) * f * dt; c.vy += (dy / d) * f * dt;
        }
        c.vx = (c.vx - c.ox * k * dt) * damp; c.vy = (c.vy - c.oy * k * dt) * damp;
        c.ox += c.vx * dt; c.oy += c.vy * dt;
        x += c.ox; y += c.oy;
      }
      c.x = x; c.y = y;
      c.s = nameSize + (graphSize - nameSize) * t;
      if (pointer.inside) {
        const hd = Math.abs(c.nx + (c.gx - c.nx) * t - pointer.x) + Math.abs(c.ny + (c.gy - c.ny) * t - pointer.y);
        if (hd < hoverD && hd < c.s * 1.2) { hoverD = hd; hover = c.day; }
      }
    }
    draw(hover);
    if (hover !== lastHover) {
      lastHover = hover;
      const d = hover >= 0 ? days[hover] : null;
      const label = d ? `${formatDay(d.date)} · ${d.count === 0 ? 'no commits' : d.count === 1 ? '1 contribution' : `${d.count} contributions`}` : null;
      hoverFns.forEach((f) => f(label, pointer.x, pointer.y));
    }
  }

  function draw(hover: number) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    for (let level = 0; level <= 4; level++) {
      ctx.fillStyle = level === 0 ? colours.empty : colours.levels[level - 1];
      ctx.beginPath();
      for (const c of cells) if (c.level === level) ctx.rect(c.x - c.s / 2, c.y - c.s / 2, c.s, c.s);
      ctx.fill();
    }
    if (hover >= 0) {
      const c = cells[hover];
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
      ctx.strokeRect(c.x - c.s / 2 - 2, c.y - c.s / 2 - 2, c.s + 4, c.s + 4);
    }
  }

  // Pointer, relative to the canvas.
  const move = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top;
    pointer.inside = pointer.x >= 0 && pointer.y >= 0 && pointer.x <= r.width && pointer.y <= r.height;
  };
  window.addEventListener('pointermove', move, { passive: true });
  window.addEventListener('pointerdown', (e) => {
    move(e);
    if (still || !pointer.inside) return;
    const reach = Math.max(140, W * 0.22);
    for (const c of cells) {
      const dx = c.x - pointer.x, dy = c.y - pointer.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > reach) continue;
      const f = Math.pow(1 - d / reach, 1.2) * 1300 * (0.6 + Math.random() * 0.8);
      c.vx += (dx / d) * f; c.vy += (dy / d) * f - f * 0.25;
    }
    loose = 1;
    burstFns.forEach((f) => f());
  }, { passive: true });
  document.addEventListener('pointerleave', () => { pointer.inside = false; });

  layout();
  let last = performance.now(), visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (visible) frame(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  let resizeTimer = 0;
  new ResizeObserver(() => { clearTimeout(resizeTimer); resizeTimer = window.setTimeout(layout, 80); }).observe(canvas);

  return {
    setMorph(v) { morph = Math.max(0, Math.min(1, v)); },
    intro(duration = 2.2) {
      if (still) { introT = 1; return Promise.resolve(); }
      return new Promise((resolve) => {
        const t0 = performance.now();
        const tick = (now: number) => {
          introT = Math.min(1, (now - t0) / (duration * 1000));
          if (introT < 1) requestAnimationFrame(tick); else resolve();
        };
        requestAnimationFrame(tick);
      });
    },
    onHover(fn) { hoverFns.push(fn); },
    onBurst(fn) { burstFns.push(fn); },
    layout,
  };
}
