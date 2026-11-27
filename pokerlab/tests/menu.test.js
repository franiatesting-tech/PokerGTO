import test from "node:test";
import assert from "node:assert/strict";
import { pseudoHarmonic, translateAction, menuLabel, actionFraction, labelNode, streetBetsAlong, MENU_DEFAULT } from "../src/spot/menu.ts";

const S = [1 / 3, 2 / 3, 1, 1.2];
test("pseudo-harmonic mapping (Ganzfried & Sandholm 2013) between menu sizes", () => {
  // f(x) = ((B − x)(1 + A)) / ((B − A)(1 + x)); A si f ≥ 1/2.
  assert.equal(pseudoHarmonic(0.4, S), 1 / 3);
  assert.equal(pseudoHarmonic(0.5, S), 2 / 3, "f(0.5)=0.444 → 2/3");
  assert.equal(pseudoHarmonic(0.64, S), 2 / 3);
  assert.equal(pseudoHarmonic(0.85, S), 1);
  assert.equal(pseudoHarmonic(1.5, S), 1.2, "beyond the menu → largest available");
  assert.equal(pseudoHarmonic(0.1, S), 1 / 3);
});

test("labels follow the menu for bets, raises, all-in and basic actions", () => {
  const pot = 18;
  assert.equal(menuLabel({ kind: "fold", amount: 0 }, pot, 0, [0, 6]), "No ir");
  assert.equal(menuLabel({ kind: "check", amount: 0 }, pot, 0, [0, 0]), "Pasar");
  assert.equal(menuLabel({ kind: "call", amount: 0 }, pot, 0, [0, 6]), "Igualar 6 bb");
  assert.equal(menuLabel({ kind: "bet", amount: 12 }, pot, 0, [0, 0]), "2/3 bote · 12 bb");
  assert.equal(menuLabel({ kind: "bet", amount: 21.5 }, pot, 0, [0, 0]), "Overbet 120 % · 21,5 bb");
  // Rival apuesta 6 en bote 18 (pot ya incluye la apuesta: 24); subir bote = 6 + 30 = 36.
  assert.equal(actionFraction({ kind: "raise", amount: 36 }, 24, 0, [0, 6]), 1);
  assert.equal(menuLabel({ kind: "raise", amount: 36 }, 24, 0, [0, 6]), "Subir bote · a 36 bb");
  assert.equal(menuLabel({ kind: "allin", amount: 100 }, 24, 0, [0, 6]), "All-in · 100 bb");
});

test("historical sizes are translated to the closest available menu option", () => {
  const node = { pot: 18, player: 1, actions: [{ kind: "check", amount: 0 }, { kind: "bet", amount: 6 }, { kind: "bet", amount: 12 }, { kind: "bet", amount: 18 }, { kind: "allin", amount: 108 }] };
  const t = translateAction(node, { kind: "bet", amount: 11.5, frac: 11.5 / 18 }, [0, 0]);
  assert.equal(t.index, 2);
  assert.equal(t.exact, false);
  assert.match(t.toLabel, /2\/3 bote/);
  assert.equal(translateAction(node, { kind: "check", amount: 0 }, [0, 0]).index, 0);
  assert.equal(translateAction(node, { kind: "allin", amount: 108 }, [0, 0]).index, 4);
  assert.equal(translateAction(node, { kind: "call", amount: 0 }, [0, 0]).index, -1, "a call is never invented");
});

test("street bets and node labels from the cached path", () => {
  const nodes = {
    "[]": { path: [], pot: 18, player: 0, actions: [{ kind: "check", amount: 0 }, { kind: "bet", amount: 6 }] },
    "[1]": { path: [1], pot: 24, player: 1, actions: [{ kind: "fold", amount: 0 }, { kind: "call", amount: 0 }, { kind: "raise", amount: 36 }] },
  };
  assert.deepEqual(streetBetsAlong(nodes, [1]), [6, 0]);
  const n = labelNode(nodes, nodes["[1]"]);
  assert.deepEqual(n.actions.map((a) => a.label), ["No ir", "Igualar 6 bb", "Subir bote · a 36 bb"]);
  assert.equal(MENU_DEFAULT.betSizes, "33%, 67%, 100%, 120%, a");
});
