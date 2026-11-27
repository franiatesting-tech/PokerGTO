// Matriz 13×13 accesible (patrón WAI-ARIA APG «grid»): una sola parada de
// tabulación, flechas para moverse, Inicio/Fin por fila, Ctrl+Inicio/Fin para
// las esquinas, Intro/Espacio para seleccionar. Nunca 169 tabulaciones.
import React, { useRef, useState } from "react";
import { RANKS } from "../cards.ts";

export const classAt = (i: number, j: number) =>
  i === j ? RANKS[i] + RANKS[j] : i < j ? RANKS[i] + RANKS[j] + "s" : RANKS[j] + RANKS[i] + "o";

export interface MatrixCell {
  style?: React.CSSProperties;
  className?: string;
  /** Texto para lector de pantalla además de la clase (p. ej. «Bet 62 %, EV 3,1 bb»). */
  description?: string;
  disabled?: boolean;
  content?: React.ReactNode;
}
export function MatrixGrid({
  label,
  cell,
  selected,
  onSelect,
  className = "",
}: {
  label: string;
  cell: (cls: string) => MatrixCell;
  selected?: string | null;
  onSelect: (cls: string) => void;
  className?: string;
}) {
  const initial = (() => {
    for (let i = 0; i < 13; i++) for (let j = 0; j < 13; j++) if (classAt(i, j) === selected) return [i, j];
    return [0, 0];
  })();
  const [focus, setFocus] = useState<[number, number]>(initial as [number, number]);
  const ref = useRef<HTMLDivElement>(null);
  const move = (i: number, j: number) => {
    const ni = Math.max(0, Math.min(12, i)),
      nj = Math.max(0, Math.min(12, j));
    setFocus([ni, nj]);
    (ref.current?.querySelector(`[data-cell="${ni}-${nj}"]`) as HTMLElement | null)?.focus();
  };
  const onKey = (e: React.KeyboardEvent, i: number, j: number) => {
    const map: Record<string, () => void> = {
      ArrowRight: () => move(i, j + 1),
      ArrowLeft: () => move(i, j - 1),
      ArrowDown: () => move(i + 1, j),
      ArrowUp: () => move(i - 1, j),
      Home: () => (e.ctrlKey ? move(0, 0) : move(i, 0)),
      End: () => (e.ctrlKey ? move(12, 12) : move(i, 12)),
      PageUp: () => move(0, j),
      PageDown: () => move(12, j),
    };
    if (map[e.key]) {
      e.preventDefault();
      map[e.key]();
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const c = classAt(i, j);
      if (!cell(c).disabled) onSelect(c);
    }
  };
  return (
    <div ref={ref} className={"pl-matrix " + className} role="grid" aria-label={label} aria-rowcount={13} aria-colcount={13}>
      {Array.from({ length: 13 }, (_, i) => (
        <div role="row" key={i} className="pl-matrix-row" aria-rowindex={i + 1}>
          {Array.from({ length: 13 }, (_, j) => {
            const cls = classAt(i, j);
            const c = cell(cls);
            const isFocus = focus[0] === i && focus[1] === j;
            return (
              <div
                key={cls}
                role="gridcell"
                aria-colindex={j + 1}
                data-cell={`${i}-${j}`}
                tabIndex={isFocus ? 0 : -1}
                aria-selected={selected === cls}
                aria-disabled={c.disabled || undefined}
                aria-label={`${cls}${c.description ? ": " + c.description : c.disabled ? ": fuera del rango" : ""}`}
                className={"pl-cell " + (c.className || "") + (selected === cls ? " is-selected" : "") + (c.disabled ? " is-disabled" : "")}
                style={c.style}
                onClick={() => {
                  setFocus([i, j]);
                  if (!c.disabled) onSelect(cls);
                }}
                onKeyDown={(e) => onKey(e, i, j)}
              >
                {c.content ?? cls}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
