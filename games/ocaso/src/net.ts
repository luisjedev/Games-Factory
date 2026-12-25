// Partida del anfitrión y del invitado sobre un enlace cualquiera, sin saber si es WebRTC. Los mensajes pueden
// llegar desordenados: las órdenes se repiten hasta que el anfitrión las confirma y las fotos viejas se descartan.
import {
  MAX_PLAYERS, STEP, addPlayer, angleDiff, makeObstacles, newWorld, restart, step, stepPlayer,
  type Cmd, type Enemy, type Ev, type Kind, type Obstacle, type Player, type Shot, type World,
} from './sim.ts';

export const VERSION = 2; // súbelo al cambiar el protocolo o las reglas
const SNAP_EVERY = 3; // pasos entre fotos: 20 por segundo
const DELAY = 6; // pasos de retraso con los que el invitado ve a los demás, para interpolar
const SILENCE = 8; // segundos sin noticias para dar por perdido a alguien
const MAX_QUEUE = 30;

export type Link = { send(msg: unknown): void; close(): void; onMessage(msg: any): void; onClose(): void };
export type View = {
  me: Player | undefined; players: Player[]; enemies: Enemy[]; shots: Shot[]; events: Ev[];
  wave: number; rest: number; over: boolean;
};
export interface Session {
  readonly obstacles: Obstacle[];
  readonly host: boolean;
  step(cmd: Omit<Cmd, 'n'>): void;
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
  return { n, x: Math.max(-1, Math.min(1, x)), z: Math.max(-1, Math.min(1, z)), a, b: b & 7, w, l: Math.max(0, Math.min(1, l)) };
}

type Guest = { link: Link; id: number; queue: Cmd[]; ack: number; seen: number; quiet: number };

export class HostSession implements Session {
  readonly host = true;
  world: World;
  guests: Guest[] = [];
  private prev: { players: Player[]; enemies: Enemy[]; shots: Shot[] } = { players: [], enemies: [], shots: [] };
  private n = 0;

  constructor(seed: number, name: string) {
    this.world = newWorld(seed);
    addPlayer(this.world, 0, cleanName(name));
  }
  get obstacles() { return this.world.obstacles; }

  accept(link: Link) {
    let guest: Guest | null = null;
    link.onMessage = (msg) => {
      if (guest) guest.quiet = 0;
      if (msg?.t === 'hola') {
        if (msg.v !== VERSION) return link.send({ t: 'no', why: 'version' });
        if (!guest) {
          const id = [1, 2, 3].find((i) => !byId(this.world.players, i));
          if (id === undefined || this.world.players.length >= MAX_PLAYERS) return link.send({ t: 'no', why: 'lleno' });
          guest = { link, id, queue: [], ack: 0, seen: 0, quiet: 0 };
          this.guests.push(guest);
          addPlayer(this.world, id, cleanName(msg.name));
        }
        link.send({ t: 'dentro', id: guest.id, seed: this.world.seed });
      } else if (msg?.t === 'c' && guest && Array.isArray(msg.c)) {
        for (const raw of msg.c.slice(0, 60)) {
          const cmd = readCmd(raw);
          if (cmd && cmd.n > guest.seen) {
            guest.seen = cmd.n;
            guest.queue.push(cmd);
          }
        }
        if (guest.queue.length > MAX_QUEUE) guest.queue.splice(0, guest.queue.length - MAX_QUEUE);
      }
    };
    link.onClose = () => { if (guest) this.drop(guest); };
  }

  private drop(guest: Guest) {
    this.guests = this.guests.filter((g) => g !== guest);
    this.world.players = this.world.players.filter((p) => p.id !== guest.id);
    guest.link.onClose = () => {};
    guest.link.onMessage = () => {};
    guest.link.close();
  }

  restart() { restart(this.world); }

