// Rangos de llegada al flop derivados de la secuencia preflop REAL y de las
// tablas de referencia (ZerosPoker, perfil de micros/NL20). Cada rango declara
// su procedencia y sus supuestos; si la secuencia no tiene tabla, se dice.
import type { ActionEvent, StudySpot } from "./model.ts";

type Chart = { id: string; group: string; name: string; profile: string; header?: string; matrix: { hand: string; label: string; status: string }[] };
export interface RangePick {
  range: string;
  source: string;
  approx: boolean;
}
export interface PreflopRanges {
  ok: boolean;
  potType: "SRP" | "3bet" | "limp" | "otro";
  opener?: string;
  caller?: string;
  oop?: RangePick;
  ip?: RangePick;
  notes: string[];
}

const ALIAS: Record<string, string> = { UTG: "EP", EP: "EP", HJ: "MP", MP: "MP", CO: "CO", BTN: "BTN", SB: "SB", BB: "BB", "BTN/SB": "SB" };
const ORDER = ["EP", "MP", "CO", "BTN", "SB", "BB"];
const SIZES = [2, 2.25, 2.5, 3, 3.5];
const sizeOf = (label: string) => {
  const m = label.match(/vs ([\d,]+)×/);
  return m ? Number(m[1].replace(",", ".")) : null;
};
const classes = (chart: Chart, keep: (label: string) => boolean) =>
  chart.matrix.filter((c) => c.status === "hand" && keep(c.label)).map((c) => c.hand);

/** Tabla de open (RFI) de una posición: categoría «tight (micros)» si existe. */
export function openRange(charts: Chart[], pos: string): RangePick | null {
  const p = ALIAS[pos] || pos;
  const chart = charts.find((c) => c.group === "rfi" && (c.name === p || c.name.startsWith(p + " ")));
  if (!chart) return null;
  const tight = classes(chart, (l) => /Open raise · tight/.test(l));
  const any = classes(chart, (l) => /^Open raise/.test(l));
  const list = tight.length ? tight : any;
  return list.length ? { range: list.join(","), source: `${chart.name} · ${tight.length ? "open tight (micros)" : "open"} · ${chart.profile}`, approx: !tight.length } : null;
}

/**
 * Rango de call frente a un open de tamaño `mult` (× bb). Supuesto declarado:
 * una mano marcada «cold call vs X×» también paga opens menores que X.
 */
export function callRange(charts: Chart[], caller: string, opener: string, mult: number): RangePick | null {
  const c = ALIAS[caller] || caller,
    o = ALIAS[opener] || opener;
  const pick = (oo: string) =>
    charts.find((x) => x.group === "vs-open" && x.profile === "NL20" && x.name === `${c} vs ${oo}`) ||
    charts.find((x) => x.group === "vs-open" && x.name === `${c} vs ${oo}`);
  let chart = pick(o),
    approx = false;
  if (!chart) {
    // Posición del abridor sin tabla propia: se usa la más temprana disponible.
    for (const alt of ORDER.slice(0, ORDER.indexOf(o)).reverse()) {
      chart = pick(alt);
      if (chart) {
        approx = true;
        break;
      }
    }
  }
  if (!chart) return null;
  // Umbral = tamaño de la hoja más cercano al open real (empate → el menor, rango más amplio).
  const available = [...new Set(chart.matrix.map((x) => (/^Cold call/.test(x.label) ? sizeOf(x.label) : null)).filter((x): x is number => x != null))].sort((a, b) => a - b);
  const pool = available.length ? available : SIZES;
  const nearest = pool.reduce((a, b) => (Math.abs(b - mult) < Math.abs(a - mult) - 1e-9 ? b : a));
  const list = classes(chart, (l) => {
    const s = sizeOf(l);
    return /^Cold call/.test(l) && s != null && s >= nearest;
  });
  return list.length
    ? { range: list.join(","), source: `${chart.name} · ${chart.profile} · pagar vs ${String(nearest).replace(".", ",")}× o más${approx ? " (tabla de la posición más cercana)" : ""}`, approx }
    : null;
}

