import * as THREE from 'three/webgpu';
import { color, uv, float, smoothstep, time, sin } from 'three/tsl';

/**
 * The survey craft: a small cream hover pod with a dark visor, two thruster
 * pods that glow orange underneath and light the ground, and a blinking mast.
 * It faces +z.
 */
export function createCraftModel() {
  const root = new THREE.Group();
  const body = new THREE.Group();          // banks and pitches; root only turns
  root.add(body);

  const cream = new THREE.MeshStandardNodeMaterial({ color: '#ece4d2', roughness: 0.45, metalness: 0.05 });
  const dark = new THREE.MeshStandardNodeMaterial({ color: '#272a37', roughness: 0.6, metalness: 0.3 });
  const visor = new THREE.MeshStandardNodeMaterial({ color: '#0d1020', roughness: 0.12, metalness: 0.7 });
  visor.emissiveNode = color('#f2b36b').mul(0.08);

  const hull = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 20), cream);
  hull.scale.set(1, 0.42, 1.35);
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 16), visor);
  glass.scale.set(0.62, 0.3, 0.55);
  glass.position.set(0, 0.11, 0.26);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.36), dark);
  fin.position.set(0, 0.24, -0.42);
  fin.rotation.x = -0.35;
  body.add(hull, glass, fin);

  const glowMat = new THREE.MeshBasicNodeMaterial({ color: '#ffae5c' });
  glowMat.colorNode = color('#ffae5c').mul(float(1.6).add(sin(time.mul(18)).mul(0.25)));
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.5, 6, 12), dark);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(side * 0.55, -0.04, -0.05);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.16), dark);
    strut.position.set(side * 0.42, 0, -0.05);
    const jet = new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), glowMat);
    jet.rotation.x = Math.PI / 2;
    jet.position.set(side * 0.55, -0.155, -0.05);
    body.add(pod, strut, jet);
  }

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 4), dark);
  mast.position.set(0.16, 0.36, -0.22);
  const tipMat = new THREE.MeshBasicNodeMaterial();
  tipMat.colorNode = color('#ff6a3d').mul(smoothstep(0.6, 1, sin(time.mul(4))).mul(3).add(0.3));
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), tipMat);
  tip.position.set(0.16, 0.58, -0.22);
  body.add(mast, tip);

  // Warm light under the craft so it lights the ground it floats over.
  const under = new THREE.PointLight('#ff9a4a', 5, 5, 1.8);
  under.position.set(0, -0.3, 0);
  body.add(under);

  // A soft dark disc on the ground below.
  const shadowMat = new THREE.MeshBasicNodeMaterial({ color: '#000000', transparent: true, depthWrite: false });
  const r = uv().sub(0.5).length().mul(2);
  shadowMat.opacityNode = float(1).sub(smoothstep(0.2, 1, r)).mul(0.5);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.2), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 1;

  return { root, body, shadow, under };
}

/** A tall light that can be seen from across the island. */
function beam(accent: string, height = 34, radius = 0.22) {
  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  });
  mat.colorNode = color(accent);
  mat.opacityNode = float(1).sub(uv().y).pow(1.6).mul(0.45);
  const geo = new THREE.CylinderGeometry(radius, radius * 1.6, height, 16, 1, true);
  geo.translate(0, height / 2, 0);
  return new THREE.Mesh(geo, mat);
}

/** A project's survey tower: stone plinth, cream obelisk, a turning ring and a beam in the project's colour. */
export function createMonument(accent: string) {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardNodeMaterial({ color: '#2b2733', roughness: 0.9, flatShading: true });
  const cream = new THREE.MeshStandardNodeMaterial({ color: '#ece4d2', roughness: 0.55, flatShading: true });
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.4, 0.5, 8), stone);
  plinth.position.y = 0.05;
  const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 3.2, 4), cream);
  obelisk.rotation.y = Math.PI / 4;
  obelisk.position.y = 1.85;
  const capMat = new THREE.MeshBasicNodeMaterial();
  capMat.colorNode = color(accent).mul(2.2);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.3, 4), capMat);
  cap.rotation.y = Math.PI / 4;
  cap.position.y = 3.6;
  const ringMat = new THREE.MeshBasicNodeMaterial();
  ringMat.colorNode = color(accent).mul(1.8);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.025, 8, 64), ringMat);
  ring.position.y = 2.6;
  ring.rotation.x = Math.PI / 2;
  const light = beam(accent);
  light.position.y = 3.6;
  g.add(plinth, obelisk, cap, ring, light);
  return { group: g, ring, beam: light, collider: 1.3 };
}

/** The trig pillar at the centre, where the history begins. */
export function createOrigin() {
  const g = new THREE.Group();
  const cream = new THREE.MeshStandardNodeMaterial({ color: '#ece4d2', roughness: 0.6 });
  const stone = new THREE.MeshStandardNodeMaterial({ color: '#3a3344', roughness: 0.95, flatShading: true });
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.3, 4), cream);
  pillar.rotation.y = Math.PI / 4;
  pillar.position.y = 0.65;
  const plateMat = new THREE.MeshBasicNodeMaterial();
  plateMat.colorNode = color('#ffd9a0').mul(1.6);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 20), plateMat);
  plate.position.y = 1.32;
  g.add(pillar, plate);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22 + (i % 3) * 0.06, 0), stone);
    st.position.set(Math.cos(a) * 2, 0.1, Math.sin(a) * 2);
    st.rotation.set(i, i * 2, 0);
    g.add(st);
  }
  const light = beam('#ffd9a0', 26, 0.16);
  light.position.y = 1.3;
  g.add(light);
  return { group: g, beam: light, collider: 0.7 };
}

/** The lighthouse on the shore: say hello here. Its lamp sweeps the sea. */
export function createLighthouse() {
  const g = new THREE.Group();
  const cream = new THREE.MeshStandardNodeMaterial({ color: '#ece4d2', roughness: 0.6 });
  const dark = new THREE.MeshStandardNodeMaterial({ color: '#272a37', roughness: 0.6 });
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.85, 4.4, 20), cream);
  tower.position.y = 2.2;
  for (const y of [1.3, 2.9]) {
    const r = (yy: number) => 0.85 - (yy / 4.4) * 0.35 + 0.02;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r(y + 0.21), r(y - 0.21), 0.42, 20), dark);
    band.position.y = y;
    g.add(band);
  }
  const lampMat = new THREE.MeshBasicNodeMaterial();
  lampMat.colorNode = color('#ffe3a6').mul(float(2.4).add(sin(time.mul(1.3)).mul(0.4)));
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.55, 16), lampMat);
  lamp.position.y = 4.7;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.6, 16), dark);
  cap.position.y = 5.28;
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.06, 20), dark);
  gallery.position.y = 4.42;
  g.add(tower, lamp, cap, gallery);

  // The sweeping beam: a long soft cone pointing sideways, turned every frame.
  const sweep = new THREE.Group();
  sweep.position.y = 4.7;
  const coneMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  coneMat.colorNode = color('#ffe3a6');
  coneMat.opacityNode = uv().y.pow(2.2).mul(0.32);
  const coneGeo = new THREE.ConeGeometry(2.2, 26, 24, 1, true);
  coneGeo.translate(0, -13, 0);
  coneGeo.rotateZ(Math.PI / 2);
  const cone = new THREE.Mesh(coneGeo, coneMat);
  cone.rotation.z = -0.06;
  sweep.add(cone);
  g.add(sweep);
  const glow = new THREE.PointLight('#ffd9a0', 4, 9, 1.6);
  glow.position.y = 4.7;
  g.add(glow);
  return { group: g, sweep, collider: 1.1 };
}
