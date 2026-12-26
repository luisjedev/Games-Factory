// Interfaz durante la partida: barras, bolsa, mapa, avisos, construcción y paneles de taller, cocina y cofre.
import { COLORS } from './actors.ts';
import { FOOD, GEMS, GEM_LIST, ITEMS, MAX_LEVEL, PIECE_LIST, TOOLS, nameOf, pieceInfo, recipes, type Bag, type Gem, type Item, type Piece, type Station } from './items.ts';
import { SEEN, seenAt, spot, type Land } from './land.ts';
import { WAVES, WEAPONS, maxHp, maxSt, RESPAWN, type Act, type Player } from './sim.ts';
import { DUSK, NIGHT, dayOf, hour } from './noche.ts';
import { focusable } from './focus.ts';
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
/** Rumbo en palabras, con el norte arriba en la pantalla. */
export const heading8 = (a: number) => ['por el sur', 'por el sureste', 'por el este', 'por el noreste', 'por el norte', 'por el noroeste', 'por el oeste', 'por el suroeste'][((Math.round((a - Math.PI / 4) / (Math.PI / 4)) % 8) + 8) % 8];
/** Aviso de lo que hay a mano. `k`: progreso de lo que se hace manteniendo el botón. */
export type Prompt = { text: string; note: string; k?: number; /** Falta algo para poder hacerlo. */ no?: boolean; at: { x: number; y: number } };
export type Device = 'teclado' | 'mando';
const KEY = {
  usar: { teclado: 'E', mando: 'A' }, obra: { teclado: 'B', mando: 'Cruceta ↑' }, comer: { teclado: 'F', mando: 'Cruceta ↓' }, bolsa: { teclado: 'Tab', mando: 'Vista' },
};

