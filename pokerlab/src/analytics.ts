// Analítica descriptiva del historial. Separa cuatro cosas:
//  1) resultados observados (neto, bb/100),
//  2) oportunidades y frecuencias (numerador / denominador, IC Wilson 95 %),
//  3) cobertura del motor por decisión,
//  4) EV validado (hoy 0 decisiones).
// Nada de esto convierte una mano perdida en un «error».
import { spotFromHand } from "./spot/from-history.ts";
import { classifyDecision, heroDecisionIndexes, type SupportStatus } from "./spot/model.ts";

export function wilson(k: number, n: number, z = 1.96) {
  if (!n) return { p: 0, lo: 0, hi: 0 };
  const p = k / n,
    den = 1 + (z * z) / n,
    c = (p + (z * z) / (2 * n)) / den,
    h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den;
  return { p, lo: Math.max(0, c - h), hi: Math.min(1, c + h) };
}

const HERO = (h: any) => h.hero || "Hero";
const heroActs = (h: any) =>
  h.actions.filter((a: any) => a.player === HERO(h) && a.before && !a.type.startsWith("posts"));
const pre = (acts: any[]) => acts.filter((a) => a.street === "preflop");

export interface Opportunity {
  id: string;
  label: string;
  definition: string;
  k: number;
  n: number;
  p: number;
  lo: number;
  hi: number;
}
function opp(id: string, label: string, definition: string, k: number, n: number): Opportunity {
  return { id, label, definition, k, n, ...wilson(k, n) };
}

/** Jugadores que llegan al flop. */
const flopPlayers = (h: any) => {
  const folded = new Set(h.actions.filter((a: any) => a.street === "preflop" && a.type === "folds").map((a: any) => a.player));
  return h.board?.length >= 3 ? h.seats.filter((s: any) => !folded.has(s.name)).length : 0;
};
const lastPreflopRaiser = (h: any) =>
  h.actions.filter((a: any) => a.street === "preflop" && a.type === "raises").at(-1)?.player;

export function opportunityStats(hands: any[]): Opportunity[] {
  let vpipN = 0, vpipK = 0, pfrK = 0;
  let rfiN = 0, rfiK = 0, tbN = 0, tbK = 0, f3N = 0, f3K = 0;
  let cbN = 0, cbK = 0, fcbN = 0, fcbK = 0, sawFlop = 0, wtsd = 0;
  for (const h of hands) {
    if (h.heroPresent === false) continue;
    const acts = heroActs(h),
      pa = pre(acts);
    if (!pa.length) continue; // walk o sin decisión
    vpipN++;
    if (h.vpip) vpipK++;
    if (h.pfr) pfrK++;
    const first = pa[0];
    const priorVoluntary = h.actions
      .slice(0, h.actions.indexOf(first))
      .some((a: any) => a.street === "preflop" && (a.type === "calls" || a.type === "raises"));
    if (!priorVoluntary && h.position !== "BB") {
      rfiN++;
      if (first.type === "raises") rfiK++;
      // Frente a 3bet tras abrir.
      if (first.type === "raises") {
        const second = pa[1];
        if (second && second.before.raises === 2) {
          f3N++;
          if (second.type === "folds") f3K++;
        }
      }
    }
    if (first.before.raises === 1) {
      tbN++;
      if (first.type === "raises") tbK++;
    }
    if (h.board?.length >= 3 && !h.actions.some((a: any) => a.player === HERO(h) && a.street === "preflop" && a.type === "folds")) {
      sawFlop++;
      if (h.showdown) wtsd++;
      const fa = acts.filter((a: any) => a.street === "flop");
      if (flopPlayers(h) === 2 && fa.length) {
        const aggressor = lastPreflopRaiser(h);
        if (aggressor === HERO(h)) {
          const chance = fa.find((a: any) => a.before.call === 0);
          if (chance) {
            cbN++;
            if (chance.type === "bets") cbK++;
          }
        } else if (aggressor) {
          const firstBet = h.actions.find((a: any) => a.street === "flop" && a.type === "bets");
          if (firstBet?.player === aggressor) {
            const facing = fa.find((a: any) => h.actions.indexOf(a) > h.actions.indexOf(firstBet));
            if (facing) {
              fcbN++;
              if (facing.type === "folds") fcbK++;
            }
          }
        }
      }
    }
  }
  return [
    opp("vpip", "VPIP", "Manos con al menos una decisión preflop propia (excluye walks) en las que pones dinero voluntariamente.", vpipK, vpipN),
    opp("pfr", "PFR", "Mismo denominador que VPIP; haces al menos un raise preflop.", pfrK, vpipN),
    opp("rfi", "Open raise (RFI)", "Primera decisión sin limps ni raises previos, fuera de la BB; numerador: raise.", rfiK, rfiN),
    opp("3bet", "3bet frente a open", "Primera decisión frente a exactamente un raise; numerador: re-raise.", tbK, tbN),
    opp("f3b", "Fold frente a 3bet", "Abriste (RFI) y la siguiente decisión es frente a un 3bet; numerador: fold.", f3K, f3N),
    opp("cbet", "C-bet en flop HU", "Último agresor preflop, flop heads-up, primera ocasión de apostar sin apuesta delante.", cbK, cbN),
    opp("fcb", "Fold frente a c-bet HU", "Flop heads-up, el agresor preflop apuesta primero y respondes; numerador: fold.", fcbK, fcbN),
    opp("wtsd", "WTSD", "Ves el flop sin haber foldeado preflop; numerador: llegas a showdown.", wtsd, sawFlop),
  ];
}

