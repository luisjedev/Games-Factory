// Enlaces entre navegadores. PeerJS presenta a los jugadores con su servicio público gratuito; después
// los datos van directos de uno a otro. Con `?test&red=local` se usa BroadcastChannel entre pestañas.
import type { DataConnection, Peer } from 'peerjs';
import type { Link } from './net.ts';

const PREFIX = 'games-factory-ocaso-';
export const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sin I ni O, que se confunden
export const CODE_LENGTH = 5;
const CONNECT_TIMEOUT = 15_000;

export type Room = { code: string; close(): void };
export type LinkError = 'sin-servicio' | 'no-existe' | 'sin-conexion';

const params = new URLSearchParams(location.search);
const local = params.has('test') && params.get('red') === 'local';

function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  return Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
}
export const cleanCode = (s: string) => [...s.toUpperCase()].filter((c) => CODE_CHARS.includes(c)).join('').slice(0, CODE_LENGTH);

const blank = (): Pick<Link, 'onMessage' | 'onClose'> => ({ onMessage() {}, onClose() {} });

function wrap(conn: DataConnection, end = () => {}): Link {
  const link: Link = {
    ...blank(),
    send: (msg) => { if (conn.open) conn.send(msg); },
    close: () => { conn.close(); end(); },
  };
  conn.on('data', (msg) => link.onMessage(msg));
  conn.on('close', () => link.onClose());
  conn.on('error', () => link.onClose());
  return link;
}

/** Abre una sala y entrega cada invitado que llega. */
export async function openRoom(onGuest: (link: Link) => void): Promise<Room> {
  if (local) return openLocal(onGuest);
  const { Peer } = await import('peerjs'); // solo se descarga si se juega en línea
  for (let tries = 0; ; tries++) {
    const code = newCode();
    const peer = new Peer(PREFIX + code);
    try {
      await opened(peer);
    } catch (e) {
      peer.destroy();
      if ((e as { type?: string }).type === 'unavailable-id' && tries < 3) continue;
      throw new Error('sin-servicio' satisfies LinkError);
    }
    peer.on('connection', (conn) => conn.on('open', () => onGuest(wrap(conn))));
    // Si se corta el servicio de presentación, los que ya juegan siguen; se reintenta para que puedan entrar más.
    peer.on('disconnected', () => setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 3000));
    peer.on('error', () => {});
    return { code, close: () => peer.destroy() };
  }
}

function opened(peer: Peer) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), CONNECT_TIMEOUT);
    peer.once('open', () => { clearTimeout(timer); resolve(); });
    peer.once('error', (e) => { clearTimeout(timer); reject(e); });
  });
}

export async function joinRoom(code: string): Promise<Link> {
  if (local) return joinLocal(code);
  const { Peer } = await import('peerjs');
  const peer = new Peer();
  try {
    await opened(peer);
  } catch {
    peer.destroy();
    throw new Error('sin-servicio' satisfies LinkError);
  }
  return new Promise((resolve, reject) => {
    const fail = (why: LinkError) => { clearTimeout(timer); peer.destroy(); reject(new Error(why)); };
    const timer = setTimeout(() => fail('sin-conexion'), CONNECT_TIMEOUT);
    peer.on('error', (e) => { if (!conn.open) fail(e.type === 'peer-unavailable' ? 'no-existe' : 'sin-conexion'); });
    // `reliable: false` solo quita el orden: un paquete perdido no frena a los siguientes.
    const conn = peer.connect(PREFIX + code, { reliable: false, serialization: 'json' });
    conn.on('open', () => { clearTimeout(timer); resolve(wrap(conn, () => peer.destroy())); });
  });
}

// --- Enlace local para las pruebas ---

function openLocal(onGuest: (link: Link) => void): Room {
  const code = newCode(), door = new BroadcastChannel(PREFIX + code);
  door.onmessage = (e) => onGuest(localLink(e.data, 'host'));
  return { code, close: () => door.close() };
}
function joinLocal(code: string): Link {
  const id = `${PREFIX}${code}-${newCode()}`;
  const link = localLink(id, 'guest');
  const door = new BroadcastChannel(PREFIX + code);
  door.postMessage(id);
  door.close();
  return link;
}
function localLink(id: string, side: string): Link {
  const channel = new BroadcastChannel(id);
  let closed = false;
  const link: Link = {
    ...blank(),
    send: (msg) => { if (!closed) channel.postMessage({ side, msg }); },
    close: () => {
      if (closed) return;
      closed = true;
      channel.postMessage({ side, bye: true });
      channel.close();
    },
  };
  channel.onmessage = ({ data }) => {
    if (data.side === side) return;
    if (data.bye) link.onClose();
    else link.onMessage(data.msg);
  };
  return link;
}
