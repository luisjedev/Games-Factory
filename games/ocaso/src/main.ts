import * as THREE from 'three';
import { COLORS, createEnemy, createPlayer, geometry, loadModels, poseEnemy, posePlayer, type Actor } from './actors.ts';
import { createFx } from './fx.ts';
import { createInput, gamepads } from './input.ts';
import { CODE_CHARS, CODE_LENGTH, cleanCode, joinRoom, openRoom, type Room } from './link.ts';
import { GuestSession, HostSession, cleanName, type Session, type View } from './net.ts';
import { lifeMaterial, wind } from './material.ts';
import { createStage } from './scene.ts';
import { mute, play, wake } from './sound.ts';
import { ARENA, KINDS, MAX_HP, MAX_ST, STEP, WEAPONS, addPlayer, makeObstacles, newWorld, spawnEnemy, type Cmd, type Ev, type Kind } from './sim.ts';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const canvas = $<HTMLCanvasElement>('canvas'), menu = $('#menu'), hud = $('#hud'), labels = $('#labels');
const playButton = $<HTMLButtonElement>('#play'), openButton = $<HTMLButtonElement>('#open'), leaveButton = $<HTMLButtonElement>('#leave');
const muteButton = $<HTMLButtonElement>('#mute'), copyButton = $<HTMLButtonElement>('#copy');
const joinForm = $<HTMLFormElement>('#join'), codeInput = $<HTMLInputElement>('#code'), nameInput = $<HTMLInputElement>('#name');
const query = new URLSearchParams(location.search);
const testing = import.meta.env.DEV || query.has('test');

try {
  await loadModels((done) => { playButton.textContent = `Cargando… ${Math.round(done * 100)} %`; });
} catch (e) {
  playButton.textContent = 'Sin cargar';
  $('#message').textContent = 'No se han podido cargar los modelos. Comprueba tu conexión y recarga la página.';
  throw e;
}
const stage = createStage(canvas);
const fx = createFx(stage, labels);
const input = createInput(canvas);
const TITLE_SEED = 11;
const EMPTY: View = { me: undefined, players: [], enemies: [], shots: [], events: [], wave: 0, rest: 0, over: false };

let session: Session | null = null;
let room: Room | null = null;
let view = EMPTY;
let seenEvent = 0;
let fixedSeed: number | null = null;
let frozen = false;
let busy = false; // abriendo sala o conectando
let attempt = 0; // para ignorar una conexión que llega después de cancelarla

// --- Menú ---
function store(key: string, value?: string) {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, value);
  } catch { /* sin almacenamiento, el nombre no se recuerda */ }
  return null;
}
nameInput.value = store('ocaso-nombre') ?? '';
codeInput.value = cleanCode(query.get('sala') ?? '');

const HELP = {
  teclado: [['WASD', 'moverte'], ['Ratón', 'apuntar'], ['Clic izquierdo', 'atacar (mantén para encadenar)'], ['Clic derecho', 'ataque especial'], ['Espacio', 'rodar, corta cualquier ataque'], ['1 2 3 o rueda', 'cambiar de arma'], ['Esc', 'menú']],
  mando: [['Stick izquierdo', 'moverte'], ['Stick derecho', 'apuntar (opcional)'], ['X o RT', 'atacar (mantén para encadenar)'], ['Y o LT', 'ataque especial'], ['A o B', 'rodar, corta cualquier ataque'], ['LB y RB', 'cambiar de arma'], ['Menú', 'abrir el menú']],
};
let helpFor = '';
function showHelp() {
  const device = gamepads().length ? 'mando' : input.device;
  if (helpFor === device) return;
  helpFor = device;
  $('#help').replaceChildren(...HELP[device].flatMap(([k, v]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k;
    dd.textContent = v;
    return [dt, dd];
  }));
}

