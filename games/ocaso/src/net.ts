// Partida del anfitrión y del invitado sobre un enlace cualquiera, sin saber si es WebRTC. Los mensajes pueden
// llegar desordenados: las órdenes se repiten hasta que el anfitrión las confirma y las fotos viejas se descartan.
import { Land, dist, type Change, type LandState } from './land.ts';
import { packSave, type Save } from './save.ts';
import {
  MAX_PLAYERS, STEP, act, addPlayer, angleDiff, newWorld, packPlayer, spill, step, stepPlayer,
  type Act, type Cmd, type Drop, type Enemy, type Ev, type Kind, type Player, type Raid, type Roll, type SavedPlayer, type Shot, type World,
} from './sim.ts';

export const VERSION = 36; // súbelo al cambiar el protocolo o las reglas
const SNAP_EVERY = 3; // pasos entre fotos: 20 por segundo
const DELAY = 6; // pasos de retraso con los que el invitado ve a los demás, para interpolar
const SILENCE = 8; // segundos sin noticias para dar por perdido a alguien
const MAX_QUEUE = 30;
const PART = 10_000; // letras por trozo de la isla: PeerJS no manda mensajes JSON de más de 16 kB
export const HOST_KEY = 'anfitrion';

export type Link = { send(msg: unknown): void; close(): void; onMessage(msg: any): void; onClose(): void };
export type View = {
  me: Player | undefined; players: Player[]; enemies: Enemy[]; shots: Shot[]; events: Ev[]; drops: Drop[]; rolls: Roll[];
  time: number; raid: Raid | null;
};
export const EMPTY: View = { me: undefined, players: [], enemies: [], shots: [], events: [], drops: [], rolls: [], time: 0, raid: null };
export interface Session {
  readonly land: Land;
  readonly host: boolean;
  step(cmd: Omit<Cmd, 'n'>): void;
  /** Pide una acción. Devuelve por qué no se puede, o null si va adelante. */
  act(a: Act): string | null;
  /** Estado para dibujar; `alpha` es la fracción de paso ya transcurrida. */
  view(alpha: number): View;
  close(): void;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
function blend<T extends { x: number; z: number; a: number }>(from: T | undefined, to: T, k: number): T {
  if (!from || Math.hypot(from.x - to.x, from.z - to.z) > 3) return { ...to }; // apariciones: sin barrido
  return { ...to, x: lerp(from.x, to.x, k), z: lerp(from.z, to.z, k), a: from.a + angleDiff(to.a, from.a) * k };
}
const byId = <T extends { id: number }>(list: T[], id: number) => list.find((o) => o.id === id);
const r2 = (n: number) => Math.round(n * 100) / 100;
export const cleanName = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 14).trimEnd() || 'Colono';

/** Una orden que viene de la red no es de fiar: números finitos y dentro de rango, o nada. */
export function readCmd(raw: unknown): Cmd | null {
  if (!Array.isArray(raw) || raw.length !== 7 || !raw.every(Number.isFinite)) return null;
  const [n, x, z, a, b, w, l] = raw as number[];
  if (!Number.isInteger(n) || !Number.isInteger(b) || w < 0 || w > 2 || !Number.isInteger(w)) return null;
  return { n, x: Math.max(-1, Math.min(1, x)), z: Math.max(-1, Math.min(1, z)), a, b: b & 63, w, l: Math.max(0, Math.min(1, l)) };
}

type Guest = { link: Link; id: number; key: string; queue: Cmd[]; ack: number; seen: number; quiet: number; acts: number };

export class HostSession implements Session {
  readonly host = true;
  world: World;
  guests: Guest[] = [];
  private prev: { players: Player[]; enemies: Enemy[]; shots: Shot[] } = { players: [], enemies: [], shots: [] };
  private n = 0;
  private sentChanges = 0; // número del último cambio de la isla
  /** Datos de todos los que han jugado en este mundo, por su clave secreta. */
  known: Record<string, SavedPlayer>;
  private info: Pick<Save, 'id' | 'name'>;

