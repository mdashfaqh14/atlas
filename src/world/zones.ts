/**
 * Each project as a place on the island, not a pop-up card: a lit board by the
 * road tells you what it is, and a glowing pad in front of it fills up while
 * you sit on it. When the ring is full, you go in.
 */
import * as THREE from 'three/webgpu';
import { color, uv, float, smoothstep, time, sin, atan, uniform, length, step } from 'three/tsl';
import type { Project } from '../content';

export interface ZoneSpot {
  x: number; z: number;
  accent: string;
  index: number;
  project: Project;
}

export interface Zone {
  spot: ZoneSpot;
  x: number; z: number;
  progress: number;
  /** Where the board's posts stand, so the craft can bump into them. */
  posts: { x: number; z: number; y: number }[];
}

export interface Zones {
  group: THREE.Group;
  zones: Zone[];
  /** Returns the zone whose pad has just filled, if any. */
  update(cx: number, cz: number, speed: number, dt: number, active: boolean): Zone | null;
  /** The zone the craft is on, if any. */
  current(): Zone | null;
}

const PAD_R = 1.7;

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > width && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function boardTexture(spot: ZoneSpot, keyHint: string): THREE.CanvasTexture {
  const W = 1024, H = 640;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const draw = () => {
    const ctx = c.getContext('2d')!;
    const p = spot.project;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#171a2a'); g.addColorStop(1, '#0c0e18');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = spot.accent; ctx.fillRect(0, 0, W, 10);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 2;
    for (let y = 120; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(64, y); ctx.lineTo(W - 64, y); ctx.stroke(); }
    ctx.fillStyle = spot.accent;
    ctx.font = '500 30px "JetBrains Mono Variable", ui-monospace, monospace';
    ctx.fillText(`${String(spot.index + 1).padStart(2, '0')}  ·  ${p.year.toUpperCase()}  ·  ${p.role.toUpperCase()}`.slice(0, 52), 64, 96);
    ctx.fillStyle = '#f4efe6';
    ctx.font = '400 128px "Instrument Serif", "Times New Roman", serif';
    const title = wrap(ctx, p.title, W - 128).slice(0, 2);
    title.forEach((t, i) => ctx.fillText(t, 60, 240 + i * 118));
    ctx.fillStyle = 'rgba(244,239,230,0.72)';
    ctx.font = '400 36px "Inter Tight Variable", system-ui, sans-serif';
    const top = 240 + title.length * 118 - 40;
    wrap(ctx, p.summary, W - 128).slice(0, 3).forEach((t, i) => ctx.fillText(t, 64, top + i * 48));
    ctx.fillStyle = spot.accent;
    ctx.font = '500 28px "JetBrains Mono Variable", ui-monospace, monospace';
    ctx.fillText(`PARK ON THE GLOWING PAD TO GO IN${keyHint}`, 64, H - 56);
    tex.needsUpdate = true;
  };
  draw();
  // Draw again once the web fonts have loaded, so the board uses them.
  document.fonts?.ready.then(draw).catch(() => {});
  return tex;
}

