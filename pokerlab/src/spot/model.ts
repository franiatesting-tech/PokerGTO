// Modelo único de spot y cronología, compartido por historial, solver y práctica.
// Tipado, serializable (JSON puro) y versionado. Todas las cantidades en bb.
// Regla central: un snapshot solo contiene información disponible ANTES del
// evento que señala; nunca cartas futuras ni resultados.
import { duplicates, handClassOf, isCard } from "./cards.ts";

export const SPOT_SCHEMA = "pokerlab.spot/1" as const;
export type Street = "preflop" | "flop" | "turn" | "river";
export const STREETS: Street[] = ["preflop", "flop", "turn", "river"];
export const LEGAL_LABEL: Record<string, string> = { fold: "no ir", check: "pasar", call: "igualar", bet: "apostar", raise: "subir", allin: "all-in" };
export const STREET_LABEL: Record<Street, string> = {
  preflop: "Preflop",
  flop: "Flop",
  turn: "Turn",
  river: "River",
};
export const boardStreet = (n: number): Street =>
  n >= 5 ? "river" : n === 4 ? "turn" : n === 3 ? "flop" : "preflop";

export type SourceKind =
  | "hand-history"
  | "manual"
  | "preflop-chart"
  | "solve"
  | "generated";
export const SOURCE_LABEL: Record<SourceKind, string> = {
  "hand-history": "Mano importada",
  manual: "Supuesto manual",
  "preflop-chart": "Tabla de referencia",
  solve: "Solve condicionado",
  generated: "Generado",
};

export interface Provenance {
  kind: SourceKind;
  label: string;
  id?: string;
  extractedAt?: string;
  parserVersion?: string;
  engine?: string;
  detail?: string;
  /** Spot del que se derivó (p. ej. un solve creado desde una mano importada). */
  derivedFrom?: { kind: SourceKind; id?: string; label: string; decisionIndex?: number | null };
}

export type ActionKind =
  | "post-sb"
  | "post-bb"
  | "post-ante"
  | "fold"
  | "check"
  | "call"
  | "bet"
  | "raise"
  /** Decisión pendiente en el nodo actual del solver: aún no ha ocurrido. */
  | "pending";
export const ACTION_LABEL: Record<ActionKind, string> = {
  "post-sb": "Ciega pequeña",
  "post-bb": "Ciega grande",
  "post-ante": "Ante",
  fold: "No ir",
  check: "Pasar",
  call: "Igualar",
  bet: "Apostar",
  raise: "Subir",
  pending: "Decisión pendiente",
};

export interface Seat {
  id: string;
  seat: number | null;
  position: string;
  isHero: boolean;
  /** Stack al inicio de la cronología, en bb (null = desconocido). */
  startStack: number | null;
  /** Cartas privadas conocidas por la fuente. Solo se muestran desde `revealedAt`. */
  holeCards: string[];
  /** Índice de evento desde el que son visibles (0 = desde el inicio; null = nunca). */
  revealedAt: number | null;
  role?: "OOP" | "IP";
}

interface EventBase {
  i: number;
  street: Street;
  boardVisible: string[];
  /** Bote total en el centro tras el evento (incluye bonus y apuestas de la calle). */
  potAfter: number | null;
  /** Campos calculados en vez de leídos literalmente de la fuente. */
  derived?: string[];
  sourceRef?: { kind: "hh-line" | "solver-path" | "chart" | "declared"; ref: unknown };
}
export interface ActionEvent extends EventBase {
  kind: "action";
  actor: string;
  action: ActionKind;
  /** Fichas añadidas con esta acción (incremental). */
  amountAdded: number | null;
  /** Apuesta total de la calle tras bet/raise (null en otras acciones). */
  raiseTo: number | null;
  toCall: number | null;
  potBefore: number | null;
  stackBefore: number | null;
  stackAfter: number | null;
  allIn: boolean;
  legalActions: string[];
  minRaiseTo?: number | null;
  /** Acción voluntaria (no ciegas). */
  isDecision: boolean;
  /** Etiqueta del menú (solo en rutas del solver). */
  label?: string;
}
export interface StreetEvent extends EventBase {
  kind: "street";
  newCards: string[];
}
export interface OtherEvent extends EventBase {
  kind: "return" | "show" | "collect" | "note";
  actor?: string;
  amount?: number;
  cards?: string[];
  text?: string;
}
export type TimelineEvent = ActionEvent | StreetEvent | OtherEvent;

