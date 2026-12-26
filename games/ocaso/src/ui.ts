// Interfaz durante la partida: barras, bolsa, mapa, avisos, construcción y paneles de taller, cocina y cofre.
import { COLORS, gearShape } from './actors.ts';
import { ARMS, FAMILIES, GEAR, PACK, ROMAN, SLOTS, SLOT_NAMES, blockOf, compare, fitsSlot, gearName, gearNote, homeOf, isGear, make, statsOf, tellStats, upgradeCost, type Family, type Gear, type Slot } from './equipo.ts';
import { offersOf } from './mercader.ts';
import { BATCH, FOOD, GEMS, GEM_LIST, ITEMS, MAX_LEVEL, POWER, PIECE_LIST, ROD, TOOLS, foodNote, nameOf, pieceInfo, readyOf, recipeOf, recipes, timed, type Bag, type Gem, type Item, type Piece, type Station } from './items.ts';
import { SEEN, seenAt, spot, type Land, type Vec } from './land.ts';
import { ruinOf } from './ruinas.ts';
import { CAVES, caveAt, type Den } from './cuevas.ts';
import { GREED, MAX_LOAD, NEED, PASS, REFILL, ROLL_TIME, WAVES, isBoss, ruined, stock, maxHp, maxSt, priceFor, specialCost, statsFor, RESPAWN, type Act, type Player, type Roll } from './sim.ts';
import { BRANCHES, TALENTS, TOP_LEVEL, TREES, TREE_LIST, before, inBranch, levelOf, pointsLeft, treeOf, whyNot, type Branch, type Tree } from './talentos.ts';
import { RARITIES, gearRarity, rarityOf } from './rareza.ts';
import { DUSK, NIGHT, dayOf, hour } from './noche.ts';
import { focusable } from './focus.ts';
import type * as THREE from 'three';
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
/** Rumbo en palabras, con el norte arriba en la pantalla. */
export const heading8 = (a: number) => ['por el sur', 'por el sureste', 'por el este', 'por el noreste', 'por el norte', 'por el noroeste', 'por el oeste', 'por el suroeste'][((Math.round((a - Math.PI / 4) / (Math.PI / 4)) % 8) + 8) % 8];
/** Aviso de lo que hay a mano. `k`: progreso de lo que se hace manteniendo el botón. */
export type Prompt = { text: string; note: string; k?: number; /** Falta algo para poder hacerlo. */ no?: boolean; /** Sin papiro: solo la tecla y el texto. */ bare?: boolean; at: { x: number; y: number } };
export type Device = 'teclado' | 'mando';
const KEY = {
  usar: { teclado: 'E', mando: 'A' }, obra: { teclado: 'B', mando: 'Cruceta ↑' }, comer: { teclado: 'F', mando: 'Cruceta ↓' }, bolsa: { teclado: 'Tab', mando: 'Vista' }, equipo: { teclado: 'C', mando: 'Vista y RB' }, talentos: { teclado: 'T', mando: 'Vista y RB' },
};