  constructor(from: Save | { id: string; name: string; seed: number }, name: string) {
    const save = 'land' in from ? from : undefined;
    this.info = { id: from.id, name: from.name };
    this.known = save?.players ?? {};
    this.world = newWorld(from.seed, save?.land);
    if (save) {
      this.world.time = save.time;
      this.world.nights = save.nights;
      this.world.clear = new Map(save.clear);
      for (const d of save.sacks) this.world.drops.push({ ...d, id: this.world.nextId++, k: 'saco', n: 1, t: 1, v: 0 });
    }
    addPlayer(this.world, 0, cleanName(name), this.known[HOST_KEY]);
  }
  get land() { return this.world.land; }

  save(): Save {
    for (const p of this.world.players) this.known[this.guests.find((g) => g.id === p.id)?.key ?? HOST_KEY] = packPlayer(p);
    return packSave(this.info, this.world, this.known);
  }
  act(a: Act) { return act(this.world, this.world.players[0], a); }

  accept(link: Link) {
    let guest: Guest | null = null;
    link.onMessage = (msg) => {
      if (guest) guest.quiet = 0;
      if (msg?.t === 'hola') {
        if (msg.v !== VERSION) return link.send({ t: 'no', why: 'version' });
        if (!guest) {
          const key = typeof msg.key === 'string' && /^[a-z0-9-]{8,40}$/.test(msg.key) && msg.key !== HOST_KEY ? msg.key : crypto.randomUUID();
          const old = this.guests.find((g) => g.key === key);
          if (old) this.drop(old); // vuelve antes de que se note el corte: su conexión vieja sobra
          const id = [1, 2, 3].find((i) => !byId(this.world.players, i));
          if (id === undefined || this.world.players.length >= MAX_PLAYERS) return link.send({ t: 'no', why: 'lleno' });
          guest = { link, id, key, queue: [], ack: 0, seen: 0, quiet: 0, acts: 0 };
          addPlayer(this.world, id, cleanName(msg.name), Object.hasOwn(this.known, key) ? this.known[key] : undefined);
          this.flush(); // lo pendiente ya va dentro de la isla que se manda ahora
          this.guests.push(guest);
          const text = JSON.stringify(this.world.land.save()), of = Math.ceil(text.length / PART);
          for (let i = 0; i < of; i++) link.send({ t: 'isla', i, of, d: text.slice(i * PART, (i + 1) * PART) });
          link.send({ t: 'dentro', id, seed: this.world.seed, of, m: this.sentChanges });
        }
      } else if (msg?.t === 'c' && guest && Array.isArray(msg.c)) {
        for (const raw of msg.c.slice(0, 60)) {
          const cmd = readCmd(raw);
          if (cmd && cmd.n > guest.seen) {
            guest.seen = cmd.n;
            guest.queue.push(cmd);
          }
        }
        if (guest.queue.length > MAX_QUEUE) guest.queue.splice(0, guest.queue.length - MAX_QUEUE);
      } else if (msg?.t === 'a' && guest && guest.acts < 20) {
        guest.acts++; // tope por segundo, más o menos
        const p = byId(this.world.players, guest.id);
        if (p) act(this.world, p, msg.a);
      }
    };
    link.onClose = () => { if (guest) this.drop(guest); };
  }

  /** Manda a todos los cambios de la isla, numerados: pueden llegar desordenados. */
  private flush() {
    for (const c of this.world.changes.splice(0)) {
      this.sentChanges++;
      for (const g of this.guests) g.link.send({ t: 'm', n: this.sentChanges, c });
    }
  }

  private drop(guest: Guest) {
    const p = byId(this.world.players, guest.id);
    if (p) { spill(this.world, p); this.known[guest.key] = packPlayer(p); }
    this.guests = this.guests.filter((g) => g !== guest);
    this.world.players = this.world.players.filter((p) => p.id !== guest.id);
    guest.link.onClose = () => {};
    guest.link.onMessage = () => {};
    guest.link.close();
  }

