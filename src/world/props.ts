/**
 * Toys on the island, all real physics bodies: a stack of survey crates by the
 * start, a ring of standing stones round each project that fall like dominoes,
 * lines of survey cones, ten pins by the lighthouse, a big rolling globe in the
 * middle, and ramps out on the flat sea to jump off. They sleep until touched,
 * so a still island costs almost nothing.
 */
import * as THREE from 'three/webgpu';
import * as CANNON from 'cannon-es';
import { color, mix, positionGeometry, smoothstep, abs, fract, step } from 'three/tsl';
import { propMat, groundMat } from './physics';

export interface PropIsland {
  heightAt(x: number, z: number): number;
  shore: number;
  projects: { x: number; z: number }[];
  lighthouse: { x: number; z: number };
}

interface Kind {
  mesh: THREE.InstancedMesh;
  bodies: CANNON.Body[];
  home: CANNON.Vec3[];
  knocked: boolean[];
}

export type Material = 'crate' | 'stone' | 'cone' | 'pin' | 'globe';

export interface Hit { kind: Material; x: number; y: number; z: number; speed: number }

export interface Props {
  group: THREE.Group;
  update(): void;
  /** How many things have been moved from where they stood, out of how many. */
  knocked(): { done: number; total: number };
  /** Calls back once, the moment all ten pins are down. */
  onStrike(fn: () => void): void;
  /** Calls back each time something is knocked for the first time. */
  onKnock(fn: (count: number, kind: Material, x: number, y: number, z: number) => void): void;
  /** Calls back when a toy hits something hard enough to hear. */
  onHit(fn: (hit: Hit) => void): void;
  /** How many crates are down (for the first-minute guide). */
  crates(): number;
  /** Where the sea ramps sit. */
  ramps: { x: number; z: number }[];
}

const ground = (island: PropIsland, x: number, z: number) => Math.max(-0.05, island.heightAt(x, z));
const slope = (island: PropIsland, x: number, z: number) => Math.hypot(
  ground(island, x + 0.6, z) - ground(island, x - 0.6, z), ground(island, x, z + 0.6) - ground(island, x, z - 0.6));

