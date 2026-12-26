// Todo el sonido, sintetizado y sin archivos: golpes, ambiente (viento, mar, fuego, pájaros, grillos) y una lira.
let ctx: AudioContext | null = null;
let noise: AudioBuffer, string: AudioBuffer;
let out: GainNode, music: GainNode, dest: AudioNode;
let volume = 0.5, songs = true, rate = 1;
const beds: Record<'wind' | 'sea' | 'fire', GainNode> = {} as never;

/** El navegador solo deja sonar después de un gesto: llámalo al pulsar un botón. */
export function wake() {
  if (!ctx) {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = volume;
    out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
    dest = out;
    music = ctx.createGain();
    music.gain.value = songs ? 1 : 0;
    music.connect(out);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    // Cuerda pulsada (Karplus-Strong) en RE3; las demás notas salen de cambiarle la velocidad.
    string = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const s = string.getChannelData(0), n = Math.round(ctx.sampleRate / ROOT);
    for (let i = 0; i < s.length; i++) s[i] = i < n ? (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / n) : 0.4985 * (s[i - n] + s[i - n + 1]);
    for (let i = 0; i < s.length; i++) s[i] *= 1 - i / s.length; // llega a cero antes de acabarse
    for (const [k, type, f] of [['wind', 'bandpass', 340], ['sea', 'lowpass', 520], ['fire', 'bandpass', 900]] as const) {
      const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
      src.buffer = noise;
      src.loop = true;
      filter.type = type;
      filter.frequency.value = f;
      filter.Q.value = 0.6;
      beds[k] = ctx.createGain();
      beds[k].gain.value = 0;
      src.connect(filter).connect(beds[k]).connect(out);
      src.start();
    }
  }
  void ctx.resume();
}
export function setSound(on: boolean, withMusic: boolean) {
  volume = on ? 0.5 : 0;
  songs = withMusic;
  if (!ctx) return;
  out.gain.value = volume;
  music.gain.value = songs ? 1 : 0;
}

function hiss(from: number, to: number, dur: number, gain: number, q = 1) {
  const s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), g = ctx!.createGain(), t = ctx!.currentTime;
  s.buffer = noise;
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(from * rate, t);
  f.frequency.exponentialRampToValueAtTime(to * rate, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(dest);
  s.start(t, Math.random(), dur);
}
function tone(from: number, to: number, dur: number, gain: number, type: OscillatorType = 'sine', delay = 0) {
  const o = ctx!.createOscillator(), g = ctx!.createGain(), t = ctx!.currentTime + delay;
  o.type = type;
  o.frequency.setValueAtTime(from * rate, t);
  o.frequency.exponentialRampToValueAtTime(to * rate, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + dur);
}
const bank = {
  step: () => { tone(105, 60, 0.05, 0.12, 'triangle'); hiss(900, 350, 0.06, 0.09); },
  stomp: () => { tone(80, 34, 0.16, 0.5); hiss(500, 140, 0.12, 0.25); },
  screech: () => { tone(1250, 2100, 0.12, 0.09, 'sawtooth'); tone(2100, 900, 0.34, 0.1, 'sawtooth', 0.11); hiss(3200, 1500, 0.4, 0.16, 3); },
  growl: () => { tone(105, 70, 0.3, 0.2, 'sawtooth'); hiss(420, 200, 0.28, 0.2, 3); },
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
  splash: () => { hiss(1400, 500, 0.22, 0.4); tone(300, 120, 0.12, 0.2, 'sine'); },
  bite: () => { tone(880, 1320, 0.09, 0.2, 'triangle'); tone(880, 1320, 0.09, 0.2, 'triangle', 0.13); hiss(1200, 400, 0.2, 0.35); },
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
export type Sound = keyof typeof bank;
/** Avisos y sonidos de la interfaz: se oyen igual estés donde estés, y siempre afinados. */
const FLAT = new Set<Sound>(['horn', 'clear', 'gem', 'got', 'no', 'craft', 'eat']);
const ear = { x: 0, z: 0 };

/** Con sitio, suena más flojo de lejos y por su lado de la pantalla. */
export function play(name: Sound, x?: number, z?: number) {
  if (ctx?.state !== 'running' || !volume) return;
  rate = FLAT.has(name) ? 1 : 0.94 + Math.random() * 0.12;
  if (x !== undefined && z !== undefined && !FLAT.has(name)) {
    const dx = x - ear.x, dz = z - ear.z, far = Math.hypot(dx, dz);
    if (far > 32) return;
    const g = ctx.createGain(), pan = ctx.createStereoPanner();
    g.gain.value = 1 / (1 + (far / 11) ** 2);
    pan.pan.value = Math.max(-0.7, Math.min(0.7, (dx - dz) / 24));
    g.connect(pan).connect(out);
    dest = g;
  }
  bank[name]();
  dest = out;
  rate = 1;
}

// --- Ambiente y música ---
const ROOT = 146.8;
const DAYLIGHT = [0, 2, 3, 5, 7, 9, 10], NIGHTFALL = [0, 1, 3, 5, 7, 8, 10]; // dórico de día, frigio de noche
function pluck(step: number, at: number, gain: number, scale: number[]) {
  const s = ctx!.createBufferSource(), g = ctx!.createGain(), semis = scale[((step % 7) + 7) % 7] + Math.floor(step / 7) * 12;
  s.buffer = string;
  s.playbackRate.value = 2 ** (semis / 12);
  g.gain.setValueAtTime(gain, at);
  s.connect(g).connect(music);
  s.start(at);
}
function drum(at: number, gain: number, low: boolean) {
  const o = ctx!.createOscillator(), g = ctx!.createGain();
  o.frequency.setValueAtTime(low ? 92 : 170, at);
  o.frequency.exponentialRampToValueAtTime(low ? 44 : 110, at + 0.18);
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + (low ? 0.4 : 0.16));
  o.connect(g).connect(music);
  o.start(at);
  o.stop(at + 0.42);
}
const BEAT = [1, 0, 0.35, 0, 0.7, 0.3, 0, 0.45]; // por corcheas; los fuertes, graves
let phrase = 0, beat = 0, pulse = 0, call = 0;

