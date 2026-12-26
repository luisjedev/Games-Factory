import * as THREE from 'three';
import { createEnemy, createMerchant, createPlayer, geometry, loadModels, poseEnemy, posePlayer, release, type Actor } from './actors.ts';
import { createFx } from './fx.ts';
import { signIn, signOut, whoPlays, type Account, type Entry } from './cuenta.ts';
import { createBase } from './base.ts';
import { createInput, gamepads, type Press } from './input.ts';
import { bare, make, wield } from './equipo.ts';
import { TREES, type Tree } from './talentos.ts';
import { ruinOf } from './ruinas.ts';
import { CAVES, caveAt } from './cuevas.ts';
import { createCaves } from './gruta.ts';
import { createStall } from './puesto.ts';
import { createRods } from './pesca.ts';
import { type Gem, GEMS, ITEMS, PIECE_LIST, ROD, isGem, FOOD, pieceInfo, readyOf, recipeOf, type Item, type Station } from './items.ts';
import { moveFocus, stickWay, type Way } from './focus.ts';
import { Land, NODES, dist, keyAt, spot, type NodeKind } from './land.ts';
import { CODE_CHARS, CODE_LENGTH, cleanCode, joinRoom, openRoom, type Room } from './link.ts';
import { EMPTY, GuestSession, HostSession, cleanName, type Session } from './net.ts';
import { lifeMaterial, veil, wind } from './material.ts';
import { readSave, type Save } from './save.ts';
import { QUALITY, createStage, type Quality } from './scene.ts';
import { ambience, play as sound, setSound, wake, type Sound } from './sound.ts';
import { AID, GREED, NEED, PASS, RESPAWN, abed, angleDiff, angleTo, biting, kin, isBoss, castSpot, type Vec, KINDS, STEP, addPlayer, canSleep, damaged, gatherTime, hurtPlayer, maxFood, maxHp, moveOf, newWorld, nodeAt, reachable, promote, spawnEnemy, type Act, type Cmd, type Enemy, type Ev, type Kind, type Player } from './sim.ts';
import { RARITIES, rarityOf } from './rareza.ts';
import { createTerrain } from './terrain.ts';
import { createUi, heading8, type Prompt } from './ui.ts';
import { DAY, dark, dayOf, raidOn } from './noche.ts';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const canvas = $<HTMLCanvasElement>('canvas'), menu = $('#menu'), hud = $('#hud'), labels = $('#labels');
const playButton = $<HTMLButtonElement>('#play'), openButton = $<HTMLButtonElement>('#open'), leaveButton = $<HTMLButtonElement>('#leave');
const muteButton = $<HTMLButtonElement>('#mute'), copyButton = $<HTMLButtonElement>('#copy');
const joinForm = $<HTMLFormElement>('#join'), codeInput = $<HTMLInputElement>('#code'), nameInput = $<HTMLInputElement>('#name');
const query = new URLSearchParams(location.search);
const testing = import.meta.env.DEV || query.has('test');

// Antes de cargar: si se rellenan después, borran lo que ya se haya escrito.
nameInput.value = store('ocaso-nombre') ?? '';
codeInput.value = cleanCode(query.get('sala') ?? '');

// --- Pantalla de carga ---
const splash = $('#splash');
const splashSay = (text: string) => { splash.querySelector('p')!.textContent = text; };
/** Cambia el anillo por un botón y espera a que lo pulsen, también con la A del mando. */
function splashAsk(text: string, label: string) {
  const b = splash.querySelector('button')!;
  splashSay(text);
  b.textContent = label;
  b.hidden = false;
  splash.classList.add('ask');
  b.focus();
  return new Promise<void>((done) => {
    let down = true; // la A que ya venía pulsada no cuenta
    const pad = setInterval(() => {
      const now = gamepads()[0]?.buttons[0].pressed ?? false;
      if (now && !down) b.click();
      down = now;
    }, 50);
    b.addEventListener('click', () => {
      clearInterval(pad);
      b.hidden = true;
      splash.classList.remove('ask');
      done();
    }, { once: true });
  });
}
// Se mira a la vez que se carga: quien tenga que ir a Google no espera a los modelos. Con ?test se juega sin cuenta.
const entering: Promise<Entry> = query.has('test') ? Promise.resolve('libre') : whoPlays().catch(() => 'libre');

try {
  await loadModels((done) => { splash.querySelector('b')!.textContent = `${Math.round(done * 100)} %`; });
} catch (e) {
  void splashAsk('No se ha podido cargar el juego. Comprueba tu conexión.', 'Reintentar').then(() => location.reload());
  throw e;
}
splashSay('Preparando la isla…');
await new Promise((done) => setTimeout(done, 30)); // que se pinte el texto antes de montar la escena
const stage = createStage(canvas);
const fx = createFx(stage, labels);
const input = createInput(canvas);
const terrain = createTerrain(stage), base = createBase(stage, terrain);
const TITLE = new Land(11);
let land = TITLE; // la isla que se está dibujando
const ui = createUi((name, custom) => stage.icon(name, custom), (p) => base.icon(p), terrain, (a) => doAct(a), (me) => {
  // Se copia lo justo del jugador: quieto, de frente a la cámara y sin parpadeos.
  const who = { ...hero, x: 0, z: 0, a: Math.PI / 2, eq: me.eq, w: me.w, hand: me.hand };
  mirror ??= createPlayer(me.id);
  posePlayer(mirror, who, 1);
  return stage.portrait(mirror.root, 250, 280);
});
let mirror: Actor | undefined;

let account: Account | null = null; // null: se juega sin cuenta
const logoutButton = $<HTMLButtonElement>('#logout');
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
const qualityButton = $<HTMLButtonElement>('#quality'), LEVELS = Object.keys(QUALITY) as Quality[];
let quality: Quality = LEVELS.find((q) => q === store('ocaso-calidad')) ?? 'media';
function setQuality(q: Quality) {
  quality = q;
  stage.setQuality(q);
  terrain.setGrass(QUALITY[q].grass);
  qualityButton.textContent = `Gráficos: ${q === 'alta' ? 'altos' : q === 'media' ? 'medios' : 'bajos'}`;
}
setQuality(quality);
qualityButton.addEventListener('click', () => {
  setQuality(LEVELS[(LEVELS.indexOf(quality) + 1) % LEVELS.length]);
  store('ocaso-calidad', quality);
});
/** Clave secreta de este navegador: con ella el anfitrión reconoce a quien vuelve y le devuelve lo suyo. */
const myKey = store('ocaso-clave') ?? crypto.randomUUID();
store('ocaso-clave', myKey);

// --- Mundos guardados en este navegador ---
const SAVE = 'ocaso-mundo-';
function readWorld(id: string): Save | null {
  try { return readSave(JSON.parse(store(SAVE + id) ?? 'null')); } catch { return null; }
}
function worldList(): Save[] {
  let ids: string[] = [];
  try { ids = Object.keys(localStorage).filter((k) => k.startsWith(SAVE)).map((k) => k.slice(SAVE.length)); } catch { /* sin almacenamiento */ }
  return ids.map(readWorld).filter((w) => w !== null).sort((a, b) => b.date - a.date);
}
/** Devuelve false si el navegador no deja guardar. */
function writeWorld(w: Save) {
  try { localStorage.setItem(SAVE + w.id, JSON.stringify(w)); return true; } catch { return false; }
}
let chosen: string | null = worldList()[0]?.id ?? null; // el que abre el botón principal; null: uno nuevo
let sinceSave = 0;
let savedAt = 0; // fecha de la última copia que esta pestaña leyó o escribió
/** Guarda el mundo. Devuelve qué ha fallado, o '' si está a salvo. */
function saveNow() {
  sinceSave = 0;
  if (!(session instanceof HostSession)) return '';
  const save = session.save(), stored = readWorld(save.id);
  let why = '';
  if (stored && stored.date !== savedAt) why = 'Este mundo ha seguido en otra pestaña: aquí ya no se guarda.';
  else if (writeWorld(save)) savedAt = save.date;
  else why = 'No se ha podido guardar: el navegador no deja.';
  if (why) ui.say(why, 6);
  return why;
}
const since = (seconds: number) => (seconds < 3600 ? `${Math.max(1, Math.round(seconds / 60))} min` : `${Math.floor(seconds / 3600)} h ${Math.round((seconds % 3600) / 60)} min`);