export function createProps(island: PropIsland, world: CANNON.World, start: { x: number; z: number; heading: number }): Props {
  const group = new THREE.Group();
  const kinds: Kind[] = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const tint = new THREE.Color();
  const knockFns: ((n: number, kind: Material, x: number, y: number, z: number) => void)[] = [], strikeFns: (() => void)[] = [];
  const hitFns: ((h: Hit) => void)[] = [];
  const kindOf = new Map<Kind, Material>();
  let knockedCount = 0;

  function kind(geo: THREE.BufferGeometry, mat: THREE.Material, spots: { pos: CANNON.Vec3; quat?: CANNON.Quaternion; colour?: string }[],
    shape: () => CANNON.Shape, mass: number, damping = 0.1, material: Material = 'crate'): Kind {
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, spots.length));
    mesh.count = spots.length;
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const k: Kind = { mesh, bodies: [], home: [], knocked: [] };
    spots.forEach((s, i) => {
      const b = new CANNON.Body({ mass, material: propMat, linearDamping: damping, angularDamping: damping + 0.05 });
      b.addShape(shape());
      b.position.copy(s.pos);
      if (s.quat) b.quaternion.copy(s.quat);
      b.allowSleep = true; b.sleepSpeedLimit = 0.25; b.sleepTimeLimit = 0.6;
      world.addBody(b);
      b.sleep();
      b.addEventListener('collide', (e: { contact: CANNON.ContactEquation }) => {
        const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
        if (v > 1.6) hitFns.forEach((f) => f({ kind: material, x: b.position.x, y: b.position.y, z: b.position.z, speed: v }));
      });
      k.bodies.push(b); k.home.push(s.pos.clone()); k.knocked.push(false);
      mesh.setColorAt(i, tint.set(s.colour ?? '#ffffff'));
    });
    group.add(mesh);
    kinds.push(k);
    kindOf.set(k, material);
    return k;
  }

  const fx = Math.sin(start.heading), fz = Math.cos(start.heading);
  const rx = fz, rz = -fx;   // to the right of the start direction

  // --- Survey crates, stacked 4-3-2-1 in the craft's path a little way ahead.
  const crateSpots: { pos: CANNON.Vec3; colour: string }[] = [];
  const crateColours = ['#efe7d6', '#f2b36b', '#d9cfba', '#a33d32'];
  const S = 0.56;
  const cx = start.x + fx * 9, cz = start.z + fz * 9;
  let base = -Infinity;
  for (let i = -2; i <= 2; i++) base = Math.max(base, ground(island, cx + rx * i * S, cz + rz * i * S));
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 4 - row; i++) {
      const off = (i - (3 - row) / 2) * S;
      crateSpots.push({ pos: new CANNON.Vec3(cx + rx * off, base + S / 2 + row * S + 0.01, cz + rz * off), colour: crateColours[(row + i) % 4] });
    }
  }
  const crateGeo = new THREE.BoxGeometry(S * 0.98, S * 0.98, S * 0.98, 1, 1, 1);
  const crateMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.6 });
  // Slats: darker bands near each edge, so a crate reads as a crate.
  const pg = positionGeometry.div(S);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const edge = (v: any) => smoothstep(0.36, 0.42, abs(v));
  crateMat.colorNode = mix(color('#ffffff'), color('#6b5a4a'), edge(pg.x).add(edge(pg.y)).add(edge(pg.z)).sub(1).clamp(0, 1).mul(0.55));
  const crates = kind(crateGeo, crateMat, crateSpots, () => new CANNON.Box(new CANNON.Vec3(S / 2, S / 2, S / 2)), 1.6, 0.1, 'crate');

  // --- Standing stones: an arc of slabs round the side of each project facing the middle.
  const stoneSpots: { pos: CANNON.Vec3; quat: CANNON.Quaternion; colour: string }[] = [];
  island.projects.forEach((pr, pi) => {
    const toMid = Math.atan2(-pr.x, -pr.z);
    for (let i = 0; i < 11; i++) {
      const a = toMid - 1.2 + (i / 10) * 2.4;
      const r = 3.4;
      const x = pr.x + Math.sin(a) * r, z = pr.z + Math.cos(a) * r;
      const qq = new CANNON.Quaternion().setFromEuler(0, a, 0);
      stoneSpots.push({ pos: new CANNON.Vec3(x, ground(island, x, z) + 0.46, z), quat: qq, colour: pi % 2 ? '#3a3344' : '#463d52' });
    }
  });
  const stoneGeo = new THREE.BoxGeometry(0.5, 0.9, 0.14);
  const stoneMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, flatShading: true });
  stoneMat.colorNode = mix(color('#ffffff'), color('#ffd9a0').mul(2.2), smoothstep(0.38, 0.42, positionGeometry.y).mul(0.6));
  kind(stoneGeo, stoneMat, stoneSpots, () => new CANNON.Box(new CANNON.Vec3(0.25, 0.45, 0.07)), 1.4, 0.1, 'stone');

  // --- Survey cones: lines of them across open, flat ground.
  const coneSpots: { pos: CANNON.Vec3; colour: string }[] = [];
  let seed = 5;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let tries = 0; tries < 200 && coneSpots.length < 42; tries++) {
    const a = rand() * Math.PI * 2, r = 8 + rand() * (island.shore - 10);
    const x0 = Math.cos(a) * r, z0 = Math.sin(a) * r;
    const dir = rand() * Math.PI;
    const line: CANNON.Vec3[] = [];
    let ok = true;
    for (let i = 0; i < 7 && ok; i++) {
      const x = x0 + Math.cos(dir) * i * 1.6, z = z0 + Math.sin(dir) * i * 1.6;
      if (slope(island, x, z) > 0.35 || island.projects.some((pp) => Math.hypot(pp.x - x, pp.z - z) < 6) || Math.hypot(x - start.x, z - start.z) < 4) ok = false;
      line.push(new CANNON.Vec3(x, ground(island, x, z) + 0.31, z));
    }
    if (ok) line.forEach((pos) => coneSpots.push({ pos, colour: '#ffffff' }));
  }
  const coneGeo = new THREE.CylinderGeometry(0.04, 0.22, 0.6, 14);
  const coneMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.5 });
  coneMat.colorNode = mix(color('#ff7a3d'), color('#f4efe6'), step(0.5, fract(positionGeometry.y.mul(3.2).add(0.1))).mul(step(-0.2, positionGeometry.y)));
  kind(coneGeo, coneMat, coneSpots, () => new CANNON.Cylinder(0.06, 0.22, 0.6, 8), 0.4, 0.2, 'cone');

  // --- Ten pins on the flat shore by the lighthouse.
  const lh = island.lighthouse, lr = Math.hypot(lh.x, lh.z) || 1;
  const ox = lh.x / lr, oz = lh.z / lr;                  // out to sea
  const tx = -oz, tz = ox;                               // along the shore
  const px0 = lh.x + tx * 6 - ox * 1, pz0 = lh.z + tz * 6 - oz * 1;
  const pinSpots: { pos: CANNON.Vec3; colour: string }[] = [];
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i <= row; i++) {
      const along = (i - row / 2) * 0.55, back = row * 0.5;
      const x = px0 + tx * along + ox * back, z = pz0 + tz * along + oz * back;
      pinSpots.push({ pos: new CANNON.Vec3(x, ground(island, x, z) + 0.4, z), colour: '#ffffff' });
    }
  }
  const pinGeo = new THREE.LatheGeometry([[0, -0.4], [0.12, -0.39], [0.17, -0.2], [0.15, 0], [0.07, 0.16], [0.08, 0.27], [0.06, 0.37], [0, 0.4]]
    .map(([r, y]) => new THREE.Vector2(r, y)), 18);
  const pinMat = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.25, clearcoat: 1 });
  pinMat.colorNode = mix(color('#f6f1e7'), color('#c2372c'), step(0.12, positionGeometry.y).mul(step(positionGeometry.y, 0.19)));
  const pins = kind(pinGeo, pinMat, pinSpots, () => new CANNON.Cylinder(0.1, 0.16, 0.8, 8), 0.5, 0.15, 'pin');

  // --- A big globe in the middle, painted with contour stripes, to shove around.
  const gx = start.x - rx * 4, gz = start.z - rz * 4;
  const globeSpot = [{ pos: new CANNON.Vec3(gx, ground(island, gx, gz) + 0.95, gz), colour: '#ffffff' }];
  const globeGeo = new THREE.IcosahedronGeometry(0.95, 4);
  const globeMat = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.1 });
  globeMat.colorNode = mix(color('#232a3f'), color('#f2b36b'), smoothstep(0.42, 0.5, abs(fract(positionGeometry.y.mul(3)).sub(0.5))).oneMinus().mul(0.9));
  kind(globeGeo, globeMat, globeSpot, () => new CANNON.Sphere(0.95), 3, 0.25, 'globe');

  // --- Ramps on the flat sea, facing along the shore, to jump off.
  const rampGeo = new THREE.BoxGeometry(2.4, 0.24, 3.4);
  const rampMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.55 });
  rampMat.colorNode = mix(color('#efe7d6'), color('#f2b36b'), step(0.5, fract(positionGeometry.z.mul(1.2))).mul(step(0.1, positionGeometry.y)));
  const ramps = new THREE.InstancedMesh(rampGeo, rampMat, 4);
  ramps.castShadow = true; ramps.receiveShadow = true;
  const rampR = island.shore + 4.2;
  const rampSpots: { x: number; z: number }[] = [];
  for (let i = 0; i < 4; i++) {
    const a = 0.6 + i * (Math.PI / 2);
    const x = Math.cos(a) * rampR, z = Math.sin(a) * rampR;
    rampSpots.push({ x, z });
    const yaw = Math.atan2(-Math.sin(a), Math.cos(a));   // facing along the shore
    const tilt = -0.32;
    const body = new CANNON.Body({ mass: 0, material: groundMat });
    body.addShape(new CANNON.Box(new CANNON.Vec3(1.2, 0.12, 1.7)));
    body.quaternion.setFromEuler(tilt, yaw, 0, 'YXZ');
    body.position.set(x, -0.05 + Math.sin(-tilt) * 1.7 * 0.5 + 0.05, z);
    world.addBody(body);
    q.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
    ramps.setMatrixAt(i, m4.compose(p.set(x, body.position.y, z), q, one));
  }
  group.add(ramps);

  // Draw everything where its body is.
  const draw = (all: boolean) => {
    for (const k of kinds) {
      let changed = false;
      k.bodies.forEach((b, i) => {
        if (!all && b.sleepState === CANNON.Body.SLEEPING) return;
        changed = true;
        q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
        k.mesh.setMatrixAt(i, m4.compose(p.set(b.position.x, b.position.y, b.position.z), q, one));
        if (!k.knocked[i] && b.position.distanceTo(k.home[i]) > 0.35) {
          k.knocked[i] = true; knockedCount++;
          knockFns.forEach((f) => f(knockedCount, kindOf.get(k)!, b.position.x, b.position.y, b.position.z));
        }
        // Fell off the world somehow: put it back.
        if (b.position.y < -5) { b.position.copy(k.home[i]); b.velocity.setZero(); b.angularVelocity.setZero(); b.quaternion.set(0, 0, 0, 1); }
      });
      if (changed) k.mesh.instanceMatrix.needsUpdate = true;
    }
  };
  draw(true);
  const total = kinds.reduce((n, k) => n + k.bodies.length, 0);

  let struck = false;
  const up = new CANNON.Vec3();
  return {
    group,
    update() {
      draw(false);
      if (!struck && pins.bodies.length === 10) {
        let down = 0;
        for (const b of pins.bodies) { b.quaternion.vmult(new CANNON.Vec3(0, 1, 0), up); if (up.y < 0.5) down++; }
        if (down === 10) { struck = true; strikeFns.forEach((f) => f()); }
      }
    },
    knocked: () => ({ done: knockedCount, total }),
    onStrike(fn) { strikeFns.push(fn); },
    onKnock(fn) { knockFns.push(fn); },
    onHit(fn) { hitFns.push(fn); },
    crates: () => crates.knocked.filter(Boolean).length,
    ramps: rampSpots,
  };
}
