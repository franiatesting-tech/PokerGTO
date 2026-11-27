// Decisión de una mano importada → escenario de solver HU postflop.
// Raíz del árbol: el FLOP si la mano llega heads-up al flop (los rangos del
// turn y del river quedan condicionados por el equilibrio a lo largo de la
// línea real traducida al menú); si no, el inicio de la calle de la decisión.
// Rangos de llegada: tablas de referencia según la secuencia preflop real.
import { expandRange } from "../solver.js";
import { handClassOf, rankValue } from "./cards.ts";

/** Combo en la notación que exige el motor: rango alto primero (p. ej. 7h4h). */
export const comboText = (cards: string[]) => [...cards].sort((a, b) => rankValue(b[0]) - rankValue(a[0])).join("");
import { MENU_DEFAULT, MENU_SIZES, pseudoHarmonic } from "./menu.ts";
import { preflopRanges, type PreflopRanges } from "./ranges.ts";
import { classifyDecision, postflopRoles, snapshotAt, STREET_LABEL, type ActionEvent, type StudySpot } from "./model.ts";

export interface SolverInput {
  board: string;
  oop: string;
  ip: string;
  pot: number;
  stack: number;
  betSizes: string;
  raiseSizes: string;
  rakeRate: number;
  rakeCap: number;
  unit: number;
  bonus: number;
  roundRake: boolean;
  addedLines: string[][];
  locked: { path: number[]; frequencies: number[] }[];
  compress?: boolean;
}
export interface LineStep {
  player?: "OOP" | "IP";
  kind: "fold" | "check" | "call" | "bet" | "raise" | "allin" | "card";
  /** bb totales de la calle tras bet/raise/all-in (como el motor). */
  amount: number;
  code: string;
  card?: string;
  street?: string;
  /** Fracción del bote con la convención del motor. */
  frac?: number | null;
  /** Opción del menú a la que se traduce con el menú completo. */
  menuGuess?: string;
}
export interface Difference {
  field: string;
  real: string;
  scenario: string;
  status: "igual" | "aproximado" | "supuesto" | "no modelado";
}
export interface SolverScenario {
  schema: "pokerlab.scenario/2";
  input: SolverInput;
  origin: {
    spotId: string;
    handId?: string;
    decisionIndex: number;
    streetStartIndex: number;
    rootStreet: string;
    oopId: string;
    ipId: string;
    oopPosition: string;
    ipPosition: string;
  };
  heroRole: "OOP" | "IP" | null;
  heroCombo: string[] | null;
  line: LineStep[];
  decisionStep: LineStep;
  ranges: PreflopRanges | null;
  assumptions: string[];
  differences: Difference[];
}

export const DEFAULT_RANGES = {
  oop: "TT+,AQs+,AKo,KQs,QJs,JTs,T9s,98s,A5s,A4s",
  ip: "88+,ATs+,KJs+,QJs,JTs,T9s,AJo+,KQo",
};
const fmt = (n: number) => new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 }).format(n);

function containsCombo(range: string, combo: string[], board: string[]) {
  try {
    const key = combo.slice().sort().join("");
    return expandRange(range, board).some((c: any) => c.cards.slice().sort().join("") === key && c.weight > 0);
  } catch {
    return false;
  }
}
export function menuGuessOf(kind: LineStep["kind"], frac: number | null) {
  if (kind === "allin") return "All-in";
  if (kind === "fold") return "No ir";
  if (kind === "check") return "Pasar";
  if (kind === "call") return "Igualar";
  if (kind === "card") return "";
  const sizes = MENU_SIZES.filter((m) => m.frac != null);
  const f = pseudoHarmonic(frac ?? 0.5, sizes.map((m) => m.frac as number));
  const m = sizes.find((x) => x.frac === f)!;
  return kind === "raise" ? m.raise : m.bet;
}