  step(cmd: Omit<Cmd, 'n'>) {
    const w = this.world;
    this.prev = { players: w.players.map((p) => ({ ...p })), enemies: w.enemies.map((e) => ({ ...e })), shots: w.shots.map((s) => ({ ...s })) };
    const cmds = new Map<number, Cmd[]>([[0, [{ ...cmd, n: ++this.n }]]]);
    for (const g of [...this.guests]) {
      if (this.n % 60 === 0) g.acts = 0;
      if ((g.quiet += STEP) > SILENCE) { this.drop(g); continue; }
      // Una orden por paso; dos si se acumulan. Así nadie corre más por mandar de más.
      const take = g.queue.splice(0, g.queue.length > 5 ? 2 : 1);
      if (take.length) g.ack = take[take.length - 1].n;
      cmds.set(g.id, take);
    }
    step(w, cmds);
    this.flush();
    if (w.tick % SNAP_EVERY === 0) {
      const base = {
        t: 's', k: w.tick, v: w.events, h: r2(w.time), r: w.raid,
        e: w.enemies.map((e) => [e.id, e.k, r2(e.x), r2(e.z), r2(e.a), e.hp, e.act, r2(e.t), (e.burn > 0 ? 1 : 0) + (e.cold > 0 ? 2 : 0) + (e.mad ? 4 : 0) + (e.rage ? 8 : 0) + (e.elite ? 16 : 0), e.mv, e.top]),
        g: w.rolls.map((r) => [r.id, r.gear?.k ?? r.k, r.gear?.n ?? 0, r.n, Math.ceil(r.t), r.who, r.v, r.win ?? null, r.dice ?? 0]),
        s: w.shots.map((s) => [s.id, r2(s.x), r2(s.z), r2(s.a), s.own, s.heavy, s.orb ?? 0]),
      };
      for (const g of this.guests) {
        const me = byId(w.players, g.id)!;
        // Del botín, lo que tiene cerca; los sacos siempre, que salen en el mapa.
        const d = w.drops.filter((d) => d.k === 'saco' || (dist(d, me) < 45 && (d.own ?? g.id) === g.id)).map((d) => [d.id, r2(d.x), r2(d.z), d.k, d.name ?? '', d.tag ?? d.gear?.n ?? 0]);
        g.link.send({ ...base, d, ack: g.ack, p: w.players.map((p) => (p.id === g.id ? p : { ...p, bag: {}, pack: [], gems: {}, load: [] })) }); // lo de los demás no se ve: así cabe en un mensaje
      }
    }
  }

  view(k: number): View {
    const w = this.world, mix = <T extends { id: number; x: number; z: number; a: number }>(old: T[], now: T[]) => now.map((o) => blend(byId(old, o.id), o, k));
    const players = mix(this.prev.players, w.players);
    return {
      me: byId(players, 0), players, enemies: mix(this.prev.enemies, w.enemies), shots: mix(this.prev.shots, w.shots),
      events: w.events, drops: w.drops.filter((d) => !d.own), rolls: w.rolls, time: w.time, raid: w.raid,
    };
  }

  close() { for (const g of [...this.guests]) this.drop(g); }
}

type Snap = { h: number; r: Raid | null; k: number; ack: number; v: Ev[]; p: Player[]; e: Enemy[]; s: Shot[]; d: Drop[]; g: Roll[] };

const NOWHERE = { seed: 0 } as Land; // hasta que llega la isla

