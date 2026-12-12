import * as THREE from 'three/webgpu';
import { color, mix, positionLocal, smoothstep, uniform } from 'three/tsl';
import type { Activity } from './activity';

/**
 * Kit-check terrain: weeks run forward along the flight path, weekdays across.
 * Heights are set on the CPU here; January's build moves them into a terrain
 * shader with the commit readout and project peaks.
 */
export function createTerrain(activity: Activity | null) {
  const weeks = activity ? Math.max(2, Math.ceil(activity.days.length / 7)) : 52;
  const across = 7;
  const width = 14, length = weeks * 1.2;

  const geo = new THREE.PlaneGeometry(width, length, across - 1, weeks - 1);
  geo.rotateX(-Math.PI / 2);

  const max = activity ? Math.max(1, ...activity.days.map((d) => d.count)) : 1;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < across; d++) {
      const count = activity?.days[w * 7 + d]?.count ?? 0;
      const h = Math.sqrt(count / max) * 3.2; // square root keeps busy days from hiding quiet ones
      pos.setY(w * across + d, h);
    }
  }
  geo.computeVertexNormals();

  const peak = uniform(3.2);
  const mat = new THREE.MeshStandardNodeMaterial({ flatShading: true, roughness: 0.9, metalness: 0 });
  mat.colorNode = mix(color('#1d2027'), color('#d9c38a'), smoothstep(0, peak, positionLocal.y));

  const mesh = new THREE.Mesh(geo, mat);
  return { mesh, length };
}
