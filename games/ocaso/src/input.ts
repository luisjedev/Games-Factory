// Teclado y ratón, o mando de Xbox. Devuelve órdenes ya giradas a los ejes del mundo.
import { ARMS } from './equipo.ts';
import { ATTACK, DODGE, GATHER, GUARD, KINDS, PLAYER_R, RUN, SPECIAL, angleDiff, angleTo, type Cmd, type Vec } from './sim.ts';
import type { View } from './net.ts';

const MOVE: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const BUTTONS: Record<string, number> = { KeyJ: ATTACK, KeyK: SPECIAL, Space: DODGE };
const DEAD_ZONE = 0.2;
// El golpe busca al enemigo que queda más de frente. Con ratón solo corrige un poco: manda quien apunta.
const ASSIST = { keys: { range: 6, angle: 0.95 }, mouse: { range: 4.5, angle: 0.5 }, bow: { range: 14, angle: 0.13 } };
const LUNGE = [0.6, 0.5, 0, 0.55, 0.7, 0], IDEAL = [0.85, 1.7, 0, 0.75, 1.35, 0]; // avance del golpe y distancia cómoda de cada tipo de arma; 0, de lejos

/** Mandos con la disposición estándar, la de Xbox. */
export function gamepads(): Gamepad[] {
  try {
    return navigator.getGamepads().filter((pad) => pad?.mapping === 'standard') as Gamepad[];
  } catch {
    return []; // la API puede faltar sin HTTPS o estar bloqueada dentro de un iframe
  }
}

/** De ejes de pantalla (derecha, abajo) a ejes del mundo, con la cámara girada 45°. */
export const toWorld = (x: number, y: number) => ({ x: (x + y) * Math.SQRT1_2, z: (y - x) * Math.SQRT1_2 });

/** Pulsaciones que no son combate. Un número elige pieza en modo construcción. */
export type Press = 'usar' | 'obra' | 'bolsa' | 'equipo' | 'talentos' | 'mapa' | 'comer' | 'poner' | 'quitar' | 'girar' | 'sig' | 'ant' | 'necesidad' | 'codicia' | 'pasar' | number;
const KEYS: Record<string, Press> = { KeyE: 'usar', KeyB: 'obra', Tab: 'bolsa', KeyM: 'mapa', KeyC: 'equipo', KeyT: 'talentos', KeyI: 'bolsa', KeyF: 'comer', KeyR: 'girar', KeyX: 'quitar', Digit3: 'necesidad', Digit4: 'codicia', Digit5: 'pasar' };

export type Input = {
  read(view: View, mouseAim: (x: number, y: number) => number): Omit<Cmd, 'n'>;
  /** Lo pulsado desde la última vez. Hay que llamarla en cada fotograma. */
  poll(): Press[];
  /** En `obra` los botones de ataque ponen y quitan piezas. */
  mode: 'lucha' | 'obra';
  /** Hay algo que usar: con mando, A lo usa en vez de rodar. */
  usable: boolean;
  /** Hay algo que recolectar: mantener E o A lo saca. */
  gatherable: boolean;
  /** Ratón en la pantalla, o null si se juega con mando o solo con teclado. */
  readonly mouse: { x: number; y: number } | null;
  /** Hacia dónde mira el jugador, para poner piezas sin ratón. */
  readonly facing: number;
  readonly holding: boolean;
  clear(): void;
  /** Último aparato usado, para enseñar sus controles. */
  device: 'teclado' | 'mando';
};