  step(cmd: Omit<Cmd, 'n'>) {
    const w = this.world;
    this.prev = { players: w.players.map((p) => ({ ...p })), enemies: w.enemies.map((e) => ({ ...e })), shots: w.shots.map((s) => ({ ...s })) };
    const cmds = new Map<number, Cmd[]>([[0, [{ ...cmd, n: ++this.n }]]]);
    for (const g of [...this.guests]) {
      if ((g.quiet += STEP) > SILENCE) { this.drop(g); continue; }
      // Una orden por paso; dos si se acumulan. Así nadie corre más por mandar de más.
      const take = g.queue.splice(0, g.queue.length > 5 ? 2 : 1);
      if (take.length) g.ack = take[take.length - 1].n;
      cmds.set(g.id, take);
    }
    step(w, cmds);
    if (w.tick % SNAP_EVERY === 0) {
      const base = {
        t: 's', k: w.tick, w: w.wave, r: r2(w.rest), o: w.over, v: w.events,
        p: w.players,
        e: w.enemies.map((e) => [e.id, e.k, r2(e.x), r2(e.z), r2(e.a), e.hp, e.act, r2(e.t)]),
        s: w.shots.map((s) => [s.id, r2(s.x), r2(s.z), r2(s.a), s.own, s.heavy]),
      };
      for (const g of this.guests) g.link.send({ ...base, ack: g.ack });
    }
  }

  view(k: number): View {
    const w = this.world, mix = <T extends { id: number; x: number; z: number; a: number }>(old: T[], now: T[]) => now.map((o) => blend(byId(old, o.id), o, k));
    const players = mix(this.prev.players, w.players);
    return {
      me: byId(players, 0), players, enemies: mix(this.prev.enemies, w.enemies), shots: mix(this.prev.shots, w.shots),
      events: w.events, wave: w.wave, rest: w.rest, over: w.over,
    };
  }

  close() { for (const g of [...this.guests]) this.drop(g); }
}

type Snap = { k: number; ack: number; w: number; r: number; o: boolean; v: Ev[]; p: Player[]; e: Enemy[]; s: Shot[] };

export class GuestSession implements Session {
  readonly host = false;
  obstacles: Obstacle[] = [];
  id = -1;
  seed = 0;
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

  constructor(link: Link, name: string) {
    this.link = link;
    this.name = name;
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
    else if (msg?.t === 'dentro' && this.id < 0) {
      this.id = msg.id;
      this.seed = msg.seed;
      this.obstacles = makeObstacles(msg.seed);
      this.onReady();
    } else if (msg?.t === 's' && this.id >= 0) this.snapshot(msg);
  }

  private snapshot(msg: any) {
    const last = this.snaps[this.snaps.length - 1];
    if (last && msg.k <= last.k) return;
    const snap: Snap = {
      ...msg,
      e: msg.e.map(([id, k, x, z, a, hp, act, t]: [number, Kind, number, number, number, number, Enemy['act'], number]) =>
        ({ id, k, x, z, a, hp, act, t, hit: false, side: 1, vx: 0, vz: 0 })),
      s: msg.s.map(([id, x, z, a, own, heavy]: [number, number, number, number, number, boolean]) =>
        ({ id, x, z, a, own, heavy, v: 0, dmg: 0, push: 0, life: 1 })),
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
      stepPlayer(now, c, this.obstacles);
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
        this.link.send({ t: 'hola', v: VERSION, name: this.name });
      }
      return;
    }
    // Lo que viaja redondeado se predice redondeado: los dos lados calculan lo mismo.
    const cmd: Cmd = { ...input, n: ++this.n, x: r2(input.x), z: r2(input.z), a: r2(input.a), l: r2(input.l) };
    this.sent.push(cmd);
    if (this.sent.length > 60) this.sent.shift();
    if (this.me) {
      this.before = { ...this.me };
      stepPlayer(this.me, cmd, this.obstacles);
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
    if (!last) return { me: undefined, players: [], enemies: [], shots: [], events: [], wave: 0, rest: 0, over: false };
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
    return { me, players, enemies: mix(from.e, to.e), shots: mix(from.s, to.s), events: last.v, wave: last.w, rest: last.r, over: last.o };
  }

  close() {
    this.dead = true;
    this.link.onClose = () => {};
    this.link.close();
  }
}
