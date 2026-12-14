/**
 * Makes the island's state visible, so a visitor (or Md testing on a phone)
 * can tell which build they are seeing and why the 3D island is off.
 */
export const BUILD = __BUILD__;
const params = new URLSearchParams(location.search);
export const debugOn = params.has('debug');
/** ?island starts the island even when the device asks for reduced motion. */
export const forceIsland = params.has('island');

const log: string[] = [];
export function note(line: string): void {
  log.push(line);
  renderDebug();
}

export function describeError(err: unknown): string {
  if (err instanceof Error) {
    // three.js reports a missing WebGL context as a null read inside its WebGL backend.
    if (/getSupportedExtensions|getContext|WebGL/i.test(err.message)) return 'this browser has no WebGL 2 (3D graphics), or it is turned off';
    return `${err.name}: ${err.message}`.slice(0, 220);
  }
  return String(err).slice(0, 220);
}

/** A quiet bar at the foot of the plain page saying the island is off, and why. */
export function showIslandOff(reason: string, opts: { retry?: string } = {}): void {
  note(`island off: ${reason}`);
  if (document.querySelector('.island-off')) return;
  const bar = document.createElement('p');
  bar.className = 'island-off';
  bar.setAttribute('role', 'status');
  bar.innerHTML = `<span>The 3D island is off on this device, so this is the plain version.</span> <span class="island-off__why"></span>`;
  bar.querySelector('.island-off__why')!.textContent = `Reason: ${reason}. Build ${BUILD}.`;
  if (opts.retry) {
    const a = document.createElement('a');
    a.href = opts.retry; a.textContent = 'Start the island anyway';
    bar.append(' ', a);
  }
  document.body.append(bar);
}

let panel: HTMLElement | null = null;
export function renderDebug(extra: Record<string, string> = {}): void {
  if (!debugOn) return;
  Object.assign(info, extra);
  if (!panel) {
    panel = document.createElement('pre');
    panel.className = 'debug-panel';
    document.body.append(panel);
  }
  panel.textContent = [
    ...Object.entries(info).map(([k, v]) => `${k}: ${v}`),
    ...log.map((l) => `· ${l}`),
  ].join('\n');
}
const info: Record<string, string> = {
  build: BUILD,
  webgpu: 'gpu' in navigator ? 'available' : 'not available',
  reducedMotion: String(window.matchMedia('(prefers-reduced-motion: reduce)').matches),
  screen: `${innerWidth}×${innerHeight} @${devicePixelRatio}`,
  agent: navigator.userAgent,
};
