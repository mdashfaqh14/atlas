import { gsap } from '../kit/motion';

export interface MenuItem { group: string; label: string; hint?: string; run(): void }

/**
 * A keyboard menu for the whole site: press ⌘K, Ctrl+K or / and type to jump
 * to a project, a section or a link. Arrow keys move, Enter goes, Esc closes.
 */
export function commandMenu(items: MenuItem[], lock?: { stop(): void; start(): void } | null): void {
  const root = document.createElement('div');
  root.className = 'cmd';
  root.hidden = true;
  root.innerHTML = `
    <div class="cmd__scrim" data-cmd-close></div>
    <div class="cmd__panel" role="dialog" aria-modal="true" aria-label="Jump to">
      <label class="cmd__field mono"><span aria-hidden="true">→</span>
        <input class="cmd__input" type="text" placeholder="Jump to a project, a section or a link" autocomplete="off" spellcheck="false"
          role="combobox" aria-expanded="true" aria-controls="cmd-list" aria-autocomplete="list">
      </label>
      <ul class="cmd__list" id="cmd-list" role="listbox"></ul>
      <p class="cmd__foot mono"><span>↑ ↓ move</span><span>Enter go</span><span>Esc close</span></p>
    </div>`;
  document.body.appendChild(root);
  const input = root.querySelector<HTMLInputElement>('.cmd__input')!;
  const list = root.querySelector<HTMLUListElement>('.cmd__list')!;
  const panel = root.querySelector<HTMLElement>('.cmd__panel')!;
  let shown: MenuItem[] = [];
  let pick = 0;
  let lastFocus: Element | null = null;

  const render = () => {
    const q = input.value.trim().toLowerCase();
    shown = items.filter((it) => !q || `${it.group} ${it.label} ${it.hint ?? ''}`.toLowerCase().includes(q));
    pick = Math.min(pick, Math.max(0, shown.length - 1));
    let group = '';
    list.innerHTML = shown.length ? shown.map((it, i) => {
      const head = it.group !== group ? `<li class="cmd__group mono" role="presentation">${(group = it.group)}</li>` : '';
      return `${head}<li class="cmd__item${i === pick ? ' is-on' : ''}" id="cmd-${i}" role="option" aria-selected="${i === pick}" data-i="${i}">
        <span>${it.label}</span>${it.hint ? `<span class="cmd__hint mono">${it.hint}</span>` : ''}</li>`;
    }).join('') : '<li class="cmd__empty mono" role="presentation">Nothing by that name</li>';
    input.setAttribute('aria-activedescendant', shown.length ? `cmd-${pick}` : '');
    list.querySelector('.is-on')?.scrollIntoView({ block: 'nearest' });
  };

  const open = () => {
    if (!root.hidden) return;
    lastFocus = document.activeElement;
    root.hidden = false;
    input.value = ''; pick = 0; render();
    lock?.stop();
    input.focus();
    gsap.fromTo(root.querySelector('.cmd__scrim'), { opacity: 0 }, { opacity: 1, duration: 0.3 });
    gsap.fromTo(panel, { y: 24, opacity: 0, scale: 0.98 }, { y: 0, opacity: 1, scale: 1, duration: 0.45, ease: 'expo.out' });
  };
  const close = (then?: () => void) => {
    if (root.hidden) return;
    gsap.to(panel, { y: 12, opacity: 0, duration: 0.2, ease: 'power2.in' });
    gsap.to(root.querySelector('.cmd__scrim'), {
      opacity: 0, duration: 0.25, onComplete: () => {
        root.hidden = true;
        lock?.start();
        if (then) then(); else (lastFocus as HTMLElement | null)?.focus?.();
      },
    });
  };
  const go = (i: number) => { const it = shown[i]; if (it) close(() => it.run()); };

  input.addEventListener('input', () => { pick = 0; render(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); pick = (pick + 1) % Math.max(1, shown.length); render(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); pick = (pick - 1 + shown.length) % Math.max(1, shown.length); render(); }
    else if (e.key === 'Enter') { e.preventDefault(); go(pick); }
    else if (e.key === 'Tab') e.preventDefault();
  });
  list.addEventListener('pointermove', (e) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>('.cmd__item');
    if (li && Number(li.dataset.i) !== pick) { pick = Number(li.dataset.i); render(); }
  });
  list.addEventListener('click', (e) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>('.cmd__item');
    if (li) go(Number(li.dataset.i));
  });
  root.querySelector('[data-cmd-close]')!.addEventListener('click', () => close());
  document.addEventListener('keydown', (e) => {
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); if (root.hidden) open(); else close(); }
    else if (e.key === '/' && !typing && root.hidden) { e.preventDefault(); open(); }
    else if (e.key === 'Escape' && !root.hidden) { e.preventDefault(); close(); }
  });
  document.querySelectorAll<HTMLElement>('[data-cmd-open]').forEach((b) => b.addEventListener('click', open));
}

/** The site's own entries: every project, the three sections and the outside links. */
export function siteMenu(opts: {
  projects: { slug: string; title: string; year: string }[];
  lab?: { title: string; link: string }[];
  links: { github?: string; x?: string; email?: string };
  goTo(href: string, title: string): void;
  openProject?(i: number): void;
  scrollTo?(id: string): void;
  lock?: { stop(): void; start(): void } | null;
}): void {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  document.querySelectorAll('[data-cmd-key]').forEach((k) => { k.textContent = mac ? '⌘K' : 'Ctrl K'; });
  const section = (id: string, label: string): MenuItem => ({
    group: 'Sections', label, hint: `0${['work', 'lab', 'about', 'contact'].indexOf(id) + 1}`,
    run: () => (opts.scrollTo ? opts.scrollTo(id) : opts.goTo(`./#${id}`, 'Md Ashfaq')),
  });
  const out = (label: string, href: string, hint: string, group = 'Elsewhere'): MenuItem => ({
    group, label, hint, run: () => { window.open(href, '_blank', 'noopener'); },
  });
  const items: MenuItem[] = [
    ...opts.projects.map((p, i): MenuItem => ({
      group: 'Work', label: p.title, hint: p.year,
      run: () => (opts.openProject ? opts.openProject(i) : opts.goTo(`./project.html?p=${p.slug}`, p.title)),
    })),
    ...(opts.lab ?? []).map((l): MenuItem => out(l.title, l.link, 'Live ↗', 'Lab')),
    section('work', 'Selected work'), section('lab', 'Lab'), section('about', 'About'), section('contact', 'Contact'),
  ];
  if (opts.links.email?.includes('@')) items.push(out('Email', `mailto:${opts.links.email}`, 'Write'));
  if (opts.links.github) items.push(out('GitHub', opts.links.github, 'Code ↗'));
  if (opts.links.x) items.push(out('X', opts.links.x, 'Posts ↗'));
  items.push({
    group: 'Elsewhere', label: 'Copy the link to this page', hint: 'Share',
    run: () => { navigator.clipboard?.writeText(location.href).catch(() => undefined); },
  });
  commandMenu(items, opts.lock);
}
