/**
 * The game on the island: goals to finish, paints to win, and a short guide
 * that teaches the controls by doing them. Progress is saved in the browser,
 * so it carries on after visiting a project and coming back.
 */
import { gsap } from '../kit/motion';

export type GoalId = 'shards' | 'lit' | 'strike' | 'air' | 'lap' | 'chaos' | 'secret';
export type PaintId = 'cream' | 'amber' | 'gold' | 'red' | 'teal' | 'violet' | 'pink' | 'chrome';

export const PAINTS: Record<PaintId, { name: string; hex: string; metal?: boolean }> = {
  cream: { name: 'Cream', hex: '#efe7d6' },
  amber: { name: 'Amber', hex: '#f2a04a' },
  red: { name: 'Signal red', hex: '#c8352b' },
  teal: { name: 'Sea teal', hex: '#2fb3a5' },
  violet: { name: 'Violet', hex: '#7d6bff' },
  pink: { name: 'Chaos pink', hex: '#ff6fae' },
  chrome: { name: 'Chrome', hex: '#d7dde8', metal: true },
  gold: { name: 'Gold', hex: '#ffc94d', metal: true },
};

export const LAP_TARGET = 35;
export const CHAOS_TARGET = 50;

interface Goal { id: GoalId; reward: PaintId; label(g: Game): string }
const GOALS: Goal[] = [
  { id: 'shards', reward: 'amber', label: (g) => `Collect the four survey shards (${g.state.shards.length}/4)` },
  { id: 'lit', reward: 'gold', label: (g) => g.done('shards') ? 'Take the shards to the lighthouse' : 'Light the lighthouse' },
  { id: 'strike', reward: 'red', label: () => 'Knock down all ten pins' },
  { id: 'air', reward: 'teal', label: () => 'Boost off a sea ramp and stay up a second' },
  { id: 'lap', reward: 'violet', label: () => `Lap the island in under ${LAP_TARGET} seconds` },
  { id: 'chaos', reward: 'pink', label: () => `Knock over ${CHAOS_TARGET} things` },
  { id: 'secret', reward: 'chrome', label: (g) => g.done('secret') ? 'Find the first commit' : 'Find what is hidden out at sea' },
];

interface State { goals: GoalId[]; shards: number[]; paint: PaintId; guide: number }
const KEY = 'atlas:game';

function load(): State {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (v && Array.isArray(v.goals)) return { goals: v.goals, shards: v.shards ?? [], paint: v.paint ?? 'cream', guide: v.guide ?? 0 };
  } catch { /* start fresh */ }
  // Older visits saved the golden stone on its own.
  const goals: GoalId[] = localStorage.getItem('atlas:found') ? ['secret'] : [];
  return { goals, shards: [], paint: 'cream', guide: 0 };
}

export interface GuideStep { id: 'drive' | 'crates' | 'boost' | 'jump' | 'goal'; text: string }

export interface Game {
  state: State;
  done(id: GoalId): boolean;
  /** Mark a goal done. Returns the paint it unlocks, or null if it was already done. */
  complete(id: GoalId): PaintId | null;
  addShard(i: number): boolean;
  unlocked(): PaintId[];
  setPaint(id: PaintId): void;
  onPaint(fn: (p: PaintId) => void): void;
  guide(): GuideStep | null;
  advance(id: GuideStep['id']): boolean;
  refresh(): void;
}

