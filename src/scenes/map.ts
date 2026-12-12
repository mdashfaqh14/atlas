import type { Activity } from './activity';
import type { Project } from '../content';

/**
 * The still, flat version of the landscape: a contour map of weekly activity
 * with each project as a button. Used on phones and under reduced motion,
 * and if the browser can't start 3D.
 */
export function renderMap(host: HTMLElement, activity: Activity, projects: Project[], fractions: number[]): void {
  const weeks: number[] = [];
  activity.days.forEach((d, i) => { weeks[Math.floor(i / 7)] = (weeks[Math.floor(i / 7)] ?? 0) + d.count; });
  const smooth = weeks.map((_, i) => {
    let s = 0, n = 0;
    for (let k = -2; k <= 2; k++) { const v = weeks[i + k]; if (v !== undefined) { s += v; n++; } }
    return s / n;
  });
  const max = Math.max(1, ...smooth);
  // Drawn in a 1000-wide box and stretched to fit; strokes keep their width.
  const W = 1000, H = 300, base = 270, last = Math.max(1, smooth.length - 1);
  const x = (i: number) => (i / last) * W;

  const line = (k: number) => smooth
    .map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)},${(base - Math.sqrt(v / max) * 240 * k).toFixed(2)}`)
    .join('');
  const fill = `${line(1)}L${W},${H}L0,${H}Z`;
  const contours = [1, 0.84, 0.68, 0.52, 0.36, 0.2]
    .map((k, i) => `<path d="${line(k)}" pathLength="1" class="map__line${i === 0 ? ' map__line--top' : ''}"/>`)
    .join('');

  // One label per quarter, with the year on January, so labels never collide.
  let ticks = '';
  let lastMonth = '';
  activity.days.forEach((d, i) => {
    const m = d.date.slice(0, 7);
    if (m === lastMonth || i % 7 !== 0) return;
    lastMonth = m;
    const month = Number(m.slice(5));
    const left = (x(i / 7) / W) * 100;
    const quarter = (month - 1) % 3 === 0;
    const label = quarter
      ? new Date(d.date + 'T00:00:00Z').toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }) + (month === 1 ? ` ${m.slice(0, 4)}` : '')
      : '';
    ticks += `<span class="map__tick${quarter ? ' map__tick--major' : ''}${month === 1 ? ' map__tick--year' : ''}" style="left:${left.toFixed(2)}%">${label}</span>`;
  });

  host.innerHTML = `
    <div class="map__head">
      <p class="eyebrow">Weekly contributions · ${formatRange(activity)}</p>
      <p class="map__total">${activity.total.toLocaleString('en')}</p>
    </div>
    <div class="map__canvas" role="region" aria-label="Map of ${activity.total.toLocaleString('en')} contributions over time">
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="map-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#f2b36b" stop-opacity="0.22"/><stop offset="1" stop-color="#f2b36b" stop-opacity="0"/>
        </linearGradient></defs>
        <path d="${fill}" fill="url(#map-fill)"/>${contours}
      </svg>
      <div class="map__axis">${ticks}</div>
      ${projects.map((p, i) => {
        const px = fractions[i] * 100;
        const wk = Math.round(fractions[i] * last);
        const y = 100 - (Math.sqrt((smooth[wk] ?? 0) / max) * 240 + (H - base)) / H * 100;
        return `<a class="map__peak${px > 78 ? ' map__peak--left' : ''}" href="./project.html?p=${p.slug}" style="left:${px.toFixed(2)}%;top:${y.toFixed(2)}%;--accent-p:${p.accent}" data-cursor>
          <span class="map__pin" aria-hidden="true"></span>
          <span class="map__name"><i>${String(i + 1).padStart(2, '0')}</i>${p.title}</span></a>`;
      }).join('')}
    </div>`;
}

function formatRange(a: Activity): string {
  const f = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  return `${f(a.from)} to ${f(a.to)}`;
}
