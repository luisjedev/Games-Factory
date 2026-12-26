// Teclado y ratón, o mando de Xbox. Devuelve órdenes ya giradas a los ejes del mundo.
import { ATTACK, DODGE, KINDS, PLAYER_R, SPECIAL, angleDiff, angleTo, type Cmd, type Vec } from './sim.ts';
import { NODES, type Land } from './land.ts';
import type { View } from './net.ts';

const MOVE: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const BUTTONS: Record<string, number> = { KeyJ: ATTACK, KeyK: SPECIAL, Space: DODGE, ShiftLeft: DODGE };
const DEAD_ZONE = 0.2;
// El golpe busca al enemigo que queda más de frente. Con ratón solo corrige un poco: manda quien apunta.
const ASSIST = { keys: { range: 6, angle: 0.95 }, mouse: { range: 4.5, angle: 0.5 }, bow: { range: 14, angle: 0.13 } };
const LUNGE = [1.1, 0.9, 0], IDEAL = [0.85, 1.7, 0]; // avance del golpe y distancia cómoda de cada arma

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
export type Press = 'usar' | 'obra' | 'bolsa' | 'comer' | 'poner' | 'quitar' | 'girar' | 'sig' | 'ant' | number;
const KEYS: Record<string, Press> = { KeyE: 'usar', KeyB: 'obra', Tab: 'bolsa', KeyI: 'bolsa', KeyM: 'bolsa', KeyF: 'comer', KeyR: 'girar', KeyX: 'quitar' };

export type Input = {
  read(view: View, mouseAim: (x: number, y: number) => number, land: Land): Omit<Cmd, 'n'>;
  /** Lo pulsado desde la última vez. Hay que llamarla en cada fotograma. */
  poll(): Press[];
  /** En `obra` los botones de ataque ponen y quitan piezas. */
  mode: 'lucha' | 'obra';
  /** Hay algo que usar: con mando, A lo usa en vez de rodar. */
  usable: boolean;
  /** Ratón en la pantalla, o null si se juega con mando o solo con teclado. */
  readonly mouse: { x: number; y: number } | null;
  /** Hacia dónde mira el jugador, para poner piezas sin ratón. */
  readonly facing: number;
  readonly holding: boolean;
  clear(): void;
  /** Último aparato usado, para enseñar sus controles. */
  readonly device: 'teclado' | 'mando';
};

