import * as THREE from 'three/webgpu';
import { color, float, sin, time } from 'three/tsl';
import { gsap } from '../kit/motion';
import type { Stage } from '../kit/stage';
import type { Cursor } from '../kit/cursor';
import type { Activity } from '../scenes/activity';
import { formatDay } from '../scenes/activity';
import { createSky, createPipeline, palette, sunDirection } from '../scenes/atmosphere';
import type { Project } from '../content';
import { createIsland, type Island } from './island';
import { createCraft, stepCraft, steerToward, forwardSpeed, type DriveInput, type World as DriveWorld } from './drive';
import { createGround, createSea, scatter } from './ground';
import { createCraftModel, createMonument, createOrigin, createLighthouse } from './models';
import { createMinimap } from './minimap';
import { buildHud, type Hud } from './hud';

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
  scene.add(new THREE.HemisphereLight('#7f8fc4', '#2a1d22', 0.75));
  const sun = new THREE.DirectionalLight(palette.sun, 2.4);
  sun.position.set(sunDirection.x * 40, 14, sunDirection.z * 40);
  scene.add(sun);
  const { pipeline, bloomStrength } = createPipeline(renderer, scene, camera);
  stage.setRender(() => pipeline.render());
  camera.far = 420;
  camera.updateProjectionMatrix();

  scene.add(createGround(island), createSea(island));

  // Landmarks: a tower per project, the trig pillar at the centre, the lighthouse on the shore.
  const landmarks: Landmark[] = [];
  const rings: THREE.Object3D[] = [];
  island.projects.forEach((s, i) => {
    const p = projects[i];
    const m = createMonument(p.accent);
    m.group.position.set(s.x, s.top - 0.15, s.z);
    scene.add(m.group);
    rings.push(m.ring);
    landmarks.push({ kind: 'project', x: s.x, z: s.z, top: s.top + 3.9, collider: m.collider, accent: p.accent, title: p.title, index: i, project: p });
  });
  const origin = createOrigin();
  origin.group.position.set(0, island.origin.top - 0.05, 0);
  scene.add(origin.group);
  landmarks.push({ kind: 'about', x: 0, z: 0, top: island.origin.top + 1.7, collider: origin.collider, accent: '#ffd9a0', title: 'Where it starts' });
  const light = createLighthouse();
  light.group.position.set(island.lighthouse.x, island.lighthouse.top - 0.1, island.lighthouse.z);
  scene.add(light.group);
  landmarks.push({ kind: 'contact', x: island.lighthouse.x, z: island.lighthouse.z, top: island.lighthouse.top + 6, collider: light.collider, accent: '#ffe3a6', title: 'Say hello' });

  const scattered = scatter(island, landmarks.map((l) => ({ x: l.x, z: l.z, r: l.collider + 2.5 })).concat([{ x: 0, z: 0, r: 5 }]));
  scene.add(scattered.group);

  const world: DriveWorld = {
    heightAt: island.heightAt, limit: island.limit, sea: 0,
    obstacles: landmarks.map((l) => ({ x: l.x, z: l.z, r: l.collider })).concat(scattered.obstacles),
  };

  // The craft starts just south of the pillar, facing the first project.
  const saved = readPose();
  const first = island.projects[0] ?? { x: 0, z: -10 };
  const craft = createCraft(saved?.x ?? 0, saved?.z ?? 4.5,
    saved?.heading ?? Math.atan2(first.x - 0, first.z - 4.5), world);
  const model = createCraftModel();
  scene.add(model.root, model.shadow);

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

  const hud = buildHud(landmarks);
  const minimap = createMinimap(hud.map, island);

  // ---- Input ----
  const keys = new Set<string>();
  const stick = { x: 0, y: 0 };
  let driving = false, leaving = false, paused = false, movedOnce = false;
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
    if (down && k === 'r') { craft.x = 0; craft.z = 4.5; craft.vx = craft.vz = 0; target = null; }
    if (down && k === 'l') opts.onList();
  };
  window.addEventListener('keydown', (e) => onKey(e, true));
  window.addEventListener('keyup', (e) => onKey(e, false));
  window.addEventListener('blur', () => keys.clear());

  const readInput = (): DriveInput => {
    const has = (...k: string[]) => k.some((x) => keys.has(x));
    let throttle = (has('w', 'arrowup') ? 1 : 0) - (has('s', 'arrowdown') ? 1 : 0);
    let steer = (has('d', 'arrowright') ? 1 : 0) - (has('a', 'arrowleft') ? 1 : 0);
    if (Math.abs(stick.x) + Math.abs(stick.y) > 0.08) { throttle = -stick.y; steer = stick.x; }
    if (throttle || steer) { target = null; return { throttle, steer, boost: keys.has('shift') }; }
    if (target) {
      const auto = steerToward(craft, target.x, target.z);
      if (auto) return auto;
      target = null;
    }
    return { throttle: 0, steer: 0, boost: false };
  };

  // Touch stick.
  hud.stick.addEventListener('pointerdown', (e) => {
    if (!driving) return;
    const knob = hud.stick.querySelector<HTMLElement>('i')!;
    const rect = hud.stick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2, R = rect.width / 2 - 18;
    hud.stick.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      let dx = ev.clientX - cx, dy = ev.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      stick.x = dx / R; stick.y = dy / R;
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    const up = () => {
      stick.x = stick.y = 0; knob.style.transform = '';
      hud.stick.removeEventListener('pointermove', move);
      hud.stick.removeEventListener('pointerup', up);
      hud.stick.removeEventListener('pointercancel', up);
    };
    move(e);
    hud.stick.addEventListener('pointermove', move);
    hud.stick.addEventListener('pointerup', up);
    hud.stick.addEventListener('pointercancel', up);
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
  function start() {
    if (driving) return;
    driving = true;
    hud.startDriving();
    gsap.to(intro, { blend: 1, duration: 2.6, ease: 'expo.inOut' });
    gsap.fromTo(bloomStrength, { value: 1.8 }, { value: 1, duration: 2.6, ease: 'power2.out' });
  }
  hud.onStart(start);
  hud.onList(() => opts.onList());
  hud.onOpen(() => { if (near) open(near); });

  function nudge() {
    if (!movedOnce) { movedOnce = true; hud.hideKeys(); }
  }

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
    stepCraft(craft, input, world, dt);
    model.root.position.set(craft.x, craft.y + Math.sin(t * 2.2) * 0.03, craft.z);
    model.root.rotation.y = craft.heading;
    model.body.rotation.set(-craft.pitch, 0, -craft.bank, 'YXZ');
    const ground = Math.max(island.heightAt(craft.x, craft.z), 0);
    model.shadow.position.set(craft.x, ground + 0.05, craft.z);
    model.shadow.rotation.z = craft.heading;
    model.under.intensity = 4 + Math.abs(input.throttle) * 3 + Math.sin(t * 9) * 0.4;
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
    const back = (7 + Math.max(0, speed) * 0.18) * zoom, up = 3.1 * zoom + 0.4;
    chasePos.set(craft.x - Math.sin(craft.heading) * back, craft.y + up, craft.z - Math.cos(craft.heading) * back);
    const floor = Math.max(island.heightAt(chasePos.x, chasePos.z), 0) + 1.1;
    if (chasePos.y < floor) chasePos.y = floor;
    chaseLook.set(craft.x + Math.sin(craft.heading) * 2.5, craft.y + 0.6, craft.z + Math.cos(craft.heading) * 2.5);
    if (focus.amount > 0 && near) {
      chaseLook.lerp(tmp.set(near.x, near.top - 1, near.z), focus.amount);
      chasePos.lerp(tmp.set(near.x + (chasePos.x - near.x) * 0.45, near.top + 0.5, near.z + (chasePos.z - near.z) * 0.45), focus.amount * 0.8);
    }
    const k = camReady ? 1 - Math.exp(-dt * 4.2) : 1;
    camReady = true;
    const desiredPos = tmp.copy(orbitPos).lerp(chasePos, intro.blend);
    camPos.lerp(desiredPos, intro.blend > 0.999 ? k : 1);
    camLook.lerp(lookMix.copy(orbitLook).lerp(chaseLook, intro.blend), intro.blend > 0.999 ? k : 1);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    camera.fov += (46 + Math.min(1, Math.max(0, speed) / 11) * 10 - camera.fov) * Math.min(1, dt * 3);
    camera.updateProjectionMatrix();

    // What is close by.
    let best: Landmark | null = null, bestD = Infinity;
    for (const l of landmarks) {
      const d = Math.hypot(craft.x - l.x, craft.z - l.z) - l.collider;
      if (d < 4.2 && d < bestD) { best = l; bestD = d; }
    }
    if (best !== near) { near = driving ? best : null; hud.setNear(near); }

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
