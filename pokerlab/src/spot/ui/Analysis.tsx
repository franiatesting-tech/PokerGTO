// Paneles de análisis de un nodo resuelto: acciones del combo con EV y
// frecuencia, barras EV con origen común, composición del rango por acción,
// distribución de equity de ambos rangos y explicación trazable.
import React from "react";
import { actionColor } from "./palette.ts";
import { actionComposition, rangeSummary, type Explanation } from "../explain.ts";
import { GROUP_LABEL, GROUP_ORDER, type StrengthGroup } from "../hands.ts";
import { fmtBb } from "./SpotStudio.tsx";

const pc = (x: number, d = 0) => new Intl.NumberFormat("es-ES", { maximumFractionDigits: d }).format(x * 100) + " %";
const GROUP_COLOR: Record<StrengthGroup, string> = {
  strong: "#2e7d5b",
  medium: "#1f6f6b",
  weak: "#4a6a94",
  draw: "#8c6210",
  air: "#4b5452",
};

export function EvBars({ actions, ev, pot, chosen, best }: { actions: any[]; ev: number[]; pot: number; chosen?: number | null; best: number }) {
  const lo = Math.min(0, ...ev),
    hi = Math.max(0, ...ev);
  const span = hi - lo || 1;
  const x = (v: number) => ((v - lo) / span) * 100;
  return (
    <div className="ev-bars" role="list" aria-label="EV por acción, en big blinds, con origen común en cero">
      {actions.map((a, i) => (
        <div className="ev-bar" role="listitem" key={i} aria-label={`${a.label}: EV ${fmtBb(ev[i], 3)} bb${i === best ? ", mayor EV" : ""}${i === chosen ? ", tu elección" : ""}`}>
          <span>
            {a.label}
            {i === best ? " ★" : ""}
            {i === chosen ? " ◉" : ""}
          </span>
          <span className="ev-bar-track" aria-hidden="true">
            <span style={{ left: Math.min(x(0), x(ev[i])) + "%", width: Math.abs(x(ev[i]) - x(0)) + "%", background: actionColor(a, pot) }} />
            <i className="zero" style={{ left: x(0) + "%" }} />
          </span>
          <b>{fmtBb(ev[i], 3)}</b>
        </div>
      ))}
      <small className="legend-row">★ mayor EV · ◉ tu elección · origen común en 0 bb (fold) · unidades: bb incrementales desde el nodo</small>
    </div>
  );
}

export function CompositionChart({ node }: { node: any }) {
  const { byAction, freq, total } = actionComposition(node);
  if (!total) return null;
  return (
    <figure className="sp-figure">
      <figcaption>
        <b>¿Qué manos toman cada acción?</b> Reparto del rango de {node.player === 0 ? "OOP" : "IP"} en este nodo, ponderado por reach × frecuencia. Grupos calculados con las cartas y el board (no etiquetas de valor/farol).
      </figcaption>
      {node.actions.map((a: any, i: number) => {
        const w = byAction[i];
        const sum = GROUP_ORDER.reduce((s, g) => s + w[g], 0);
        return (
          <div key={i} className="comp-row">
            <span>
              {a.label} <small>{pc(freq[i])} del rango</small>
            </span>
            <span className="stack-bar" role="img" aria-label={`${a.label}: ` + GROUP_ORDER.map((g) => `${GROUP_LABEL[g]} ${pc(sum ? w[g] / sum : 0)}`).join(", ")}>
              {GROUP_ORDER.map((g) => (
                <span key={g} style={{ width: (sum ? (w[g] / sum) * 100 : 0) + "%", background: GROUP_COLOR[g] }} title={`${GROUP_LABEL[g]}: ${pc(sum ? w[g] / sum : 0)}`} />
              ))}
            </span>
          </div>
        );
      })}
      <div className="legend-row">
        {GROUP_ORDER.map((g) => (
          <span key={g}>
            <i style={{ background: GROUP_COLOR[g] }} />
            {GROUP_LABEL[g]}
          </span>
        ))}
      </div>
      <small className="legend-row">Denominador: {fmtBb(total, 1)} combos ponderados por reach. Un único board: no extrapolar a otras texturas.</small>
    </figure>
  );
}

