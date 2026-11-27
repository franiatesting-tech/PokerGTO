import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseHistory } from "../src/parser.js";
import { opportunityStats, coverageRows, coverageCounts, wilson } from "../src/analytics.ts";
import { explainCombo, evTolerance, actionComposition, rangeSummary } from "../src/spot/explain.ts";
import { schedule, dueItems, conceptProgress, BOX_INTERVAL_MS } from "../src/practice/srs.ts";

const hands = parseHistory(fs.readFileSync(new URL("./fixtures/synthetic-winamax.txt", import.meta.url), "utf8")).map((h) => ({ ...h, hero: "_Delo_" }));
const privatePath = new URL("../src/initial-data.json", import.meta.url);
const initial = fs.existsSync(privatePath) ? JSON.parse(fs.readFileSync(privatePath, "utf8")) : null;

test("opportunities carry numerator, denominator and Wilson interval", () => {
  const o = Object.fromEntries(opportunityStats(hands).map((x) => [x.id, x]));
  assert.equal(o.vpip.n, 2);
  assert.equal(o.vpip.k, 2);
  assert.equal(o.rfi.n, 2, "both hero first decisions are unopened pots outside the BB");
  assert.equal(o.rfi.k, 1, "limp is not an open raise");
  assert.equal(o.cbet.n, 1);
  assert.equal(o.cbet.k, 1);
  assert.equal(o.wtsd.n, 2);
  assert.equal(o.wtsd.k, 1);
  const w = wilson(1, 2);
  assert.ok(w.lo < 0.5 && w.hi > 0.5);
});

test("coverage never reports validated decisions and splits multiway", () => {
  const c = coverageCounts(coverageRows(hands));
  assert.equal(c.counts.validated, 0);
  assert.equal(c.counts.unsupported, 1);
  assert.equal(c.total, 7);
});

