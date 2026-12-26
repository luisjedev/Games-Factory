// Formato de una partida guardada. Un archivo importado no es de fiar: `readSave` solo deja pasar lo que entiende.
import { cleanTalents } from './talentos.ts';
import { GEAR, MAX_GEAR, PACK, SLOTS, bare, fitsSlot, isGear, make, type Gear, type Outfit } from './equipo.ts';
import { FOOD, GEM_LIST, isGem, MAX_FOOD, MAX_LEVEL, isItem, type Bag } from './items.ts';
import { COAST, cleanBag, type LandState } from './land.ts';
import type { SavedPlayer, World } from './sim.ts';

export type Save = {
  game: 'ocaso'; v: 1; id: string; name: string; date: number; seed: number; time: number;
  /** Último día cuyo asedio ya empezó. */
  nights: number;
  land: LandState; clear: [number, number][]; sacks: { x: number; z: number; name: string; tag: number; bag: Bag }[];
  players: Record<string, SavedPlayer>;
};

export function packSave(info: Pick<Save, 'id' | 'name'>, w: World, players: Record<string, SavedPlayer>): Save {
  const up = <T extends { x: number; z: number }>(o: T): T => ({ ...o, ...w.land.surface(o) }); // quien está en una cueva vuelve en su boca
  return {
    game: 'ocaso', v: 1, ...info, date: Date.now(), seed: w.seed, time: Math.round(w.time), nights: w.raid ? w.nights - 1 : w.nights, land: w.land.save(), clear: [...w.clear],
    // Los que alguien lleva a cuestas se guardan a sus pies: así su dueño no depende de que vuelva.
    sacks: [...w.drops.filter((d) => d.k === 'saco'), ...w.players.flatMap((p) => p.load.map((s) => ({ ...s, x: p.x, z: p.z })))].map((d) => ({ ...w.land.surface(d), name: d.name ?? '', tag: d.tag ?? 0, bag: d.bag ?? {} })), players: Object.fromEntries(Object.entries(players).map(([k, p]) => [k, up(p)])),
  };
}

const num = (v: unknown, min: number, max: number, or = min) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : or);
const int = (v: unknown, min: number, max: number, or = min) => Math.round(num(v, min, max, or));
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);

function readGear(g: any): Gear | null {
  if (!isGear(g?.k)) return null;
  const n = int(g.n, 1, MAX_GEAR);
  return GEAR[g.k].slot === 'arma' ? { k: g.k, n, g: list(g.g).slice(0, n).map((o, i, all) => (isGem(o) && all.indexOf(o) === i ? o : null)) } : { k: g.k, n };
}
/** Lo puesto y lo suelto. Las partidas de antes del equipamiento traían tres armas con nivel (`up`) y una coraza (`armor`). */
function readOutfit(p: any): { eq: Outfit; pack: Gear[] } {
  const eq = bare(), pack = list(p?.pack).slice(0, PACK).map(readGear).filter((g) => g !== null);
  if (p?.eq) {
    for (const s of SLOTS) { const g = readGear(p.eq[s]); eq[s] = g && fitsSlot(g.k, s) ? g : null; }
    if (!eq.arma1 && !eq.arma2) eq.arma1 = make('espada');
    return { eq, pack };
  }
  const old = ['espada', 'lanza', 'arco'].flatMap((k, i) => (int(p?.up?.[i], i ? 0 : 1, MAX_LEVEL) ? [readGear({ k, n: p?.up?.[i], g: p?.set?.[i] })!] : []));
  [eq.arma1, eq.arma2 = null] = old;
  if (int(p?.armor, 0, 2)) eq.pecho = make(p.armor === 2 ? 'pecho_hierro' : 'pecho_cuero');
  return { eq, pack: old.slice(2) };
}

function readPlayer(p: any): SavedPlayer {
  const xp = int(p?.xp, 0, 1e9), oficio = int(p?.oficio, 0, 1e9, Math.round(xp * 0.4)); // antes había un solo nivel para todo
  return {
    xp, oficio, tag: int(p?.tag, 0, 2 ** 31), tal: cleanTalents({ xp, oficio }, list(p?.tal)),
    x: num(p?.x, -COAST, COAST, 0), z: num(p?.z, -COAST, COAST, 0), hp: num(p?.hp, 0, 300, 100), w: 0, kills: int(p?.kills, 0, 1e9),
    bag: cleanBag(p?.bag), ...readOutfit(p), hand: int(p?.hand, 0, 1), bed: text(p?.bed, 12),
    tools: [0, 1, 2].map((i) => int(p?.tools?.[i], 0, MAX_LEVEL)),
    gems: Object.fromEntries(GEM_LIST.map((g) => [g, int(p?.gems?.[g], 0, 999)]).filter(([, n]) => n)),
    food: list(p?.food).filter((f) => isItem(f?.k) && FOOD[f.k as keyof typeof FOOD]).slice(0, MAX_FOOD + 1).map((f) => ({ k: f.k, t: num(f.t, 0, 3600) })),
  };
}

/** Devuelve la partida limpia, o null si eso no es una partida de Ocaso. */
export function readSave(raw: unknown): Save | null {
  const s = raw as any;
  if (!s || s.game !== 'ocaso' || s.v !== 1 || !Number.isInteger(s.seed) || typeof s.id !== 'string' || !/^[\w-]{4,40}$/.test(s.id)) return null;
  return {
    game: 'ocaso', v: 1, id: s.id, name: text(s.name, 30) || 'Mundo', date: num(s.date, 0, 1e14), seed: s.seed | 0, time: num(s.time, 0, 1e9), nights: int(s.nights, 0, 1e6),
    land: { g: list(s.land?.g), b: list(s.land?.b), l: list(s.land?.l), e: list(s.land?.e), j: list(s.land?.j), p: s.land?.p, q: list(s.land?.q), m: int(s.land?.m, 0, 99) }, // `Land` descarta lo que no encaja
    clear: list(s.clear).filter((c) => Number.isInteger(c?.[0]) && Number.isFinite(c?.[1])).map((c) => [c[0], c[1]]),
    sacks: list(s.sacks).slice(0, 200).map((d) => ({ x: num(d?.x, -COAST, COAST, 0), z: num(d?.z, -COAST, COAST, 0), name: text(d?.name, 14), tag: int(d?.tag, 0, 2 ** 31), bag: cleanBag(d?.bag) })),
    players: Object.fromEntries(Object.entries(s.players ?? {}).slice(0, 100).filter(([k]) => /^[a-z0-9-]{8,40}$/.test(k)).map(([k, p]) => [k, readPlayer(p)])),
  };
}