export function scenarioFromHistory(
  spot: StudySpot,
  decisionIndex: number,
  opts: { oop?: string; ip?: string; betSizes?: string; raiseSizes?: string; charts?: any[]; rootAtStreet?: boolean } = {},
): SolverScenario {
  const cov = classifyDecision(spot, decisionIndex);
  if (cov.status !== "proxy") throw Error("Esta decisión no se puede trasladar al motor HU postflop: " + cov.reasons.join(" "));
  const snap = snapshotAt(spot, decisionIndex);
  const decision = snap.next as ActionEvent;
  const streetEvents = spot.events.slice(0, decisionIndex).filter((e) => e.kind === "street");
  const flopEvent = streetEvents.find((e) => e.street === "flop")!;
  const decisionStreetEvent = streetEvents[streetEvents.length - 1];
  // Raíz en el flop si se llegó heads-up; si no, inicio de la calle actual.
  const flopHU = !opts.rootAtStreet && snapshotAt(spot, flopEvent.i + 1).active.length === 2;
  const rootEvent = flopHU ? flopEvent : decisionStreetEvent;
  const startIdx = rootEvent.i + 1;
  const start = snapshotAt(spot, startIdx);
  const [a, b] = start.active;
  const { oop, ip } = postflopRoles(spot, a, b);
  const unit = spot.format.bbCents || 10;
  const chips = (x: number) => Math.round(x * unit);
  const eff = Math.min(start.stacks[oop] as number, start.stacks[ip] as number);
  const pos = (id: string) => spot.seats.find((s) => s.id === id)?.position || "?";
  const heroRole = spot.heroId === oop ? "OOP" : spot.heroId === ip ? "IP" : null;
  // Línea desde la raíz hasta la decisión (incluida), con cartas de turn/river.
  const line: LineStep[] = [];
  let contrib: Record<string, number> = { [oop]: 0, [ip]: 0 };
  const invested: Record<string, number> = { [oop]: 0, [ip]: 0 };
  for (const e of spot.events.slice(startIdx, decisionIndex + 1)) {
    if (e.kind === "street") {
      line.push({ kind: "card", card: e.newCards[0], street: e.street, amount: 0, code: "C:" + e.newCards[0] });
      contrib = { [oop]: 0, [ip]: 0 };
      continue;
    }
    if (e.kind !== "action") continue;
    const player = e.actor === oop ? "OOP" : "IP";
    const other = e.actor === oop ? ip : oop;
    const before = { me: contrib[e.actor], opp: contrib[other], pot: e.potBefore as number };
    contrib[e.actor] += e.amountAdded || 0;
    invested[e.actor] += e.amountAdded || 0;
    const total = contrib[e.actor];
    let kind: LineStep["kind"] = e.action === "fold" ? "fold" : e.action === "check" ? "check" : e.action === "call" ? "call" : e.action === "bet" ? "bet" : "raise";
    if (e.derived?.includes("raise-vs-allin")) kind = "call";
    // Alcanzar el stack efectivo restante es all-in en el árbol HU.
    if ((kind === "bet" || kind === "raise") && chips(invested[e.actor]) >= chips(eff)) kind = "allin";
    let frac: number | null = null;
    if (kind === "bet" || kind === "raise" || kind === "allin") {
      const toCall = Math.max(0, before.opp - before.me);
      frac = before.opp > before.me ? (total - before.opp) / (before.pot + toCall) : (total - before.me) / before.pot;
    }
    const amount = kind === "bet" || kind === "raise" || kind === "allin" ? total : 0;
    const code = kind === "fold" ? "F" : kind === "check" ? "X" : kind === "call" ? "C" : (kind === "bet" ? "B" : kind === "raise" ? "R" : "A") + chips(amount);
    line.push({ player, kind, amount, code, street: e.street, frac, menuGuess: menuGuessOf(kind, frac) });
  }
  const decisionStep = line.pop()!;
  const rootBoard = rootEvent.boardVisible;
  // Rangos de llegada: tablas según la secuencia preflop real (solo con raíz en el flop).
  const ranges = flopHU && opts.charts ? preflopRanges(spot, opts.charts, oop, ip) : null;
  let oopRange = opts.oop || (ranges?.ok ? ranges.oop!.range : DEFAULT_RANGES.oop),
    ipRange = opts.ip || (ranges?.ok ? ranges.ip!.range : DEFAULT_RANGES.ip);
  const assumptions: string[] = [];
  if (spot.heroCards && heroRole) {
    const r = heroRole === "OOP" ? oopRange : ipRange;
    if (!containsCombo(r, spot.heroCards, rootBoard)) {
      const combo = comboText(spot.heroCards);
      if (heroRole === "OOP") oopRange = r + "," + combo;
      else ipRange = r + "," + combo;
      assumptions.push(`Tu mano ${combo} (${handClassOf(spot.heroCards)}) no está en el rango de referencia de tu posición; se añade con peso 1 para poder leer su EV.`);
    }
  }
  const rootName = STREET_LABEL[rootEvent.street].toLowerCase();
  const rake = spot.rake;
  const input: SolverInput = {
    board: rootBoard.join(" "),
    oop: oopRange,
    ip: ipRange,
    pot: start.pot as number,
    stack: eff,
    betSizes: opts.betSizes || MENU_DEFAULT.betSizes,
    raiseSizes: opts.raiseSizes ?? MENU_DEFAULT.raiseSizes,
    rakeRate: rake.rate ?? 0.1,
    rakeCap: rake.capBb ?? 1000,
    unit,
    bonus: Math.min(spot.bonus, start.pot as number),
    roundRake: true,
    addedLines: [],
    locked: [],
  };
  const rangeText = ranges?.ok
    ? `Rangos de llegada al flop: ${pos(oop)} (OOP) = ${ranges.oop!.source}; ${pos(ip)} (IP) = ${ranges.ip!.source}. ${ranges.notes.join(" ")}`
    : `Rangos de llegada SUPUESTOS (genéricos): ${ranges?.notes.join(" ") || "la raíz no es el flop o no hay tablas para esta secuencia."}`;
  const acts = line.filter((l) => l.kind !== "card");
  assumptions.unshift(
    rangeText,
    flopHU
      ? `El árbol empieza en el flop (bote ${fmt(input.pot)} bb, stack efectivo ${fmt(eff)} bb). Las acciones y cartas reales hasta tu decisión se recorren dentro del árbol: los rangos del turn y del river quedan condicionados por la línea.`
      : `${opts.rootAtStreet ? "Versión ligera" : "El flop fue multiway"}: el árbol empieza al inicio del ${rootName} (bote ${fmt(input.pot)} bb). Los rangos no quedan condicionados por las calles anteriores.`,
    acts.length
      ? `Línea traducida al menú: ${line.map((l) => (l.kind === "card" ? `[${l.street} ${l.card}]` : `${l.player} ${l.kind}${l.frac != null ? ` ${fmt(l.amount)} bb (${fmt(l.frac * 100)} %) → ${l.menuGuess}` : ""}`)).join(" · ")}.`
      : `Tu decisión es la primera acción del ${rootName}.`,
    `Rake: ${rake.model}. ${rake.note}`,
    spot.bonus ? `Bonus conocido de ${fmt(spot.bonus)} bb incluido en el bote y excluido de la base de rake.` : "Sin bonus conocido en esta mano.",
    "Decisiones limitadas al menú: no ir, pasar, igualar, 1/3, 2/3, bote, overbet 120 % y all-in. Si el árbol no cabe en memoria se quitan opciones del menú.",
    ["bet", "raise", "allin"].includes(decisionStep.kind)
      ? `Acción tomada: ${decisionStep.kind} ${fmt(decisionStep.amount)} bb${decisionStep.frac != null ? ` (${fmt(decisionStep.frac * 100)} % del bote)` : ""} → se compara como «${decisionStep.menuGuess}».`
      : `La acción tomada (${decisionStep.menuGuess}) existe en cualquier árbol.`,
  );
  const offMenu = (l: LineStep) => l.frac != null && l.kind !== "allin" && !MENU_SIZES.some((m) => m.frac != null && Math.abs((m.frac as number) - (l.frac as number)) < 0.02);
  const differences: Difference[] = [
    { field: "Board de la raíz", real: rootBoard.join(" "), scenario: input.board, status: "igual" },
    { field: `Bote al inicio del ${rootName}`, real: fmt(start.pot as number) + " bb", scenario: fmt(input.pot) + " bb", status: "igual" },
    { field: "Stack efectivo", real: fmt(eff) + " bb", scenario: fmt(eff) + " bb", status: "igual" },
    { field: "Jugadores", real: `${pos(oop)} vs ${pos(ip)}`, scenario: "OOP vs IP", status: "igual" },
    { field: "Rangos de llegada", real: "Desconocidos", scenario: ranges?.ok ? "Tablas de referencia condicionadas por la línea" : "Genéricos", status: ranges?.ok ? "aproximado" : "supuesto" },
    { field: "Preflop", real: "Observado", scenario: "Fuera del árbol (define los rangos)", status: "no modelado" },
    {
      field: "Línea hasta la decisión",
      real: acts.length ? acts.map((l) => `${l.player} ${l.kind}${l.frac != null ? " " + fmt(l.amount) : ""}`).join(" · ") : "—",
      scenario: acts.length ? acts.map((l) => l.menuGuess).join(" · ") : "Raíz",
      status: acts.some(offMenu) ? "aproximado" : "igual",
    },
    { field: "Acción tomada", real: decision.action + (decision.raiseTo ? " " + fmt(decision.raiseTo) + " bb" : ""), scenario: decisionStep.menuGuess || decisionStep.kind, status: offMenu(decisionStep) ? "aproximado" : "igual" },
    { field: "Rake", real: "Regla de Winamax no verificada", scenario: rake.model, status: "aproximado" },
  ];
  return {
    schema: "pokerlab.scenario/2",
    input,
    origin: {
      spotId: spot.id,
      handId: spot.source.id,
      decisionIndex,
      streetStartIndex: startIdx,
      rootStreet: rootEvent.street,
      oopId: oop,
      ipId: ip,
      oopPosition: pos(oop),
      ipPosition: pos(ip),
    },
    heroRole,
    heroCombo: spot.heroCards,
    line,
    decisionStep,
    ranges,
    assumptions,
    differences,
  };
}
