/**
 * The island's sound, made in the browser with no audio files: wind over the
 * sea, a hum from the craft that rises with speed, and a soft chime when you
 * reach a landmark. It only starts after a tap or key press, as browsers
 * require, and remembers whether the visitor turned it off.
 */
const KEY = 'atlas:sound';

export interface Sound {
  /** Call from a tap or key press; starts audio if the visitor wants it. */
  wake(): void;
  toggle(): boolean;
  readonly on: boolean;
  /** speed 0..1, boost 0..1, throttle 0..1, height above the sea 0..1 */
  update(speed: number, boost: number, throttle: number): void;
  chime(pitch?: number): void;
  /** A knock, from 0 (light) to 1 (hard). */
  thud(strength: number): void;
  /** A short rush of air, for a hop. */
  whoosh(): void;
  /** A friendly two-note horn. */
  horn(): void;
  onChange(fn: (on: boolean) => void): void;
}

export function createSound(): Sound {
  let wanted = localStorage.getItem(KEY) !== 'off';
  let ctx: AudioContext | null = null;
  let master: GainNode, engineGain: GainNode, engineFilter: BiquadFilterNode, windGain: GainNode, windFilter: BiquadFilterNode;
  let oscA: OscillatorNode, oscB: OscillatorNode;
  let noiseBuf: AudioBuffer;
  let lastThud = 0;
  const fns: ((on: boolean) => void)[] = [];

  function build() {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);

    // Wind: two seconds of looping noise through a slowly moving band.
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) { last = last * 0.97 + (Math.random() * 2 - 1) * 0.03; data[i] = last * 6; }
    noiseBuf = buf;
    const noise = ctx.createBufferSource();
    noise.buffer = buf; noise.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 500; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0.16;
    noise.connect(windFilter).connect(windGain).connect(master);
    noise.start();

    // Engine: a low saw and a sine a fifth up, softened by a low-pass.
    oscA = ctx.createOscillator(); oscA.type = 'sawtooth'; oscA.frequency.value = 55;
    oscB = ctx.createOscillator(); oscB.type = 'sine'; oscB.frequency.value = 82;
    engineFilter = ctx.createBiquadFilter(); engineFilter.type = 'lowpass'; engineFilter.frequency.value = 300; engineFilter.Q.value = 2;
    engineGain = ctx.createGain(); engineGain.gain.value = 0.02;
    const bGain = ctx.createGain(); bGain.gain.value = 0.6;
    oscA.connect(engineFilter); oscB.connect(bGain).connect(engineFilter);
    engineFilter.connect(engineGain).connect(master);
    oscA.start(); oscB.start();
  }

  function apply() {
    if (!ctx) return;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(wanted ? 0.8 : 0, now, 0.4);
    if (wanted && ctx.state !== 'running') void ctx.resume();
  }

  const sound: Sound = {
    get on() { return wanted; },
    wake() {
      if (!wanted) return;
      if (!ctx) build();
      apply();
    },
    toggle() {
      wanted = !wanted;
      localStorage.setItem(KEY, wanted ? 'on' : 'off');
      if (wanted && !ctx) build();
      apply();
      fns.forEach((f) => f(wanted));
      return wanted;
    },
    update(speed, boost, throttle) {
      if (!ctx || !wanted) return;
      const now = ctx.currentTime;
      const s = Math.max(0, Math.min(1, speed));
      oscA.frequency.setTargetAtTime(48 + s * 60 + boost * 30, now, 0.15);
      oscB.frequency.setTargetAtTime((48 + s * 60 + boost * 30) * 1.5, now, 0.15);
      engineFilter.frequency.setTargetAtTime(220 + s * 900 + boost * 900, now, 0.2);
      engineGain.gain.setTargetAtTime(0.025 + throttle * 0.05 + boost * 0.05, now, 0.2);
      windFilter.frequency.setTargetAtTime(380 + s * 900, now, 0.5);
      windGain.gain.setTargetAtTime(0.12 + s * 0.22 + boost * 0.12, now, 0.4);
    },
    chime(pitch = 1) {
      if (!ctx || !wanted) return;
      const now = ctx.currentTime;
      [1, 1.5, 2.01].forEach((h, i) => {
        const o = ctx!.createOscillator(), g = ctx!.createGain();
        o.type = 'sine'; o.frequency.value = 523.25 * pitch * h;
        g.gain.setValueAtTime(0, now + i * 0.07);
        g.gain.linearRampToValueAtTime(0.09 / (i + 1), now + i * 0.07 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.07 + 1.6);
        o.connect(g).connect(master);
        o.start(now + i * 0.07); o.stop(now + i * 0.07 + 1.7);
      });
    },
    thud(strength) {
      if (!ctx || !wanted || ctx.currentTime - lastThud < 0.08) return;
      lastThud = ctx.currentTime;
      const now = ctx.currentTime;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(140 + strength * 60, now);
      o.frequency.exponentialRampToValueAtTime(45, now + 0.18);
      g.gain.setValueAtTime(0.25 * Math.min(1, 0.3 + strength), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
      o.connect(g).connect(master);
      o.start(now); o.stop(now + 0.3);
    },
    whoosh() {
      if (!ctx || !wanted) return;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
      f.frequency.setValueAtTime(400, now); f.frequency.exponentialRampToValueAtTime(1800, now + 0.25);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.5, now + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
      src.connect(f).connect(g).connect(master);
      src.start(now); src.stop(now + 0.45);
    },
    horn() {
      if (!ctx || !wanted) return;
      const now = ctx.currentTime;
      [[392, 0], [494, 0.16]].forEach(([f, d]) => {
        const o = ctx!.createOscillator(), g = ctx!.createGain(), lp = ctx!.createBiquadFilter();
        o.type = 'square'; o.frequency.value = f;
        lp.type = 'lowpass'; lp.frequency.value = 1400;
        g.gain.setValueAtTime(0.0001, now + d); g.gain.exponentialRampToValueAtTime(0.12, now + d + 0.02);
        g.gain.setValueAtTime(0.12, now + d + 0.14); g.gain.exponentialRampToValueAtTime(0.0001, now + d + 0.22);
        o.connect(lp).connect(g).connect(master);
        o.start(now + d); o.stop(now + d + 0.25);
      });
    },
    onChange(fn) { fns.push(fn); },
  };
  // Browsers pause audio when the tab is hidden; quiet it ourselves too.
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) void ctx.suspend(); else if (wanted) void ctx.resume();
  });
  return sound;
}
