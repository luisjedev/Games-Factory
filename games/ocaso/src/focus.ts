// Mover el foco por la pantalla con flechas, cruceta o stick: va a lo que haya más cerca en esa dirección.
export type Way = 'up' | 'down' | 'left' | 'right';
export const focusable = (box: HTMLElement) =>
  [...box.querySelectorAll<HTMLElement>('button:not(:disabled), input:not([type=file])')].filter((e) => e.offsetParent);

export function moveFocus(box: HTMLElement, way: Way) {
  const all = focusable(box), from = all.find((e) => e === document.activeElement);
  if (!from) { all[0]?.focus(); return; }
  const a = from.getBoundingClientRect(), up = way === 'up' || way === 'down', sign = way === 'up' || way === 'left' ? -1 : 1;
  let best = Infinity, next: HTMLElement | undefined, wrap: HTMLElement | undefined, far = 0;
  for (const e of all) {
    if (e === from) continue;
    const b = e.getBoundingClientRect();
    const along = sign * (up ? b.top + b.height / 2 - a.top - a.height / 2 : b.left + b.width / 2 - a.left - a.width / 2);
    // Lo que no comparte fila o columna queda más lejos cuanto más se aparta.
    const aside = up ? Math.max(0, b.left - a.right, a.left - b.right) : Math.max(0, b.top - a.bottom + 4, a.top - b.bottom + 4);
    const off = up ? Math.abs(b.left - a.left) * 0.05 : Math.abs(b.top - a.top) * 0.05;
    const score = along + aside * (up ? 1.5 : 6) + off;
    if (along > 3 && (up || aside < 90) && score < best) { best = score; next = e; }
    if (up && along < far) { far = along; wrap = e; } // desde el último se vuelve al primero
  }
  (next ?? wrap)?.focus();
  (next ?? wrap)?.scrollIntoView({ block: 'nearest' });
}
