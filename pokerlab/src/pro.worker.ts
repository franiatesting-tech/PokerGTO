// Worker del motor (Rust/WASM AGPL, vendor b-inary modificado).
// Mensajes: estimate (memoria sin reservar), solve, explore (un nodo) y
// explore-line (sigue una línea {kind, amount} desde la raíz).
import init, { Engine, estimate } from "./engine/pokerlab_engine.js";
import wasmBase64 from "./engine/wasm-data";
import { solvePlans, isMemoryError } from "./solve-plan.js";
import { menuLabel, translateAction } from "./spot/menu.ts";

// Recorre una línea histórica desde la raíz (inicio de la calle) traduciendo
// cada tamaño al menú disponible. Devuelve nodos y el mapeo aplicado.
function walkLine(g: any, line: any[]) {
  let path: number[] = [];
  let node = JSON.parse(g.node("[]"));
  const nodes = [node];
  const mapping: any[] = [];
  const sb: [number, number] = [0, 0];
  for (const [k, step] of line.entries()) {
    if (step.kind === "card") {
      // Carta real de turn/river: rama de azar del árbol.
      const c = node.chance ? node.cards.find((x: any) => x.card === step.card) : null;
      if (!c) return { ok: false, nodes, mapping, failedAt: k, path };
      path = [...path, c.id];
      node = JSON.parse(g.node(JSON.stringify(path)));
      nodes.push(node);
      sb[0] = 0;
      sb[1] = 0;
      mapping.push({ step: k, kind: "card", card: step.card, exact: true, toLabel: step.card });
      continue;
    }
    const t = translateAction(node, step, [sb[0], sb[1]]);
    if (t.index < 0) return { ok: false, nodes, mapping, failedAt: k, path };
    const a = node.actions[t.index];
    mapping.push({ step: k, player: step.player, kind: step.kind, amount: step.amount, fromFrac: t.fromFrac, toFrac: t.toFrac, toLabel: t.toLabel, exact: t.exact });
    if (a.kind === "call") sb[node.player] = sb[node.player ^ 1];
    else if (["bet", "raise", "allin"].includes(a.kind)) sb[node.player] = a.amount;
    path = [...path, t.index];
    node = JSON.parse(g.node(JSON.stringify(path)));
    nodes.push(node);
  }
  return { ok: true, nodes, mapping, path, sb };
}

let engine: any = null,
  runId = "",
  unit = 10;