export class GuestSession implements Session {
  readonly host = false;
  land = NOWHERE;
  id = -1;
  onReady: () => void = () => {};
  onLost: (why: 'version' | 'lleno' | 'perdida') => void = () => {};
  private link: Link;
  private name: string;
  private snaps: Snap[] = [];
  private sent: Cmd[] = [];
  private n = 0;
  private me: Player | undefined;
  private before: Player | undefined;
  private off = { x: 0, z: 0 }; // corrección pendiente: se reparte para que no se vea el salto
  private clock = 0; // paso del anfitrión que se está dibujando
  private quiet = 0;
  private hello = 0;
  private dead = false;
  private key: string;
  private parts: string[] = [];
  private welcome: { id: number; seed: number; of: number; m: number } | null = null;
  private changes = new Map<number, Change>(); // los que esperan a que llegue el anterior
  private applied = 0;

  constructor(link: Link, name: string, key = '') {
    this.link = link;
    this.name = name;
    this.key = key;
    link.onMessage = (msg) => this.receive(msg);
    link.onClose = () => this.lose('perdida');
  }

  private lose(why: 'version' | 'lleno' | 'perdida') {
    if (this.dead) return;
    this.dead = true;
    this.link.close();
    this.onLost(why);
  }

  private receive(msg: any) {
    if (this.dead) return;
    this.quiet = 0;
    if (msg?.t === 'no') this.lose(msg.why === 'version' ? 'version' : 'lleno');
    else if (msg?.t === 's' && this.id >= 0) this.snapshot(msg);
    else if (msg?.t === 'm') { this.changes.set(msg.n, msg.c); this.catchUp(); }
    else if (this.id < 0) {
      if (msg?.t === 'isla') this.parts[msg.i] = msg.d;
      else if (msg?.t === 'dentro') this.welcome = msg;
      const w = this.welcome;
      if (!w || Object.keys(this.parts).length < w.of) return;
      this.land = new Land(w.seed, JSON.parse(this.parts.join('')) as LandState);
      this.applied = w.m;
      this.id = w.id;
      this.parts = [];
      this.catchUp();
      this.onReady();
    }
  }

  private catchUp() {
    if (this.id < 0) return;
    for (const n of this.changes.keys()) if (n <= this.applied) this.changes.delete(n);
    for (let c; (c = this.changes.get(this.applied + 1)); ) { this.land.apply(c); this.changes.delete(++this.applied); }
  }

  /** Se comprueba aquí para avisar al momento; quien decide es el anfitrión. */
  act(a: Act) {
    if (!this.me) return 'Ahora no';
    const why = act({ land: this.land, players: this.snaps.at(-1)?.p, enemies: this.snaps.at(-1)?.e, drops: this.snaps.at(-1)?.d, rolls: this.snaps.at(-1)?.g }, this.me, a, true);
    if (!why) this.link.send({ t: 'a', a });
    return why;
  }

  private snapshot(msg: any) {
    const last = this.snaps[this.snaps.length - 1];
    if (last && msg.k <= last.k) return;
    const snap: Snap = {
      ...msg,
      e: msg.e.map(([id, k, x, z, a, hp, act, t, f, mv, top]: [number, Kind, number, number, number, number, Enemy['act'], number, number, number, number]) =>
        ({ id, k, x, z, a, hp, act, t, hit: false, side: 1, vx: 0, vz: 0, mad: (f & 4) > 0, rage: (f & 8) > 0, elite: (f & 16) > 0, mv, top, home: { x, z }, site: -1, raid: false, prey: '', burn: f & 1, sear: 0, by: -1, cold: f & 2, jabs: 0, lost: 0, flee: 0 })),
      s: msg.s.map(([id, x, z, a, own, heavy, orb]: [number, number, number, number, number, boolean, number]) =>
        ({ id, x, z, a, own, heavy, orb, v: 0, dmg: 0, push: 0, life: 1 })),
      d: msg.d.map(([id, x, z, k, name, more]: [number, number, number, Drop['k'], string, number]) => ({ id, x, z, k, name, n: 1, t: 1, v: 0, ...(k === 'saco' ? { tag: more } : k === 'pieza' && { gear: { k: name, n: more } }) })),
      g: msg.g.map(([id, k, level, n, t, who, v, win, dice]: [number, string, number, number, number, number[], number[], number | null, Roll['dice'] | 0]) =>
        ({ id, k: level ? 'pieza' : k, n, t, who, v, x: 0, z: 0, ...(level && { gear: { k, n: level } }), win: win ?? undefined, dice: dice || undefined })),
    };
    if (!last) this.clock = snap.k - DELAY;
    this.snaps.push(snap);
    while (this.snaps.length > 2 && this.snaps[1].k < this.clock - 2) this.snaps.shift();

    // El anfitrión manda: se parte de su estado y se repiten las órdenes que aún no ha visto.
    this.sent = this.sent.filter((c) => c.n > snap.ack);
    const real = byId(snap.p, this.id);
    if (!real) return;
    const now = { ...real };
    let mid = { ...now };
    for (const c of this.sent) {
      mid = { ...now };
      stepPlayer(now, c, this.land);
    }
    if (this.me) {
      const dx = this.me.x + this.off.x - now.x, dz = this.me.z + this.off.z - now.z;
      this.off = Math.hypot(dx, dz) < 3 ? { x: dx, z: dz } : { x: 0, z: 0 };
    }
    this.me = now;
    this.before = mid;
  }

