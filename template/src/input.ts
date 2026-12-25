import type { Vec } from './game.ts';

const KEYS: Record<string, Vec> = {
  KeyW: { x: 0, z: -1 }, ArrowUp: { x: 0, z: -1 },
  KeyS: { x: 0, z: 1 }, ArrowDown: { x: 0, z: 1 },
  KeyA: { x: -1, z: 0 }, ArrowLeft: { x: -1, z: 0 },
  KeyD: { x: 1, z: 0 }, ArrowRight: { x: 1, z: 0 },
};
const DRAG_RADIUS = 50; // píxeles de arrastre para ir a velocidad máxima

const DEAD_ZONE = 0.15; // un stick en reposo nunca marca cero exacto

/** Mandos con la disposición estándar, la de Xbox. */
function gamepads(): Gamepad[] {
  try {
    return navigator.getGamepads().filter((pad) => pad?.mapping === 'standard') as Gamepad[];
  } catch {
    return []; // la API puede faltar sin HTTPS o estar bloqueada dentro de un iframe
  }
}

/** ¿Está pulsado A o Menú en algún mando? */
export const confirmHeld = () => gamepads().some(({ buttons }) => buttons[0].pressed || buttons[9].pressed);

/** Teclado, arrastre (ratón o dedo) y mando (stick izquierdo o cruceta). Devuelve una función que lee la dirección actual. */
export function createInput(canvas: HTMLCanvasElement): () => Vec {
  const held = new Set<string>();
  let drag: { id: number; startX: number; startY: number; x: number; z: number } | null = null;

  addEventListener('keydown', (e) => {
    if (e.code in KEYS) held.add(e.code);
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => {
    held.clear();
    drag = null;
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (drag) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, startX: e.clientX, startY: e.clientY, x: 0, z: 0 };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    drag.x = (e.clientX - drag.startX) / DRAG_RADIUS;
    drag.z = (e.clientY - drag.startY) / DRAG_RADIUS;
  });
  // También salta en pointerup y pointercancel, así que el control nunca se queda pulsado.
  canvas.addEventListener('lostpointercapture', (e) => {
    if (drag?.id === e.pointerId) drag = null;
  });

  return () => {
    const dir = { x: drag?.x ?? 0, z: drag?.z ?? 0 };
    for (const code of held) {
      dir.x += KEYS[code].x;
      dir.z += KEYS[code].z;
    }
    for (const { axes, buttons } of gamepads()) {
      if (Math.hypot(axes[0], axes[1]) > DEAD_ZONE) {
        dir.x += axes[0];
        dir.z += axes[1];
      }
      dir.x += Number(buttons[15].pressed) - Number(buttons[14].pressed);
      dir.z += Number(buttons[13].pressed) - Number(buttons[12].pressed);
    }
    return dir;
  };
}
