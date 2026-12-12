export interface Day { date: string; count: number }
export interface Activity { login: string; from: string; to: string; total: number; days: Day[] }

/**
 * Loads data/contributions.json written by `npm run data`.
 * The live site never calls GitHub and holds no token.
 * Without the file, the kit check draws a flat plain rather than made-up numbers.
 */
export function loadActivity(): Activity | null {
  const files = import.meta.glob<Activity>('../../data/contributions.json', { eager: true, import: 'default' });
  return Object.values(files)[0] ?? null;
}
