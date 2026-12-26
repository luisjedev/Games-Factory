// Interfaz durante la partida: barras, bolsa, mapa, avisos, construcción y paneles de taller, cocina y cofre.
import { COLORS } from './actors.ts';
import { FOOD, ITEMS, PIECE_LIST, TOOLS, pieceInfo, recipes, type Bag, type Item, type Piece, type Station } from './items.ts';
import { SEEN, seenAt, spot, type Land } from './land.ts';
import { WEAPONS, maxHp, maxSt, RESPAWN, type Act, type Player } from './sim.ts';
import type { View } from './net.ts';
import { CHART, type Terrain } from './terrain.ts';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const text = (el: Element, value: string) => { if (el.textContent !== value) el.textContent = value; };
const fill = (bar: Element, k: number) => { (bar.firstElementChild as HTMLElement).style.transform = `scaleX(${Math.max(0, Math.min(1, k)).toFixed(3)})`; };
function el(tag: string, cls = '', content = '') {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (content) e.textContent = content;
  return e;
}
const ROMAN = ['', 'I', 'II', 'III'];
/** Aviso de lo que hay a mano. `k`: progreso de lo que se hace manteniendo el botón. */
export type Prompt = { text: string; note: string; k?: number };
export type Device = 'teclado' | 'mando';
const KEY = {
  usar: { teclado: 'E', mando: 'A' }, obra: { teclado: 'B', mando: 'Cruceta ↑' }, comer: { teclado: 'F', mando: 'Cruceta ↓' }, bolsa: { teclado: 'Tab', mando: 'Vista' },
};

