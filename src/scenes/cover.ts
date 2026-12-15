import type { Project } from '../content';

/**
 * A generated cover for each project: a contour survey of one peak, drawn in
 * the project's accent colour. Used for the hover preview in the work list and
 * as the lead image on case pages until real screenshots are added.
 */
function seeded(text: string) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

export interface CoverOptions { index: number; variant?: number; label?: boolean }

export function coverSvg(p: Project, { index, variant = 0, label = true }: CoverOptions): string {
  const rand = seeded(p.slug + variant);
  const W = 1600, H = 1000;
  const cx = W * (0.55 + (rand() - 0.5) * 0.25), cy = H * (0.52 + (rand() - 0.5) * 0.2);
  const zoom = 1 + variant * 0.55;
  const waves = Array.from({ length: 5 }, () => ({ f: 2 + Math.floor(rand() * 5), a: 0.04 + rand() * 0.09, o: rand() * Math.PI * 2 }));
  const ring = (r: number, k: number) => {
    const pts: string[] = [];
    for (let i = 0; i <= 160; i++) {
      const t = (i / 160) * Math.PI * 2;
      let d = 1;
      for (const w of waves) d += Math.sin(t * w.f + w.o + k * 0.35) * w.a * (0.4 + k * 0.06);
      const rr = r * d * zoom;
      pts.push(`${(cx + Math.cos(t) * rr * 1.35).toFixed(1)},${(cy + Math.sin(t) * rr).toFixed(1)}`);
    }
    return `M${pts.join('L')}Z`;
  };
  const rings = Array.from({ length: 16 }, (_, k) => {
    const r = 26 + k * k * 2.6 + k * 18;
    const major = k % 4 === 0;
    const op = Math.max(0.12, 1 - k * 0.055);
    return `<path d="${ring(r, k)}" fill="none" stroke="${p.accent}" stroke-opacity="${op.toFixed(2)}" stroke-width="${major ? 2.2 : 1.1}" vector-effect="non-scaling-stroke"/>`;
  }).join('');

  let grid = '';
  for (let x = 100; x < W; x += 100) for (let y = 100; y < H; y += 100)
    grid += `<path d="M${x - 5},${y}h10M${x},${y - 5}v10" stroke="#f1ece2" stroke-opacity="0.14"/>`;

  const id = `${p.slug}-${variant}`;
  const n = String(index + 1).padStart(2, '0');
  const lat = (26.85 + (rand() - 0.5) * 0.2).toFixed(2), lon = (80.95 + (rand() - 0.5) * 0.2).toFixed(2);
  const text = label ? `
    <g font-family="JetBrains Mono Variable, ui-monospace, monospace" font-size="30" letter-spacing="5" fill="#f1ece2" fill-opacity="0.6">
      <text x="80" y="130">PEAK ${n}</text>
      <text x="${W - 80}" y="130" text-anchor="end">${lat}° N · ${lon}° E</text>
      <text x="80" y="${H - 104}">${p.year.toUpperCase()}</text>
      <text x="${W - 80}" y="${H - 104}" text-anchor="end" fill="${p.accent}" fill-opacity="1">${p.title.toUpperCase()}</text>
    </g>` : '';

  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice" ${label ? `role="img" aria-label="Contour drawing for ${p.title}"` : 'aria-hidden="true"'}>
    <defs>
      <radialGradient id="g-${id}" cx="${(cx / W).toFixed(3)}" cy="${(cy / H).toFixed(3)}" r="0.6">
        <stop offset="0" stop-color="${p.accent}" stop-opacity="0.32"/>
        <stop offset="0.45" stop-color="${p.accent}" stop-opacity="0.06"/>
        <stop offset="1" stop-color="#0b0e1c" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="#0d1020"/>
    <rect width="${W}" height="${H}" fill="url(#g-${id})"/>
    ${grid}
    <g class="cover__rings">${rings}</g>
    <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="7" fill="${p.accent}"/>
    <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="22" fill="none" stroke="${p.accent}" stroke-opacity="0.5"/>
    ${text}
  </svg>`;
}

/** The project's first screenshot, when it has one that is a picture. */
export function coverImage(p: Project): string | null {
  if (p.cover) return p.cover;
  const m = p.media[0];
  return m && !m.src.endsWith('.mp4') ? m.src : null;
}

/** A real screenshot where the project has one, otherwise the drawn contour cover. */
export function coverHtml(p: Project, opts: CoverOptions): string {
  const src = coverImage(p);
  return src ? `<img src="${src}" alt="" decoding="async" draggable="false">` : coverSvg(p, opts);
}

/** What the WebGL hover effect draws: a picture's address, or the drawn cover as SVG. */
export function coverSource(p: Project, index: number): string {
  return coverImage(p) ?? coverSvg(p, { index, label: false });
}