export type SupportStatus =
  | "validated"
  | "proxy"
  | "reference"
  | "insufficient"
  | "unsupported";
export const SUPPORT_LABEL: Record<SupportStatus, string> = {
  validated: "Diagnóstico validado",
  proxy: "Proxy con supuestos",
  reference: "Solo tabla de referencia",
  insufficient: "Datos insuficientes",
  unsupported: "No soportado por el motor HU",
};

export interface StudySpot {
  schema: typeof SPOT_SCHEMA;
  id: string;
  source: Provenance;
  format: {
    game: "NLHE";
    variant: "cash";
    site?: string;
    stake?: string;
    bbCents: number | null;
    tableSize: number | null;
  };
  seats: Seat[];
  heroId: string | null;
  /** Dos cartas concretas del héroe, o null si solo hay rango/clase. */
  heroCards: string[] | null;
  heroClass: string | null;
  /** Aclaración cuando el combo es un ejemplo válido de una clase. */
  heroComboNote?: string;
  buttonSeat: number | null;
  blinds: { sb: number | null; bb: number };
  bonus: number;
  rake: {
    rate: number | null;
    capBb: number | null;
    model: string;
    verified: boolean;
    note: string;
  };
  events: TimelineEvent[];
  startStreet: Street;
  /** Bote antes del primer evento (p. ej. bote al inicio del flop en un spot manual). */
  startPot: number;
  /** Información ausente declarada explícitamente. */
  missing: string[];
  /** Contexto previo declarado por el usuario (no verificado). */
  declared?: { text: string; at: string };
  decisionIndex: number | null;
  warnings: string[];
}

export interface Snapshot {
  index: number;
  street: Street;
  board: string[];
  pot: number | null;
  streetBets: Record<string, number>;
  stacks: Record<string, number | null>;
  folded: string[];
  active: string[];
  allIn: string[];
  next: TimelineEvent | null;
  last: TimelineEvent | null;
  actor: string | null;
  toCall: number | null;
  potOdds: number | null;
  effectiveStack: number | null;
  spr: number | null;
  legalActions: string[];
  visibleCards: Record<string, string[]>;
  heroCards: string[] | null;
  isHeroDecision: boolean;
}

const r6 = (x: number) => Math.round(x * 1e6) / 1e6;

