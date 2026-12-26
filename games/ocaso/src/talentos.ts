// Niveles y talentos. Reglas puras: cuánto pide cada nivel, qué da cada talento y en qué orden se cogen.
// Hay dos árboles independientes, cada uno con su experiencia: el combate sube peleando y la supervivencia, recolectando y fabricando.
export const TOP_LEVEL = 12;
/** Experiencia que pide pasar del nivel `n` al siguiente. */
export const stepXp = (n: number) => 60 + 35 * (n - 1);
/** Nivel, lo que se lleva del siguiente y lo que pide. */
export function levelOf(xp: number) {
  let n = 1;
  while (n < TOP_LEVEL && xp >= stepXp(n)) xp -= stepXp(n++);
  return n < TOP_LEVEL ? { n, have: Math.floor(xp), need: stepXp(n) } : { n, have: 1, need: 1 };
}

/** El nombre del árbol es también el del campo del jugador con su experiencia. */
export const TREES = { xp: 'Combate', oficio: 'Supervivencia' } as const;
export type Tree = keyof typeof TREES;
export const TREE_LIST = Object.keys(TREES) as Tree[];
export const BRANCHES = {
  marte: { tree: 'xp', name: 'Marte', about: 'Ataque' }, minerva: { tree: 'xp', name: 'Minerva', about: 'Defensa' }, apolo: { tree: 'xp', name: 'Apolo', about: 'Energía y gemas' },
  ceres: { tree: 'oficio', name: 'Ceres', about: 'Recolección' }, vulcano: { tree: 'oficio', name: 'Vulcano', about: 'Taller y defensas' }, diana: { tree: 'oficio', name: 'Diana', about: 'Comida y viaje' },
} as const;
export type Branch = keyof typeof BRANCHES;

/** Cada rama: una raíz, dos caminos que se pueden combinar y, al final, tres especializaciones de las que solo se elige una.
 * `at`: fila y columna; `icon`: objeto que lo representa. Lo que hace falta antes lo dice la fila (`before`). */
type Info = { branch: Branch; at: [row: 0 | 1 | 2 | 3, col: 0 | 1 | 2]; name: string; note: string; icon: string };
const T = <K extends string>(all: Record<K, [Branch, Info['at'][0], Info['at'][1], string, string, string]>) =>
  Object.fromEntries(Object.entries<any>(all).map(([k, [branch, r, c, name, icon, note]]) => [k, { branch, at: [r, c], name, icon, note }])) as Record<K, Info>;
