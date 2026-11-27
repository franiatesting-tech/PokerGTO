import fs from "node:fs";
import { solve, prepareGame } from "../src/solver.js";
const input = {
  board: "Ks 3s 9d 3c Qd",
  pot: 20,
  bet: 15,
  stack: 80,
  oop: "KK,QQ,99,AKs,AJs,ATs",
  ip: "KQs,KJs,QJs,JJ,TT",
  rake: 0,
};
let results = [];
for (const bet of [5, 15]) {
  let start = performance.now(),
    r = solve({ ...input, bet }, 10000);
  r.durationMs = performance.now() - start;
  r.created = new Date().toISOString();
  results.push(r);
}
fs.writeFileSync(
  "docs/solver-benchmarks.json",
  JSON.stringify(results, null, 2),
);
console.log(
  results.map((r) => ({
    bet: r.input.bet,
    ev: r.ev,
    exploitability: r.exploitability,
    pct: r.exploitabilityPct,
    ms: r.durationMs,
  })),
);
// Independent normal-form LP: 2 OOP combos, 2 IP combos => 16 pure policies each.
const tiny = { ...input, oop: "AsAh,7c6c", ip: "KcKh,JcJh" };
let g = prepareGame(tiny),
  n0 = 2 ** (2 * g.a.length),
  n1 = 2 ** (2 * g.b.length),
  payoff = [];
for (let p0 = 0; p0 < n0; p0++) {
  let row = [];
  for (let p1 = 0; p1 < n1; p1++) {
    let v = 0;
    for (const [i, j, q, sgn] of g.pairs) {
      let root = (p0 >> i) & 1,
        response = (p0 >> (g.a.length + i)) & 1,
        ipCheck = (p1 >> j) & 1,
        ipFacing = (p1 >> (g.b.length + j)) & 1;
      let terminal;
      if (root) terminal = ipFacing ? sgn * (g.pot / 2 + g.bet) : g.pot / 2;
      else if (!ipCheck) terminal = (sgn * g.pot) / 2;
      else terminal = response ? sgn * (g.pot / 2 + g.bet) : -g.pot / 2;
      v += q * terminal;
    }
    row.push(v);
  }
  payoff.push(row);
}
let r = solve(tiny, 20000);
fs.writeFileSync(
  "docs/independent-lp-input.json",
  JSON.stringify({
    input: tiny,
    payoff,
    cfr: r.ev,
    exploitability: r.exploitability,
  }),
);
