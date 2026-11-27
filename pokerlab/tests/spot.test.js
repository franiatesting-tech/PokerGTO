// Pruebas del modelo de spot. Usan un historial SINTÉTICO público y, si existe
// localmente, el historial privado (src/initial-data.json, fuera de git).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseHistory } from "../src/parser.js";
import { spotFromHand } from "../src/spot/from-history.ts";
import { snapshotAt, validateSpot, classifyDecision, heroDecisionIndexes } from "../src/spot/model.ts";
import { scenarioFromHistory, comboText } from "../src/spot/scenario.ts";
import { spotFromChart } from "../src/spot/from-chart.ts";
import { spotFromRun, semanticPath, matchAction } from "../src/spot/from-solver.ts";
import { madeHand, drawOf, blockerEffect, composition } from "../src/spot/hands.ts";
import { combosOfClass, handClassOf, engineCardId, engineCardFromId } from "../src/spot/cards.ts";

const hands = parseHistory(fs.readFileSync(new URL("./fixtures/synthetic-winamax.txt", import.meta.url), "utf8"));
const hu = spotFromHand({ ...hands[0], hero: "_Delo_" });
const mw = spotFromHand({ ...hands[1], hero: "_Delo_" });
const privatePath = new URL("../src/initial-data.json", import.meta.url);
const initial = fs.existsSync(privatePath) ? JSON.parse(fs.readFileSync(privatePath, "utf8")) : null;

test("synthetic hands: invariants hold and accounting squares", () => {
  assert.deepEqual(validateSpot(hu), []);
  assert.deepEqual(validateSpot(mw), []);
  assert.equal(hands[0].balance, 0);
  assert.equal(hands[0].summaryBalance, 0);
});

test("replay snapshot shows hero cards, hides rival cards and future board", () => {
  const callIdx = hu.events.findIndex((e) => e.kind === "action" && e.actor === "_Delo_" && e.street === "turn" && e.action === "call");
  const s = snapshotAt(hu, callIdx);
  assert.deepEqual(s.board, ["Ks", "7h", "2c", "9s"]);
  assert.deepEqual(s.heroCards, ["Ah", "Kd"]);
  assert.equal(s.visibleCards.Foxtrot, undefined, "rival cards must stay hidden before showdown");
  assert.equal(s.isHeroDecision, true);
  assert.equal(s.toCall, 10);
  assert.ok(Math.abs(s.pot - 29.5) < 1e-9);
  assert.ok(Math.abs(s.potOdds - 10 / 39.5) < 1e-9);
  // Stack efectivo: 10 € del héroe frente a 12 € del rival → 100 bb menos lo invertido.
  assert.ok(Math.abs(s.effectiveStack - 95.5) < 1e-9);
  // Tras el showdown las cartas del rival sí son visibles.
  const end = snapshotAt(hu, hu.events.length);
  assert.deepEqual(end.visibleCards.Foxtrot, ["9h", "9d"]);
  // Ningún snapshot anterior al river muestra la carta del river.
  for (let i = 0; i <= callIdx; i++) assert.ok(!snapshotAt(hu, i).board.includes("3d"));
});

test("coverage: preflop → reference, multiway → unsupported, HU postflop → proxy, never validated", () => {
  const ds = heroDecisionIndexes(hu).map((i) => classifyDecision(hu, i).status);
  // open preflop, c-bet flop, bet turn, call turn vs raise, check river
  assert.deepEqual(ds, ["reference", "proxy", "proxy", "proxy", "proxy"]);
  const mwFlop = heroDecisionIndexes(mw).find((i) => hu && mw.events[i].street === "flop");
  assert.equal(classifyDecision(mw, mwFlop).status, "unsupported");
});

