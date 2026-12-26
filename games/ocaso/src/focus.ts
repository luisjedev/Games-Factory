// Mover el foco por la pantalla con flechas, cruceta o stick: va a lo que haya más cerca en esa dirección.
export type Way = 'up' | 'down' | 'left' | 'right';
export const focusable = (box: HTMLElement) =>
  [...box.querySelectorAll<HTMLElement>('button:not(:disabled), input:not([type=file])')].filter((e) => e.offsetParent);

/** Hacia dónde se empuja el stick: manda un solo eje, y en la diagonal o al aflojar un poco se queda el que ya había. */
export function stickWay(x: number, y: number, before?: Way): Way | undefined {
  const ax = Math.abs(x), ay = Math.abs(y), far = Math.max(ax, ay);
  if (far < (before ? 0.35 : 0.55)) return;
  const across = before === 'left' || before === 'right';
  const side = ax > ay * 1.4 || (ay <= ax * 1.4 && (before ? across : ax > ay));
  return side ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down';
}

let last: HTMLElement | undefined, lane = 0; // columna por la que se sube y se baja, aunque en medio haya filas anchas
/** `pad`: sin pestañas ni cierre, que tienen su botón. `wrap`: del último se vuelve al primero. */
export function moveFocus(box: HTMLElement, way: Way, pad = false, wrap = true) {
  const all = focusable(box).filter((e) => !pad || !e.matches('.tab, .close')), from = all.find((e) => e === document.activeElement);
  const go = (e?: HTMLElement) => { e?.focus({ preventScroll: true }); e?.scrollIntoView({ block: 'nearest' }); last = e; };
  if (!from) { go(all[0]); return; }
  const a = from.getBoundingClientRect(), up = way === 'up' || way === 'down', sign = way === 'up' || way === 'left' ? -1 : 1;
  if (!up || last !== from) lane = a.left + a.width / 2;
  let best = Infinity, far = Infinity, next: HTMLElement | undefined, end: HTMLElement | undefined;
  for (const e of all) {
    if (e === from) continue;
    const b = e.getBoundingClientRect();
    const along = sign * (up ? b.top + b.height / 2 - a.top - a.height / 2 : b.left + b.width / 2 - a.left - a.width / 2);
    // Lo que no comparte fila o columna queda más lejos cuanto más se aparta.
    const aside = up ? Math.max(0, b.left - lane, lane - b.right) : Math.max(0, b.top - a.bottom + 4, a.top - b.bottom + 4);
    const score = along + aside * (up ? 1.5 : 6);
    if (along > (up ? Math.min(a.height, b.height) / 2 : 3) && score < best) { best = score; next = e; }
    if (up && along < -3 && along + aside * 0.1 < far) { far = along + aside * 0.1; end = e; }
  }
  if (next || (wrap && end)) go(next ?? end);
  if (!up) { const b = (next ?? from).getBoundingClientRect(); lane = b.left + b.width / 2; }
}
