// Mano importada (salida de src/parser.js) → StudySpot fiel.
// Todo se lee del historial; los campos calculados se marcan en `derived`.
import {
  SPOT_SCHEMA,
  type ActionEvent,
  type ActionKind,
  type Seat,
  type StudySpot,
  type TimelineEvent,
} from "./model.ts";
import { handClassOf } from "./cards.ts";

const KIND: Record<string, ActionKind> = {
  "posts small blind": "post-sb",
  "posts big blind": "post-bb",
  "posts ante": "post-ante",
  folds: "fold",
  checks: "check",
  calls: "call",
  bets: "bet",
  raises: "raise",
};

/** Modelo de rake calibrado sobre el historial Escape (docs/rake-research.md). */
export function rakeProfile(bbCents: number | null) {
  if (bbCents === 10)
    return {
      rate: 0.1,
      capBb: 25,
      model: "Escape 10 % calibrado (NL10, cap 2,50 € observado)",
      verified: false,
      note: "Inferido de 3.319 manos del historial; no es la tarifa oficial vigente.",
    };
  if (bbCents === 2)
    return {
      rate: 0.1,
      capBb: null,
      model: "Escape 10 % calibrado (NL2, cap desconocido)",
      verified: false,
      note: "Cap NL2 no identificado (máximo observado 0,69 €). El solver usa un límite técnico de 1.000 bb.",
    };
  return {
    rate: null,
    capBb: null,
    model: "Rake desconocido para este nivel",
    verified: false,
    note: "No hay modelo calibrado para este stake.",
  };
}

export function spotFromHand(h: any): StudySpot {
  const bb = h.bb as number; // céntimos por bb
  const toBb = (c: number) => c / bb;
  const heroName = h.heroPresent === false ? null : h.hero || "Hero";
  const showIndex: Record<string, number> = {};
  const events: TimelineEvent[] = [];
  let pot = 0;
  let prevBoard: string[] = [];
  // El parser suma el bonus al bote cuando aparece la línea "Escape to Pot".
  // El bote inicial de la cronología es el bote anterior al primer evento.
  const firstPot = h.actions.find((a: any) => typeof a.pot === "number")?.pot ?? 0;
  pot = firstPot;
  const startPot = toBb(firstPot);
  for (const a of h.actions) {
    const i = events.length;
    if (a.type === "street") {
      const board = a.board as string[];
      events.push({
        kind: "street",
        i,
        street: a.street,
        boardVisible: [...board],
        newCards: board.slice(prevBoard.length),
        potAfter: toBb(pot),
        sourceRef: { kind: "hh-line", ref: { type: a.type } },
      });
      prevBoard = board;
      continue;
    }
    if (a.type === "show") {
      events.push({
        kind: "show",
        i,
        street: a.street,
        boardVisible: [...prevBoard],
        actor: a.player,
        cards: a.cards,
        potAfter: toBb(pot),
      });
      showIndex[a.player] ??= i + 1;
      continue;
    }
    if (a.type === "return") {
      pot -= a.amount;
      events.push({
        kind: "return",
        i,
        street: a.street,
        boardVisible: [...prevBoard],
        actor: a.player,
        amount: toBb(a.amount),
        potAfter: toBb(pot),
      });
      continue;
    }
    if (a.type === "collect") {
      pot -= a.amount;
      events.push({
        kind: "collect",
        i,
        street: a.street,
        boardVisible: [...prevBoard],
        actor: a.player,
        amount: toBb(a.amount),
        potAfter: toBb(pot),
        text: a.potName,
      });
      continue;
    }
    const kind = KIND[a.type];
    if (!kind || !a.before) continue;
    const b = a.before;
    const amount = a.amount || 0;
    const round = (b.round?.[a.player] || 0) as number;
    const ev: ActionEvent = {
      kind: "action",
      i,
      street: a.street,
      boardVisible: [...prevBoard],
      actor: a.player,
      action: kind,
      amountAdded: toBb(amount),
      raiseTo:
        kind === "raise"
          ? toBb(a.to)
          : kind === "bet"
            ? toBb(round + amount)
            : null,
      toCall: toBb(b.call || 0),
      potBefore: toBb(pot),
      potAfter: toBb(pot + amount),
      stackBefore: toBb(b.stack),
      stackAfter: toBb(b.stack - amount),
      allIn: !!a.allin || (amount > 0 && b.stack - amount === 0),
      legalActions: [...(b.legal || [])],
      minRaiseTo: b.minRaiseTo != null ? toBb(b.minRaiseTo) : null,
      isDecision: !a.type.startsWith("posts"),
      derived: ["potBefore", "potAfter", "stackAfter", "legalActions"],
      sourceRef: { kind: "hh-line", ref: { type: a.type } },
    };
    if (kind === "raise" && !ev.legalActions.includes("raise") && (b.canAct ?? 2) <= 1)
      // Winamax escribe «raises» aunque todos los rivales estén all-in: es un
      // call más un exceso que no puede igualarse (se devuelve o se cobra solo).
      ev.derived!.push("raise-vs-allin");
    pot += amount;
    events.push(ev);
  }
  const seats: Seat[] = h.seats.map((s: any) => {
    const isHero = s.name === heroName;
    const cards = isHero ? h.cards || [] : s.cards || [];
    return {
      id: s.name,
      seat: s.seat,
      position: s.position || "?",
      isHero,
      startStack: toBb(s.stack),
      holeCards: cards,
      revealedAt: isHero ? 0 : (showIndex[s.name] ?? null),
    };
  });
  const heroCards = heroName && h.cards?.length === 2 ? [...h.cards] : null;
  const firstHeroDecision = events.find(
    (e) => e.kind === "action" && e.isDecision && e.actor === heroName,
  );
  return {
    schema: SPOT_SCHEMA,
    id: "hh:" + h.id,
    source: {
      kind: "hand-history",
      label: `Mano importada · Winamax NL${bb}`,
      id: h.id,
      extractedAt: h.date,
      parserVersion: h.parserVersion,
      detail: `${h.source || "historial"} · offset ${h.offset ?? "?"}`,
    },
    format: {
      game: "NLHE",
      variant: "cash",
      site: "Winamax",
      stake: `NL${bb}`,
      bbCents: bb,
      tableSize: h.seats.length,
    },
    seats,
    heroId: heroName,
    heroCards,
    heroClass: heroCards ? handClassOf(heroCards) : null,
    buttonSeat: h.button || null,
    blinds: { sb: h.sb != null ? toBb(h.sb) : null, bb: 1 },
    bonus: toBb(h.bonus || 0),
    rake: rakeProfile(bb),
    events,
    startStreet: "preflop",
    startPot,
    missing: [],
    decisionIndex: firstHeroDecision ? firstHeroDecision.i : null,
    warnings: (h.unknown || []).map((u: any) => "Línea no interpretada: " + u.text),
  };
}
