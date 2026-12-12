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
  const step = 7, H = 240, base = 210, W = smooth.length * step;
  const x = (i: number) => i * step;

  const line = (k: number) => smooth
    .map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${(base - Math.sqrt(v / max) * 170 * k).toFixed(1)}`)
    .join('');
  const contours = [1, 0.8, 0.6, 0.4, 0.2]
    .map((k, i) => `<path d="${line(k)}" class="map__line${i === 0 ? ' map__line--top' : ''}"/>`)
    .join('');

  let ticks = '';
  let lastMonth = '';
  activity.days.forEach((d, i) => {
    const m = d.date.slice(0, 7);
    if (m !== lastMonth && i % 7 === 0) {
      lastMonth = m;
      const label = new Date(d.date + 'T00:00:00Z').toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
      const tx = x(i / 7);
      ticks += `<line x1="${tx}" x2="${tx}" y1="${base + 4}" y2="${base + 10}" class="map__tick"/>` +
        `<text x="${tx + 3}" y="${base + 24}" class="map__label">${label}${m.endsWith('-01') ? ' ' + m.slice(0, 4) : ''}</text>`;
    }
  });

  host.innerHTML = `
    <div class="map__scroll" tabindex="0" role="region" aria-label="Map of ${activity.total.toLocaleString('en')} contributions over time">
      <div class="map__canvas" style="width:${W}px">
        <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${contours}${ticks}</svg>
        ${projects.map((p, i) => {
          const px = fractions[i] * W;
          return `<a class="map__peak" href="./project.html?p=${p.slug}" style="left:${px}px" data-cursor>
            <span class="map__pin" aria-hidden="true"></span><span class="map__name">${p.title}</span></a>`;
        }).join('')}
      </div>
    </div>`;
}
