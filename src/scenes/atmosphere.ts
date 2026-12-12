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
 * Post-processing: bloom so the contour lines and beacons glow, fine film grain,
 * and a vignette that frames the view like an old survey photograph.
 */
export function createPipeline(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.Camera) {
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  const sceneColor = scenePass.getTextureNode('output');
  const glow = bloom(sceneColor, 0.7, 0.45, 0.62);
  const strength = uniform(1);
  const vignette = smoothstep(float(0.95), float(0.25), length(uv().sub(0.5)).mul(1.15));
  const graded = sceneColor.add(glow.mul(strength)).mul(mix(float(0.55), float(1), vignette));
  pipeline.outputNode = film(graded, float(0.16));
  return { pipeline, bloomStrength: strength };
}
