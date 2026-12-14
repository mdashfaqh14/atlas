import * as THREE from 'three/webgpu';
import { color } from 'three/tsl';

/**
 * Small puffs that live for a moment and shrink away: orange exhaust from the
 * thrusters, sand dust off the ground, white spray off the sea. Updated on the
 * CPU because there are never more than a couple of hundred alive.
 */
export interface Puffs {
  mesh: THREE.InstancedMesh;
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number): void;
  update(dt: number): void;
}

export function createPuffs(max: number, tint: string, glow: number, additive: boolean): Puffs {
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  mat.colorNode = color(tint).mul(glow);
  mat.opacity = additive ? 0.9 : 0.32;
  if (additive) mat.blending = THREE.AdditiveBlending;
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mat, max);
  mesh.frustumCulled = false;
  mesh.count = max;

  const pos = new Float32Array(max * 3), vel = new Float32Array(max * 3);
  const age = new Float32Array(max), life = new Float32Array(max), size = new Float32Array(max);
  const m = new THREE.Matrix4(), hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < max; i++) mesh.setMatrixAt(i, hidden);
  let head = 0;

  return {
    mesh,
    emit(x, y, z, vx, vy, vz, s, l) {
      const i = head; head = (head + 1) % max;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
      age[i] = 0; life[i] = l; size[i] = s;
    },
    update(dt) {
      const damp = Math.exp(-2.2 * dt);
      for (let i = 0; i < max; i++) {
        if (life[i] <= 0) continue;
        age[i] += dt;
        const t = age[i] / life[i];
        if (t >= 1) { life[i] = 0; mesh.setMatrixAt(i, hidden); continue; }
        vel[i * 3] *= damp; vel[i * 3 + 1] = vel[i * 3 + 1] * damp + 0.35 * dt; vel[i * 3 + 2] *= damp;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        // Swell quickly, then shrink to nothing.
        const k = size[i] * Math.min(1, t * 6) * (1 - t) * (1 - t) * 1.6;
        m.makeScale(k, k, k).setPosition(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