export function createInput(canvas: HTMLCanvasElement): Input {
  const held = new Set<string>();
  let mouse: { x: number; y: number } | null = null;
  let taps = 0; // pulsado desde la última lectura: un toque muy corto también cuenta
  let mouseHeld = 0;
  let weapon = 0;
  let padBefore: boolean[] = [];
  let device: Input['device'] = 'teclado';
  let facing = Math.PI / 4;
  let presses: Press[] = [], pollBefore: boolean[] = [], holding = false, up = [1, 0, 0];
  /** Siguiente arma que se tiene, en un sentido u otro. */
  const cycle = (by: number) => { for (let i = 0; i < 3; i++) { weapon = (weapon + by + 3) % 3; if (up[weapon]) return; } };

  const clear = () => {
    held.clear();
    taps = mouseHeld = 0;
    holding = false;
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
    if (e.code in KEYS) presses.push(KEYS[e.code]);
    if (/^Digit\d$/.test(e.code) && self.mode === 'obra') { presses.push((Number(e.code[5]) + 9) % 10); return; }
    if (e.code in BUTTONS) {
      if (BUTTONS[e.code] !== DODGE) mouse = null; // quien ataca con el teclado no apunta con el ratón
      held.add(e.code);
      taps |= BUTTONS[e.code];
    }
    if (/^Digit[123]$/.test(e.code) && up[Number(e.code[5]) - 1]) weapon = Number(e.code[5]) - 1;
    if (e.code === 'KeyQ') cycle(1);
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
    const bit = e.button === 0 ? ATTACK : e.button === 2 ? SPECIAL : 0;
    mouseHeld |= bit;
    taps |= bit;
  });
  addEventListener('pointerup', (e) => { if (e.button === 0) holding = false; mouseHeld &= ~(e.button === 0 ? ATTACK : e.button === 2 ? SPECIAL : 0); });
  addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { if (self.mode === 'obra') presses.push(e.deltaY > 0 ? 'sig' : 'ant'); else cycle(e.deltaY > 0 ? 1 : -1); }, { passive: true });

  const self: Input = {
    clear, mode: 'lucha', usable: false,
    get mouse() { return mouse; },
    get facing() { return facing; },
    get holding() { return holding; },
    poll() {
      const pad = gamepads()[0], on = pad?.buttons.map((o) => o.pressed) ?? [], tap = (i: number) => on[i] && !pollBefore[i];
      if (self.mode === 'obra') {
        for (const [i, k] of [[0, 'poner'], [1, 'obra'], [2, 'girar'], [3, 'quitar'], [4, 'ant'], [5, 'sig']] as [number, Press][]) if (tap(i)) presses.push(k);
      } else if (tap(0) && self.usable) presses.push('usar');
      for (const [i, k] of [[8, 'bolsa'], [12, 'obra'], [13, 'comer']] as [number, Press][]) if (tap(i)) presses.push(k);
      pollBefore = on;
      return presses.splice(0);
    },
    get device() { return device; },
    read(view, mouseAim, land) {
      if (view.me) { up = view.me.up; if (!up[weapon]) weapon = view.me.w; }
      let x = 0, y = 0, aim: number | null = null;
      // Rodar solo cuenta al pulsar; atacar se puede mantener.
      let b = taps | mouseHeld;
      taps = 0;
      for (const code of held) {
        if (code in MOVE) { x += MOVE[code][0]; y += MOVE[code][1]; }
        else if (BUTTONS[code] !== DODGE) b |= BUTTONS[code];
      }
      for (const { axes, buttons } of gamepads()) {
        const on = buttons.map((o) => o.pressed), tap = (i: number) => on[i] && !padBefore[i];
        const left = Math.hypot(axes[0], axes[1]) > DEAD_ZONE, right = Math.hypot(axes[2], axes[3]) > DEAD_ZONE + 0.1;
        if (on.some(Boolean) || left || right) { device = 'mando'; mouse = null; }
        if (left) { x += axes[0]; y += axes[1]; }
        if (right) { const d = toWorld(axes[2], axes[3]); aim = Math.atan2(d.x, d.z); }
        if (on[2] || on[7]) b |= ATTACK;
        if (on[3] || on[6]) b |= SPECIAL;
        if ((tap(0) && !self.usable) || tap(1)) b |= DODGE;
        if (self.mode === 'lucha' && tap(4)) cycle(-1);
        if (self.mode === 'lucha' && tap(5)) cycle(1);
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
        const help = !exact ? ASSIST.keys : weapon === 2 ? ASSIST.bow : ASSIST.mouse, reach = !exact && weapon === 2 ? 14 : help.range;
        let best = Infinity, target: Vec | null = null, size = 0;
        for (const e of view.enemies) {
          const d = Math.hypot(e.x - me.x, e.z - me.z), off = Math.abs(angleDiff(angleTo(me, e), aim));
          // Sin ratón, de cerca vale cualquier dirección: el enemigo pegado siempre es el objetivo.
          if (d > reach || (off > help.angle && (exact || d > 2.6))) continue;
          const score = d * (1 + off * 1.5);
          if (score < best) { best = score; target = e; size = KINDS[e.k].r; }
        }
        if (!target && weapon !== 2) for (const i of land.nodesNear(me.x, me.z, 3)) { // sin enemigos, el árbol o la roca de delante
          const o = land.nodes[i], d = Math.hypot(o.x - me.x, o.z - me.z), off = Math.abs(angleDiff(angleTo(me, o), aim));
          if (off > help.angle && (exact || d > 1.8)) continue;
          if (d * (1 + off) < best) { best = d * (1 + off); target = o; size = NODES[o.k].r; }
        }
        if (target) {
          aim = angleTo(me, target);
          const gap = Math.hypot(target.x - me.x, target.z - me.z) - size - PLAYER_R - (IDEAL[weapon] - 0.45);
          l = LUNGE[weapon] ? Math.max(0, Math.min(1, gap / LUNGE[weapon])) : 0;
        }
        if (!exact && b & (ATTACK | SPECIAL)) facing = aim;
      }
      if (self.mode === 'obra') b = 0;
      return { x: dir.x, z: dir.z, a: aim, b, w: weapon, l };
    },
  };
  return self;
}