export function createUi(icon: (name: string) => string, pieceIcon: (p: Piece) => string, terrain: Terrain, act: (a: Act) => boolean) {
  const icons = new Map<string, string>();
  for (const k of [...Object.keys(ITEMS), ...GEM_LIST]) icons.set(k, icon(`item_${k}`));
  for (const k of ['gladius', 'lanza', 'arco', 'hacha', 'pico']) icons.set(k, icon(k));
  for (const k of PIECE_LIST) icons.set(k, pieceIcon(k));
  const img = (name: string) => { const i = new Image(); i.src = icons.get(name)!; i.alt = ''; return i; };

  // --- Barras ---
  const weapons = WEAPONS.map((w, i) => {
    const e = el('span');
    e.append(img(['gladius', 'lanza', 'arco'][i]), el('small', '', String(i + 1)), el('em'), el('b'));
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
  let foodSign = '';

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
  big.width = big.height = 620;
  fog.width = fog.height = CHART;
  let chart: HTMLCanvasElement | null = null, land: Land | null = null, seen = -1;
  function clouds() {
    if (!land || land.seen.size === seen) return;
    seen = land.seen.size;
    const g = fog.getContext('2d')!;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#cfb583';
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
    g.fillStyle = '#cfb583';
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
      g.strokeStyle = '#3b2114';
      g.stroke();
      return [a, b] as const;
    };
    for (const [i, s] of land.sites.entries()) if (land.seen.has(seenAt(s.x, s.z))) {
      const [a, b] = mark(s.x, s.z, land.looted.has(i) ? '#8d8577' : '#ffcf5a', 5.5, 'rombo');
      if (names) { g.font = '700 14px Cinzel'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#ecdcb6'; g.strokeText(s.name, a, b - 10); g.fillStyle = '#3b2114'; g.fillText(s.name, a, b - 10); }
    }
    for (const [k, b] of land.builds) if (b.piece === 'cama') { const p = spot(k); mark(p.x, p.z, k === view.me?.bed ? '#ff8a5c' : '#c9b89a', 5, 'casa'); }
    for (const d of view.drops) if (d.k === 'saco') mark(d.x, d.z, d.name === view.me?.name ? '#ff5a44' : '#d0ae78', 5, 'punto');
    if (view.raid) { // por dónde viene el asedio: una flecha roja en el borde, o en su sitio si cabe
      const [a, b] = put(view.raid.x + Math.sin(view.raid.a) * 27, view.raid.z + Math.cos(view.raid.a) * 27), far = Math.hypot(a - half, b - half), k = Math.min(1, (half - 16) / far);
      g.save();
      g.translate(half + (a - half) * k, half + (b - half) * k);
      g.rotate(Math.PI * 1.75 - view.raid.a);
      g.beginPath(); g.moveTo(0, 9); g.lineTo(8, -7); g.lineTo(0, -3); g.lineTo(-8, -7); g.closePath();
      g.fillStyle = '#e0301e'; g.strokeStyle = '#3b0d08'; g.lineWidth = 2;
      g.fill(); g.stroke();
      g.restore();
    }
    for (const p of view.players) {
      const me = p.id === view.me?.id, [a, b] = put(p.x, p.z);
      g.save();
      g.translate(a, b);
      g.rotate(Math.PI * 1.25 - p.a);
      g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 5); g.lineTo(0, 2.5); g.lineTo(-5, 5); g.closePath();
      g.fillStyle = me ? '#fff' : COLORS[p.id];
      g.strokeStyle = '#3b2114';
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
    else e.replaceChildren(img(k), el('b', '', `+${total}`), el('span', '', nameOf(k as Item | Gem)));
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
  let open: string | null = null, panelSign = '', arm = -1; // `arm`: arma en la que se engarza
  /** `bolsa`, `mapa`, o la clave de un taller, una hoguera o un cofre. */
  function show(what: string | null) {
    if (what && what !== open) { panelSign = ''; arm = -1; }
    open = what;
    panel.hidden = !what;
    $('#hud').classList.toggle('panel', Boolean(what));
    if (!what) (document.activeElement as HTMLElement | null)?.blur();
  }
  const TABS = [['bolsa', 'Bolsa'], ['gemas', 'Gemas'], ['mapa', 'Mapa']] as const;
  /** Pasa a la pestaña siguiente o a la anterior. */
  function turn(by: number) {
    const i = TABS.findIndex(([k]) => k === open);
    if (i >= 0) show(TABS[(i + by + TABS.length) % TABS.length][0]);
  }
  const button = (cls: string, label: string, click: () => void) => {
    const b = el('button', cls, label) as HTMLButtonElement;
    b.addEventListener('click', click);
    return b;
  };
  /** Lo que se señala o tiene el foco se explica abajo. */
  let detail = el('div');
  function explain(b: HTMLElement, name: string, note: string) {
    const tell = () => detail.replaceChildren(el('b', '', name), el('span', '', note));
    b.addEventListener('focus', tell);
    b.addEventListener('pointerenter', tell);
    b.setAttribute('aria-label', `${name}. ${note}`);
    return b;
  }
  const slot = (icon: string, name: string, note: string, mark: string | HTMLElement, click = () => {}) => {
    const b = button('slot', '', click);
    b.append(img(icon), typeof mark === 'string' ? el('b', '', mark) : mark);
    return explain(b, name, note);
  };
  const row = (name: string, label: string, note: string, cost: Bag | null, bag: Bag, onClick: () => void) => {
    const b = button('row soft', '', onClick), words = el('div');
    words.append(el('b', '', label), el('small', '', note));
    b.append(img(name), words);
    if (cost) { b.append(items(bag, cost)); b.classList.toggle('poor', Object.entries(cost).some(([k, n]) => (bag[k as Item] ?? 0) < n)); }
    else b.disabled = true;
    return b;
  };
  const heading = (label: string, ...extra: HTMLElement[]) => { const h = el('h3', '', label); h.append(...extra); return h; };
  function grid(bag: Bag, note: (k: Item) => string, click: (k: Item) => void, room: number) {
    const g = el('div', 'grid'), keys = (Object.keys(ITEMS) as Item[]).filter((k) => bag[k]);
    g.append(...keys.map((k) => slot(k, `${ITEMS[k]} ×${bag[k]}`, note(k), String(bag[k]), () => click(k))));
    for (let i = keys.length; i < room; i++) g.append(el('div', 'slot free'));
    return g;
  }
  const foodNote = (k: Item) => {
    const f = FOOD[k];
    return f ? `Pulsa para comer: +${f.hp} de vida${f.st ? ` y +${f.st} de energía` : ''} durante ${f.time / 60} min` : k === 'carne' ? 'Cruda no se come: ásala en una hoguera' : 'Material para construir y fabricar';
  };

  function drawPanel(view: View) {
    const me = view.me;
    if (!open || !me || !land) return;
    const key = open, b = land.builds.get(key), tab = TABS.find(([k]) => k === key);
    if ((!tab && !b) || me.act === 'down') return show(null);
    if (key === 'mapa') drawMap(big, 0, 0, 2.18, view, true);
    const sign = JSON.stringify([key, me.bag, me.up, me.armor, me.tools, me.gems, me.set, key === 'gemas' && arm, b?.bag, me.food.map((f) => [f.k, Math.ceil(f.t / 60)])]);
    if (sign === panelSign) return;
    const first = panelSign === '';
    panelSign = sign;
    const was = focusable(panel).indexOf(document.activeElement as HTMLElement), scroll = panel.querySelector('.list')?.scrollTop ?? 0;
    const head = el('header'), body = el('div', 'body'), list = el('div', 'list');
    head.append(el('h2', '', tab ? tab[1] : pieceInfo(b!.piece).name));
    if (tab) head.append(...TABS.map(([k, label]) => button(`tab soft${k === key ? ' on' : ''}`, label, () => show(k))));
    const close = button('close soft', '✕', () => show(null));
    close.setAttribute('aria-label', 'Cerrar');
    head.append(close);
    detail = el('div', 'detail');
    panel.classList.toggle('wide', b?.piece === 'cofre');
    const craft = (at: Station, from: string) => recipes(at, me).map((r) => row(r.icon, r.name, r.note, r.cost, me.bag, () => act(['hacer', from, r.id])));
    if (key === 'mapa') {
      const map = el('div', 'chart');
      map.append(big, el('small', '', 'Rombo: ruina · Casa: cama · Punto rojo: tu saco'));
      body.append(map);
    } else if (key === 'bolsa') {
      const byHand = craft('mano', 'mano'), gear = el('div', 'grid');
      if (byHand.length) list.append(heading('Hacer a mano'), ...byHand);
      const worn = (icon: string, name: string, note: string, level: number, missing: string) => {
        const s = slot(icon, level ? `${name} ${ROMAN[level]}` : name, level ? note : missing, el('i', '', ROMAN[level]));
        s.classList.toggle('none', !level);
        return s;
      };
      gear.append(
        ...WEAPONS.map((w, i) => worn(['gladius', 'lanza', 'arco'][i], w.name, 'Arma. Se mejora en el taller', me.up[i], 'Se hace en el taller')),
        ...TOOLS.map((t, i) => worn(t.id, t.name, `${t.use}. Se usa sola y se mejora en el taller`, me.tools[i], 'Se hace a mano, aquí mismo')),
        worn('cuero', 'Coraza', `Recibes un ${me.armor === 2 ? 35 : 20} % menos de daño`, me.armor, 'Se hace en el taller con cuero y fibra'),
      );
      list.append(heading('Equipo'), gear, heading('Llevas'), grid(me.bag, foodNote, (k) => { if (FOOD[k]) act(['comer', k]); }, 14));
      body.append(list);
    } else if (key === 'gemas') {
      if (arm < 0 || !me.up[arm]) arm = me.w;
      WEAPONS.forEach((w, i) => {
        const line = el('div', `arm${i === arm ? ' on' : ''}`), name = ['gladius', 'lanza', 'arco'][i];
        const pick = slot(name, me.up[i] ? `${w.name} ${ROMAN[me.up[i]]}` : w.name, me.up[i] ? 'Pulsa para engarzar aquí las gemas que elijas abajo' : 'Aún no la tienes: se hace en el taller', '', () => { if (me.up[i]) arm = i; });
        pick.classList.toggle('none', !me.up[i]);
        line.append(pick, el('span', '', w.name));
        for (let n = 0; n < MAX_LEVEL; n++) {
          const g = me.set[i][n];
          if (n >= me.up[i]) { const s = explain(button('slot hole shut', ''  , () => {}), 'Hueco cerrado', `Se abre con el arma a nivel ${ROMAN[n + 1]}`); line.append(s); }
          else if (g) line.append(slot(g, GEMS[g].name, `${GEMS[g].note}. Pulsa para quitarla`, '', () => act(['gema', i, n, ''])));
          else line.append(explain(button('slot hole', '', () => { arm = i; }), 'Hueco libre', 'Elige una gema de abajo'));
        }
        list.append(line);
      });
      const loose = el('div', 'grid'), have = GEM_LIST.filter((g) => me.gems[g]);
      loose.append(...have.map((g) => slot(g, GEMS[g].name, GEMS[g].note, String(me.gems[g]), () => {
        const free = Array.from({ length: me.up[arm] }, (_, n) => n).find((n) => !me.set[arm][n]);
        act(['gema', arm, free ?? me.up[arm] - 1, g]);
      })));
      for (let i = have.length; i < GEM_LIST.length; i++) loose.append(el('div', 'slot free'));
      list.append(heading(`Gemas sueltas: van a tu ${WEAPONS[arm].name.toLowerCase()}`), loose);
      if (!have.length) list.append(el('p', '', 'Las gemas salen de las arcas de las ruinas, de los asedios y, a veces, de los enemigos.'));
      body.append(list);
    } else if (b!.piece === 'cofre') {
      const mine = el('div', 'list'), chest = b!.bag!, all = (from: Bag, ok: (k: Item) => boolean, kind: 'meter' | 'sacar') => () => {
        for (const k of Object.keys(from) as Item[]) if (ok(k) && !act([kind, key, k])) return;
      };
      mine.append(heading('Tu bolsa', button('soft', 'Guardar repetidos', all(me.bag, (k) => Boolean(chest[k]), 'meter')), ), grid(me.bag, () => 'Pulsa para guardarlo en el cofre', (k) => act(['meter', key, k]), 15));
      list.append(heading('En el cofre', button('soft', 'Sacar todo', all(chest, () => true, 'sacar'))), grid(chest, () => 'Pulsa para llevártelo', (k) => act(['sacar', key, k]), 15));
      body.append(mine, list);
    } else {
      list.append(...craft(b!.piece as Station, key));
      body.append(list);
    }
    panel.replaceChildren(head, body);
    if (body.querySelector('.slot')) panel.append(detail);
    const can = focusable(panel), start = can.indexOf((body.querySelector('button:not(:disabled):not(h3 button)') ?? close) as HTMLElement);
    can[first ? Math.max(0, start) : Math.max(0, Math.min(was, can.length - 1))]?.focus();
    list.scrollTop = scroll;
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
    if (![...l.builds.values()].some((b) => b.piece === 'estacas' || b.piece === 'muro')) return `Cerca tu base con estacas (${key}): algunas noches la atacan`;
    const left = l.sites.length - l.looted.size;
    return left ? `Explora las ruinas: ${left === 1 ? 'queda 1 arca' : `quedan ${left} arcas`} con hierro` : 'Has saqueado todas las ruinas. Mejora tu base y tus armas';
  }

  /** Hora del día y marcha del asedio. */
  function clock({ time, raid }: View) {
    const h = hour(time), night = h >= DUSK;
    text($('#day b'), `Día ${dayOf(time)}`);
    $('#day').classList.toggle('night', night);
    $('#raid').hidden = !raid;
    if (!raid) return;
    const left = Math.max(0, Math.ceil(raid.wave ? raid.t : h < NIGHT ? NIGHT - h : raid.t));
    text($('#raid b'), raid.wave ? `Oleada ${raid.wave} de ${WAVES}` : 'Asedio en camino');
    text($('#raid span'), raid.wave ? `${raid.left === 1 ? 'Queda 1 enemigo' : `Quedan ${raid.left} enemigos`}${raid.wave < WAVES ? ` · siguiente en ${left} s` : ''}` : `Llegan en ${left} s ${heading8(raid.a)}`);
  }

  let mapIn = 0;
  return {
    got, say, title, show, turn, building,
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
        stBar.style.setProperty('--coste', `${(WEAPONS[me.w].cost / maxSt(me)) * 100}%`);
        $('#hud').classList.toggle('hurt', me.act !== 'down' && me.hp < top * 0.3);
        weapons.forEach((e, i) => { e.classList.toggle('on', i === me.w); e.hidden = !me.up[i]; text(e.lastElementChild!, ROMAN[me.up[i]]);
          const set = me.set[i].map((g) => g ?? '').join();
          if (e.dataset.set !== set) { e.dataset.set = set; e.querySelector('em')!.replaceChildren(...me.set[i].filter((g) => g !== null).map((g) => { const d = el('i'); d.style.background = GEMS[g].color; return d; })); }
        });
        tools.forEach((e, i) => { e.classList.toggle('none', !me.tools[i]); text(e.lastElementChild!, ROMAN[me.tools[i]]); });
        $('#down').hidden = me.act !== 'down';
        text($('#down small'), `Vuelves en ${Math.max(0, Math.ceil(RESPAWN - me.t))}. Tu bolsa se queda donde has caído.`);
        const food = JSON.stringify(me.food.map((f) => [f.k, Math.ceil(f.t / 60)]));
        if (food !== foodSign) {
          foodSign = food;
          $('#food').replaceChildren(...me.food.map((f) => { const e = el('span'); e.append(img(f.k), el('small', '', `${Math.ceil(f.t / 60)} min`)); return e; }));
        }
        text($('#hint'), hint(me, land, device));
        $('#prompt').hidden = !use;
        if (use) { text($('#prompt kbd'), KEY.usar[device]); text($('#prompt span'), use.text); text($('#prompt small'), use.note); fill($('#prompt .bar'), use.k ?? 0); }
        $('#prompt').classList.toggle('hold', use?.k !== undefined);
        if (use) $('#prompt').style.transform = `translate(${use.at.x.toFixed(1)}px, ${use.at.y.toFixed(1)}px) translate(-50%, -100%)`;
        $('#prompt').classList.toggle('no', Boolean(use?.no));
        $('#prompt kbd').hidden = Boolean(use?.no);
        const i = land.sites.findIndex((s) => Math.hypot(s.x - me.x, s.z - me.z) < s.r + 1);
        if (i !== inSite) { inSite = i; if (i >= 0) title(land.sites[i].name, land.looted.has(i) ? 'Ya saqueado' : land.sites[i].ring > 1 ? 'Muy vigilado' : 'Vigilado'); }
        if ((mapIn -= dt) <= 0) { mapIn = 0.1; clouds(); drawMap(mini, me.x, me.z, 2.4, view, false); }
      }
      clock(view);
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
