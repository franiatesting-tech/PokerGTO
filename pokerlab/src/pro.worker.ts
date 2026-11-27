// Worker del motor (Rust/WASM AGPL, vendor b-inary modificado).
// Mensajes: estimate (memoria sin reservar), solve, explore (un nodo) y
// explore-line (sigue una línea {kind, amount} desde la raíz).
import init, { Engine, estimate } from "./engine/pokerlab_engine.js";
import wasmBase64 from "./engine/wasm-data";
import { solvePlans, isMemoryError } from "./solve-plan.js";
import { matchAction } from "./spot/from-solver.ts";

let engine: any = null,
  runId = "",
  unit = 10;
const wasmReady = init({
  module_or_path: Uint8Array.from(atob(wasmBase64), (c) => c.charCodeAt(0)),
});
const ENGINE_ID = "b-inary/DCFR+PokerLab-2.1.0";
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
          let path: number[] = [];
          let node = JSON.parse(g.node("[]"));
          for (const step of d.line) {
            const idx = matchAction(node, step, v.input.unit);
            if (idx < 0) throw Error("La línea histórica no existe en esta variante.");
            path = [...path, idx];
            node = JSON.parse(g.node(JSON.stringify(path)));
          }
          const key = (c: string[]) => c.slice().sort().join("");
          const combo = node.combos.find((c: any) => key(c.cards) === d.heroKey);
          if (!combo) throw Error("Tu combo no llega a este nodo en la variante.");
          const hist = matchAction(node, d.decisionStep, v.input.unit);
          if (hist < 0) throw Error("La acción tomada no existe en el árbol de la variante.");
          const best = combo.ev.indexOf(Math.max(...combo.ev));
          const tol = Math.max(0.01, m.nashConv);
          const gap = combo.ev[best] - combo.ev[hist];
          Object.assign(row, { bestLabel: node.actions[best].label, histLabel: node.actions[hist].label, gap, tolerance: tol, verdict: hist === best ? "best" : gap <= tol ? "indifferent" : "worse", nashConvPct: (m.nashConv / 2 / v.input.pot) * 100, iterations: m.iterations });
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
    if (d.type === "explore" || d.type === "explore-line") {
      if (!engine || d.runId !== runId)
        throw Error("Recalcula esta solución para explorar nodos no guardados.");
      if (d.type === "explore") {
        self.postMessage({ type: "node", node: JSON.parse(engine.node(JSON.stringify(d.path))), runId });
        return;
      }
      // Recorre la línea histórica: cada paso debe existir en el árbol resuelto.
      let path: number[] = [];
      const nodes: any[] = [];
      let node = JSON.parse(engine.node("[]"));
      nodes.push(node);
      for (const [k, step] of d.line.entries()) {
        const idx = matchAction(node, step, unit);
        if (idx < 0) {
          self.postMessage({ type: "line", runId, nodes, ok: false, failedAt: k, message: `El paso ${k + 1} de la línea histórica (${step.kind} ${step.amount || ""}) no existe en el árbol resuelto.` });
          return;
        }
        path = [...path, idx];
        node = JSON.parse(engine.node(JSON.stringify(path)));
        nodes.push(node);
      }
      self.postMessage({ type: "line", runId, nodes, ok: true });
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
