export interface Day { date: string; count: number }
export interface Activity { login: string; from: string; to: string; total: number; days: Day[]; sample?: boolean }

/**
 * Loads data/contributions.json, saved from the public GitHub calendar.
 * The live site never calls GitHub and holds no token.
 * Until that file exists, a clearly labelled sample year is drawn instead,
 * so the landscape can be designed before the real data is in.
 */
export function loadActivity(): Activity {
  const files = import.meta.glob<Activity>('../../data/contributions.json', { eager: true, import: 'default' });
  return Object.values(files)[0] ?? sampleActivity();
}

/** Deterministic made-up history for design work only. The hero caption says so when it is used. */
function sampleActivity(): Activity {
  const to = new Date(Date.UTC(2026, 11, 12));
  const from = new Date(Date.UTC(2025, 0, 1));
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const days: Day[] = [];
  for (let t = from.getTime(), i = 0; t <= to.getTime(); t += 86400000, i++) {
    const d = new Date(t);
    const season = 0.5 + 0.5 * Math.sin(i / 38) * Math.sin(i / 91 + 1);
    const weekday = d.getUTCDay() === 0 || d.getUTCDay() === 6 ? 0.55 : 1;
    const burst = rand() < 0.06 ? 3 : 1;
    const count = rand() < 0.22 ? 0 : Math.round(season * weekday * burst * (2 + rand() * 9));
    days.push({ date: d.toISOString().slice(0, 10), count });
  }
  const total = days.reduce((s, d) => s + d.count, 0);
  return { login: 'sample', from: days[0].date, to: days[days.length - 1].date, total, days, sample: true };
}

/** Where a project's date falls along the history, from 0 to 1. Falls back to even spacing. */
export function projectFractions(activity: Activity, dates: string[]): number[] {
  const first = Date.parse(activity.from), last = Date.parse(activity.to);
  return dates.map((date, i) => {
    const t = Date.parse(date);
    if (!date || Number.isNaN(t) || t < first || t > last) return 0.18 + (0.74 * i) / Math.max(1, dates.length - 1);
    return (t - first) / Math.max(1, last - first);
  });
}

export const formatDay = (iso: string) =>
  new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
