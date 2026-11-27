// Decisión de una mano importada → escenario de solver HU postflop con la lista
// exacta de supuestos y diferencias. Nunca se presenta como el análisis GTO de
// la mano: los rangos de llegada son hipótesis editables.
import { expandRange } from "../solver.js";
import { MENU_DEFAULT, pseudoHarmonic, MENU_SIZES } from "./menu.ts";
import { handClassOf } from "./cards.ts";
import {
  classifyDecision,
  postflopRoles,
  snapshotAt,
  STREET_LABEL,
  type ActionEvent,
  type StudySpot,
} from "./model.ts";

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
  player: "OOP" | "IP";
  kind: "fold" | "check" | "call" | "bet" | "raise" | "allin";
  /** bb totales de la calle tras bet/raise/all-in (como el motor). */
  amount: number;
  code: string;
  /** Fracción del bote con la convención del motor (apuesta: /bote; raise: /bote tras igualar). */
  frac?: number | null;
  /** Opción del menú a la que se traduce con el menú completo (antes de resolver). */
  menuGuess?: string;
}
export interface Difference {
  field: string;
  real: string;
  scenario: string;
  status: "igual" | "aproximado" | "supuesto" | "no modelado";
}
export interface SolverScenario {
  schema: "pokerlab.scenario/1";
  input: SolverInput;
  origin: {
    spotId: string;
    handId?: string;
    decisionIndex: number;
    streetStartIndex: number;
    oopId: string;
    ipId: string;
    oopPosition: string;
    ipPosition: string;
  };
  heroRole: "OOP" | "IP" | null;
  heroCombo: string[] | null;
  /** Acciones de la calle hasta la decisión, para llegar al nodo tras resolver. */
  line: LineStep[];
  /** La acción que se tomó realmente en la decisión (también añadida al árbol). */
  decisionStep: LineStep;
  assumptions: string[];
  differences: Difference[];
}

export const DEFAULT_RANGES = {
  oop: "KK,QQ,99,AKs,AJs,ATs",
  ip: "KQs,KJs,QJs,JJ,TT",
};

const fmt = (n: number) =>
  new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 }).format(n);

function containsCombo(range: string, combo: string[], board: string[]) {
  try {
    const key = combo.slice().sort().join("");
    return expandRange(range, board).some(
      (c: any) => c.cards.slice().sort().join("") === key && c.weight > 0,
    );
  } catch {
    return false;
  }
}

