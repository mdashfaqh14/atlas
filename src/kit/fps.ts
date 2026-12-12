/** Frame-rate readout for phone testing. Shown only with ?fps in the address. */
export function maybeShowFps(): void {
  if (!new URLSearchParams(location.search).has('fps')) return;
  const el = document.createElement('output');
  el.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:99;font:12px/1 monospace;padding:4px 6px;background:#000c;color:#0f0';
  document.body.append(el);
  let frames = 0, last = performance.now(), worst = Infinity;
  const tick = (now: number) => {
    frames++;
    if (now - last >= 1000) {
      const fps = Math.round((frames * 1000) / (now - last));
      worst = Math.min(worst, fps);
      el.textContent = `${fps} fps · low ${worst}`;
      frames = 0; last = now;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