/** Estado antes de `events[index]` (index = nº de eventos ya ocurridos). */
export function snapshotAt(spot: StudySpot, index: number): Snapshot {
  const n = Math.max(0, Math.min(index, spot.events.length));
  const applied = spot.events.slice(0, n);
  let board: string[] = [];
  let street: Street = spot.startStreet;
  let pot: number | null = spot.startPot;
  const stacks: Record<string, number | null> = {};
  for (const s of spot.seats) stacks[s.id] = s.startStack;
  let streetBets: Record<string, number> = {};
  const folded = new Set<string>(),
    allIn = new Set<string>();
  for (const e of applied) {
    if (e.kind === "street") {
      board = e.boardVisible;
      street = e.street;
      streetBets = {};
    } else if (e.kind === "action") {
      if (e.action === "fold") folded.add(e.actor);
      if (e.allIn) allIn.add(e.actor);
      if (e.amountAdded != null && e.amountAdded > 0)
        streetBets[e.actor] = r6((streetBets[e.actor] || 0) + e.amountAdded);
      if (e.stackAfter != null) stacks[e.actor] = e.stackAfter;
    } else if (e.kind === "return" && e.actor) {
      streetBets[e.actor] = r6((streetBets[e.actor] || 0) - (e.amount || 0));
      if (stacks[e.actor] != null)
        stacks[e.actor] = r6((stacks[e.actor] as number) + (e.amount || 0));
    }
    if (e.potAfter !== undefined) pot = e.potAfter;
  }
  const next = spot.events[n] || null;
  const last = n ? spot.events[n - 1] : null;
  const active = spot.seats.map((s) => s.id).filter((id) => !folded.has(id));
  const actor = next?.kind === "action" ? next.actor : null;
  const toCall = next?.kind === "action" ? next.toCall : null;
  const potOdds =
    toCall != null && toCall > 0 && pot != null ? toCall / (pot + toCall) : null;
  let effectiveStack: number | null = null;
  const focus = actor || spot.heroId;
  if (focus && stacks[focus] != null) {
    // Stack efectivo = lo máximo que el actor puede arriesgar contra el mayor
    // stack rival activo (cuenta lo ya apostado en esta calle).
    const own = (stacks[focus] as number) + (streetBets[focus] || 0);
    const rivals = active
      .filter((id) => id !== focus && stacks[id] != null)
      .map((id) => (stacks[id] as number) + (streetBets[id] || 0));
    if (rivals.length) effectiveStack = r6(Math.min(own, Math.max(...rivals)));
  }
  const spr =
    effectiveStack != null && pot ? r6(effectiveStack / pot) : null;
  const visibleCards: Record<string, string[]> = {};
  for (const s of spot.seats)
    if (s.revealedAt != null && s.revealedAt <= n && s.holeCards.length)
      visibleCards[s.id] = s.holeCards;
  return {
    index: n,
    street,
    board,
    pot,
    streetBets,
    stacks,
    folded: [...folded],
    active,
    allIn: [...allIn],
    next,
    last,
    actor,
    toCall,
    potOdds,
    effectiveStack,
    spr,
    legalActions: next?.kind === "action" ? next.legalActions : [],
    visibleCards,
    heroCards: spot.heroCards,
    isHeroDecision:
      next?.kind === "action" && next.isDecision && next.actor === spot.heroId,
  };
}

/** Índices de eventos que son decisiones voluntarias del héroe. */
export const heroDecisionIndexes = (spot: StudySpot) =>
  spot.events
    .filter(
      (e) => e.kind === "action" && e.isDecision && e.actor === spot.heroId,
    )
    .map((e) => e.i);

