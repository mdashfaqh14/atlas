import * as THREE from 'three/webgpu';
import { color, float, sin, time, uv } from 'three/tsl';
import { gsap } from '../kit/motion';
import type { Stage } from '../kit/stage';
import type { Cursor } from '../kit/cursor';
import type { Activity } from '../scenes/activity';
import { formatDay } from '../scenes/activity';
import { createSky, createPipeline, createEnvironment, palette, sunDirection } from '../scenes/atmosphere';
import type { Project } from '../content';
import { createIsland, type Island } from './island';
import { steerToward, steerToHeading, forwardSpeed, TOP_SPEED, BOOST_SPEED, type DriveInput } from './drive';
import { createPhysics, type Solid } from './physics';
import { createProps } from './props';
import { createZones } from './zones';
import { createPuffs } from './particles';
import { createGround, createSea, scatter } from './ground';
import { createCraftModel, createMonument, createOrigin, createLighthouse } from './models';
import { createMinimap } from './minimap';
import { buildHud, type Hud } from './hud';
import { createSound } from './sound';
import { createGame, PAINTS, LAP_TARGET, CHAOS_TARGET, type GoalId, type PaintId } from './game';

export interface Landmark {
  kind: 'project' | 'about' | 'contact';
  x: number; z: number; top: number;
  collider: number;
  accent: string;
  title: string;
  index?: number;
  project?: Project;
}

export interface WorldOptions {
  stage: Stage;
  activity: Activity;
  fractions: number[];
  projects: Project[];
  cursor: Cursor | null;
  /** Leave the island for the plain page, optionally at a section. */
  onList(section?: string): void;
  /** Called once if the frame loop throws; the world then hands over to the list. */
  onFail?(err: unknown): void;
}

export interface WorldHandle {
  hud: Hud;
  /** Show the island again after the plain page. */
  resume(): void;
  pause(): void;
}

const POSE_KEY = 'atlas:pose';

