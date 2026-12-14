import * as THREE from 'three/webgpu';
import { color, uv, float, smoothstep, time, sin, positionLocal, abs, fract, mix, step, uniform } from 'three/tsl';

/** Turn a side profile (radius, length) into a smooth body along +z. */
function lathe(profile: [number, number][], segments = 40): THREE.BufferGeometry {
  const geo = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
  geo.rotateX(Math.PI / 2);
  return geo;
}

const paint = (hex: string, rough = 0.32) => new THREE.MeshPhysicalNodeMaterial({
  color: hex, roughness: rough, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12,
});

/**
 * The survey craft, modelled in code: a turned, clear-coated hull, a dark glass
 * canopy that mirrors the sky, two thruster nacelles with glowing rings, tail
 * fins, an accent stripe and a blinking mast. It faces +z, about 1.5 long.
 */
export function createCraftModel() {
  const root = new THREE.Group();
  const body = new THREE.Group();          // banks and pitches; root only turns
  root.add(body);

  const cream = paint('#efe7d6');
  const dark = new THREE.MeshPhysicalNodeMaterial({ color: '#23262f', roughness: 0.45, metalness: 0.6 });
  const glass = new THREE.MeshPhysicalNodeMaterial({ color: '#0a0d18', roughness: 0.04, metalness: 0.9, clearcoat: 1 });
  glass.emissiveNode = color('#f2b36b').mul(0.04);
  const accent = new THREE.MeshStandardNodeMaterial({ color: '#f2b36b', roughness: 0.4 });
  accent.emissiveNode = color('#f2b36b').mul(0.35);

  // Hull: a teardrop, flattened top to bottom.
  const hullGeo = lathe([
    [0, -0.78], [0.16, -0.76], [0.3, -0.66], [0.42, -0.45], [0.47, -0.15], [0.46, 0.12],
    [0.4, 0.36], [0.29, 0.55], [0.15, 0.68], [0.04, 0.74], [0, 0.75],
  ]);
  const hull = new THREE.Mesh(hullGeo, cream);
  hull.scale.set(1, 0.5, 1);
  // A darker skirt under the hull, where the air cushion sits.
  const skirt = new THREE.Mesh(lathe([[0, -0.6], [0.36, -0.55], [0.44, -0.2], [0.42, 0.25], [0.3, 0.5], [0, 0.55]]), dark);
  skirt.scale.set(1.04, 0.28, 1.02);
  skirt.position.y = -0.07;
  // Canopy: a long bubble set forward.
  const canopy = new THREE.Mesh(lathe([[0, -0.28], [0.15, -0.24], [0.24, -0.08], [0.24, 0.1], [0.17, 0.26], [0.06, 0.34], [0, 0.36]], 32), glass);
  canopy.scale.set(1, 0.62, 1);
  canopy.position.set(0, 0.17, 0.16);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.9), accent);
  stripe.position.set(0, 0.235, -0.28);
  body.add(hull, skirt, canopy, stripe);

  // Tail fins, angled out.
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0); finShape.lineTo(-0.34, 0); finShape.lineTo(-0.42, 0.3); finShape.lineTo(-0.3, 0.3); finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.025, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 });
  finGeo.translate(0, 0, -0.0125);
  finGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(finGeo, cream);
    fin.position.set(side * 0.13, 0.12, -0.42);
    fin.rotation.z = side * -0.38;
    body.add(fin);
  }

  // Thruster nacelles on short pylons, with a glowing ring and core at the back.
  const glowMat = new THREE.MeshBasicNodeMaterial();
  glowMat.colorNode = color('#ffae5c').mul(float(2.2).add(sin(time.mul(18)).mul(0.3)));
  const coreMat = new THREE.MeshBasicNodeMaterial();
  coreMat.colorNode = color('#ffe2b8').mul(3);
  const nacelleGeo = lathe([[0, -0.36], [0.1, -0.36], [0.135, -0.3], [0.14, -0.05], [0.12, 0.2], [0.07, 0.3], [0, 0.32]], 24);
  for (const side of [-1, 1]) {
    const n = new THREE.Mesh(nacelleGeo, dark);
    n.position.set(side * 0.6, -0.02, -0.12);
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 0.22), cream);
    pylon.position.set(side * 0.45, 0.0, -0.12);
    pylon.rotation.z = side * 0.12;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.018, 8, 28), glowMat);
    ring.position.set(side * 0.6, -0.02, -0.485);
    const core = new THREE.Mesh(new THREE.CircleGeometry(0.075, 20), coreMat);
    core.rotation.y = Math.PI;
    core.position.set(side * 0.6, -0.02, -0.48);
    const jet = new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), glowMat);
    jet.rotation.x = Math.PI / 2;
    jet.position.set(side * 0.6, -0.16, -0.12);
    body.add(n, pylon, ring, core, jet);
  }

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 4), dark);
  mast.position.set(0.16, 0.38, -0.3);
  const tipMat = new THREE.MeshBasicNodeMaterial();
  tipMat.colorNode = color('#ff6a3d').mul(smoothstep(0.6, 1, sin(time.mul(4))).mul(3).add(0.3));
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), tipMat);
  tip.position.set(0.16, 0.6, -0.3);
  body.add(mast, tip);

  // Warm light under the craft so it lights the ground it floats over.
  const under = new THREE.PointLight('#ff9a4a', 5, 5, 1.8);
  under.position.set(0, -0.3, 0);
  body.add(under);

  // A soft dark disc on the ground below.
  const shadowMat = new THREE.MeshBasicNodeMaterial({ color: '#000000', transparent: true, depthWrite: false });
  const r = uv().sub(0.5).length().mul(2);
  shadowMat.opacityNode = float(1).sub(smoothstep(0.2, 1, r)).mul(0.3);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.2), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 1;

  return { root, body, shadow, under, paint: cream };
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