  step(input: Omit<Cmd, 'n'>) {
    if (this.dead) return;
    if ((this.quiet += STEP) > SILENCE) return this.lose('perdida');
    if (this.id < 0) {
      if ((this.hello -= STEP) <= 0) {
        this.hello = 0.5;
        this.link.send({ t: 'hola', v: VERSION, name: this.name, key: this.key });
      }
      return;
    }
    // Lo que viaja redondeado se predice redondeado: los dos lados calculan lo mismo.
    const cmd: Cmd = { ...input, n: ++this.n, x: r2(input.x), z: r2(input.z), a: r2(input.a), l: r2(input.l) };
    this.sent.push(cmd);
    if (this.sent.length > 60) this.sent.shift();
    if (this.me) {
      this.before = { ...this.me };
      stepPlayer(this.me, cmd, this.land);
    }
    this.off.x *= 0.85;
    this.off.z *= 0.85;
    if (this.n % 2 === 0) this.link.send({ t: 'c', c: this.sent.slice(-MAX_QUEUE).map((c) => [c.n, c.x, c.z, c.a, c.b, c.w, c.l]) });

    // El reloj persigue suavemente a la última foto.
    const last = this.snaps[this.snaps.length - 1];
    if (last) {
      const error = last.k - DELAY - this.clock;
      this.clock = Math.abs(error) > 30 ? last.k - DELAY : this.clock + 1 + error * 0.05;
    }
  }

  view(alpha: number): View {
    const last = this.snaps[this.snaps.length - 1];
    if (!last) return EMPTY;
    const at = this.clock + alpha;
    let i = this.snaps.findIndex((s) => s.k >= at);
    if (i < 0) i = this.snaps.length - 1;
    const to = this.snaps[i], from = this.snaps[i - 1] ?? to;
    const k = to === from ? 1 : Math.max(0, Math.min(1, (at - from.k) / (to.k - from.k)));
    const mix = <T extends { id: number; x: number; z: number; a: number }>(a: T[], b: T[]) => b.map((o) => blend(byId(a, o.id), o, k));
    const players = mix(from.p, to.p);
    let me = byId(players, this.id);
    if (this.me && me) {
      me = blend(this.before, this.me, alpha);
      me.x += this.off.x;
      me.z += this.off.z;
      players[players.findIndex((p) => p.id === this.id)] = me;
    }
    return { me, players, enemies: mix(from.e, to.e), shots: mix(from.s, to.s), events: last.v, drops: to.d, rolls: last.g, time: last.h, raid: last.r };
  }

  close() {
    this.dead = true;
    this.link.onClose = () => {};
    this.link.close();
  }
}