export const TALENTS = T({
  brazo: ['marte', 0, 1, 'Brazo firme', 'espada', '10 % más de daño'],
  certero: ['marte', 1, 0, 'Golpe certero', 'dobles', 'Uno de cada siete golpes hace el doble de daño'],
  mazazo: ['marte', 1, 2, 'Mano pesada', 'guantes_hierro', 'Los golpes fuertes hacen un 20 % más de daño'],
  remate: ['marte', 2, 0, 'Remate', 'colmillos', '40 % más de daño a enemigos con menos de un tercio de vida'],
  ascuas: ['marte', 2, 2, 'Ascuas', 'fuego', 'Los golpes fuertes dejan ardiendo al enemigo'],
  duelista: ['marte', 3, 0, 'Duelista', 'dobles', '20 % más de daño con espada y escudo o con doble espada'],
  coloso: ['marte', 3, 1, 'Coloso', 'espadon', '20 % más de daño con espadón o lanza'],
  tirador: ['marte', 3, 2, 'Tirador', 'arco', '20 % más de daño con arco o bastón'],

  piel: ['minerva', 0, 1, 'Piel curtida', 'pecho_cuero', '+20 de vida'],
  reflejos: ['minerva', 1, 0, 'Reflejos', 'botas_cuero', 'Rodar cuesta un tercio menos de energía'],
  guardia: ['minerva', 1, 2, 'Guardia firme', 'espada', 'Parar golpes con el escudo cuesta un 35 % menos de energía'],
  contra: ['minerva', 2, 0, 'Contragolpe', 'pluma', 'Si esquivas un golpe rodando, tu siguiente golpe en 3 segundos hace un 60 % más de daño'],
  egida: ['minerva', 2, 2, 'Égida', 'hombreras_hierro', 'Quien te golpea de cerca, aunque lo pares, recibe 12 de daño'],
  aliento: ['minerva', 3, 0, 'Último aliento', 'sangre', 'Un golpe mortal te deja con 1 de vida. Vuelve a los 2 minutos'],
  tenaz: ['minerva', 3, 1, 'Tenaz', 'casco_cuero', 'Con menos de un tercio de vida recibes un 35 % menos de daño'],
  baluarte: ['minerva', 3, 2, 'Baluarte', 'pecho_hierro', 'Recibes siempre un 12 % menos de daño'],

  fuelle: ['apolo', 0, 1, 'Fuelle', 'sol', 'El ataque especial cuesta un 20 % menos de energía'],
  resuello: ['apolo', 1, 0, 'Resuello', 'vino', 'La energía vuelve un 20 % más rápido'],
  afinidad: ['apolo', 1, 2, 'Afinidad', 'rayo', 'Las gemas de tus armas hacen un 35 % más de efecto'],
  sed: ['apolo', 2, 0, 'Sed de batalla', 'sangre', 'Cada enemigo que abates te devuelve 8 de vida y 15 de energía'],
  oportunista: ['apolo', 2, 2, 'Oportunista', 'hielo', '15 % más de daño a enemigos que arden o están helados'],
  furia: ['apolo', 3, 0, 'Furia', 'fuego', 'Con menos del 40 % de vida haces un 30 % más de daño'],
  torrente: ['apolo', 3, 1, 'Torrente', 'onda', 'Los ataques especiales hacen un 30 % más de daño'],
  plenitud: ['apolo', 3, 2, 'Plenitud', 'doble', 'Con más del 80 % de la energía haces un 15 % más de daño'],

  manos: ['ceres', 0, 1, 'Manos hábiles', 'guantes_cuero', 'Talas y picas con 4 golpes en vez de 5'],
  lenador: ['ceres', 1, 0, 'Leñador', 'hacha', 'Árboles y plantas dan 1 más de cada material'],
  cantero: ['ceres', 1, 2, 'Cantero', 'pico', 'La piedra y el mineral dan 1 más de cada material'],
  raices: ['ceres', 2, 0, 'Raíces hondas', 'fibra', 'Lo que recolectas vuelve a crecer en la mitad de tiempo'],
  veta: ['ceres', 2, 2, 'Ojo de minero', 'hierro', 'Una de cada cuatro rocas esconde 2 de mineral de hierro'],
  siega: ['ceres', 3, 0, 'Golpe maestro', 'madera', 'Al sacar un recurso cae también otro igual que esté a menos de 5 metros'],
  abundancia: ['ceres', 3, 1, 'Abundancia', 'higo', 'Uno de cada cuatro recursos da el doble'],
  zahori: ['ceres', 3, 2, 'Zahorí', 'rayo', 'Uno de cada veinte árboles, rocas o vetas esconde una gema'],

  herrero: ['vulcano', 0, 1, 'Buen herrero', 'taller', 'Hacer y mejorar equipo cuesta un 20 % menos'],
  tasador: ['vulcano', 1, 0, 'Tasador', 'hombreras_cuero', 'Al deshacer una pieza recuperas tres cuartos en vez de la mitad'],
  remiendo: ['vulcano', 1, 2, 'Remiendos', 'muro', 'Reparar la base cuesta la mitad'],
  temple: ['vulcano', 2, 0, 'Temple', 'espadon', 'El equipo que haces en el taller sale ya a nivel II'],
  puas: ['vulcano', 2, 2, 'Púas afiladas', 'estacas', 'Las estacas de la base hacen el triple de daño'],
  ingeniero: ['vulcano', 3, 0, 'Ingeniero', 'escorpion', 'Los escorpiones de la base hacen un 50 % más de daño'],
  murallas: ['vulcano', 3, 1, 'Murallas', 'sillar', 'Las piezas de la base reciben un 25 % menos de daño'],
  abanderado: ['vulcano', 3, 2, 'Abanderado', 'estandarte', 'Los estandartes dan un 20 % más de daño en vez de un 10 %'],

  cocinero: ['diana', 0, 1, 'Cocinero', 'asado', 'Lo que comes dura un 50 % más'],
  cazador: ['diana', 1, 0, 'Cazador', 'carne', 'Lobos, ciervos y jabalíes dan 1 más de carne y de cuero'],
  hortelano: ['diana', 1, 2, 'Hortelano', 'huerto', 'Tus cosechas del huerto dan el doble'],
  pescador: ['diana', 1, 1, 'Pescador', 'cana', 'Los peces pican antes y tardan más en escapar'],
  banquete: ['diana', 2, 0, 'Banquete', 'brocheta', 'La vida y la energía que da la comida suben un 30 %'],
  despensa: ['diana', 2, 2, 'Buen diente', 'guiso', 'Puedes tener tres comidas a la vez en lugar de dos'],
  perlas: ['diana', 2, 1, 'Perlas', 'pescado', 'Uno de cada quince peces trae una gema en la boca'],
  sigilo: ['diana', 3, 0, 'Sigilo', 'pluma', 'Los enemigos te ven desde un 40 % más cerca'],
  trotamundos: ['diana', 3, 1, 'Trotamundos', 'botas_cuero', 'Corres un 8 % más'],
  curtido: ['diana', 3, 2, 'Cuerpo sano', 'sangre', 'Fuera de peligro recuperas la vida antes y el triple de rápido'],
});
export type Talent = keyof typeof TALENTS;
export const TALENT_LIST = Object.keys(TALENTS) as Talent[];
export const inBranch = (b: Branch) => TALENT_LIST.filter((t) => TALENTS[t].branch === b);
export const treeOf = (t: Talent): Tree => BRANCHES[TALENTS[t].branch].tree;