export interface CoverageRow {
  status: SupportStatus;
  street: string;
  position: string;
}
export function coverageRows(hands: any[]): CoverageRow[] {
  const out: CoverageRow[] = [];
  for (const h of hands) {
    const s = spotFromHand(h);
    for (const d of heroDecisionIndexes(s)) {
      const e: any = s.events[d];
      out.push({ status: classifyDecision(s, d).status, street: e.street, position: h.position });
    }
  }
  return out;
}
export function coverageCounts(rows: CoverageRow[]) {
  const c: Record<SupportStatus, number> = { validated: 0, proxy: 0, reference: 0, insufficient: 0, unsupported: 0 };
  for (const r of rows) c[r.status]++;
  return { counts: c, total: rows.length };
}

/** Resultado observado por posición: bb/100 con n. No es un error de EV. */
export function observedByPosition(hands: any[]) {
  const m = new Map<string, { n: number; bb: number }>();
  for (const h of hands) {
    const v = m.get(h.position) || { n: 0, bb: 0 };
    v.n++;
    v.bb += h.netbb;
    m.set(h.position, v);
  }
  return [...m.entries()]
    .map(([position, v]) => ({ position, n: v.n, bb100: v.n ? (v.bb / v.n) * 100 : 0 }))
    .sort((a, b) => b.n - a.n);
}

// ---------------------------------------------------------------------------
// Estadísticas tipo tracker por posición (numerador / denominador por stat)
// ---------------------------------------------------------------------------
export interface StatCell { k: number; n: number }
export interface PositionRow {
  position: string;
  hands: number;
  bb100: number;
  vpip: StatCell;
  pfr: StatCell;
  threeBet: StatCell;
  foldTo3Bet: StatCell;
  cbet: StatCell;
  foldToCbet: StatCell;
  wtsd: StatCell;
  wsd: StatCell;
}
const POS_ORDER = ["UTG", "HJ", "CO", "BTN", "SB", "BB", "BTN/SB"];
function handFlags(h: any) {
  const hero = HERO(h);
  const acts = heroActs(h),
    pa = pre(acts);
  const f: Record<string, [number, number]> = {};
  const inc = (k: string, hit: boolean) => {
    const v = f[k] || [0, 0];
    v[1]++;
    if (hit) v[0]++;
    f[k] = v;
  };
  if (!pa.length) return f;
  inc("vpip", !!h.vpip);
  inc("pfr", !!h.pfr);
  const first = pa[0];
  const priorVol = h.actions.slice(0, h.actions.indexOf(first)).some((a: any) => a.street === "preflop" && (a.type === "calls" || a.type === "raises"));
  if (first.before.raises === 1) inc("threeBet", first.type === "raises");
  if (!priorVol && first.type === "raises") {
    const second = pa[1];
    if (second && second.before.raises === 2) inc("foldTo3Bet", second.type === "folds");
  }
  const sawFlop = h.board?.length >= 3 && !acts.some((a: any) => a.street === "preflop" && a.type === "folds");
  if (sawFlop) {
    inc("wtsd", !!h.showdown);
    const fa = acts.filter((a: any) => a.street === "flop");
    if (flopPlayers(h) === 2 && fa.length) {
      const aggressor = lastPreflopRaiser(h);
      if (aggressor === hero) {
        const chance = fa.find((a: any) => a.before.call === 0);
        if (chance) inc("cbet", chance.type === "bets");
      } else if (aggressor) {
        const firstBet = h.actions.find((a: any) => a.street === "flop" && a.type === "bets");
        if (firstBet?.player === aggressor) {
          const facing = fa.find((a: any) => h.actions.indexOf(a) > h.actions.indexOf(firstBet));
          if (facing) inc("foldToCbet", facing.type === "folds");
        }
      }
    }
  }
  if (h.showdown) inc("wsd", h.net > 0);
  return f;
}
export function statsByPosition(hands: any[]): { rows: PositionRow[]; total: PositionRow } {
  const make = (position: string): PositionRow => ({ position, hands: 0, bb100: 0, vpip: { k: 0, n: 0 }, pfr: { k: 0, n: 0 }, threeBet: { k: 0, n: 0 }, foldTo3Bet: { k: 0, n: 0 }, cbet: { k: 0, n: 0 }, foldToCbet: { k: 0, n: 0 }, wtsd: { k: 0, n: 0 }, wsd: { k: 0, n: 0 } });
  const by = new Map<string, PositionRow>(),
    total = make("Total");
  const bb: Record<string, number> = {};
  for (const h of hands) {
    if (h.heroPresent === false) continue;
    const p = h.position || "?";
    if (!by.has(p)) by.set(p, make(p));
    const flags = handFlags(h);
    for (const row of [by.get(p)!, total]) {
      row.hands++;
      bb[row.position] = (bb[row.position] || 0) + h.netbb;
      for (const [k, [hit, n]] of Object.entries(flags)) {
        (row as any)[k].k += hit;
        (row as any)[k].n += n;
      }
    }
  }
  for (const r of [...by.values(), total]) r.bb100 = r.hands ? (bb[r.position] / r.hands) * 100 : 0;
  const rows = [...by.values()].sort((a, b) => POS_ORDER.indexOf(a.position) - POS_ORDER.indexOf(b.position));
  return { rows, total };
}
/** Curvas acumuladas: total, con showdown y sin showdown (en bb o €). */
export function winningsSeries(hands: any[], unit: "bb" | "€") {
  let t = 0,
    sd = 0,
    nsd = 0;
  const out = [{ t: 0, sd: 0, nsd: 0 }];
  for (const h of hands) {
    const v = unit === "€" ? h.net / 100 : h.netbb;
    t += v;
    if (h.showdown) sd += v;
    else nsd += v;
    out.push({ t, sd, nsd });
  }
  return out;
}