test("explanation is derived from numbers and classifies indifference with the measured tolerance", () => {
  const node = {
    path: [1], board: ["Ks", "7h", "2c", "9s"], pot: 39.5, player: 1, investments: [15, 5],
    actions: [{ label: "Fold", kind: "fold", amount: 0 }, { label: "Call", kind: "call", amount: 0 }, { label: "Raise a 40 bb", kind: "raise", amount: 40 }],
    combos: [
      { cards: ["Ah", "Kd"], combo: "AhKd", reach: 1, equity: 0.41, strategy: [0, 0.7, 0.3], ev: [0, 6.2, 6.195] },
      { cards: ["Ac", "Kd"], combo: "AcKd", reach: 1, equity: 0.43, strategy: [0, 0.8, 0.2], ev: [0, 6.6, 6.0] },
    ],
    opponent: [{ cards: ["9h", "9d"], reach: 1, equity: 0.8, ev: 20 }, { cards: ["Ah", "Qh"], reach: 1, equity: 0.2, ev: 1 }],
  };
  const run = { runId: "abc", engine: "test", input: { pot: 9.5, rakeRate: 0.1, rakeCap: 25, bonus: 0, betSizes: "50%", raiseSizes: "2.5x" }, metrics: { nashConv: 0.02, iterations: 300 }, tolerance: 0.5 };
  assert.equal(evTolerance(run), 0.02);
  const e = explainCombo({ run, node, combo: node.combos[0], chosen: 2 });
  assert.match(e.claim, /tolerancia/);
  assert.equal(e.verdict.kind, "indifferent");
  assert.ok(e.evidence.some((x) => x.includes("pot odds")));
  assert.ok(e.evidence.some((x) => x.includes("Bloqueo")), "blockers computed against opponent range");
  assert.ok(e.counterfactual.some((x) => x.includes("EV(call) − EV(fold)")));
  assert.equal(e.confidence.level, "low");
  const f = explainCombo({ run, node, combo: node.combos[1], chosen: 2 });
  assert.equal(f.verdict.kind, "worse");
  assert.ok(Math.abs(f.verdict.gap - 0.6) < 1e-9);
  const comp = actionComposition(node);
  assert.ok(Math.abs(comp.freq.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.equal(rangeSummary(node.opponent).nuts, 0.5);
});

test("spaced repetition: misses come back soon, hits climb boxes; concepts aggregate", () => {
  const now = 1_000_000;
  const a = schedule(undefined, "k", {}, false, now);
  assert.equal(a.box, 0);
  assert.equal(a.due, now + BOX_INTERVAL_MS[0]);
  const b = schedule(a, "k", {}, true, now);
  assert.equal(b.box, 1);
  assert.deepEqual(dueItems({ k: a }, now + BOX_INTERVAL_MS[0]).map((x) => x.key), ["k"]);
  const rows = conceptProgress([{ concepts: ["Turn", "IP"], correct: true, loss: 0 }, { concepts: ["Turn"], correct: false, loss: 0.5 }]);
  assert.deepEqual(rows[0], { concept: "Turn", n: 2, correct: 1, meanLoss: 0.25 });
});

test("private history: coverage totals 5475 decisions with 0 validated", { skip: !initial && "historial privado ausente" }, () => {
  const c = coverageCounts(coverageRows(initial));
  assert.equal(c.total, 5475);
  assert.equal(c.counts.validated, 0);
  const o = Object.fromEntries(opportunityStats(initial).map((x) => [x.id, x]));
  assert.ok(o.vpip.n > 3000 && o.vpip.n <= 3319);
});

import { sensitivityVariants, robustness } from "../src/spot/sensitivity.ts";
test("sensitivity variants only perturb ranges or sizes; robustness needs unanimous, unsimplified verdicts", () => {
  const input = { board: "Jd Ts Js 8c", oop: "KK,QQ,KhTc", ip: "KQs,JJ", pot: 18, stack: 108, betSizes: "33%, 75%, a", raiseSizes: "2.5x", rakeRate: 0.1, rakeCap: 1000, unit: 2, bonus: 0, addedLines: [["X", "B23"]] };
  const vs = sensitivityVariants(input, "OOP");
  assert.deepEqual(vs.map((v) => v.id), ["villain-wide", "hero-wide", "sizes"]);
  for (const v of vs) for (const k of ["board", "pot", "stack", "rakeRate", "rakeCap", "unit", "bonus"]) assert.equal(v.input[k], input[k]);
  for (const v of vs) assert.deepEqual(v.input.addedLines, input.addedLines);
  const base = { id: "base", verdict: "worse" };
  assert.equal(robustness([{ verdict: "worse" }, { verdict: "worse" }], base).robust, true);
  assert.equal(robustness([{ verdict: "worse" }, { verdict: "indifferent" }], base).robust, false);
  assert.equal(robustness([{ verdict: "worse" }, { error: "x" }], base).robust, false);
});

test("off-path lines (actions almost absent from the equilibrium) force low confidence", () => {
  const node = { path: [0, 3], board: ["Ks", "7h", "2c"], pot: 10, player: 0, investments: [0, 4], actions: [{ label: "Fold", kind: "fold", amount: 0 }, { label: "Call", kind: "call", amount: 0 }], combos: [{ cards: ["Ah", "Kd"], combo: "AhKd", reach: 1, equity: 0.7, strategy: [0, 1], ev: [0, 5] }] };
  const run = { input: { pot: 10, rakeRate: 0, betSizes: "33%", raiseSizes: "" }, metrics: { nashConv: 0.001, iterations: 500 }, tolerance: 0.5 };
  const ok = explainCombo({ run, node, combo: node.combos[0] });
  assert.equal(ok.confidence.level, "high");
  const off = explainCombo({ run, node, combo: node.combos[0], lineFreqs: [{ label: "IP Bet 4 bb", freq: 0.004 }] });
  assert.equal(off.confidence.level, "low");
  assert.match(off.confidence.reason, /casi ausentes del equilibrio/);
});

import { statsByPosition, winningsSeries } from "../src/analytics.ts";
test("tracker stats by position keep numerators and denominators; winnings split by showdown", () => {
  const { rows, total } = statsByPosition(hands);
  assert.equal(total.hands, 2);
  const btn = rows.find((r) => r.position === "BTN");
  assert.deepEqual(btn.pfr, { k: 1, n: 1 });
  assert.deepEqual(btn.cbet, { k: 1, n: 1 });
  assert.deepEqual(btn.wsd, { k: 0, n: 1 }, "hero lost the showdown");
  const s = winningsSeries(hands, "bb");
  assert.equal(s.length, 3);
  const last = s.at(-1);
  assert.ok(Math.abs(last.t - (last.sd + last.nsd)) < 1e-9);
});
