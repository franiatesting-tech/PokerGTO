// Solución del motor (run + ruta numérica) → StudySpot semántico.
// Cada índice de la ruta se traduce a «OOP bet 4,33 bb» o «Turn 7♣», con bote
// y stack antes/después. Si el spot procede de una mano importada, la
// cronología previa (preflop y calles anteriores) se antepone como contexto.
import { boardStreet, SPOT_SCHEMA, type ActionEvent, type Seat, type StudySpot, type TimelineEvent } from "./model.ts";
import { handClassOf, parseCards } from "./cards.ts";
import type { SolverScenario } from "./scenario.ts";
import { menuLabel } from "./menu.ts";

export interface EngineAction {
  label: string;
  kind: "fold" | "check" | "call" | "bet" | "raise" | "allin";
  amount: number;
}
export interface EngineNode {
  path: number[];
  board: string[];
  pot: number;
  player?: number;
  actions?: EngineAction[];
  combos?: any[];
  investments?: [number, number];
  chance?: boolean;
  cards?: { id: number; card: string }[];
  terminal?: boolean;
  opponent?: any;
}
export interface EngineRun {
  runId: string;
  input: any;
  requestedInput?: any;
  nodes: Record<string, EngineNode>;
  root: EngineNode;
  metrics: any;
  scenario?: SolverScenario;
  context?: StudySpot;
  [k: string]: any;
}

const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const key = (p: number[]) => JSON.stringify(p);

export interface PathStep {
  index: number;
  kind: "action" | "card";
  actor?: "OOP" | "IP";
  action?: EngineAction;
  card?: string;
  label: string;
}
/** Traduce la ruta numérica a pasos legibles usando los nodos ya explorados. */
export function semanticPath(run: EngineRun, path: number[]): PathStep[] {
  const steps: PathStep[] = [];
  for (let k = 0; k < path.length; k++) {
    const parent = run.nodes[key(path.slice(0, k))];
    const x = path[k];
    if (!parent) {
      steps.push({ index: x, kind: "action", label: `Paso ${x} (nodo sin caché)` });
      continue;
    }
    if (parent.chance) {
      const card = parent.cards?.find((c) => c.id === x)?.card || "??";
      steps.push({ index: x, kind: "card", card, label: `${boardStreet(parent.board.length + 1) === "turn" ? "Turn" : "River"} ${card}` });
    } else {
      const action = parent.actions?.[x];
      const actor = parent.player === 0 ? "OOP" : "IP";
      steps.push({ index: x, kind: "action", actor, action, label: `${actor} ${action?.label || "?"}` });
    }
  }
  return steps;
}

/** Busca la ruta numérica que reproduce una línea {kind, amount} desde un nodo. */
export function matchAction(
  node: EngineNode,
  step: { kind: string; amount: number },
  unit: number,
): number {
  const acts = node.actions || [];
  const chips = (x: number) => Math.round(x * unit);
  return acts.findIndex((a) =>
    step.kind === "bet" || step.kind === "raise" || step.kind === "allin"
      ? (a.kind === step.kind || (step.kind !== "allin" && a.kind === "allin")) &&
        chips(a.amount) === chips(step.amount)
      : a.kind === step.kind,
  );
}

