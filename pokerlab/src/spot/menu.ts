// Menú único de decisiones de PokerLab (petición del usuario, 27/11/2026):
// no ir, pasar, igualar, 1/3 del bote, 2/3 del bote, bote, overbet ≈120 % y all-in.
// Apuestas y raises usan las mismas fracciones del bote. El motor nunca recibe
// otros tamaños: si un árbol no cabe en memoria se QUITAN opciones del menú,
// nunca se añaden otras. Los tamaños históricos se traducen al menú con el
// mapeo pseudo-armónico de Ganzfried y Sandholm (IJCAI 2013).

export type SizeId = "b33" | "b67" | "b100" | "b120" | "allin";
export interface MenuSize {
  id: SizeId;
  frac: number | null; // fracción del bote (null = all-in)
  engine: string; // sintaxis del motor
  bet: string; // etiqueta de apuesta
  raise: string; // etiqueta de raise
  short: string;
}
export const MENU_SIZES: MenuSize[] = [
  { id: "b33", frac: 1 / 3, engine: "33%", bet: "1/3 bote", raise: "Subir 1/3", short: "⅓" },
  { id: "b67", frac: 2 / 3, engine: "67%", bet: "2/3 bote", raise: "Subir 2/3", short: "⅔" },
  { id: "b100", frac: 1, engine: "100%", bet: "Bote", raise: "Subir bote", short: "1×" },
  { id: "b120", frac: 1.2, engine: "120%", bet: "Overbet 120 %", raise: "Subir 120 %", short: "1,2×" },
  { id: "allin", frac: null, engine: "a", bet: "All-in", raise: "All-in", short: "AI" },
];
export const ALL_SIZES: SizeId[] = MENU_SIZES.map((s) => s.id);
export const BASIC_LABEL = { fold: "No ir", check: "Pasar", call: "Igualar" } as const;

export const sizesToEngine = (ids: SizeId[]) =>
  MENU_SIZES.filter((s) => ids.includes(s.id))
    .map((s) => s.engine)
    .join(", ");
export function engineToSizes(text: string): SizeId[] {
  const parts = String(text || "")
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  return MENU_SIZES.filter((s) => parts.includes(s.engine.toLowerCase())).map((s) => s.id);
}
/** ¿El texto de tamaños usa solo opciones del menú? */
export const isMenuSizes = (text: string) =>
  String(text || "")
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean)
    .every((p) => MENU_SIZES.some((s) => s.engine.toLowerCase() === p));

export const MENU_DEFAULT = { betSizes: sizesToEngine(ALL_SIZES), raiseSizes: sizesToEngine(ALL_SIZES) };

/**
 * Subconjuntos del menú, de más rico a más simple, para el planificador de
 * memoria. Medido con el WASM real (docs/ENGINE_COMPRESSION.md): el menú
 * completo cabe en river y turn; un flop con rangos amplios solo cabe con
 * pocas opciones.
 */
export const MENU_PLANS: { bets: SizeId[]; raises: SizeId[]; reason: string }[] = [
  { bets: ALL_SIZES, raises: ALL_SIZES, reason: "Menú completo" },
  { bets: ALL_SIZES, raises: ["b67", "b100", "allin"], reason: "Menú completo; raises 2/3, bote y all-in" },
  { bets: ALL_SIZES, raises: ["b67", "allin"], reason: "Menú completo; raises 2/3 y all-in" },
  { bets: ALL_SIZES, raises: ["allin"], reason: "Menú completo; raise solo all-in" },
  { bets: ["b33", "b67", "b100", "allin"], raises: ["b67", "allin"], reason: "Sin overbet; raises 2/3 y all-in" },
  { bets: ["b33", "b67", "allin"], raises: ["allin"], reason: "1/3, 2/3 y all-in; raise solo all-in" },
  { bets: ["b67", "allin"], raises: ["allin"], reason: "2/3 y all-in; raise solo all-in" },
  { bets: ["b33", "allin"], raises: [], reason: "1/3 y all-in; sin raises" },
  { bets: ["b67"], raises: [], reason: "Solo 2/3 del bote; sin raises" },
];

// ---------------------------------------------------------------------------
// Fracciones, etiquetas y traducción
// ---------------------------------------------------------------------------
export interface EngineActionLike {
  kind: string;
  amount: number;
  label?: string;
}
/**
 * Fracción del bote de una apuesta o raise con la convención del motor:
 * apuesta = cantidad / bote; raise = (subida total − apuesta rival) /
 * (bote tras igualar). `streetBets` = aportes de la calle [OOP, IP].
 */
