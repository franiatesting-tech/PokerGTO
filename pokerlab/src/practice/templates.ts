// Spots de práctica REALISTAS: mesa de 6 a 100 bb, secuencia preflop completa
// (ciegas, folds, open con el tamaño de la tabla, call), bote y stacks exactos,
// rangos de llegada de las tablas de referencia y flop aleatorio. El nodo a
// practicar se elige siguiendo las frecuencias del equilibrio resuelto.
import { SPOT_SCHEMA, validateSpot, type ActionEvent, type Seat, type StudySpot, type TimelineEvent } from "../spot/model.ts";
import { callRange, openRange } from "../spot/ranges.ts";
import { MENU_DEFAULT } from "../spot/menu.ts";
import { rakeProfile } from "../spot/from-history.ts";
import type { SolverScenario } from "../spot/scenario.ts";

export interface Template {
  id: string;
  label: string;
  opener: string;
  caller: string;
  open: number;
}
export const TEMPLATES: Template[] = [
  { id: "btn-bb", label: "BTN abre 2,5 bb · BB paga", opener: "BTN", caller: "BB", open: 2.5 },
  { id: "co-bb", label: "CO abre 3 bb · BB paga", opener: "CO", caller: "BB", open: 3 },
  { id: "co-btn", label: "CO abre 3 bb · BTN paga", opener: "CO", caller: "BTN", open: 3 },
  { id: "sb-bb", label: "SB abre 3 bb · BB paga", opener: "SB", caller: "BB", open: 3 },
  { id: "ep-bb", label: "UTG abre 3 bb · BB paga", opener: "UTG", caller: "BB", open: 3 },
];
const ORDER = ["UTG", "HJ", "CO", "BTN", "SB", "BB"];
const POSTFLOP = ["SB", "BB", "UTG", "HJ", "CO", "BTN"];

export function randomFlop(random: () => number = Math.random): string[] {
  const deck = "AKQJT98765432".split("").flatMap((r) => "shdc".split("").map((s) => r + s));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck.slice(0, 3);
}

