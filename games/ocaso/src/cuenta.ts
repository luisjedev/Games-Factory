// Entrada con Google. La clave es la pública de Supabase, hecha para ir en el navegador: lo que protege los datos son
// las reglas de cada tabla (RLS), así que ninguna tabla puede crearse sin ellas.
import { createClient, type User } from '@supabase/supabase-js';

const SERVICE = 'https://xjquuizwmhzftsjufgdz.supabase.co', KEY = 'sb_publishable_Guh-kDhXAS6uYvs0h8AC3w_zqp7GLk_';
const TRIED = 'ocaso-entrando'; // ya se ha ido a Google en esta pestaña: si se vuelve sin cuenta, no se insiste solo

export interface Account { id: string; name: string }
/** 'libre': no se puede pedir cuenta (servicio caído o Google sin activar) y se juega sin ella. 'pedir': hay que pulsar el botón. */
export type Entry = Account | 'libre' | 'pedir';

const cloud = createClient(SERVICE, KEY, { auth: { flowType: 'pkce' } });
const tried = (on?: boolean) => {
  try {
    if (on === undefined) return sessionStorage.getItem(TRIED) !== null;
    if (on) sessionStorage.setItem(TRIED, '1');
    else sessionStorage.removeItem(TRIED);
  } catch { return true; /* sin almacenamiento no se sabría si ya se ha ido: mejor el botón que un bucle */ }
  return on;
};
const accountOf = (u: User): Account => ({ id: u.id, name: String(u.user_metadata.given_name ?? u.user_metadata.full_name ?? u.user_metadata.name ?? '').split(' ')[0] });

async function googleReady() {
  try {
    const answer = await fetch(`${SERVICE}/auth/v1/settings`, { headers: { apikey: KEY }, signal: AbortSignal.timeout(6000) });
    return answer.ok && (await answer.json()).external?.google === true;
  } catch { return false; }
}

/** Se va a la página de Google. Solo vuelve si no ha podido salir. */
export async function signIn() {
  tried(true);
  const url = new URL(location.href);
  for (const k of ['code', 'error', 'error_code', 'error_description']) url.searchParams.delete(k);
  url.hash = '';
  const { error } = await cloud.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: url.href } });
  if (error) throw error;
  await new Promise(() => {}); // el navegador ya está cambiando de página
}

/** Quién juega. Sin cuenta en este navegador, lleva directamente a Google la primera vez. */
export async function whoPlays(): Promise<Entry> {
  const { data } = await cloud.auth.getSession(); // recoge también la vuelta de Google
  if (data.session) {
    tried(false);
    return accountOf(data.session.user);
  }
  const url = new URL(location.href);
  if (url.searchParams.has('error')) { // canceló en Google: se limpia para que recargar no lo repita
    for (const k of ['error', 'error_code', 'error_description']) url.searchParams.delete(k);
    url.hash = '';
    history.replaceState(null, '', url);
  }
  if (!await googleReady()) return 'libre';
  if (!tried()) await signIn().catch(() => {});
  return 'pedir';
}

export async function signOut() {
  await cloud.auth.signOut({ scope: 'local' }); // solo este navegador
  tried(true); // que no vuelva a entrar solo con la misma cuenta
}

// Atrás desde Google puede devolver la página tal como estaba, esperando para siempre.
addEventListener('pageshow', (e) => { if (e.persisted && tried()) location.reload(); });
