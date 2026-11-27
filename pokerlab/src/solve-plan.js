// Planes de cálculo cuando el árbol no cabe en memoria. Orden:
// 1) árbol solicitado; 2) mismo árbol con almacenamiento comprimido (16 bits,
// conserva tamaños; ver docs/ENGINE_COMPRESSION.md); 3) árboles con menos
// tamaños opcionales (cambian el juego y sus EV: la UI lo declara).
// Nunca se tocan board, rangos, bote, stack, rake ni líneas añadidas.
const split = (s) =>
  String(s || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
export function solvePlans(input, autoSimplify = true, allowCompression = true) {
  const plans = [];
  const push = (inp, reason) => {
    if (plans.some((p) => p.input.betSizes === inp.betSizes && p.input.raiseSizes === inp.raiseSizes && !!p.input.compress === !!inp.compress)) return;
    plans.push({ input: inp, reason });
    if (allowCompression && !inp.compress)
      plans.push({ input: { ...inp, compress: true }, reason: reason + " (comprimido)" });
  };
  push({ ...input, compress: false }, "Árbol solicitado");
  if (!autoSimplify) return plans;
  const bets = split(input.betSizes),
    raises = split(input.raiseSizes);
  const base = bets.find((x) => x.toLowerCase() !== "a") || bets[0];
  if (!base) return plans;
  if (bets.length > 2) push({ ...input, compress: false, betSizes: [base, "a"].join(", ") }, "Una apuesta y all-in");
  if (bets.length > 1 || raises.length > 1)
    push({ ...input, compress: false, betSizes: base, raiseSizes: raises.slice(0, 1).join(", ") }, "Una apuesta y un raise");
  if (raises.length) push({ ...input, compress: false, betSizes: base, raiseSizes: "" }, "Una apuesta, sin raises opcionales");
  return plans;
}
export const isMemoryError = (e) =>
  /El árbol requiere [\d.,]+ MB\. Límite [\d.,]+ MB/.test(String(e));
