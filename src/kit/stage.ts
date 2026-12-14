import * as THREE from 'three/webgpu';

export type FrameFn = (dt: number, elapsed: number) => void;

export interface Stage {
  renderer: THREE.WebGPURenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  backend: 'webgpu' | 'webgl';
  /** high on desktops, low on phones and tablets: sets shadow and effect detail. */
  quality: 'high' | 'low';
  onFrame(fn: FrameFn): void;
  /** Replace the plain render call, for example with a post-processing pipeline. */
  setRender(fn: () => void): void;
  /** Stop drawing while the scene is fully covered, for example by solid page sections. */
  setPaused(paused: boolean): void;
  dispose(): void;
}

/**
 * Three.js stage on the WebGPU renderer, which falls back to WebGL 2 by itself.
 * Performance limits from the playbook: pixel ratio capped at 2 (1.5 on touch
 * devices), rendering paused when the tab is hidden or the canvas is off screen.
 */
export async function createStage(canvas: HTMLCanvasElement): Promise<Stage> {
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: !coarse, powerPreference: 'high-performance', forceWebGL: preferWebGL() });
  await renderer.init();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, coarse ? 1.25 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const quality: 'high' | 'low' = coarse || Math.min(screen.width, screen.height) < 700 ? 'low' : 'high';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  const frames: FrameFn[] = [];
  const clock = new THREE.Timer();
  let onScreen = true;
  let paused = false;
  let render = () => renderer.render(scene, camera);
  const loop = () => {
    clock.update();
    const dt = Math.min(clock.getDelta(), 0.05);
    for (const fn of frames) fn(dt, clock.getElapsed());
    render();
  };
  const sync = () => renderer.setAnimationLoop(onScreen && !paused && !document.hidden ? loop : null);

  const io = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; sync(); });
  io.observe(canvas);
  document.addEventListener('visibilitychange', sync);
  sync();

  const backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'webgpu' : 'webgl';

  return {
    renderer, scene, camera, backend, quality,
    onFrame(fn) { frames.push(fn); },
    setRender(fn) { render = fn; },
    setPaused(p) { paused = p; sync(); },
    dispose() {
      renderer.setAnimationLoop(null);
      ro.disconnect(); io.disconnect();
      document.removeEventListener('visibilitychange', sync);
      renderer.dispose();
    },
  };
}

/**
 * WebKit's WebGPU (Safari, and every browser on iPhone and iPad) is newer than
 * its WebGL 2, so the island uses WebGL 2 there. ?webgpu or ?webgl in the
 * address overrides the choice for testing.
 */
function preferWebGL(): boolean {
  const q = new URLSearchParams(location.search);
  if (q.has('webgl')) return true;
  if (q.has('webgpu')) return false;
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const safari = /Safari\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua);
  return ios || safari || !('gpu' in navigator);
}