export function createZones(spots: ZoneSpot[], heightAt: (x: number, z: number) => number, keyHint: string): Zones {
  const group = new THREE.Group();
  const zones: Zone[] = [];
  const slope = (x: number, z: number) => Math.hypot(heightAt(x + 0.8, z) - heightAt(x - 0.8, z), heightAt(x, z + 0.8) - heightAt(x, z - 0.8));
  const fills: { u: ReturnType<typeof uniform>; z: Zone }[] = [];

  for (const spot of spots) {
    // Find a flat spot between the tower and the middle, past the standing stones.
    const toMid = Math.atan2(-spot.x, -spot.z);
    let best = { x: spot.x + Math.sin(toMid) * 6, z: spot.z + Math.cos(toMid) * 6, s: Infinity };
    for (let r = 5.6; r <= 8.5; r += 0.5) {
      for (const da of [-0.5, -0.25, 0, 0.25, 0.5]) {
        const x = spot.x + Math.sin(toMid + da) * r, z = spot.z + Math.cos(toMid + da) * r;
        const s = slope(x, z) + Math.abs(da) * 0.2 + (r - 5.6) * 0.03;
        if (s < best.s) best = { x, z, s };
      }
    }
    const zone: Zone = { spot, x: best.x, z: best.z, progress: 0, posts: [] };
    zones.push(zone);
    const gy = Math.max(0, heightAt(best.x, best.z));

    // The pad: a ring that fills clockwise as you wait on it.
    const fill = uniform(0);
    fills.push({ u: fill, z: zone });
    const padMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const d = uv().sub(0.5);
    const r = length(d).mul(2);
    const ang = atan(d.y, d.x).div(Math.PI * 2).add(0.5);
    const ring = smoothstep(0.80, 0.84, r).mul(float(1).sub(smoothstep(0.96, 1.0, r)));
    const inner = float(1).sub(smoothstep(0.0, 0.8, r)).mul(0.18);
    const filled = ring.mul(step(ang, fill)).mul(2.4);
    const pulse = sin(time.mul(2.4).sub(r.mul(6))).mul(0.5).add(0.5);
    padMat.colorNode = color(spot.accent).mul(ring.mul(0.5).add(filled).add(inner.mul(pulse.add(0.4))));
    const padGeo = new THREE.CircleGeometry(PAD_R, 64);
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(best.x, gy + 0.08, best.z);
    pad.renderOrder = 2;
    group.add(pad);

    // A soft column of light over the pad so it can be found from afar.
    const colMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    colMat.colorNode = color(spot.accent).mul(0.6);
    colMat.opacityNode = float(1).sub(uv().y).pow(3).mul(0.35).mul(sin(time.mul(1.5)).mul(0.15).add(0.85));
    const col = new THREE.Mesh(new THREE.CylinderGeometry(PAD_R * 0.98, PAD_R * 0.98, 3, 48, 1, true), colMat);
    col.position.set(best.x, gy + 1.55, best.z);
    group.add(col);

    // The board, on two posts beside the pad, facing the way you come in.
    const face = Math.atan2(-best.x, -best.z) + 0.0;
    const side = 2.9;
    const bx = best.x + Math.cos(face) * side, bz = best.z - Math.sin(face) * side;
    const by = Math.max(0, heightAt(bx, bz));
    const board = new THREE.Group();
    board.position.set(bx, by, bz);
    board.rotation.y = face;
    const postMat = new THREE.MeshStandardNodeMaterial({ color: '#23262f', roughness: 0.5, metalness: 0.6 });
    for (const px of [-1.35, 1.35]) {
      const wx = bx + Math.cos(face) * px, wz = bz - Math.sin(face) * px;
      zone.posts.push({ x: wx, z: wz, y: Math.max(0, heightAt(wx, wz)) });
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.6, 0.09), postMat);
      post.position.set(px, 1.3, -0.02);
      post.castShadow = true;
      board.add(post);
    }
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.82, 0.06), postMat);
    frame.position.set(0, 1.85, -0.05);
    frame.castShadow = true;
    const faceMat = new THREE.MeshBasicNodeMaterial({ map: boardTexture(spot, keyHint) });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.75), faceMat);
    screen.position.set(0, 1.85, -0.015);
    const glow = new THREE.PointLight(spot.accent, 3, 5, 1.6);
    glow.position.set(0, 1.9, 0.8);
    board.add(frame, screen, glow);
    group.add(board);
  }

  let on: Zone | null = null;
  return {
    group, zones,
    current: () => on,
    update(cx, cz, speed, dt, active) {
      on = null;
      let done: Zone | null = null;
      for (const z of zones) {
        const inside = active && Math.hypot(cx - z.x, cz - z.z) < PAD_R * 0.95;
        if (inside) on = z;
        const filling = inside && speed < 7;
        z.progress = filling ? Math.min(1, z.progress + dt / 1.1) : Math.max(0, z.progress - dt * 1.6);
        if (z.progress >= 1) { done = z; z.progress = 0; }
      }
      for (const f of fills) (f.u as unknown as { value: number }).value = f.z.progress;
      return done;
    },
  };
}