export type Learner = { xp: number; oficio: number; tal: readonly Talent[] };
export const pointsLeft = (p: Learner, tree: Tree) => levelOf(p[tree]).n - 1 - p.tal.filter((t) => treeOf(t) === tree).length;
/** Talentos que abren paso a otro: basta con tener uno. */
export function before(t: Talent): Talent[] {
  const { branch, at: [r, c] } = TALENTS[t];
  return r === 0 ? [] : inBranch(branch).filter((o) => { const [row, col] = TALENTS[o].at; return row === r - 1 && (r !== 2 || col === c); });
}

/** Por qué no se puede coger un talento, o null si se puede. */
export function whyNot(p: Learner, t: Talent): string | null {
  if (p.tal.includes(t)) return 'Ya lo tienes';
  const { branch, at } = TALENTS[t], need = before(t), rival = at[0] === 3 && p.tal.find((o) => TALENTS[o].branch === branch && TALENTS[o].at[0] === 3);
  if (rival) return `Ya has elegido ${TALENTS[rival].name}: solo cabe una especialización por rama`;
  if (need.length && !need.some((o) => p.tal.includes(o))) return `Antes necesitas ${need.map((o) => TALENTS[o].name).join(' o ')}`;
  return pointsLeft(p, treeOf(t)) > 0 ? null : `Sube de nivel en ${TREES[treeOf(t)].toLowerCase()} para conseguir otro punto`;
}
/** Talentos guardados que siguen siendo válidos, en el orden en que se cogieron. */
export function cleanTalents(p: Omit<Learner, 'tal'>, list: unknown[]): Talent[] {
  const tal: Talent[] = [];
  for (const t of list) if (TALENT_LIST.includes(t as Talent) && !whyNot({ ...p, tal }, t as Talent)) tal.push(t as Talent);
  return tal;
}
