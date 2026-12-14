import type { Activity } from '../scenes/activity';

/**
 * The island is a year of commits wound into a spiral.
 * The first day sits at the centre, today at the outer ridge, and every day
 * raises the ground along the spiral by how much was committed.
 * Each project rises as a hill at the day it shipped. Pure maths, no three.js,
 * so the same field drives the mesh, the driving and the minimap.
 */

export interface Spot { x: number; z: number; top: number; day: number }

export interface Island {
  /** Half the width of the square the field covers. */
  half: number;
  /** Ground meets the sea at about this radius. */
  shore: number;
  /** Craft may not go past this radius. */
  limit: number;
  heightAt(x: number, z: number): number;
  /** Day index under a point on the spiral ridge, or -1. */
  dayAt(x: number, z: number): number;
  /** Where each project's hill stands. */
  projects: Spot[];
  /** The centre, where the history begins (the About stone). */
  origin: Spot;
  /** The lighthouse on the shore (Contact). */
  lighthouse: Spot;
  /** Spiral position of a day. */
  spiral(i: number): { x: number; z: number };
}

const HALF = 60;
const RES = 241;                 // samples across; one every 0.5 units
const R_INNER = 3.5, R_OUTER = 30, TURNS = 3.6;
const SHORE = 38, LIMIT = 46;
const RIDGE_H = 2.6, RIDGE_SIGMA = 1.35;
const HILL_H = 3.4, HILL_SIGMA = 2.4;

export function createIsland(activity: Activity, fractions: number[]): Island {
  const days = activity.days;
  const n = Math.max(2, days.length);
  const max = Math.max(1, ...days.map((d) => d.count));

  // Even spacing along an Archimedean spiral: angle grows with the square root of the day.
  const spiral = (i: number) => {
    const t = Math.sqrt(Math.max(0, i) / (n - 1));
    const a = t * TURNS * Math.PI * 2;
    const r = R_INNER + t * (R_OUTER - R_INNER);
    return { x: Math.cos(a) * r, z: Math.sin(a) * r };
  };

  // Splat every day onto a grid as a soft bump; weighted average keeps quiet days quiet.
  const sum = new Float32Array(RES * RES);
  const wsum = new Float32Array(RES * RES);
  const nearest = new Int32Array(RES * RES).fill(-1);
  const best = new Float32Array(RES * RES).fill(Infinity);
  const step = (HALF * 2) / (RES - 1);
  const reach = Math.ceil((RIDGE_SIGMA * 3) / step);
  for (let i = 0; i < days.length; i++) {
    const p = spiral(i);
    const v = Math.sqrt(days[i].count / max);
    const gx = Math.round((p.x + HALF) / step), gz = Math.round((p.z + HALF) / step);
    for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) {
      const ix = gx + dx, iz = gz + dz;
      if (ix < 0 || iz < 0 || ix >= RES || iz >= RES) continue;
      const wx = ix * step - HALF - p.x, wz = iz * step - HALF - p.z;
      const d2 = wx * wx + wz * wz;
      const w = Math.exp(-d2 / (2 * RIDGE_SIGMA * RIDGE_SIGMA));
      const k = iz * RES + ix;
      sum[k] += w * v; wsum[k] += w;
      if (d2 < best[k] && d2 < 1.2) { best[k] = d2; nearest[k] = i; }
    }
  }

  const spot = (day: number): Spot => ({ ...spiral(day), top: 0, day });
  const projects = fractions.map((f) => spot(Math.round(Math.min(1, Math.max(0, f)) * (n - 1))));
  const origin: Spot = { x: 0, z: 0, top: 0, day: 0 };
  // Lighthouse: on the shore just past where the spiral ends, facing the open sea.
  const end = spiral(n - 1);
  const endA = Math.atan2(end.z, end.x) + 0.55;
  const lighthouse: Spot = { x: Math.cos(endA) * (SHORE - 3.5), z: Math.sin(endA) * (SHORE - 3.5), top: 0, day: -1 };

  const smooth = (e0: number, e1: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  const base = (x: number, z: number) => {
    const r = Math.hypot(x, z);
    const dome = 1.1 * (1 - smooth(20, SHORE + 2, r)) + 0.35;          // gentle island, 0.35 at the beach
    const drop = 2.6 * smooth(SHORE - 2, SHORE + 7, r);                  // falls under the sea
    const swell = 0.45 * Math.sin(x * 0.23 + 1.3) * Math.sin(z * 0.19 - 0.4) + 0.25 * Math.sin((x + z) * 0.41);
    return dome - drop + swell * (1 - smooth(SHORE - 6, SHORE, r));
  };

  const field = new Float32Array(RES * RES);
  for (let iz = 0; iz < RES; iz++) for (let ix = 0; ix < RES; ix++) {
    const k = iz * RES + ix;
    const x = ix * step - HALF, z = iz * step - HALF;
    const cover = Math.min(1, wsum[k] / 1.1);
    let h = base(x, z) + (wsum[k] > 0 ? (sum[k] / wsum[k]) * RIDGE_H * cover : 0);
    for (const p of projects) {
      const d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
      h += HILL_H * Math.exp(-d2 / (2 * HILL_SIGMA * HILL_SIGMA));
    }
    // A small flat plinth at the centre and the lighthouse, so the landmarks sit level.
    const dc = Math.hypot(x, z);
    h = h * smooth(1.2, 3.4, dc) + base(0, 0) * (1 - smooth(1.2, 3.4, dc));
    const dl = Math.hypot(x - lighthouse.x, z - lighthouse.z);
    const lh = Math.max(1.4, base(lighthouse.x, lighthouse.z) + 1.2);
    h = h * smooth(1.6, 4.5, dl) + lh * (1 - smooth(1.6, 4.5, dl));
    field[k] = h;
  }

  const heightAt = (x: number, z: number) => {
    const fx = Math.min(RES - 1.001, Math.max(0, (x + HALF) / step));
    const fz = Math.min(RES - 1.001, Math.max(0, (z + HALF) / step));
    const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
    const a = field[iz * RES + ix], b = field[iz * RES + ix + 1];
    const c = field[(iz + 1) * RES + ix], d = field[(iz + 1) * RES + ix + 1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  };
  const dayAt = (x: number, z: number) => {
    const ix = Math.round((x + HALF) / step), iz = Math.round((z + HALF) / step);
    if (ix < 0 || iz < 0 || ix >= RES || iz >= RES) return -1;
    return nearest[iz * RES + ix];
  };

  for (const p of projects) p.top = heightAt(p.x, p.z);
  origin.top = heightAt(0, 0);
  lighthouse.top = heightAt(lighthouse.x, lighthouse.z);

  return { half: HALF, shore: SHORE, limit: LIMIT, heightAt, dayAt, projects, origin, lighthouse, spiral };
}
