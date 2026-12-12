import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/inter-tight';
import '@fontsource-variable/jetbrains-mono';
import './styles/base.css';
import './styles/atlas.css';
import * as THREE from 'three/webgpu';
import { initSmoothScroll, revealHeadings, ScrollTrigger, gsap, prefersReducedMotion } from './kit/motion';
import { runLoader } from './kit/loader';
import { createCursor, type Cursor } from './kit/cursor';
import { createStage, type Stage } from './kit/stage';
import { maybeShowFps } from './kit/fps';
import { loadActivity, projectFractions, formatDay, type Activity } from './scenes/activity';
import { createTerrain, type Terrain } from './scenes/terrain';
import { renderMap } from './scenes/map';
import { coverSvg } from './scenes/cover';
import { initWorkPreview } from './scenes/preview';
import { createSky, createPipeline, palette, sunDirection } from './scenes/atmosphere';
import { SplitText } from 'gsap/SplitText';
import { person, projects, reportPlaceholders } from './content';
import { fillShared } from './shared';

const activity = loadActivity();
const fractions = projectFractions(activity, projects.map((p) => p.date));
const coarse = window.matchMedia('(pointer: coarse)').matches;
const flatMode = prefersReducedMotion() || (coarse && window.innerWidth < 820);

function fillPage() {
  fillShared();
  document.querySelector('[data-name]')!.textContent = person.name;
  document.querySelector('[data-statement]')!.textContent = person.statement;
  document.querySelector('[data-first-repo]')!.textContent = person.firstRepo.name
    ? `It starts with ${person.firstRepo.name}, ${person.firstRepo.date}.` : '';
  document.querySelector('[data-total]')!.textContent =
    `${activity.total.toLocaleString('en')} contributions from ${formatDay(activity.from)} to ${formatDay(activity.to)}.`;

  document.querySelector('[data-work]')!.innerHTML = projects.map((p, i) => `
    <li class="work__item" style="--accent-p:${p.accent}">
      <a href="./project.html?p=${p.slug}" class="work__link" data-cursor>
        <span class="work__thumb" aria-hidden="true">${coverSvg(p, { index: i, label: false })}</span>
        <span class="work__index">${String(i + 1).padStart(2, '0')}</span>
        <span class="work__title">${p.title}</span>
        <span class="work__summary">${p.summary}</span>
        <span class="work__year">${p.year}</span>
      </a>
    </li>`).join('');

  const about = document.querySelector('[data-bio]')!;
  about.innerHTML = person.bio.map((b) => `<p>${b}</p>`).join('');
  document.querySelector('[data-tools]')!.innerHTML = person.tools.map((t) => `<li>${t}</li>`).join('');
  const photo = document.querySelector<HTMLElement>('[data-photo]')!;
  photo.innerHTML = person.photo.src
    ? `<img src="${person.photo.src}" alt="${person.photo.alt}" width="600" height="750" loading="lazy">`
    : `<span class="about__mark" aria-hidden="true"><span>${person.name.split(' ').map((w) => w[0]).join('')}</span><i>26.85° N · 80.95° E</i></span>`;

  if (activity.sample && import.meta.env.DEV) {
    const badge = document.createElement('p');
    badge.className = 'sample-badge';
    badge.textContent = 'Sample data. Run npm run data to draw your real history.';
    document.body.append(badge);
  }
  document.documentElement.classList.toggle('is-flat', flatMode);
}

async function boot() {
  fillPage();
  reportPlaceholders();
  let cursor: Cursor | null = null;

  if (flatMode) {
    renderMap(document.querySelector('[data-map]')!, activity, projects, fractions);
    await runLoader(activity.total, Promise.resolve());
  } else {
    const ready = buildFlight(activity).catch((err) => {
      console.warn('3D could not start, showing the flat map instead.', err);
      document.documentElement.classList.add('is-flat');
      renderMap(document.querySelector('[data-map]')!, activity, projects, fractions);
      return null;
    });
    await runLoader(activity.total, ready);
    const flight = await ready;
    initSmoothScroll();
    cursor = createCursor();
    flight?.start(cursor);
  }

  if (flatMode) document.querySelector('[data-name]')?.removeAttribute('data-split');
  if (document.documentElement.classList.contains('is-flat')) playFlatOpening();
  revealHeadings();
  initWorkPreview(projects);
  revealPanels();
  if (!cursor && !flatMode) cursor = createCursor();
  maybeShowFps();
  ScrollTrigger.refresh();
}

interface Flight { start(cursor: Cursor | null): void }