export function actionFraction(a: EngineActionLike, pot: number, player: number, streetBets: [number, number]): number | null {
  if (!["bet", "raise", "allin"].includes(a.kind)) return null;
  const me = streetBets[player] || 0,
    opp = streetBets[player ^ 1] || 0;
  const toCall = Math.max(0, opp - me);
  if (opp <= me) return pot > 0 ? (a.amount - me) / pot : null; // apuesta
  const potAfterCall = pot + toCall;
  return potAfterCall > 0 ? (a.amount - opp) / potAfterCall : null;
}
const fmt = (n: number) => new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 }).format(n);
/** Etiqueta del menú para una acción del motor («2/3 bote · 4,33 bb»). */
export function menuLabel(a: EngineActionLike, pot: number, player: number, streetBets: [number, number]): string {
  if (a.kind === "fold") return BASIC_LABEL.fold;
  if (a.kind === "check") return BASIC_LABEL.check;
  if (a.kind === "call") {
    const toCall = Math.max(0, (streetBets[player ^ 1] || 0) - (streetBets[player] || 0));
    return toCall ? `${BASIC_LABEL.call} ${fmt(toCall)} bb` : BASIC_LABEL.call;
  }
  if (a.kind === "allin") return `All-in · ${fmt(a.amount)} bb`;
  const isRaise = (streetBets[player ^ 1] || 0) > (streetBets[player] || 0);
  const f = actionFraction(a, pot, player, streetBets);
  const near = MENU_SIZES.filter((s) => s.frac != null).find((s) => f != null && Math.abs((s.frac as number) - f) <= 0.06);
  if (near) return `${isRaise ? near.raise : near.bet} · ${isRaise ? "a " : ""}${fmt(a.amount)} bb`;
  return isRaise ? `Subir a ${fmt(a.amount)} bb` : `Apuesta ${fmt(a.amount)} bb`;
}
export function menuIdOf(a: EngineActionLike, pot: number, player: number, streetBets: [number, number]): string {
  if (a.kind === "fold" || a.kind === "check" || a.kind === "call") return a.kind;
  if (a.kind === "allin") return "allin";
  const f = actionFraction(a, pot, player, streetBets);
  const near = MENU_SIZES.filter((s) => s.frac != null).find((s) => f != null && Math.abs((s.frac as number) - f) <= 0.06);
  return near ? near.id : "other";
}

/**
 * Mapeo pseudo-armónico: x entre dos tamaños disponibles A < B (fracciones
 * del bote) se asigna a A si f(x) = ((B − x)(1 + A)) / ((B − A)(1 + x)) ≥ 1/2.
 */
export function pseudoHarmonic(x: number, sizes: number[]): number {
  const s = [...new Set(sizes)].sort((a, b) => a - b);
  if (!s.length) return -1;
  if (x <= s[0]) return s[0];
  if (x >= s[s.length - 1]) return s[s.length - 1];
  for (let k = 0; k < s.length - 1; k++) {
    const A = s[k],
      B = s[k + 1];
    if (x >= A && x <= B) {
      const fA = ((B - x) * (1 + A)) / ((B - A) * (1 + x));
      return fA >= 0.5 ? A : B;
    }
  }
  return s[s.length - 1];
}

export interface TranslateResult {
  index: number;
  exact: boolean;
  fromFrac: number | null;
  toFrac: number | null;
  toLabel: string;
}
/**
 * Elige la acción del nodo que representa un paso histórico. Las acciones sin
 * tamaño (pasar, igualar, no ir) deben coincidir; las apuestas/raises se
 * traducen al tamaño disponible más próximo según el mapeo pseudo-armónico.
 */
export function translateAction(
  node: { pot: number; player?: number; actions?: EngineActionLike[] },
  step: { kind: string; amount: number; frac?: number | null },
  streetBets: [number, number],
): TranslateResult {
  const acts = node.actions || [];
  const player = node.player ?? 0;
  const label = (i: number) => (i >= 0 ? menuLabel(acts[i], node.pot, player, streetBets) : "");
  if (!["bet", "raise", "allin"].includes(step.kind)) {
    const index = acts.findIndex((a) => a.kind === step.kind);
    return { index, exact: index >= 0, fromFrac: null, toFrac: null, toLabel: label(index) };
  }
  const sized = acts.map((a, i) => ({ i, a, f: actionFraction(a, node.pot, player, streetBets) })).filter((x) => x.f != null);
  if (!sized.length) return { index: -1, exact: false, fromFrac: step.frac ?? null, toFrac: null, toLabel: "" };
  if (step.kind === "allin") {
    const ai = sized.find((x) => x.a.kind === "allin") || sized.reduce((m, x) => ((x.f as number) > (m.f as number) ? x : m));
    return { index: ai.i, exact: ai.a.kind === "allin", fromFrac: step.frac ?? null, toFrac: ai.f, toLabel: label(ai.i) };
  }
  const x = step.frac ?? null;
  if (x == null) return { index: -1, exact: false, fromFrac: null, toFrac: null, toLabel: "" };
  const target = pseudoHarmonic(x, sized.map((s) => s.f as number));
  const hit = sized.find((s) => s.f === target)!;
  return { index: hit.i, exact: Math.abs((hit.f as number) - x) < 0.02, fromFrac: x, toFrac: hit.f, toLabel: label(hit.i) };
}

/** Aportes de la calle [OOP, IP] en el nodo `path`, a partir de nodos cacheados. */
export function streetBetsAlong(nodes: Record<string, any>, path: number[]): [number, number] {
  let sb: [number, number] = [0, 0];
  for (let k = 0; k < path.length; k++) {
    const parent = nodes[JSON.stringify(path.slice(0, k))];
    if (!parent) return sb;
    if (parent.chance) {
      sb = [0, 0];
      continue;
    }
    const a = parent.actions?.[path[k]];
    const p = parent.player as number;
    if (!a) return sb;
    if (a.kind === "call") sb[p] = sb[p ^ 1];
    else if (["bet", "raise", "allin"].includes(a.kind)) sb[p] = a.amount;
  }
  return sb;
}
/** Nodo con las acciones etiquetadas con el menú (copia; no muta la caché). */
export function labelNode<T extends { pot: number; player?: number; actions?: any[]; path: number[] }>(nodes: Record<string, any>, node: T): T {
  if (!node?.actions) return node;
  const sb = streetBetsAlong(nodes, node.path);
  return {
    ...node,
    actions: node.actions.map((a: any) => ({ ...a, engineLabel: a.engineLabel || a.label, label: menuLabel(a, node.pot, node.player as number, sb), menu: menuIdOf(a, node.pot, node.player as number, sb) })),
  };
}