/** Rango de 3bet de la tabla «vs open» (todas las categorías de 3bet). */
export function threeBetRange(charts: Chart[], bettor: string, opener: string): RangePick | null {
  const c = ALIAS[bettor] || bettor,
    o = ALIAS[opener] || opener;
  const chart = charts.find((x) => x.group === "vs-open" && x.profile === "NL20" && x.name === `${c} vs ${o}`) || charts.find((x) => x.group === "vs-open" && x.name === `${c} vs ${o}`);
  if (!chart) return null;
  const list = classes(chart, (l) => /^3bet/.test(l));
  return list.length ? { range: list.join(","), source: `${chart.name} · ${chart.profile} · 3bet`, approx: false } : null;
}

/** Rango de call de un 3bet para el abridor. */
export function callThreeBetRange(charts: Chart[], opener: string, threeBettor: string): RangePick | null {
  const o = ALIAS[opener] || opener,
    t = ALIAS[threeBettor] || threeBettor;
  const ipOpener = ORDER.indexOf(t) > ORDER.indexOf("BTN"); // 3bet desde ciegas: el abridor queda en posición
  const chart = ipOpener
    ? charts.find((x) => x.group === "vs-3bet" && x.name.startsWith(o === "EP" || o === "MP" ? "EP–MP" : o))
    : charts.find((x) => x.group === "vs-3bet" && x.name.startsWith("OOP"));
  if (!chart) return null;
  const list = classes(chart, (l) => /^Call 3bet/.test(l));
  return list.length ? { range: list.join(","), source: `${chart.name} · ${chart.profile} · pagar 3bet (todos los tamaños)`, approx: true } : null;
}

/** Rangos de llegada al flop a partir de la secuencia preflop de un spot. */
export function preflopRanges(spot: StudySpot, charts: Chart[], oopId: string, ipId: string): PreflopRanges {
  const pos = (id: string) => spot.seats.find((s) => s.id === id)?.position || "?";
  const pre = spot.events.filter((e) => e.kind === "action" && e.street === "preflop" && e.isDecision) as ActionEvent[];
  const raises = pre.filter((e) => e.action === "raise");
  const notes: string[] = [];
  const res: PreflopRanges = { ok: false, potType: "otro", notes };
  if (!raises.length) {
    res.potType = "limp";
    notes.push("Bote limpeado: la hoja no tiene rangos de limp/check; se usan rangos genéricos.");
    return res;
  }
  const opener = raises[0].actor;
  if (raises.length === 1) {
    res.potType = "SRP";
    const caller = opener === oopId ? ipId : oopId;
    res.opener = pos(opener);
    res.caller = pos(caller);
    const mult = raises[0].raiseTo ?? 2.5;
    const open = openRange(charts, pos(opener));
    const call = callRange(charts, pos(caller), pos(opener), mult);
    if (!open || !call) {
      notes.push(`No hay tabla para ${pos(caller)} pagando a ${pos(opener)}; se usan rangos genéricos.`);
      return res;
    }
    const byId: Record<string, RangePick> = { [opener]: open, [caller]: call };
    res.oop = byId[oopId];
    res.ip = byId[ipId];
    res.ok = true;
    notes.push(`Bote simple: ${pos(opener)} abre ${String(mult).replace(".", ",")} bb y ${pos(caller)} paga. Rangos de la hoja de referencia; el call asume que una mano que paga un open mayor también paga uno menor.`);
    return res;
  }
  if (raises.length === 2) {
    res.potType = "3bet";
    const bettor = raises[1].actor;
    res.opener = pos(opener);
    res.caller = pos(bettor);
    const tb = threeBetRange(charts, pos(bettor), pos(opener));
    const cl = callThreeBetRange(charts, pos(opener), pos(bettor));
    if (!tb || !cl || (opener !== oopId && opener !== ipId) || (bettor !== oopId && bettor !== ipId)) {
      notes.push("Bote de 3bet sin tablas suficientes para ambos jugadores; se usan rangos genéricos.");
      return res;
    }
    const byId: Record<string, RangePick> = { [bettor]: tb, [opener]: cl };
    res.oop = byId[oopId];
    res.ip = byId[ipId];
    res.ok = true;
    notes.push(`Bote de 3bet: ${pos(opener)} abre y paga el 3bet de ${pos(bettor)}. El rango de 3bet incluye todas sus categorías y el de call todos los tamaños: aproximación declarada.`);
    return res;
  }
  notes.push("Bote de 4bet o más: fuera de las tablas; se usan rangos genéricos.");
  return res;
}
