import * as THREE from 'three/webgpu';
import { color, mix, positionLocal, smoothstep, float, positionWorld, abs, fract, fwidth, uniform, exp, max as tslMax } from 'three/tsl';
import type { Activity } from './activity';

export interface PeakSpot { x: number; z: number; top: number }

export interface Terrain {
  mesh: THREE.Mesh;
  /** z of "today" in the flight; the ground glows in a thin band there. */
  focusZ: { value: number };
  width: number;
  length: number;
  /** z of the first day (the flight starts here) and of the last day. */
  startZ: number;
  endZ: number;
  zForFraction(f: number): number;
  /** Index into activity.days for a point on the ground, or -1 off the data band. */
  dayAt(x: number, z: number): number;
  peaks: PeakSpot[];
}

const BAND = 5;        // days of the week span x from -BAND to +BAND
const PEAK_H = 4.2;
const PEAK_R = 1.5;

/**
 * Weeks run forward along the flight (-z), weekdays across (x).
 * Heights use the square root of each day's commits, so busy days don't hide quiet ones,
 * then each chosen project rises as a peak at the day it shipped.
 */
export function createTerrain(activity: Activity, peakFractions: number[]): Terrain {
  const days = activity.days;
  const weeks = Math.max(8, Math.ceil(days.length / 7));
  const width = 56, length = weeks * 1.1;
  const startZ = length / 2, endZ = -length / 2;
  const zForFraction = (f: number) => startZ - f * length;

  // Normalised, lightly blurred grid of week x weekday.
  const max = Math.max(1, ...days.map((d) => d.count));
  const raw = (w: number, d: number) => {
    const c = days[w * 7 + d]?.count ?? 0;
    return Math.sqrt(c / max);
  };
  const grid: number[][] = [];
  for (let w = 0; w < weeks; w++) {
    grid[w] = [];
    for (let d = 0; d < 7; d++) {
      let s = 0, n = 0;
      for (let dw = -1; dw <= 1; dw++) for (let dd = -1; dd <= 1; dd++) {
        const ww = w + dw, ddd = d + dd;
        if (ww < 0 || ww >= weeks || ddd < 0 || ddd > 6) continue;
        const k = dw === 0 && dd === 0 ? 4 : 1;
        s += raw(ww, ddd) * k; n += k;
      }
      grid[w][d] = s / n;
    }
  }
  const sample = (u: number, v: number) => {   // u: 0..6 weekday, v: 0..weeks-1
    const w0 = Math.max(0, Math.min(weeks - 1, Math.floor(v))), w1 = Math.min(weeks - 1, w0 + 1);
    const d0 = Math.max(0, Math.min(6, Math.floor(u))), d1 = Math.min(6, d0 + 1);
    const fv = v - w0, fu = u - d0;
    const a = grid[w0][d0] * (1 - fu) + grid[w0][d1] * fu;
    const b = grid[w1][d0] * (1 - fu) + grid[w1][d1] * fu;
    return a * (1 - fv) + b * fv;
  };

  const peaks: PeakSpot[] = peakFractions.map((f, i) => ({ x: (i % 2 ? 1 : -1) * 3.2, z: zForFraction(f), top: 0 }));

  const hills = (x: number, z: number) =>
    0.35 * (Math.sin(x * 0.7 + z * 0.13) * Math.sin(z * 0.31 - x * 0.2) + 1) * 0.5;

  const heightAt = (x: number, z: number) => {
    const v = ((startZ - z) / length) * (weeks - 1);
    const u = ((x + BAND) / (2 * BAND)) * 6;
    const band = 1 - smooth(BAND - 0.5, BAND + 4, Math.abs(x));
    let h = sample(Math.max(0, Math.min(6, u)), Math.max(0, Math.min(weeks - 1, v))) * 3 * band;
    h += hills(x, z) * (0.4 + (1 - band) * 1.6);
    for (const p of peaks) {
      const d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
      h += PEAK_H * Math.exp(-d2 / (2 * PEAK_R * PEAK_R));
    }
    return h;
  };

  const cols = 160, rows = Math.min(900, weeks * 4);
  const geo = new THREE.PlaneGeometry(width, length, cols, rows);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  for (const p of peaks) p.top = heightAt(p.x, p.z);

  // Survey-map shading: indigo lowlands to warm sand on the peaks, glowing contour
  // lines every half unit, a faint grid, and a bright band on the day you are flying over.
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0 });
  const h = positionLocal.y;
  const low = mix(color('#0f1222'), color('#3a2e3f'), smoothstep(0, 1.4, h));
  const mid = mix(low, color('#8a5d4a'), smoothstep(1.2, 3.2, h));
  mat.colorNode = mix(mid, color('#f0d7a2'), smoothstep(3.2, 5.6, h));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const line = (v: any, width: number): any => {
    const d = abs(fract(v.sub(0.5)).sub(0.5));
    return float(1).sub(smoothstep(float(0), fwidth(v).mul(width), d));
  };
  const contours = line(positionWorld.y.mul(2), 1.2).mul(smoothstep(0.05, 0.5, h));
  const majors = line(positionWorld.y.mul(0.5), 1.6).mul(smoothstep(0.05, 0.5, h));
  const survey = tslMax(line(positionWorld.x.mul(0.5), 1), line(positionWorld.z.mul(0.5), 1)).mul(0.06);
  const focus = uniform(startZ);
  const band = exp(abs(positionWorld.z.sub(focus)).mul(-3.5)).mul(smoothstep(-0.1, 0.3, h).mul(0.6).add(0.4));
  mat.emissiveNode = color('#f2b36b').mul(contours.mul(0.22).add(majors.mul(0.55)).add(survey))
    .add(color('#ffd9a0').mul(band.mul(0.9)));

  const mesh = new THREE.Mesh(geo, mat);

  const dayAt = (x: number, z: number) => {
    if (Math.abs(x) > BAND + 0.5) return -1;
    const w = Math.round(((startZ - z) / length) * (weeks - 1));
    const d = Math.round(((x + BAND) / (2 * BAND)) * 6);
    const i = w * 7 + Math.max(0, Math.min(6, d));
    return i >= 0 && i < days.length ? i : -1;
  };

  return { mesh, focusZ: focus, width, length, startZ, endZ, zForFraction, dayAt, peaks };
}

function smooth(e0: number, e1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}