// ---------------------------------------------------------------------------
// Invariantes
// ---------------------------------------------------------------------------
export interface Issue {
  code: string;
  message: string;
  at?: number;
}
export function validateSpot(spot: StudySpot): Issue[] {
  const issues: Issue[] = [];
  const eps = 1e-6;
  if (spot.schema !== SPOT_SCHEMA)
    issues.push({ code: "schema", message: "Versión de esquema desconocida" });
  // Héroe existe si se muestran sus cartas.
  if (spot.heroCards && !spot.seats.some((s) => s.id === spot.heroId))
    issues.push({ code: "hero-missing", message: "Cartas de héroe sin asiento de héroe" });
  if (spot.heroCards && (spot.heroCards.length !== 2 || !spot.heroCards.every(isCard)))
    issues.push({ code: "hero-cards", message: "El héroe debe tener dos cartas válidas" });
  if (spot.heroCards && spot.heroClass && handClassOf(spot.heroCards) !== spot.heroClass)
    issues.push({ code: "hero-class", message: "La clase no corresponde al combo" });
  // Cartas únicas: héroe + board final + cartas mostradas.
  const finalBoard =
    [...spot.events].reverse().find((e) => e.boardVisible?.length)?.boardVisible || [];
  const known = [
    ...(spot.heroCards || []),
    ...finalBoard,
    ...spot.seats.filter((s) => !s.isHero).flatMap((s) => s.holeCards),
  ];
  const dup = duplicates(known);
  if (dup.length)
    issues.push({ code: "duplicate-card", message: "Cartas repetidas: " + dup.join(" ") });
  let board: string[] = [];
  let pot: number | null = spot.startPot;
  const contrib: Record<string, number> = {};
  let prev = -1;
  for (const e of spot.events) {
    if (e.i !== prev + 1)
      issues.push({ code: "order", message: "Índices de evento no consecutivos", at: e.i });
    prev = e.i;
    // Sin fuga del futuro: el board visible solo crece en eventos de calle.
    if (e.kind === "street") {
      if (
        e.boardVisible.length <= board.length ||
        board.some((c, k) => e.boardVisible[k] !== c)
      )
        issues.push({ code: "board", message: "El board no crece de forma coherente", at: e.i });
      if (boardStreet(e.boardVisible.length) !== e.street)
        issues.push({ code: "board-street", message: "Calle y board no coinciden", at: e.i });
      board = e.boardVisible;
    } else if (e.boardVisible.join() !== board.join()) {
      issues.push({ code: "future-board", message: "Evento con board distinto del revelado", at: e.i });
    }
    if (e.kind === "action" && e.action === "pending") continue;
    if (e.kind === "action") {
      if (e.potBefore != null && pot != null && Math.abs(e.potBefore - pot) > eps)
        issues.push({ code: "pot-before", message: `Bote antes ${e.potBefore} ≠ ${pot}`, at: e.i });
      if (e.amountAdded != null) {
        if (e.amountAdded < -eps)
          issues.push({ code: "negative-amount", message: "Cantidad negativa", at: e.i });
        contrib[e.actor] = (contrib[e.actor] || 0) + e.amountAdded;
        if (pot != null) pot = pot + e.amountAdded;
      } else pot = null;
      if (e.potAfter != null && pot != null && Math.abs(e.potAfter - pot) > eps)
        issues.push({ code: "pot-after", message: `Bote después ${e.potAfter} ≠ ${pot}`, at: e.i });
      if (e.stackAfter != null && e.stackAfter < -eps)
        issues.push({ code: "negative-stack", message: "Stack negativo", at: e.i });
      if (
        e.stackBefore != null &&
        e.stackAfter != null &&
        e.amountAdded != null &&
        Math.abs(e.stackBefore - e.amountAdded - e.stackAfter) > eps
      )
        issues.push({ code: "stack-flow", message: "Stack antes − aporte ≠ stack después", at: e.i });
      if (e.isDecision && e.legalActions.length && !e.derived?.includes("raise-vs-allin")) {
        const kind = e.action === "raise" ? "raise" : e.action === "bet" ? "bet" : e.action;
        if (!e.legalActions.includes(kind))
          issues.push({ code: "illegal", message: `${e.action} no legal (${e.legalActions.join("/")})`, at: e.i });
      }
      if (e.action === "check" && (e.toCall || 0) > eps)
        issues.push({ code: "check-facing-bet", message: "Check con apuesta pendiente", at: e.i });
      if (e.action === "call" && e.toCall != null && e.amountAdded != null && e.amountAdded - e.toCall > eps)
        issues.push({ code: "overcall", message: "Call mayor que la cantidad pendiente", at: e.i });
      if (
        e.action === "raise" &&
        !e.allIn &&
        e.minRaiseTo != null &&
        e.raiseTo != null &&
        e.raiseTo + eps < e.minRaiseTo
      )
        issues.push({ code: "min-raise", message: "Raise por debajo del mínimo sin all-in", at: e.i });
    } else if (e.kind === "return") {
      if (pot != null) pot = pot - (e.amount || 0);
      if (e.actor) contrib[e.actor] = (contrib[e.actor] || 0) - (e.amount || 0);
    } else if (e.kind === "collect") {
      if (pot != null) pot = pot - (e.amount || 0);
    }
    if (e.kind !== "action" && e.potAfter != null && pot != null && e.kind !== "collect" && Math.abs(e.potAfter - pot) > eps)
      issues.push({ code: "pot-flow", message: "Bote incoherente tras " + e.kind, at: e.i });
  }
  for (const s of spot.seats) {
    if (s.revealedAt != null && !s.isHero && s.holeCards.length) {
      const show = spot.events.find(
        (e) => e.kind === "show" && e.actor === s.id,
      );
      if (!show || show.i + 1 !== s.revealedAt)
        issues.push({ code: "reveal", message: `Cartas de ${s.position} visibles sin showdown` });
    }
  }
  return issues;
}

