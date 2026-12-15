/**
 * The floating cover in the work list, drawn with WebGL: it bends and splits
 * its colours with the pointer's speed, and one cover melts into the next
 * when you move between projects. On phones the same canvas moves to the cover
 * in the middle of the screen and bends with scrolling and swipes instead.
 * Anything that fails leaves the plain covers in place.
 */
export interface CoverFx {
  show(i: number): void;
  push(dx: number, dy: number): void;
  /** Move the one canvas into another frame (phones: the cover in the middle of the screen). */
  moveTo(host: HTMLElement): void;
  /** A quick press: the cover dips in under the finger and springs back. */
  press(x: number, y: number): void;
}

const VERT = `attribute vec2 p; varying vec2 vUv; void main(){ vUv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
const FRAG = `precision mediump float;
uniform sampler2D uA; uniform sampler2D uB;
uniform float uMix; uniform float uTime; uniform float uAspect; uniform vec2 uVel;
uniform vec3 uPress;
varying vec2 vUv;
vec2 fit(vec2 uv){ float r = uAspect / 1.6; return r < 1.0 ? vec2((uv.x - 0.5) * r + 0.5, uv.y) : vec2(uv.x, (uv.y - 0.5) / r + 0.5); }
vec3 split(sampler2D t, vec2 uv, vec2 s){ return vec3(texture2D(t, fit(uv + s)).r, texture2D(t, fit(uv)).g, texture2D(t, fit(uv - s)).b); }
void main(){
  vec2 uv = vUv;
  // Bend: the middle of the cover lags behind the pointer.
  float bulge = sin(uv.x * 3.1416) * sin(uv.y * 3.1416);
  uv -= uVel * 0.35 * bulge;
  // Press: a ring that pulls the picture toward the finger and spreads out.
  vec2 d = (vUv - uPress.xy) * vec2(uAspect, 1.0);
  float dist = length(d);
  float ring = exp(-pow((dist - uPress.z * 1.4) * 9.0, 2.0)) * (1.0 - uPress.z);
  uv -= normalize(d + 1e-4) * ring * 0.05 / vec2(uAspect, 1.0);
  // Melt from one cover to the next along a wavy edge.
  float e = 1.0 - vUv.y + 0.08 * sin(vUv.x * 9.0 + uTime * 2.0);
  float t = smoothstep(e - 0.15, e + 0.15, uMix * 1.5 - 0.25);
  float wob = 0.02 * sin(uv.y * 12.0 - uTime * 5.0) * sin(3.1416 * uMix);
  vec2 s = uVel * 0.06;
  vec3 a = split(uA, uv + vec2(wob, -uMix * 0.08), s);
  vec3 b = split(uB, uv + vec2(-wob, (1.0 - uMix) * 0.08), s);
  gl_FragColor = vec4(mix(a, b, t), 1.0);
}`;

/** Draw one cover into a 1024 x 640 canvas: SVG markup, or the address of a picture (cropped to fill). */
async function raster(src: string): Promise<HTMLCanvasElement> {
  const img = new Image();
  const svg = src.trimStart().startsWith('<');
  img.src = svg
    ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(src.replace('<svg ', '<svg width="1600" height="1000" '))}`
    : src;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 640;
  const iw = img.naturalWidth || 1600, ih = img.naturalHeight || 1000;
  const s = Math.max(c.width / iw, c.height / ih);
  const w = iw * s, h = ih * s;
  c.getContext('2d')!.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h);
  return c;
}

export async function createCoverFx(host: HTMLElement, svgs: string[], gsap: typeof import('gsap').gsap): Promise<CoverFx | null> {
  const canvas = document.createElement('canvas');
  canvas.className = 'float__gl';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false, alpha: false });
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    return s;
  };
  let prog: WebGLProgram;
  let images: HTMLCanvasElement[];
  try {
    prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    images = await Promise.all(svgs.map(raster));
  } catch { return null; }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const textures = images.map((img) => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  });
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const uA = u('uA'), uB = u('uB'), uMix = u('uMix'), uTime = u('uTime'), uAspect = u('uAspect'), uVel = u('uVel'), uPress = u('uPress');
  gl.uniform1i(uA, 0); gl.uniform1i(uB, 1);

  host.prepend(canvas);
  host.classList.add('has-gl');
  let dirty = true;
  const size = () => {
    const r = host.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(2, Math.round(r.width * dpr));
    canvas.height = Math.max(2, Math.round(r.height * dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(uAspect, r.width / Math.max(1, r.height));
    dirty = true;
  };
  size();
  const ro = new ResizeObserver(size);
  ro.observe(host);

  let a = 0, b = 0;
  const state = { mix: 1 };
  const vel = { x: 0, y: 0 };
  const tap = { x: 0.5, y: 0.5, t: 1 };
  const bind = () => {
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, textures[a]);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, textures[b]);
  };
  bind();
  gsap.ticker.add((time) => {
    if (getComputedStyle(host).visibility === 'hidden') return;
    // Nothing moving: the last frame is still right, so skip the draw.
    const idle = Math.abs(vel.x) + Math.abs(vel.y) < 0.0005 && state.mix >= 1 && tap.t >= 1;
    if (idle && !dirty) return;
    dirty = !idle;
    vel.x *= 0.88; vel.y *= 0.88;
    gl.uniform3f(uPress, tap.x, tap.y, tap.t);
    gl.uniform1f(uMix, state.mix);
    gl.uniform1f(uTime, time);
    gl.uniform2f(uVel, vel.x, vel.y);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  });

  return {
    show(i: number) {
      if (i === b) return;
      const visible = getComputedStyle(host).visibility !== 'hidden' && Number(getComputedStyle(host).opacity) > 0.2;
      gsap.killTweensOf(state);
      if (!visible) { a = i; b = i; state.mix = 1; bind(); return; }
      a = b; b = i; state.mix = 0; bind();
      gsap.to(state, { mix: 1, duration: 0.9, ease: 'power3.out' });
    },
    moveTo(next: HTMLElement) {
      if (next === host) return;
      host.classList.remove('has-gl');
      ro.unobserve(host);
      host = next;
      host.prepend(canvas);
      host.classList.add('has-gl');
      ro.observe(host);
      size();
    },
    press(x: number, y: number) {
      const r = host.getBoundingClientRect();
      tap.x = (x - r.left) / Math.max(1, r.width);
      tap.y = 1 - (y - r.top) / Math.max(1, r.height);
      gsap.killTweensOf(tap);
      gsap.fromTo(tap, { t: 0 }, { t: 1, duration: 1.1, ease: 'power2.out' });
    },
    push(dx: number, dy: number) {
      const r = host.getBoundingClientRect();
      vel.x = Math.max(-0.6, Math.min(0.6, vel.x + dx / Math.max(1, r.width) * 0.5));
      vel.y = Math.max(-0.6, Math.min(0.6, vel.y - dy / Math.max(1, r.height) * 0.5));
    },
  };
}
