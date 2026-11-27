// Variantes razonables de un escenario para comprobar si la clasificación de una
// acción histórica es robusta. Solo cambian rangos o tamaños; nunca board, bote,
// stack, rake ni la línea histórica añadida.
import { expandRange } from "../solver.js";

const EXTRA_WIDE = ["ATs", "KTs", "QTs", "JTs", "T9s", "98s", "AQo", "KQo", "AJo", "77", "66"];
function widen(range: string, board: string[]): string {
  const present = new Set(
    (() => {
      try {
        return expandRange(range, board).map((c: any) => c.class);
      } catch {
        return [];
      }
    })(),
  );
  const add = EXTRA_WIDE.filter((c) => !present.has(c));
  return add.length ? range + "," + add.join(",") : range;
}

export interface Variant {
  id: string;
  label: string;
  change: string;
  input: any;
}
export function sensitivityVariants(input: any, heroRole: "OOP" | "IP" | null): Variant[] {
  const board = String(input.board).trim().split(/\s+/);
  const villain = heroRole === "OOP" ? "ip" : "oop";
  const hero = heroRole === "OOP" ? "oop" : "ip";
  const out: Variant[] = [];
  const wideV = widen(input[villain], board);
  if (wideV !== input[villain])
    out.push({ id: "villain-wide", label: "Rango rival más amplio", change: `${villain.toUpperCase()}: + ${wideV.slice(input[villain].length + 1)}`, input: { ...input, [villain]: wideV } });
  const wideH = widen(input[hero], board);
  if (wideH !== input[hero])
    out.push({ id: "hero-wide", label: "Tu rango más amplio", change: `${hero.toUpperCase()}: + ${wideH.slice(input[hero].length + 1)}`, input: { ...input, [hero]: wideH } });
  // Variante de tamaños DENTRO del menú: 1/3, bote y all-in frente al menú activo.
  const sizes = input.betSizes.replace(/\s/g, "") === "33%,100%,a" ? "33%, 67%, 100%, 120%, a" : "33%, 100%, a";
  out.push({ id: "sizes", label: "Otro subconjunto del menú", change: `apuestas ${input.betSizes} → ${sizes}`, input: { ...input, betSizes: sizes } });
  return out;
}

export interface SensitivityRow {
  id: string;
  label: string;
  change: string;
  bestLabel?: string;
  gap?: number;
  tolerance?: number;
  verdict?: "best" | "indifferent" | "worse";
  error?: string;
  simplified?: boolean;
}
export function robustness(rows: SensitivityRow[], base: SensitivityRow) {
  const all = [base, ...rows];
  const ok = all.filter((r) => r.verdict);
  const same = ok.filter((r) => (r.verdict === "worse") === (base.verdict === "worse")).length;
  const robust = ok.length === all.length && same === all.length && !all.some((r) => r.simplified);
  return {
    robust,
    same,
    total: all.length,
    text: robust
      ? `La clasificación (${base.verdict === "worse" ? "peor que la mejor acción" : "dentro de la mejor o indiferente"}) se mantiene en ${same}/${all.length} variantes. Sigue siendo condicional a rangos supuestos: no es un diagnóstico validado.`
      : `La clasificación cambia o no pudo calcularse en ${all.length - same}/${all.length} variantes: no es robusta y no se califica como error.`,
  };
}