/** Without 3D: contour rings drift behind the name and the map draws itself in. */
function playFlatOpening() {
  const host = document.querySelector<HTMLElement>('.opening')!;
  const bg = document.createElement('div');
  bg.className = 'opening__contours';
  bg.setAttribute('aria-hidden', 'true');
  bg.innerHTML = coverSvg({ ...projects[1], slug: 'atlas-opening', accent: '#f2b36b' }, { index: 0, label: false });
  host.prepend(bg);
  if (prefersReducedMotion()) return;
  const name = document.querySelector<HTMLElement>('[data-name]')!;
  delete name.dataset.split;
  const split = SplitText.create(name, { type: 'chars', mask: 'chars' });
  gsap.timeline({ delay: 0.4 })
    .from(split.chars, { yPercent: 115, rotate: 6, duration: 1.4, ease: 'expo.out', stagger: 0.035 }, 0)
    .from('.opening__statement, .opening__meta, .eyebrow', { autoAlpha: 0, y: 24, duration: 1.2, ease: 'expo.out', stagger: 0.1 }, 0.4)
    .from('.opening__contours path', { autoAlpha: 0, scale: 0.85, transformOrigin: '55% 52%', duration: 2.4, ease: 'expo.out', stagger: 0.04 }, 0);
  gsap.to('.opening__contours svg', { yPercent: 18, scale: 1.12, ease: 'none',
    scrollTrigger: { trigger: host, start: 'top top', end: 'bottom top', scrub: true } });
  gsap.from('.map__canvas svg', { clipPath: 'inset(0 100% 0 0)', duration: 2.4, ease: 'expo.inOut',
    scrollTrigger: { trigger: '.map', start: 'top 80%', once: true } });
  gsap.from('.map__peak', { autoAlpha: 0, y: 20, duration: 1, ease: 'expo.out', stagger: 0.1, delay: 1,
    scrollTrigger: { trigger: '.map', start: 'top 80%', once: true } });
}

/** Name rises letter by letter, then the statement and the survey frame settle in. */
function playOpening() {
  if (prefersReducedMotion()) return;
  const name = document.querySelector<HTMLElement>('[data-name]')!;
  delete name.dataset.split;
  const split = SplitText.create(name, { type: 'chars', mask: 'chars' });
  gsap.timeline({ delay: 0.9 })
    .from(split.chars, { yPercent: 115, rotate: 6, duration: 1.4, ease: 'expo.out', stagger: 0.035 }, 0)
    .from('.opening__statement, .opening__meta, .opening__hint', { autoAlpha: 0, y: 24, duration: 1.2, ease: 'expo.out', stagger: 0.12 }, 0.5)
    .from('.frame > *', { autoAlpha: 0, duration: 1.4, ease: 'power2.out', stagger: 0.05 }, 0.3);
}

