// Nivel y talentos. Reglas puras: cuánto pide cada nivel, qué da cada talento y en qué orden se cogen.
export const TOP_LEVEL = 8;
/** Experiencia que pide pasar del nivel `n` al siguiente. */
export const stepXp = (n: number) => 60 + 50 * (n - 1);
/** Nivel, lo que se lleva del siguiente y lo que pide. */
export function levelOf(xp: number) {
  let n = 1;
  while (n < TOP_LEVEL && xp >= stepXp(n)) xp -= stepXp(n++);
  return n < TOP_LEVEL ? { n, have: Math.floor(xp), need: stepXp(n) } : { n, have: 1, need: 1 };
}

export const BRANCHES = { marte: 'Marte', minerva: 'Minerva', vulcano: 'Vulcano' } as const;
export type Branch = keyof typeof BRANCHES;
/** `icon`: objeto que lo representa. El orden dentro de cada rama es el orden en que se cogen. */
export const TALENTS = {
  brazo: { branch: 'marte', name: 'Brazo firme', note: '10 % más de daño', icon: 'espadon' },
  certero: { branch: 'marte', name: 'Golpe certero', note: 'Uno de cada siete golpes hace el doble de daño', icon: 'dobles' },
  sed: { branch: 'marte', name: 'Sed de batalla', note: 'Cada enemigo que abates te devuelve 8 de vida y 15 de energía', icon: 'sangre' },
  remate: { branch: 'marte', name: 'Golpe de gracia', note: '40 % más de daño a enemigos con menos de un tercio de vida', icon: 'colmillos' },
  piel: { branch: 'minerva', name: 'Piel curtida', note: '+20 de vida', icon: 'pecho_cuero' },
  reflejos: { branch: 'minerva', name: 'Reflejos', note: 'Rodar cuesta un tercio menos de energía', icon: 'botas_cuero' },
  egida: { branch: 'minerva', name: 'Égida', note: 'Quien te golpea de cerca, aunque lo pares, recibe 12 de daño', icon: 'espada' },
  aliento: { branch: 'minerva', name: 'Último aliento', note: 'Un golpe mortal te deja con 1 de vida. Vuelve a los 2 minutos', icon: 'pluma' },
  manos: { branch: 'vulcano', name: 'Manos hábiles', note: 'Recolectas un 40 % más rápido', icon: 'guantes_cuero' },
  ojo: { branch: 'vulcano', name: 'Buen ojo', note: 'Cada árbol, roca o mata da 1 más de cada material', icon: 'madera' },
  fuelle: { branch: 'vulcano', name: 'Fuelle', note: 'El ataque especial cuesta un 20 % menos, y parar golpes también', icon: 'sol' },
  ascuas: { branch: 'vulcano', name: 'Ascuas', note: 'Los golpes pesados dejan ardiendo al enemigo', icon: 'fuego' },
} as const;
export type Talent = keyof typeof TALENTS;
export const TALENT_LIST = Object.keys(TALENTS) as Talent[];
export const inBranch = (b: Branch) => TALENT_LIST.filter((t) => TALENTS[t].branch === b);
export const pointsLeft = (xp: number, tal: readonly Talent[]) => levelOf(xp).n - 1 - tal.length;

/** Por qué no se puede coger un talento, o null si se puede. */
export function whyNot(xp: number, tal: readonly Talent[], t: Talent): string | null {
  if (tal.includes(t)) return 'Ya lo tienes';
  const row = inBranch(TALENTS[t].branch), before = row[row.indexOf(t) - 1];
  if (before && !tal.includes(before)) return `Antes necesitas ${TALENTS[before].name}`;
  return pointsLeft(xp, tal) > 0 ? null : 'Sube de nivel para conseguir otro punto';
}
/** Talentos guardados que siguen siendo válidos, en el orden en que se cogieron. */
export function cleanTalents(xp: number, list: unknown[]): Talent[] {
  const out: Talent[] = [];
  for (const t of list) if (TALENT_LIST.includes(t as Talent) && !whyNot(xp, out, t as Talent)) out.push(t as Talent);
  return out;
}