function showMenu(title: string, message: string) {
  const playing = session !== null, over = view.over && playing;
  $('#title').textContent = title;
  $('#message').textContent = message;
  menu.hidden = false;
  $('#who').hidden = joinForm.hidden = playing;
  $('#invite').hidden = !room;
  $('#invite b').textContent = room?.code ?? '';
  leaveButton.hidden = !playing;
  openButton.hidden = playing && (!session!.host || room !== null);
  openButton.textContent = playing ? 'Invitar amigos' : 'Crear partida en línea';
  playButton.hidden = over && !session!.host;
  playButton.textContent = over ? 'Otra vez' : playing ? 'Seguir' : 'Jugar';
  input.clear();
  if (!playButton.hidden) playButton.focus();
}
const home = (message = 'Roma ha caído. Lo que queda entre sus ruinas tiene hambre.') => showMenu('Ocaso', message);
const pauseMenu = () => showMenu('Ocaso', room || !session?.host ? 'La partida sigue mientras lees esto.' : 'En pausa.');
function hideMenu() {
  menu.hidden = true;
  (document.activeElement as HTMLElement | null)?.blur();
  input.clear();
}
function setBusy(on: boolean, message?: string) {
  busy = on;
  for (const b of [playButton, openButton, ...joinForm.querySelectorAll('button')]) b.disabled = on;
  if (message) $('#message').textContent = message;
}

function enter(next: Session, seed: number) {
  session = next;
  seenEvent = 0;
  clearActors();
  stage.setMap(seed, next.obstacles);
  hud.hidden = false;
  snapCamera = true;
  hideMenu();
}
function leave(message?: string) {
  attempt++;
  session?.close();
  room?.close();
  session = null;
  room = null;
  view = EMPTY;
  hud.hidden = true;
  snapCamera = true;
  setBusy(false);
  clearActors();
  home(message);
}
const playerName = () => {
  store('ocaso-nombre', nameInput.value.trim());
  return cleanName(nameInput.value);
};
const newSeed = () => fixedSeed ?? crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;

function startHost() {
  const host = new HostSession(newSeed(), playerName());
  enter(host, host.world.seed);
  return host;
}
playButton.addEventListener('click', () => {
  wake();
  if (!session) startHost();
  else {
    if (view.over && session instanceof HostSession) session.restart();
    hideMenu();
  }
});

const PROBLEMS: Record<string, string> = {
  'sin-servicio': 'No se ha podido contactar con el servicio que conecta a los jugadores. Comprueba tu conexión y prueba otra vez.',
  'no-existe': 'No hay ninguna sala con ese código. Revisa las letras y que el anfitrión tenga el juego abierto.',
  'sin-conexion': 'La sala existe, pero no se ha podido conectar. Suele pasar en redes de empresa o con VPN: prueba desde otra red.',
  version: 'El anfitrión tiene otra versión del juego. Recargad la página los dos.',
  lleno: 'Esa partida ya tiene cuatro jugadores.',
  perdida: 'Se ha perdido la conexión con el anfitrión.',
};
const explain = (e: unknown) => PROBLEMS[(e as Error).message] ?? PROBLEMS['sin-conexion'];

openButton.addEventListener('click', async () => {
  if (busy) return;
  wake();
  const mine = ++attempt;
  setBusy(true, 'Abriendo la sala…');
  try {
    const opened = await openRoom((link) => { if (session instanceof HostSession) session.accept(link); else link.close(); });
    if (mine !== attempt) return opened.close();
    room = opened;
    setBusy(false);
    if (!session) startHost();
    $('#room b').textContent = room.code;
    showMenu('Sala abierta', 'Pasa el código o el enlace a tus amigos. Pueden entrar en cualquier momento.');
  } catch (e) {
    if (mine === attempt) setBusy(false, explain(e));
  }
});

joinForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy) return;
  const code = cleanCode(codeInput.value);
  if (code.length < CODE_LENGTH) {
    $('#message').textContent = `El código tiene ${CODE_LENGTH} letras.`;
    return codeInput.focus();
  }
  wake();
  const mine = ++attempt;
  setBusy(true, 'Conectando con el anfitrión…');
  try {
    const link = await joinRoom(code);
    if (mine !== attempt) return link.close();
    const guest = new GuestSession(link, playerName());
    session = guest;
    guest.onReady = () => {
      setBusy(false);
      $('#room b').textContent = code;
      enter(guest, guest.seed);
    };
    guest.onLost = (why) => leave(PROBLEMS[why]);
  } catch (err) {
    if (mine === attempt) setBusy(false, explain(err));
  }
});
codeInput.addEventListener('input', () => { codeInput.value = cleanCode(codeInput.value); });
leaveButton.addEventListener('click', () => leave());
muteButton.addEventListener('click', () => {
  const off = muteButton.textContent === 'Sonido: sí';
  mute(off);
  muteButton.textContent = off ? 'Sonido: no' : 'Sonido: sí';
});
copyButton.addEventListener('click', async () => {
  const url = new URL(location.href);
  url.search = '';
  url.searchParams.set('sala', room!.code);
  try {
    await navigator.clipboard.writeText(url.href);
    copyButton.textContent = 'Enlace copiado';
  } catch {
    copyButton.textContent = 'No se pudo: dicta el código';
  }
  setTimeout(() => { copyButton.textContent = 'Copiar enlace'; }, 2500);
});
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !e.repeat) toggleMenu();
});
function toggleMenu() {
  if (!session || busy || view.over) return;
  if (menu.hidden) pauseMenu();
  else hideMenu();
}

// Menús con mando: la cruceta o el stick mueven el foco y A pulsa. Sobre el código, arriba y abajo cambian la letra.
let padBefore = new Set<string>();
function menuPad() {
  const pad = gamepads()[0], now = new Set<string>();
  if (pad) {
    const { axes, buttons } = pad, on = (i: number) => buttons[i].pressed;
    if (on(12) || axes[1] < -0.6) now.add('up');
    if (on(13) || axes[1] > 0.6) now.add('down');
    if (on(14) || axes[0] < -0.6) now.add('left');
    if (on(15) || axes[0] > 0.6) now.add('right');
    if (on(0)) now.add('ok');
    if (on(1)) now.add('back');
    if (on(9)) now.add('menu');
  }
  const hit = (k: string) => now.has(k) && !padBefore.has(k);
  if (hit('menu') && session) toggleMenu();
  else if (!menu.hidden) {
    const items = [...menu.querySelectorAll<HTMLElement>('button, input')].filter((el) => el.offsetParent && !(el as HTMLButtonElement).disabled);
    const at = items.indexOf(document.activeElement as HTMLElement);
    const editing = document.activeElement === codeInput && codeInput.value.length > 0;
    if (editing && (hit('up') || hit('down'))) {
      const v = codeInput.value, i = CODE_CHARS.indexOf(v[v.length - 1]);
      codeInput.value = v.slice(0, -1) + CODE_CHARS[(i + (hit('down') ? 1 : CODE_CHARS.length - 1)) % CODE_CHARS.length];
    } else if (document.activeElement === codeInput && hit('right') && codeInput.value.length < CODE_LENGTH) codeInput.value += 'A';
    else if (editing && hit('left')) codeInput.value = codeInput.value.slice(0, -1);
    else if (hit('down') || hit('right')) items[(at + 1) % items.length]?.focus();
    else if (hit('up') || hit('left')) items[(at - 1 + items.length) % items.length]?.focus();
    else if (hit('ok')) {
      const el = document.activeElement;
      if (el === codeInput) joinForm.requestSubmit();
      else if (el instanceof HTMLButtonElement) el.click();
      else playButton.click();
    } else if (hit('back') && session) toggleMenu();
  }
  padBefore = now;
}

