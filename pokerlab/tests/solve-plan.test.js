import test from "node:test";
import assert from "node:assert/strict";
import { solvePlans, isMemoryError } from "../src/solve-plan.js";
import { MENU_DEFAULT, isMenuSizes } from "../src/spot/menu.ts";
const input = { board: "Ks 3s 9d", oop: "KK", ip: "QQ", pot: 6.5, stack: 100, ...MENU_DEFAULT, rakeRate: 0.1, rakeCap: 25, unit: 10, bonus: 0, addedLines: [] };
test("every memory plan stays inside the PokerLab menu and keeps the spot", () => {
  const plans = solvePlans(input);
  assert.equal(plans[0].reason, "Árbol solicitado");
  assert.equal(plans[0].input.betSizes, "33%, 67%, 100%, 120%, a");
  assert.equal(plans[1].input.compress, true, "compressed copy of the same tree comes second");
  for (const p of plans) {
    assert.ok(isMenuSizes(p.input.betSizes), p.input.betSizes);
    assert.ok(p.input.raiseSizes === "" || isMenuSizes(p.input.raiseSizes), p.input.raiseSizes);
    for (const k of ["board", "oop", "ip", "pot", "stack", "rakeRate", "rakeCap", "unit", "bonus"]) assert.equal(p.input[k], input[k]);
  }
  assert.equal(plans.at(-1).input.betSizes, "67%");
});
test("plans never re-add sizes the user switched off", () => {
  const plans = solvePlans({ ...input, betSizes: "33%, 100%, a", raiseSizes: "a" });
  for (const p of plans) {
    assert.ok(!p.input.betSizes.includes("67%") && !p.input.betSizes.includes("120%"), p.input.betSizes);
    assert.ok(["a", ""].includes(p.input.raiseSizes), p.input.raiseSizes);
  }
  assert.deepEqual(solvePlans(input, false, false).map((p) => p.reason), ["Árbol solicitado"]);
  assert.ok(isMemoryError("El árbol requiere 573.1 MB. Límite 192 MB; reduce rangos"));
  assert.ok(isMemoryError("Too many nodes"));
});
