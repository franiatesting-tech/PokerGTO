// Repetición espaciada (cajas de Leitner) y progreso por concepto.
// Un ejercicio se repasa antes cuanto peor se respondió. Los conceptos se
// derivan del spot (calle, situación, rol, grupo de mano), no de etiquetas libres.
import { STREET_LABEL, snapshotAt, type StudySpot } from "../spot/model.ts";
import { GROUP_LABEL, strengthGroup } from "../spot/hands.ts";

export const BOX_INTERVAL_MS = [10 * 60e3, 24 * 3600e3, 3 * 24 * 3600e3, 7 * 24 * 3600e3, 21 * 24 * 3600e3];
export interface SrsItem {
  key: string;
  box: number; // 0..4
  due: number;
  seen: number;
  correct: number;
  last: number;
  drill: any; // instantánea completa para reabrir el ejercicio
}
export function schedule(prev: SrsItem | undefined, key: string, drill: any, correct: boolean, now = Date.now()): SrsItem {
  const box = correct ? Math.min(4, (prev?.box ?? -1) + 1) : 0;
  return {
    key,
    box,
    due: now + BOX_INTERVAL_MS[box],
    seen: (prev?.seen || 0) + 1,
    correct: (prev?.correct || 0) + (correct ? 1 : 0),
    last: now,
    drill,
  };
}
export const dueItems = (items: Record<string, SrsItem>, now = Date.now()) =>
  Object.values(items || {})
    .filter((x) => x.due <= now)
    .sort((a, b) => a.due - b.due);

export function postflopConcepts(spot: StudySpot, node: any, combo: any): string[] {
  const s = snapshotAt(spot, spot.decisionIndex ?? spot.events.length);
  const role = node.player === 0 ? "OOP" : "IP";
  const toCall = Math.max(0, (node.investments?.[node.player ^ 1] ?? 0) - (node.investments?.[node.player] ?? 0));
  const lastAction = [...spot.events.slice(0, spot.decisionIndex ?? 0)].reverse().find((e) => e.kind === "action");
  const situation = toCall > 0 ? "Frente a apuesta" : lastAction && lastAction.kind === "action" && lastAction.action === "check" && lastAction.street === s.street ? "Tras check" : "Primero en actuar";
  return [STREET_LABEL[s.street], situation, role, GROUP_LABEL[strengthGroup(combo.cards, node.board)]];
}
export function preflopConcepts(chart: any): string[] {
  return ["Preflop", chart.group === "rfi" ? "Open raise" : chart.group === "vs-open" ? "Frente a open" : chart.group === "rol" ? "Aislar limp" : chart.group === "vs-3bet" ? "Frente a 3bet" : "Frente a cold 4bet", chart.name.split(/\s|·/)[0]];
}
export interface ConceptRow {
  concept: string;
  n: number;
  correct: number;
  meanLoss: number | null;
}
export function conceptProgress(attempts: any[]): ConceptRow[] {
  const m = new Map<string, { n: number; correct: number; loss: number; lossN: number }>();
  for (const a of attempts) {
    for (const c of a.concepts || []) {
      const v = m.get(c) || { n: 0, correct: 0, loss: 0, lossN: 0 };
      v.n++;
      if (a.correct) v.correct++;
      if (Number.isFinite(a.loss)) {
        v.loss += a.loss;
        v.lossN++;
      }
      m.set(c, v);
    }
  }
  return [...m.entries()]
    .map(([concept, v]) => ({ concept, n: v.n, correct: v.correct, meanLoss: v.lossN ? v.loss / v.lossN : null }))
    .sort((a, b) => b.n - a.n);
}