export function createInput(canvas: HTMLCanvasElement): Input {
  const held = new Set<string>();
  let mouse: { x: number; y: number } | null = null;
  let taps = 0; // pulsado desde la última lectura: un toque muy corto también cuenta
  let hand = 0, both = false; // arma pedida: 0 principal, 1 secundaria
  let padBefore: boolean[] = [];
  let device: Input['device'] = 'teclado', wheeled = -1e9; // un gesto del panel táctil son muchos avisos de rueda
  let facing = Math.PI / 4;
  let presses: Press[] = [], pollBefore: boolean[] = [], holding = false, cover = false;
  const swap = () => { if (both) hand = 1 - hand; };

  const clear = () => {
    held.clear();
    taps = 0;
    holding = cover = false;
    presses = [];
    pollBefore = gamepads()[0]?.buttons.map((o) => o.pressed) ?? [];
    padBefore = gamepads()[0]?.buttons.map((o) => o.pressed) ?? []; // la A que cierra el menú no hace rodar
  };
  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.code === 'Tab' ? !document.querySelector('#menu:not([hidden])') : e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) e.preventDefault();
    if (e.repeat) return;
    device = 'teclado';
    if (e.code in MOVE) held.add(e.code);
    if (e.code in KEYS && !(self.mode === 'obra' && e.code.startsWith('Digit'))) presses.push(KEYS[e.code]);
    if (/^Digit\d$/.test(e.code) && self.mode === 'obra') { presses.push((Number(e.code[5]) + 9) % 10); return; }
    if (e.code in BUTTONS) {
      if (BUTTONS[e.code] !== DODGE) mouse = null; // quien ataca con el teclado no apunta con el ratón
      taps |= BUTTONS[e.code];
    }
    if (e.code === 'KeyE' || e.code === 'KeyK' || e.code.startsWith('Shift')) held.add(e.code);
    if (/^Digit[12]$/.test(e.code) && both) hand = Number(e.code[5]) - 1;
    if (e.code === 'KeyQ') swap();
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', clear);
  const track = (e: PointerEvent) => { mouse = { x: e.clientX, y: e.clientY }; device = 'teclado'; };
  addEventListener('pointermove', track);
  canvas.addEventListener('pointerdown', (e) => {
    track(e);
    if (self.mode === 'obra') {
      if (e.button === 0) { presses.push('poner'); holding = true; } else if (e.button === 2) presses.push('quitar');
      return;
    }
    taps |= e.button === 0 ? ATTACK : e.button === 2 ? SPECIAL : 0;
    if (e.button === 2) cover = true;
  });
  addEventListener('pointerup', (e) => { if (e.button === 0) holding = false; else if (e.button === 2) cover = false; });
  addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { if (self.mode === 'obra') presses.push(e.deltaY > 0 ? 'sig' : 'ant'); else if (Math.abs(e.deltaY) > 3 && e.timeStamp - wheeled > 180) { wheeled = e.timeStamp; swap(); } }, { passive: true });

  const self: Input = {
    clear, mode: 'lucha', usable: false, gatherable: false,
    get mouse() { return mouse; },
    get facing() { return facing; },
    get holding() { return holding; },
    poll() {
      const pad = gamepads()[0], on = pad?.buttons.map((o) => o.pressed) ?? [], tap = (i: number) => on[i] && !pollBefore[i];
      if (self.mode === 'obra') {
        for (const [i, k] of [[0, 'poner'], [1, 'obra'], [2, 'girar'], [3, 'quitar'], [4, 'ant'], [5, 'sig']] as [number, Press][]) if (tap(i)) presses.push(k);
      } else if (tap(0) && self.usable) presses.push('usar');
      for (const [i, k] of [[8, 'bolsa'], [12, 'obra'], [13, 'comer'], [14, 'necesidad'], [15, 'codicia'], [11, 'pasar']] as [number, Press][]) if (tap(i)) presses.push(k);
      pollBefore = on;
      return presses.splice(0);
    },
    get device() { return device; },
    set device(d) { device = d; },
    read(view, mouseAim) {
      if (view.me) { both = ARMS.every((s) => view.me!.eq[s]); if (!both) hand = view.me.hand; }
      let x = 0, y = 0, aim: number | null = null;
      // Cada golpe es una pulsación: mantener el botón no encadena. Solo se mantiene recolectar.
      let b = taps | (cover ? GUARD : 0);
      taps = 0;
      for (const code of held) {
        if (code in MOVE) { x += MOVE[code][0]; y += MOVE[code][1]; }
        else if (code === 'KeyK') b |= GUARD;
        else if (code.startsWith('Shift')) b |= RUN;
        else if (self.gatherable) b |= GATHER;
      }
      for (const { axes, buttons } of gamepads()) {
        const on = buttons.map((o) => o.pressed), tap = (i: number) => on[i] && !padBefore[i];
        const left = Math.hypot(axes[0], axes[1]) > DEAD_ZONE, right = Math.hypot(axes[2], axes[3]) > DEAD_ZONE + 0.1;
        if (on.some(Boolean) || left || right) { device = 'mando'; mouse = null; }
        if (left) { x += axes[0]; y += axes[1]; }
        if (right) { const d = toWorld(axes[2], axes[3]); aim = Math.atan2(d.x, d.z); }
        if (tap(2)) b |= ATTACK;
        if (on[7]) b |= RUN;
        if (tap(3) || tap(6)) b |= SPECIAL;
        if (on[3] || on[6]) b |= GUARD;
        if ((tap(0) && !self.usable && !self.gatherable) || tap(1)) b |= DODGE;
        if (on[0] && self.gatherable) b |= GATHER;
        if (self.mode === 'lucha' && (tap(4) || tap(5))) swap();
        padBefore = on;
        break; // un jugador, un mando
      }
      const dir = toWorld(x, y);
      if (Math.hypot(x, y) > DEAD_ZONE) facing = Math.atan2(dir.x, dir.z);
      const exact = aim !== null || mouse !== null;
      aim ??= mouse ? mouseAim(mouse.x, mouse.y) : facing;
      let l = 0.55; // sin objetivo, un paso corto
      const me = view.me;
      if (me) {
        const weapon = me.w, far = !LUNGE[weapon], help = !exact ? ASSIST.keys : far ? ASSIST.bow : ASSIST.mouse, reach = !exact && far ? 14 : help.range;
        let best = Infinity, target: Vec | null = null, size = 0;
        for (const e of view.enemies) {
          const d = Math.hypot(e.x - me.x, e.z - me.z), off = Math.abs(angleDiff(angleTo(me, e), aim));
          // Sin ratón, de cerca vale cualquier dirección: el enemigo pegado siempre es el objetivo.
          if (d > reach || (off > help.angle && (exact || d > 2.6))) continue;
          const score = d * (1 + off * 1.5);
          if (score < best) { best = score; target = e; size = KINDS[e.k].r; }
        }
        if (target) {
          aim = angleTo(me, target);
          const gap = Math.hypot(target.x - me.x, target.z - me.z) - size - PLAYER_R - (IDEAL[weapon] - 0.45);
          l = LUNGE[weapon] ? Math.max(0, Math.min(1, gap / LUNGE[weapon])) : 0;
        }
        if (!exact && b & (ATTACK | SPECIAL | GUARD)) facing = aim;
      }
      if (self.mode === 'obra') b = 0;
      return { x: dir.x, z: dir.z, a: aim, b, w: hand, l };
    },
  };
  return self;
}
