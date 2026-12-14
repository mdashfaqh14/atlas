import type { Island } from './island';

/**
 * A small north-up survey map in the corner: the island's contours drawn once,
 * then the beacons, your route so far and the craft on top, a few times a second.
 */
export function createMinimap(canvas: HTMLCanvasElement, island: Island) {
  const size = 180, span = island.limit + 2;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = size * dpr; canvas.height = size * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);

  const toPx = (x: number, z: number) => [((x + span) / (2 * span)) * size, ((z + span) / (2 * span)) * size] as const;

  // Base: sea, land tone by height, and a contour line wherever the half-unit band changes.
  const base = document.createElement('canvas');
  base.width = size * dpr; base.height = size * dpr;
  const b = base.getContext('2d')!;
  const img = b.createImageData(base.width, base.height);
  const n = base.width;
  const band = (h: number) => Math.floor(h * 2);
  for (let py = 0; py < n; py++) for (let px = 0; px < n; px++) {
    const x = (px / n) * 2 * span - span, z = (py / n) * 2 * span - span;
    const h = island.heightAt(x, z);
    const k = (py * n + px) * 4;
    let r = 12, g = 15, bl = 30, a = 0;
    if (h > 0) {
      const t = Math.min(1, h / 5.5);
      r = 30 + t * 120; g = 26 + t * 80; bl = 46 + t * 40; a = 255;
      const e = 1.2 * (2 * span) / n;
      if (band(h) !== band(island.heightAt(x + e, z)) || band(h) !== band(island.heightAt(x, z + e))) {
        r = 242; g = 179; bl = 107;
      }
    } else if (h > -0.6) { r = 26; g = 30; bl = 52; a = 255; }
    img.data[k] = r; img.data[k + 1] = g; img.data[k + 2] = bl; img.data[k + 3] = a;
  }
  b.putImageData(img, 0, 0);

  let last = 0;
  return {
    draw(now: number, craft: { x: number; z: number; heading: number }, marks: { x: number; z: number; color: string; near: boolean }[],
      trail: Float32Array, trailCount: number, target: { x: number; z: number } | null) {
      if (now - last < 66) return;
      last = now;
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.beginPath(); ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = 'rgba(11,14,28,0.72)';
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(base, 0, 0, size, size);

      ctx.fillStyle = 'rgba(255,217,160,0.85)';
      for (let i = 0; i < trailCount; i++) {
        const [px, py] = toPx(trail[i * 2], trail[i * 2 + 1]);
        ctx.fillRect(px - 0.6, py - 0.6, 1.2, 1.2);
      }
      for (const m of marks) {
        const [px, py] = toPx(m.x, m.z);
        ctx.fillStyle = m.color;
        ctx.beginPath(); ctx.arc(px, py, m.near ? 4.5 : 3, 0, Math.PI * 2); ctx.fill();
      }
      if (target) {
        const [px, py] = toPx(target.x, target.z);
        ctx.strokeStyle = '#ffd9a0'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.stroke();
      }
      const [cx, cy] = toPx(craft.x, craft.z);
      ctx.translate(cx, cy);
      ctx.rotate(-craft.heading + Math.PI);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4, 4); ctx.lineTo(0, 2); ctx.lineTo(-4, 4); ctx.closePath(); ctx.fill();
      ctx.restore();
    },
  };
}