export function EquityDistribution({ node }: { node: any }) {
  if (!node.opponent?.length) return null;
  const me = rangeSummary(node.combos),
    op = rangeSummary(node.opponent);
  const role = node.player === 0 ? "OOP" : "IP",
    orole = node.player === 0 ? "IP" : "OOP";
  const max = Math.max(...me.hist, ...op.hist, 0.0001);
  const Bars = ({ h, cls }: { h: number[]; cls: string }) => (
    <div className={"hist " + cls} aria-hidden="true">
      {h.map((v, i) => (
        <span key={i} style={{ height: (v / max) * 100 + "%" }} title={`${i * 10}–${i * 10 + 10} %: ${pc(v, 1)}`} />
      ))}
    </div>
  );
  return (
    <figure className="sp-figure">
      <figcaption>
        <b>Distribución de equity en este nodo.</b> Fracción del rango (por reach) en cada tramo de 10 % de equity de showdown contra el rango contrario.
      </figcaption>
      <div className="hist-pair">
        <div>
          <small>
            {role} (actúa) · media {pc(me.mean, 1)} · ≥80 %: {pc(me.nuts, 1)}
          </small>
          <Bars h={me.hist} cls="a" />
        </div>
        <div>
          <small>
            {orole} · media {pc(op.mean, 1)} · ≥80 %: {pc(op.nuts, 1)}
          </small>
          <Bars h={op.hist} cls="b" />
        </div>
      </div>
      <small className="legend-row">Eje: 0 % → 100 % de equity. Tabla textual: {me.hist.map((v, i) => `${i * 10}%:${pc(v)}`).join(" · ")}</small>
    </figure>
  );
}

export function ExplanationCard({ e }: { e: Explanation }) {
  return (
    <section className="sp-explain" aria-label="Explicación trazable">
      <div className="sp-explain-head">
        <h3>Por qué, con números</h3>
        <span className={"sp-confidence " + e.confidence.level}>
          Confianza {e.confidence.level === "high" ? "alta" : e.confidence.level === "medium" ? "media" : "baja"}
        </span>
      </div>
      <p className="sp-claim">{e.claim}</p>
      <dl>
        <div>
          <dt>Evidencia</dt>
          <dd>
            <ul>
              {e.evidence.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </dd>
        </div>
        {e.counterfactual.length > 0 && (
          <div>
            <dt>Contrafactual</dt>
            <dd>
              <ul>
                {e.counterfactual.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </dd>
          </div>
        )}
        <div>
          <dt>Confianza</dt>
          <dd>{e.confidence.reason}</dd>
        </div>
        <div>
          <dt>Supuestos</dt>
          <dd>
            <details>
              <summary>{e.assumptions.length} supuestos del cálculo</summary>
              <ul>
                {e.assumptions.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </details>
          </dd>
        </div>
        <div>
          <dt>Fuente</dt>
          <dd>
            <small>{e.source}</small>
          </dd>
        </div>
      </dl>
    </section>
  );
}

export function DifferencesTable({ rows }: { rows: { field: string; real: string; scenario: string; status: string }[] }) {
  return (
    <table className="diff-table">
      <caption className="sr-only">Diferencias entre la mano real y el escenario resuelto</caption>
      <thead>
        <tr>
          <th scope="col">Dato</th>
          <th scope="col">Mano real</th>
          <th scope="col">Escenario</th>
          <th scope="col">Estado</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.field}>
            <th scope="row">{r.field}</th>
            <td>{r.real}</td>
            <td>{r.scenario}</td>
            <td className={"st-" + r.status.split(" ")[0]}>{r.status}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