// --- Dibujo del estado ---
const actors = new Map<number, Actor>(), foes = new Map<number, Actor & { k: Kind }>();
const names = new Map<number, HTMLElement>();
const shotMat = lifeMaterial('#ffffff', 0.9);
const arrows = ['flecha', 'jabalina'].map((name) => {
  const m = new THREE.InstancedMesh(geometry(name), shotMat, 64);
  m.frustumCulled = false;
  m.castShadow = true;
  m.count = 0;
  stage.scene.add(m);
  return m;
});
const dummy = new THREE.Object3D();
const HERO = 99, hero = addPlayer(newWorld(1), 0, '');
Object.assign(hero, { x: -11.5, z: -11.5, a: Math.PI / 4 + 0.35, inv: 0 });
let snapCamera = true, far = 28;
let lastAct = 'idle';

function dropActor(a: Actor) {
  stage.scene.remove(a.root);
  a.mat.dispose();
}
function clearActors() {
  for (const a of [...actors.values(), ...foes.values()]) dropActor(a);
  for (const el of names.values()) el.remove();
  fx.clear();
  actors.clear();
  foes.clear();
  names.clear();
  arrows.forEach((m) => { m.count = 0; });
}

function react(e: Ev) {
  if (e.k === 'hit' || e.k === 'block') {
    let near: Actor | undefined, best = 1.5;
    for (const f of foes.values()) { const d = Math.hypot(f.x - e.x, f.z - e.z); if (d < best) { best = d; near = f; } }
    const strong = e.n >= 20, by = view.players.find((p) => p.id === e.by), dir = by ? Math.atan2(e.x - by.x, e.z - by.z) : 0;
    if (near) near.flash = 1;
    fx.number(e.x, e.z, String(e.n), e.k === 'block' ? 'block' : strong ? 'big' : '');
    fx.impact(e.x, e.z, dir, strong, e.k === 'block' ? '#9dbcff' : '#ffb050');
    // Cuerpo a cuerpo, el arma se queda clavada un instante en lo que golpea.
    const hitter = actors.get(e.by);
    if (hitter && by && by.w !== 2) hitter.hold = Math.max(hitter.hold, strong ? 0.085 : 0.05);
    if (by && by.id === view.me?.id) { stage.kick(dir, strong ? 0.32 : 0.13); if (strong) stage.shake(0.07); }
    play(strong && e.k === 'hit' ? 'heavy' : e.k);
  } else if (e.k === 'die') {
    fx.burst(e.x, 0.8, e.z, 14, e.who === 'legionario' ? '#ffe2a0' : '#ff5a30', 7, 1.2, 2, e.n);
    fx.dust(e.x, e.z, 5);
    play('die');
  } else if (e.k === 'hurt') {
    const mine = Number(e.who) === view.me?.id, a = actors.get(Number(e.who));
    if (a) a.flash = a.flinch = 1;
    fx.burst(e.x, 1.1, e.z, 9, '#ff3a25', 6);
    if (mine) { fx.number(e.x, e.z, `-${e.n}`, 'mine'); stage.shake(0.3); play('hurt'); }
  } else if (e.k === 'spawn') fx.dust(e.x, e.z, 6, 1.4);
  else if (e.k === 'wave' || e.k === 'clear') play(e.k);
}

const text = (el: Element, value: string) => { if (el.textContent !== value) el.textContent = value; };
const weaponEls = WEAPONS.map((w, i) => {
  const el = document.createElement('span');
  el.textContent = `${i + 1} ${w.name}`;
  $('#weapons').append(el);
  return el;
});
const hpBar = $('#me .hp'), stBar = $('#me .st');
const fill = (bar: Element, k: number) => { (bar.firstElementChild as HTMLElement).style.transform = `scaleX(${Math.max(0, k).toFixed(3)})`; };
const party = new Map<number, HTMLElement>();

