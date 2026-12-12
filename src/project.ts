import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/inter-tight';
import '@fontsource-variable/jetbrains-mono';
import './styles/base.css';
import './styles/atlas.css';
import { initSmoothScroll, revealHeadings } from './kit/motion';
import { createCursor } from './kit/cursor';
import { projects, reportPlaceholders } from './content';
import { fillShared } from './shared';
import { coverSvg } from './scenes/cover';

const slug = new URLSearchParams(location.search).get('p');
const index = projects.findIndex((p) => p.slug === slug);
if (index < 0) location.replace('./404.html');
const p = projects[Math.max(0, index)];
const next = projects[(index + 1) % projects.length];

document.title = `${p.title} · Atlas`;
document.querySelector('meta[name="description"]')?.setAttribute('content', p.summary);

const set = (sel: string, text: string) => { document.querySelector(sel)!.textContent = text; };
set('[data-p-index]', String(index + 1).padStart(2, '0'));
set('[data-p-title]', p.title);
set('[data-p-summary]', p.summary);
set('[data-p-year]', p.year);
set('[data-p-role]', p.role);
set('[data-p-problem]', p.problem);
set('[data-p-built]', p.built);
set('[data-p-learned]', p.learned);
document.querySelector('[data-p-tools]')!.innerHTML = p.tools.map((t) => `<li>${t}</li>`).join('');

const live = document.querySelector<HTMLAnchorElement>('[data-p-link]')!;
if (p.link) { live.href = p.link; if (p.linkLabel) live.textContent = p.linkLabel; } else live.hidden = true;
document.documentElement.style.setProperty('--accent-p', p.accent);

const media = document.querySelector('[data-p-media]')!;
media.innerHTML = p.media.length
  ? p.media.map((m) => m.src.endsWith('.mp4')
      ? `<video src="${m.src}" muted loop playsinline autoplay aria-label="${m.alt}"></video>`
      : `<img src="${m.src}" alt="${m.alt}" loading="lazy">`).join('')
  : [0, 1, 2].map((v) => `<figure class="case__cover">${coverSvg(p, { index, variant: v, label: v === 0 })}</figure>`).join('');

const nextLink = document.querySelector<HTMLAnchorElement>('[data-p-next]')!;
nextLink.href = `./project.html?p=${next.slug}`;
nextLink.querySelector('[data-p-next-title]')!.textContent = next.title;

fillShared();
reportPlaceholders();
initSmoothScroll();
revealHeadings();
createCursor();