const wasmReady = init({
  module_or_path: Uint8Array.from(atob(wasmBase64), (c) => c.charCodeAt(0)),
});
const ENGINE_ID = "b-inary/DCFR+PokerLab-2.2.0";
self.onmessage = async (e) => {
  const d = e.data;
  try {
    await wasmReady;
    if (d.type === "estimate") {
      const plans = solvePlans(d.input, d.autoSimplify, d.allowCompression);
      const rows = plans.map((plan: any) => {
        try {
          const r = JSON.parse(estimate(JSON.stringify(plan.input)));
          return { reason: plan.reason, betSizes: plan.input.betSizes, raiseSizes: plan.input.raiseSizes, compress: !!plan.input.compress, bytes: plan.input.compress ? r.compressed : r.uncompressed, uncompressed: r.uncompressed, compressed: r.compressed, limit: r.limitBytes, combos: r.combos, lineErrors: r.lineErrors };
        } catch (error: any) {
          return { reason: plan.reason, error: String(error?.message || error) };
        }
      });
      self.postMessage({ type: "estimate", rows, requestId: d.requestId });
      return;
    }
    if (d.type === "sensitivity") {
      // Re-solves independientes (no tocan el motor explorable principal).
      for (const v of d.variants) {
        const row: any = { id: v.id, label: v.label, change: v.change };
        let g: any = null;
        try {
          for (const plan of solvePlans(v.input, false, true)) {
            try {
              g = new Engine(JSON.stringify(plan.input));
              row.compressed = !!plan.input.compress;
              break;
            } catch (error: any) {
              if (!isMemoryError(String(error?.message || error))) throw error;
            }
          }
          if (!g) throw Error("No cabe en memoria sin simplificar el árbol.");
          let m: any;
          for (let i = 0; i < d.iterations; i += 10) {
            g.step(Math.min(10, d.iterations - i));
            m = JSON.parse(g.metrics());
            if (m.nashConv / 2 <= (d.tolerance / 100) * v.input.pot) break;
          }
          g.finish();
          const walk = walkLine(g, d.line);
          if (!walk.ok) throw Error("La línea histórica no se puede representar en el menú de esta variante.");
          const node = walk.nodes[walk.nodes.length - 1];
          const key = (c: string[]) => c.slice().sort().join("");
          const combo = node.combos.find((c: any) => key(c.cards) === d.heroKey);
          if (!combo) throw Error("Tu combo no llega a este nodo en la variante.");
          const hist = translateAction(node, d.decisionStep, walk.sb as [number, number]).index;
          if (hist < 0) throw Error("La acción tomada no existe en el árbol de la variante.");
          const best = combo.ev.indexOf(Math.max(...combo.ev));
          const tol = Math.max(0.01, m.nashConv);
          const gap = combo.ev[best] - combo.ev[hist];
          const lab = (i: number) => menuLabel(node.actions[i], node.pot, node.player, walk.sb as [number, number]);
          Object.assign(row, { bestLabel: lab(best), histLabel: lab(hist), gap, tolerance: tol, verdict: hist === best ? "best" : gap <= tol ? "indifferent" : "worse", nashConvPct: (m.nashConv / 2 / v.input.pot) * 100, iterations: m.iterations });
        } catch (error: any) {
          row.error = String(error?.message || error);
        } finally {
          g?.free();
        }
        self.postMessage({ type: "sensitivity-row", row, requestId: d.requestId });
      }
      self.postMessage({ type: "sensitivity-done", requestId: d.requestId });
      return;
    }
    if (d.type === "sample") {
      // Elige un nodo de práctica recorriendo el árbol con las frecuencias del
      // equilibrio (acción agregada del rango que actúa; cartas al azar).
      if (!engine || d.runId !== runId) throw Error("El motor de este spot ya se liberó. Genera un spot nuevo.");
      const STREETS = ["flop", "turn", "river"];
      const streetOf = (n: any) => STREETS[Math.max(0, n.board.length - 3)];
      const target = d.street || "any";
      for (let attempt = 0; attempt < 30; attempt++) {
        let path: number[] = [];
        let node = JSON.parse(engine.node("[]"));
        const nodes = [node];
        let found: any = null;
        for (let guard = 0; guard < 16 && !node.terminal; guard++) {
          if (node.chance) {
            const c = node.cards[Math.floor(Math.random() * node.cards.length)];
            path = [...path, c.id];
          } else {
            const st = streetOf(node);
            if (target !== "any" && STREETS.indexOf(st) > STREETS.indexOf(target)) break;
            const want = target === "any" || st === target;
            if (want && Math.random() < 0.5) {
              found = node;
              break;
            }
            const w = node.combos.reduce((a: number, c: any) => a + c.reach, 0);
            const freq = node.actions.map((_: any, i: number) => (w ? node.combos.reduce((a: number, c: any) => a + c.reach * c.strategy[i], 0) / w : 0));
            let x = Math.random(),
              pick = freq.length - 1;
            for (let i = 0; i < freq.length; i++) {
              x -= freq[i];
              if (x < 0) {
                pick = i;
                break;
              }
            }
            path = [...path, pick];
          }
          node = JSON.parse(engine.node(JSON.stringify(path)));
          nodes.push(node);
        }
        if (found && found.combos?.length) {
          self.postMessage({ type: "sample", runId, nodes, requestId: d.requestId });
          return;
        }
      }
      throw Error("No se encontró una decisión en esa calle siguiendo el equilibrio. Prueba otra calle o un flop nuevo.");
    }
    if (d.type === "explore" || d.type === "explore-line") {
      if (!engine || d.runId !== runId)
        throw Error("Recalcula esta solución para explorar nodos no guardados.");
      if (d.type === "explore") {
        self.postMessage({ type: "node", node: JSON.parse(engine.node(JSON.stringify(d.path))), runId });
        return;
      }
      // Recorre la línea histórica traduciendo tamaños al menú disponible.
      const walk = walkLine(engine, d.line);
      self.postMessage({
        type: "line",
        runId,
        nodes: walk.nodes,
        mapping: walk.mapping,
        ok: walk.ok,
        failedAt: walk.failedAt,
        message: walk.ok ? "" : `El paso ${(walk.failedAt ?? 0) + 1} de la línea histórica no tiene equivalente en el árbol resuelto.`,
      });
      return;
    }
    if (engine) engine.free();
    engine = null;
    runId = d.runId;
    unit = d.input.unit;
    const start = performance.now(),
      plans = solvePlans(d.input, d.autoSimplify, d.allowCompression);
    let chosen: any = null,
      lastMemory = "",
      failures: any[] = [];
    for (const plan of plans) {
      self.postMessage({
        type: "budget",
        message: "Preparando " + plan.reason.toLowerCase() + "…",
        betSizes: plan.input.betSizes,
        raiseSizes: plan.input.raiseSizes,
        compress: !!plan.input.compress,
      });
      try {
        engine = new Engine(JSON.stringify(plan.input));
        chosen = plan;
        break;
      } catch (error: any) {
        const message = String(error?.message || error);
        if (!isMemoryError(message)) throw error;
        failures.push({ betSizes: plan.input.betSizes, raiseSizes: plan.input.raiseSizes, compress: !!plan.input.compress, message });
        lastMemory = message;
      }
    }
    if (!chosen)
      throw Error(
        lastMemory +
          " Incluso el árbol de una apuesta sin raise supera el límite del motor actual. Reduce rangos con la matriz o empieza en turn/river; el board, bote y rake no se modifican automáticamente.",
      );
    let metrics: any;
    for (let i = 0; i < d.iterations; i += 10) {
      engine.step(Math.min(10, d.iterations - i));
      metrics = JSON.parse(engine.metrics());
      self.postMessage({
        type: "progress",
        done: metrics.iterations,
        total: d.iterations,
        metric: (metrics.nashConv / 2 / chosen.input.pot) * 100,
        memoryBytes: metrics.memoryBytes,
        compressed: metrics.compressed,
      });
      if (metrics.nashConv / 2 <= (d.tolerance / 100) * chosen.input.pot && !metrics.locked) break;
      if (performance.now() - start > (d.timeLimitMs || 60000)) break;
      await new Promise((r) => setTimeout(r, 0));
    }
    engine.finish();
    const root = JSON.parse(engine.node("[]"));
    self.postMessage({
      type: "result",
      result: {
        runId,
        input: chosen.input,
        requestedInput: d.input,
        memoryPlan: chosen.reason,
        memoryFailures: failures,
        metrics,
        root,
        nodes: { "[]": root },
        durationMs: performance.now() - start,
        created: new Date().toISOString(),
        engine: ENGINE_ID,
        sourceCommit: "9d1509fe5077d019825f833eed04b16d342dfda1",
        tolerance: d.tolerance,
      },
    });
  } catch (error: any) {
    self.postMessage({ type: "error", message: String(error?.message || error), runId: d.runId });
  }
};