function drawHud() {
  const { me, players, wave, rest, enemies, over } = view;
  if (me) {
    fill(hpBar, me.hp / MAX_HP);
    text(hpBar.lastElementChild!, String(Math.ceil(me.hp)));
    fill(stBar, me.st / MAX_ST);
    stBar.classList.toggle('low', me.st < WEAPONS[me.w].cost);
    weaponEls.forEach((el, i) => el.classList.toggle('on', i === me.w));
    $('#down').hidden = me.act !== 'down' || over;
    text($('#down small'), `Vuelves en ${Math.max(0, Math.ceil(8 - me.t))}`);
  }
  text($('#wave b'), wave ? `Oleada ${wave}` : 'Prepárate');
  text($('#wave small'), rest > 0 ? `Llegan en ${Math.ceil(rest)}` : enemies.length ? `${enemies.length} en pie` : '');
  $('#room').hidden = !room && session?.host !== false;
  const others = players.filter((p) => p.id !== me?.id);
  for (const [id, el] of party) if (!others.some((p) => p.id === id)) { el.remove(); party.delete(id); }
  for (const p of others) {
    let el = party.get(p.id);
    if (!el) {
      el = document.createElement('div');
      el.innerHTML = '<span></span><div class="bar"><i></i></div>';
      (el.querySelector('i') as HTMLElement).style.background = COLORS[p.id];
      $('#party').append(el);
      party.set(p.id, el);
    }
    text(el.firstElementChild!, p.name);
    fill(el.lastElementChild!, p.hp / MAX_HP);
    el.classList.toggle('out', p.act === 'down');
  }
}

function draw(dt: number) {
  const { me, players, enemies, shots } = view;
  for (const [id, a] of actors) if (!players.some((p) => p.id === id) && (id !== HERO || me)) {
    dropActor(a);
    actors.delete(id);
    names.get(id)?.remove();
    names.delete(id);
  }
  for (const p of players) {
    let a = actors.get(p.id);
    if (!a) {
      a = createPlayer(p.id);
      a.x = p.x;
      a.z = p.z;
      stage.scene.add(a.root);
      actors.set(p.id, a);
    }
    if (posePlayer(a, p, dt)) {
      fx.swing(p, a.root, p.act === 'esp' || p.combo === 2 ? '#ff9a3c' : '#ffd9a0');
      if (p.w === 0 && p.act === 'atk' && p.combo === 2) fx.dust(p.x + Math.sin(p.a) * 1.6, p.z + Math.cos(p.a) * 1.6, 7, 1.2);
      play(p.w === 2 ? 'bow' : 'swing');
    }
    if (p.id !== me?.id) {
      let el = names.get(p.id);
      if (!el) {
        el = document.createElement('span');
        el.className = 'name';
        el.textContent = p.name;
        labels.append(el);
        names.set(p.id, el);
      }
      fx.project(el, p.x, 2.45, p.z);
    }
  }
  if (me) {
    if (me.act === 'roll' && lastAct !== 'roll') { play('roll'); fx.dust(me.x, me.z, 5); }
    lastAct = me.act;
  }
  // Lo que ha muerto cae donde estaba; si la partida se reinicia, simplemente se quita.
  for (const [id, a] of foes) if (!enemies.some((e) => e.id === id)) {
    a.warn!.visible = false;
    const end = view.events.find((e) => e.k === 'die' && Math.hypot(e.x - a.x, e.z - a.z) < 2);
    if (end) fx.fall(a, end.n);
    else dropActor(a);
    foes.delete(id);
  }
  for (const e of enemies) {
    let a = foes.get(e.id);
    if (!a) {
      a = Object.assign(createEnemy(e.k), { k: e.k, x: e.x, z: e.z });
      stage.scene.add(a.root);
      foes.set(e.id, a);
    }
    poseEnemy(a, e, dt);
  }
  for (const m of arrows) m.count = 0;
  for (const s of shots) {
    const m = arrows[s.own < 0 ? 1 : 0];
    if (m.count >= 64) continue;
    dummy.position.set(s.x, 1.15, s.z);
    dummy.rotation.y = s.a - Math.PI / 2;
    dummy.scale.setScalar(s.heavy ? 1.35 : 1);
    dummy.updateMatrix();
    m.setMatrixAt(m.count++, dummy.matrix);
    m.instanceMatrix.needsUpdate = true;
  }
  for (const e of view.events) if (e.id > seenEvent) { seenEvent = e.id; react(e); }
  if (session) drawHud();
  wind.uPush.value.forEach((v, i) => { const p = players[i]; v.set(p?.x ?? 999, 0, p?.z ?? 0); });
  if (me) stage.follow(me.x, me.z, dt, snapCamera, far);
  else { // portada: el héroe junto al fuego
    const a = actors.get(HERO) ?? createPlayer(0);
    if (!actors.has(HERO)) { stage.scene.add(a.root); actors.set(HERO, a); }
    posePlayer(a, hero, dt);
    stage.follow(hero.x - 1.4, hero.z + 1.4, dt, snapCamera, 14);
  }
  snapCamera = false;
}

