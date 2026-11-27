import React, { useMemo, useState } from "react";
import { Info, RotateCcw } from "lucide-react";
import {
  classes,
  legalClass,
  parseVisualRange,
  serializeVisualRange,
  updateClass,
  updateCombo,
} from "./range-model.js";
import { MatrixGrid } from "./spot/ui/MatrixGrid.tsx";

const key = (cards: string[]) => cards.slice().sort().join("");
export function RangeWorkbench({
  board,
  oop,
  ip,
  onChange,
}: {
  board: string;
  oop: string;
  ip: string;
  onChange: (role: "OOP" | "IP", value: string) => void;
}) {
  const [role, setRole] = useState<"OOP" | "IP">("OOP");
  const [selected, setSelected] = useState("AKs");
  const text = role === "OOP" ? oop : ip;
  const parsed = useMemo(() => {
    try {
      return { map: parseVisualRange(text, board), error: "" };
    } catch (e: any) {
      return { map: new Map(), error: e.message || String(e) };
    }
  }, [text, board]);
  const legal = useMemo(
    () => new Map(classes.map((h) => [h, legalClass(h, board)])),
    [board],
  );
  const shown = legal.get(selected) || [];
  const weights = shown.map((c) => parsed.map.get(key(c.cards))?.weight || 0);
  const average = weights.length
    ? weights.reduce((a, b) => a + b, 0) / weights.length
    : 0;
  const mixed = weights.some((x) => Math.abs(x - average) > 0.0001);
  const total = classes.reduce((n, h) => n + (legal.get(h)?.length || 0), 0);
  const sum = [...parsed.map.values()].reduce((n, c: any) => n + c.weight, 0);
  const apply = (next: Map<string, any>) =>
    onChange(role, serializeVisualRange(next, board));
  return (
    <section className="range-workbench" aria-label="Editor visual de rangos">
      <div className="range-workbench-head">
        <div>
          <b>Rangos de partida</b>
          <small>
            Son hipótesis editables para el spot, no rangos reconstruidos del
            historial.
          </small>
        </div>
        <span>
          {Math.round(sum * 10) / 10} / {total} combos ponderados
        </span>
      </div>
      <div
        className="range-role-tabs"
        role="group"
        aria-label="Jugador del rango"
      >
        {(["OOP", "IP"] as const).map((r) => (
          <button
            key={r}
            className={role === r ? "active" : ""}
            onClick={() => {
              setRole(r);
              setSelected("AKs");
            }}
            aria-pressed={role === r}
          >
            {r === "OOP" ? "Fuera de posición" : "En posición"}
          </button>
        ))}
      </div>
      {parsed.error && (
        <p className="error" role="alert">
          Rango inválido: {parsed.error}. Corrige el texto en «Pegar rango».
        </p>
      )}
      <MatrixGrid
        className="range-editor-grid"
        label={"Matriz del rango " + role + ": peso medio por clase"}
        selected={selected}
        onSelect={setSelected}
        cell={(h) => {
          const cs = legal.get(h) || [],
            n = cs.length,
            weight = n ? cs.reduce((s, c) => s + (parsed.map.get(key(c.cards))?.weight || 0), 0) / n : 0;
          return {
            disabled: !n,
            description: n ? `peso medio ${Math.round(weight * 100)} %` : "bloqueada por el board",
            style: { background: weight ? `hsl(115 42% ${16 + weight * 18}%)` : undefined, color: weight ? "#fff" : "#a9b6b0" },
          };
        }}
      />
      <div className="range-editor-detail">
        <div>
          <b>{selected}</b>
          <small>
            {shown.length} combos disponibles{mixed ? " · pesos distintos" : ""}
          </small>
        </div>
        <label>
          Peso de toda la clase <strong>{Math.round(average * 100)}%</strong>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={Math.round(average * 100)}
            disabled={!!parsed.error}
            onChange={(e) =>
              apply(
                updateClass(parsed.map, selected, board, +e.target.value / 100),
              )
            }
          />
        </label>
        <div className="range-class-actions">
          <button
            disabled={!!parsed.error}
            onClick={() => apply(updateClass(parsed.map, selected, board, 1))}
          >
            Añadir clase
          </button>
          <button
            disabled={!!parsed.error}
            onClick={() => apply(updateClass(parsed.map, selected, board, 0))}
          >
            <RotateCcw size={13} />
            Quitar
          </button>
        </div>
        <div className="range-combo-list">
          {shown.map((c) => {
            let w = parsed.map.get(key(c.cards))?.weight || 0;
            return (
              <button
                key={c.combo}
                className={w ? "active" : ""}
                disabled={!!parsed.error}
                onClick={() =>
                  apply(updateCombo(parsed.map, c.cards, w ? 0 : 1))
                }
                title="Alternar combo individual"
              >
                {c.combo}
                <small>{Math.round(w * 100)}%</small>
              </button>
            );
          })}
        </div>
      </div>
      <details className="range-text">
        <summary>Pegar o editar un rango en texto</summary>
        <textarea
          aria-label={"Rango " + role + " en texto"}
          value={text}
          onChange={(e) => onChange(role, e.target.value)}
          placeholder="QQ+,AKs:0.5,AsKh:0.25"
        />
        <p>
          <Info size={13} />
          Pesos 0–1. El editor conserva diferencias entre combos al serializar,
          excepto cartas bloqueadas por el board.
        </p>
      </details>
    </section>
  );
}
