import * as THREE from 'three/webgpu';
import {
  color, mix, positionLocal, positionWorld, smoothstep, float, abs, fract, fwidth, exp, length, time, vec2, vec3,
  max as tslMax, positionGeometry, cos, normalize, dot, pow, reflect, cameraPosition,
} from 'three/tsl';
import { sunDirection, palette } from '../scenes/atmosphere';
import type { Island } from './island';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

/** A thin anti-aliased line every whole unit of v. */
const line = (v: N, width: number): N => {
  const d = abs(fract(v.sub(0.5)).sub(0.5));
  return float(1).sub(smoothstep(float(0), fwidth(v).mul(width), d));
};

/** Join simple geometries into one (positions and normals only). */
function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [];
  for (const g of parts) {
    const ng = g.index ? g.toNonIndexed() : g;
    pos.push(...(ng.attributes.position.array as Float32Array));
    nor.push(...(ng.attributes.normal.array as Float32Array));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}

/**
 * The island as a survey map come to life: indigo lowlands, warm sand on the
 * ridges, glowing contour lines every half unit, and a line of surf where the
 * ground meets the sea.
 */
export function createGround(island: Island): THREE.Mesh {
  const size = island.half * 2;
  const geo = new THREE.PlaneGeometry(size, size, 240, 240);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setY(i, island.heightAt(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, metalness: 0 });
  const h = positionLocal.y;
  const sand = mix(color('#1a1420'), color('#6f5a52'), smoothstep(-0.6, 0.35, h));
  const low = mix(sand, color('#2c2740'), smoothstep(0.4, 1.0, h));
  const mid = mix(low, color('#8a5d4a'), smoothstep(1.6, 3.2, h));
  mat.colorNode = mix(mid, color('#f0d7a2'), smoothstep(3.4, 5.6, h));

  const land = smoothstep(0.05, 0.5, h);
  const minor = line(positionWorld.y.mul(2), 1.1).mul(land);
  const major = line(positionWorld.y.mul(0.5), 1.6).mul(land);
  const grid = tslMax(line(positionWorld.x.mul(0.25), 0.9), line(positionWorld.z.mul(0.25), 0.9)).mul(0.05).mul(land);
  const surf = exp(abs(h.sub(0.06)).mul(-28)).mul(float(0.7).add(fract(positionWorld.x.mul(0.31).add(positionWorld.z.mul(0.27)).add(time.mul(0.25))).mul(0.3)));
  mat.emissiveNode = color('#f2b36b').mul(minor.mul(0.2).add(major.mul(0.5)).add(grid))
    .add(color('#ffe9c4').mul(surf.mul(0.55)));

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'ground';
  return mesh;
}

/**
 * The sea: dark water with a moving surface. The waves are worked out in the
 * shader as a sum of a few travelling ripples; their slope gives the sun's
 * glitter, the sky's sheen at a glancing angle, and slow sonar rings spread
 * out from the island.
 */
export function createSea(island: Island): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(600, 600, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.35, metalness: 0 });
  const px = positionWorld.x, pz = positionWorld.z;
  const r = length(vec2(px, pz));

  // Slope of the water: four ripples in different directions and speeds.
  const waves: [number, number, number, number, number][] = [
    // dirX, dirZ, frequency, speed, amplitude
    [0.8, 0.6, 0.55, 0.9, 0.07], [-0.5, 0.86, 0.9, 1.3, 0.05], [0.2, -0.98, 1.6, 1.9, 0.03], [-0.93, -0.36, 2.7, 2.6, 0.018],
  ];
  let dx: any = float(0), dz: any = float(0); // eslint-disable-line @typescript-eslint/no-explicit-any
  for (const [wx, wz, f, sp, amp] of waves) {
    const phase = px.mul(wx * f).add(pz.mul(wz * f)).add(time.mul(sp));
    const k = cos(phase).mul(amp * f);
    dx = dx.add(k.mul(wx)); dz = dz.add(k.mul(wz));
  }
  // Calmer far out, so the horizon reads as a clean line.
  const calm = float(1).sub(smoothstep(60, 180, r).mul(0.7));
  const n = normalize(vec3(dx.mul(calm).negate(), float(1), dz.mul(calm).negate()));
  const view = normalize(cameraPosition.sub(positionWorld));
  const fresnel = pow(float(1).sub(tslMax(dot(n, view), float(0))), 4);
  const sun = vec3(sunDirection.x, sunDirection.y, sunDirection.z);
  const glint = pow(tslMax(dot(reflect(view.negate(), n), sun), float(0)), 220).mul(6)
    .add(pow(tslMax(dot(reflect(view.negate(), n), sun), float(0)), 24).mul(0.25));

  const rings = line(r.mul(0.12).sub(time.mul(0.08)), 1.3)
    .mul(smoothstep(island.shore - 4, island.shore + 6, r))
    .mul(float(1).sub(smoothstep(70, 150, r)));
  const edge = line(r.div(island.limit), 1.4).mul(0.6);
  const shallow = smoothstep(island.shore + 10, island.shore - 2, r);
  mat.colorNode = mix(color('#070a18'), color('#1b2a3e'), shallow);
  mat.emissiveNode = color('#f2b36b').mul(rings.mul(0.14).add(edge.mul(0.2)))
    .add(mix(color(palette.mid), color(palette.horizon), float(0.35)).mul(fresnel.mul(0.55)))
    .add(color(palette.sun).mul(glint));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'sea';
  return mesh;
}

