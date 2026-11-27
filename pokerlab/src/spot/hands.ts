// Clasificación de manos y proyectos calculada desde las cartas reales.
// Se usa para describir rangos (composición por acción) y bloqueadores.
// Ninguna etiqueta se toma de listas memorizadas: todo sale de las cartas.
import { evaluate } from "../solver.js";
import { rankValue } from "./cards.ts";

export type MadeCategory =
  | "straight-flush"
  | "quads"
  | "full-house"
  | "flush"
  | "straight"
  | "set"
  | "trips"
  | "two-pair"
  | "overpair"
  | "top-pair"
  | "middle-pair"
  | "weak-pair"
  | "ace-high"
  | "air";
export type DrawCategory =
  | "combo-draw"
  | "nut-flush-draw"
  | "flush-draw"
  | "oesd"
  | "gutshot"
  | "none";

export const MADE_LABEL: Record<MadeCategory, string> = {
  "straight-flush": "Escalera de color",
  quads: "Póker",
  "full-house": "Full",
  flush: "Color",
  straight: "Escalera",
  set: "Set (pareja en mano)",
  trips: "Trío con carta del board",
  "two-pair": "Doble pareja",
  overpair: "Overpair",
  "top-pair": "Top pair",
  "middle-pair": "Pareja media",
  "weak-pair": "Pareja baja / underpair",
  "ace-high": "As alto",
  air: "Sin pareja",
};
export const DRAW_LABEL: Record<DrawCategory, string> = {
  "combo-draw": "Proyecto combinado (color + escalera)",
  "nut-flush-draw": "Proyecto de color al nut",
  "flush-draw": "Proyecto de color",
  oesd: "Proyecto de escalera abierto / doble gutshot",
  gutshot: "Gutshot",
  none: "Sin proyecto",
};
/** Grupos amplios usados en las gráficas. Criterio explícito, no "valor/farol". */
export type StrengthGroup = "strong" | "medium" | "weak" | "draw" | "air";
export const GROUP_LABEL: Record<StrengthGroup, string> = {
  strong: "Fuerte (doble pareja o mejor)",
  medium: "Media (overpair / top pair)",
  weak: "Débil (pareja media o baja)",
  draw: "Proyecto sin pareja",
  air: "Sin pareja ni proyecto",
};
export const GROUP_ORDER: StrengthGroup[] = [
  "strong",
  "medium",
  "weak",
  "draw",
  "air",
];

const CAT_BY_SCORE = [
  "high",
  "pair",
  "two-pair",
  "trips",
  "straight",
  "flush",
  "full-house",
  "quads",
  "straight-flush",
];
const scoreCategory = (cards: string[]) =>
  CAT_BY_SCORE[Math.floor(evaluate(cards) / 15 ** 5)];

function straightMade(ranks: Set<number>): boolean {
  const r = new Set(ranks);
  if (r.has(14)) r.add(1);
  for (let hi = 14; hi >= 5; hi--) {
    let ok = true;
    for (let k = 0; k < 5; k++) if (!r.has(hi - k)) ok = false;
    if (ok) return true;
  }
  return false;
}

export function madeHand(hole: string[], board: string[]): MadeCategory {
  const all = [...hole, ...board];
  if (all.length < 5) return "air";
  const cat = scoreCategory(all);
  const boardRanks = board.map((c) => rankValue(c[0]));
  const h = hole.map((c) => rankValue(c[0]));
  const top = Math.max(...boardRanks);
  // ¿La mano usa realmente las cartas privadas? En river comparamos con el board solo.
  if (board.length === 5 && evaluate(all) === evaluate(board)) {
    return h.includes(14) ? "ace-high" : "air";
  }
  switch (cat) {
    case "straight-flush":
      return "straight-flush";
    case "quads":
      return "quads";
    case "full-house":
      return "full-house";
    case "flush":
      return "flush";
    case "straight":
      return "straight";
    case "trips": {
      if (h[0] === h[1] && boardRanks.includes(h[0])) return "set";
      const counts = (r: number) => boardRanks.filter((x) => x === r).length;
      if (h.some((r) => counts(r) === 2)) return "trips";
      // Trío completo en el board: la mano privada solo aporta kicker.
      if (h[0] === h[1]) return h[0] > top ? "overpair" : "weak-pair";
      return h.includes(14) ? "ace-high" : "air";
    }
    case "two-pair":
    case "pair": {
      if (h[0] === h[1]) {
        // Pareja en mano (el set ya habría salido como trío).
        if (h[0] > top) return "overpair";
        return h[0] > secondRank(boardRanks) ? "middle-pair" : "weak-pair";
      }
      const paired = h.filter((r) => boardRanks.includes(r));
      if (paired.length === 2) return "two-pair";
      if (paired.length === 1)
        return paired[0] === top ? "top-pair" : pairClass(paired[0], boardRanks);
      return h.includes(14) ? "ace-high" : "air"; // las parejas son del board
    }
    default:
      return h.includes(14) ? "ace-high" : "air";
  }
}
function secondRank(boardRanks: number[]) {
  const u = [...new Set(boardRanks)].sort((a, b) => b - a);
  return u[1] ?? 0;
}
function pairClass(r: number, boardRanks: number[]): MadeCategory {
  return r >= secondRank(boardRanks) ? "middle-pair" : "weak-pair";
}