async function buildFlight(activity: Activity): Promise<Flight> {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-stage]')!;
  const stage: Stage = await createStage(canvas);
  const { scene, camera } = stage;

  // Dawn: a low warm sun ahead, cool light from the sky, haze that matches the horizon.
  scene.add(createSky());
  scene.fog = new THREE.Fog(palette.fog, 9, 58);
  scene.add(new THREE.HemisphereLight('#7f8fc4', '#2a1d22', 0.7));
  const sun = new THREE.DirectionalLight(palette.sun, 2.6);
  sun.position.set(sunDirection.x * 20, 6, sunDirection.z * 20);
  scene.add(sun);
  const { pipeline, bloomStrength } = createPipeline(stage.renderer, scene, camera);
  stage.setRender(() => pipeline.render());

  const terrain: Terrain = createTerrain(activity, fractions);
  scene.add(terrain.mesh);

  // The first repository: one glowing point on the plain where the flight begins.
  const seed = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), new THREE.MeshBasicNodeMaterial({ color: '#ffe3a6' }));
  seed.position.set(0, 0.35, terrain.startZ - 3);
  const glow = new THREE.PointLight('#ffcf7a', 3, 6, 1.6);
  glow.position.copy(seed.position).add(new THREE.Vector3(0, 0.3, 0));
  scene.add(seed, glow);

  // Peak markers: a thin mast with a light on top. HTML labels sit on them.
  const mastGeo = new THREE.CylinderGeometry(0.015, 0.015, 1.6, 6);
  mastGeo.translate(0, 0.8, 0);
  const mastMat = new THREE.MeshBasicNodeMaterial({ color: '#e9e6df' });
  const beaconMat = new THREE.MeshBasicNodeMaterial({ color: '#ffd27a' });
  const markers = terrain.peaks.map((p) => {
    const g = new THREE.Group();
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), beaconMat);
    beacon.position.y = 1.6;
    g.add(new THREE.Mesh(mastGeo, mastMat), beacon);
    g.position.set(p.x, p.top, p.z);
    scene.add(g);
    return g;
  });

  const labelHost = document.querySelector<HTMLElement>('[data-labels]')!;
  const labels = projects.map((p, i) => {
    const a = document.createElement('a');
    a.className = 'peak-label';
    a.href = `./project.html?p=${p.slug}`;
    a.dataset.cursor = '';
    a.innerHTML = `<span class="peak-label__index">${String(i + 1).padStart(2, '0')}</span><span class="peak-label__title">${p.title}</span><span class="peak-label__summary">${p.summary}</span>`;
    labelHost.append(a);
    return a;
  });

  const startZ = terrain.startZ + 2;
  const endZ = terrain.endZ + 10;
  const cam = { z: startZ, y: 4.6, look: 9 };
  // Intro: the camera starts high above the plain and glides down to the opening view.
  const intro = { lift: 16, tilt: 9 };
  camera.position.set(0, cam.y, cam.z);

  return {
    start(cursor) {
      const readout = document.querySelector<HTMLElement>('[data-readout]')!;
      const rDate = readout.querySelector<HTMLElement>('[data-readout-date]')!;
      const rCount = readout.querySelector<HTMLElement>('[data-readout-count]')!;
      let diving = false;
      let velocity = 0;

      gsap.timeline({ delay: 0.1 })
        .to(intro, { lift: 0, tilt: 0, duration: 3.2, ease: 'expo.inOut' }, 0)
        .fromTo(bloomStrength, { value: 2.2 }, { value: 1, duration: 3, ease: 'power2.out' }, 0);
      playOpening();

      // Once the solid sections cover the screen, hide the instruments and stop drawing.
      ScrollTrigger.create({
        trigger: '#about', start: 'top top', end: 'max',
        onToggle: (self) => { stage.setPaused(self.isActive); },
      });
      ScrollTrigger.create({
        trigger: '#work', start: 'top 60%', end: 'max',
        onToggle: (self) => document.documentElement.classList.toggle('past-flight', self.isActive),
      });

      gsap.to(cam, {
        z: endZ, ease: 'none',
        scrollTrigger: {
          trigger: '[data-flight]', start: 'top top', end: 'bottom bottom', scrub: 0.6,
          onToggle: (self) => readout.classList.toggle('is-on', self.isActive),
          onUpdate: (self) => { velocity = self.getVelocity(); },
        },
      });
      // Settle a little lower as you leave the opening; stays above the highest ridge (about 3.2).
      gsap.fromTo(cam, { y: 4.6 }, {
        y: 4.0, ease: 'sine.inOut',
        scrollTrigger: { trigger: '[data-flight]', start: 'top bottom', end: 'top top', scrub: true },
      });

      const tmp = new THREE.Vector3();
      const hover = new Set<number>();
      labels.forEach((el, i) => {
        const up = () => { hover.add(i); gsap.to(markers[i].position, { y: terrain.peaks[i].top + 0.6, duration: 0.6, ease: 'expo.out' }); };
        const down = () => { hover.delete(i); gsap.to(markers[i].position, { y: terrain.peaks[i].top, duration: 0.8, ease: 'expo.out' }); };
        el.addEventListener('pointerenter', up); el.addEventListener('focus', up);
        el.addEventListener('pointerleave', down); el.addEventListener('blur', down);
        el.addEventListener('click', (e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
          e.preventDefault();
          dive(i, el.href, el.querySelector<HTMLElement>('.peak-label__title')!);
        });
      });

      function dive(i: number, href: string, title: HTMLElement) {
        diving = true;
        const p = terrain.peaks[i];
        title.style.viewTransitionName = 'project-title';
        gsap.timeline({ onComplete: () => { location.href = href; } })
          .to(camera.position, { x: p.x * 0.7, y: p.top + 1.4, z: p.z + 2.2, duration: 1.1, ease: 'power3.inOut' }, 0)
          .to('.peak-label', { autoAlpha: 0, duration: 0.3 }, 0)
          .to(canvas, { opacity: 0.0, duration: 0.35 }, 0.85);
      }
      // Coming back from a case study, show the landscape again.
      window.addEventListener('pageshow', () => { diving = false; gsap.set(canvas, { opacity: 1 }); gsap.set('.peak-label', { clearProps: 'all' }); });

      // Pointer elevation for the compass cursor.
      const ray = new THREE.Raycaster();
      const ndc = new THREE.Vector2(9, 9);
      window.addEventListener('pointermove', (e) => {
        ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      }, { passive: true });

      let lastDay = -2, frame = 0, bank = 0;
      const fmt = new Intl.NumberFormat('en');
      stage.onFrame((_dt, t) => {
        if (!diving) {
          // Drift toward whichever peak is coming up, and bank gently into the turn.
          let drift = 0;
          for (const p of terrain.peaks) drift += p.x * 0.42 * Math.exp(-(((cam.z - 9 - p.z) / 9) ** 2));
          bank += (drift - bank) * Math.min(1, _dt * 1.5);
          velocity *= 0.92;
          const speed = Math.min(1, Math.abs(velocity) / 2500);
          camera.fov += (45 + speed * 9 - camera.fov) * Math.min(1, _dt * 3);
          camera.updateProjectionMatrix();
          camera.position.set(bank + Math.sin(t * 0.15) * 0.2, cam.y + intro.lift + Math.sin(t * 0.4) * 0.04, cam.z + intro.lift * 0.6);
          camera.lookAt(bank * 1.6, 0.6 - intro.tilt * 0.4, cam.z - cam.look);
          camera.rotateZ((drift - bank) * -0.08);
          terrain.focusZ.value = cam.z - 6;
        }
        glow.intensity = 2.6 + Math.sin(t * 2) * 0.6;

        // Readout: the day on the ground just ahead of the camera.
        const progress = Math.min(1, Math.max(0, (terrain.startZ - (cam.z - 6)) / terrain.length));
        const day = Math.min(activity.days.length - 1, Math.floor(progress * activity.days.length));
        if (day !== lastDay) {
          lastDay = day;
          const d = activity.days[day];
          rDate.textContent = formatDay(d.date);
          rCount.textContent = `${fmt.format(d.count)} ${d.count === 1 ? 'contribution' : 'contributions'}`;
        }

        // Labels follow their peaks; hidden behind the camera or far away.
        labels.forEach((el, i) => {
          const m = markers[i];
          tmp.set(m.position.x, m.position.y + 1.75, m.position.z).project(camera);
          const dist = cam.z - m.position.z;
          const visible = tmp.z < 1 && dist > 1 && dist < 30 && !diving;
          el.classList.toggle('is-visible', visible);
          if (visible) {
            el.style.transform = `translate3d(${((tmp.x + 1) / 2) * innerWidth}px, ${((1 - tmp.y) / 2) * innerHeight}px, 0)`;
            el.style.opacity = String(Math.min(1, (30 - dist) / 8, (dist - 1) / 2));
          }
        });

        // Elevation under the pointer, a few times a second.
        if (cursor && ++frame % 6 === 0 && readout.classList.contains('is-on')) {
          ray.setFromCamera(ndc, camera);
          const hit = ray.intersectObject(terrain.mesh, false)[0];
          const i = hit ? terrain.dayAt(hit.point.x, hit.point.z) : -1;
          cursor.setLabel(i >= 0 && !hover.size ? `${fmt.format(activity.days[i].count)} · ${formatDay(activity.days[i].date)}` : '');
        } else if (cursor && !readout.classList.contains('is-on') && frame % 6 === 0) {
          cursor.setLabel('');
        }
      });

      document.documentElement.dataset.backend = stage.backend;
    },
  };
}

/** Work rows, the photo and contact links ease in once as they scroll into view. */
function revealPanels() {
  if (prefersReducedMotion()) return;
  gsap.utils.toArray<HTMLElement>('.work__item').forEach((el, i) => {
    gsap.from(el, { autoAlpha: 0, y: 30, duration: 1, ease: 'expo.out', delay: (i % 4) * 0.06,
      scrollTrigger: { trigger: el, start: 'top 90%', once: true } });
  });
  gsap.from('.about__photo', { clipPath: 'inset(100% 0 0 0)', duration: 1.6, ease: 'expo.inOut',
    scrollTrigger: { trigger: '.about', start: 'top 70%', once: true } });
  gsap.from('.contact__list li', { autoAlpha: 0, y: 40, duration: 1.1, ease: 'expo.out', stagger: 0.08,
    scrollTrigger: { trigger: '.contact', start: 'top 80%', once: true } });
}

boot().catch((err) => {
  console.error(err);
  document.querySelector('[data-loader]')?.classList.add('is-done');
});