// --- Bucle ---
const neutral: Omit<Cmd, 'n'> = { x: 0, z: 0, a: 0, b: 0, w: 0, l: 0 };
const mouseAim = (x: number, y: number) => {
  const p = stage.pick(x, y);
  return p && view.me ? Math.atan2(p.x - view.me.x, p.z - view.me.z) : 0;
};
const paused = () => frozen || (!menu.hidden && session?.host === true && !room);

function advance(forced?: Omit<Cmd, 'n'>) {
  if (!session) return;
  const idle = !menu.hidden || document.hidden;
  const cmd = forced ?? (idle ? { ...neutral, a: view.me?.a ?? 0, w: view.me?.w ?? 0 } : input.read(view, mouseAim));
  session.step(cmd);
}
let pending = 0;
let last = performance.now();
let ended = false;
function tick(now: number, render: boolean) {
  const dt = Math.min((now - last) / 1000, 0.25);
  last = now;
  if (render) menuPad();
  if (!paused()) {
    pending += dt;
    for (; pending >= STEP; pending -= STEP) advance();
  }
  if (!render) return;
  if (session) view = session.view(frozen ? 1 : pending / STEP);
  draw(frozen ? 0 : dt);
  if (view.over !== ended) {
    ended = view.over;
    if (ended) showMenu(`Habéis resistido ${view.wave - 1} oleadas`.replace(' 1 oleadas', ' 1 oleada'), session!.host ? 'Las ruinas siguen ahí.' : 'El anfitrión puede empezar otra vez.');
    else if (session && !menu.hidden) hideMenu();
  }
  if (!menu.hidden) showHelp();
  fx.update(frozen ? 0 : dt);
  stage.animate(now / 1000);
  stage.watch(dt);
  stage.render();
  frame++;
}
let frame = 0;
stage.renderer.setAnimationLoop((now) => { if (!document.hidden) tick(Math.max(now, last), true); });

// Con la pestaña oculta el navegador para el dibujo, y con él pararía la partida de todos si es la del anfitrión.
// Los temporizadores de un worker no se frenan, así que marcan el ritmo mientras tanto.
const ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33)'], { type: 'text/javascript' })));
ticker.onmessage = () => { if (document.hidden && session && (room || !session.host)) tick(performance.now(), false); };
document.addEventListener('visibilitychange', () => { if (document.hidden && session?.host && !room && menu.hidden && !testing) pauseMenu(); });
addEventListener('pagehide', () => { session?.close(); room?.close(); });

stage.setMap(TITLE_SEED, makeObstacles(TITLE_SEED));
setBusy(false); // antes de home(): un botón desactivado no recibe el foco
home();
// Compila de antemano los shaders de la pelea: si no, el primer enemigo da un tirón. No se liberan a propósito.
{
  const warm: THREE.Object3D[] = [createPlayer(0).root, ...(['lobo', 'satiro', 'legionario'] as const).map((k) => {
    const a = createEnemy(k);
    a.warn!.visible = true;
    return a.root;
  }), fx.keep];
  stage.scene.add(...warm);
  stage.render();
  stage.scene.remove(...warm);
}
if (codeInput.value) {
  $('#message').textContent = 'Te han invitado a una partida. Escribe tu nombre y pulsa Unirse.';
  joinForm.querySelector('button')!.focus();
}