test("scenario from history: flop-rooted tree, real line with cards, chart ranges", () => {
  const callIdx = hu.events.findIndex((e) => e.kind === "action" && e.actor === "_Delo_" && e.street === "turn" && e.action === "call");
  const charts = JSON.parse(fs.readFileSync(new URL("../src/preflop-charts.json", import.meta.url), "utf8")).charts;
  const sc = scenarioFromHistory(hu, callIdx, { charts });
  assert.equal(sc.origin.rootStreet, "flop", "HU from the flop: the tree starts on the flop");
  assert.equal(sc.input.board, "Ks 7h 2c");
  assert.equal(sc.input.pot, 5.5, "SB 0,5 + BTN 2,5 + BB 2,5");
  assert.equal(sc.input.stack, 97.5);
  assert.equal(sc.heroRole, "IP");
  assert.equal(sc.origin.oopPosition, "BB");
  assert.deepEqual(sc.line.map((l) => l.code), ["X", "B20", "C", "C:9s", "X", "B50", "R150"]);
  assert.deepEqual(sc.line.filter((l) => l.kind !== "card").map((l) => l.menuGuess), ["Pasar", "1/3 bote", "Igualar", "Pasar", "2/3 bote", "Subir 2/3"]);
  assert.equal(sc.decisionStep.code, "C");
  assert.deepEqual(sc.input.addedLines, []);
  assert.equal(sc.input.betSizes, "33%, 67%, 100%, 120%, a");
  assert.ok(sc.ranges.ok, "SRP BTN vs BB has reference ranges");
  assert.equal(sc.ranges.potType, "SRP");
  assert.match(sc.ranges.ip.source, /BTN/);
  assert.match(sc.ranges.oop.source, /BB vs BTN/);
  assert.ok(sc.input.ip.includes("AKs") && sc.input.oop.length > 20);
  assert.ok(sc.assumptions[0].startsWith("Rangos de llegada al flop"));
  assert.ok(sc.differences.some((d) => d.field === "Línea hasta la decisión" && d.status === "aproximado"));
  assert.throws(() => scenarioFromHistory(hu, heroDecisionIndexes(hu)[0]), /no se puede trasladar/);
  const generic = scenarioFromHistory(hu, callIdx);
  assert.equal(generic.ranges, null);
  assert.match(generic.assumptions[0], /SUPUESTOS/);
});

test("preflop chart spot: concrete valid combo of the class, no EV, sequence derived not invented", () => {
  const chart = { id: "x", group: "vs-open", name: "BB vs BTN", profile: "NL20", header: "BB VS BTN", sizing: "3bet a 10-12 bbs", stackBb: 100 };
  const s = spotFromChart(chart, "A3s", () => 0.99);
  assert.equal(handClassOf(s.heroCards), "A3s");
  assert.equal(s.heroCards[0][1], s.heroCards[1][1]);
  assert.match(s.heroComboNote, /1 de 4/);
  assert.ok(s.missing.includes("open-size"));
  const open = s.events.find((e) => e.kind === "action" && e.action === "raise");
  assert.equal(open.actor, "BTN");
  assert.equal(open.amountAdded, null, "the sheet does not fix the open size");
  assert.equal(JSON.stringify(s).includes('"ev"'), false);
  assert.deepEqual(validateSpot(s), []);
  const rfi = spotFromChart({ id: "r", group: "rfi", name: "CO", profile: "Genérico", header: "CO POSITION x3", stackBb: 100 }, "AA", () => 0);
  const folds = rfi.events.filter((e) => e.kind === "action" && e.action === "fold").map((e) => e.actor);
  assert.deepEqual(folds, ["UTG", "HJ"]);
  assert.equal(snapshotAt(rfi, rfi.decisionIndex).pot, 1.5);
});

