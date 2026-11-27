import { expandRange, handClass } from "./solver.js";

export const RANKS = "AKQJT98765432";
export const classes = RANKS.split("").flatMap((a, i) =>
  RANKS.split("").map((b, j) =>
    i === j ? a + b : i < j ? a + b + "s" : b + a + "o",
  ),
);
export function rangeBoard(board) {
  const cards = board
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean);
  return cards.filter((c) => /^[2-9TJQKA][cdhs]$/.test(c));
}
export function parseVisualRange(text, board = "") {
  return new Map(
    expandRange(text, rangeBoard(board)).map((c) => [
      c.cards.slice().sort().join(""),
      { cards: c.cards, weight: c.weight, class: c.class },
    ]),
  );
}
export function legalClass(hand, board = "") {
  return expandRange(hand, rangeBoard(board));
}
export function updateClass(range, hand, board, weight) {
  const next = new Map(range);
  for (const c of legalClass(hand, board)) {
    const key = c.cards.slice().sort().join("");
    if (weight > 0) next.set(key, { cards: c.cards, weight, class: hand });
    else next.delete(key);
  }
  return next;
}
export function updateCombo(range, cards, weight) {
  const key = cards.slice().sort().join("");
  const next = new Map(range);
  if (weight > 0) next.set(key, { cards, weight, class: handClass(cards) });
  else next.delete(key);
  return next;
}
export function serializeVisualRange(range, board = "") {
  const parts = [];
  for (const hand of classes) {
    const available = legalClass(hand, board);
    const actual = available.map(
      (c) => range.get(c.cards.slice().sort().join(""))?.weight || 0,
    );
    if (!actual.some(Boolean)) continue;
    const same = actual.every((x) => Math.abs(x - actual[0]) < 1e-6);
    if (same) {
      parts.push(
        hand + (actual[0] < 0.999999 ? ":" + Number(actual[0].toFixed(4)) : ""),
      );
      continue;
    }
    for (let i = 0; i < available.length; i++)
      if (actual[i] > 0) {
        const w = actual[i];
        parts.push(
          available[i].combo + (w < 0.999999 ? ":" + Number(w.toFixed(4)) : ""),
        );
      }
  }
  return parts.join(",");
}
