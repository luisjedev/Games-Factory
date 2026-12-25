import type { Vec } from './game.ts';

const KEYS: Record<string, Vec> = {
  KeyW: { x: 0, z: -1 }, ArrowUp: { x: 0, z: -1 },
  KeyS: { x: 0, z: 1 }, ArrowDown: { x: 0, z: 1 },
  KeyA: { x: -1, z: 0 }, ArrowLeft: { x: -1, z: 0 },
  KeyD: { x: 1, z: 0 }, ArrowRight: { x: 1, z: 0 },
};
const DRAG_RADIUS = 50; // píxeles de arrastre para ir a velocidad máxima

/** Teclado y arrastre (ratón o dedo). Devuelve una función que lee la dirección actual. */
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
    return dir;
  };
}
