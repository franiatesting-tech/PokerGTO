// Tabla preflop de referencia → StudySpot. La secuencia se deriva de la
// definición de la tabla («open raise» = nadie entró antes; «BB vs BTN» = abre
// BTN y los demás foldean). Los tamaños que la hoja no fija quedan en null.
import { SPOT_SCHEMA, type ActionEvent, type Seat, type StudySpot, type TimelineEvent } from "./model.ts";
import { classComboCount, combosOfClass, handClassOf } from "./cards.ts";

const ORDER = ["UTG", "HJ", "CO", "BTN", "SB", "BB"];
const ALIAS: Record<string, string> = { EP: "UTG", MP: "HJ", UTG: "UTG", HJ: "HJ", CO: "CO", BTN: "BTN", SB: "SB", BB: "BB" };

export function chartPositions(chart: any): { hero: string | null; villain: string | null } {
  const name: string = chart.name;
  const first = name.match(/^(EP|MP|CO|BTN|SB|BB)\b/);
  const vs = name.match(/^(EP|MP|CO|BTN|SB|BB)\s+vs\s+(EP|MP|CO|BTN|SB|BB)\b/);
  if (vs) return { hero: ALIAS[vs[1]], villain: ALIAS[vs[2]] };
  return { hero: first ? ALIAS[first[1]] : null, villain: null };
}
const openSize = (chart: any): number | null => {
  const m = String(chart.header || "").match(/x\s*(\d+(?:[.,]\d+)?)/i);
  return m ? Number(m[1].replace(",", ".")) : null;
};

export function spotFromChart(chart: any, hand: string, random: () => number = Math.random): StudySpot {
  const { hero, villain } = chartPositions(chart);
  const stack = chart.stackBb || 100;
  const combos = combosOfClass(hand);
  const combo = combos[Math.floor(random() * combos.length)];
  const seats: Seat[] = ORDER.map((p, k) => ({
    id: p,
    seat: k + 1,
    position: p,
    isHero: p === hero,
    startStack: stack,
    holeCards: p === hero ? combo : [],
    revealedAt: p === hero ? 0 : null,
  }));
  const events: TimelineEvent[] = [];
  const missing: string[] = [];
  let pot = 0;
  const stacks: Record<string, number> = Object.fromEntries(ORDER.map((p) => [p, stack]));
  const push = (actor: string, action: ActionEvent["action"], amount: number | null, toCall: number | null, derived: string[], extra: Partial<ActionEvent> = {}) => {
    const before = pot;
    if (amount != null && pot != null) pot = pot + amount;
    const sb = stacks[actor];
    if (amount != null) stacks[actor] = sb - amount;
    events.push({
      kind: "action",
      i: events.length,
      street: "preflop",
      boardVisible: [],
      actor,
      action,
      amountAdded: amount,
      raiseTo: null,
      toCall,
      potBefore: before,
      potAfter: amount == null ? null : pot,
      stackBefore: sb,
      stackAfter: amount == null ? null : stacks[actor],
      allIn: false,
      legalActions: [],
      isDecision: !action.startsWith("post"),
      derived,
      sourceRef: { kind: "chart", ref: { chartId: chart.id } },
      ...extra,
    });
  };
  push("SB", "post-sb", 0.5, 0, ["ciegas estándar 0,5/1 bb"]);
  push("BB", "post-bb", 1, 0.5, ["ciegas estándar 0,5/1 bb"]);
  const def = "derivado de la definición de la tabla";
  let decisionToCall = 1;
  let heroLegal = ["fold", "call", "raise"];
  if (chart.group === "rfi" && hero) {
    for (const p of ORDER.slice(0, ORDER.indexOf(hero))) push(p, "fold", 0, 1, [def + ": nadie ha entrado antes"]);
    decisionToCall = hero === "SB" ? 0.5 : 1;
  } else if (chart.group === "vs-open" && hero && villain) {
    for (const p of ORDER.slice(0, ORDER.indexOf(villain))) push(p, "fold", 0, 1, [def]);
    // La hoja distingue varios tamaños de open (2×–3,5×): no se fija ninguno.
    push(villain, "raise", null, villain === "SB" ? 0.5 : 1, [def, "tamaño del open no fijado por la hoja (categorías 2×–3,5×)"]);
    pot = null as any;
    for (const p of ORDER.slice(ORDER.indexOf(villain) + 1, ORDER.indexOf(hero))) push(p, "fold", 0, null, [def]);
    decisionToCall = NaN;
    missing.push("open-size");
  } else if (chart.group === "rol" && hero) {
    events.push({
      kind: "note",
      i: events.length,
      street: "preflop",
      boardVisible: [],
      potAfter: null,
      text: "Un jugador anterior hace limp (posición y número de limpers no indicados por la hoja). Resto de asientos: acción no especificada.",
      derived: [def],
    });
    pot = null as any;
    decisionToCall = NaN;
    missing.push("limper-position");
  } else {
    events.push({
      kind: "note",
      i: events.length,
      street: "preflop",
      boardVisible: [],
      potAfter: null,
      text: `Secuencia de la hoja: ${chart.name}${chart.sizing ? " · " + chart.sizing : ""}. La hoja no fija cada acción intermedia; no se reconstruye una línea exacta.`,
      derived: [def],
    });
    pot = null as any;
    decisionToCall = NaN;
    missing.push("exact-sequence");
  }
  const size = openSize(chart);
  if (chart.group === "rfi" && hero === "SB") heroLegal = ["fold", "call", "raise"];
  // Marcador de la decisión del héroe (pendiente: aún no ha ocurrido).
  const heroId = hero || "BTN";
  events.push({
    kind: "action",
    i: events.length,
    street: "preflop",
    boardVisible: [],
    actor: heroId,
    action: "pending",
    amountAdded: null,
    raiseTo: null,
    toCall: Number.isFinite(decisionToCall) ? decisionToCall : null,
    potBefore: pot,
    potAfter: pot,
    stackBefore: stacks[heroId] ?? stack,
    stackAfter: null,
    allIn: false,
    legalActions: heroLegal,
    isDecision: true,
    derived: ["pending", size ? `open de la hoja ×${size}` : "tamaño no indicado"],
  });
  return {
    schema: SPOT_SCHEMA,
    id: `chart:${chart.id}:${hand}`,
    source: {
      kind: "preflop-chart",
      label: `Tabla de referencia · ${chart.name}`,
      id: chart.id,
      detail: `ZerosPoker · perfil ${chart.profile} · ${chart.header}${chart.sizing ? " · " + chart.sizing : ""}`,
    },
    format: { game: "NLHE", variant: "cash", stake: chart.profile, bbCents: null, tableSize: 6 },
    seats,
    heroId,
    heroCards: combo,
    heroClass: hand,
    heroComboNote: `Combo de ejemplo de la clase ${hand} (1 de ${classComboCount(hand)} combos, elegido al azar). La tabla clasifica la clase ${hand}, no estas dos cartas concretas.`,
    buttonSeat: 4,
    blinds: { sb: 0.5, bb: 1 },
    bonus: 0,
    rake: {
      rate: null,
      capBb: null,
      model: "Sin modelo de rake en la tabla",
      verified: false,
      note: "La hoja es cualitativa y no está calibrada para el rake de Winamax NL2/NL10.",
    },
    events,
    startStreet: "preflop",
    startPot: 0,
    missing,
    decisionIndex: events.length - 1,
    warnings: [],
  };
}
export { handClassOf };