/** Spot de contexto (preflop + flop) y escenario de solver para una plantilla. */
export function templateSpot(t: Template, flop: string[], charts: any[], stake: { bbCents: number } = { bbCents: 10 }) {
  const stack = 100;
  const seats: Seat[] = ORDER.map((p, k) => ({ id: p, seat: k + 1, position: p, isHero: false, startStack: stack, holeCards: [], revealedAt: null }));
  const events: TimelineEvent[] = [];
  const st: Record<string, number> = Object.fromEntries(ORDER.map((p) => [p, stack]));
  const street: Record<string, number> = Object.fromEntries(ORDER.map((p) => [p, 0]));
  let pot = 0,
    highest = 0;
  const act = (actor: string, action: ActionEvent["action"], to: number | null) => {
    const before = st[actor];
    const toCall = Math.max(0, highest - street[actor]);
    let add = 0;
    if (action === "post-sb") add = 0.5;
    else if (action === "post-bb") add = 1;
    else if (action === "call") add = toCall;
    else if (action === "raise" && to != null) add = to - street[actor];
    const minRaiseTo = highest * 2;
    const legal = toCall > 0 ? ["fold", "call", "raise"] : ["check", "bet"];
    const potBefore = pot;
    pot += add;
    st[actor] -= add;
    street[actor] += add;
    if (street[actor] > highest) highest = street[actor];
    events.push({
      kind: "action",
      i: events.length,
      street: "preflop",
      boardVisible: [],
      actor,
      action,
      amountAdded: add,
      raiseTo: action === "raise" ? to : null,
      toCall: action.startsWith("post") ? 0 : toCall,
      potBefore,
      potAfter: pot,
      stackBefore: before,
      stackAfter: st[actor],
      allIn: false,
      legalActions: action.startsWith("post") ? [] : legal,
      minRaiseTo: action === "raise" ? minRaiseTo : null,
      isDecision: !action.startsWith("post"),
      derived: ["plantilla de práctica"],
      sourceRef: { kind: "chart", ref: { template: t.id } },
    });
  };
  act("SB", "post-sb", null);
  act("BB", "post-bb", null);
  // Acción en orden preflop: folds hasta el abridor, open, folds, call del que paga.
  for (const p of ORDER) {
    if (p === t.opener) act(p, "raise", t.open);
    else if (p === t.caller) act(p, "call", null);
    else act(p, "fold", null);
  }
  events.push({ kind: "street", i: events.length, street: "flop", boardVisible: flop, newCards: flop, potAfter: pot });
  const oop = POSTFLOP.indexOf(t.opener) < POSTFLOP.indexOf(t.caller) ? t.opener : t.caller;
  const ip = oop === t.opener ? t.caller : t.opener;
  const context: StudySpot = {
    schema: SPOT_SCHEMA,
    id: `tpl:${t.id}:${flop.join("")}`,
    source: { kind: "generated", label: `Spot de práctica · ${t.label}`, id: t.id, detail: "Plantilla de 6 jugadores a 100 bb con rangos de las tablas de referencia" },
    format: { game: "NLHE", variant: "cash", stake: stake.bbCents === 2 ? "NL2" : "NL10", bbCents: stake.bbCents, tableSize: 6 },
    seats,
    heroId: null,
    heroCards: null,
    heroClass: null,
    buttonSeat: 4,
    blinds: { sb: 0.5, bb: 1 },
    bonus: 0,
    rake: rakeProfile(stake.bbCents),
    events,
    startStreet: "preflop",
    startPot: 0,
    missing: [],
    decisionIndex: null,
    warnings: [],
  };
  const issues = validateSpot(context);
  if (issues.length) throw Error("Plantilla incoherente: " + issues.map((x) => x.message).join("; "));
  const open = openRange(charts, t.opener);
  const call = callRange(charts, t.caller, t.opener, t.open);
  if (!open || !call) throw Error("No hay tablas para esta plantilla");
  const rangeOf = (id: string) => (id === t.opener ? open : call);
  const eff = Math.min(st[oop], st[ip]);
  const rake = context.rake;
  const scenario: SolverScenario = {
    schema: "pokerlab.scenario/2",
    input: {
      board: flop.join(" "),
      oop: rangeOf(oop).range,
      ip: rangeOf(ip).range,
      pot,
      stack: eff,
      ...MENU_DEFAULT,
      rakeRate: rake.rate ?? 0.1,
      rakeCap: rake.capBb ?? 1000,
      unit: stake.bbCents,
      bonus: 0,
      roundRake: true,
      addedLines: [],
      locked: [],
    },
    origin: { spotId: context.id, decisionIndex: events.length, streetStartIndex: events.length, rootStreet: "flop", oopId: oop, ipId: ip, oopPosition: oop, ipPosition: ip },
    heroRole: null,
    heroCombo: null,
    line: [],
    decisionStep: { kind: "check", amount: 0, code: "X" },
    ranges: { ok: true, potType: "SRP", opener: t.opener, caller: t.caller, oop: rangeOf(oop), ip: rangeOf(ip), notes: [] },
    assumptions: [
      `Rangos de llegada: ${oop} (OOP) = ${rangeOf(oop).source}; ${ip} (IP) = ${rangeOf(ip).source}. El call asume que una mano que paga un open mayor también paga uno menor.`,
      `Mesa de 6 a 100 bb; bote en el flop ${pot} bb y stack efectivo ${eff} bb, calculados desde las ciegas y el open.`,
      `Rake: ${rake.model}.`,
      "El nodo se elige siguiendo las frecuencias del equilibrio resuelto, así que la línea hasta tu decisión es la que juegan ambos rangos.",
    ],
    differences: [],
  };
  return { context, scenario };
}