const HELP = {
  teclado: [['WASD', 'moverte'], ['Ratón', 'apuntar'], ['Clic izquierdo', 'atacar: 3 clics, 3 golpes'], ['Clic derecho', 'especial, o cubrirte'], ['Mayús', 'correr: gasta energía'], ['Espacio', 'rodar'], ['1 2 o rueda', 'cambiar de arma'], ['E', 'usar, pescar, o mantener para recolectar'], ['F', 'comer'], ['B', 'construir'], ['3, 4 y 5', 'botín: necesidad, codicia o pasar'], ['Tab, C, T y M', 'bolsa, equipo, talentos y mapa'], ['Esc', 'menú']],
  mando: [['Stick izquierdo', 'moverte'], ['Stick derecho', 'apuntar (opcional)'], ['RT', 'correr: gasta energía'], ['X', 'atacar: 3 pulsaciones, 3 golpes'], ['Y o LT', 'ataque especial'], ['B', 'rodar'], ['A', 'usar o rodar; mantener, recolectar'], ['LB y RB', 'cambiar de arma'], ['Cruceta ↑', 'construir'], ['Cruceta ↓', 'comer'], ['Cruceta ← → y R3', 'botín: necesidad, codicia o pasar'], ['Vista', 'bolsa; LB y RB, equipo y más'], ['Menú', 'abrir el menú']],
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
  const playing = session !== null, next = chosen && readWorld(chosen);
  $('#title').textContent = title;
  $('#message').textContent = message;
  menu.hidden = false;
  worldsBox.hidden = true;
  for (const id of ['#play', '#mute', '#quality', '#help']) $(id).hidden = false;
  $('#who').hidden = joinForm.hidden = worldsButton.hidden = playing;
  logoutButton.hidden = playing || !account;
  $('#invite').hidden = !room;
  $('#invite b').textContent = room?.code ?? '';
  leaveButton.hidden = !playing;
  leaveButton.textContent = session?.host ? 'Guardar y salir' : 'Salir de la partida';
  exportButton.hidden = !(session?.host);
  openButton.hidden = playing && (!session!.host || room !== null);
  openButton.textContent = playing ? 'Invitar amigos' : 'Jugar en línea con amigos';
  playButton.textContent = playing ? 'Seguir' : next ? `Continuar «${next.name}»` : 'Jugar';
  input.clear();
  playButton.focus();
}
const home = (message = 'Roma ha caído. Entre sus ruinas aún se puede empezar de nuevo.') => showMenu('Ocaso', message);
const pauseMenu = () => {
  const why = saveNow();
  showMenu('Ocaso', why ? `${why} Descarga una copia antes de salir.` : room || !session?.host ? 'La partida sigue mientras lees esto.' : 'En pausa. Partida guardada.');
};
function hideMenu() {
  menu.hidden = true;
  (document.activeElement as HTMLElement | null)?.blur();
  input.clear();
}