// --- Modo de prueba: activo en desarrollo o con ?test (contrato de la skill threejs-qa-release) ---
if (testing) {
  const host = () => {
    if (!(session instanceof HostSession)) throw new Error('Solo en la partida del anfitrión');
    return session;
  };
  const begin = () => { if (session) leave(); return startHost(); };
  const states: Record<string, () => void> = {
    'active-play': begin,
    /** Pelea con los tres enemigos preparando el golpe y el jugador atacando: para revisar el aspecto. */
    combat: () => {
      const h = begin(), w = h.world;
      w.rest = 1e9;
      w.wave = 3;
      Object.assign(w.players[0], { x: 0, z: 0, inv: 0, a: 0.5 });
      const at: [Kind, number, number][] = [['lobo', 2.2, 3], ['legionario', -1.6, 2.6], ['satiro', 6, -3], ['lobo', -5, -2], ['satiro', -4, 6], ['legionario', 5, 5]];
      for (const [k, x, z] of at) Object.assign(spawnEnemy(w, k, { x, z }), { a: Math.atan2(-x, -z), act: 'wind', t: KINDS[k].wind * 0.3 });
      for (let i = 0; i < 8; i++) advance({ x: 0, z: 0, a: 0.5, b: 1, w: 0, l: 0 });
    },
    'game-over': () => {
      const h = begin();
      h.world.wave = 4;
      Object.assign(h.world.players[0], { act: 'down', hp: 0 });
      advance(neutral);
    },
  };
  Object.assign(window, {
    __THREE_GAME_TEST_HOOKS__: {
      seed: (n: number) => { fixedSeed = n; },
      setState: (name: string) => {
        if (!Object.hasOwn(states, name)) throw new Error(`Estado desconocido: ${name}`);
        states[name]();
        return { state: name };
      },
      setPausedForScreenshot: (value: boolean) => { frozen = value; },
      /** Avanza la partida sin esperar al reloj, con una orden fija. */
      advance: (seconds: number, cmd: Partial<Cmd> = {}) => {
        for (let i = 0; i < Math.round(seconds / STEP); i++) advance({ ...neutral, ...cmd });
      },
      /** Con la partida congelada, avanza y anima `frames` fotogramas: para revisar un golpe paso a paso. */
      film: (frames: number, cmd: Partial<Cmd> = {}) => {
        for (let i = 0; i < frames; i++) {
          advance({ ...neutral, ...cmd });
          view = session!.view(1);
          draw(STEP);
          fx.update(STEP);
        }
      },
      place: (x: number, z: number) => { Object.assign(host().world.players[0], { x, z }); snapCamera = true; },
      zoom: (distance = 28) => { far = distance; snapCamera = true; },
      /** Quita oleadas y enemigos, para probar controles sin sobresaltos. */
      calm: () => { Object.assign(host().world, { enemies: [], queue: [], rest: 1e9 }); },
      spawn: (k: Kind, x: number, z: number) => { spawnEnemy(host().world, k, { x, z }); },
    },
  });
  Object.defineProperty(window, '__THREE_GAME_DIAGNOSTICS__', {
    get: () => ({
      frame, arena: ARENA,
      wave: view.wave, over: view.over, host: session?.host ?? null, room: room?.code ?? null,
      player: view.me && { ...view.me },
      players: view.players.map((p) => ({ id: p.id, name: p.name, x: p.x, z: p.z, w: p.w, hp: p.hp })),
      enemies: view.enemies.map((e) => ({ id: e.id, k: e.k, x: e.x, z: e.z, hp: e.hp, act: e.act })),
      renderer: { ...stage.renderer.info.render, ...stage.renderer.info.memory },
    }),
  });
}
