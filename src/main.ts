import './styles/base.css';
import * as THREE from 'three/webgpu';
import { initSmoothScroll, revealHeadings, ScrollTrigger, gsap } from './kit/motion';
import { runLoader } from './kit/loader';
import { createCursor } from './kit/cursor';
import { createStage } from './kit/stage';
import { maybeShowFps } from './kit/fps';
import { loadActivity } from './scenes/activity';
import { createTerrain } from './scenes/terrain';

async function boot() {
  const activity = loadActivity();
  const canvas = document.querySelector<HTMLCanvasElement>('[data-stage]')!;

  const ready = (async () => {
    const stage = await createStage(canvas);
    stage.scene.background = new THREE.Color('#0e0f12');
    stage.scene.fog = new THREE.Fog('#0e0f12', 12, 60);
    stage.scene.add(new THREE.HemisphereLight('#c9d4ff', '#1a1612', 0.6));
    const sun = new THREE.DirectionalLight('#ffe7c2', 2.2);
    sun.position.set(-6, 10, 4);
    stage.scene.add(sun);

    const { mesh, length } = createTerrain(activity);
    stage.scene.add(mesh);

    const startZ = length / 2 + 6, endZ = -length / 2 + 6;
    stage.camera.position.set(0, 5, startZ);
    stage.camera.lookAt(0, 0, startZ - 10);

    // Scroll flies the camera forward through time.
    const flight = { z: startZ };
    gsap.to(flight, {
      z: endZ,
      ease: 'none',
      scrollTrigger: { trigger: '.kit-check--tall', start: 'top bottom', end: 'bottom bottom', scrub: true },
    });
    stage.onFrame(() => {
      stage.camera.position.z = flight.z;
      stage.camera.lookAt(0, 0.5, flight.z - 10);
    });

    document.documentElement.dataset.backend = stage.backend;
    return stage;
  })();

  await runLoader(activity?.total ?? 0, ready);

  initSmoothScroll();
  revealHeadings();
  createCursor();
  maybeShowFps();
  ScrollTrigger.refresh();
}

boot().catch((err) => {
  console.error(err);
  document.querySelector('[data-loader]')?.classList.add('is-done');
});
