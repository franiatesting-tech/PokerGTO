// Explicación trazable de una decisión en un nodo resuelto. Cada frase se apoya
// en números del motor (EV, frecuencia, equity, reach) o en cálculos sobre
// combos válidos. Sin frases genéricas: si falta la métrica, no se afirma.
import { blockerEffect, GROUP_LABEL, GROUP_ORDER, strengthGroup, type StrengthGroup } from "./hands.ts";
import { handClassOf } from "./cards.ts";

export interface Explanation {
  claim: string;
  evidence: string[];
  assumptions: string[];
  confidence: { level: "high" | "medium" | "low"; reason: string };
  counterfactual: string[];
  source: string;
  /** Clasificación numérica de la elección (si la hay). */
  verdict?: { kind: "best" | "indifferent" | "worse"; gap: number; tolerance: number };
}
interface Combo {
  cards: string[];
  combo?: string;
  reach: number;
  weight?: number;
  equity: number;
  strategy: number[];
  ev: number[];
}
interface Node {
  path: number[];
  board: string[];
  pot: number;
  player: number;
  actions: { label: string; kind: string; amount: number }[];
  combos: Combo[];
  opponent?: Combo[] | { cards: string[]; reach: number; equity: number; ev: number }[];
}

const f = (n: number, d = 2) =>
  new Intl.NumberFormat("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d }).format(Math.abs(n) < 0.5 * 10 ** -d ? 0 : n);
const p = (x: number, d = 1) => f(x * 100, d) + " %";

/**
 * Tolerancia de indiferencia en bb: NashConv total medido (suma de las ganancias
 * de desviación de ambos jugadores) con un suelo de 0,01 bb. Es una métrica
 * global del juego: se usa como umbral práctico ligado al error de cálculo
 * medido, no como cota garantizada por combo.
 */
export function evTolerance(run: any): number {
  const nc = Number(run?.metrics?.nashConv);
  return Math.max(0.01, Number.isFinite(nc) ? nc : 0.01);
}

/** ¿El árbol resuelto tiene menos tamaños que el solicitado? (la compresión no cuenta). */
export function treeSimplified(run: any): boolean {
  const a = run?.requestedInput,
    b = run?.input;
  if (!a || !b) return false;
  return a.betSizes !== b.betSizes || a.raiseSizes !== b.raiseSizes;
}

export function toCallAt(node: Node, investments?: [number, number]) {
  const inv = investments || (node as any).investments;
  if (!inv) return null;
  const me = inv[node.player],
    opp = inv[node.player ^ 1];
  return Math.max(0, opp - me);
}

export function rangeSummary(combos: { cards: string[]; reach: number; equity: number }[]) {
  const total = combos.reduce((s, c) => s + c.reach, 0);
  const mean = total ? combos.reduce((s, c) => s + c.reach * c.equity, 0) / total : 0;
  const nuts = total ? combos.filter((c) => c.equity >= 0.8).reduce((s, c) => s + c.reach, 0) / total : 0;
  const hist = Array.from({ length: 10 }, () => 0);
  for (const c of combos) hist[Math.min(9, Math.floor(c.equity * 10))] += total ? c.reach / total : 0;
  return { total, mean, nuts, hist };
}

/** Composición por grupo de fuerza y acción, ponderada por reach × frecuencia. */
export function actionComposition(node: Node) {
  const out = node.actions.map(() => Object.fromEntries(GROUP_ORDER.map((g) => [g, 0])) as Record<StrengthGroup, number>);
  const freq = node.actions.map(() => 0);
  let total = 0;
  for (const c of node.combos) {
    const g = strengthGroup(c.cards, node.board);
    total += c.reach;
    c.strategy.forEach((s, a) => {
      out[a][g] += c.reach * s;
      freq[a] += c.reach * s;
    });
  }
  return { byAction: out, freq: freq.map((x) => (total ? x / total : 0)), total };
}

export function explainCombo({
  run,
  node,
  combo,
  chosen,
  chosenLabel = "tu elección",
  assumptions = [],
  lineFreqs = [],
}: {
  run: any;
  node: Node;
  combo: Combo;
  chosen?: number | null;
  chosenLabel?: string;
  assumptions?: string[];
  /** Frecuencia agregada con la que el jugador que actuaba tomó cada paso de la línea. */
  lineFreqs?: { label: string; freq: number }[];
}): Explanation {
  const acts = node.actions;
  const ev = combo.ev;
  const order = ev.map((v, i) => i).sort((a, b) => ev[b] - ev[a]);
  const best = order[0],
    second = order[1];
  const tol = evTolerance(run);
  const role = node.player === 0 ? "OOP" : "IP";
  const toCall = toCallAt(node) ?? 0;
  const cls = handClassOf(combo.cards);
  const comboName = combo.combo || combo.cards.join("");
  const evidence: string[] = [];
  const counterfactual: string[] = [];
  const mix = acts
    .map((a, i) => ({ a, i, s: combo.strategy[i] }))
    .filter((x) => x.s >= 0.05)
    .sort((a, b) => b.s - a.s);
  // 1) Comparación de EV en ESTE nodo para ESTE combo.
  const near = second !== undefined && ev[best] - ev[second] <= tol;
  let claim: string;
  if (acts.length === 1) claim = `En este nodo solo hay una acción disponible (${acts[0].label}).`;
  else if (near)
    claim = `Con ${comboName} (${cls}, ${role}), ${acts[best].label} y ${acts[second].label} quedan dentro de la tolerancia numérica (${f(tol, 3)} bb): ${f(ev[best], 3)} frente a ${f(ev[second], 3)} bb. El árbol los trata como prácticamente equivalentes.`;
  else
    claim = `Con ${comboName} (${cls}, ${role}), la acción de mayor EV en este árbol es ${acts[best].label}: ${f(ev[best], 3)} bb, ${f(ev[best] - ev[second], 3)} bb más que ${acts[second].label}.`;
  evidence.push(
    "EV por acción (bb, incremental desde este nodo; fold = 0): " +
      acts.map((a, i) => `${a.label} ${f(ev[i], 3)}`).join(" · ") +
      ".",
  );
  if (mix.length)
    evidence.push(
      "Frecuencias de la estrategia para este combo: " + mix.map((x) => `${x.a.label} ${p(x.s, 0)}`).join(" / ") + ".",
    );
  const topFreq = combo.strategy.indexOf(Math.max(...combo.strategy));
  if (topFreq !== best && acts.length > 1)
    evidence.push(
      `La acción más frecuente (${acts[topFreq].label}, ${p(combo.strategy[topFreq], 0)}) no es la de mayor EV puntual: la diferencia es ${f(ev[best] - ev[topFreq], 3)} bb, ${ev[best] - ev[topFreq] <= tol ? "dentro" : "fuera"} de la tolerancia. En un equilibrio las acciones mezcladas tienen EV casi igual.`,
    );
  // 2) Pot odds y equity cuando hay que pagar.
  const callIdx = acts.findIndex((a) => a.kind === "call");
  const foldIdx = acts.findIndex((a) => a.kind === "fold");
  if (toCall > 0 && callIdx >= 0) {
    const need = toCall / (node.pot + toCall);
    evidence.push(
      `Para pagar ${f(toCall)} bb con un bote de ${f(node.pot)} bb: pot odds ${p(need)} (umbral de equity de un call que cierra la acción, sin rake ni apuestas futuras). Equity de showdown de ${comboName} contra el rango rival que llega aquí: ${p(combo.equity)}.`,
    );
    const rate = run?.input?.rakeRate || 0;
    if (rate > 0) {
      const base = Math.max(0, node.pot + toCall - (run.input.bonus || 0));
      const rake = Math.min(rate * base, run.input.rakeCap ?? Infinity);
      evidence.push(
        `Con el rake del modelo (${p(rate, 0)}, cap ${f(run.input.rakeCap)} bb) el bote neto sería ${f(node.pot + toCall - rake)} bb y el umbral sube a ${p(toCall / (node.pot + toCall - rake))} si se llega a showdown.`,
      );
    }
    if (foldIdx >= 0)
      counterfactual.push(
        `EV(call) − EV(fold) = ${f(ev[callIdx] - ev[foldIdx], 3)} bb: ${ev[callIdx] > ev[foldIdx] ? "pagar rinde más que retirarse" : "retirarse rinde más que pagar"} contra la estrategia rival calculada. La equity bruta no incluye realización ni acción futura; el EV sí.`,
      );
  }
  // 3) Bloqueadores calculados sobre el rango rival del nodo.
  const opp = (node.opponent || []) as { cards: string[]; reach: number }[];
  if (opp.length) {
    const b = blockerEffect(combo.cards, opp, node.board);
    const strong = b.byGroup.strong;
    evidence.push(
      `Bloqueo: tus cartas hacen imposible el ${p(b.share)} del rango rival ponderado por reach en este nodo` +
        (strong.total > 0 ? `; dentro de sus manos fuertes (doble pareja o mejor) bloqueas el ${p(strong.blocked / strong.total)}.` : "."),
    );
    // Contraste real: otros combos de la misma clase en el mismo nodo.
    const mates = node.combos.filter((c) => handClassOf(c.cards) === cls && c !== combo && c.reach > 0);
    if (mates.length && acts.length > 1) {
      const vals = mates.map((c) => c.ev[best]);
      counterfactual.push(
        `Otros ${mates.length} combos de ${cls} en este nodo: EV(${acts[best].label}) entre ${f(Math.min(...vals), 3)} y ${f(Math.max(...vals), 3)} bb; ${comboName} obtiene ${f(ev[best], 3)} bb. Las diferencias dentro de la clase se deben a los palos (bloqueos y proyectos).`,
      );
    }
    // Ventaja de rango y de nuts con equities del motor.
    const me = rangeSummary(node.combos),
      them = rangeSummary(opp as any);
    evidence.push(
      `Rangos en este nodo: equity media ${role} ${p(me.mean)} vs ${role === "OOP" ? "IP" : "OOP"} ${p(them.mean)}; combos con ≥ 80 % de equity: ${p(me.nuts)} vs ${p(them.nuts)} (pesos por reach).`,
    );
  }
  // 4) Elección comparada.
  let verdict: Explanation["verdict"];
  if (chosen != null && chosen >= 0 && chosen < acts.length) {
    const gap = ev[best] - ev[chosen];
    const kind = chosen === best ? "best" : gap <= tol ? "indifferent" : "worse";
    verdict = { kind, gap, tolerance: tol };
    counterfactual.unshift(
      kind === "best"
        ? `${chosenLabel[0].toUpperCase() + chosenLabel.slice(1)} (${acts[chosen].label}) es la de mayor EV del árbol para este combo.`
        : kind === "indifferent"
          ? `${chosenLabel[0].toUpperCase() + chosenLabel.slice(1)} (${acts[chosen].label}) pierde ${f(gap, 3)} bb frente a ${acts[best].label}, dentro de la tolerancia (${f(tol, 3)} bb): no se califica como error.`
          : `${chosenLabel[0].toUpperCase() + chosenLabel.slice(1)} (${acts[chosen].label}) pierde ${f(gap, 3)} bb frente a ${acts[best].label} en este árbol (tolerancia ${f(tol, 3)} bb)${combo.strategy[chosen] > 0.05 ? `, aunque la estrategia la usa un ${p(combo.strategy[chosen], 0)}` : ""}.`,
    );
  }
  // 5) Confianza.
  const pct = run?.metrics ? ((run.metrics.nashConv / 2) / run.input.pot) * 100 : NaN;
  const converged = Number.isFinite(pct) && pct <= (run.tolerance ?? 0.1);
  const simplified = treeSimplified(run);
  const locked = !!run?.input?.locked?.length;
  let level: "high" | "medium" | "low" = "high";
  const reasons: string[] = [];
  if (near || (verdict && verdict.kind === "indifferent")) {
    level = "low";
    reasons.push("la diferencia de EV es menor que la tolerancia numérica");
  }
  if (!converged) {
    level = level === "high" ? "medium" : level;
    reasons.push(`NashConv/2 = ${f(pct, 3)} % del bote, por encima del objetivo`);
  }
  if (simplified) {
    level = level === "high" ? "medium" : level;
    reasons.push("el árbol se simplificó por memoria");
  }
  if (locked) {
    level = "low";
    reasons.push("hay un node-lock (respuesta explotativa, no equilibrio)");
  }
  const rare = lineFreqs.filter((x) => x.freq < 0.02);
  if (rare.length) {
    level = "low";
    reasons.push(
      `la línea hasta aquí incluye acciones casi ausentes del equilibrio (${rare.map((x) => `${x.label}: ${p(x.freq)}`).join("; ")}); un nodo apenas alcanzado no tiene una estrategia fiable`,
    );
  }
  if (acts.length > 1 && combo.strategy[best] < 0.05) {
    level = level === "high" ? "medium" : level;
    reasons.push(`la acción de mayor EV apenas se juega (${p(combo.strategy[best], 0)}): el EV de acciones casi no jugadas converge más despacio`);
  }
  if (!reasons.length) reasons.push(`convergencia alcanzada (${f(pct, 3)} % del bote) y diferencia superior a la tolerancia`);
  const allAssumptions = [
    ...assumptions,
    "EV contra la estrategia rival de este cálculo; rangos y tamaños son los del árbol resuelto.",
    `Árbol: apuestas ${run?.input?.betSizes || "?"}; raises ${run?.input?.raiseSizes || "ninguno"}${simplified ? " (simplificado por memoria)" : ""}.`,
  ];
  return {
    claim,
    evidence,
    assumptions: allAssumptions,
    confidence: { level, reason: reasons.join("; ") + "." },
    counterfactual,
    source: `${run?.engine || "motor"} · ${run?.metrics?.iterations ?? "?"} iteraciones · NashConv/2 ${f(pct, 3)} % del bote inicial · ${run?.metrics?.compressed ? "almacenamiento comprimido" : "sin compresión"} · run ${String(run?.runId || "").slice(0, 8)}`,
    verdict,
  };
}

export { GROUP_LABEL, GROUP_ORDER };
