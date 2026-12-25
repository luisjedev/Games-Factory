// Teclado y ratón, o mando de Xbox. Devuelve órdenes ya giradas a los ejes del mundo.
import { ATTACK, DODGE, SPECIAL, angleDiff, angleTo, type Cmd } from './sim.ts';
import type { View } from './net.ts';

const MOVE: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const BUTTONS: Record<string, number> = { KeyJ: ATTACK, KeyK: SPECIAL, Space: DODGE, ShiftLeft: DODGE };
const DEAD_ZONE = 0.2;
const ASSIST = { range: 7, angle: 0.9 }; // sin ratón, el golpe busca al enemigo que queda más de frente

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

export type Input = {
  read(view: View, mouseAim: (x: number, y: number) => number): Omit<Cmd, 'n'>;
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

  const clear = () => {
    held.clear();
    taps = mouseHeld = 0;
    padBefore = gamepads()[0]?.buttons.map((o) => o.pressed) ?? []; // la A que cierra el menú no hace rodar
  };
  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) e.preventDefault();
    if (e.repeat) return;
    device = 'teclado';
    if (e.code in MOVE) held.add(e.code);
    if (e.code in BUTTONS) {
      if (BUTTONS[e.code] !== DODGE) mouse = null; // quien ataca con el teclado no apunta con el ratón
      held.add(e.code);
      taps |= BUTTONS[e.code];
    }
    if (/^Digit[123]$/.test(e.code)) weapon = Number(e.code[5]) - 1;
    if (e.code === 'KeyQ') weapon = (weapon + 2) % 3;
    if (e.code === 'KeyE') weapon = (weapon + 1) % 3;
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', clear);
  const track = (e: PointerEvent) => { mouse = { x: e.clientX, y: e.clientY }; device = 'teclado'; };
  addEventListener('pointermove', track);
  canvas.addEventListener('pointerdown', (e) => {
    track(e);
    const bit = e.button === 0 ? ATTACK : e.button === 2 ? SPECIAL : 0;
    mouseHeld |= bit;
    taps |= bit;
  });
  addEventListener('pointerup', (e) => { mouseHeld &= ~(e.button === 0 ? ATTACK : e.button === 2 ? SPECIAL : 0); });
  addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { weapon = (weapon + (e.deltaY > 0 ? 1 : 2)) % 3; }, { passive: true });

  return {
    clear,
    get device() { return device; },
    read(view, mouseAim) {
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
        x += Number(on[15]) - Number(on[14]);
        y += Number(on[13]) - Number(on[12]);
        if (right) { const d = toWorld(axes[2], axes[3]); aim = Math.atan2(d.x, d.z); }
        if (on[2] || on[7]) b |= ATTACK;
        if (on[3] || on[6]) b |= SPECIAL;
        if (tap(0) || tap(1)) b |= DODGE;
        if (tap(4)) weapon = (weapon + 2) % 3;
        if (tap(5)) weapon = (weapon + 1) % 3;
        padBefore = on;
        break; // un jugador, un mando
      }
      const dir = toWorld(x, y);
      if (Math.hypot(x, y) > DEAD_ZONE) facing = Math.atan2(dir.x, dir.z);
      if (aim === null) {
        if (mouse) aim = mouseAim(mouse.x, mouse.y);
        else {
          aim = facing;
          if (view.me) {
            let best = Infinity;
            for (const e of view.enemies) {
              const d = Math.hypot(e.x - view.me.x, e.z - view.me.z), a = angleTo(view.me, e), off = Math.abs(angleDiff(a, facing));
              // De cerca vale cualquier dirección: el enemigo pegado siempre es el objetivo.
              if (d > ASSIST.range * (weapon === 2 ? 2 : 1) || (off > ASSIST.angle && d > 2.6)) continue;
              const score = d * (1 + off);
              if (score < best) { best = score; aim = a; }
            }
            if (b & (ATTACK | SPECIAL)) facing = aim;
          }
        }
      }
      return { x: dir.x, z: dir.z, a: aim, b, w: weapon };
    },
  };
}