export function scenarioFromHistory(
  spot: StudySpot,
  decisionIndex: number,
  opts: {
    oop?: string;
    ip?: string;
    betSizes?: string;
    raiseSizes?: string;
  } = {},
): SolverScenario {
  const cov = classifyDecision(spot, decisionIndex);
  if (cov.status !== "proxy")
    throw Error(
      "Esta decisión no se puede trasladar al motor HU postflop: " +
        cov.reasons.join(" "),
    );
  const snap = snapshotAt(spot, decisionIndex);
  const decision = snap.next as ActionEvent;
  const streetEvent = [...spot.events]
    .slice(0, decisionIndex)
    .reverse()
    .find((e) => e.kind === "street")!;
  const startIdx = streetEvent.i + 1; // estado al inicio de la calle
  const start = snapshotAt(spot, startIdx);
  const [a, b] = start.active;
  const { oop, ip } = postflopRoles(spot, a, b);
  const unit = spot.format.bbCents || 10;
  const chips = (x: number) => Math.round(x * unit);
  const eff = Math.min(
    start.stacks[oop] as number,
    start.stacks[ip] as number,
  );
  const pos = (id: string) => spot.seats.find((s) => s.id === id)?.position || "?";
  const heroRole =
    spot.heroId === oop ? "OOP" : spot.heroId === ip ? "IP" : null;
  // Línea histórica dentro de la calle, codificada para el árbol del motor.
  const line: LineStep[] = [];
  const contrib: Record<string, number> = { [oop]: 0, [ip]: 0 };
  // Se recorre también la decisión: su paso se separa al final (decisionStep).
  for (const e of spot.events.slice(startIdx, decisionIndex + 1)) {
    if (e.kind !== "action") continue;
    const player = e.actor === oop ? "OOP" : "IP";
    const other = e.actor === oop ? ip : oop;
    const before = { me: contrib[e.actor], opp: contrib[other], pot: e.potBefore as number };
    contrib[e.actor] += e.amountAdded || 0;
    const total = contrib[e.actor];
    let kind: LineStep["kind"] =
      e.action === "fold"
        ? "fold"
        : e.action === "check"
        ? "check"
        : e.action === "call"
          ? "call"
          : e.action === "bet"
            ? "bet"
            : "raise";
    if (e.derived?.includes("raise-vs-allin")) kind = "call";
    // Una apuesta que alcanza el stack efectivo es all-in en el árbol HU.
    if ((kind === "bet" || kind === "raise") && chips(total) >= chips(eff)) kind = "allin";
    const amount = kind === "bet" || kind === "raise" ? total : kind === "allin" ? eff : 0;
    const code =
      kind === "fold"
        ? "F"
        : kind === "check"
        ? "X"
        : kind === "call"
          ? "C"
          : (kind === "bet" ? "B" : kind === "raise" ? "R" : "A") + chips(amount);
    // Fracción del bote con la convención del motor.
    let frac: number | null = null;
    if (kind === "bet" || kind === "raise" || kind === "allin") {
      const toCall = Math.max(0, before.opp - before.me);
      frac = before.opp > before.me ? (total - before.opp) / (before.pot + toCall) : (total - before.me) / before.pot;
    }
    const sizes = MENU_SIZES.filter((m) => m.frac != null);
    const guess =
      kind === "allin"
        ? "All-in"
        : frac != null
          ? (() => {
              const f = pseudoHarmonic(frac, sizes.map((m) => m.frac as number));
              const m = sizes.find((x) => x.frac === f)!;
              return kind === "raise" ? m.raise : m.bet;
            })()
          : kind === "fold"
            ? "No ir"
            : kind === "check"
              ? "Pasar"
              : "Igualar";
    line.push({ player, kind, amount, code, frac, menuGuess: guess });
  }
  const decisionStep = line.pop()!;
  // Menú de PokerLab: el árbol solo contiene sus tamaños. La línea histórica se
  // traduce al menú tras resolver (mapeo pseudo-armónico), no se añade.
  const addedLines: string[][] = [];
  const board = snap.board;
  let oopRange = opts.oop || DEFAULT_RANGES.oop,
    ipRange = opts.ip || DEFAULT_RANGES.ip;
  const assumptions: string[] = [];
  if (spot.heroCards && heroRole) {
    const r = heroRole === "OOP" ? oopRange : ipRange;
    if (!containsCombo(r, spot.heroCards, board)) {
      const combo = spot.heroCards.join("");
      if (heroRole === "OOP") oopRange = r + "," + combo;
      else ipRange = r + "," + combo;
      assumptions.push(
        `Se añadió tu combo exacto ${combo} (${handClassOf(spot.heroCards)}) con peso 1 al rango ${heroRole} para poder leer su EV.`,
      );
    }
  }
  const streetName = STREET_LABEL[snap.street];
  const rake = spot.rake;
  const input: SolverInput = {
    board: board.join(" "),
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
    addedLines,
    locked: [],
  };
  assumptions.unshift(
    `Rangos de llegada SUPUESTOS: OOP (${pos(oop)}) «${opts.oop || DEFAULT_RANGES.oop}» e IP (${pos(ip)}) «${opts.ip || DEFAULT_RANGES.ip}». No se han reconstruido a partir de la secuencia observada.`,
    `El árbol empieza al inicio del ${streetName.toLowerCase()}: bote ${fmt(input.pot)} bb y stack efectivo ${fmt(eff)} bb. Las calles anteriores solo constan en la cronología; no condicionan los rangos.`,
    line.length
      ? `Línea histórica del ${streetName.toLowerCase()} traducida al menú: ${line.map((l) => `${l.player} ${l.kind}${l.frac != null ? ` ${fmt(l.amount)} bb (${fmt(l.frac * 100)} % del bote) → ${l.menuGuess}` : ""}`).join(" · ")}. Los tamaños reales fuera del menú se representan con la opción más próxima (mapeo pseudo-armónico).`
      : `Tu decisión es la primera acción del ${streetName.toLowerCase()}: corresponde a la raíz del árbol${heroRole === "IP" ? " tras el pase de OOP" : ""}.`,
    `Rake: ${rake.model}. ${rake.note}`,
    spot.bonus
      ? `Bonus conocido de ${fmt(spot.bonus)} bb incluido en el bote y excluido de la base de rake.`
      : "Sin bonus conocido en esta mano.",
    `Decisiones limitadas al menú de PokerLab: no ir, pasar, igualar, 1/3, 2/3, bote, overbet 120 % y all-in (apuestas: ${input.betSizes}; raises: ${input.raiseSizes || "ninguno"}). Si no cabe en memoria se quitan opciones del menú, nunca se añaden otras.`,
    ["bet", "raise", "allin"].includes(decisionStep.kind)
      ? `Acción tomada: ${decisionStep.kind} ${fmt(decisionStep.amount)} bb${decisionStep.frac != null ? ` (${fmt(decisionStep.frac * 100)} % del bote)` : ""} → se compara como «${decisionStep.menuGuess}».`
      : `La acción tomada (${decisionStep.menuGuess}) existe en cualquier árbol.`,
  );
  if (start.active.length === 2 && (start.stacks[oop] as number) !== (start.stacks[ip] as number))
    assumptions.push(
      `Stacks desiguales (${fmt(start.stacks[oop] as number)} / ${fmt(start.stacks[ip] as number)} bb): en heads-up solo cuenta el efectivo, ${fmt(eff)} bb.`,
    );
  const differences: Difference[] = [
    { field: "Board", real: board.join(" "), scenario: input.board, status: "igual" },
    {
      field: `Bote al inicio del ${streetName.toLowerCase()}`,
      real: fmt(start.pot as number) + " bb",
      scenario: fmt(input.pot) + " bb",
      status: "igual",
    },
    {
      field: "Stack efectivo",
      real: fmt(eff) + " bb",
      scenario: fmt(eff) + " bb",
      status: "igual",
    },
    {
      field: "Jugadores",
      real: `${pos(oop)} vs ${pos(ip)} (HU desde ${streetName.toLowerCase()})`,
      scenario: "OOP vs IP",
      status: "igual",
    },
    {
      field: "Rangos de llegada",
      real: "Desconocidos (condicionados por toda la secuencia)",
      scenario: "Hipótesis editable",
      status: "supuesto",
    },
    {
      field: "Calles anteriores",
      real: snap.street === "flop" ? "Preflop observado" : "Preflop y calles previas observadas",
      scenario: "Fuera del árbol",
      status: "no modelado",
    },
    {
      field: "Línea de la calle",
      real: line.length ? line.map((l) => `${l.player} ${l.kind}${l.frac != null ? " " + fmt(l.amount) + " bb" : ""}`).join(" · ") : "Sin acciones previas",
      scenario: line.length ? line.map((l) => l.menuGuess).join(" · ") : "Raíz",
      status: line.some((l) => l.frac != null && !MENU_SIZES.some((m) => m.frac != null && Math.abs((m.frac as number) - (l.frac as number)) < 0.02)) ? "aproximado" : "igual",
    },
    {
      field: "Acción tomada en la mano",
      real: decision.action + (decision.raiseTo ? " " + fmt(decision.raiseTo) + " bb" : ""),
      scenario: decisionStep.menuGuess || decisionStep.kind,
      status:
        decisionStep.frac != null && !MENU_SIZES.some((m) => m.frac != null && Math.abs((m.frac as number) - (decisionStep.frac as number)) < 0.02) && decisionStep.kind !== "allin"
          ? "aproximado"
          : "igual",
    },
    {
      field: "Rake",
      real: "Regla de Winamax no verificada",
      scenario: rake.model,
      status: "aproximado",
    },
  ];
  return {
    schema: "pokerlab.scenario/1",
    input,
    origin: {
      spotId: spot.id,
      handId: spot.source.id,
      decisionIndex,
      streetStartIndex: startIdx,
      oopId: oop,
      ipId: ip,
      oopPosition: pos(oop),
      ipPosition: pos(ip),
    },
    heroRole,
    heroCombo: spot.heroCards,
    line,
    decisionStep,
    assumptions,
    differences,
  };
}