export function buildWorld(opts: WorldOptions): WorldHandle {
  const { stage, activity, projects } = opts;
  const { scene, camera, renderer } = stage;
  const island: Island = createIsland(activity, opts.fractions);

  // Light and air: the same dawn as before, a little more haze over the sea.
  scene.add(createSky());
  scene.fog = new THREE.Fog(palette.fog, 28, 120);
  scene.add(new THREE.HemisphereLight('#7f8fc4', '#2a1d22', 0.45));
  scene.environment = createEnvironment();
  scene.environmentIntensity = 0.75;
  // A low dawn sun with real shadows. Its shadow box follows the craft, wide
  // over the whole island on the title, tight around the craft while driving.
  const sun = new THREE.DirectionalLight(palette.sun, 2.8);
  sun.castShadow = true;
  const shadowSize = stage.quality === 'high' ? 2048 : 1024;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.05;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 160;
  const sunOffset = new THREE.Vector3(sunDirection.x * 55, 22, sunDirection.z * 55);
  sun.position.copy(sunOffset);
  scene.add(sun, sun.target);
  let shadowSpan = -1;
  const aimSun = (x: number, z: number, span: number) => {
    sun.target.position.set(x, 0, z);
    sun.position.set(x + sunOffset.x, sunOffset.y, z + sunOffset.z);
    if (Math.abs(span - shadowSpan) > 0.5) {
      shadowSpan = span;
      const cam = sun.shadow.camera as THREE.OrthographicCamera;
      cam.left = -span; cam.right = span; cam.top = span; cam.bottom = -span;
      cam.updateProjectionMatrix();
    }
  };
  const { pipeline, bloomStrength } = createPipeline(renderer, scene, camera);
  stage.setRender(() => pipeline.render());
  camera.far = 420;
  camera.updateProjectionMatrix();

  // Everything on land sits in one group, so the island can rise out of the sea on arrival.
  const land = new THREE.Group();
  scene.add(land);
  const rise = { v: 1 };
  land.add(createGround(island));
  scene.add(createSea(island));

  // Landmarks: a tower per project, the trig pillar at the centre, the lighthouse on the shore.
  const landmarks: Landmark[] = [];
  const rings: THREE.Object3D[] = [];
  island.projects.forEach((s, i) => {
    const p = projects[i];
    const m = createMonument(p.accent);
    m.group.position.set(s.x, s.top - 0.15, s.z);
    land.add(m.group);
    rings.push(m.ring);
    landmarks.push({ kind: 'project', x: s.x, z: s.z, top: s.top + 3.9, collider: m.collider, accent: p.accent, title: p.title, index: i, project: p });
  });
  const origin = createOrigin();
  origin.group.position.set(0, island.origin.top - 0.05, 0);
  land.add(origin.group);
  landmarks.push({ kind: 'about', x: 0, z: 0, top: island.origin.top + 1.7, collider: origin.collider, accent: '#ffd9a0', title: 'Where it starts' });
  const light = createLighthouse();
  light.group.position.set(island.lighthouse.x, island.lighthouse.top - 0.1, island.lighthouse.z);
  land.add(light.group);
  landmarks.push({ kind: 'contact', x: island.lighthouse.x, z: island.lighthouse.z, top: island.lighthouse.top + 6, collider: light.collider, accent: '#ffe3a6', title: 'Say hello' });

  const scattered = scatter(island, landmarks.map((l) => ({ x: l.x, z: l.z, r: l.collider + 2.5 })).concat([{ x: 0, z: 0, r: 5 }]));
  land.add(scattered.group);

  // Each project is a place: a board to read and a pad to park on.
  const zones = createZones(landmarks.filter((l) => l.kind === 'project').map((l) => ({ x: l.x, z: l.z, accent: l.accent, index: l.index!, project: l.project! })),
    island.heightAt, window.matchMedia('(pointer: coarse)').matches ? '' : '  ·  OR PRESS E');
  land.add(zones.group);

  // Solid things the craft bumps into: landmarks, tree trunks and board posts.
  const solids: Solid[] = landmarks.map((l) => ({
    x: l.x, z: l.z, r: l.collider, h: l.kind === 'contact' ? 6 : 5, y: island.heightAt(l.x, l.z) - 0.4,
  })).concat(scattered.obstacles.map((o) => ({ x: o.x, z: o.z, r: Math.max(0.14, o.r * 0.6), h: 2.2, y: island.heightAt(o.x, o.z) - 0.3 })))
    .concat(zones.zones.flatMap((z) => z.posts.map((p) => ({ x: p.x, z: p.z, r: 0.12, h: 3, y: p.y - 0.2 }))));

  // The craft starts just south of the pillar, facing the first project.
  const saved = readPose();
  const first = island.projects[0] ?? { x: 0, z: -10 };
  const phys = createPhysics(island, solids, {
    x: saved?.x ?? 0, z: saved?.z ?? 4.5, heading: saved?.heading ?? Math.atan2(first.x - 0, first.z - 4.5),
  });
  const craft = phys.craft;
  // Secrets.
  const lap = { last: null as number | null, sum: 0, t: 0 };
  const secret = (() => {
    const a = Math.atan2(island.lighthouse.z, island.lighthouse.x) + Math.PI * 0.85;
    const x = Math.cos(a) * (island.limit - 2.5), z = Math.sin(a) * (island.limit - 2.5);
    const mat = new THREE.MeshPhysicalNodeMaterial({ color: '#ffd27a', roughness: 0.15, metalness: 1, clearcoat: 1 });
    mat.emissiveNode = color('#ffb84d').mul(sin(time.mul(3)).mul(0.25).add(0.6));
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), mat);
    mesh.position.set(x, 0.9, z);
    const glow = new THREE.PointLight('#ffcf70', 4, 6, 1.6);
    mesh.add(glow);
    mesh.visible = !localStorage.getItem('atlas:found');
    scene.add(mesh);
    return { mesh, x, z, y: 0.9, lift: 0, found: false };
  })();
  const props = createProps(island, phys.world, { x: 0, z: 4.5, heading: Math.atan2(first.x - 0, first.z - 4.5) });
  land.add(props.group);
  const model = createCraftModel();
  scene.add(model.root, model.shadow);

  // Survey shards: one floating just past each project, on the far side from
  // the middle, each under a tall beam you can follow from anywhere.
  const shards = island.projects.map((s, i) => {
    const a = Math.atan2(s.x, s.z);
    const x = s.x + Math.sin(a) * 3.1, z = s.z + Math.cos(a) * 3.1;
    const y = Math.max(island.heightAt(x, z), 0) + 1.05;
    const accent = projects[i].accent;
    const mat = new THREE.MeshPhysicalNodeMaterial({ color: accent, roughness: 0.1, metalness: 0.3, clearcoat: 1 });
    mat.emissiveNode = color(accent).mul(sin(time.mul(4).add(i)).mul(0.3).add(0.9));
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), mat);
    mesh.scale.y = 1.5;
    mesh.position.set(x, y, z);
    const beamMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    beamMat.colorNode = color(accent);
    beamMat.opacityNode = uv().y.oneMinus().pow(1.5).mul(0.38);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 30, 10, 1, true), beamMat);
    beam.position.set(x, y + 15, z);
    land.add(mesh, beam);
    return { i, x, y, z, mesh, beam, accent, taken: false };
  });
  const finale = { lit: 0, done: false, warned: false };

  // Everything solid casts and catches shadows; glows and beams do not.
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    if (mats.some((m) => m.transparent || m.type === 'MeshBasicNodeMaterial' || (m as THREE.MeshBasicNodeMaterial).isMeshBasicNodeMaterial)) return;
    mesh.castShadow = mesh.name !== 'sea';
    mesh.receiveShadow = true;
  });

  // Speed you can see: thruster exhaust, dust off the ground, spray off the sea.
  const exhaust = createPuffs(180, '#ff9a4a', 2.2, true);
  const dust = createPuffs(160, '#b39278', 1, false);
  const spray = createPuffs(120, '#d6e4ff', 1.3, true);
  scene.add(exhaust.mesh, dust.mesh, spray.mesh);
  let exhaustDue = 0, dustDue = 0;

  // Survey marks: a dotted trail of where you have been, drawn on the ground and on the map.
  const MAX_MARKS = 700;
  const markGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.03, 10);
  const markMat = new THREE.MeshBasicNodeMaterial();
  markMat.colorNode = color('#ffd9a0').mul(1.4);
  const marks = new THREE.InstancedMesh(markGeo, markMat, MAX_MARKS);
  marks.count = 0;
  marks.frustumCulled = false;
  scene.add(marks);
  const trail = new Float32Array(MAX_MARKS * 2);
  let trailCount = 0, trailHead = 0, nextMark = 0;
  const mtx = new THREE.Matrix4();
  const dropMark = (x: number, z: number) => {
    const y = Math.max(island.heightAt(x, z), 0) + 0.03;
    mtx.makeTranslation(x, y, z);
    marks.setMatrixAt(trailHead, mtx);
    marks.instanceMatrix.needsUpdate = true;
    trail[trailHead * 2] = x; trail[trailHead * 2 + 1] = z;
    trailHead = (trailHead + 1) % MAX_MARKS;
    trailCount = Math.min(MAX_MARKS, trailCount + 1);
    marks.count = trailCount;
  };

  // Where a click or tap sends the craft.
  const targetMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  targetMat.colorNode = color('#ffd9a0').mul(1.6);
  targetMat.opacityNode = float(0.55).add(sin(time.mul(5)).mul(0.35));
  const targetRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.6, 40), targetMat);
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.visible = false;
  scene.add(targetRing);
  let target: { x: number; z: number } | null = null;

  const sparks = createPuffs(120, '#ffd27a', 3, true);
  scene.add(sparks.mesh);
  const burst = (x: number, y: number, z: number, n: number, speed: number, fx = sparks, size = 0.07, life = 0.5) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2, sp = speed * (0.4 + Math.random() * 0.8);
      fx.emit(x, y, z, Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp + 0.5, Math.sin(a) * Math.cos(e) * sp, size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.8));
    }
  };

  const hud = buildHud(landmarks);
  const touchUi = window.matchMedia('(pointer: coarse)').matches;
  const game = createGame(document.querySelector<HTMLElement>('[data-world-ui]')!, touchUi);
  const applyPaint = (id: PaintId) => {
    const p = PAINTS[id];
    model.paint.color.set(p.hex);
    model.paint.metalness = p.metal ? 0.85 : 0.05;
    model.paint.roughness = p.metal ? 0.2 : 0.32;
  };
  applyPaint(game.state.paint);
  game.onPaint((id) => {
    applyPaint(id);
    sound.chime(1.5);
    gsap.fromTo(model.root.scale, { x: 1.25, y: 0.8, z: 1.25 }, { x: 1, y: 1, z: 1, duration: 0.6, ease: 'elastic.out(1, 0.4)' });
  });
  const goalDone = (id: GoalId, text: string) => {
    const paint = game.complete(id);
    if (!paint) return;
    const p = PAINTS[paint];
    hud.toast(`${text} · ${p.name} paint unlocked, press ${touchUi ? 'its swatch' : 'C'} to wear it`, p.hex);
    sound.fanfare(id === 'lit');
    if (game.state.goals.length === 7) setTimeout(() => { hud.toast('Every goal done. You have seen the whole island', '#ffd27a'); sound.fanfare(true); }, 2600);
  };
  // Older visits may already have done some of these.
  if (localStorage.getItem('atlas:found')) game.complete('secret');
  if (game.done('lit')) { finale.lit = 1; finale.done = true; light.setLit(1); }
  for (const sh of shards) if (game.state.shards.includes(sh.i)) { sh.taken = true; sh.mesh.visible = false; sh.beam.visible = false; }
  let slowUntil = 0, fovKick = 0, lastBoost = false, rampAt = -9, guideClock = 0;
  const minimap = createMinimap(hud.map, island);

  // ---- Input ----
  const keys = new Set<string>();
  const stick = { x: 0, y: 0 };
  let driving = false, leaving = false, paused = false, movedOnce = false, hornCount = 0;
  const onKey = (e: KeyboardEvent, down: boolean) => {
    if (paused || (e.target as HTMLElement)?.closest?.('input, textarea')) return;
    const k = e.key.toLowerCase();
    if (!driving) {
      if (down && (k === 'enter' || k === ' ' || k.startsWith('arrow') || 'wasd'.includes(k)) && !(e.target as HTMLElement)?.closest?.('button, a')) {
        e.preventDefault(); start();
      }
      return;
    }
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (down) keys.add(k); else keys.delete(k);
    if (down && (k === 'e' || k === 'enter') && near && !(e.target as HTMLElement)?.closest?.('button, a')) { e.preventDefault(); open(near); }
    if (down && k === 'r') { phys.reset(0, 4.5, craft.heading, 1.5); target = null; camYaw = craft.heading; }
    if (down && k === ' ' && !e.repeat) hop();
    if (down && k === 'c' && !e.repeat) {
      const have = game.unlocked();
      game.setPaint(have[(have.indexOf(game.state.paint) + 1) % have.length]);
      if (have.length === 1) hud.toast('Finish a goal to unlock another paint');
    }
    if (down && k === 'h' && !e.repeat) { sound.horn(); hornCount++; if (hornCount === 5) hud.toast('Beep beep. Nobody is out here but you'); }
    if (down && k === 'l') opts.onList();
  };
  window.addEventListener('keydown', (e) => onKey(e, true));
  window.addEventListener('keyup', (e) => onKey(e, false));
  window.addEventListener('blur', () => keys.clear());

  const readInput = (): DriveInput => {
    const has = (...k: string[]) => k.some((x) => keys.has(x));
    let throttle = (has('w', 'arrowup') ? 1 : 0) - (has('s', 'arrowdown') ? 1 : 0);
    let steer = (has('d', 'arrowright') ? 1 : 0) - (has('a', 'arrowleft') ? 1 : 0);
    // The touch stick points where to go on screen, and the craft turns to face it.
    const pushed = Math.hypot(stick.x, stick.y);
    if (pushed > 0.12) {
      target = null;
      const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
      const dx = fx * -stick.y + -fz * stick.x, dz = fz * -stick.y + fx * stick.x;
      return steerToHeading(craft, Math.atan2(dx, dz), Math.min(1, pushed));
    }
    if (throttle || steer) { target = null; return { throttle, steer, boost: keys.has('shift') }; }
    if (target) {
      const auto = steerToward(craft, target.x, target.z);
      if (auto) return auto;
      target = null;
    }
    return { throttle: 0, steer: 0, boost: false };
  };

  // Touch stick: it appears under the thumb anywhere on the lower left of the
  // screen and follows it, so there is no small target to find. A quick tap
  // there still sends the craft to that spot.
  const zone = document.createElement('div');
  zone.className = 'w-stickzone';
  hud.stick.parentElement!.prepend(zone);   // first, so the map, card and buttons stay on top
  const knob = hud.stick.querySelector<HTMLElement>('i')!;
  zone.addEventListener('pointerdown', (e) => {
    if (!driving) return;
    e.preventDefault();
    const R = 52, cx = e.clientX, cy = e.clientY, t0 = performance.now();
    let travelled = 0;
    hud.stick.style.left = `${cx - 62}px`; hud.stick.style.top = `${cy - 62}px`;
    hud.stick.classList.add('is-held');
    zone.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      let dx = ev.clientX - cx, dy = ev.clientY - cy;
      const d = Math.hypot(dx, dy);
      travelled = Math.max(travelled, d);
      if (d > R) { dx *= R / d; dy *= R / d; }
      stick.x = dx / R; stick.y = dy / R;
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      if (d > 10) nudge();
    };
    const up = (ev: PointerEvent) => {
      stick.x = stick.y = 0; knob.style.transform = '';
      hud.stick.classList.remove('is-held');
      hud.stick.style.left = hud.stick.style.top = '';
      zone.removeEventListener('pointermove', move);
      zone.removeEventListener('pointerup', up);
      zone.removeEventListener('pointercancel', up);
      if (ev.type === 'pointerup' && travelled < 8 && performance.now() - t0 < 300) {
        const hit = pick(ev.clientX, ev.clientY);
        if (hit) { target = { x: hit.x, z: hit.z }; nudge(); }
      }
    };
    zone.addEventListener('pointermove', move);
    zone.addEventListener('pointerup', up);
    zone.addEventListener('pointercancel', up);
  });

  // Click or tap the ground to travel there; wheel to pull the camera in or out.
  const canvas = renderer.domElement;
  let downAt: { x: number; y: number; t: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!downAt || !driving) return;
    const quick = performance.now() - downAt.t < 400 && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 8;
    downAt = null;
    if (!quick) return;
    const hit = pick(e.clientX, e.clientY);
    if (hit) { target = { x: hit.x, z: hit.z }; nudge(); }
  });
  let zoom = 1;
  canvas.addEventListener('wheel', (e) => { if (driving) zoom = Math.min(1.7, Math.max(0.65, zoom * (1 + e.deltaY * 0.001))); }, { passive: true });

  // Ground under a screen point: march the view ray over the height field.
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pick = (clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    const ground = (t: number) => o.y + d.y * t - Math.max(island.heightAt(o.x + d.x * t, o.z + d.z * t), 0);
    let prev = 0;
    for (let t = 0.5; t < 220; t += 0.5) {
      if (ground(t) < 0) {
        let a = prev, b = t;
        for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (ground(m) < 0) b = m; else a = m; }
        const x = o.x + d.x * b, z = o.z + d.z * b;
        return Math.hypot(x, z) <= island.limit ? { x, z } : null;
      }
      prev = t;
    }
    return null;
  };
  let hoverFrame = 0, pointer: { x: number; y: number } | null = null;
  canvas.addEventListener('pointermove', (e) => { pointer = { x: e.clientX, y: e.clientY }; }, { passive: true });
  canvas.addEventListener('pointerleave', () => { pointer = null; opts.cursor?.setLabel(''); });

  // ---- Start, open and leave ----
  const intro = { blend: 0 };
  const sound = createSound();
  const soundBtn = document.querySelector<HTMLButtonElement>('[data-w-sound]');
  const showSound = (on: boolean) => {
    if (!soundBtn) return;
    soundBtn.setAttribute('aria-pressed', String(on));
    soundBtn.querySelector('span')!.textContent = on ? 'Sound on' : 'Sound off';
  };
  showSound(sound.on);
  sound.onChange(showSound);
  soundBtn?.addEventListener('click', () => sound.toggle());
  // Browsers let sound start only after a tap or key press.
  const wake = () => sound.wake();
  window.addEventListener('pointerdown', wake, { passive: true });
  window.addEventListener('keydown', wake);

  // The island rises out of the sea when the page opens, unless the visitor is coming back.
  const returning = !!(saved && sessionStorage.getItem('atlas:returning'));
  if (!returning && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    rise.v = 0.02;
    gsap.to(rise, { v: 1, duration: 3.2, delay: 0.3, ease: 'expo.out' });
  }
  function hop() {
    if (!driving || leaving) return;
    if (phys.hop()) {
      sound.whoosh(); nudge(); game.advance('jump');
      burst(craft.x, craft.y - 0.2, craft.z, 10, 2.5, dust, 0.25, 0.7);
    }
  }
  function start() {
    if (driving) return;
    sound.wake();
    // The craft drops in from above and lands with a bump.
    if (!returning) phys.reset(craft.x, craft.z, craft.heading, 7);
    driving = true;
    hud.startDriving();
    gsap.to(intro, { blend: 1, duration: 2.6, ease: 'expo.inOut' });
    gsap.fromTo(bloomStrength, { value: 1.8 }, { value: 1, duration: 2.6, ease: 'power2.out' });
  }
  hud.onStart(start);
  hud.onHop(hop);
  const milestones = new Map([[1, 'First one down'], [10, 'Ten down. Keep going'], [25, 'Twenty-five knocked over'], [50, 'Fifty. Proper chaos'], [100, 'A hundred. The island is a mess']]);
  props.onKnock((n) => {
    const { total } = props.knocked();
    hud.setCount(n, total);
    if (n >= CHAOS_TARGET) goalDone('chaos', `${CHAOS_TARGET} things knocked over`);
    const msg = n === total ? 'Everything knocked over. Thank you for playing' : milestones.get(n);
    if (msg) hud.toast(msg);
  });
  props.onStrike(() => {
    if (game.done('strike')) { hud.toast('Strike! All ten pins down', '#c2372c'); sound.chime(1.5); }
    goalDone('strike', 'Strike! All ten pins down');
  });
  // Every toy has its own knock, a few sparks, and a hard hit freezes the moment for a beat.
  props.onHit((h) => {
    const k = Math.min(1, h.speed / 9);
    sound.hit(h.kind, k);
    burst(h.x, h.y, h.z, Math.round(3 + k * 10), 2 + k * 4, sparks, 0.05 + k * 0.04, 0.35);
    if (h.speed > 6 && performance.now() > slowUntil + 400) { slowUntil = performance.now() + 70; bump = Math.max(bump, 0.25 * k); }
  });
  hud.onList(() => opts.onList());
  hud.onOpen(() => { if (near) open(near); });

  function nudge() {
    if (!movedOnce) { movedOnce = true; hud.hideKeys(); }
  }
  // While the first-minute guide runs, it teaches the keys one at a time instead of the full list.
  if (game.guide()) document.querySelector<HTMLElement>('[data-w-keys]')?.style.setProperty('display', 'none');

  function open(l: Landmark) {
    if (leaving) return;
    if (l.kind !== 'project') { opts.onList(l.kind === 'about' ? '#about' : '#contact'); return; }
    leaving = true;
    writePose({ x: craft.x, z: craft.z, heading: craft.heading });
    sessionStorage.setItem('atlas:returning', '1');
    const href = `./project.html?p=${l.project!.slug}`;
    hud.wipe(l.accent, () => { location.href = href; });
    gsap.to(focus, { amount: 1, duration: 1.1, ease: 'power3.in' });
  }
  const focus = { amount: 0, x: 0, z: 0, y: 0 };

  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    leaving = false;
    gsap.set(focus, { amount: 0 });
    hud.unwipe();
  });

  // A visitor coming back from a case study goes straight to driving, where they left.
  if (saved && sessionStorage.getItem('atlas:returning')) {
    sessionStorage.removeItem('atlas:returning');
    driving = true; intro.blend = 1;
    hud.startDriving(true);
  }

  // ---- Frame ----
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  let camYaw = craft.heading, shakeT = 0, bump = 0;
  const chasePos = new THREE.Vector3(), chaseLook = new THREE.Vector3();
  const orbitPos = new THREE.Vector3(), orbitLook = new THREE.Vector3(0, 0, 0);
  const tmp = new THREE.Vector3(), lookMix = new THREE.Vector3();
  let near: Landmark | null = null;
  let lastDay = -2;
  const fmt = new Intl.NumberFormat('en');
  let camReady = false;

  const frame = (dt: number, t: number) => {
    // Drive.
    const input = driving && !leaving ? readInput() : { throttle: 0, steer: 0, boost: false };
    if (input.throttle || input.steer) nudge();
    // Hit-stop: a big hit slows the world to a crawl for a few frames.
    const simDt = performance.now() < slowUntil ? dt * 0.08 : dt;
    phys.step(input, simDt);
    props.update();
    // Boost kicks the camera back and pops the thrusters.
    if (input.boost && !lastBoost && driving && Math.max(0, input.throttle) > 0) {
      sound.boost(); fovKick = 9;
      burst(craft.x - Math.sin(craft.heading) * 0.6, craft.y, craft.z - Math.cos(craft.heading) * 0.6, 12, 3, exhaust, 0.1, 0.4);
      if (craft.boost > 0 || input.boost) game.advance('boost');
    }
    lastBoost = !!input.boost && input.throttle > 0;
    fovKick *= Math.exp(-3.5 * dt);
    if (phys.landedAfter > 0.25) {
      fovKick -= Math.min(6, phys.landedAfter * 4);
      if (phys.landedAfter > 0.95) hud.toast(`${phys.landedAfter.toFixed(1)} s of air`, '#2fb3a5');
      if (phys.landedAfter > 1.1 && performance.now() / 1000 - rampAt < phys.landedAfter + 1.2) goalDone('air', 'Big air off a sea ramp');
    }
    if (props.ramps.some((r) => Math.hypot(craft.x - r.x, craft.z - r.z) < 2.6)) rampAt = performance.now() / 1000;
    if (phys.impact > 0.12) {
      bump = Math.max(bump, phys.impact); sound.thud(phys.impact);
      // A ring of dust where it lands.
      if (phys.grounded()) {
        const gy = Math.max(island.heightAt(craft.x, craft.z), 0) + 0.1;
        for (let i = 0; i < 10 + phys.impact * 26; i++) {
          const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 3 * (0.5 + phys.impact);
          dust.emit(craft.x, gy, craft.z, Math.cos(a) * sp, 0.4 + Math.random() * 0.8, Math.sin(a) * sp, 0.3 + Math.random() * 0.3, 0.8 + Math.random() * 0.6);
        }
      }
    }
    bump *= Math.exp(-6 * dt);
    land.scale.y = rise.v;
    const cp = phys.chassis.position, cq = phys.chassis.quaternion;
    model.root.position.set(cp.x, (cp.y - 0.1) * rise.v + Math.sin(t * 2.2) * 0.03 * (1 - Math.min(1, Math.abs(forwardSpeed(craft)) / 8)), cp.z);
    model.root.quaternion.set(cq.x, cq.y, cq.z, cq.w);
    // A little extra lean for feel: nose dips under thrust, leans into the turn.
    model.body.rotation.set(craft.throttle * (0.05 + 0.05 * craft.boost), 0, craft.steer * Math.min(1, Math.abs(forwardSpeed(craft)) / 8) * 0.18, 'YXZ');
    const ground = Math.max(island.heightAt(craft.x, craft.z), 0);
    model.shadow.position.set(craft.x, ground * rise.v + 0.05, craft.z);
    model.shadow.rotation.z = craft.heading;
    model.under.intensity = 4 + Math.abs(craft.throttle) * 3 + craft.boost * 3 + Math.sin(t * 9) * 0.4;
    if (craft.odometer > nextMark) { nextMark = craft.odometer + 1.05; if (driving) dropMark(craft.x, craft.z); }

    if (target) {
      targetRing.visible = true;
      targetRing.position.set(target.x, Math.max(island.heightAt(target.x, target.z), 0) + 0.06, target.z);
    } else targetRing.visible = false;

    // Landmarks turn and sweep.
    for (const r of rings) r.rotation.z += dt * 0.6;
    light.sweep.rotation.y = t * 0.55;

    // Camera: a slow orbit high over the island on the title, then a chase behind the craft.
    const orbitA = t * 0.045 + 0.6;
    orbitPos.set(Math.cos(orbitA) * 58, 38, Math.sin(orbitA) * 58);
    const speed = forwardSpeed(craft);
    const speedN = Math.min(1, Math.max(0, speed) / TOP_SPEED);
    const boostN = Math.min(1, Math.max(0, speed - TOP_SPEED) / (BOOST_SPEED - TOP_SPEED));
    sound.update(driving ? speedN : 0, boostN, driving ? Math.max(0, craft.throttle) : 0);
    // The camera swings round after the craft rather than being bolted to it,
    // and looks a little toward where it is sliding.
    let yawGap = craft.heading - camYaw;
    yawGap = Math.atan2(Math.sin(yawGap), Math.cos(yawGap));
    camYaw += yawGap * (1 - Math.exp(-dt * (2.6 + speedN * 1.6)));
    const back = (6.2 + speedN * 2.6 + boostN * 1.4) * zoom, up = (2.5 + speedN * 0.5) * zoom + 0.4;
    chasePos.set(craft.x - Math.sin(camYaw) * back, craft.y + up, craft.z - Math.cos(camYaw) * back);
    const floor = Math.max(island.heightAt(chasePos.x, chasePos.z), 0) + 1.1;
    if (chasePos.y < floor) chasePos.y = floor;
    const ahead = 2.5 + Math.max(0, speed) * 0.28;
    chaseLook.set(craft.x + Math.sin(craft.heading) * ahead + craft.vx * 0.12, craft.y + 0.5,
      craft.z + Math.cos(craft.heading) * ahead + craft.vz * 0.12);
    if (focus.amount > 0 && near) {
      chaseLook.lerp(tmp.set(near.x, near.top - 1, near.z), focus.amount);
      chasePos.lerp(tmp.set(near.x + (chasePos.x - near.x) * 0.45, near.top + 0.5, near.z + (chasePos.z - near.z) * 0.45), focus.amount * 0.8);
    }
    const kPos = camReady ? 1 - Math.exp(-dt * 6) : 1;
    const kLook = camReady ? 1 - Math.exp(-dt * 9) : 1;
    camReady = true;
    const desiredPos = tmp.copy(orbitPos).lerp(chasePos, intro.blend);
    camPos.lerp(desiredPos, intro.blend > 0.999 ? kPos : 1);
    camLook.lerp(lookMix.copy(orbitLook).lerp(chaseLook, intro.blend), intro.blend > 0.999 ? kLook : 1);
    camera.position.copy(camPos);
    // A faint tremor flat out on boost.
    if (boostN > 0.2 && intro.blend > 0.999) {
      shakeT += dt * 38;
      camera.position.x += Math.sin(shakeT * 1.3) * 0.025 * boostN;
      camera.position.y += Math.sin(shakeT * 1.7 + 1) * 0.02 * boostN;
    }
    // A jolt when the craft lands hard or hits something.
    if (bump > 0.02) {
      camera.position.x += (Math.random() - 0.5) * 0.25 * bump;
      camera.position.y += (Math.random() - 0.5) * 0.25 * bump;
    }
    camera.lookAt(camLook);
    // Roll the view a touch into turns.
    camera.rotateZ(Math.max(-0.4, Math.min(0.4, craft.bank)) * 0.12 * intro.blend);
    const wantFov = 48 + speedN * 10 + boostN * 8 + fovKick;
    camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 7);
    camera.updateProjectionMatrix();

    const fcx = craft.x * intro.blend, fcz = craft.z * intro.blend;
    aimSun(fcx, fcz, 48 + (20 - 48) * intro.blend);

    // Exhaust, dust and spray, in step with how hard the craft is working.
    if (driving) {
      const fx = Math.sin(craft.heading), fz = Math.cos(craft.heading);
      const rx = -fz, rz = fx;
      const effort = Math.max(0, craft.throttle) * (0.6 + speedN * 0.4) + craft.boost * 0.8;
      exhaustDue += dt * effort * 70;
      while (exhaustDue > 1) {
        exhaustDue -= 1;
        const side = Math.random() < 0.5 ? -1 : 1;
        const jx = craft.x + rx * side * 0.55 - fx * 0.45, jz = craft.z + rz * side * 0.55 - fz * 0.45;
        exhaust.emit(jx, craft.y - 0.05, jz,
          craft.vx * 0.4 - fx * (2 + craft.boost * 3) + (Math.random() - 0.5) * 0.6, (Math.random() - 0.2) * 0.4,
          craft.vz * 0.4 - fz * (2 + craft.boost * 3) + (Math.random() - 0.5) * 0.6,
          0.07 + craft.boost * 0.05, 0.35 + Math.random() * 0.25);
      }
      const h = island.heightAt(craft.x, craft.z);
      const moving = Math.hypot(craft.vx, craft.vz);
      dustDue += dt * Math.min(1, moving / 8) * (28 + Math.abs(craft.slip) * 18);
      while (dustDue > 1) {
        dustDue -= 1;
        const side = (Math.random() - 0.5) * 1.4;
        const px = craft.x - fx * 0.6 + rx * side, pz = craft.z - fz * 0.6 + rz * side;
        const out = side * 1.5 + craft.slip * 0.15;
        if (h < 0.02) {
          spray.emit(px, 0.08, pz, rx * out - craft.vx * 0.1, 0.8 + Math.random() * 0.8, rz * out - craft.vz * 0.1,
            0.09, 0.45 + Math.random() * 0.3);
        } else {
          dust.emit(px, Math.max(island.heightAt(px, pz), 0) + 0.12, pz, rx * out, 0.25 + Math.random() * 0.4, rz * out,
            0.22 + Math.random() * 0.18, 0.7 + Math.random() * 0.5);
        }
      }
    }
    exhaust.update(dt); dust.update(dt); spray.update(dt); sparks.update(dt);

    // The first-minute guide moves on as each thing is done, and never gets stuck.
    const g = game.guide();
    if (g && driving && !leaving) {
      guideClock += dt;
      if (g.id === 'drive' && craft.odometer > 5) game.advance('drive');
      else if (g.id === 'crates' && props.crates() >= 3) { game.advance('crates'); hud.toast('Smashing', '#f2b36b'); }
      else if (g.id === 'goal' && game.state.shards.length > 0) game.advance('goal');
      if (guideClock > 30 && g.id !== 'goal') { game.advance(g.id); guideClock = 0; }
      if (game.guide() !== g) guideClock = 0;
    }

    // Shards: spin, bob, and drive through one to take it.
    for (const sh of shards) {
      if (sh.taken) continue;
      sh.mesh.rotation.y += dt * 2;
      sh.mesh.position.y = (sh.y + Math.sin(t * 2.4 + sh.i) * 0.15) * rise.v;
      if (driving && !leaving && Math.hypot(craft.x - sh.x, craft.z - sh.z) < 1.5 && Math.abs(craft.y - sh.y) < 2.2) {
        sh.taken = true;
        game.addShard(sh.i);
        const got = game.state.shards.length;
        sound.collect(got - 1);
        burst(sh.x, sh.y, sh.z, 26, 5, sparks, 0.09, 0.7);
        bump = Math.max(bump, 0.2);
        gsap.to(sh.mesh.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.35, ease: 'back.in(3)', onComplete: () => { sh.mesh.visible = false; } });
        gsap.to(sh.beam.scale, { x: 0.01, z: 0.01, duration: 0.6, ease: 'power2.in', onComplete: () => { sh.beam.visible = false; } });
        if (got === 4) goalDone('shards', 'All four survey shards. Now light the lighthouse');
        else hud.toast(`Survey shard ${got} of 4`, sh.accent);
        game.refresh();
      }
    }

    // The lighthouse: bring all four shards and it lights up properly.
    const toLight = Math.hypot(craft.x - island.lighthouse.x, craft.z - island.lighthouse.z);
    if (driving && !leaving && !finale.done && toLight < light.collider + 3.2) {
      if (game.state.shards.length >= 4) {
        finale.done = true;
        gsap.to(finale, { lit: 1, duration: 2.4, ease: 'power2.inOut', onUpdate: () => light.setLit(finale.lit) });
        const ly = island.lighthouse.top + 4.7;
        burst(island.lighthouse.x, ly, island.lighthouse.z, 60, 9, sparks, 0.12, 1.4);
        setTimeout(() => burst(island.lighthouse.x, ly, island.lighthouse.z, 50, 12, sparks, 0.1, 1.6), 350);
        gsap.fromTo(bloomStrength, { value: 2.2 }, { value: 1, duration: 3, ease: 'power2.out' });
        bump = Math.max(bump, 0.5);
        goalDone('lit', 'The lighthouse is lit. Thank you for exploring');
      } else if (!finale.warned) {
        finale.warned = true;
        hud.toast(`The lighthouse needs all four survey shards (${game.state.shards.length} of 4)`, '#ffe3a6');
      }
    } else if (toLight > 9) finale.warned = false;

    // What is close by.
    let best: Landmark | null = null, bestD = Infinity;
    for (const l of landmarks) {
      const d = Math.hypot(craft.x - l.x, craft.z - l.z) - l.collider;
      if (d < 4.2 && d < bestD) { best = l; bestD = d; }
    }
    if (best !== near) {
      near = driving ? best : null; hud.setNear(near && near.kind !== 'project' ? near : null);
      if (near) sound.chime(near.kind === 'project' ? 1 + (near.index ?? 0) % 4 * 0.125 : near.kind === 'about' ? 0.75 : 0.667);
    }

    // Parking on a project's pad fills its ring; full ring, and you go in.
    const wasOn = zones.current();
    const filled = zones.update(craft.x, craft.z, Math.abs(speed), dt, driving && !leaving);
    const onZone = zones.current();
    if (onZone && onZone !== wasOn) sound.chime(1.25);
    if (filled) {
      const l = landmarks.find((m) => m.kind === 'project' && m.index === filled.spot.index);
      if (l) { sound.chime(2); open(l); }
    }

    // A lap of the island: go all the way round, out past the hills, against the clock.
    if (driving && !leaving) {
      const r = Math.hypot(craft.x, craft.z), ang = Math.atan2(craft.z, craft.x);
      if (r > 22) {
        if (lap.last === null) { lap.last = ang; lap.sum = 0; lap.t = 0; }
        let d = ang - lap.last; d = Math.atan2(Math.sin(d), Math.cos(d));
        lap.sum += d; lap.last = ang; lap.t += dt;
        if (Math.abs(lap.sum) >= Math.PI * 2) {
          const secs = lap.t, best = Number(localStorage.getItem('atlas:lap') || 0);
          const record = !best || secs < best;
          if (record) localStorage.setItem('atlas:lap', secs.toFixed(1));
          hud.toast(record ? `Lap of the island in ${secs.toFixed(1)} s. Your best` : `Lap in ${secs.toFixed(1)} s. Best is ${best.toFixed(1)} s`, '#ffd9a0');
          sound.chime(1.33);
          if (secs < LAP_TARGET) goalDone('lap', `Lap in ${secs.toFixed(1)} s`);
          lap.sum = 0; lap.t = 0;
        }
      } else if (r < 14) { lap.last = null; }
    }
    // The first commit, hidden out at sea.
    if (secret.mesh.visible) {
      secret.mesh.rotation.y += dt * 1.4;
      secret.mesh.position.y = secret.y + Math.sin(t * 2) * 0.12 + secret.lift;
      if (!secret.found && driving && Math.hypot(craft.x - secret.x, craft.z - secret.z) < 1.8) {
        secret.found = true;
        localStorage.setItem('atlas:found', '1');
        if (game.done('secret')) hud.toast('You found the first commit, hidden out at sea', '#ffd27a');
        goalDone('secret', 'You found the first commit, hidden out at sea');
        burst(secret.x, secret.y, secret.z, 30, 6, sparks, 0.08, 0.8);
        gsap.to(secret, { lift: 9, duration: 1.6, ease: 'power2.in' });
        gsap.to(secret.mesh.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 1.6, ease: 'power2.in', onComplete: () => { secret.mesh.visible = false; } });
      }
    }

    // Day under the craft.
    const day = island.dayAt(craft.x, craft.z);
    if (day !== lastDay && driving) {
      lastDay = day;
      const d = day >= 0 ? activity.days[day] : null;
      hud.setReadout(d ? formatDay(d.date) : '', d ? `${fmt.format(d.count)} ${d.count === 1 ? 'contribution' : 'contributions'}` : '');
    }

    // Labels over the landmarks.
    hud.labels.forEach((el, i) => {
      const l = landmarks[i];
      const dist = camera.position.distanceTo(tmp.set(l.x, l.top, l.z));
      tmp.set(l.x, l.top + 0.8, l.z).project(camera);
      const visible = intro.blend > 0.6 && tmp.z < 1 && dist < 70 && !leaving;
      el.classList.toggle('is-visible', visible);
      el.classList.toggle('is-near', l === near);
      if (visible) {
        el.style.transform = `translate3d(${((tmp.x + 1) / 2) * innerWidth}px, ${((1 - tmp.y) / 2) * innerHeight}px, 0)`;
        el.style.opacity = String(Math.min(1, (70 - dist) / 20) * Math.min(1, (intro.blend - 0.6) * 3));
      }
    });

    minimap.draw(performance.now(), craft,
      landmarks.map((l) => ({ x: l.x, z: l.z, color: l.accent, near: l === near })), trail, trailCount, target);

    // Cursor label: the day under the pointer, a few times a second.
    if (opts.cursor && driving && pointer && ++hoverFrame % 8 === 0) {
      const hit = pick(pointer.x, pointer.y);
      const i = hit ? island.dayAt(hit.x, hit.z) : -1;
      opts.cursor.setLabel(hit ? (i >= 0 ? `Go · ${formatDay(activity.days[i].date)}` : 'Go here') : '');
    }
  };
  // If anything in the loop ever throws, fall back to the plain page rather than a frozen island.
  let failed = false;
  stage.onFrame((dt, t) => {
    if (failed) return;
    try { frame(dt, t); } catch (err) { failed = true; console.error('Island stopped:', err); opts.onList(); opts.onFail?.(err); }
  });

  return {
    hud,
    pause() { paused = true; keys.clear(); stage.setPaused(true); },
    resume() { paused = false; stage.setPaused(false); },
  };
}

function readPose(): { x: number; z: number; heading: number } | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(POSE_KEY) || 'null');
    return v && Number.isFinite(v.x) && Number.isFinite(v.z) && Number.isFinite(v.heading) ? v : null;
  } catch { return null; }
}
function writePose(p: { x: number; z: number; heading: number }) {
  try { sessionStorage.setItem(POSE_KEY, JSON.stringify(p)); } catch { /* private mode */ }
}