// ---------------------------------------------------------------------------
// Clasificación de soporte de una decisión para el motor HU postflop
// ---------------------------------------------------------------------------
export interface Coverage {
  status: SupportStatus;
  reasons: string[];
}
export function classifyDecision(spot: StudySpot, index: number): Coverage {
  const s = snapshotAt(spot, index);
  const reasons: string[] = [];
  if (!s.next || s.next.kind !== "action" || !s.next.isDecision)
    return { status: "insufficient", reasons: ["No es un punto de decisión"] };
  if (s.street === "preflop") {
    reasons.push(
      "Preflop: no hay solver preflop multijugador; solo se puede consultar la tabla de referencia.",
    );
    return { status: "reference", reasons };
  }
  if (s.active.length > 2) {
    reasons.push(
      `${s.active.length} jugadores activos: el motor solo resuelve heads-up postflop.`,
    );
    return { status: "unsupported", reasons };
  }
  // El árbol empieza al inicio de la calle: si entonces había más de dos
  // jugadores, la línea de la calle es multiway aunque ahora queden dos.
  const streetStart = [...spot.events.slice(0, index)].reverse().find((e) => e.kind === "street");
  if (streetStart) {
    const atStart = snapshotAt(spot, streetStart.i + 1);
    if (atStart.active.length > 2) {
      reasons.push(
        `El ${STREET_LABEL[s.street].toLowerCase()} empezó con ${atStart.active.length} jugadores: la línea de la calle es multiway.`,
      );
      return { status: "unsupported", reasons };
    }
  }
  const others = s.active.filter((id) => id !== s.actor);
  if (s.allIn.length && (s.toCall || 0) === 0 && others.every((o) => s.allIn.includes(o))) {
    reasons.push("El rival ya está all-in sin acción pendiente: no hay decisión de árbol.");
    return { status: "insufficient", reasons };
  }
  if (!spot.heroCards) reasons.push("Faltan las cartas del héroe.");
  reasons.push(
    "Heads-up postflop: convertible en un solve, pero los rangos de llegada no están reconstruidos (supuestos).",
  );
  return { status: "proxy", reasons };
}

/** Orden de actuación postflop (primero = OOP). */
const POSTFLOP_ORDER = ["SB", "BB", "UTG", "EP", "HJ", "MP", "CO", "BTN", "BTN/SB"];
export function postflopRoles(spot: StudySpot, a: string, b: string): { oop: string; ip: string } {
  const pos = (id: string) => spot.seats.find((s) => s.id === id)?.position || "?";
  const ia = POSTFLOP_ORDER.indexOf(pos(a)),
    ib = POSTFLOP_ORDER.indexOf(pos(b));
  if (ia >= 0 && ib >= 0) return ia < ib ? { oop: a, ip: b } : { oop: b, ip: a };
  // Sin posiciones fiables: quien actuó primero en la calle es OOP.
  const first = spot.events.find(
    (e) => e.kind === "action" && e.street !== "preflop" && (e.actor === a || e.actor === b),
  ) as ActionEvent | undefined;
  return first?.actor === b ? { oop: b, ip: a } : { oop: a, ip: b };
}
