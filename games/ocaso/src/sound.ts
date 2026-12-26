// Sonidos sintetizados, sin archivos. Provisionales hasta la fase 4.
let ctx: AudioContext | null = null;
let noise: AudioBuffer;
let out: GainNode;
let volume = 0.5;

/** El navegador solo deja sonar después de un gesto: llámalo al pulsar un botón. */
export function wake() {
  if (!ctx) {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = volume;
    out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  void ctx.resume();
}
export function mute(on: boolean) {
  volume = on ? 0 : 0.5;
  if (ctx) out.gain.value = volume;
}

function hiss(from: number, to: number, dur: number, gain: number, q = 1) {
  const s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), g = ctx!.createGain(), t = ctx!.currentTime;
  s.buffer = noise;
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random() * 0.5, dur);
}
function tone(from: number, to: number, dur: number, gain: number, type: OscillatorType = 'sine', delay = 0) {
  const o = ctx!.createOscillator(), g = ctx!.createGain(), t = ctx!.currentTime + delay;
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur);
}
const bank = {
  swing: () => hiss(900, 2600, 0.13, 0.35),
  bow: () => { tone(320, 120, 0.09, 0.3, 'triangle'); hiss(3000, 1200, 0.1, 0.2); },
  hit: () => { tone(190, 60, 0.12, 0.6); hiss(1500, 400, 0.09, 0.5); },
  guard: () => { tone(420, 210, 0.14, 0.45, 'triangle'); tone(1450, 1250, 0.18, 0.12, 'square'); hiss(2600, 900, 0.1, 0.5); },
  parry: () => { tone(1980, 1900, 0.5, 0.18, 'triangle'); tone(2960, 2900, 0.4, 0.1, 'sine'); hiss(6000, 3800, 0.09, 0.4, 3); },
  cast: () => { tone(420, 980, 0.14, 0.16, 'sine'); tone(630, 1470, 0.16, 0.08, 'triangle'); hiss(2400, 5200, 0.14, 0.14, 2); },
  blast: () => { tone(300, 70, 0.22, 0.5); tone(1200, 500, 0.16, 0.1, 'triangle'); hiss(1800, 300, 0.2, 0.45); },
  slam: () => { tone(95, 32, 0.4, 1); hiss(700, 120, 0.35, 0.8); },
  heavy: () => { tone(130, 38, 0.24, 0.9); hiss(1100, 220, 0.16, 0.7); hiss(3800, 1800, 0.06, 0.3); },
  block: () => { tone(1250, 1100, 0.16, 0.16, 'square'); hiss(4200, 3000, 0.08, 0.3, 4); },
  die: () => { tone(240, 45, 0.32, 0.45, 'sawtooth'); hiss(800, 150, 0.3, 0.5); },
  hurt: () => { tone(150, 55, 0.22, 0.7, 'triangle'); hiss(600, 200, 0.16, 0.6); },
  roll: () => hiss(500, 1100, 0.2, 0.25),
  chop: () => { tone(210, 90, 0.08, 0.55, 'triangle'); hiss(1300, 500, 0.07, 0.6, 2); },
  pick: () => { tone(1700, 1300, 0.07, 0.14, 'square'); hiss(3400, 1500, 0.09, 0.5, 2); },
  fell: () => { hiss(500, 160, 0.9, 0.5); tone(90, 34, 0.35, 0.9, 'sine', 0.85); },
  got: () => { tone(620, 930, 0.07, 0.13, 'triangle'); tone(930, 1240, 0.09, 0.1, 'triangle', 0.05); },
  build: () => { tone(170, 80, 0.1, 0.6, 'triangle'); hiss(900, 300, 0.08, 0.5); tone(230, 110, 0.08, 0.4, 'triangle', 0.09); },
  craft: () => [0, 0.16, 0.32].forEach((d, i) => { tone(980 + i * 130, 900 + i * 130, 0.22, 0.13, 'square', d); tone(2400, 2300, 0.12, 0.06, 'sine', d); }),
  eat: () => [0, 0.13, 0.26].forEach((d) => tone(330, 160, 0.07, 0.3, 'triangle', d)),
  alert: () => { tone(320, 480, 0.16, 0.16, 'sawtooth'); tone(480, 430, 0.2, 0.12, 'sawtooth', 0.14); },
  roar: () => { tone(120, 62, 1.1, 0.5, 'sawtooth'); tone(83, 45, 1.2, 0.5, 'sawtooth', 0.04); hiss(700, 180, 1, 0.4); },
  horn: () => { for (const [d, f] of [[0, 147], [0.55, 196]]) { tone(f, f * 0.99, 0.9, 0.22, 'sawtooth', d); tone(f / 2, f / 2, 1, 0.25, 'triangle', d); } },
  thud: () => { tone(140, 60, 0.12, 0.5, 'triangle'); hiss(700, 250, 0.1, 0.4); },
  crash: () => { hiss(900, 120, 0.6, 0.7); tone(110, 35, 0.4, 0.8); tone(260, 90, 0.12, 0.4, 'triangle', 0.1); },
  zap: () => { hiss(5200, 1800, 0.12, 0.45, 3); tone(1900, 300, 0.1, 0.12, 'sawtooth'); },
  gem: () => [784, 1175, 1568].forEach((f, i) => tone(f, f, 0.5, 0.13, 'sine', i * 0.08)),
  no: () => tone(170, 130, 0.14, 0.3, 'square'),
  clear: () => [392, 494, 587].forEach((f, i) => tone(f, f, 0.45, 0.2, 'triangle', i * 0.11)),
};
export function play(name: keyof typeof bank) {
  if (ctx?.state === 'running' && volume) bank[name]();
}
