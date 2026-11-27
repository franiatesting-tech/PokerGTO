// Mide en Node el WASM real: estimación de memoria (normal/comprimida) y un
// solve real con y sin compresión. Resultado en docs/engine-benchmarks.json.
import fs from "node:fs";
import { initSync, Engine, estimate } from "../src/engine/pokerlab_engine.js";
import { solvePlans } from "../src/solve-plan.js";
initSync({ module: fs.readFileSync(new URL("../src/engine/pokerlab_engine_bg.wasm", import.meta.url)) });
const MB = (b) => Math.round((b / 1048576) * 10) / 10;
const flop = {
  board: "Ks 3s 9d", oop: "KK,QQ,99,AKs,AJs,ATs", ip: "KQs,KJs,QJs,JJ,TT", pot: 6.5, stack: 100,
  betSizes: "33%, 75%, a", raiseSizes: "2.5x", rakeRate: 0.1, rakeCap: 25, unit: 10, bonus: 0, roundRake: true, addedLines: [], locked: [],
};
const out = { date: new Date().toISOString(), wasmSha256: fs.readFileSync("docs/engine-wasm.sha256", "utf8").split(" ")[0], estimates: [], solves: [] };
for (const plan of solvePlans(flop, true)) {
  const e = JSON.parse(estimate(JSON.stringify(plan.input)));
  out.estimates.push({ plan: plan.reason, betSizes: plan.input.betSizes, raiseSizes: plan.input.raiseSizes, uncompressedMB: MB(e.uncompressed), compressedMB: MB(e.compressed) });
}
function solve(input, iterations) {
  const t = performance.now();
  const g = new Engine(JSON.stringify(input));
  let m;
  for (let i = 0; i < iterations; i += 10) {
    g.step(10);
    m = JSON.parse(g.metrics());
  }
  g.finish();
  const root = JSON.parse(g.node("[]"));
  g.free();
  return { ms: Math.round(performance.now() - t), metrics: m, root };
}
const cases = [
  { name: "Flop Ks3s9d · una apuesta 33 % sin raise", input: { ...flop, betSizes: "33%", raiseSizes: "" }, iterations: 200 },
  { name: "Flop Ks3s9d · 33 % + all-in, raise 2.5x", input: { ...flop, betSizes: "33%, a", raiseSizes: "2.5x" }, iterations: 200 },
  { name: "Turn Ks3s9d3c · 50 %/a, raise 2.5x", input: { ...flop, board: "Ks 3s 9d 3c", pot: 14, stack: 94, betSizes: "50%, a" }, iterations: 300 },
];
for (const c of cases) {
  const a = solve({ ...c.input, compress: false, memoryLimitMb: 1024 }, c.iterations);
  const b = solve({ ...c.input, compress: true, memoryLimitMb: 1024 }, c.iterations);
  let maxEv = 0, maxEvPlayed = 0, maxMixed = 0, maxFreq = 0;
  const bm = new Map(b.root.combos.map((x) => [x.combo, x]));
  const mixed = (c) => c.ev.reduce((s, v, k) => s + v * c.strategy[k], 0);
  for (const x of a.root.combos) {
    const y = bm.get(x.combo);
    x.ev.forEach((v, k) => {
      const d = Math.abs(v - y.ev[k]);
      maxEv = Math.max(maxEv, d);
      // EV de acciones realmente jugadas (≥ 5 %): las demás convergen más lento.
      if (x.strategy[k] >= 0.05) maxEvPlayed = Math.max(maxEvPlayed, d);
    });
    maxMixed = Math.max(maxMixed, Math.abs(mixed(x) - mixed(y)));
    x.strategy.forEach((v, k) => (maxFreq = Math.max(maxFreq, Math.abs(v - y.strategy[k]))));
  }
  out.solves.push({
    case: c.name, iterations: c.iterations,
    plain: { ms: a.ms, memoryMB: MB(a.metrics.memoryBytes), nashConvHalfPctPot: (a.metrics.nashConv / 2 / c.input.pot) * 100 },
    compressed: { ms: b.ms, memoryMB: MB(b.metrics.memoryBytes), nashConvHalfPctPot: (b.metrics.nashConv / 2 / c.input.pot) * 100 },
    rootActions: a.root.actions.map((x) => x.label), rootCombos: a.root.combos.length, opponentCombos: a.root.opponent.length,
    maxComboEvDiffBb: maxEv, maxPlayedActionEvDiffBb: maxEvPlayed, maxMixedEvDiffBb: maxMixed, maxFrequencyDiff: maxFreq,
  });
}
fs.writeFileSync("docs/engine-benchmarks.json", JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 1));
