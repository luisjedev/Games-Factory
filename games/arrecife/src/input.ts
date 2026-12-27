import type { Input } from './game.ts';

const KEYS: Record<string, Partial<Input>> = {
  KeyW: { throttle: 1 }, KeyS: { throttle: -1 },
  KeyA: { turn: -1 }, ArrowLeft: { turn: -1 },
  KeyD: { turn: 1 }, ArrowRight: { turn: 1 },
  ArrowUp: { pitch: 1 }, Space: { pitch: 1 },
  ArrowDown: { pitch: -1 }, ShiftLeft: { pitch: -1 }, ShiftRight: { pitch: -1 },
};
const DRAG_RADIUS = 90; // píxeles de arrastre para girar al máximo
const DEAD_ZONE = 0.15; // un stick en reposo nunca marca cero exacto

/** Mandos con la disposición estándar, la de Xbox. */
function gamepads(): Gamepad[] {
  try {
    return navigator.getGamepads().filter((pad) => pad?.mapping === 'standard') as Gamepad[];
  } catch {
    return []; // la API puede faltar sin HTTPS o estar bloqueada dentro de un iframe
  }
}

/** ¿Está pulsado A en algún mando? */
export const confirmHeld = () => gamepads().some(({ buttons }) => buttons[0].pressed);
/** ¿Está pulsado Menú en algún mando? */
export const menuHeld = () => gamepads().some(({ buttons }) => buttons[9].pressed);

const stick = (v: number) => (Math.abs(v) > DEAD_ZONE ? (v - Math.sign(v) * DEAD_ZONE) / (1 - DEAD_ZONE) : 0);

/** Teclado, arrastre (ratón o dedo), botones táctiles con data-throttle y mando. Devuelve una función que lee el estado. */
export function createInput(canvas: HTMLCanvasElement, pedals: Iterable<HTMLElement>): () => Input {
  const held = new Set<string>();
  const pressed = new Map<HTMLElement, number>();
  let drag: { id: number; startX: number; startY: number; turn: number; pitch: number } | null = null;

  addEventListener('keydown', (e) => {
    if (!(e.code in KEYS)) return;
    held.add(e.code);
    // Las flechas y el espacio desplazan la página o pulsan el botón enfocado, salvo en el menú.
    if (!(e.target instanceof HTMLButtonElement)) e.preventDefault();
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => {
    held.clear();
    pressed.clear();
    drag = null;
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (drag) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, startX: e.clientX, startY: e.clientY, turn: 0, pitch: 0 };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    drag.turn = (e.clientX - drag.startX) / DRAG_RADIUS;
    drag.pitch = (drag.startY - e.clientY) / DRAG_RADIUS;
  });
  // También salta en pointerup y pointercancel, así que el control nunca se queda pulsado.
  canvas.addEventListener('lostpointercapture', (e) => {
    if (drag?.id === e.pointerId) drag = null;
  });
  for (const pedal of pedals) {
    pedal.addEventListener('pointerdown', (e) => {
      pedal.setPointerCapture(e.pointerId);
      pressed.set(pedal, Number(pedal.dataset.throttle));
    });
    pedal.addEventListener('lostpointercapture', () => pressed.delete(pedal));
    pedal.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  return () => {
    const input = { turn: drag?.turn ?? 0, pitch: drag?.pitch ?? 0, throttle: 0 };
    for (const code of held) {
      input.turn += KEYS[code].turn ?? 0;
      input.pitch += KEYS[code].pitch ?? 0;
      input.throttle += KEYS[code].throttle ?? 0;
    }
    for (const value of pressed.values()) input.throttle += value;
    // Stick izquierdo o cruceta para dirigir; A o RT aceleran, LT frena y da marcha atrás.
    for (const { axes, buttons } of gamepads()) {
      input.turn += stick(axes[0]) + Number(buttons[15].pressed) - Number(buttons[14].pressed);
      input.pitch += -stick(axes[1]) + Number(buttons[12].pressed) - Number(buttons[13].pressed);
      input.throttle += Math.max(buttons[7].value, Number(buttons[0].pressed)) - buttons[6].value;
    }
    return input;
  };
}
