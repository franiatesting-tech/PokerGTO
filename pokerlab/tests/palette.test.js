import test from "node:test";
import assert from "node:assert/strict";
import { ACTION_COLORS, contrast } from "../src/spot/ui/palette.ts";

test("action palette keeps white text at WCAG AA contrast (≥ 4.5:1)", () => {
  for (const [name, hex] of Object.entries(ACTION_COLORS))
    assert.ok(contrast(hex, "#ffffff") >= 4.5, `${name} ${hex} → ${contrast(hex, "#ffffff").toFixed(2)}`);
});
test("key text tokens meet AA on the app background", () => {
  const bg = "#101617", panel = "#182020";
  for (const fg of ["#e8eee9", "#a9b6b0", "#b5f36e"]) {
    assert.ok(contrast(fg, bg) >= 4.5, fg);
    assert.ok(contrast(fg, panel) >= 4.5, fg);
  }
});

test("new Midnight theme text and primary button meet AA", () => {
  assert.ok(contrast("#e8eef5", "#131a24") >= 4.5);
  assert.ok(contrast("#9fb0c3", "#131a24") >= 4.5);
  assert.ok(contrast("#9fb0c3", "#070a0f") >= 4.5);
  assert.ok(contrast("#062b16", "#4ade80") >= 4.5);
});
