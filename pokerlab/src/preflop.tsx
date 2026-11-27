import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  Info,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import source from "./preflop-charts.json";
import { MatrixGrid } from "./spot/ui/MatrixGrid.tsx";

const groups = [
  {
    id: "rfi",
    title: "Abrir el bote",
    short: "Open raise",
    desc: "Nadie ha entrado antes. Elige posición para consultar qué manos abre la tabla.",
  },
  {
    id: "rol",
    title: "Aislar un limp",
    short: "ROL",
    desc: "Un jugador ha limpeado. La hoja distingue raise de aislamiento y respuestas condicionadas.",
  },
  {
    id: "vs-open",
    title: "Frente a un open",
    short: "Call / 3bet",
    desc: "Un rival abrió el bote. Elige ambos asientos y la versión de rake de la fuente.",
  },
  {
    id: "vs-cold4bet",
    title: "Frente a cold 4bet",
    short: "Después de 3bet",
    desc: "Un tercero hace cold 4bet después de tu 3bet. Comprueba el tamaño concreto de la hoja.",
  },
  {
    id: "vs-3bet",
    title: "Frente a 3bet",
    short: "Call / 4bet",
    desc: "Tú abriste y recibiste 3bet. Hay ramas diferenciadas por frecuencia y tamaño rival.",
  },
];
const combos = (h: string) => (h.length === 2 ? 6 : h.endsWith("s") ? 4 : 12);
const sourceColor = (code: string) =>
  code === "none"
    ? "#283330"
    : code.startsWith("FF")
      ? "#" + code.slice(2)
      : "#283330";
const lightText = (hex: string) => {
  const x = hex.replace("#", "");
  if (x.length !== 6) return false;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 < 125;
};
const valid = (cell: any) => cell.status === "hand" || cell.status === "fold";