/** A square shaft with bevelled edges that narrows toward the top. */
function taperedShaft(width: number, height: number, top: number): THREE.BufferGeometry {
  const w = width / 2, rr = width * 0.12;
  const sh = new THREE.Shape();
  sh.moveTo(-w + rr, -w); sh.lineTo(w - rr, -w); sh.quadraticCurveTo(w, -w, w, -w + rr);
  sh.lineTo(w, w - rr); sh.quadraticCurveTo(w, w, w - rr, w); sh.lineTo(-w + rr, w);
  sh.quadraticCurveTo(-w, w, -w, w - rr); sh.lineTo(-w, -w + rr); sh.quadraticCurveTo(-w, -w, -w + rr, -w);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: height, steps: 6, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 3 });
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const k = 1 + (top - 1) * Math.min(1, Math.max(0, pos.getY(i) / height));
    pos.setX(i, pos.getX(i) * k); pos.setZ(i, pos.getZ(i) * k);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * A project's survey tower: a stepped stone base, a bevelled cream shaft with
 * light inlaid in the project's colour, a glowing cap, a turning ring and a
 * beam that can be seen from across the island.
 */
export function createMonument(accent: string) {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardNodeMaterial({ color: '#2d2935', roughness: 0.88, flatShading: true });
  const cream = new THREE.MeshPhysicalNodeMaterial({ color: '#ece4d2', roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.3 });
  const glowMat = new THREE.MeshBasicNodeMaterial();
  glowMat.colorNode = color(accent).mul(float(2).add(sin(time.mul(1.6)).mul(0.35)));

  // Three stepped tiers.
  [[1.45, 1.6, 0.22], [1.1, 1.25, 0.2], [0.72, 0.85, 0.18]].reduce((y, [rt, rb, h]) => {
    const tier = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 8), stone);
    tier.position.y = y + h / 2;
    tier.rotation.y = Math.PI / 8;
    g.add(tier);
    return y + h;
  }, -0.1);

  const shaftH = 3.0;
  const shaft = new THREE.Mesh(taperedShaft(0.62, shaftH, 0.45), cream);
  shaft.position.y = 0.5;
  g.add(shaft);
  // Light inlays down each face.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const inlay = new THREE.Mesh(new THREE.BoxGeometry(0.035, shaftH * 0.72, 0.02), glowMat);
    const off = 0.27;
    inlay.position.set(Math.sin(a) * off, 0.5 + shaftH * 0.42, Math.cos(a) * off);
    inlay.rotation.y = a;
    // Lean the strip in with the taper.
    inlay.rotateX(-0.04);
    g.add(inlay);
  }
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 4), glowMat);
  cap.rotation.y = Math.PI / 4;
  cap.position.y = 0.5 + shaftH + 0.24;
  const ringMat = new THREE.MeshBasicNodeMaterial();
  ringMat.colorNode = color(accent).mul(1.8);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.022, 8, 72), ringMat);
  ring.position.y = 2.6;
  ring.rotation.x = Math.PI / 2;
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.012, 6, 64), ringMat);
  ring2.position.y = 2.6;
  ring2.rotation.x = Math.PI / 2 + 0.25;
  ring.add(ring2);
  ring2.position.set(0, 0, 0);
  const light = beam(accent);
  light.position.y = 3.6;
  g.add(cap, ring, light);
  return { group: g, ring, beam: light, collider: 1.3 };
}