/** Una vez por fotograma. `sea` y `fire`, de 0 (no se oye) a 1 (al lado); `danger`: hay asedio o jefe. */
export function ambience(x: number, z: number, night: number, danger: boolean, sea: number, fire: number) {
  ear.x = x;
  ear.z = z;
  if (ctx?.state !== 'running' || !volume) return;
  const t = ctx.currentTime, set = (k: keyof typeof beds, v: number) => beds[k].gain.setTargetAtTime(v, t, 0.5);
  set('wind', 0.035 + 0.025 * Math.sin(t * 0.31) * Math.sin(t * 0.17) + night * 0.012);
  set('sea', sea * (0.1 + 0.055 * Math.sin(t * 0.8)));
  set('fire', fire * 0.045);
  if (fire > 0.1 && Math.random() < fire * 0.08) hiss(2600, 1400, 0.025, 0.05 + Math.random() * 0.12 * fire, 3);
  if (t > call) {
    if (night < 0.4 && !danger) { // un pájaro, a un lado u otro
      call = t + 3 + Math.random() * 9;
      const f = 2300 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) tone(f * (1 + (i % 2) * 0.16), f * (0.86 + Math.random() * 0.3), 0.09, 0.018, 'sine', i * 0.13);
    } else if (night >= 0.4) { // grillos y, de vez en cuando, un búho
      call = t + 0.9 + Math.random() * 0.7;
      for (let i = 0; i < 3; i++) tone(4300, 4250, 0.045, 0.011, 'sine', i * 0.065);
      if (Math.random() < 0.05) { tone(400, 360, 0.25, 0.035); tone(390, 340, 0.6, 0.04, 'sine', 0.42); }
    } else call = t + 2;
  }
  if (!songs) return;
  if (danger) {
    if (beat < t) beat = t + 0.05;
    for (; beat < t + 0.2; beat += 0.27, pulse++) {
      const k = BEAT[pulse % 8];
      if (k) drum(beat, k * 0.3, k > 0.6);
      if (pulse % 16 === 0) pluck(-7, beat, 0.22, NIGHTFALL);
      if (pulse % 16 === 10) pluck(pulse % 32 === 10 ? -6 : -3, beat, 0.16, NIGHTFALL);
    }
    phrase = t + 8;
  } else if (t > phrase) { // una frase corta de lira y un buen silencio
    const scale = night > 0.5 ? NIGHTFALL : DAYLIGHT, slow = night > 0.5 ? 0.52 : 0.38, n = 5 + Math.floor(Math.random() * 5);
    let at = t + 0.05, step = [0, 2, 4, 7][Math.floor(Math.random() * 4)];
    pluck(-7, at, 0.13, scale);
    for (let i = 0; i < n; i++) {
      pluck(i === n - 1 ? 0 : step, at, 0.1 + Math.random() * 0.05, scale);
      if (i === 3) pluck(-3, at, 0.09, scale);
      step = Math.max(-2, Math.min(9, step + [-2, -1, -1, 1, 1, 2, 3][Math.floor(Math.random() * 7)]));
      at += slow * [1, 1, 0.5, 1.5][Math.floor(Math.random() * 4)];
    }
    phrase = at + 9 + Math.random() * 14;
  }
}