export function drawOf(hole: string[], board: string[]): DrawCategory {
  if (board.length >= 5 || board.length < 3) return "none";
  const all = [...hole, ...board];
  let flush: "none" | "fd" | "nfd" = "none";
  for (const s of "shdc") {
    const n = all.filter((c) => c[1] === s).length,
      mine = hole.filter((c) => c[1] === s);
    if (n === 4 && mine.length) {
      // Nut: la carta más alta del palo que no está en el board es nuestra.
      const missingHigh = "AKQJT98765432"
        .split("")
        .find((r) => !board.includes(r + s));
      flush = mine.some((c) => c[0] === missingHigh) ? "nfd" : "fd";
    }
    if (n >= 5) return "none"; // color hecho
  }
  const ranks = new Set(all.map((c) => rankValue(c[0])));
  const boardOnly = new Set(board.map((c) => rankValue(c[0])));
  let outs = 0;
  if (!straightMade(ranks)) {
    for (let r = 2; r <= 14; r++) {
      if (ranks.has(r)) continue;
      const withR = new Set(ranks);
      withR.add(r);
      const boardWithR = new Set(boardOnly);
      boardWithR.add(r);
      // Debe completar escalera usando al menos una carta privada.
      if (straightMade(withR) && !straightMade(boardWithR)) outs++;
    }
  }
  const straight = outs >= 2 ? "oesd" : outs === 1 ? "gutshot" : "none";
  if (flush !== "none" && straight !== "none") return "combo-draw";
  if (flush === "nfd") return "nut-flush-draw";
  if (flush === "fd") return "flush-draw";
  return straight;
}

export function strengthGroup(hole: string[], board: string[]): StrengthGroup {
  const m = madeHand(hole, board);
  if (
    [
      "straight-flush",
      "quads",
      "full-house",
      "flush",
      "straight",
      "set",
      "trips",
      "two-pair",
    ].includes(m)
  )
    return "strong";
  if (m === "overpair" || m === "top-pair") return "medium";
  if (m === "middle-pair" || m === "weak-pair") return "weak";
  return drawOf(hole, board) !== "none" ? "draw" : "air";
}

export interface WeightedCombo {
  cards: string[];
  reach: number;
}
/** Composición ponderada por reach de un rango por grupo de fuerza. */
export function composition(combos: WeightedCombo[], board: string[]) {
  const total = combos.reduce((s, c) => s + c.reach, 0);
  const out = Object.fromEntries(
    GROUP_ORDER.map((g) => [g, 0]),
  ) as Record<StrengthGroup, number>;
  for (const c of combos) out[strengthGroup(c.cards, board)] += c.reach;
  return { total, weights: out };
}

/**
 * Efecto de bloqueo: qué parte del rango rival (ponderado por reach) contiene
 * alguna de las cartas del héroe y queda, por tanto, imposible.
 */
export function blockerEffect(
  hero: string[],
  villain: WeightedCombo[],
  board: string[],
) {
  const total = villain.reduce((s, c) => s + c.reach, 0);
  const byGroup = Object.fromEntries(
    GROUP_ORDER.map((g) => [g, { total: 0, blocked: 0 }]),
  ) as Record<StrengthGroup, { total: number; blocked: number }>;
  let blocked = 0;
  for (const c of villain) {
    const g = strengthGroup(c.cards, board);
    byGroup[g].total += c.reach;
    if (c.cards.some((x) => hero.includes(x))) {
      blocked += c.reach;
      byGroup[g].blocked += c.reach;
    }
  }
  return {
    total,
    blocked,
    share: total ? blocked / total : 0,
    byGroup,
  };
}