/** The trig pillar at the centre, where the history begins. */
export function createOrigin() {
  const g = new THREE.Group();
  const cream = new THREE.MeshPhysicalNodeMaterial({ color: '#ece4d2', roughness: 0.45, clearcoat: 0.4 });
  const stone = new THREE.MeshStandardNodeMaterial({ color: '#3a3344', roughness: 0.95, flatShading: true });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 0.14, 8), stone);
  base.position.y = 0.0;
  const pillar = new THREE.Mesh(taperedShaft(0.6, 1.2, 0.68), cream);
  pillar.position.y = 0.07;
  g.add(base);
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
  const dark = new THREE.MeshStandardNodeMaterial({ color: '#23262f', roughness: 0.5, metalness: 0.5 });
  const stone = new THREE.MeshStandardNodeMaterial({ color: '#3a3344', roughness: 0.95, flatShading: true });
  // A turned tower that flares at the foot, painted in bands.
  const towerGeo = new THREE.LatheGeometry([
    [0.0, 0], [1.05, 0], [1.02, 0.12], [0.86, 0.35], [0.78, 1.2], [0.66, 2.6], [0.56, 4.0], [0.6, 4.12], [0.6, 4.3], [0, 4.3],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 36);
  const paintMat = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.5, clearcoat: 0.3 });
  const yy = positionLocal.y;
  const band = smoothstep(0.02, 0.0, abs(fract(yy.div(1.1).add(0.2)).sub(0.5)).sub(0.22));
  paintMat.colorNode = mix(color('#ece4d2'), color('#a33d32'), band.mul(step(0.5, yy)).mul(step(yy, 3.9)));
  const tower = new THREE.Mesh(towerGeo, paintMat);
  // Rocks at the foot.
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 + (i % 3) * 0.09, 0), stone);
    rock.position.set(Math.cos(a) * 1.25, 0.05, Math.sin(a) * 1.25);
    rock.rotation.set(i, i * 1.7, 0);
    g.add(rock);
  }
  // Gallery with a railing of thin posts.
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.78, 0.08, 28), dark);
  gallery.position.y = 4.34;
  const rail = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.012, 6, 48), dark);
  rail.rotation.x = Math.PI / 2;
  rail.position.y = 4.62;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.28, 4), dark);
    post.position.set(Math.cos(a) * 0.8, 4.48, Math.sin(a) * 0.8);
    g.add(post);
  }
  // Lantern room: glass round a bright lamp, under a dark dome with a vent.
  // lit goes from 0 to 1 when the visitor brings all four shards: the lamp
  // burns brighter and the beam reaches further.
  const lit = uniform(0);
  const lampMat = new THREE.MeshBasicNodeMaterial();
  lampMat.colorNode = color('#ffe3a6').mul(float(3).add(sin(time.mul(1.3)).mul(0.5)).add(lit.mul(5)));
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), lampMat);
  lamp.position.y = 4.72;
  const glassMat = new THREE.MeshPhysicalNodeMaterial({ color: '#fff1d6', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.35 });
  glassMat.emissiveNode = color('#ffd9a0').mul(0.6);
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.6, 12, 1, true), glassMat);
  lantern.position.y = 4.68;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.6, 0.03), dark);
    bar.position.set(Math.cos(a) * 0.42, 4.68, Math.sin(a) * 0.42);
    g.add(bar);
  }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), dark);
  dome.scale.y = 0.75;
  dome.position.y = 4.98;
  const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.18, 10), dark);
  vent.position.y = 5.42;
  g.add(tower, gallery, rail, lamp, lantern, dome, vent);

  // The sweeping beam: a long soft cone pointing sideways, turned every frame.
  const sweep = new THREE.Group();
  sweep.position.y = 4.72;
  const coneMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  coneMat.colorNode = color('#ffe3a6');
  coneMat.opacityNode = uv().y.pow(2.2).mul(lit.mul(0.5).add(0.32));
  const coneGeo = new THREE.ConeGeometry(2.2, 26, 24, 1, true);
  coneGeo.translate(0, -13, 0);
  coneGeo.rotateZ(Math.PI / 2);
  const cone = new THREE.Mesh(coneGeo, coneMat);
  cone.rotation.z = -0.06;
  sweep.add(cone);
  g.add(sweep);
  const glow = new THREE.PointLight('#ffd9a0', 4, 9, 1.6);
  glow.position.y = 4.72;
  g.add(glow);
  const setLit = (v: number) => { lit.value = v; glow.intensity = 4 + v * 10; glow.distance = 9 + v * 10; sweep.scale.setScalar(1 + v * 0.4); };
  return { group: g, sweep, collider: 1.2, setLit };
}