export function PreflopLab({ onSolver, focus }: any) {
  const [group, setGroup] = useState("rfi");
  const [id, setId] = useState("rfi-13-52");
  const [hand, setHand] = useState("AKs");
  const [role, setRole] = useState<"OOP" | "IP">("IP");
  const [query, setQuery] = useState("");
  const [focusLabel, setFocusLabel] = useState("");
  const charts = source.charts as any[];
  // Llegada desde el replayer: abrir la tabla de la secuencia y la mano reales.
  React.useEffect(() => {
    if (!focus) return;
    const c = focus.chartId && charts.find((x) => x.id === focus.chartId);
    if (c) {
      setGroup(c.group);
      setId(c.id);
      setRole(c.name.startsWith("BB") || c.name.startsWith("SB") || c.name.startsWith("OOP") ? "OOP" : "IP");
    } else if (focus.group) setGroup(focus.group);
    if (focus.hand) setHand(focus.hand);
  }, [focus?.created]);
  const filtered = charts.filter((c) => c.group === group);
  const selected =
    charts.find((c) => c.id === id && c.group === group) || filtered[0];
  const profiles = [...new Set(filtered.map((c) => c.profile))] as string[];
  const variants = filtered.filter((c) => c.profile === selected.profile);
  const chosen =
    selected.matrix.find((x: any) => x.hand === hand) || selected.matrix[0];
  const byAction = useMemo(() => {
    let m = new Map<
      string,
      { label: string; classes: number; combos: number; color: string }
    >();
    for (const c of selected.matrix) {
      if (!valid(c)) continue;
      let label = c.label;
      let prev = m.get(label) || {
        label,
        classes: 0,
        combos: 0,
        color: sourceColor(c.color),
      };
      prev.classes++;
      prev.combos += combos(c.hand);
      m.set(label, prev);
    }
    return [...m.values()].sort((a, b) => b.combos - a.combos);
  }, [selected]);
  const unknown = selected.matrix.filter((x: any) => !valid(x)).length;
  const inferRole = (name: string): "OOP" | "IP" =>
    name.startsWith("BB") || name.startsWith("SB") || name.startsWith("OOP")
      ? "OOP"
      : "IP";
  const pick = (c: any) => {
    setId(c.id);
    setHand("AKs");
    setRole(inferRole(c.name));
    setQuery("");
    setFocusLabel("");
  };
  const chooseGroup = (v: string) => {
    setGroup(v);
    pick(charts.find((x) => x.group === v));
  };
  const transferable =
    chosen.status === "hand" &&
    selected.matrix.some(
      (x: any) => x.status === "hand" && x.label === chosen.label,
    );
  const transfer = () => {
    if (!transferable) return;
    const range = selected.matrix
      .filter((x: any) => x.status === "hand" && x.label === chosen.label)
      .map((x: any) => x.hand)
      .join(",");
    onSolver({
      range,
      role,
      note: `${selected.name} · ${selected.profile} · ${chosen.label} · 100 bb. Rango preflop de la hoja ZerosPoker: hipótesis inicial, no rango de llegada al flop. El rival conserva un rango de ejemplo que debes revisar.`,
    });
  };
  const findHand = () => {
    const h = query.trim().replace(/10/gi, "T").toUpperCase();
    const canonical =
      h.length === 2 ? h : h.slice(0, 2) + h.slice(2).toLowerCase();
    if (selected.matrix.some((c: any) => c.hand === canonical)) {
      setHand(canonical);
      document
        .getElementById("pf-detail")
        ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };
  return (
    <div className="pf-page pf-fast">
      <header className="pf-fast-heading">
        <div>
          <span className="eyebrow">BIBLIOTECA · 100 BB</span>
          <h1>
            Rangos preflop<span>.</span>
          </h1>
          <p>
            Elige la acción previa y tu posición; consulta la matriz
            directamente.
          </p>
        </div>
        <span className="pf-count">46 tablas</span>
      </header>
      {focus && (
        <div className="notice">
          <Info size={16} />
          <span>
            {focus.chartId
              ? `Tabla abierta desde tu mano (${focus.theme?.position}${focus.theme?.villain ? " vs " + focus.theme.villain : ""}, ${focus.hand}). Es una referencia cualitativa, no el análisis GTO de esa decisión.`
              : `No hay una tabla de la hoja para esta secuencia (${focus.theme?.position}${focus.theme?.villain ? " vs " + focus.theme.villain : ""}). No se sustituye por otra parecida.`}
          </span>
        </div>
      )}
      <section className="pf-quickbar" aria-label="Seleccionar spot">
        <div className="pf-quick-label">
          <SlidersHorizontal size={16} />
          <b>Spot</b>
          <span>{groups.find((g) => g.id === group)?.desc}</span>
        </div>
        <div className="pf-tabs" role="group" aria-label="Secuencia preflop">
          {groups.map((g) => (
            <button
              key={g.id}
              className={group === g.id ? "active" : ""}
              onClick={() => chooseGroup(g.id)}
              aria-pressed={group === g.id}
            >
              {g.short}
            </button>
          ))}
        </div>
        <div className="pf-fast-selectors">
          {profiles.length > 1 && (
            <div className="pf-profile-tabs">
              <small>Perfil de la hoja</small>
              {profiles.map((p) => (
                <button
                  key={p}
                  className={p === selected.profile ? "active" : ""}
                  onClick={() => pick(filtered.find((c) => c.profile === p))}
                  aria-pressed={p === selected.profile}
                >
                  {p}
                </button>
              ))}
            </div>
          )}
          <label className="pf-variant">
            Posición y secuencia
            <select
              value={selected.id}
              onChange={(e) =>
                pick(charts.find((c) => c.id === e.target.value))
              }
            >
              {variants.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.sizing ? " · " + c.sizing : ""}
                </option>
              ))}
            </select>
          </label>
          {variants.length <= 8 && (
            <div className="pf-variant-chips">
              {variants.map((c) => (
                <button
                  key={c.id}
                  className={selected.id === c.id ? "active" : ""}
                  onClick={() => pick(c)}
                  aria-pressed={selected.id === c.id}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
      <section className="pf-workspace">
        <div className="pf-matrix-panel">
          <div className="pf-panel-title">
            <div>
              <span className="eyebrow">
                {groups.find((g) => g.id === group)?.short.toUpperCase()} ·{" "}
                {selected.profile}
              </span>
              <h2>{selected.name}</h2>
              <p>
                {selected.stackBb} bb
                {selected.sizing ? " · " + selected.sizing : ""}
              </p>
            </div>
            <div className="pf-source-chip">Fuente XLSX</div>
          </div>
          <div className="pf-suit-rule">
            <span>Arriba: suited</span>
            <span>Diagonal: parejas</span>
            <span>Abajo: offsuit</span>
          </div>
          <MatrixGrid
            className="pf-matrix"
            label={"Rango " + selected.name + " · " + selected.profile}
            selected={hand}
            onSelect={setHand}
            cell={(h) => {
              const cell = selected.matrix.find((c: any) => c.hand === h);
              if (!cell) return { disabled: true };
              const shown = valid(cell),
                bg = shown ? sourceColor(cell.color) : "#293232";
              return {
                description: shown ? cell.label : cell.status === "annotation" ? "nota impresa en la hoja, sin acción" : "sin acción verificable",
                className: (!shown ? "is-unreadable " : "") + (focusLabel && cell.label !== focusLabel ? "is-dimmed" : ""),
                style: { backgroundColor: bg, color: shown ? (lightText(bg) ? "#fff" : "#14201b") : "#a8b5ad", textShadow: "none" },
              };
            }}
          />
          <div className="pf-search">
            <Search size={17} />
            <input
              aria-label="Buscar mano preflop"
              placeholder="Buscar mano · A5s"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && findHand()}
            />
            <button onClick={findHand}>Buscar</button>
          </div>
          <div className="pf-color-key">
            <div>
              <b>Filtra por acción</b>
              {focusLabel && (
                <button onClick={() => setFocusLabel("")}>Mostrar todas</button>
              )}
            </div>
            <div className="pf-key-scroll">
              {byAction.map((x) => (
                <button
                  key={x.label}
                  onClick={() =>
                    setFocusLabel(focusLabel === x.label ? "" : x.label)
                  }
                  className={focusLabel === x.label ? "active" : ""}
                  aria-pressed={focusLabel === x.label}
                >
                  <i style={{ background: x.color }} />
                  {x.label}
                  <small>{x.classes}</small>
                </button>
              ))}
            </div>
          </div>
          <p className="pf-limits">
            <Info size={15} />
            Tabla orientativa de ZerosPoker, no solve GTO con rake Winamax. No
            hay frecuencias ni EV en el Excel.
          </p>
          {selected.annotations.length > 0 && (
            <details className="pf-annotations">
              <summary>
                {selected.annotations.length} anotaciones impresas sobre la
                matriz
              </summary>
              <p>
                Son leyendas o notas de la hoja, no manos. Las coordenadas
                tapadas no se cuentan como rango ni como fold.
              </p>
              <div>
                {selected.annotations.map((a: any) => (
                  <span key={a.cell}>
                    <b>{a.cell}</b> {a.text}
                  </span>
                ))}
              </div>
            </details>
          )}
        </div>
        <aside className="pf-inspector" id="pf-detail">
          <div className="pf-inspector-top">
            <span className="eyebrow">LA MANO SELECCIONADA</span>
            <div className="pf-hand">
              <b>{hand}</b>
              <span>
                {combos(hand)} combos
                <br />
                {hand.length === 2
                  ? "Pareja"
                  : hand.endsWith("s")
                    ? "Mismo palo"
                    : "Distinto palo"}
              </span>
            </div>
          </div>
          <div className="pf-decision">
            <small>INDICACIÓN DE LA FUENTE</small>
            <b>
              <i
                style={{
                  background: valid(chosen)
                    ? sourceColor(chosen.color)
                    : "#63746c",
                }}
              />
              {chosen.label}
            </b>
            <p>
              {valid(chosen)
                ? "Categoría cualitativa de la tabla. No expresa una frecuencia mixta ni el EV de esta mano."
                : chosen.status === "annotation"
                  ? "Una leyenda o nota ocupa esta coordenada. No hay una acción para esta mano en el Excel."
                  : "La casilla no identifica una acción verificable para esta mano."}
            </p>
            <span>Celda {chosen.cell}</span>
          </div>
          {chosen.status === "annotation" && (
            <p className="pf-note-quote">
              Nota en la hoja: «
              {
                selected.annotations.find((a: any) => a.cell === chosen.cell)
                  ?.text
              }
              »
            </p>
          )}
          <div className="pf-inspector-legend">
            <h3>Reparto por acción</h3>
            <p>Clases clasificadas en la hoja, no frecuencias GTO.</p>
            {byAction
              .filter((x) => x.label !== "Fold / sin acción indicada")
              .map((x) => (
                <div key={x.label}>
                  <i style={{ background: x.color }} />
                  <span>{x.label}</span>
                  <b>{x.classes} clases</b>
                </div>
              ))}
            {unknown > 0 && (
              <div className="pf-anomaly">
                <span>
                  {unknown} coordenadas sin acción de mano verificable,
                  incluidas notas
                </span>
              </div>
            )}
          </div>
          <div className="pf-source">
            <BookOpen size={17} />
            <div>
              <b>Fuente y procedencia</b>
              <p>
                ZerosPoker · «Tablas juego preflop 100bbs (deepstack)». Hoja
                aportada por el usuario; consulta de estudio después de jugar.
                Conservamos las categorías y sus condiciones. Sin afiliación.
              </p>
            </div>
          </div>
          <div className="pf-transfer">
            <b>Usar esta categoría en el solver</b>
            <p>
              Se cargan las manos de la misma categoría que {hand} como rango
              inicial. Elige si jugará fuera o dentro de posición. Revisa el
              rango rival y el board antes de calcular.
            </p>
            <div>
              <button
                className={role === "OOP" ? "active" : ""}
                onClick={() => setRole("OOP")}
              >
                OOP
              </button>
              <button
                className={role === "IP" ? "active" : ""}
                onClick={() => setRole("IP")}
              >
                IP
              </button>
            </div>
          </div>
          <button
            className="pf-next"
            disabled={!transferable}
            onClick={transfer}
          >
            Cargar rango como hipótesis <ArrowRight size={16} />
          </button>
        </aside>
      </section>
      <button
        className="pf-mobile-selection"
        onClick={() =>
          document
            .getElementById("pf-detail")
            ?.scrollIntoView({ behavior: "smooth", block: "start" })
        }
        aria-label={"Ver detalle de " + hand}
      >
        <b>{hand}</b>
        <span>{chosen.label}</span>
        <ChevronRight size={16} />
      </button>
    </div>
  );
}
