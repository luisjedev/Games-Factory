// El paso del día y qué noches hay asedio. Reglas puras: las comparten la partida, el dibujo y la interfaz.
import { rand } from './land.ts';

export const DAY = 600; // segundos que dura un día entero
export const DUSK = 400, NIGHT = 440, DAWN = 570; // momentos del día en los que anochece, es de noche y amanece
export const dayOf = (time: number) => Math.floor(time / DAY) + 1;
export const hour = (time: number) => time % DAY;

/** Oscuridad, de 0 (día) a 1 (noche cerrada), sin saltos. */
export function dark(time: number) {
  const h = hour(time), ramp = (a: number, b: number) => { const k = Math.max(0, Math.min(1, (h - a) / (b - a))); return k * k * (3 - 2 * k); };
  return ramp(DUSK, NIGHT + 20) - ramp(DAWN - 20, DAY);
}

/** ¿Toca asedio esa noche? Depende solo del mundo y del día. La primera nunca; dos tranquilas seguidas, como mucho. */
export function raidOn(seed: number, day: number): boolean {
  let calm = 0, on = false;
  for (let d = 2; d <= day; d++) {
    on = calm >= 2 || rand({ rng: Math.imul(seed ^ 0x5eed, 31) ^ Math.imul(d, 668265263) }) < 0.55;
    calm = on ? 0 : calm + 1;
  }
  return on && day > 1;
}