test("solver path maps to semantic actions/cards with pot and stacks", () => {
  const run = {
    runId: "r1",
    input: { board: "Ks 7h 2c", pot: 10, stack: 90, rakeRate: 0.1, rakeCap: 25, unit: 10, bonus: 0 },
    nodes: {
      "[]": { path: [], board: ["Ks", "7h", "2c"], pot: 10, player: 0, investments: [0, 0], actions: [{ label: "Check", kind: "check", amount: 0 }, { label: "Bet 3.30 bb", kind: "bet", amount: 3.3 }] },
      "[1]": { path: [1], board: ["Ks", "7h", "2c"], pot: 13.3, player: 1, investments: [3.3, 0], actions: [{ label: "Fold", kind: "fold", amount: 0 }, { label: "Call", kind: "call", amount: 0 }, { label: "Raise a 9.90 bb", kind: "raise", amount: 9.9 }] },
      "[1,1]": { path: [1, 1], board: ["Ks", "7h", "2c"], pot: 16.6, chance: true, cards: [{ id: engineCardId("9s"), card: "9s" }] },
      [JSON.stringify([1, 1, engineCardId("9s")])]: { path: [1, 1, engineCardId("9s")], board: ["Ks", "7h", "2c", "9s"], pot: 16.6, player: 0, investments: [3.3, 3.3], actions: [{ label: "Check", kind: "check", amount: 0 }] },
    },
  };
  run.root = run.nodes["[]"];
  const path = [1, 1, engineCardId("9s")];
  assert.deepEqual(semanticPath(run, path).map((s) => s.label), ["OOP Bet 3.30 bb", "IP Call", "Turn 9s"]);
  const s = spotFromRun(run, path, { heroRole: "IP", heroCombo: ["Ah", "Kd"] });
  assert.deepEqual(validateSpot(s), []);
  assert.ok(s.missing.includes("previous-sequence"), "manual flop spot must not invent a preflop line");
  const snap = snapshotAt(s, s.decisionIndex);
  assert.deepEqual(snap.board, ["Ks", "7h", "2c", "9s"]);
  assert.ok(Math.abs(snap.pot - 16.6) < 1e-9);
  assert.ok(Math.abs(snap.stacks.IP - 86.7) < 1e-9);
  assert.equal(snap.actor, "OOP");
  assert.equal(matchAction(run.nodes["[1]"], { kind: "raise", amount: 9.9 }, 10), 2);
  assert.equal(engineCardFromId(engineCardId("Qd")), "Qd");
});

test("hand classes and draws come from the cards", () => {
  const b = ["Ks", "7h", "2c"];
  assert.equal(madeHand(["Kd", "Qc"], b), "top-pair");
  assert.equal(madeHand(["7d", "7c"], b), "set");
  assert.equal(madeHand(["Ad", "Ac"], b), "overpair");
  assert.equal(madeHand(["Kd", "7c"], b), "two-pair");
  assert.equal(madeHand(["Kd", "9c"], ["Ks", "7h", "7c"]), "top-pair", "board pair is not hero two pair");
  assert.equal(madeHand(["Ad", "Qc"], ["Ks", "Kh", "7c", "7d", "2s"]), "ace-high", "plays the board");
  assert.equal(drawOf(["As", "5s"], ["Ks", "7s", "2c"]), "nut-flush-draw");
  assert.equal(drawOf(["8d", "6c"], ["9s", "7h", "2c"]), "oesd");
  assert.equal(drawOf(["Jd", "Tc"], ["Ks", "9h", "2c"]), "gutshot");
  assert.equal(drawOf(["8s", "6s"], ["9s", "7s", "2c"]), "combo-draw");
});

test("blockers: holding the A of the flush suit removes nut flush combos", () => {
  const board = ["Ks", "7s", "2s", "3d"];
  const villain = [["As", "Qs"], ["As", "Js"], ["Qh", "Qd"], ["Jh", "Th"]].map((cards) => ({ cards, reach: 1 }));
  const e = blockerEffect(["As", "4h"], villain, board);
  assert.equal(e.total, 4);
  assert.equal(e.blocked, 2);
  assert.equal(e.share, 0.5);
  assert.equal(e.byGroup.strong.total, 2, "AsQs and AsJs are flushes");
  assert.equal(e.byGroup.strong.blocked, 2);
  const c = composition(villain, board);
  assert.equal(c.total, 4);
  assert.equal(c.weights.strong, 2);
});

