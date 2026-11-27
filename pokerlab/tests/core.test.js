import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import { parseHistory, aggregate, anonymize } from "../src/parser.js";
import {
  evaluate,
  expandRange,
  solve,
  prepareGame,
  analyze,
} from "../src/solver.js";
// Historial privado: solo existe en la copia local del usuario (fuera de git).
const initial = fs.existsSync("src/initial-data.json")
  ? JSON.parse(fs.readFileSync("src/initial-data.json", "utf8"))
  : null;
const PRIVATE = { skip: !initial && "historial privado ausente (src/initial-data.json no está en git)" };
const input = {
  board: "Ks 3s 9d 3c Qd",
  pot: 20,
  bet: 15,
  stack: 80,
  oop: "KK,QQ,99,AKs,AJs,ATs",
  ip: "KQs,KJs,QJs,JJ,TT",
  rake: 0,
};
test("3319 real hands reconcile cents, counts, bb and all decisions", PRIVATE, () => {
  const s = aggregate(initial);
  assert.equal(s.n, 3319);
  assert.equal(s.net, 228);
  assert.equal(s.decisions, 5475);
  assert.equal(s.invalid, 0);
  assert.ok(Math.abs(s.bb - 115.6) < 1e-8);
  assert.equal(initial.filter((h) => h.bb === 2).length, 2123);
  assert.equal(aggregate(initial.filter((h) => h.bb === 2)).net, 232);
  assert.equal(aggregate(initial.filter((h) => h.bb === 10)).net, -4);
  assert.equal(aggregate(initial.filter((h) => h.bonus)).net, 4917);
  assert.equal(new Set(initial.map((h) => h.id)).size, 3319);
});
test("every pot layer and summary balances including bonus and uncalled amounts", PRIVATE, () => {
  for (const h of initial) {
    assert.equal(
      h.potLayers.reduce((a, p) => a + p.amount, 0) + h.bonus,
      h.gross,
      h.id,
    );
    assert.equal(
      h.seats.reduce((a, s) => a + s.collected, 0) + h.rake,
      h.gross,
      h.id,
    );
    assert.equal(h.balance, 0, h.id);
    assert.equal(h.summaryBalance, 0, h.id);
  }
});
test("every hand: decision snapshots never contain future board cards", PRIVATE, () => {
  for (const h of initial) {
    for (const a of h.actions.filter((a) => a.before)) {
      assert.equal(
        a.before.board.length,
        { preflop: 0, flop: 3, turn: 4, river: 5 }[a.street],
        h.id,
      );
      assert.ok(!("cards" in a.before));
    }
  }
});
test("raise-to is incremental; current wager and call correct; explicit return supported", () => {
  let t = `Winamax Poker - Cash - HandId: #test - Holdem no limit (0.05€/0.10€) - 2026/11/25 00:21:39 UTC\nTable: 'test' 2-max (real money) Seat #1 is the button\nSeat 1: _Delo_ (10€)\nSeat 2: Other (10€)\n*** ANTE/BLINDS ***\n_Delo_ posts small blind 0.05€\nOther posts big blind 0.10€\nDealt to _Delo_ [As Ah]\n*** PRE-FLOP ***\n_Delo_ raises 0.20€ to 0.30€\nOther folds\nUncalled bet (0.20€) returned to _Delo_\n_Delo_ collected 0.20€ from pot\n*** SUMMARY ***\nTotal pot 0.20€ | No rake`;
  let [h] = parseHistory(t);
  assert.equal(h.net, 10);
  assert.equal(h.balance, 0);
  assert.equal(h.actions.find((a) => a.type === "raises").amount, 25);
  assert.equal(h.actions.find((a) => a.type === "raises").before.call, 5);
  assert.equal(h.position, "BTN/SB");
});
test("hash anonymization removes player identity and preserves values", PRIVATE, async () => {
  const h = structuredClone(initial[0]);
  h.raw = "unique source";
  h.hero = "Alice";
  h.seats[0].name = "Alice";
  h.seats[1].name = "Bob";
  h.actions[0].player = "Bob";
  await anonymize([h], "salt");
  assert.equal(h.hero, "Hero");
  assert.equal(h.seats[0].name, "Hero");
  assert.ok(h.actions[0].player.startsWith("Rival "));
  assert.equal(h.rawHash.length, 64);
  assert.equal(h.raw, undefined);
});
test("evaluator: wheel, full house, flush, straight flush and board tie", () => {
  const c = (s) => s.split(" ");
  assert.ok(
    evaluate(c("6s 5d 4c 3h 2c 9s Th")) > evaluate(c("As 2d 3c 4h 5c 9s Th")),
  );
  assert.ok(
    evaluate(c("As Ah Ad Kc Kd 2c 3s")) > evaluate(c("As Qs Ts 8s 3s 2c 7d")),
  );
  assert.ok(
    evaluate(c("As Ks Qs Js Ts 2d 3c")) > evaluate(c("Ac Ad Ah As Kd 3s 2d")),
  );
  assert.equal(
    evaluate(c("As Ks Qs Js Ts 2d 3c")),
    evaluate(c("As Ks Qs Js Ts 8h 7d")),
  );
  assert.throws(() => evaluate(c("As As Qs Js Ts 2d 3c")));
});
test("1326 combinations, weighted ranges, blocker removal and no double count", () => {
  let labels = [];
  for (const a of "AKQJT98765432")
    for (const b of "AKQJT98765432") {
      if (a === b) labels.push(a + b);
      else if ("AKQJT98765432".indexOf(a) < "AKQJT98765432".indexOf(b))
        labels.push(a + b);
    }
  assert.equal(expandRange(labels.join(",")).length, 1326);
  assert.equal(expandRange("AA").length, 6);
  assert.equal(expandRange("AKs").length, 4);
  assert.equal(expandRange("AKo").length, 12);
  assert.equal(expandRange("AA", ["As"]).length, 3);
  assert.equal(
    expandRange("AKs:0.5").every((c) => c.weight === 0.5),
    true,
  );
  assert.equal(expandRange("AA,AA").length, 6);
  assert.throws(() => expandRange("AsAs"));
});
test("solver validates unsupported rake, repeated board and large ranges", () => {
  assert.throws(() => prepareGame({ ...input, rake: 5 }));
  assert.throws(() => prepareGame({ ...input, board: "As As Qd 3c Ks" }));
  assert.throws(() => prepareGame({ ...input, bet: 90 }));
  assert.throws(() => prepareGame({ ...input, oop: "22+,A2+" }));
});
test("exact known winner river equilibrium has value half pot", () => {
  const r = solve(
    { ...input, board: "2s 4d 6c 8h Td", oop: "AsAh", ip: "KsKh" },
    10000,
  );
  assert.ok(Math.abs(r.ev - 10) < 0.01);
  assert.ok(r.exploitability < 0.01);
});
test("real combo solve converges, valid strategy sums and reproducibility", () => {
  const a = solve(input, 3000),
    b = solve(input, 3000);
  assert.deepEqual(a, b);
  assert.ok(a.exploitabilityPct < 0.5);
  assert.ok(a.nashConv >= 0);
  for (const c of a.nodes.flat()) {
    assert.ok(Math.abs(c.strategy.reduce((a, b) => a + b) - 1) < 1e-9);
    assert.ok(c.strategy.every((x) => x >= 0 && x <= 1));
  }
  const changed = solve({ ...input, bet: 5 }, 3000);
  assert.ok(Math.abs(a.ev - changed.ev) > 0.01);
  assert.notDeepEqual(
    a.nodes[0].map((c) => c.strategy),
    changed.nodes[0].map((c) => c.strategy),
  );
});
test("best response never has knowledge of hidden opponent combo", () => {
  const r = solve({ ...input, oop: "AsAh,7c6c", ip: "KcKh" }, 5000);
  assert.ok(r.br[0] >= r.ev - 1e-8);
  assert.ok(r.br[1] >= -r.ev - 1e-8);
  assert.ok(r.exploitabilityPct < 0.5);
});
