import test from "node:test";
import assert from "node:assert/strict";
import { solvePlans, isMemoryError } from "../src/solve-plan.js";
const input = { board: "Ks 3s 9d", oop: "KK", ip: "QQ", pot: 6.5, stack: 100, betSizes: "33%, 75%, a", raiseSizes: "2.5x", rakeRate: 0.1, rakeCap: 25, unit: 10, bonus: 0, addedLines: [["X", "B50"]] };
test("memory fallback preserves cards, ranges, pot, stack, rake and added lines", () => {
  const plans = solvePlans(input);
  assert.deepEqual(plans.map((p) => p.reason), [
    "Árbol solicitado",
    "Árbol solicitado (comprimido)",
    "Una apuesta y all-in",
    "Una apuesta y all-in (comprimido)",
    "Una apuesta y un raise",
    "Una apuesta y un raise (comprimido)",
    "Una apuesta, sin raises opcionales",
    "Una apuesta, sin raises opcionales (comprimido)",
  ]);
  for (const p of plans)
    for (const k of ["board", "oop", "ip", "pot", "stack", "rakeRate", "rakeCap", "unit", "bonus"]) assert.equal(p.input[k], input[k]);
  for (const p of plans) assert.deepEqual(p.input.addedLines, input.addedLines);
  assert.equal(plans[1].input.betSizes, input.betSizes, "compression keeps the requested tree");
});
test("compression and simplification can be disabled; memory error text is recognised", () => {
  assert.deepEqual(solvePlans(input, false, false).map((p) => p.reason), ["Árbol solicitado"]);
  assert.deepEqual(solvePlans(input, true, false).length, 4);
  assert.ok(isMemoryError("El árbol requiere 573.1 MB. Límite 192 MB; reduce rangos"));
});