export function createUi(icon: (name: string) => string, pieceIcon: (p: Piece) => string, terrain: Terrain, act: (a: Act) => boolean) {
  const icons = new Map<string, string>();
  for (const k of Object.keys(ITEMS)) icons.set(k, icon(`item_${k}`));
  for (const k of ['gladius', 'lanza', 'arco', 'hacha', 'pico']) icons.set(k, icon(k));
  for (const k of PIECE_LIST) icons.set(k, pieceIcon(k));
  const img = (name: string) => { const i = new Image(); i.src = icons.get(name)!; i.alt = ''; return i; };

  // --- Barras ---
  const weapons = WEAPONS.map((w, i) => {
    const e = el('span');
    e.append(img(['gladius', 'lanza', 'arco'][i]), el('small', '', String(i + 1)), el('b'));
    e.title = w.name;
    $('#weapons').append(e);
    return e;
  });
  const tools = TOOLS.map((t) => {
    const e = el('span');
    e.append(img(t.id), el('b'));
    e.title = `${t.name}: ${t.use.toLowerCase()}`;
    $('#tools').append(e);
    return e;
  });
  const hpBar = $('#me .hp'), stBar = $('#me .st'), party = new Map<number, HTMLElement>();
  let bagSign = '', foodSign = '';

  /** Fila de objetos con su cantidad; con `need`, lo que falta sale en rojo. */
  function items(bag: Bag, need?: Bag) {
    const row = el('div', 'items');
    for (const [k, n] of Object.entries(need ?? bag)) {
      const have = bag[k as Item] ?? 0, cell = el('span', need && have < n ? 'item short' : 'item');
      cell.append(img(k), el('b', '', need ? `${have}/${n}` : String(n)));
      cell.title = ITEMS[k as Item];
      row.append(cell);
    }
    return row;
  }

  // --- Mapa ---
  const mini = $<HTMLCanvasElement>('#map canvas'), big = document.createElement('canvas'), fog = document.createElement('canvas');
  big.width = big.height = 460;
  fog.width = fog.height = CHART;
  let chart: HTMLCanvasElement | null = null, land: Land | null = null, seen = -1;
  function clouds() {
    if (!land || land.seen.size === seen) return;
    seen = land.seen.size;
    const g = fog.getContext('2d')!;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#12161f';
    g.fillRect(0, 0, CHART, CHART);
    g.globalCompositeOperation = 'destination-out';
    for (const c of land.seen) {
      const x = (Math.floor(c / 100) - 50 + 0.5) * SEEN + CHART / 2, z = ((c % 100) - 50 + 0.5) * SEEN + CHART / 2;
      const r = g.createRadialGradient(x, z, 3, x, z, 9.5);
      r.addColorStop(0, '#000');
      r.addColorStop(1, '#0000');
      g.fillStyle = r;
      g.fillRect(x - 10, z - 10, 20, 20);
    }
  }
  /** El mapa se gira 45° para que «arriba» coincida con la pantalla. */
  function drawMap(c: HTMLCanvasElement, x: number, z: number, scale: number, view: View, names: boolean) {
    const g = c.getContext('2d')!, S = c.width, half = S / 2;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#12161f';
    g.fillRect(0, 0, S, S);
    if (!land || !chart) return;
    g.translate(half, half);
    g.rotate(Math.PI / 4);
    g.scale(scale, scale);
    g.translate(-x - CHART / 2, -z - CHART / 2);
    g.drawImage(chart, 0, 0);
    g.drawImage(fog, 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
    const put = (px: number, pz: number): [number, number] => [half + (px - x - (pz - z)) * Math.SQRT1_2 * scale, half + (px - x + (pz - z)) * Math.SQRT1_2 * scale];
    const mark = (px: number, pz: number, color: string, r: number, shape: 'punto' | 'rombo' | 'casa') => {
      const [a, b] = put(px, pz);
      g.beginPath();
      if (shape === 'punto') g.arc(a, b, r, 0, 7);
      else if (shape === 'rombo') { g.moveTo(a, b - r); g.lineTo(a + r, b); g.lineTo(a, b + r); g.lineTo(a - r, b); g.closePath(); }
      else { g.moveTo(a, b - r); g.lineTo(a + r, b - r * 0.1); g.lineTo(a + r * 0.7, b + r); g.lineTo(a - r * 0.7, b + r); g.lineTo(a - r, b - r * 0.1); g.closePath(); }
      g.fillStyle = color;
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = '#120c08';
      g.stroke();
      return [a, b] as const;
    };
    for (const [i, s] of land.sites.entries()) if (land.seen.has(seenAt(s.x, s.z))) {
      const [a, b] = mark(s.x, s.z, land.looted.has(i) ? '#8d8577' : '#ffcf5a', 5.5, 'rombo');
      if (names) { g.font = '13px Georgia'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeText(s.name, a, b - 10); g.fillStyle = '#f6ecd8'; g.fillText(s.name, a, b - 10); }
    }
    for (const [k, b] of land.builds) if (b.piece === 'cama') { const p = spot(k); mark(p.x, p.z, k === view.me?.bed ? '#ff8a5c' : '#c9b89a', 5, 'casa'); }
    for (const d of view.drops) if (d.k === 'saco') mark(d.x, d.z, d.name === view.me?.name ? '#ff5a44' : '#d0ae78', 5, 'punto');
    for (const p of view.players) {
      const me = p.id === view.me?.id, [a, b] = put(p.x, p.z);
      g.save();
      g.translate(a, b);
      g.rotate(Math.PI * 1.25 - p.a);
      g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 5); g.lineTo(0, 2.5); g.lineTo(-5, 5); g.closePath();
      g.fillStyle = me ? '#fff' : COLORS[p.id];
      g.strokeStyle = '#120c08';
      g.lineWidth = 1.5;
      g.fill(); g.stroke();
      g.restore();
    }
  }

  // --- Avisos ---
  const toasts = new Map<string, { e: HTMLElement; n: number; t: number }>();
  function got(k: string, n: number) {
    const old = toasts.get(k), total = (old?.n ?? 0) + n, e = old?.e ?? el('div', 'toast');
    if (!old) $('#toasts').append(e);
    if (k === 'saco') e.replaceChildren(el('span', '', 'Has recuperado un saco'));
    else e.replaceChildren(img(k), el('b', '', `+${total}`), el('span', '', ITEMS[k as Item]));
    toasts.set(k, { e, n: total, t: 2.6 });
  }
  let sayLeft = 0;
  function say(message: string, seconds = 2.2) {
    text($('#say'), message);
    $('#say').hidden = false;
    sayLeft = seconds;
  }
  let titleLeft = 0, inSite = -1;
  function title(big: string, small: string) {
    text($('#title2 b'), big);
    text($('#title2 small'), small);
    $('#title2').hidden = false;
    $('#title2').getAnimations().forEach((a) => { a.cancel(); a.play(); });
    titleLeft = 3.6;
  }

  // --- Construcción ---
  const pieces = PIECE_LIST.map((k, i) => {
    const e = el('span');
    e.append(img(k), el('small', '', String((i + 1) % 10)));
    $('#pieces').append(e);
    return e;
  });
  let buildSign = '';
  function building(piece: Piece | null, me: Player | undefined, why: string | null, device: Device) {
    $('#build').hidden = !piece;
    $('#weapons').hidden = Boolean(piece);
    if (!piece || !me) return;
    const sign = `${piece}${JSON.stringify(me.bag)}${device}`;
    if (sign !== buildSign) {
      buildSign = sign;
      pieces.forEach((e, i) => e.classList.toggle('on', PIECE_LIST[i] === piece));
      const info = pieceInfo(piece);
      $('#piece').replaceChildren(el('b', '', info.name), items(me.bag, info.cost), el('span', '', info.note));
      const turn = info.slot === 'mueble';
      text($('#keys'), device === 'mando'
        ? `A poner · Y quitar${turn ? ' · X girar' : ''} · LB y RB elegir · B salir`
        : `Clic poner · Clic derecho quitar${turn ? ' · R girar' : ''} · Rueda elegir · B salir`);
    }
    text($('#why'), why ?? '');
  }

  // --- Paneles ---
  const panel = $('#panel');
  let open: string | null = null, panelSign = '';
  /** `bolsa`, o la clave de un taller, una hoguera o un cofre. */
  function show(what: string | null) {
    open = what;
    panelSign = '';
    panel.hidden = !what;
    if (!what) (document.activeElement as HTMLElement | null)?.blur();
  }
  const line = (name: string, label: string, note: string, extra: HTMLElement | null, onClick: (() => void) | null) => {
    const b = el('button', 'row') as HTMLButtonElement, words = el('div');
    words.append(el('b', '', label), el('small', '', note));
    b.append(img(name), words);
    if (extra) b.append(extra);
    if (onClick) b.addEventListener('click', onClick); else b.disabled = true;
    return b;
  };
  function drawPanel(view: View) {
    const me = view.me;
    if (!open || !me || !land) return;
    const b = land.builds.get(open);
    if ((open !== 'bolsa' && !b) || me.act === 'down') return show(null);
    if (open === 'bolsa') drawMap(big, 0, 0, 1.62, view, true);
    const sign = JSON.stringify([open, me.bag, me.up, me.armor, me.tools, b?.bag, me.food.map((f) => [f.k, Math.ceil(f.t / 60)])]);
    if (sign === panelSign) return;
    panelSign = sign;
    const at = [...panel.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
    const body = el('div', 'body'), head = el('h2', '', open === 'bolsa' ? 'Bolsa y mapa' : pieceInfo(b!.piece).name);
    const list = el('div', 'list');
    body.append(list);
    panel.classList.toggle('wide', open === 'bolsa' || b?.piece === 'cofre');
    const stock = (bag: Bag, note: (k: Item) => string, click: (k: Item) => (() => void) | null, empty: string) => {
      const keys = (Object.keys(ITEMS) as Item[]).filter((k) => bag[k]);
      return keys.length ? keys.map((k) => line(k, `${ITEMS[k]}  ×${bag[k]}`, note(k), null, click(k))) : [el('p', '', empty)];
    };
    const craft = (at: Station, key: string) => recipes(at, me).map((r) => line(r.icon, r.name, r.note, r.cost && items(me.bag, r.cost), r.cost ? () => act(['hacer', key, r.id]) : null));
    if (open === 'bolsa') {
      const byHand = craft('mano', 'mano');
      if (byHand.length) list.append(el('h3', '', 'Hacer a mano'), ...byHand, el('h3', '', 'Llevas'));
      const eat = (k: Item) => { const f = FOOD[k]; return f ? `Comer: +${f.hp} de vida${f.st ? ` y +${f.st} de energía` : ''}, ${f.time / 60} min` : k === 'carne' ? 'Cruda no se come: ásala en una hoguera' : 'Material'; };
      list.append(...stock(me.bag, eat, (k) => (FOOD[k] ? () => act(['comer', k]) : null), 'No llevas nada. Lo que lleves se queda en el suelo si caes.'));
      const map = el('div', 'chart');
      map.append(big, el('small', '', 'Rombo: ruina · Casa: cama · Punto rojo: tu saco'));
      body.append(map);
    } else if (b!.piece === 'cofre') {
      const key = open, mine = el('div', 'list');
      list.prepend(el('h3', '', 'En el cofre'));
      list.append(...stock(b!.bag!, () => 'Sacar', (k) => () => act(['sacar', key, k]), 'Vacío.'));
      mine.append(el('h3', '', 'Tu bolsa'), ...stock(me.bag, () => 'Guardar', (k) => () => act(['meter', key, k]), 'Vacía.'));
      body.prepend(mine);
    } else {
      list.append(...craft(b!.piece as Station, open));
    }
    const close = el('button', 'soft', 'Cerrar') as HTMLButtonElement;
    close.addEventListener('click', () => show(null));
    panel.replaceChildren(head, body, close);
    const buttons = [...panel.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    buttons[Math.max(0, Math.min(at, buttons.length - 1))]?.focus();
  }

  /** Qué hacer ahora, deducido de lo que ya se ha hecho. */
  function hint(me: Player, l: Land, d: Device) {
    const built = new Set([...l.builds.values()].map((b) => b.piece)), { madera = 0, piedra = 0 } = me.bag, key = KEY.obra[d];
    if (!me.tools[0] || !me.tools[1]) {
      const need = me.tools[0] ? { m: 3, p: 3, what: 'un pico' } : { m: 3, p: 2, what: 'un hacha' };
      return madera >= need.m && piedra >= need.p ? `Abre la bolsa (${KEY.bolsa[d]}) y haz ${need.what}` : `Recoge ramas y piedras sueltas para hacer ${need.what}: madera ${Math.min(need.m, madera)}/${need.m}, piedra ${Math.min(need.p, piedra)}/${need.p}`;
    }
    if (!built.has('taller')) return madera >= 10 && piedra >= 4 ? `Construye un taller: pulsa ${key}` : `Tala árboles y pica rocas: madera ${Math.min(10, madera)}/10, piedra ${Math.min(4, piedra)}/4`;
    if (!built.has('hoguera')) return `Construye una hoguera (${key}) para cocinar: comer sube tu vida`;
    if (!built.has('cama')) return `Construye una cama (${key}) y úsala: volverás ahí al caer`;
    if (!me.up[1] && !me.up[2]) return 'Haz una lanza o un arco en el taller. Los lobos dan cuero';
    const left = l.sites.length - l.looted.size;
    return left ? `Explora las ruinas: ${left === 1 ? 'queda 1 arca' : `quedan ${left} arcas`} con hierro` : 'Has saqueado todas las ruinas. Mejora tu base y tus armas';
  }

  let mapIn = 0;
  return {
    got, say, title, show, building,
    get open() { return open; },
    setLand(next: Land) {
      if (land?.seed !== next.seed) chart = null;
      land = next;
      chart ??= terrain.chart();
      seen = -1;
      inSite = -1;
      titleLeft = 0;
      $('#title2').hidden = true;
      for (const t of toasts.values()) t.e.remove();
      toasts.clear();
      show(null);
    },
    /** `use`: lo que hay a mano, ya en palabras. */
    update(view: View, dt: number, use: Prompt | null, device: Device) {
      const { me, players } = view;
      for (const [k, t] of toasts) if ((t.t -= dt) <= 0) { t.e.remove(); toasts.delete(k); }
      if (sayLeft > 0 && (sayLeft -= dt) <= 0) $('#say').hidden = true;
      if (titleLeft > 0 && (titleLeft -= dt) <= 0) $('#title2').hidden = true;
      if (me && land) {
        const top = maxHp(me);
        fill(hpBar, me.hp / top);
        text(hpBar.lastElementChild!, `${Math.ceil(me.hp)} / ${top}`);
        fill(stBar, me.st / maxSt(me));
        stBar.classList.toggle('low', me.st < WEAPONS[me.w].cost);
        weapons.forEach((e, i) => { e.classList.toggle('on', i === me.w); e.hidden = !me.up[i]; text(e.lastElementChild!, ROMAN[me.up[i]]); });
        tools.forEach((e, i) => { e.classList.toggle('none', !me.tools[i]); text(e.lastElementChild!, ROMAN[me.tools[i]]); });
        $('#down').hidden = me.act !== 'down';
        text($('#down small'), `Vuelves en ${Math.max(0, Math.ceil(RESPAWN - me.t))}. Tu bolsa se queda donde has caído.`);
        const bag = JSON.stringify(me.bag);
        if (bag !== bagSign) { bagSign = bag; $('#bag').replaceChildren(items(Object.fromEntries((Object.keys(ITEMS) as Item[]).filter((k) => me.bag[k]).map((k) => [k, me.bag[k]])))); }
        const food = JSON.stringify(me.food.map((f) => [f.k, Math.ceil(f.t / 60)]));
        if (food !== foodSign) {
          foodSign = food;
          $('#food').replaceChildren(...me.food.map((f) => { const e = el('span'); e.append(img(f.k), el('small', '', `${Math.ceil(f.t / 60)} min`)); return e; }));
        }
        text($('#hint'), hint(me, land, device));
        $('#prompt').hidden = !use;
        if (use) { text($('#prompt kbd'), KEY.usar[device]); text($('#prompt span'), use.text); text($('#prompt small'), use.note); fill($('#prompt .bar'), use.k ?? 0); }
        $('#prompt').classList.toggle('hold', use?.k !== undefined);
        $('#prompt kbd').hidden = use?.k === undefined && use?.note === '' && use.text.includes('necesitas');
        const i = land.sites.findIndex((s) => Math.hypot(s.x - me.x, s.z - me.z) < s.r + 1);
        if (i !== inSite) { inSite = i; if (i >= 0) title(land.sites[i].name, land.looted.has(i) ? 'Ya saqueado' : land.sites[i].ring > 1 ? 'Muy vigilado' : 'Vigilado'); }
        if ((mapIn -= dt) <= 0) { mapIn = 0.1; clouds(); drawMap(mini, me.x, me.z, 2.4, view, false); }
      }
      drawPanel(view);
      const others = players.filter((p) => p.id !== me?.id);
      for (const [id, e] of party) if (!others.some((p) => p.id === id)) { e.remove(); party.delete(id); }
      for (const p of others) {
        let e = party.get(p.id);
        if (!e) {
          e = el('div');
          e.innerHTML = '<span></span><div class="bar"><i></i></div>';
          (e.querySelector('i') as HTMLElement).style.background = COLORS[p.id];
          $('#party').append(e);
          party.set(p.id, e);
        }
        text(e.firstElementChild!, p.name);
        fill(e.lastElementChild!, p.hp / maxHp(p));
        e.classList.toggle('out', p.act === 'down');
      }
    },
  };
}
export type Ui = ReturnType<typeof createUi>;