export function createGame(root: HTMLElement, touch: boolean): Game {
  const state = load();
  const save = () => localStorage.setItem(KEY, JSON.stringify(state));
  const paintFns: ((p: PaintId) => void)[] = [];

  const steps: GuideStep[] = [
    { id: 'drive', text: touch ? 'Put your thumb on the lower left and push up to drive' : 'Hold <kbd>W</kbd> or <kbd>↑</kbd> to drive' },
    { id: 'crates', text: 'Smash through the crates ahead' },
    { id: 'boost', text: touch ? 'Push the stick all the way out to boost' : 'Hold <kbd>Shift</kbd> to boost' },
    { id: 'jump', text: touch ? 'Tap <b>Jump</b> to hop' : 'Press <kbd>Space</kbd> to jump' },
    { id: 'goal', text: 'Follow the beams and grab the survey shard at each project' },
  ];

  // Goal list, top left.
  const panel = document.createElement('section');
  panel.className = 'w-goals';
  panel.setAttribute('aria-label', 'Goals');
  panel.innerHTML = `
    <button class="w-goals__head" type="button" aria-expanded="${touch ? 'false' : 'true'}" data-cursor>
      <span>Goals</span><b data-g-count></b><i aria-hidden="true"></i>
    </button>
    <div class="w-goals__body">
      <ol class="w-goals__list"></ol>
      <p class="w-goals__paint-label">Paint</p>
      <div class="w-goals__paints" role="radiogroup" aria-label="Craft paint"></div>
    </div>`;
  root.append(panel);
  const head = panel.querySelector<HTMLButtonElement>('.w-goals__head')!;
  head.addEventListener('click', () => head.setAttribute('aria-expanded', String(head.getAttribute('aria-expanded') !== 'true')));
  const list = panel.querySelector('.w-goals__list')!;
  const paints = panel.querySelector('.w-goals__paints')!;
  const count = panel.querySelector('[data-g-count]')!;

  // First-minute guide, top centre.
  const guideEl = document.createElement('p');
  guideEl.className = 'w-guide';
  guideEl.setAttribute('aria-live', 'polite');
  root.append(guideEl);

  const game: Game = {
    state,
    done: (id) => state.goals.includes(id),
    complete(id) {
      if (state.goals.includes(id)) return null;
      state.goals.push(id);
      save();
      game.refresh();
      const li = list.querySelector(`[data-goal="${id}"]`);
      if (li) gsap.fromTo(li, { scale: 1.08, backgroundColor: 'rgba(242,179,107,0.25)' }, { scale: 1, backgroundColor: 'rgba(242,179,107,0)', duration: 1.2, ease: 'elastic.out(1, 0.5)' });
      gsap.fromTo(count, { scale: 1.6 }, { scale: 1, duration: 0.6, ease: 'back.out(3)' });
      return GOALS.find((g) => g.id === id)!.reward;
    },
    addShard(i) {
      if (state.shards.includes(i)) return false;
      state.shards.push(i);
      save();
      game.refresh();
      return true;
    },
    unlocked: () => ['cream' as PaintId].concat(GOALS.filter((g) => state.goals.includes(g.id)).map((g) => g.reward)),
    setPaint(id) {
      if (!game.unlocked().includes(id)) return;
      state.paint = id; save(); game.refresh();
      paintFns.forEach((f) => f(id));
    },
    onPaint(fn) { paintFns.push(fn); },
    guide: () => (state.guide < steps.length ? steps[state.guide] : null),
    advance(id) {
      const cur = game.guide();
      if (!cur || cur.id !== id) return false;
      state.guide++;
      save();
      showGuide(true);
      return true;
    },
    refresh() {
      count.textContent = `${state.goals.length}/${GOALS.length}`;
      list.innerHTML = GOALS.map((g) => {
        const d = state.goals.includes(g.id);
        const locked = g.id === 'lit' && !state.goals.includes('shards') ? ' is-locked' : '';
        return `<li data-goal="${g.id}" class="${d ? 'is-done' : ''}${locked}"><i aria-hidden="true"></i><span>${g.label(game)}</span><em style="--paint:${PAINTS[g.reward].hex}" title="Wins ${PAINTS[g.reward].name} paint"></em></li>`;
      }).join('');
      const have = game.unlocked();
      paints.innerHTML = (Object.keys(PAINTS) as PaintId[]).map((id) => {
        const on = have.includes(id);
        return `<button type="button" role="radio" aria-checked="${state.paint === id}" ${on ? '' : 'disabled'} data-paint="${id}"
          style="--paint:${PAINTS[id].hex}" aria-label="${PAINTS[id].name}${on ? '' : ', locked'}" title="${PAINTS[id].name}${on ? '' : ' (finish a goal to unlock)'}"></button>`;
      }).join('');
    },
  };
  paints.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-paint]');
    if (b && !b.disabled) game.setPaint(b.dataset.paint as PaintId);
  });

  function showGuide(animate: boolean) {
    const step = game.guide();
    if (!step) {
      if (animate) gsap.to(guideEl, { autoAlpha: 0, y: -10, duration: 0.5 });
      else guideEl.style.display = 'none';
      return;
    }
    const dots = steps.map((_, i) => `<i class="${i < state.guide ? 'is-done' : i === state.guide ? 'is-now' : ''}"></i>`).join('');
    const set = () => { guideEl.innerHTML = `<span class="w-guide__dots">${dots}</span><span>${step.text}</span>`; };
    if (animate) {
      gsap.timeline().to(guideEl, { autoAlpha: 0, y: -8, duration: 0.25, onComplete: set })
        .fromTo(guideEl, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: 'back.out(2)' });
    } else set();
  }
  showGuide(false);
  game.refresh();
  return game;
}