// --- Pantalla de mundos ---
const worldsBox = $('#worlds'), worldsButton = $<HTMLButtonElement>('#manage'), exportButton = $<HTMLButtonElement>('#export'), file = $<HTMLInputElement>('#file');
function download(w: Save) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(w)], { type: 'application/json' }));
  a.download = `ocaso-${w.name.toLowerCase().replace(/[^a-z0-9áéíóúñ]+/g, '-')}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
exportButton.addEventListener('click', () => { if (session instanceof HostSession) download(session.save()); });
function showWorlds(message = 'Elige con cuál seguir. Se guardan solo en este navegador: descarga una copia si te importan.') {
  showMenu('Mundos', message);
  for (const e of ['#play', '#open', '#who', '#join', '#manage', '#mute', '#quality', '#logout', '#help']) $(e).hidden = true;
  worldsBox.hidden = false;
  const button = (label: string, cls: string, click: (b: HTMLButtonElement) => void) => {
    const b = document.createElement('button');
    b.className = cls;
    b.textContent = label;
    b.addEventListener('click', () => click(b));
    return b;
  };
  const list = worldList(), now = list.find((w) => w.id === chosen);
  worldsBox.replaceChildren(
    ...list.map((w) => {
      const b = button(w.name, w.id === chosen ? 'soft world on' : 'soft world', () => { chosen = w.id; showWorlds(); });
      const small = document.createElement('small');
      small.textContent = `${since(w.time)} de juego · ${new Date(w.date).toLocaleDateString('es', { day: 'numeric', month: 'long' })} · ${Object.keys(w.players).length === 1 ? '1 jugador' : `${Object.keys(w.players).length} jugadores`}`;
      b.append(small);
      return b;
    }),
    button('Mundo nuevo', chosen ? 'soft' : 'soft on', () => { chosen = null; home('Se creará un mundo nuevo al empezar.'); }),
    button('Importar una copia', 'soft', () => file.click()),
  );
  if (now) {
    let sure = false;
    worldsBox.append(
      button(`Descargar copia de «${now.name}»`, 'soft', () => download(now)),
      button(`Borrar «${now.name}»`, 'soft', (b) => {
        if (!sure) { sure = true; b.textContent = '¿Borrarlo para siempre? Pulsa otra vez'; b.classList.add('danger'); return; }
        try { localStorage.removeItem(SAVE + now.id); } catch { /* nada que borrar */ }
        chosen = worldList()[0]?.id ?? null;
        showWorlds('Mundo borrado.');
      }),
    );
  }
  worldsBox.append(button('Volver', '', () => home()));
  (worldsBox.querySelector<HTMLElement>('.on') ?? worldsBox.querySelector('button'))!.focus();
}
worldsButton.addEventListener('click', () => showWorlds());
file.addEventListener('change', async () => {
  const picked = file.files?.[0];
  file.value = '';
  if (!picked) return;
  let save: Save | null = null;
  try { save = picked.size < 5e6 ? readSave(JSON.parse(await picked.text())) : null; } catch { /* no es JSON */ }
  if (!save) return showWorlds('Ese archivo no es una partida de Ocaso.');
  if (readWorld(save.id)) save = { ...save, id: crypto.randomUUID(), name: `${save.name.slice(0, 22)} (copia)` }; // nunca pisa lo que ya hay
  save.date = Date.now();
  if (!writeWorld(save)) return showWorlds('El navegador no deja guardar más datos.');
  chosen = save.id;
  showWorlds(`«${save.name}» importado.`);
});
function setBusy(on: boolean, message?: string) {
  busy = on;
  for (const b of [playButton, openButton, worldsButton, ...joinForm.querySelectorAll('button')]) b.disabled = on;
  if (message) $('#message').textContent = message;
}

function setLand(next: Land) {
  land = next;
  terrain.setLand(next);
  base.setLand(next);
  goneSize = next.gone.size;
  lootedSize = next.looted.size;
  goneSeen = new Set(next.gone.keys());
  snapCamera = true;
}
function enter(next: Session) {
  session = next;
  seenEvent = 0;
  clearActors();
  setLand(next.land);
  ui.setLand(next.land);
  input.mode = 'lucha';
  hud.hidden = false;
  hideMenu();
}
function leave(message?: string) {
  attempt++;
  if (session?.host) saveNow();
  if (session instanceof HostSession) chosen = session.save().id;
  session?.close();
  room?.close();
  session = null;
  room = null;
  view = EMPTY;
  hud.hidden = true;
  ui.show(null);
  setBuilding(false);
  setBusy(false);
  clearActors();
  setLand(TITLE);
  home(message);
}
const playerName = () => {
  store('ocaso-nombre', nameInput.value.trim());
  return cleanName(nameInput.value);
};
const newSeed = () => fixedSeed ?? crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;

function startHost(fresh = false) {
  const save = !fresh && chosen ? readWorld(chosen) : null, name = playerName();
  const used = worldList().map((w) => w.name);
  let title = `Mundo de ${name}`;
  for (let i = 2; used.includes(title); i++) title = `Mundo de ${name} ${i}`;
  const host = new HostSession(save ?? { id: crypto.randomUUID(), name: title, seed: newSeed() }, name);
  savedAt = save?.date ?? 0;
  enter(host);
  return host;
}
playButton.addEventListener('click', () => {
  wake();
  if (!session) startHost();
  else hideMenu();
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
    const guest = new GuestSession(link, playerName(), myKey);
    session = guest;
    guest.onReady = () => {
      setBusy(false);
      $('#room b').textContent = code;
      enter(guest);
    };
    guest.onLost = (why) => leave(PROBLEMS[why]);
  } catch (err) {
    if (mine === attempt) setBusy(false, explain(err));
  }
});
codeInput.addEventListener('input', () => { codeInput.value = cleanCode(codeInput.value); });
leaveButton.addEventListener('click', () => {
  const LOSE = 'Salir sin guardar';
  if (leaveButton.textContent !== LOSE && saveNow()) {
    pauseMenu(); // explica el fallo; salir pide otra pulsación
    leaveButton.textContent = LOSE;
  } else leave();
});
logoutButton.addEventListener('click', async () => {
  await signOut();
  location.reload();
});
const HEAR = ['Sonido: sí', 'Sonido: sin música', 'Sonido: no'];
let hear = 0;
function setHear(i: number) {
  hear = i;
  setSound(i < 2, i < 1);
  muteButton.textContent = HEAR[i];
}
setHear(Math.max(0, HEAR.indexOf(`Sonido: ${store('ocaso-sonido') ?? 'sí'}`)));
muteButton.addEventListener('click', () => { setHear((hear + 1) % 3); store('ocaso-sonido', HEAR[hear].slice(8)); });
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
  if (e.code === 'Escape' && !e.repeat) back();
});
/** Cierra lo que haya abierto, y si no hay nada, abre el menú. */
function back() {
  if (!worldsBox.hidden) home();
  else if (ui.open) closePanel();
  else if (input.mode === 'obra') setBuilding(false);
  else toggleMenu();
}
function closePanel() {
  ui.show(null);
  input.clear();
}
function toggleMenu() {
  if (!session || busy) return;
  if (menu.hidden) pauseMenu();
  else hideMenu();
}

// Menús con mando: la cruceta o el stick mueven el foco y A pulsa. Sobre el código, arriba y abajo cambian la letra.
let padBefore = new Set<string>(), repeat = Infinity, stick: Way | undefined;
const WAYS: Record<string, Way> = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
addEventListener('keydown', (e) => {
  const box = menu.hidden ? $('#panel') : menu, way = WAYS[e.code], typing = e.target instanceof HTMLInputElement;
  if (box.hidden || !way || (typing && !/^Arrow(Up|Down)$/.test(e.code))) return;
  e.preventDefault();
  moveFocus(box, way, false, !e.repeat);
});
function menuPad() {
  const pad = gamepads()[0], now = new Set<string>();
  if (pad) {
    const { axes, buttons } = pad, on = (i: number) => buttons[i].pressed;
    stick = stickWay(axes[0], axes[1], stick);
    (['up', 'down', 'left', 'right'] as const).forEach((k, i) => { if (on(12 + i) || (stick === k && ![12, 13, 14, 15].some(on))) now.add(k); });
    if (on(0)) now.add('ok');
    if (on(1)) now.add('back');
    if (on(9)) now.add('menu');
    if (on(4)) now.add('prev');
    if (on(5)) now.add('next');
  }
  if (now.size) input.device = 'mando'; // en los menús no se leen los controles del juego
  const hit = (k: string) => now.has(k) && !padBefore.has(k);
  // Con la dirección mantenida, el foco sigue avanzando.
  const ways = ['up', 'down', 'left', 'right'] as const, held = ways.find(hit) ?? ways.find((k) => now.has(k)), time = performance.now();
  let way: Way | undefined;
  if (!held) repeat = Infinity;
  else if (hit(held) || time > repeat) { way = held; repeat = time + (hit(held) ? 340 : 95); }
  const box = menu.hidden ? $('#panel') : menu;
  // El stick derecho desplaza la lista sin mover el foco.
  if (pad && !box.hidden && Math.abs(pad.axes[3]) > 0.25) (document.activeElement?.closest('.list') ?? box.querySelector('.list') ?? box).scrollTop += pad.axes[3] * 14;
  if (hit('menu') && session) toggleMenu();
  else if (!box.hidden) {
    const editing = document.activeElement === codeInput && codeInput.value.length > 0;
    if (editing && (hit('up') || hit('down'))) {
      const v = codeInput.value, i = CODE_CHARS.indexOf(v[v.length - 1]);
      codeInput.value = v.slice(0, -1) + CODE_CHARS[(i + (hit('down') ? 1 : CODE_CHARS.length - 1)) % CODE_CHARS.length];
    } else if (document.activeElement === codeInput && hit('right') && codeInput.value.length < CODE_LENGTH) codeInput.value += 'A';
    else if (editing && hit('left')) codeInput.value = codeInput.value.slice(0, -1);
    else if (way) moveFocus(box, way, true, hit(way));
    else if (box !== menu && (hit('next') || hit('prev'))) ui.turn(hit('next') ? 1 : -1);
    else if (hit('ok')) {
      const el = document.activeElement;
      if (el === codeInput) joinForm.requestSubmit();
      else if (el instanceof HTMLButtonElement) el.click();
      else if (box === menu) playButton.click();
    } else if (hit('back') && (session || !worldsBox.hidden)) back();
  }
  padBefore = now;
}

// --- Dibujo del estado ---
const actors = new Map<number, Actor>(), foes = new Map<number, Actor & { k: Kind; act?: string }>();
const names = new Map<number, HTMLElement>();
const shotMat = lifeMaterial('#ffffff', 0.9);
const arrows = ['flecha', 'jabalina', 'orbe'].map((name) => {
  const m = name === 'orbe' ? new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.16, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color('#b48cff').multiplyScalar(1.15) }), 64) : new THREE.InstancedMesh(geometry(name), shotMat, 64);
  m.frustumCulled = false;
  m.castShadow = true;
  m.count = 0;
  stage.scene.add(m);
  return m;
});
const dummy = new THREE.Object3D();
const HERO = 99, hero = addPlayer(newWorld(1), 0, '');
Object.assign(hero, { x: -2.3, z: -2.3, a: Math.PI / 4 + 0.35, inv: 0 });
let snapCamera = true, far = 28, lastX = 0, lastZ = 0;
let lastAct = 'idle';

/** Barra de vida sobre un enemigo herido. El jefe tiene la suya arriba. */
const lives = new Map<number, HTMLElement>(), TALL: Record<Kind, number> = { lobo: 1.75, satiro: 2.3, legionario: 2.6, arpia: 2.4, ciervo: 2.5, jabali: 2, minotauro: 0, erimanto: 0, centurion: 0, celeno: 0 };
function life(e: Enemy, dt: number) {
  let el = lives.get(e.id);
  if (e.hp >= e.top || e.hp <= 0 || isBoss(e.k) || dt <= 0) { if (dt > 0 && el) { el.remove(); lives.delete(e.id); } return; }
  if (!el) {
    el = document.createElement('span');
    el.className = e.elite ? 'life elite' : 'life';
    el.append(document.createElement('i'));
    labels.append(el);
    lives.set(e.id, el);
  }
  (el.firstChild as HTMLElement).style.transform = `scaleX(${(e.hp / e.top).toFixed(3)})`;
  fx.project(el, e.x, TALL[e.k] * (e.elite ? 1.24 : 1), e.z);
}
function clearActors() {
  for (const a of [...actors.values(), ...foes.values()]) release(a);
  for (const el of [...names.values(), ...lives.values()]) el.remove();
  lives.clear();
  fx.clear();
  rods.clear();
  actors.clear();
  foes.clear();
  names.clear();
  for (const m of loot.values()) m.removeFromParent();
  loot.clear();
  arrows.forEach((m) => { m.count = 0; });
}

const CHIPS: Record<string, string> = { cipres: '#a9764a', olivo: '#a9764a', roca: '#b7aa98', veta: '#e08a4a', mata: '#8fa04a', higuera: '#93b04e', rama: '#a9764a', canto: '#b7aa98' };
let crit = false; // el siguiente golpe es certero
function react(e: Ev) {
  const play = (name: Sound) => sound(name, e.x, e.z);
  const mine = e.by === view.me?.id;
  if (e.k === 'chip' || e.k === 'fell') {
    const o = land.nodes[e.n], by = view.players.find((p) => p.id === e.by), dir = by ? Math.atan2(o.x - by.x, o.z - by.z) : 0;
    const hard = e.who === 'roca' || e.who === 'veta', soft = NODES[e.who as NodeKind].soft;
    const x = o.x - Math.sin(dir) * 0.45, z = o.z - Math.cos(dir) * 0.45, hitter = actors.get(e.by);
    fx.burst(x, soft ? 0.5 : 0.95, z, soft ? 12 : 9, CHIPS[e.who], 5, soft ? 1.2 : 1.5, 1, dir + Math.PI);
    if (hard) fx.burst(x, 0.9, z, 5, '#ffd9a0', 7, 0.7, 3, dir + Math.PI);
    if (hitter && !soft) hitter.hold = Math.max(hitter.hold, 0.025);
    if (mine && !soft) stage.kick(dir, 0.12);
    if (e.k === 'chip') terrain.shake(e.n);
    else {
      terrain.fell(e.n, e.x);
      if (hard || soft) fx.dust(o.x, o.z, hard ? 9 : 3, hard ? 1.5 : 0.8);
      else setTimeout(() => { fx.dust(o.x + Math.sin(e.x) * 3, o.z + Math.cos(e.x) * 3, 12, 1.6); if (view.me && Math.hypot(view.me.x - o.x, view.me.z - o.z) < 14) stage.shake(0.12); }, 900);
    }
    // Desde el recurso: en `fell`, `e.x` es un ángulo, no un sitio.
    sound(hard ? 'pick' : 'chop', o.x, o.z);
    if (e.k === 'fell' && !hard && !soft) sound('fell', o.x, o.z);
    return;
  }
  if (e.k === 'got') { if (mine) { ui.got(e.who, e.n); if (isGem(e.who)) { ui.title(GEMS[e.who].name, 'Engárzala en un arma: pestaña Gemas'); play('gem'); } else play('got'); } return; }
  if (e.k === 'cast') { play('swing'); return; }
  if (e.k === 'flee') { if (mine) ui.say('Se ha escapado'); return; }
  if (e.k === 'fish') { fx.burst(e.x, 0.1, e.z, 16, '#cfeaf2', 5, 1, 1); rods.leap(e.by, e); play('splash'); return; }
  if (e.k === 'build' || e.k === 'unbuild') { fx.dust(e.x, e.z, 7, 1.1); play('build'); return; }
  if (e.k === 'burn') { fx.number(e.x, e.z, String(e.n), 'burn'); return; }
  if (e.k === 'zap') { const [x, z] = e.who.split('|').map(Number); fx.bolt(e.x, e.z, x, z); play('zap'); return; }
  if (e.k === 'wave2') { fx.shock(e.x, e.z, 3.6, GEMS.onda.color); play('fell'); return; }
  if (e.k === 'blast') { fx.blast(e.x, e.z, e.n); play('blast'); if (mine && e.n > 2.5) stage.shake(0.1); return; }
  if (e.k === 'quake') { fx.shock(e.x, e.z, e.n, '#ffb060'); fx.dust(e.x, e.z, 14, 1.8); play('slam'); if (mine || (view.me && Math.hypot(view.me.x - e.x, view.me.z - e.z) < 9)) stage.shake(0.14); return; }
  if (e.k === 'guard' || e.k === 'parry' || e.k === 'open') {
    const who = actors.get(e.by), p = view.players.find((o) => o.id === e.by), dir = p?.a ?? 0, x = e.x + Math.sin(dir) * 0.6, z = e.z + Math.cos(dir) * 0.6;
    if (who) who.flinch = 1;
    if (e.k === 'parry') { fx.impact(x, z, dir, true, '#ffe7a0'); fx.number(e.x, e.z, 'Desviado', 'big'); if (mine) stage.kick(dir, 0.2); }
    else fx.burst(x, 1.1, z, e.k === 'open' ? 18 : 9, '#ffd9a0', 6, 0.8, 3, dir);
    if (e.k === 'guard' && mine) { fx.number(e.x, e.z, `-${e.n}`, 'mine'); stage.shake(0.12); }
    if (e.k === 'open' && mine) ui.say('Te han abierto la guardia');
    play(e.k === 'parry' ? 'parry' : 'guard');
    return;
  }
  if (e.k === 'roar') { play('roar'); stage.shake(0.1); fx.shock(e.x, e.z, 6, '#ff5030'); ui.say('El Minotauro se enfurece', 3); return; }
  if (e.k === 'stagger') { fx.dust(e.x, e.z, 16, 2); fx.number(e.x, e.z, 'Aturdido', 'big'); play('crash'); return; }
  if (e.k === 'won') { ui.title('El Minotauro ha caído', land.beaten > 1 ? 'Los asedios serán aún más duros' : 'Los asedios serán más duros desde ahora'); play('clear'); return; }
  if (e.k === 'level') {
    fx.shock(e.x, e.z, 2.6, '#ffd36a');
    fx.burst(e.x, 1, e.z, 26, '#ffe2a0', 4, 1, 3);
    const tree = TREES[e.who as Tree].toLowerCase();
    if (mine) { ui.title(`Nivel ${e.n} de ${tree}`, 'Tienes un punto de talento'); play('clear'); } else ui.say(`${view.players.find((p) => p.id === e.by)?.name ?? 'Un amigo'} sube a nivel ${e.n} de ${tree}`);
    return;
  }
  if (e.k === 'breath') { fx.shock(e.x, e.z, 2.2, '#fff0c0'); fx.number(e.x, e.z, 'Último aliento', 'big'); play('parry'); return; }
  if (e.k === 'crit') { crit = true; return; }
  if (e.k === 'equip') { if (mine) play('build'); return; }
  if (e.k === 'socket') { if (mine) play(e.who ? 'gem' : 'got'); return; }
  if (e.k === 'crack' || e.k === 'break') {
    const near = view.me ? Math.hypot(view.me.x - e.x, view.me.z - e.z) < 24 : false;
    fx.burst(e.x, 0.9, e.z, e.k === 'break' ? 26 : 8, '#a9764a', e.k === 'break' ? 6 : 4, 1.4, 1.5);
    fx.dust(e.x, e.z, e.k === 'break' ? 14 : 3, e.k === 'break' ? 1.6 : 0.8);
    if (near) play(e.k === 'break' ? 'crash' : 'thud');
    if (e.k === 'break' && !near) ui.say('Están rompiendo tu base', 3);
    return;
  }
  if (e.k === 'bolt') { base.fire(e.who); play('bow'); return; }
  if (e.k === 'harvest') { fx.burst(e.x, 0.6, e.z, 16, '#7fa84a', 4, 1.1, 1.4); play('chop'); return; }
  if (e.k === 'repair') { fx.burst(e.x, 1, e.z, 10, '#ffe2a0', 3, 0.8, 1.5); play('build'); return; }
  if (e.k === 'warn') { ui.title('Se acerca un asedio', `Vendrán ${heading8(e.n)}. Prepara tu base`); play('horn'); return; }
  if (e.k === 'wave') { ui.say(e.n === 1 ? '¡Ya están aquí!' : `Oleada ${e.n}`, 3); play('horn'); return; }
  if (e.k === 'held') { ui.title('Asedio rechazado', 'Han dejado botín en la base'); play('clear'); return; }
  if (e.k === 'dawn' && e.n) { ui.title('Base saqueada', 'Se retiran tras romper media base: repara lo que queda'); play('horn'); return; }
  if (e.k === 'dawn') { ui.title('Amanece', 'Los que quedaban han huido'); play('clear'); return; }
  if (e.k === 'sleep') { ui.title(`Día ${dayOf(view.time)}`, `${e.n > 1 ? 'Habéis' : 'Has'} dormido hasta el alba`); play('clear'); return; }
  if (e.k === 'abed') { const { n, of } = abed(view.players); if (!mine) ui.say(`${e.who} se ha acostado: ${Math.min(of, Math.max(1, n))} de ${of}. La noche pasa cuando estéis todos`, 4); play('got'); return; }
  if (e.k === 'lift' || e.k === 'leave') {
    const own = e.n === view.me?.tag, by = view.players.find((p) => p.id === e.by)?.name ?? 'Un compañero';
    if (own) ui.say(e.k === 'lift' ? `${by} lleva tu saco` : `${by} ha dejado tu saco en el suelo`, 4);
    else if (mine) ui.say(e.k === 'lift' ? `Llevas el saco de ${e.who}: déjalo a su lado desde tu bolsa` : `Has dejado el saco de ${e.who}`, 4);
    if (own || mine) play('got');
    return;
  }
  if (e.k === 'cavein') {
    if (!mine) return;
    snapCamera = true;
    play('thud');
    if (e.n >= 0) ui.title(CAVES[e.n].name, `Nivel ${land.dens[e.n].level} · Jefe: ${CAVES[e.n].bossName}`);
    return;
  }
  if (e.k === 'cavewon') { ui.title(`${CAVES[e.n].bossName} ha caído`, 'Se ha abierto una salida. La cueva volverá a llenarse, más peligrosa'); play('clear'); return; }
  if (e.k === 'trader') { if (e.n) { ui.title('Ha llegado un mercader', `Ha acampado ${heading8(Math.atan2(e.x, e.z))} de la isla. Se va al anochecer`); play('gem'); } else ui.say('El mercader recoge y se va', 3); return; }
  if (e.k === 'trade') { if (mine) play('craft'); return; }
  if (e.k === 'cook') { if (mine) play(e.who === 'horno' ? 'thud' : 'craft'); return; }
  if (e.k === 'craft' || e.k === 'eat') {
    if (mine) play(e.k);
    if (e.k === 'eat') fx.burst(e.x, 1.2, e.z, 10, '#9dff8a', 2.5, 0.8, 1.6);
    if (mine && e.k === 'craft') ui.say('Hecho');
    return;
  }
  if (e.k === 'alert') {
    fx.number(e.x, e.z, '!', 'alert');
    if (view.me && Math.hypot(view.me.x - e.x, view.me.z - e.z) < 16) play('alert');
    return;
  }
  if (e.k === 'aid') { fx.shock(e.x, e.z, 2, '#fff0c0'); ui.say(`${e.who} vuelve a estar en pie`, 3); play('clear'); return; }
  if (e.k === 'refill') { ui.title('Los muertos han vuelto', 'Las arcas de las ruinas están llenas otra vez'); play('clear'); return; }
  if (e.k === 'call') { if (view.me && Math.hypot(view.me.x - e.x, view.me.z - e.z) < 34) { ui.title(ruinOf(land.sites[e.n].kind!).call, 'Aún no se ha acabado'); play('alert'); } return; }
  if (e.k === 'loot') { fx.burst(e.x, 0.8, e.z, 24, '#ffcf5a', 6, 1.1, 2.5); ui.title(e.who, 'Arca abierta'); play('clear'); return; }
  if (e.k === 'clear') { if (view.me && Math.hypot(view.me.x - e.x, view.me.z - e.z) < 30) { if (!land.looted.has(e.n)) ui.title('Ruina despejada', 'Ya puedes abrir su arca'); play('clear'); } return; }
  if (e.k === 'bed') { if (mine) { ui.say('Volverás aquí cuando caigas'); play('clear'); } return; }
  if (e.k === 'hit' || e.k === 'block') {
    let near: (Actor & { k: Kind }) | undefined, best = 1.5;
    for (const f of foes.values()) { const d = Math.hypot(f.x - e.x, f.z - e.z); if (d < best) { best = d; near = f; } }
    const sure = crit, strong = crit || e.n >= 20, by = view.players.find((p) => p.id === e.by), dir = by ? Math.atan2(e.x - by.x, e.z - by.z) : 0;
    if (near) near.flash = isBoss(near.k) ? 0.4 : 0.7; // a algo tan grande, un destello entero lo deja blanco
    fx.number(e.x, e.z, sure ? `${e.n}!` : String(e.n), e.k === 'block' ? 'block' : sure ? 'big crit' : strong ? 'big' : '');
    crit = false;
    fx.impact(e.x, e.z, dir, strong, e.k === 'block' ? '#9dbcff' : '#ffb050');
    // Cuerpo a cuerpo, el arma se queda clavada un instante en lo que golpea.
    const hitter = actors.get(e.by);
    if (hitter && by && ![2, 5].includes(by.w)) hitter.hold = Math.max(hitter.hold, strong ? 0.045 : 0.025);
    if (by && by.id === view.me?.id) { stage.kick(dir, strong ? 0.32 : 0.13); if (strong) stage.shake(0.07); }
    play(strong && e.k === 'hit' ? 'heavy' : e.k);
  } else if (e.k === 'die') {
    fx.burst(e.x, 0.8, e.z, 14, e.who === 'legionario' ? '#ffe2a0' : '#ff5a30', 7, 1.2, 2, e.n);
    fx.dust(e.x, e.z, 5);
    play('die');
  } else if (e.k === 'hurt') {
    const own = Number(e.who) === view.me?.id, a = actors.get(Number(e.who));
    if (a) a.flash = a.flinch = 1;
    fx.burst(e.x, 1.1, e.z, 9, '#ff3a25', 6);
    if (own) { fx.number(e.x, e.z, `-${e.n}`, 'mine'); stage.shake(0.3); play('hurt'); }
  }
}

// --- Botín en el suelo ---
const loot = new Map<number, THREE.Mesh>(), lootMat = lifeMaterial('#ffffff', 0.7), rods = createRods(stage.scene, lootMat), market = createStall(stage.scene, lootMat), caves = createCaves(stage, lootMat);
/** Una pisada cada vez que un pie llega al suelo. */
function walk(a: Actor, x: number, z: number, on: boolean, name: 'step' | 'stomp') {
  const foot = Math.floor(a.phase / Math.PI - 0.5);
  if (foot === a.foot) return;
  a.foot = foot;
  if (!on || a.speed < 1.5) return;
  sound(name, x, z);
  if (name === 'stomp') fx.dust(x, z, 4, 1.3);
}
/** Resplandor en el suelo con el color de su rareza. */
const haloShape = new THREE.PlaneGeometry(1.25, 1.25).rotateX(-Math.PI / 2), halos: THREE.MeshBasicMaterial[] = [];
let haloMap: THREE.CanvasTexture | undefined;
function halo(rare: number) {
  if (!haloMap) {
    const c = document.createElement('canvas'), g = c.getContext('2d')!;
    c.width = c.height = 64;
    const r = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    r.addColorStop(0, '#fff'); r.addColorStop(0.45, '#fff8'); r.addColorStop(1, '#fff0');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    haloMap = new THREE.CanvasTexture(c);
  }
  return new THREE.Mesh(haloShape, halos[rare] ??= new THREE.MeshBasicMaterial({ map: haloMap, color: RARITIES[rare].color, transparent: true, depthWrite: false, opacity: 0.7 }));
}
function drawLoot(dt: number) {
  for (const [id, m] of loot) if (!view.drops.some((d) => d.id === id)) { m.removeFromParent(); loot.delete(id); }
  for (const d of view.drops) {
    let m = loot.get(d.id);
    if (!m) {
      m = new THREE.Mesh(geometry(d.k === 'saco' || d.k === 'pieza' ? 'saco' : `item_${d.k}`), lootMat);
      m.castShadow = true;
      m.userData.t = 0;
      m.rotation.y = d.id * 2.4;
      m.position.set(d.x, 0, d.z);
      const rare = rarityOf(d);
      if (rare) m.add(halo(rare));
      stage.scene.add(m);
      loot.set(d.id, m);
    }
    const t = (m.userData.t += dt), k = 1 - Math.exp(-dt * 25);
    m.position.x += (d.x - m.position.x) * k;
    m.position.z += (d.z - m.position.z) * k;
    m.position.y = t < 0.45 ? Math.sin((t / 0.45) * Math.PI) * 0.9 : d.k === 'saco' ? 0 : 0.1 + Math.sin(t * 3 + d.id) * 0.05;
    m.scale.setScalar(Math.min(1, t * 6) * (d.k === 'saco' ? 1.15 : d.k === 'pieza' ? 0.75 : 1.1));
    if (d.k !== 'saco') m.rotation.y += dt * 1.6;
    if (m.children[0]) m.children[0].position.y = (0.06 - m.position.y) / m.scale.y; // pegado al suelo aunque el objeto flote
  }
}

// --- Construir ---
let piece = 0, rot = 0, target: string | null = null, placed = '';
/** Piezas que ya se han ofrecido al ponerse a construir: una vez cada una, para no pisar lo que elija el jugador. */
const offered = new Set<string>();
function setBuilding(on: boolean) {
  const built = new Set([...land.builds.values()].map((b) => b.piece)), next = (['taller', 'hoguera', 'cama'] as const).find((k) => !built.has(k));
  if (on && next && !offered.has(next)) { offered.add(next); piece = PIECE_LIST.indexOf(next); }
  input.mode = on ? 'obra' : 'lucha';
  if (!on) base.preview(PIECE_LIST[piece], null, 0, false);
  input.clear();
}
$('#pieces').addEventListener('pointerdown', (e) => {
  const i = [...$('#pieces').children].findIndex((o) => o.contains(e.target as Node));
  if (i >= 0) press(i);
});
$('#build').addEventListener('wheel', (e) => press(e.deltaY > 0 ? 'sig' : 'ant'), { passive: true });
/** Pide una acción y dice por qué no se puede. */
function doAct(a: Act) {
  const why = session?.act(a) ?? null;
  if (why) { ui.say(why); sound('no'); }
  return !why;
}
function aimAt() {
  const m = input.mouse && stage.pick(input.mouse.x, input.mouse.y, 0), me = view.me!;
  if (m) return { x: m.x, z: m.z };
  // Sin ratón se construye delante: un paso más allá de lo que ocupa el cuerpo.
  return { x: me.x + Math.sin(input.facing) * 1.7, z: me.z + Math.cos(input.facing) * 1.7 };
}
function building() {
  const me = view.me, kind = PIECE_LIST[piece];
  if (input.mode !== 'obra' || !me || !session) { ui.building(null, me, null, input.device); return; }
  const p = aimAt(), key = keyAt(kind, p.x, p.z);
  if (key !== target) target = key;
  const c = spot(key), near = Math.hypot(c.x - me.x, c.z - me.z) <= 9;
  const why = near ? land.problem(kind, key, [...view.players, ...view.enemies]) : 'Demasiado lejos';
  const poor = Object.entries(pieceInfo(kind).cost).some(([k, n]) => (me.bag[k as Item] ?? 0) < n);
  base.preview(kind, key, rot, !why && !poor);
  ui.building(kind, me, land.builds.get(key)?.piece === kind ? '' : why ?? (poor ? 'Faltan materiales' : ''), input.device);
  // Con el botón pulsado se van poniendo piezas al pasar.
  if (input.holding && placed && key !== placed && !why && !poor) put();
  if (!input.holding) placed = '';
}
function put() {
  if (!target || !doAct(['poner', PIECE_LIST[piece], target, rot])) return;
  placed = target;
}

/** Qué hay a mano, qué dice el aviso y, si hay que repararlo, qué cuesta. */
function handy(): [key: string, text: string, cost?: string, no?: boolean] | null {
  const me = view.me;
  if (!me || me.act === 'down' || input.mode === 'obra' || !session) return null;
  if (me.act === 'rec') return null;
  if (me.act === 'cama') { const { n, of } = abed(view.players); return ['levantar', 'Levantarse', of > 1 ? `${n} de ${of} acostados` : undefined]; }
  const sack = view.drops.find((d) => d.k === 'saco' && d.tag && d.tag !== me.tag && dist(d, me) < 2.3 && !land.walled(me, d, ''));
  // En plena pelea, ese botón del mando es para rodar.
  if (sack && me.act === 'idle' && !view.enemies.some((e) => e.mad && dist(e, me) < 8)) return [`saco|${sack.id}`, `Recoger saco de ${sack.name}`];
  if (me.act === 'pesca') return ['pesca', biting(me) ? '¡Ha picado! Tira' : 'Espera a que pique'];
  // Entre un árbol y un taller, la tecla es para lo que esté más cerca y de frente.
  const off = (o: Vec, r: number) => dist(o, me) - r - 0.7 * Math.cos(angleDiff(angleTo(me, o), me.a));
  const node = land.nodes[nodeAt(land, me, me.tools)], gap = node ? off(node, NODES[node.k].r) : Infinity;
  const beside = (key: string) => (key.startsWith('arca|') || key === 'puesto' || key === 'salida' || key.startsWith('cueva|') || off(spot(key), pieceInfo(land.builds.get(key)!.piece).r ?? 0.3) <= gap ? key : null);
  const found = reachable(land, me, view.time), broken = damaged(land, me);
  const key = found && beside(found), worn = broken && beside(broken.key) ? broken : null;
  // Lo roto se repara antes de usarse, pero no en plena pelea: ahí ese botón del mando es para rodar.
  if (worn && (!key || key === worn.key) && !view.enemies.some((e) => e.k !== 'ciervo' && Math.hypot(e.x - me.x, e.z - me.z) < 8)) {
    const [[k, n]] = Object.entries(worn.cost) as [Item, number][];
    return [worn.key, `Reparar: ${pieceInfo(land.builds.get(worn.key)!.piece).name.toLowerCase()}`, `${n} de ${ITEMS[k].toLowerCase()}`, (me.bag[k] ?? 0) < n];
  }
  if (!key && !node && !worn) {
    if (me.tools[ROD] && me.act === 'idle' && castSpot(land, me) && !view.enemies.some((e) => e.mad && dist(e, me) < 8)) return ['pesca', 'Pescar'];
  }
  if (!key) return null;
  if (key.startsWith('arca|')) return [key, 'Abrir el arca'];
  if (key === 'puesto') return [key, 'Comerciar'];
  if (key === 'salida') return [key, 'Salir de la cueva'];
  if (key.startsWith('cueva|')) {
    const i = Number(key.slice(6)), { at } = land.caves[i];
    return [key, at ? 'Cueva vacía' : 'Entrar en la cueva', at ? `se llena en ${Math.max(1, Math.ceil((at - view.time) / DAY))} d` : `nivel ${land.dens[i].level}`, Boolean(at)];
  }
  if (land.builds.get(key)!.piece === 'cama' && canSleep(view.time) && !view.raid) { const { n, of } = abed(view.players); return [key, 'Dormir hasta el alba', of > 1 ? `${n} de ${of} acostados` : undefined]; }
  const { piece, job } = land.builds.get(key)!, n = job ? readyOf(job, recipeOf(piece as Station, job.k).secs!, view.time) : 0;
  return key === me.bed ? null : [key, pieceInfo(piece).use!, n ? `${n} por recoger` : undefined];
}
const working = new Set<string>(); // hogueras y hornos trabajando
/** Píxel de la pantalla de un punto del mundo, sin salirse por los bordes. */
const aloft = new THREE.Vector3();
function above(x: number, z: number, y: number) {
  aloft.set(x, y, z).project(stage.camera);
  return { x: Math.max(120, Math.min(innerWidth - 120, ((aloft.x + 1) / 2) * innerWidth)), y: Math.max(60, Math.min(innerHeight - 160, ((1 - aloft.y) / 2) * innerHeight)) };
}
/** Recurso que se puede sacar, o el que no por falta de herramienta. */
function gatherable(): { i: number; ok: boolean; prompt: Prompt } | null {
  const me = view.me;
  if (!me || !['idle', 'rec'].includes(me.act) || input.mode === 'obra' || !session) return null;
  const mine = nodeAt(land, me, me.tools), i = mine >= 0 ? mine : nodeAt(land, me);
  if (i < 0) return null;
  const { k, x, z } = land.nodes[i], at = above(x, z, NODES[k].soft ? 1.5 : 2.5), { tool } = NODES[k], ok = mine >= 0;
  return {
    i, ok, prompt: ok ? { at, text: 'Recolectar', note: '', bare: true, k: me.act === 'rec' && me.node === i ? Math.min(1, me.t / gatherTime(k, me)) : undefined }
      : { at, text: `Necesitas ${tool ? 'un pico' : 'un hacha'}`, note: '', bare: true, no: true },
  };
}
/** Un compañero caído cerca: basta con quedarse a su lado. */
function fallen(): Prompt | null {
  const me = view.me, p = me && me.act !== 'down' && view.players.find((o) => o.id !== me.id && o.act === 'down' && Math.hypot(o.x - me.x, o.z - me.z) < 5);
  return p ? { at: above(p.x, p.z, 1.5), text: `Quédate junto a ${p.name} para que se levante`, note: '', k: p.aid / AID, no: true } : null;
}
const spotOf = (key: string) => { if (key.startsWith('saco|')) { const d = view.drops.find((o) => o.id === Number(key.slice(5))); if (d) return above(d.x, d.z, 1.6); } if (key === 'pesca' || key === 'levantar' || key.startsWith('saco|')) return above(view.me!.x, view.me!.z, 2.6); if (key === 'salida') return above(view.me!.x, view.me!.z, 2.6); if (key.startsWith('cueva|')) { const m = land.mouths[Number(key.slice(6))]; return above(m.x, m.z, 2.6); } if (key === 'puesto') return above(land.stall!.x, land.stall!.z, 2.7); const c = key.startsWith('arca|') ? land.sites[Number(key.split('|')[1])].arca : spot(key); return above(c.x, c.z, 2); };
function press(k: Press) {
  const me = view.me;
  if (!me) return;
  if (k === 'necesidad' || k === 'codicia' || k === 'pasar') { // también caído; con un panel abierto, la cruceta es del panel
    if (!ui.open || input.device === 'teclado') ui.vote(k === 'necesidad' ? NEED : k === 'codicia' ? GREED : PASS);
    return;
  }
  if (me.act === 'down') { if (k === 'usar' && me.t >= RESPAWN) doAct(['revivir']); return; }
  if ((k === 'mapa' || k === 'equipo' || k === 'talentos') && ui.open !== k) { setBuilding(false); return ui.show(k); }
  if (ui.open) { if (k === 'bolsa' || k === 'usar' || k === 'mapa' || k === 'equipo' || k === 'talentos') closePanel(); return; }
  if (k === 'obra') return setBuilding(input.mode !== 'obra');
  if (k === 'bolsa') { setBuilding(false); return ui.show('bolsa'); }
  if (k === 'comer') {
    // Lo que más alimente y aún no se haya comido; si no, lo que haga falta reponer.
    const foods = (Object.keys(FOOD) as Item[]).filter((f) => me.bag[f]).sort((a, b) => FOOD[b]!.hp - FOOD[a]!.hp);
    const pick = foods.find((f) => !me.food.some((o) => o.k === f) && me.food.length < maxFood(me)) ?? foods.find((f) => me.food.some((o) => o.k === f)) ?? foods[0];
    if (pick) doAct(['comer', pick]); else ui.say('No tienes comida: busca higos o asa carne');
    return;
  }
  if (input.mode === 'obra') {
    if (typeof k === 'number') piece = Math.min(PIECE_LIST.length - 1, k);
    else if (k === 'sig') piece = (piece + 1) % PIECE_LIST.length;
    else if (k === 'ant') piece = (piece + PIECE_LIST.length - 1) % PIECE_LIST.length;
    else if (k === 'girar') rot = (rot + 1) % 4;
    else if (k === 'poner') put();
    else if (k === 'quitar') {
      const p = aimAt(), key = land.pieceAt(p.x, p.z, PIECE_LIST[piece]);
      if (key) doAct(['quitar', key]); else ui.say('No hay nada que quitar');
    }
    return;
  }
  const use = handy();
  if (k !== 'usar') return;
  if (!use) { if (gatherable()?.ok === false) { ui.say('Haz la herramienta en tu bolsa'); sound('no'); } return; }
  if (use[0] === 'pesca') { doAct(['pescar']); return; }
  if (use[0] === 'levantar') { doAct(['levantar']); return; }
  if (use[0].startsWith('saco|')) { doAct(['saco', Number(use[0].slice(5))]); return; }
  const kind = land.builds.get(use[0])?.piece;
  if (use[0] === 'puesto') return ui.show('puesto');
  if (use[1].startsWith('Reparar')) doAct(['reparar', use[0]]);
  else if (kind === 'taller' || kind === 'hoguera' || kind === 'horno' || kind === 'cofre') ui.show(use[0]);
  else doAct(['usar', use[0]]);
}

/** Quien duerme se dibuja sobre su cama, aunque para las reglas siga de pie a su lado. */
function inBed(p: Player): Player {
  const b = land.builds.get(p.bed);
  if (!b) return p;
  const { x, z } = spot(p.bed), a = ((b.rot + 1) * Math.PI) / 2; // tumbado boca arriba, con la cabeza en la almohada
  return { ...p, x: x + Math.sin(a) * 0.85, z: z + Math.cos(a) * 0.85, a };
}
function draw(dt: number) {
  const { me, players, enemies, shots } = view;
  for (const [id, a] of actors) if (!players.some((p) => p.id === id) && (id !== HERO || me)) {
    release(a);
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
    const digs = p.act === 'rec' ? land.nodes[p.node].k : undefined;
    if (posePlayer(a, p.act === 'cama' ? inBed(p) : p, dt, digs && NODES[digs].tool)) {
      fx.swing(p, a.root, p.act === 'esp' || moveOf(p).heavy ? '#ff9a3c' : '#ffd9a0');
      if ((p.w === 0 || p.w === 4) && p.act === 'atk' && p.combo === 2) fx.dust(p.x + Math.sin(p.a) * 1.6, p.z + Math.cos(p.a) * 1.6, 7, 1.2);
      sound(p.w === 2 ? 'bow' : p.w === 5 ? 'cast' : 'swing', p.x, p.z);
    }
    a.root.position.y = p.act === 'cama' && land.builds.has(p.bed) ? 0.5 : 0;
    walk(a, p.x, p.z, p.act === 'idle' || p.act === 'cub', 'step');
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
  for (const s of rods.update(players, actors, land, dt)) {
    if (s.bite) sound('bite', s.x, s.z); else sound('splash', s.x, s.z);
    fx.burst(s.x, 0.05, s.z, s.bite ? 12 : 7, '#cfeaf2', s.bite ? 4 : 3, 0.8, 1);
  }
  if (me) {
    if (me.act === 'roll' && lastAct !== 'roll') { sound('roll'); fx.dust(me.x, me.z, 5); }
    lastAct = me.act;
  }
  // Lo que ha muerto cae donde estaba; si la partida se reinicia, simplemente se quita.
  for (const [id, a] of foes) if (!enemies.some((e) => e.id === id)) {
    a.warn!.visible = false;
    const end = view.events.find((e) => e.k === 'die' && Math.hypot(e.x - a.x, e.z - a.z) < 2);
    if (end) fx.fall(a, end.n);
    else release(a);
    foes.delete(id);
    lives.get(id)?.remove();
    lives.delete(id);
  }
  for (const e of enemies) {
    let a = foes.get(e.id);
    if (!a) {
      a = Object.assign(createEnemy(e.k, e.elite), { k: e.k, x: e.x, z: e.z });
      stage.scene.add(a.root);
      foes.set(e.id, a);
    }
    if (e.act === 'wind' && a.act !== 'wind') { const body = kin(e.k); if (body === 'arpia') sound('screech', e.x, e.z); else if (body === 'lobo' || body === 'jabali') sound('growl', e.x, e.z); }
    a.act = e.act;
    poseEnemy(a, e, dt);
    life(e, dt);
    if (kin(e.k) !== 'arpia') walk(a, e.x, e.z, e.act === 'move' || ((isBoss(e.k) || e.k === 'jabali') && e.act === 'atk'), isBoss(e.k) ? 'stomp' : 'step');
    a.mat.u.uCold.value += ((e.cold > 0 ? 1 : 0) - a.mat.u.uCold.value) * (1 - Math.exp(-dt * 10));
    if ((e.burn > 0 || e.cold > 0) && Math.random() < dt * 14) fx.ail(e.x, e.z, e.burn > 0, e.cold > 0);
    if (!players.some((p) => Math.hypot(p.x - e.x, p.z - e.z) < 11)) a.warn!.visible = false; // el aviso es para esquivar
  }
  for (const m of arrows) m.count = 0;
  for (const s of shots) {
    const m = arrows[s.own < 0 ? 1 : s.orb ? 2 : 0];
    if (s.orb && dt > 0) fx.trace(s.x, s.z, s.orb);
    if (m.count >= 64) continue;
    dummy.position.set(s.x, 1.15, s.z);
    dummy.rotation.y = s.a - Math.PI / 2;
    dummy.scale.setScalar(s.orb ? 0.75 + s.orb * 0.45 : s.heavy ? 1.35 : 1);
    dummy.updateMatrix();
    m.setMatrixAt(m.count++, dummy.matrix);
    m.instanceMatrix.needsUpdate = true;
  }
  for (const e of view.events) if (e.id > seenEvent) { seenEvent = e.id; react(e); }
  drawLoot(dt);
  const under = caves.update(land, me);
  stage.dusk(dark(view.time), dt, under);
  if (me && dt > 0) {
    for (const [key, { piece, job }] of land.builds) {
      const left = job ? job.at + job.n * recipeOf(piece as Station, job.k).secs! - view.time : 0;
      if (left > 0) working.add(key);
      else if (working.delete(key) && job) ui.say(`${pieceInfo(piece).name}: ${ITEMS[job.k].toLowerCase()}, todo listo`, 3);
    }
    const fire = Math.min(99, ...stage.fires.map((f) => Math.hypot(f.x - me.x, f.z - me.z)));
    ambience(me.x, me.z, dark(view.time), !!view.raid?.wave || enemies.some((e) => isBoss(e.k) && e.mad), caveAt(me) >= 0 ? 0 : Math.max(0, 1 - Math.max(0, land.shore(me.x, me.z)) / 26), Math.max(0, 1 - fire / 9));
  }
  if (me) { // al reaparecer lejos, la cámara salta con él en vez de cruzar la isla
    if (Math.hypot(me.x - lastX, me.z - lastZ) > 4) snapCamera = true;
    lastX = me.x;
    lastZ = me.z;
  }
  if (!under) terrain.update(me?.x ?? hero.x, me?.z ?? hero.z, dt, snapCamera);
  base.update(me, players, enemies, view.time, dt, ui.open);
  market.update(land, me, dt);
  veil.uVeil.value = me ? 1 : 0;
  wind.uPush.value.forEach((v, i) => { const p = players[i]; v.set(p?.x ?? 999, 0, p?.z ?? 0); });
  const down = input.mode === 'obra' ? 2.6 : 0; // al construir, el panel tapa la parte de abajo: se encuadra más al sur
  if (me) stage.follow(me.x + down, me.z + down, dt, snapCamera, far);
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
  const idle = !menu.hidden || ui.open !== null || document.hidden;
  const cmd = forced ?? (idle ? { ...neutral, a: view.me?.a ?? 0, w: view.me?.hand ?? 0 } : input.read(view, mouseAim));
  session.step(cmd);
}
let pending = 0;
let last = performance.now();
function tick(now: number, render: boolean) {
  const dt = Math.min((now - last) / 1000, 0.25);
  last = now;
  if (render) {
    menuPad();
    for (const k of input.poll()) if (menu.hidden && session && !frozen) press(k);
  }
  if (!paused()) {
    pending += dt;
    for (; pending >= STEP; pending -= STEP) advance();
  }
  if (session && !frozen && (sinceSave += dt) > 20) saveNow(); // también con la pestaña oculta
  if (!render) return;
  if (session) view = session.view(frozen ? 1 : pending / STEP);
  draw(frozen ? 0 : dt);
  if (session) {
    // Un cambio de la isla se nota aquí: lo talado cae con su evento y lo que vuelve a crecer reaparece.
    if (land.looted.size !== lootedSize) { lootedSize = land.looted.size; land.sites.forEach((_, i) => terrain.show(-1 - i)); }
    if (land.gone.size !== goneSize) { goneSize = land.gone.size; for (let i = 0; i < land.nodes.length; i++) if (land.gone.has(i) !== goneSeen.has(i)) { if (land.gone.has(i)) goneSeen.add(i); else goneSeen.delete(i); terrain.show(i); } }
    if (view.me?.act === 'down' && input.mode === 'obra') setBuilding(false); // caído, la A es de revivir
    building();
    const use = handy();
    input.usable = (use !== null || view.me?.act === 'down') && !ui.open; // con un panel abierto, la A es de sus botones
    const node = use ? null : gatherable();
    input.gatherable = node?.ok === true && !ui.open;
    ui.update(view, frozen ? 0 : dt, fallen() ?? (use ? { text: use[1], note: use[2] ?? '', no: use[3], at: spotOf(use[0]) } : node?.prompt ?? null), input.device);
  }
  if (!menu.hidden) showHelp();
  fx.update(frozen ? 0 : dt);
  stage.animate(now / 1000);
  stage.watch(dt);
  stage.render();
  frame++;
}
let frame = 0, goneSize = 0, lootedSize = 0;
let goneSeen = new Set<number>();
stage.renderer.setAnimationLoop((now) => { if (!document.hidden) tick(Math.max(now, last), true); });

// Con la pestaña oculta el navegador para el dibujo, y con él pararía la partida de todos si es la del anfitrión.
// Los temporizadores de un worker no se frenan, así que marcan el ritmo mientras tanto.
const ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33)'], { type: 'text/javascript' })));
ticker.onmessage = () => { if (document.hidden && session && (room || !session.host)) tick(performance.now(), false); };
document.addEventListener('visibilitychange', () => { if (document.hidden && session?.host && !room && menu.hidden && !testing) pauseMenu(); });
addEventListener('pagehide', () => { if (session?.host) saveNow(); session?.close(); room?.close(); });

setLand(TITLE);
// Compila de antemano los shaders de la pelea: si no, el primer enemigo da un tirón. No se liberan a propósito.
{
  const warm: THREE.Object3D[] = [createPlayer(0).root, createMerchant().root, ...(['lobo', 'satiro', 'legionario', 'arpia', 'minotauro', 'ciervo', 'jabali', 'erimanto', 'centurion', 'celeno'] as const).map((k) => {
    const a = createEnemy(k);
    a.warn!.visible = true;
    return a.root;
  }), fx.keep];
  stage.scene.add(...warm);
  // Destellos, chispas, polvo y proyectiles, junto al héroe para que entren en cámara y se dibujen de verdad.
  fx.impact(hero.x, hero.z, 0, true);
  fx.dust(hero.x, hero.z, 2);
  fx.update(0.001);
  dummy.position.set(hero.x, 1, hero.z);
  dummy.updateMatrix();
  for (const m of arrows) { m.count = 1; m.setMatrixAt(0, dummy.matrix); m.instanceMatrix.needsUpdate = true; }
  stage.render();
  stage.scene.remove(...warm);
  for (const m of arrows) m.count = 0;
  fx.update(9); // que se apaguen antes de que se vean
}
// El menú no se abre hasta aquí: detrás de la pantalla de carga, teclado y mando lo manejarían a ciegas.
{
  let who = await entering;
  while (who === 'pedir') {
    await splashAsk('Entra con tu cuenta para jugar.', 'Entrar con Google');
    splashSay('Abriendo Google…');
    await signIn().catch(() => {});
  }
  if (who !== 'libre') {
    account = who;
    logoutButton.textContent = who.name ? `Cerrar sesión de ${who.name}` : 'Cerrar sesión';
    nameInput.value ||= cleanName(who.name);
  }
}
setBusy(false); // antes de home(): un botón desactivado no recibe el foco
home();
splash.classList.add('off');
setTimeout(() => splash.remove(), 700);
if (codeInput.value) {
  $('#message').textContent = 'Te han invitado a una partida. Escribe tu nombre y pulsa Unirse.';
  joinForm.querySelector('button')!.focus();
}

// --- Modo de prueba: activo en desarrollo o con ?test ---
if (testing) {
  const host = () => {
    if (!(session instanceof HostSession)) throw new Error('Solo en la partida del anfitrión');
    return session;
  };
  const begin = () => { if (session) leave(); return startHost(true); };
  const states: Record<string, () => void> = {
    'active-play': begin,
    /** Pelea con los tres enemigos preparando el golpe y el jugador atacando: para revisar el aspecto. */
    combat: () => {
      const h = begin(), w = h.world;
      w.wild = 1e9;
      Object.assign(w.players[0], { x: 0, z: 0, inv: 0, a: 0.5 });
      const at: [Kind, number, number][] = [['lobo', 2.2, 3], ['legionario', -1.6, 2.6], ['satiro', 6, -3], ['lobo', -5, -2], ['satiro', -4, 6], ['legionario', 5, 5]];
      for (const [k, x, z] of at) Object.assign(spawnEnemy(w, k, { x, z }), { a: Math.atan2(-x, -z), act: 'wind', mad: true, t: KINDS[k].wind * 0.3 });
      for (let i = 0; i < 8; i++) advance({ x: 0, z: 0, a: 0.5, b: 1, w: 0, l: 0 });
    },
    'game-over': () => {
      const w = begin().world, p = w.players[0];
      w.wild = 1e9;
      Object.assign(p, { inv: 0, bag: { madera: 12, piedra: 5 } });
      hurtPlayer(w, p, 999, 0);
      advance(neutral);
    },
    /** Una casa hecha, con todos los muebles y la bolsa llena. */
    base: () => {
      const h = begin(), w = h.world, p = w.players[0];
      w.wild = 1e9;
      Object.assign(p, { x: 13, z: 15, bag: { madera: 900, piedra: 200, fibra: 200, hierro: 40, cuero: 30, carne: 6, higo: 9, asado: 3 } });
      w.land.nodes.forEach((o, i) => { if (Math.hypot(o.x - 13, o.z - 14) < 12) w.land.gone.set(i, Infinity); });
      const go = (k: (typeof PIECE_LIST)[number], key: string, turn = 0) => { const why = h.act(['poner', k, key, turn]); if (why) console.info(k, key, why); };
      for (let i = 5; i < 8; i++) for (let j = 5; j < 7; j++) go('suelo', `s|${i}|${j}`);
      for (let i = 5; i < 8; i++) { go('muro', `h|${i}|5`); go(i === 6 ? 'puerta' : 'muro', `h|${i}|7`); }
      for (let j = 5; j < 7; j++) { go('muro', `v|5|${j}`); go('muro', `v|8|${j}`); }
      for (let i = 5; i < 8; i++) for (let j = 5; j < 7; j++) go('tejado', `t|${i}|${j}`);
      go('cama', 'm|5|5', 1); go('cofre', 'm|7|5', 3); go('hoguera', 'm|4|8'); go('taller', 'm|8|8', 3);
      go('escorpion', 'm|9|6'); go('huerto', 'm|3|6'); go('estandarte', 'm|6|8'); go('mesa', 'm|5|8', 1); for (let i = 5; i < 8; i++) go('sillar', `h|${i}|3`);
      go('antorcha', 'm|5|7'); go('antorcha', 'm|7|7');
      for (let i = 3; i < 9; i++) go('estacas', `h|${i}|10`);
      for (let j = 7; j < 10; j++) go('estacas', `v|3|${j}`);
      p.z = 17;
      snapCamera = true;
    },
    /** Una finca de muchas horas: casa grande, cerca doble, fuegos por todas partes y los hornos fundiendo. Para medir el rendimiento. */
    finca: () => {
      const w = begin().world, p = w.players[0], go = (k: (typeof PIECE_LIST)[number], key: string, turn = 0) => w.land.apply(['b', key, k, turn]);
      w.wild = 1e9;
      Object.assign(p, { x: 13, z: 21, bag: { madera: 90, mineral: 30, carne: 20 } });
      w.land.nodes.forEach((o, i) => { if (Math.hypot(o.x - 13, o.z - 12) < 21) w.land.gone.set(i, Infinity); });
      for (let i = 3; i < 10; i++) for (let j = 3; j < 8; j++) { go('suelo', `s|${i}|${j}`); go('tejado', `t|${i}|${j}`); }
      for (let i = 3; i < 10; i++) { go('sillar', `h|${i}|3`); go(i === 6 ? 'puerta' : 'muro', `h|${i}|8`); }
      for (let j = 3; j < 8; j++) { go('muro', `v|3|${j}`); go('muro', `v|10|${j}`); }
      for (const [i, j] of [[3, 3], [6, 3], [9, 3], [3, 7], [9, 7], [5, 8], [7, 8], [1, 8], [11, 8], [1, 4], [11, 4], [3, 11], [6, 11], [9, 11]]) go('antorcha', `m|${i}|${j}`);
      go('hoguera', 'm|5|5'); go('hoguera', 'm|4|10'); go('horno', 'm|8|4', 3); go('horno', 'm|9|5', 3); go('horno', 'm|9|10', 3);
      for (const [k, n] of [['m|8|4', 5], ['m|9|5', 5], ['m|9|10', 5]] as const) w.land.apply(['j', k, { k: 'hierro', n, at: w.time + 1e5 }]);
      for (let i = 4; i < 8; i++) go('cofre', `m|${i}|3`);
      go('cama', 'm|3|5', 1); go('cama', 'm|3|4', 1); go('taller', 'm|7|6', 3); go('mesa', 'm|5|6'); go('estandarte', 'm|8|8');
      for (let i = 1; i < 12; i++) { go('estacas', `h|${i}|12`); go('estacas', `h|${i}|1`); }
      for (let j = 1; j < 12; j++) { go('estacas', `v|1|${j}`); go('estacas', `v|12|${j}`); }
      for (const [i, j] of [[2, 11], [11, 11], [2, 2], [11, 2]]) go('escorpion', `m|${i}|${j}`);
      for (let i = 5; i < 9; i++) go('huerto', `m|${i}|10`);
      snapCamera = true;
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
      fall: (id = 0) => { const w = host().world, p = w.players.find((o) => o.id === id)!; p.inv = 0; hurtPlayer(w, p, 999, 0); },
      /** Altura de la cabeza del jugador: si baja de los hombros, la pose está rota. */
      head: () => actors.get(view.me!.id)!.rig.get('head').pos.y,
      /** Retrato y medidas del jugador, suelto en un estudio: `herramientas/estudio.mjs`. */
      studio: async (views: [number, number][], size?: number, wide?: number) => { const me = view.me!; return (await import('./estudio.ts')).studio(actors.get(me.id)!, me.a, views, size, wide); },
      /** El escenario, para medir quitando cosas: `herramientas/rendimiento.mjs`. */
      stage: () => stage,
      lair: () => { const { x, z } = land.sites[land.lair]; return { x, z }; },
      zoom: (distance = 28) => { far = distance; snapCamera = true; },
      /** Quita los enemigos y no deja que vengan más, para probar sin sobresaltos. */
      /** Entrada, salas y estado de cada cueva; con un número, las deja en ese nivel. */
      caves: (n?: number) => { const w = host().world; if (n !== undefined) w.land.caves.forEach((_, i) => { const c = ['q', i, n, 0] as const; w.land.apply([...c]); }); return w.land.dens.map((d, i) => ({ level: d.level, rooms: d.rooms, mouth: w.land.mouths[i], at: w.land.caves[i].at })); },
      act: (a: Act) => host().act(a),
      /** Pone a repartir una pieza o una gema entre todos los conectados. */
      roll: (k: string, n = 1) => { const w = host().world, gear = isGem(k) ? undefined : make(k, n), who = w.players.map((p) => p.id); w.rolls.push({ id: w.nextId++, k: gear ? 'pieza' : k as Gem, n: 1, gear, x: 0, z: 0, t: 60, who, v: who.map(() => -1) }); },
      world: () => host().world,
      /** Pone el reloj en un día y espera a que el mercader acampe. */
      stall: (day: number) => { const w = host().world; w.time = (day - 1) * 600 + 60; for (let i = 0; i < 90; i++) advance(neutral); return land.stall; },
      calm: () => { Object.assign(host().world, { enemies: [], wild: 1e9 }); },
      spawn: (k: Kind, x: number, z: number, elite = false) => { const e = spawnEnemy(host().world, k, { x, z }); e.mad = true; if (elite) promote(e); },
      /** Cambia al último enemigo aparecido, para preparar una escena. */
      foe: (o: object) => { Object.assign(host().world.enemies.at(-1)!, o); },
      give: (bag: Record<string, number>, id = 0) => { const p = host().world.players.find((o) => o.id === id)!; p.bag = { ...p.bag, ...bag } as typeof p.bag; },
      /** `eq`: piezas puestas, como `{ arma2: ['lanza', 2] }`; `pack`: sueltas. Lo que no se nombra queda vacío. */
      gear: (eq: Record<string, [string, number?, (Gem | null)[]?]>, pack: [string, number?][] = [], tools = [1, 1, 1]) => {
        const p = host().world.players[0], one = ([k, n = 1, g]: [string, number?, (Gem | null)[]?]) => ({ ...make(k, n), ...(g && { g }) });
        Object.assign(p, { act: 'idle', combo: 0, eq: { ...bare(), ...Object.fromEntries(Object.entries(eq).map(([s, o]) => [s, one(o)])) }, pack: pack.map((o) => one(o)), tools: [0, 1, 2].map((i) => tools[i] ?? 0) });
        wield(p, p.hand);
      },
      xp: (xp: number, tal: string[] = [], oficio = 0) => { Object.assign(host().world.players[0], { xp, tal, oficio }); },
      gems: (gems: Record<string, number>) => { Object.assign(host().world.players[0], { gems }); },
      /** Pone el reloj a los segundos del día que se pidan. `raid`: con asedio seguro. */
      hour: (h: number, raid = false) => {
        const w = host().world;
        w.time = Math.floor(w.time / DAY) * DAY + h;
        if (!raid) { w.nights = dayOf(w.time); return; }
        for (let d = 2; !raidOn(w.seed, d); d++) w.time = d * DAY + h;
        w.time = Math.max(w.time, DAY + h);
        w.nights = 0;
      },
      sites: () => land.sites.map((s) => ({ name: s.name, kind: s.kind, x: s.x, z: s.z, arca: s.arca })),
      node: (k: string) => { const i = land.nodes.findIndex((n) => n.k === k && !land.gone.has(land.nodes.indexOf(n))); return { i, ...land.nodes[i] }; },
      /** Píxel de la pantalla donde se ve un punto del suelo. */
      pixel: (x: number, z: number) => { const v = new THREE.Vector3(x, 0, z).project(stage.camera); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; },
    },
  });
  Object.defineProperty(window, '__THREE_GAME_DIAGNOSTICS__', {
    get: () => ({
      frame, host: session?.host ?? null, room: room?.code ?? null,
      player: view.me && { ...view.me, top: maxHp(view.me) },
      mode: input.mode, panel: ui.open, prompt: $('#prompt').hidden ? null : $('#prompt span').textContent,
      builds: session ? [...land.builds].map(([k, b]) => [k, b.piece]) : [], gone: session ? [...land.gone.keys()] : [], drops: view.drops.map((d) => ({ k: d.k, x: d.x, z: d.z })),
      players: view.players.map((p) => ({ id: p.id, name: p.name, x: p.x, z: p.z, w: p.w, hp: p.hp })),
      enemies: view.enemies.map((e) => ({ id: e.id, k: e.k, x: e.x, z: e.z, hp: e.hp, act: e.act })),
      time: view.time, raid: view.raid, renderer: { ...stage.renderer.info.render, ...stage.renderer.info.memory },
    }),
  });
}
