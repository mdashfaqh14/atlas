import * as THREE from 'three/webgpu';
import {
  color, mix, normalize, positionWorld, cameraPosition, smoothstep, pow, max, dot, vec3, float,
  pass, uv, length, uniform,
} from 'three/tsl';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { film } from 'three/examples/jsm/tsl/display/FilmNode.js';

/** Dawn palette shared by the sky, the fog and the terrain. */
export const palette = {
  zenith: '#0b0e1c',
  mid: '#231f3a',
  horizon: '#c9825c',
  sun: '#ffd29a',
  fog: '#3b2b3c',
};

export const sunDirection = new THREE.Vector3(-0.35, 0.12, -1).normalize();

/** A sky dome: deep blue overhead, warm at the horizon, a soft sun glow low ahead. */
export function createSky(): THREE.Mesh {
  const dir = normalize(positionWorld.sub(cameraPosition));
  const up = max(dir.y, float(0));
  const base = mix(color(palette.horizon), color(palette.mid), smoothstep(0, 0.18, up));
  const sky = mix(base, color(palette.zenith), smoothstep(0.18, 0.7, up));
  const sunAmount = pow(max(dot(dir, vec3(sunDirection.x, sunDirection.y, sunDirection.z)), 0), 48);
  const halo = pow(max(dot(dir, vec3(sunDirection.x, sunDirection.y, sunDirection.z)), 0), 6).mul(0.35);
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false, depthWrite: false });
  mat.colorNode = sky.add(color(palette.sun).mul(sunAmount.mul(2.2).add(halo)));
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), mat);
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * The same dawn sky as a small panorama, so shiny surfaces (the craft, the
 * sea, the lighthouse glass) reflect the sky they sit under. Built in code at
 * 128 by 64, half-float, so it costs nothing to download.
 */
export function createEnvironment(): THREE.DataTexture {
  const W = 128, H = 64;
  const data = new Uint16Array(W * H * 4);
  const zen = new THREE.Color(palette.zenith), mid = new THREE.Color(palette.mid), hor = new THREE.Color(palette.horizon);
  const sunC = new THREE.Color(palette.sun), ground = new THREE.Color('#120e18');
  const c = new THREE.Color(), d = new THREE.Vector3();
  const ss = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let j = 0; j < H; j++) {
    const elev = ((j + 0.5) / H - 0.5) * Math.PI;
    for (let i = 0; i < W; i++) {
      const a = ((i + 0.5) / W - 0.5) * Math.PI * 2;
      d.set(Math.cos(a) * Math.cos(elev), Math.sin(elev), Math.sin(a) * Math.cos(elev));
      const up = Math.max(d.y, 0);
      c.copy(hor).lerp(mid, ss(0, 0.18, up)).lerp(zen, ss(0.18, 0.7, up));
      if (d.y < 0) c.lerp(ground, ss(0, 0.25, -d.y));
      const sd = Math.max(d.dot(sunDirection), 0);
      c.add(sunC.clone().multiplyScalar(Math.pow(sd, 48) * 6 + Math.pow(sd, 6) * 0.45));
      const k = (j * W + i) * 4;
      data[k] = THREE.DataUtils.toHalfFloat(c.r); data[k + 1] = THREE.DataUtils.toHalfFloat(c.g);
      data[k + 2] = THREE.DataUtils.toHalfFloat(c.b); data[k + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Post-processing: bloom so the contour lines and beacons glow, fine film grain,
 * and a vignette that frames the view like an old survey photograph.
 */
export function createPipeline(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.Camera) {
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  const sceneColor = scenePass.getTextureNode('output');
  const glow = bloom(sceneColor, 0.55, 0.4, 0.7);
  const strength = uniform(1);
  const vignette = smoothstep(float(0.95), float(0.25), length(uv().sub(0.5)).mul(1.15));
  const graded = sceneColor.add(glow.mul(strength)).mul(mix(float(0.55), float(1), vignette));
  pipeline.outputNode = film(graded, float(0.16));
  return { pipeline, bloomStrength: strength };
}