export function spotFromRun(
  run: EngineRun,
  path: number[],
  opts: { heroCombo?: string[] | null; heroRole?: "OOP" | "IP" | null } = {},
): StudySpot {
  const sc = run.scenario;
  const ctx = run.context;
  const input = run.input;
  const board0 = parseCards(input.board);
  const oopId = sc?.origin.oopId || "OOP",
    ipId = sc?.origin.ipId || "IP";
  const idOf = (p: number) => (p === 0 ? oopId : ipId);
  const events: TimelineEvent[] = [];
  let seats: Seat[];
  let startPot = input.pot;
  const missing: string[] = [];
  const startStacks: Record<string, number> = {};
  if (ctx && sc) {
    // Contexto real hasta el inicio de la calle resuelta (sin el futuro).
    for (const e of ctx.events.slice(0, sc.origin.streetStartIndex)) events.push({ ...e } as TimelineEvent);
    const startSnap = ctx.events.slice(0, sc.origin.streetStartIndex);
    seats = ctx.seats.map((s) => ({
      ...s,
      role: s.id === oopId ? "OOP" : s.id === ipId ? "IP" : undefined,
      // Las cartas de rivales mostradas al final de la mano son futuro: ocultas.
      holeCards: s.isHero ? s.holeCards : [],
      revealedAt: s.isHero ? 0 : null,
    }));
    startPot = ctx.startPot;
    for (const s of seats) startStacks[s.id] = s.startStack as number;
    // Stacks al inicio de la calle resuelta: los del contexto.
    for (const e of startSnap) if (e.kind === "action" && e.stackAfter != null) startStacks[e.actor] = e.stackAfter;
  } else {
    seats = [
      { id: "OOP", seat: null, position: "OOP", isHero: opts.heroRole === "OOP", startStack: input.stack, holeCards: [], revealedAt: null, role: "OOP" },
      { id: "IP", seat: null, position: "IP", isHero: opts.heroRole === "IP", startStack: input.stack, holeCards: [], revealedAt: null, role: "IP" },
    ];
    startStacks.OOP = input.stack;
    startStacks.IP = input.stack;
    missing.push("previous-sequence");
    events.push({
      kind: "street",
      i: 0,
      street: boardStreet(board0.length),
      boardVisible: board0,
      newCards: board0,
      potAfter: input.pot,
      derived: ["inicio del spot manual"],
    });
  }
  // Marca del inicio del árbol (no cambia el estado).
  const treeStart = events.length;
  events.push({
    kind: "note",
    i: treeStart,
    street: boardStreet(board0.length),
    boardVisible: board0,
    potAfter: input.pot,
    text: run.metrics?.iterations ? "Inicio del árbol resuelto" : "Inicio del árbol (aún sin calcular)",
  });
  let board = board0;
  let streetBets: Record<string, number> = { [oopId]: 0, [ipId]: 0 };
  const invested: Record<string, number> = { [oopId]: 0, [ipId]: 0 };
  let pot = input.pot;
  const mismatches: string[] = [];
  for (let k = 0; k < path.length; k++) {
    const parent = run.nodes[key(path.slice(0, k))];
    const child = run.nodes[key(path.slice(0, k + 1))];
    const x = path[k];
    const i = events.length;
    if (!parent) break;
    if (parent.chance) {
      const card = parent.cards?.find((c) => c.id === x)?.card;
      if (!card) break;
      board = [...board, card];
      streetBets = { [oopId]: 0, [ipId]: 0 };
      events.push({
        kind: "street",
        i,
        street: boardStreet(board.length),
        boardVisible: board,
        newCards: [card],
        potAfter: r6(pot),
        sourceRef: { kind: "solver-path", ref: { path: path.slice(0, k + 1) } },
      });
      continue;
    }
    const a = parent.actions?.[x];
    if (!a) break;
    const player = parent.player as number;
    const actor = idOf(player);
    const opp = idOf(player ^ 1);
    const toCall = r6(Math.max(0, streetBets[opp] - streetBets[actor]));
    let added = 0;
    if (a.kind === "call") added = toCall;
    else if (a.kind === "bet" || a.kind === "raise" || a.kind === "allin") added = r6(a.amount - streetBets[actor]);
    if (child?.investments && parent.investments) {
      // Contraste con el motor: la inversión acumulada del hijo manda.
      const diff = r6(child.investments[player] - parent.investments[player]);
      if (Math.abs(diff - added) > 1e-6) {
        mismatches.push(`Paso ${k + 1}: aporte calculado ${added} ≠ motor ${diff}`);
        added = diff;
      }
    }
    const stackBefore = r6(startStacks[actor] - invested[actor]);
    const sbPair: [number, number] = [streetBets[oopId] || 0, streetBets[ipId] || 0];
    const ev: ActionEvent = {
      label: menuLabel(a, parent.pot, player, sbPair),
      kind: "action",
      i,
      street: boardStreet(board.length),
      boardVisible: board,
      actor,
      action: a.kind === "allin" ? (toCall > 0 || streetBets[opp] > 0 ? "raise" : "bet") : (a.kind as any),
      amountAdded: added,
      raiseTo: ["bet", "raise", "allin"].includes(a.kind) ? a.amount : null,
      toCall,
      potBefore: r6(pot),
      potAfter: r6(pot + added),
      stackBefore,
      stackAfter: r6(stackBefore - added),
      allIn: a.kind === "allin",
      legalActions: (parent.actions || []).map((y) => (y.kind === "allin" ? (toCall > 0 ? "raise" : "bet") : y.kind)),
      isDecision: true,
      derived: ["semántica de la ruta del motor"],
      sourceRef: { kind: "solver-path", ref: { path: path.slice(0, k + 1), actionIndex: x, label: a.label } },
    };
    events.push(ev);
    pot = r6(pot + added);
    invested[actor] = r6(invested[actor] + added);
    streetBets[actor] = r6(streetBets[actor] + added);
  }
  const node = run.nodes[key(path)];
  const heroRole = opts.heroRole ?? sc?.heroRole ?? null;
  const heroId = heroRole ? (heroRole === "OOP" ? oopId : ipId) : null;
  const heroCards = opts.heroCombo ?? (heroRole && sc?.heroRole === heroRole ? sc.heroCombo : null) ?? null;
  for (const s of seats) {
    s.isHero = s.id === heroId;
    if (s.isHero) {
      s.holeCards = heroCards || [];
      s.revealedAt = 0;
    }
  }
  // Sin solución todavía: la primera decisión es de OOP en la raíz.
  const preview = !node && path.length === 0;
  const decision = (node && !node.chance && !node.terminal) || preview ? events.length : null;
  // El índice de decisión apunta a un evento futuro: añadimos un marcador
  // «pendiente» que no altera el estado y lleva las acciones legales del nodo.
  if (decision !== null && (node?.actions || preview)) {
    const player = preview ? 0 : (node!.player as number);
    const actor = idOf(player),
      opp = idOf(player ^ 1);
    const toCall = r6(Math.max(0, streetBets[opp] - streetBets[actor]));
    events.push({
      kind: "action",
      i: decision,
      street: boardStreet(board.length),
      boardVisible: board,
      actor,
      action: "pending",
      amountAdded: null,
      raiseTo: null,
      toCall,
      potBefore: r6(pot),
      potAfter: r6(pot),
      stackBefore: r6(startStacks[actor] - invested[actor]),
      stackAfter: null,
      allIn: false,
      legalActions: preview ? ["check", "bet"] : node!.actions!.map((y) => y.kind),
      isDecision: true,
      derived: preview ? ["pending", "sin calcular"] : ["pending"],
    });
  }
  return {
    schema: SPOT_SCHEMA,
    id: "solve:" + run.runId + ":" + key(path),
    source: {
      kind: "solve",
      label: ctx ? "Solve condicionado · desde mano importada" : "Solve condicionado · spot manual",
      id: run.runId,
      extractedAt: run.created,
      engine: run.engine,
      derivedFrom: ctx
        ? { kind: "hand-history", id: ctx.source.id, label: ctx.source.label, decisionIndex: sc?.origin.decisionIndex }
        : { kind: "manual", label: "Parámetros introducidos en el editor" },
    },
    format: {
      game: "NLHE",
      variant: "cash",
      site: ctx?.format.site,
      stake: ctx?.format.stake || (input.rakeRate === 0 ? "Sin rake" : input.unit === 2 ? "NL2" : input.unit === 10 ? "NL10" : "Personalizado"),
      bbCents: ctx?.format.bbCents ?? input.unit ?? null,
      tableSize: ctx?.format.tableSize ?? 2,
    },
    seats,
    heroId,
    heroCards,
    heroClass: heroCards ? handClassOf(heroCards) : null,
    buttonSeat: ctx?.buttonSeat ?? null,
    blinds: ctx?.blinds ?? { sb: null, bb: 1 },
    bonus: input.bonus || 0,
    rake: {
      rate: input.rakeRate,
      capBb: input.rakeCap,
      model: ctx?.rake.model || (input.rakeRate ? `${input.rakeRate * 100} % · cap ${input.rakeCap} bb` : "Sin rake"),
      verified: false,
      note: "Rake del juego resuelto; calibrado sobre el historial, no tarifa oficial verificada.",
    },
    events,
    startStreet: ctx ? "preflop" : boardStreet(board0.length),
    startPot,
    missing,
    declared: run.declared,
    decisionIndex: decision,
    warnings: [
      ...(run.memoryFailures?.length
        ? ["Árbol adaptado al límite de memoria: tamaños distintos de los solicitados."]
        : []),
      ...mismatches,
    ],
  };
}
