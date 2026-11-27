// Paleta de acciones ESTABLE: el mismo color significa la misma acción en la
// matriz, la cronología y los botones. Todos los tonos admiten texto blanco con
// contraste ≥ 4,5:1 (verificado en tests/palette.test.js). El color nunca va solo:
// siempre acompaña a una etiqueta de texto.
export const ACTION_COLORS = {
  fold: "#4a6a94",
  check: "#2e7d5b",
  call: "#1f6f6b",
  betSmall: "#8c6210",
  betMedium: "#a14d1a",
  betLarge: "#a3392a",
  raise: "#8e3a6d",
  allin: "#6e2a2a",
  post: "#4b5452",
  pending: "#3a4645",
} as const;

export type ActionLike = { kind: string; amount?: number | null };
/** Color según tipo y tamaño relativo al bote (bets: ≤40 %, ≤80 %, >80 %). */
export function actionColor(a: ActionLike, pot?: number | null): string {
  switch (a.kind) {
    case "fold":
      return ACTION_COLORS.fold;
    case "check":
      return ACTION_COLORS.check;
    case "call":
      return ACTION_COLORS.call;
    case "raise":
      return ACTION_COLORS.raise;
    case "allin":
      return ACTION_COLORS.allin;
    case "pending":
      return ACTION_COLORS.pending;
    case "post-sb":
    case "post-bb":
    case "post-ante":
      return ACTION_COLORS.post;
    case "bet": {
      const r = pot && a.amount ? a.amount / pot : 0.5;
      return r <= 0.4
        ? ACTION_COLORS.betSmall
        : r <= 0.8
          ? ACTION_COLORS.betMedium
          : ACTION_COLORS.betLarge;
    }
    default:
      return ACTION_COLORS.pending;
  }
}
/** Iconografía textual que acompaña al color (no depende de percibir el tono). */
export const ACTION_GLYPH: Record<string, string> = {
  fold: "✕",
  check: "✓",
  call: "=",
  bet: "↑",
  raise: "⇑",
  allin: "⤒",
  pending: "…",
};

export function relativeLuminance(hex: string) {
  const v = [0, 2, 4].map((i) => parseInt(hex.slice(1 + i, 3 + i), 16) / 255);
  const lin = v.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}
export function contrast(a: string, b: string) {
  const [x, y] = [relativeLuminance(a), relativeLuminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