/** A few hundred low pines and stones, kept off the ridges and away from landmarks. */
export function scatter(island: Island, keepClear: { x: number; z: number; r: number }[]) {
  let seed = 11;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const trees: { x: number; z: number; y: number; s: number }[] = [];
  const stones: { x: number; z: number; y: number; s: number; r: number }[] = [];
  const slope = (x: number, z: number) => Math.hypot(
    island.heightAt(x + 0.5, z) - island.heightAt(x - 0.5, z),
    island.heightAt(x, z + 0.5) - island.heightAt(x, z - 0.5));
  const clear = (x: number, z: number, pad: number) => keepClear.every((k) => Math.hypot(x - k.x, z - k.z) > k.r + pad);

  // Pines grow in clumps.
  for (let c = 0; c < 46 && trees.length < 180; c++) {
    const a = rand() * Math.PI * 2, rr = 6 + rand() * (island.shore - 9);
    const cx = Math.cos(a) * rr, cz = Math.sin(a) * rr;
    const count = 2 + Math.floor(rand() * 5);
    for (let k = 0; k < count; k++) {
      const x = cx + (rand() - 0.5) * 4, z = cz + (rand() - 0.5) * 4;
      const y = island.heightAt(x, z);
      if (y < 0.5 || y > 3.6 || slope(x, z) > 0.55 || !clear(x, z, 3)) continue;
      if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 0.9)) continue;
      trees.push({ x, z, y, s: 0.7 + rand() * 0.7 });
    }
  }
  for (let i = 0; i < 400 && stones.length < 70; i++) {
    const a = rand() * Math.PI * 2, rr = 3 + rand() * (island.shore + 1);
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    const y = island.heightAt(x, z);
    if (y < -0.1 || !clear(x, z, 1.5)) continue;
    stones.push({ x, z, y, s: 0.12 + rand() * 0.3, r: rand() * Math.PI });
  }

  const group = new THREE.Group();
  // A pine of three stacked, slightly twisted cones.
  const pineGeo = merge([
    [0.5, 0.75, 0.55], [0.4, 0.68, 0.98], [0.27, 0.6, 1.38],
  ].map(([r, h, y], i) => {
    const g = new THREE.ConeGeometry(r, h, 7, 1);
    g.rotateY(i * 0.45);
    g.translate(0, y, 0);
    return g;
  }));
  const trunkGeo = new THREE.CylinderGeometry(0.05, 0.08, 0.5, 6);
  trunkGeo.translate(0, 0.25, 0);
  const pineMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, flatShading: true });
  // Darker at the foot of each tree, lighter at the tips, as if lit from the sky.
  pineMat.colorNode = mix(color('#141a26'), color('#33405a'), smoothstep(0.2, 1.7, positionGeometry.y));
  const pines = new THREE.InstancedMesh(pineGeo, pineMat, trees.length);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardNodeMaterial({ color: '#3a2a2a', roughness: 1 }), trees.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const tint = new THREE.Color();
  trees.forEach((t, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.x * 3.1);
    m.compose(p.set(t.x, t.y - 0.05, t.z), q, s.set(t.s, t.s * (0.9 + (i % 3) * 0.15), t.s));
    pines.setMatrixAt(i, m); trunks.setMatrixAt(i, m);
    pines.setColorAt(i, tint.setHSL(0.6 + (rand() - 0.5) * 0.12, 0.25, 0.78 + rand() * 0.3));
  });
  // Rocks: an icosahedron pushed in and out so each face catches light differently.
  const rockGeo = new THREE.IcosahedronGeometry(1, 1);
  const rp = rockGeo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < rp.count; i++) {
    v.fromBufferAttribute(rp, i);
    const n = 0.82 + 0.3 * (Math.sin(v.x * 4.1 + v.y * 2.3) * 0.5 + Math.sin(v.z * 3.7 - v.y * 5.1) * 0.5);
    v.multiplyScalar(n);
    if (v.y < -0.2) v.y = -0.2 - (v.y + 0.2) * 0.3;   // flatter underneath, so they sit
    rp.setXYZ(i, v.x, v.y, v.z);
  }
  rockGeo.computeVertexNormals();
  const rocks = new THREE.InstancedMesh(rockGeo,
    new THREE.MeshStandardNodeMaterial({ color: '#4d4456', roughness: 0.9, flatShading: true }), stones.length);
  stones.forEach((st, i) => {
    q.setFromEuler(new THREE.Euler(st.r * 0.3, st.r * 2, 0));
    m.compose(p.set(st.x, st.y + st.s * 0.15, st.z), q, s.set(st.s * 1.3, st.s * 0.9, st.s));
    rocks.setMatrixAt(i, m);
    rocks.setColorAt(i, tint.setHSL(0.75, 0.08, 0.75 + rand() * 0.35));
  });
  group.add(pines, trunks, rocks);
  return { group, obstacles: trees.map((t) => ({ x: t.x, z: t.z, r: 0.32 * t.s })) };
}