export function createUi(icon: (name: string, custom?: THREE.BufferGeometry) => string, pieceIcon: (p: Piece) => string, terrain: Terrain, act: (a: Act) => boolean, portrait: (me: Player) => HTMLCanvasElement) {
  // La interfaz está medida para 800 px de alto: en monitores mayores crece con la ventana.
  const fit = () => document.documentElement.style.setProperty('--ui', Math.max(1, Math.min(2.5, innerHeight / 800, innerWidth / 1280)).toFixed(3));
  fit();
  addEventListener('resize', fit);
  const icons = new Map<string, string>();
  for (const k of [...Object.keys(ITEMS), ...GEM_LIST]) icons.set(k, icon(`item_${k}`));
  for (const k of ['hacha', 'pico', 'cana', 'saco']) icons.set(k, icon(k));
  for (const k of Object.keys(GEAR)) icons.set(k, icon(k, gearShape(k, GEAR[k].slot)));
  for (const k of PIECE_LIST) icons.set(k, pieceIcon(k));
  const img = (name: string) => { const i = new Image(); i.src = icons.get(name)!; i.alt = ''; return i; };

  /** Tiñe algo con el color de su rareza: el borde, y el nombre en el cartel. */
  const rim = <T extends HTMLElement>(e: T, rare: number) => { e.style.setProperty('--q', RARITIES[rare].color); e.dataset.q = RARITIES[rare].name; return e; };
  // --- Barras ---
  const weapons = ARMS.map((_, i) => {
    const e = el('span');
    e.append(new Image(), el('small', '', String(i + 1)), el('em'), el('b'));
    $('#weapons').append(e);
    return e;
  });
  let xpSign = '';
  const tools = TOOLS.map((t) => {
    const e = el('span');
    e.append(img(t.id), el('b'));
    e.title = `${t.name}: ${t.use.toLowerCase()}`;
    $('#tools').append(e);
    return e;
  });
  for (const [id, k] of [['#level', 'espada'], ['#craft', 'hacha']]) $(id).querySelector('img')!.src = icons.get(k)!;
  const hpBar = $('#me .hp'), stBar = $('#me .st'), party = new Map<number, HTMLElement>();
  let foodSign = '';

  /** Fila de objetos con su cantidad; con `need`, lo que falta sale en rojo. */
  function items(bag: Bag, need?: Bag) {
    const row = el('div', 'items');
    for (const [k, n] of Object.entries(need ?? bag)) {
      const have = bag[k as Item] ?? 0, cell = el('span', need && have < n ? 'item short' : 'item');
      cell.append(img(k), el('b', '', need ? `${have}/${n}` : String(n)));
      cell.title = ITEMS[k as Item];
      rim(cell, rarityOf({ k }));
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
  /** Centro y escala con los que una cueva entera cabe en el mapa grande. */
  function frame({ rooms }: Den): [number, number, number] {
    const span = (f: (o: Vec) => number) => { const l = Math.min(...rooms.map((o) => f(o) - o.r * Math.SQRT2)), h = Math.max(...rooms.map((o) => f(o) + o.r * Math.SQRT2)); return [(l + h) / 2, (h - l) / 2]; };
    const [u, wide] = span((o) => o.x - o.z), [v, tall] = span((o) => o.x + o.z);
    return [(u + v) / 2, (v - u) / 2, Math.min(5, (big.width / 2 - 14) / (Math.max(wide, tall) * Math.SQRT1_2))];
  }
  /** El mapa se gira 45° para que «arriba» coincida con la pantalla. */
  function drawMap(c: HTMLCanvasElement, x: number, z: number, scale: number, view: View, names: boolean) {
    const g = c.getContext('2d')!, S = c.width, half = S / 2;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#cfb583';
    g.fillRect(0, 0, S, S);
    if (!land || !chart) return;
    const den = land.dens[caveAt({ x, z })];
    if (den) { // bajo tierra: las salas y los pasillos de la cueva
      const at = (px: number, pz: number): [number, number] => [half + (px - x - (pz - z)) * Math.SQRT1_2 * scale, half + (px - x + (pz - z)) * Math.SQRT1_2 * scale];
      g.fillStyle = '#4a3a30'; g.fillRect(0, 0, S, S);
      g.strokeStyle = g.fillStyle = '#b99c6b'; g.lineWidth = 5 * scale; g.lineJoin = 'round';
      g.beginPath(); for (const o of den.rooms) g.lineTo(...at(o.x, o.z)); g.stroke();
      den.rooms.forEach((o, i) => { g.beginPath(); g.arc(...at(o.x, o.z), o.r * scale, 0, 7); g.fillStyle = i === den.rooms.length - 1 ? '#c98a5a' : '#b99c6b'; g.fill(); });
      for (const p of view.players) if (caveAt(p) === den.i) { g.beginPath(); g.arc(...at(p.x, p.z), 4, 0, 7); g.fillStyle = COLORS[p.id]; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.fill(); g.stroke(); }
      return;
    }
    g.translate(half, half);
    g.rotate(Math.PI / 4);
    g.scale(scale, scale);
    g.translate(-x - CHART / 2, -z - CHART / 2);
    g.drawImage(chart, 0, 0);
    g.drawImage(fog, -1, -1, CHART + 2, CHART + 2); // un pelo más grande: si no, se ve el borde del dibujo
    g.setTransform(1, 0, 0, 1, 0, 0);
    const put = (px: number, pz: number): [number, number] => [half + (px - x - (pz - z)) * Math.SQRT1_2 * scale, half + (px - x + (pz - z)) * Math.SQRT1_2 * scale];
    const mark = (px: number, pz: number, color: string, r: number, shape: 'punto' | 'rombo' | 'casa' | 'cuernos' | 'cueva') => {
      const [a, b] = put(px, pz);
      g.beginPath();
      if (shape === 'punto') g.arc(a, b, r, 0, 7);
      else if (shape === 'cuernos') { // cabeza de toro
        g.moveTo(a - r * 1.5, b - r * 1.3); g.quadraticCurveTo(a - r * 1.2, b - r * 0.3, a, b - r * 0.4); g.quadraticCurveTo(a + r * 1.2, b - r * 0.3, a + r * 1.5, b - r * 1.3);
        g.quadraticCurveTo(a + r * 1.7, b + r * 0.3, a + r * 0.7, b + r * 0.3); g.lineTo(a + r * 0.3, b + r * 1.3); g.lineTo(a - r * 0.3, b + r * 1.3); g.lineTo(a - r * 0.7, b + r * 0.3); g.quadraticCurveTo(a - r * 1.7, b + r * 0.3, a - r * 1.5, b - r * 1.3);
      } else if (shape === 'cueva') { g.arc(a, b, r, Math.PI, 0); g.lineTo(a + r, b + r * 0.8); g.lineTo(a - r, b + r * 0.8); g.closePath();
      } else if (shape === 'rombo') { g.moveTo(a, b - r); g.lineTo(a + r, b); g.lineTo(a, b + r); g.lineTo(a - r, b); g.closePath(); }
      else { g.moveTo(a, b - r); g.lineTo(a + r, b - r * 0.1); g.lineTo(a + r * 0.7, b + r); g.lineTo(a - r * 0.7, b + r); g.lineTo(a - r, b - r * 0.1); g.closePath(); }
      g.fillStyle = color;
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = '#3b2114';
      g.stroke();
      return [a, b] as const;
    };
    for (const [i, s] of land.sites.entries()) if (land.seen.has(seenAt(s.x, s.z))) {
      const [a, b] = mark(s.x, s.z, land.looted.has(i) ? '#8d8577' : i === land.lair && !land.looted.has(i) ? '#ff6a4a' : '#ffcf5a', i === land.lair ? 6.5 : 5.5, i === land.lair ? 'cuernos' : 'rombo');
      if (names) { g.font = '700 14px Cinzel'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#ecdcb6'; g.strokeText(s.name, a, b - 10); g.fillStyle = '#3b2114'; g.fillText(s.name, a, b - 10); if (s.kind) { g.font = '600 13px Alegreya'; g.strokeText(ruinOf(s.kind).name, a, b + 21); g.fillText(ruinOf(s.kind).name, a, b + 21); } }
    }
    for (const [k, b] of land.builds) if (b.piece === 'cama') { const p = spot(k); mark(p.x, p.z, k === view.me?.bed ? '#ff8a5c' : '#c9b89a', 5, 'casa'); }
    if (land.stall) mark(land.stall.x, land.stall.z, '#b98be0', 6, 'casa');
    land.mouths.forEach((o, i) => { if (land!.seen.has(seenAt(o.x, o.z))) mark(o.x, o.z, land!.caves[i].at ? '#8d8577' : '#7fb2c9', 5.5, 'cueva'); });
    for (const d of view.drops) if (d.k === 'saco') mark(d.x, d.z, d.tag && d.tag === view.me?.tag ? '#ff5a44' : '#d0ae78', 5, 'punto');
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
    else e.replaceChildren(img(k), el('b', '', `+${total}`), el('span', '', isGear(k) ? GEAR[k].name : nameOf(k as Item | Gem)));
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
    e.title = pieceInfo(k).name;
    e.append(img(k), el('small', '', i < 10 ? String((i + 1) % 10) : ''));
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
  let open: string | null = null, panelSign = '', arm = 0; // `arm`: arma en la que se engarza
  let pick: Slot | null = null, scrapping = false, bench = 0, grove: Tree = 'xp'; // ranura elegida, deshacer piezas, sección del taller y árbol de talentos
  const ROW = 82; // alto de cada fila del árbol de talentos
  const BENCH = ['Armas', 'Armadura', 'Joyas', 'Mejorar'];
  /** `bolsa`, `mapa`, o la clave de un taller, una hoguera o un cofre. */
  function show(what: string | null) {
    if (what && what !== open) { panelSign = ''; pick = null; scrapping = false; bench = 0; }
    open = what;
    hush();
    panel.hidden = !what;
    $('#hud').classList.toggle('panel', Boolean(what));
    if (!what) (document.activeElement as HTMLElement | null)?.blur();
  }
  const TABS = [['bolsa', 'Bolsa'], ['equipo', 'Equipo'], ['gemas', 'Gemas'], ['talentos', 'Talentos'], ['mapa', 'Mapa']] as const;
  /** Pasa a la pestaña siguiente o a la anterior. */
  function turn(by: number) {
    const i = TABS.findIndex(([k]) => k === open);
    if (i >= 0) show(TABS[(i + by + TABS.length) % TABS.length][0]);
    else if (land?.builds.get(open ?? '')?.piece === 'taller') { bench = (bench + by + BENCH.length) % BENCH.length; panelSign = ''; }
  }
  const button = (cls: string, label: string, click: () => void) => {
    const b = el('button', cls, label) as HTMLButtonElement;
    b.addEventListener('click', click);
    return b;
  };
  /** Lo que se señala con el ratón, o tiene el foco con teclado y mando, se explica en un cartel flotante a su lado. */
  const tip = $('#tip');
  let mouse = true, pad = false;
  addEventListener('pointermove', () => { mouse = true; });
  addEventListener('keydown', (e) => { if (e.key.startsWith('Arrow')) mouse = false; }, true); // abrir un panel con su tecla no saca el cartel
  const hush = () => { tip.hidden = true; };
  function explain(b: HTMLElement, name: string, note: string, extra = '', bad = false, change: [string, boolean][] = []) {
    const tell = () => {
      const foot = el('em', bad ? 'bad' : '', extra), rare = b.dataset.q;
      tip.style.setProperty('--q', b.style.getPropertyValue('--q'));
      tip.replaceChildren(el('b', '', name), ...(rare ? [el('i', '', rare)] : []), el('span', '', note), ...(extra ? [foot] : []), ...(change.length ? [el('em', 'vs', 'Al ponértela:')] : []), ...change.map(([t, good]) => el('em', good ? '' : 'bad', t)));
      tip.hidden = false;
      tip.classList.toggle('side', pad);
      const r = b.getBoundingClientRect(), t = tip.getBoundingClientRect(), x = Math.max(8, Math.min(innerWidth - t.width - 8, r.left + r.width / 2 - t.width / 2)), over = r.top - t.height - 10;
      // Con mando, al lado del panel si cabe: encima taparía lo siguiente que se quiere mirar.
      const p = panel.getBoundingClientRect();
      if (pad && p.right + t.width + 20 < innerWidth) { tip.style.translate = `calc(${p.right + 12}px / var(--ui)) calc(${Math.max(8, Math.min(innerHeight - t.height - 8, r.top))}px / var(--ui))`; return; }
      tip.style.translate = `calc(${x}px / var(--ui)) calc(${over > 8 ? over : r.bottom + 10}px / var(--ui))`;
    };
    // El foco puede desplazar la lista: se coloca cuando ya está quieta.
    b.addEventListener('focus', () => { if (!mouse || pad) requestAnimationFrame(() => { if (document.activeElement === b) tell(); }); });
    b.addEventListener('blur', hush);
    b.addEventListener('pointerenter', tell);
    b.addEventListener('pointerleave', hush);
    b.setAttribute('aria-label', [name, note, extra, ...change.map(([t]) => t)].filter(Boolean).join('. '));
    return b;
  }
  const slot = (icon: string, name: string, note: string, mark: string | HTMLElement, click = () => {}, change: [string, boolean][] = []) => {
    const b = button('slot', '', click);
    b.append(img(icon), typeof mark === 'string' ? el('b', '', mark) : mark);
    return explain(b, name, note, '', false, change);
  };
  /** Ranura vacía, con la silueta de lo que va en ella. */
  const empty = (s: Slot, click = () => {}) => { const b = button('slot bare', '', click); b.append(img({ collar: 'sol', abalorio: 'fortuna', arma1: 'espada', arma2: 'espada' }[s as string] ?? `${s}_hierro`)); return explain(b, `${SLOT_NAMES[s]}: nada`, 'Pulsa para ver lo que puedes ponerte aquí'); };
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
    g.append(...keys.map((k) => rim(slot(k, `${ITEMS[k]} ×${bag[k]}`, note(k), String(bag[k]), () => click(k)), rarityOf({ k }))));
    for (let i = keys.length; i < room; i++) g.append(el('div', 'slot free'));
    return g;
  }
  const bagNote = (k: Item) => {
    return FOOD[k] ? `Pulsa para comer: ${foodNote(k)}` : k === 'carne' || k === 'pescado' ? 'Crudo no se come: hazlo en una hoguera' : k === 'mineral' ? 'Fúndelo en un horno para hacer lingotes' : 'Material para construir y fabricar';
  };

  let cooking: ((time: number) => void) | null = null; // lo que cambia cada segundo sin rehacer el panel
  function drawPanel(view: View) {
    const me = view.me;
    if (!open || !me || !land) return;
    const key = open, b = land.builds.get(key), tab = TABS.find(([k]) => k === key);
    const stall = key === 'puesto' ? land.stall : null;
    if ((!tab && !b && !stall) || me.act === 'down') return show(null);
    if (key === 'mapa') { const den = land.dens[caveAt(me)]; if (den) drawMap(big, ...frame(den), view, true); else drawMap(big, 0, 0, 2.18, view, true); }
    const bag = b?.piece === 'cofre' ? me.bag : stock(land, me.bag, key);
    const broken = b?.piece === 'taller' ? ruined(land, key, me) : { keys: [], cost: {} };
    const sign = JSON.stringify([key, me.bag, me.load, bag, broken, me.eq, me.pack, me.hand, me.tools, me.gems, me.xp, me.oficio, me.tal, grove, arm, pick, scrapping, bench, stall, b?.bag, b?.job, b?.job && readyOf(b.job, recipeOf(b.piece as Station, b.job.k).secs!, view.time), me.food.map((f) => [f.k, Math.ceil(f.t / 60)])]);
    if (sign === panelSign) return cooking?.(view.time);
    const first = panelSign === '';
    cooking = null;
    panelSign = sign;
    const held = panel.contains(document.activeElement) ? document.activeElement as HTMLElement : null, was = held?.getBoundingClientRect(), what = held && same(held);
    const scrolls = [...panel.querySelectorAll('.list')].map((l) => l.scrollTop);
    const head = el('header'), body = el('div', 'body'), list = el('div', 'list');
    head.append(el('h2', '', tab ? tab[1] : stall ? 'Mercader' : pieceInfo(b!.piece).name));
    const shoulder = (k: string) => el('kbd', '', k);
    if (tab) head.append(shoulder('LB'), ...TABS.map(([k, label]) => button(`tab soft${k === key ? ' on' : ''}`, label, () => show(k))), shoulder('RB'));
    if (b?.piece === 'taller') head.append(shoulder('LB'), ...BENCH.map((label, i) => button(`tab soft${i === bench ? ' on' : ''}`, label, () => { bench = i; })), shoulder('RB'));
    const close = button('close soft', '✕', () => show(null));
    close.setAttribute('aria-label', 'Cerrar');
    head.append(shoulder('B'), close);
    panel.classList.toggle('pad', pad);
    hush();
    panel.classList.toggle('wide', b?.piece === 'cofre' || b?.piece === 'hoguera' || b?.piece === 'horno' || stall !== null || key === 'talentos');
    const craft = (at: Station, from: string) => recipes(at, me).map((r) => row(r.icon, r.name, r.note, r.cost && at === 'taller' ? priceFor(me, r.cost) : r.cost, bag, () => act(['hacer', from, r.id])));
    if (key === 'mapa') {
      const map = el('div', 'chart');
      map.append(big, el('small', '', `Rombo: ruina · Arco azul: cueva · Cuernos: el Minotauro · Casa: cama · ${land.stall ? 'Casa violeta: mercader · ' : ''}Punto rojo: tu saco`));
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
        ...TOOLS.map((t, i) => worn(t.id, t.name, `${t.use}. Se usa sola y se mejora en el taller`, me.tools[i], 'Se hace a mano, aquí mismo')),
      );
      list.append(heading('Herramientas'), gear, heading('Llevas'), grid(me.bag, bagNote, (k) => { if (FOOD[k]) act(['comer', k]); }, 14));
      if (me.load.length) {
        const carried = el('div', 'grid');
        carried.append(...me.load.map((s, i) => slot('saco', `Saco de ${s.name}`, `Solo ${s.name} puede abrirlo. Pulsa para dejarlo en el suelo, a tu lado`, '', () => act(['soltar', i]))));
        list.prepend(heading(`Sacos de compañeros: ${me.load.length} de ${MAX_LOAD}`), carried);
      }
      body.append(list);
    } else if (key === 'equipo') {
      const doll = el('div', 'doll'), column = (names: Slot[]) => { const c = el('div'); c.append(...names.map(place)); return c; };
      const place = (s: Slot) => {
        const g = me.eq[s], on = () => { if (pick === s && g) act(['guardar', s]); else pick = s; };
        const e = g ? slot(g.k, `${SLOT_NAMES[s]}: ${gearName(g)}`, `${gearNote(g)}. ${pick === s ? 'Pulsa otra vez para quitarla' : 'Pulsa para cambiarla'}`, el('i', '', ROMAN[g.n]), on) : empty(s, on);
        e.classList.toggle('on', pick === s);
        return g ? rim(e, gearRarity(g)) : e;
      };
      const face = el('figure'), arms = el('div', 'arms');
      arms.append(...ARMS.map(place));
      face.append(portrait(me), arms);
      doll.append(column(['casco', 'hombreras', 'pecho', 'guantes']), face, column(['collar', 'abalorio', 'pantalones', 'botas']));
      const bonus = tellStats({ ...statsFor(me), hp: 0, st: 0 }), sum = el('p', 'sum', `Vida ${maxHp(me)} · Energía ${maxSt(me)}${bonus ? ` · ${bonus}` : ''}`);
      const fits = me.pack.map((g, i) => ({ g, i })).filter(({ g }) => !pick || fitsSlot(g.k, pick)), bag = el('div', 'grid');
      bag.append(...fits.map(({ g, i }) => {
        const to = pick ?? homeOf(me, g.k), s = slot(g.k, gearName(g), scrapping ? `Pulsa para deshacerla y recuperar ${me.tal.includes('tasador') ? 'tres cuartos' : 'la mitad'} de los materiales` : `${gearNote(g)}. Pulsa para llevarla en: ${SLOT_NAMES[to].toLowerCase()}`, el('i', '', ROMAN[g.n]), () => act(scrapping ? ['deshacer', i] : ['equipar', i, to]), scrapping || GEAR[g.k].slot === 'arma' ? [] : compare(statsFor(me), statsFor({ ...me, eq: { ...me.eq, [to]: g } })));
        s.classList.toggle('scrap', scrapping);
        return rim(s, gearRarity(g));
      }));
      for (let i = fits.length; i < 7; i++) bag.append(el('div', 'slot free'));
      const mode = button(`soft${scrapping ? ' on' : ''}`, scrapping ? 'Terminar' : 'Deshacer piezas', () => { scrapping = !scrapping; });
      const every = button('soft', 'Ver todo', () => { pick = null; });
      list.append(doll, sum, heading(pick ? `Para ${SLOT_NAMES[pick].toLowerCase()}` : `Sueltas: ${me.pack.length} de ${PACK}`, ...(pick ? [every] : []), mode), bag);
      if (!me.pack.length) list.append(el('p', '', 'Armas, armadura y joyas se hacen en el taller. Las arcas también guardan piezas.'));
      body.append(list);
    } else if (key === 'gemas') {
      if (!me.eq[ARMS[arm]]) arm = me.hand;
      ARMS.forEach((s, i) => {
        const g = me.eq[s], line = el('div', `arm${i === arm ? ' on' : ''}`);
        if (!g) { line.append(empty(s), el('span', '', SLOT_NAMES[s])); list.append(line); return; }
        line.append(rim(slot(g.k, gearName(g), 'Pulsa para engarzar aquí las gemas que elijas abajo', '', () => { arm = i; }), gearRarity(g)), el('span', '', gearName(g)));
        for (let n = 0; n < MAX_LEVEL; n++) {
          const gem = g.g![n];
          if (n >= g.n) line.append(explain(button('slot hole shut', '', () => {}), 'Hueco cerrado', `Se abre con el arma a nivel ${ROMAN[n + 1]}`));
          else if (gem) line.append(rim(slot(gem, GEMS[gem].name, `${GEMS[gem].note}. Pulsa para quitarla`, '', () => act(['gema', i, n, ''])), rarityOf({ k: gem })));
          else line.append(explain(button('slot hole', '', () => { arm = i; }), 'Hueco libre', 'Elige una gema de abajo'));
        }
        list.append(line);
      });
      const target = me.eq[ARMS[arm]]!, loose = el('div', 'grid'), have = GEM_LIST.filter((g) => me.gems[g]);
      loose.append(...have.map((g) => rim(slot(g, GEMS[g].name, GEMS[g].note, String(me.gems[g]), () => {
        const free = Array.from({ length: target.n }, (_, n) => n).find((n) => !target.g![n]);
        act(['gema', arm, free ?? target.n - 1, g]);
      }), rarityOf({ k: g }))));
      for (let i = have.length; i < GEM_LIST.length; i++) loose.append(el('div', 'slot free'));
      list.append(heading(`Gemas sueltas: van a ${GEAR[target.k].name.toLowerCase()}`), loose);
      if (!have.length) list.append(el('p', '', 'Las gemas salen de las arcas de las ruinas, de los asedios y, a veces, de los enemigos.'));
      body.append(list);
    } else if (key === 'talentos') {
      const both = el('div', 'groves');
      both.append(...TREE_LIST.map((t) => {
        const l = levelOf(me[t]), left = pointsLeft(me, t), s = button(`grove soft${t === grove ? ' on' : ''}`, '', () => { grove = t; }), bar = el('div', 'bar xp');
        bar.append(el('i'), el('span', '', l.n < TOP_LEVEL ? `${l.have} / ${l.need}` : 'Nivel máximo'));
        fill(bar, l.have / l.need);
        s.append(el('b', '', `${TREES[t]} · nivel ${l.n}`), el('small', left ? 'new' : '', left === 1 ? '1 punto por usar' : left ? `${left} puntos por usar` : 'Sin puntos'), bar);
        return s;
      }));
      const tree = el('div', 'tree');
      for (const k of (Object.keys(BRANCHES) as Branch[]).filter((o) => BRANCHES[o].tree === grove)) {
        const col = el('div'), net = el('div', 'net'), lines: string[] = [], [X, Y] = [(c: number) => 50 + c * 100, (r: number) => r * ROW + 28];
        for (const t of inBranch(k)) {
          const { icon, name, note, at: [r, c] } = TALENTS[t], has = me.tal.includes(t), why = has ? null : whyNot(me, t), s = button(`talent${has ? ' has' : why ? ' shut' : ' free'}`, '', () => act(['talento', t]));
          for (const o of before(t)) {
            const [r0, c0] = TALENTS[o].at;
            lines.push(`<path class="${has && me.tal.includes(o) ? 'lit' : ''}" d="M${X(c0)} ${Y(r0)}V${Y(r) - 34}H${X(c)}V${Y(r)}"/>`);
          }
          s.style.gridArea = `${r + 1} / ${c + 1}`;
          s.append(img(icon), el('b', '', name));
          net.append(explain(s, name, note, has ? 'Aprendido' : why ?? 'Pulsa para aprenderlo', Boolean(why)));
        }
        lines.sort((a, b) => Number(a.includes('lit')) - Number(b.includes('lit'))); // las encendidas, encima
        net.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 300 ${ROW * 4}" preserveAspectRatio="none" aria-hidden="true">${lines.join('')}</svg>`);
        const title = el('h4', '', BRANCHES[k].name);
        title.append(el('small', '', BRANCHES[k].about));
        col.append(title, net, el('small', 'one', 'De las tres últimas, solo una'));
        tree.append(col);
      }
      const spent = me.tal.some((t) => treeOf(t) === grove);
      list.append(both, tree, heading(grove === 'xp' ? 'Sube peleando, saqueando ruinas y aguantando asedios' : 'Sube recolectando, fabricando, cocinando, cazando y pescando', ...(spent ? [button('soft', 'Repartir de nuevo', () => act(['olvidar', grove]))] : [])));
      body.append(list);
    } else if (stall) {
      list.append(el('p', '', 'Cambia cosas tuyas por las suyas. Se va al anochecer, y otro día traerá otras'), ...offersOf(land.seed, stall.day).map(({ get, want }, i) => {
        const left = stall.left[i], stock = left > 0 ? (left === 1 ? 'Le queda 1' : `Le quedan ${left}`) : 'Agotado';
        const [icon, label, note] = 'item' in get ? [get.item, `${get.n} × ${ITEMS[get.item]}`, stock] : 'gem' in get ? [get.gem, GEMS[get.gem].name, `${stock} · ${GEMS[get.gem].note}`] : [get.gear.k, gearName(get.gear), `${stock} · ${gearNote(get.gear)}`];
        const line = rim(row(icon, label, note, want, me.bag, () => act(['trocar', i])), rarityOf('item' in get ? { k: get.item } : 'gem' in get ? { k: get.gem } : { k: 'pieza', gear: get.gear }));
        line.classList.toggle('poor', left < 1 || Object.entries(want).some(([k, n]) => (me.bag[k as Item] ?? 0) < n));
        return line;
      }));
      body.append(list);
    } else if (b!.piece === 'cofre') {
      const mine = el('div', 'list'), chest = b!.bag!, all = (from: Bag, ok: (k: Item) => boolean, kind: 'meter' | 'sacar') => () => {
        for (const k of Object.keys(from) as Item[]) if (ok(k) && !act([kind, key, k])) return;
      };
      mine.append(heading('Tu bolsa', button('soft', 'Guardar repetidos', all(me.bag, (k) => Boolean(chest[k]), 'meter')), ), grid(me.bag, () => 'Pulsa para guardarlo en el cofre', (k) => act(['meter', key, k]), 15));
      list.append(heading('En el cofre', button('soft', 'Sacar todo', all(chest, () => true, 'sacar'))), grid(chest, () => 'Pulsa para llevártelo', (k) => act(['sacar', key, k]), 15));
      body.append(mine, list);
    } else if (b!.piece === 'taller') {
      const all = Object.keys(GEAR).filter((k) => !GEAR[k].rare), make1 = (k: string) => rim(row(k, GEAR[k].name, gearNote(make(k)), priceFor(me, GEAR[k].cost), bag, () => act(['hacer', key, k])), gearRarity(make(k)));
      if (broken.keys.length) list.append(row('muro', 'Reparar la base', `${broken.keys.length === 1 ? 'Una pieza dañada' : `${broken.keys.length} piezas dañadas`}. Si no alcanza para todo, empieza por lo más cercano`, broken.cost, bag, () => act(['restaurar', key])));
      if (bench === 0) list.append(...all.filter((k) => GEAR[k].slot === 'arma').map(make1));
      else if (bench === 1) for (const f of Object.keys(FAMILIES) as Family[]) list.append(heading(`Armadura ${FAMILIES[f].name}`), ...all.filter((k) => GEAR[k].family === f).map(make1));
      else if (bench === 2) list.append(...all.filter((k) => GEAR[k].slot === 'collar' || GEAR[k].slot === 'abalorio').map(make1));
      else {
        const better = (g: Gear, where: Slot | number) => {
          const full = upgradeCost(g), cost = full && priceFor(me, full), next = { ...g, n: g.n + 1 };
          return rim(row(g.k, cost ? gearName(next) : gearName(g), !cost ? 'Al máximo' : GEAR[g.k].slot === 'arma' ? `Daño +${Math.round((POWER[next.n] / POWER[g.n] - 1) * 100)} % y un hueco más para gemas${g.k === 'espada' ? `. El escudo para el ${Math.round(blockOf(next) * 100)} %` : ''}` : tellStats(statsOf(next)), cost, bag, () => act(['mejorar', key, where])), gearRarity(cost ? next : g));
        };
        list.append(heading('Lo que llevas puesto'), ...SLOTS.filter((s) => me.eq[s]).map((s) => better(me.eq[s]!, s)), heading('Herramientas'), ...craft('taller', key));
        if (me.pack.length) list.append(heading('Piezas sueltas'), ...me.pack.map((g, i) => better(g, i)));
      }
      body.append(list);
    } else {
      const at = b!.piece as Station, { job } = b!, most = (cost: Bag) => Math.min(BATCH - (job?.n ?? 0), ...(Object.entries(cost) as [Item, number][]).map(([k, n]) => Math.floor((bag[k] ?? 0) / n)));
      const card = el('div', 'job'), words = el('div');
      if (job) {
        const secs = recipeOf(at, job.k).secs!, n = readyOf(job, secs, view.time), line = el('small'), bar = el('div', 'bar xp');
        bar.append(el('i'));
        words.append(el('b', '', `${ITEMS[job.k]}: ${n} de ${job.n}`), line, bar);
        card.append(img(job.k), words, button('soft', n ? `Recoger ${n}` : 'Recoger', () => act(['recoger', key])));
        cooking = (time) => {
          const done = readyOf(job, secs, time), left = job.at + job.n * secs - time;
          text(line, done >= job.n ? 'Todo listo' : `Siguiente en ${Math.ceil(job.at + (done + 1) * secs - time)} s · todo en ${left > 90 ? `${Math.ceil(left / 60)} min` : `${Math.ceil(left)} s`}`);
          fill(bar, done >= job.n ? 1 : (time - job.at) / secs - done);
        };
      } else {
        words.append(el('b', '', at === 'horno' ? 'El horno está vacío' : 'No hay nada al fuego'), el('small', '', `Pon hasta ${BATCH}: se hacen solas, y puedes irte y recogerlas luego`));
        card.append(words);
      }
      list.append(card, ...timed(at).map((r) => {
        const line = el('div', 'batch'), n = most(r.cost!), put = (many: number) => () => act(['cocer', key, r.id, many]), busy = Boolean(job && job.k !== r.id);
        const one = row(r.icon, r.name, `${r.secs} s · ${r.note}`, r.cost, bag, put(1)), all = button('soft', n > 1 ? `Poner ${n}` : 'Poner todo', put(BATCH));
        one.classList.toggle('poor', n < 1 || busy);
        all.classList.toggle('poor', n < 1 || busy);
        line.append(one, all);
        return line;
      }));
      body.append(list);
    }
    if (!tab && b && b.piece !== 'cofre' && JSON.stringify(bag) !== JSON.stringify(me.bag)) list.prepend(el('p', '', 'Cuenta también lo guardado en los cofres cercanos'));
    panel.replaceChildren(head, body);
    cooking?.(view.time);
    if (!first) panel.querySelectorAll('.list').forEach((l, i) => { l.scrollTop = scrolls[i] ?? 0; });
    // El foco sigue donde estaba: en lo mismo si no se ha ido lejos, y si no en lo que ocupa su sitio.
    let near = Infinity, next = body.querySelector<HTMLElement>('button:not(:disabled):not(h3 button)') ?? close;
    if (!first && was) for (const e of focusable(panel)) {
      const r = e.getBoundingClientRect(), off = Math.hypot(r.left - was.left, r.top - was.top) + (same(e) === what ? 0 : 130);
      if (off < near) { near = off; next = e; }
    }
    next.focus({ preventScroll: !first });
  }
  const same = (e: HTMLElement) => e.querySelector('img')?.src ?? e.textContent;

  /** Qué hacer ahora, deducido de lo que ya se ha hecho. */
  function hint(me: Player, l: Land, d: Device) {
    const built = new Set([...l.builds.values()].map((b) => b.piece)), { madera = 0, piedra = 0 } = me.bag, key = KEY.obra[d];
    if (!me.tools[0] || !me.tools[1]) {
      const need = me.tools[0] ? { m: 3, p: 3, what: 'un pico' } : { m: 3, p: 2, what: 'un hacha' };
      return madera >= need.m && piedra >= need.p ? `Abre la bolsa (${KEY.bolsa[d]}) y haz ${need.what}` : `Recoge ramas y piedras sueltas para hacer ${need.what}: madera ${Math.min(need.m, madera)}/${need.m}, piedra ${Math.min(need.p, piedra)}/${need.p}`;
    }
    for (const t of TREE_LIST) if (pointsLeft(me, t) > 0) return `Has subido de nivel en ${TREES[t].toLowerCase()}: elige un talento (${KEY.talentos[d]})`;
    if (GEM_LIST.some((g) => me.gems[g]) && ARMS.some((s) => { const g = me.eq[s]; return g && (g.g ?? []).filter(Boolean).length < g.n; })) return `Tienes una gema suelta: engárzala en un arma (${KEY.bolsa[d]}, pestaña Gemas)`;
    if (!built.has('taller')) return madera >= 10 && piedra >= 4 ? `Construye un taller: pulsa ${key}` : `Tala árboles y pica rocas: madera ${Math.min(10, madera)}/10, piedra ${Math.min(4, piedra)}/4`;
    if (!built.has('hoguera')) return `Construye una hoguera (${key}) para cocinar: comer sube tu vida`;
    if (me.bag.mineral && !built.has('horno')) return `Construye un horno (${key}) para fundir el mineral en lingotes`;
    if (!built.has('cama')) return `Construye una cama (${key}) y úsala: volverás ahí al caer`;
    if (!me.eq.arma1 || !me.eq.arma2) return me.pack.some((g) => GEAR[g.k].slot === 'arma') ? `Equipa tu segunda arma (${KEY.equipo[d]})` : 'Haz una segunda arma en el taller. Lobos y ciervos dan cuero';
    if (!SLOTS.some((s) => me.eq[s] && GEAR[me.eq[s].k].family)) return 'Hazte alguna pieza de armadura en el taller: basta fibra o cuero';
    if (!built.has('estacas') && !built.has('muro') && !built.has('sillar')) return `Cerca tu base con estacas (${key}): algunas noches la atacan`;
    if (!built.has('huerto')) return `Planta un huerto (${key}): da higos y fibra cada pocos minutos`;
    if (!me.tools[ROD]) return `Haz una caña en tu bolsa (${KEY.bolsa[d]}) y pesca en la orilla`;
    if (l.looted.size > 1 && !built.has('escorpion')) return `Monta un escorpión (${key}): dispara solo a quien ataque la base`;
    const left = l.sites.length - l.looted.size;
    if (!l.beaten && levelOf(me.xp).n >= 4) return `Derrota al Minotauro: acecha en su laberinto, ${heading8(Math.atan2(l.sites[l.lair].x, l.sites[l.lair].z))} de la isla`;
    return left ? `Explora las ruinas: ${left === 1 ? 'queda 1 arca' : `quedan ${left} arcas`} con hierro` : `Has saqueado todas las ruinas: sus arcas se llenan cada ${REFILL} días. Mejora tu base y tus armas`;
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

  // --- Reparto a dados ---
  const cards = new Map<number, { e: HTMLElement; sign: string }>(), chosen = new Set<number>(), WORDS = ['Pasa', 'Codicia', 'Necesidad'];
  const VOTES = [[NEED, 'Necesidad', '3', '←'], [GREED, 'Codicia', '4', '→'], [PASS, 'Pasar', '5', 'R3']] as const;
  let ask: number | null = null; // el que responden las teclas
  $('#down button').addEventListener('click', () => act(['revivir']));
  function cast(id: number, v: number) { if (!chosen.has(id) && act(['tirar', id, v])) chosen.add(id); }
  function rolls(view: View, device: Device) {
    const me = view.me?.id ?? -1, open = (r: Roll) => r.win === undefined && r.v[r.who.indexOf(me)] === -1 && !chosen.has(r.id);
    const mine = view.rolls.filter((r) => r.who.includes(me)), waiting = mine.filter(open), done = mine.filter((r) => !open(r));
    // Primero lo que falta por elegir; de lo elegido, antes lo ya resuelto.
    const shown = [...waiting.slice(0, 3), ...done.sort((a, b) => Number(b.win !== undefined) - Number(a.win !== undefined))].slice(0, 4);
    for (const id of chosen) if (!mine.some((r) => r.id === id)) chosen.delete(id);
    ask = waiting[0]?.id ?? null;
    const keys = $('#build').hidden || device === 'mando', name = (id: number) => (id === me ? 'Tú' : view.players.find((p) => p.id === id)?.name ?? 'Se fue');
    for (const [id, c] of cards) if (!shown.some((r) => r.id === id)) { c.e.remove(); cards.delete(id); }
    shown.forEach((r, i) => {
      const c = cards.get(r.id) ?? { e: el('div', 'roll'), sign: '' }, first = r.id === ask, more = first ? waiting.length - Math.min(3, waiting.length) : 0;
      const sign = JSON.stringify([r.v, r.win, first && keys, open(r), device, more]);
      if (!cards.has(r.id)) cards.set(r.id, c);
      if ($('#rolls').children[i] !== c.e) $('#rolls').insertBefore(c.e, $('#rolls').children[i] ?? null);
      if (sign !== c.sign) {
        c.sign = sign;
        rim(c.e, rarityOf(r));
        c.e.classList.toggle('first', first);
        const k = r.gear?.k ?? r.k, words = el('div'), what = r.gear ? gearNote(r.gear) : GEMS[r.k as Gem]?.note ?? '';
        words.append(el('b', '', r.gear ? gearName(r.gear) : `${nameOf(r.k as Item | Gem)}${r.n > 1 ? ` ×${r.n}` : ''}`));
        if (r.win !== undefined) {
          const best = Math.max(...r.v);
          words.append(el('strong', '', r.win < 0 ? 'Nadie lo quiere: queda en el suelo' : `${r.win === me ? 'Te lo llevas' : `Se lo lleva ${name(r.win)}`} · ${WORDS[best]}`));
          if (r.dice) words.append(el('small', '', [...r.dice].sort((a, b) => b[1] - a[1]).map(([id, n]) => `${name(id)} ${n}`).join(' · ')));
        } else {
          words.append(el('small', '', what));
          if (open(r)) {
            const row = el('div', 'votes');
            row.append(...VOTES.map(([v, label, key, pad]) => {
              const b = el('button', v === NEED ? '' : 'soft', label) as HTMLButtonElement;
              b.tabIndex = -1; // el foco es del juego: el espacio debe seguir rodando
              if (first && keys) b.prepend(el('kbd', '', device === 'mando' ? pad : key));
              b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (e.button === 0) cast(r.id, v); });
              return b;
            }));
            words.append(row);
          }
          const said = r.who.flatMap((id, n) => (r.v[n] >= 0 ? [`${name(id)}: ${WORDS[r.v[n]].toLowerCase()}`] : []));
          if (said.length || !open(r)) words.append(el('small', '', said.join(' · ') || 'Esperando a los demás'));
          if (more) words.append(el('small', '', `Y ${more} más por repartir`));
          words.append(el('div', 'time'));
          words.lastElementChild!.append(el('i'));
        }
        c.e.replaceChildren(img(k), words);
      }
      const time = c.e.querySelector('.time');
      if (time) fill(time, r.t / ROLL_TIME);
    });
  }

  let mapIn = 0;
  return {
    /** Elige en el reparto que toca, si hay alguno. */
    vote(v: number) { if (ask !== null) cast(ask, v); },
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
      if (pad !== (device === 'mando')) { pad = !pad; panel.classList.toggle('pad', pad); hush(); if (pad) document.activeElement?.dispatchEvent(new Event('focus')); }
      const { me, players } = view;
      for (const [k, t] of toasts) if ((t.t -= dt) <= 0) { t.e.remove(); toasts.delete(k); }
      if (sayLeft > 0 && (sayLeft -= dt) <= 0) $('#say').hidden = true;
      if (titleLeft > 0 && (titleLeft -= dt) <= 0) $('#title2').hidden = true;
      if (me && land) {
        const top = maxHp(me);
        fill(hpBar, me.hp / top);
        text(hpBar.lastElementChild!, `${Math.ceil(me.hp)} / ${top}`);
        fill(stBar, me.st / maxSt(me));
        const cost = specialCost(me);
        stBar.classList.toggle('low', me.st < cost);
        stBar.style.setProperty('--coste', `${(cost / maxSt(me)) * 100}%`);
        if (xpSign !== `${me.xp}|${me.oficio}|${me.tal.length}`) {
          xpSign = `${me.xp}|${me.oficio}|${me.tal.length}`;
          for (const [id, t] of [['#level', 'xp'], ['#craft', 'oficio']] as const) {
            const l = levelOf(me[t]), e = $(id);
            text(e.firstElementChild!, String(l.n));
            e.style.setProperty('--xp', `${(l.have / l.need) * 360}deg`);
            e.classList.toggle('new', pointsLeft(me, t) > 0);
            e.title = `${TREES[t]}: nivel ${l.n}${l.n < TOP_LEVEL ? `, ${l.have} de ${l.need}` : ', el máximo'}`;
          }
        }
        $('#hud').classList.toggle('hurt', me.act !== 'down' && me.hp < top * 0.3);
        weapons.forEach((e, i) => {
          const g = me.eq[ARMS[i]], sign = JSON.stringify(g);
          e.classList.toggle('on', i === me.hand);
          if (e.dataset.sign === sign) return;
          e.dataset.sign = sign;
          e.classList.toggle('bare', !g);
          (e.firstElementChild as HTMLImageElement).hidden = !g;
          if (g) (e.firstElementChild as HTMLImageElement).src = icons.get(g.k)!;
          e.title = g ? gearName(g) : 'Sin arma secundaria';
          if (g) rim(e, gearRarity(g)); else e.style.removeProperty('--q');
          text(e.lastElementChild!, ROMAN[g?.n ?? 0]);
          e.querySelector('em')!.replaceChildren(...(g?.g ?? []).filter((o) => o !== null).map((o) => { const d = el('i'); d.style.background = GEMS[o].color; return d; }));
        });
        tools.forEach((e, i) => { e.classList.toggle('none', !me.tools[i]); text(e.lastElementChild!, ROMAN[me.tools[i]]); });
        $('#down').hidden = me.act !== 'down';
        if (me.act === 'down') {
          const wait = Math.ceil(RESPAWN - me.t), mate = view.players.some((p) => p.id !== me.id && p.act !== 'down' && Math.hypot(p.x - me.x, p.z - me.z) < 40);
          text($('#down small'), me.aid > 0 ? 'Te están levantando…' : mate ? 'Un compañero puede levantarte si se queda a tu lado' : 'Tu bolsa se queda donde has caído');
          $<HTMLButtonElement>('#down button').disabled = wait > 0;
          text($('#down kbd'), KEY.usar[device]);
          text($('#down span'), wait > 0 ? `Revivir en ${wait}` : 'Revivir');
        }
        const food = JSON.stringify(me.food.map((f) => [f.k, Math.ceil(f.t / 60)]));
        if (food !== foodSign) {
          foodSign = food;
          $('#food').replaceChildren(...me.food.map((f) => { const e = el('span'); e.append(img(f.k), el('small', '', `${Math.ceil(f.t / 60)} min`)); return e; }));
        }
        text($('#hint'), view.raid ? (view.raid.wave ? 'Defiende la base: aguanta las tres oleadas y tendrás premio' : 'Vienen a por tu base: prepárate y repara lo dañado') : hint(me, land, device));
        $('#prompt').hidden = !use;
        if (use) { text($('#prompt kbd'), KEY.usar[device]); text($('#prompt span'), use.text); text($('#prompt small'), use.note); fill($('#prompt .bar'), use.k ?? 0); }
        $('#prompt').classList.toggle('hold', use?.k !== undefined);
        if (use) $('#prompt').style.transform = `translate(calc(${use.at.x.toFixed(1)}px / var(--ui)), calc(${use.at.y.toFixed(1)}px / var(--ui))) translate(-50%, -100%)`;
        $('#prompt').classList.toggle('no', Boolean(use?.no));
        $('#prompt').classList.toggle('bare', Boolean(use?.bare));
        $('#prompt kbd').hidden = Boolean(use?.no);
        const i = land.sites.findIndex((s) => Math.hypot(s.x - me.x, s.z - me.z) < s.r + 1);
        if (i !== inSite) { inSite = i; if (i >= 0) title(land.sites[i].name, land.looted.has(i) ? 'Ya saqueado' : i === land.lair ? 'Aquí vive el Minotauro' : ruinOf(land.sites[i].kind!).name); }
        if ((mapIn -= dt) <= 0) { mapIn = 0.1; clouds(); drawMap(mini, me.x, me.z, 2.4, view, false); }
      }
      clock(view);
      rolls(view, device);
      const boss = view.enemies.find((e) => isBoss(e.k) && e.mad);
      $('#boss').hidden = !boss;
      if (boss) { text($('#boss b'), CAVES.find((o) => o.boss === boss.k)?.bossName ?? 'El Minotauro'); fill($('#boss .bar'), boss.hp / boss.top); $('#boss').classList.toggle('rage', boss.rage); }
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