test("private history: every hand validates, no future leakage, coverage counted honestly", { skip: !initial && "historial privado ausente (src/initial-data.json no está en git)" }, () => {
  const cov = {};
  let decisions = 0,
    scenarios = 0;
  for (const h of initial) {
    const s = spotFromHand(h);
    assert.deepEqual(validateSpot(s), [], h.id);
    let board = [];
    for (let i = 0; i <= s.events.length; i++) {
      const snap = snapshotAt(s, i);
      if (i > 0 && s.events[i - 1].kind === "street") board = s.events[i - 1].boardVisible;
      assert.deepEqual(snap.board, board, h.id + "@" + i);
      for (const seat of s.seats)
        if (!seat.isHero && snap.visibleCards[seat.id]) {
          const show = s.events.findIndex((e) => e.kind === "show" && e.actor === seat.id);
          assert.ok(show >= 0 && show < i, "rival cards visible before showdown " + h.id);
        }
    }
    for (const d of heroDecisionIndexes(s)) {
      decisions++;
      const c = classifyDecision(s, d).status;
      cov[c] = (cov[c] || 0) + 1;
      if (c === "proxy") {
        const sc = scenarioFromHistory(s, d);
        assert.ok(sc.input.pot > 0 && sc.input.stack >= 0, h.id);
        assert.deepEqual(sc.input.addedLines, [], h.id);
        assert.ok(sc.line.filter((l) => l.kind === "card").every((l) => /^[2-9TJQKA][cdhs]$/.test(l.card)), h.id);
        for (const l of [...sc.line, sc.decisionStep]) if (["bet", "raise"].includes(l.kind)) assert.ok(l.frac > 0 && Number.isFinite(l.frac), h.id);
        scenarios++;
      }
    }
  }
  assert.equal(decisions, 5475);
  assert.equal(cov.validated, undefined, "no decision is GTO-validated today");
  assert.equal(cov.reference + cov.unsupported + cov.proxy + (cov.insufficient || 0), 5475);
  assert.equal(scenarios, cov.proxy);
});

test("hero combo is written high rank first, as the engine requires", () => {
  assert.equal(comboText(["4h", "7h"]), "7h4h");
  assert.equal(comboText(["2c", "Kc"]), "Kc2c");
  assert.equal(comboText(["Ah", "Kd"]), "AhKd");
});

import { TEMPLATES, templateSpot } from "../src/practice/templates.ts";
test("practice templates: full preflop context, exact pot and stacks, chart ranges", () => {
  const charts = JSON.parse(fs.readFileSync(new URL("../src/preflop-charts.json", import.meta.url), "utf8")).charts;
  const pots = { "btn-bb": 5.5, "co-bb": 6.5, "co-btn": 7.5, "sb-bb": 6, "ep-bb": 6.5 };
  for (const t of TEMPLATES) {
    const { context, scenario } = templateSpot(t, ["Ks", "7h", "2c"], charts);
    assert.deepEqual(validateSpot(context), [], t.id);
    assert.equal(scenario.input.pot, pots[t.id], t.id);
    assert.equal(scenario.input.stack, 100 - t.open, t.id);
    const snap = snapshotAt(context, context.events.length);
    assert.equal(snap.active.length, 2, t.id);
    assert.deepEqual(snap.board, ["Ks", "7h", "2c"]);
    assert.ok(scenario.input.oop.split(",").length > 5 && scenario.input.ip.split(",").length > 5, t.id);
  }
  const btn = templateSpot(TEMPLATES[0], ["Ks", "7h", "2c"], charts);
  assert.equal(btn.scenario.origin.oopId, "BB");
  assert.equal(btn.scenario.origin.ipId, "BTN");
});
