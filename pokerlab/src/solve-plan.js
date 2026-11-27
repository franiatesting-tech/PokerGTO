// Planes de cálculo dentro del MENÚ de PokerLab (src/spot/menu.ts). Orden:
// subconjunto más rico del menú que el usuario haya activado → su versión con
// almacenamiento comprimido (mismo árbol) → subconjuntos más simples.
// Nunca se añaden tamaños fuera del menú ni se tocan board, rangos, bote,
// stack, rake o bonus.
import { MENU_PLANS, engineToSizes, sizesToEngine } from "./spot/menu.ts";

export function solvePlans(input, autoSimplify = true, allowCompression = true) {
  const wantBets = engineToSizes(input.betSizes);
  const wantRaises = engineToSizes(input.raiseSizes);
  const plans = [];
  const push = (betSizes, raiseSizes, reason) => {
    if (!betSizes) return;
    for (const compress of allowCompression ? [false, true] : [false]) {
      if (plans.some((p) => p.input.betSizes === betSizes && p.input.raiseSizes === raiseSizes && !!p.input.compress === compress)) continue;
      plans.push({ input: { ...input, betSizes, raiseSizes, compress }, reason: reason + (compress ? " (comprimido)" : "") });
    }
  };
  push(sizesToEngine(wantBets), sizesToEngine(wantRaises), "Árbol solicitado");
  if (!autoSimplify) return plans;
  for (const p of MENU_PLANS) {
    const bets = p.bets.filter((s) => wantBets.includes(s));
    const raises = p.raises.filter((s) => wantRaises.includes(s));
    if (!bets.length) continue;
    push(sizesToEngine(bets), sizesToEngine(raises), p.reason);
  }
  return plans;
}
export const isMemoryError = (e) =>
  /El árbol requiere [\d.,]+ MB\. Límite [\d.,]+ MB|Too many nodes/.test(String(e));
