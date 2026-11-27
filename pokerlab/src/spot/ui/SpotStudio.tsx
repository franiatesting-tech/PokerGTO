// Vista compartida de spot: contexto → mesa y cartas del héroe → historia hasta
// aquí → decisión. La usan el replayer, el solver y la práctica.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Crosshair, Info, PencilLine } from "lucide-react";
import {
  ACTION_LABEL,
  SOURCE_LABEL,
  STREET_LABEL,
  snapshotAt,
  type ActionEvent,
  type Snapshot,
  type StudySpot,
  type TimelineEvent,
} from "../model.ts";
import { classComboCount, handClassOf } from "../cards.ts";
import { DRAW_LABEL, MADE_LABEL, drawOf, madeHand } from "../hands.ts";
import { ACTION_GLYPH, actionColor } from "./palette.ts";
import { CardRow, PlayingCard } from "./PlayingCard.tsx";

export const fmtBb = (n: number | null | undefined, d = 2) =>
  n == null || !Number.isFinite(n)
    ? "—"
    : new Intl.NumberFormat("es-ES", { maximumFractionDigits: d }).format(Math.abs(n) < 0.5 * 10 ** -d ? 0 : n);
const pct = (x: number | null | undefined, d = 1) =>
  x == null ? "—" : new Intl.NumberFormat("es-ES", { maximumFractionDigits: d }).format(x * 100) + " %";

export function seatName(spot: StudySpot, id: string | null | undefined) {
  if (!id) return "—";
  const s = spot.seats.find((x) => x.id === id);
  if (!s) return id;
  return s.isHero ? `Tú (${s.position})` : s.position;
}
function roleOf(spot: StudySpot, id: string | null) {
  const s = spot.seats.find((x) => x.id === id);
  return s?.role || null;
}
export function eventText(spot: StudySpot, e: TimelineEvent): string {
  if (e.kind === "street") return `${STREET_LABEL[e.street]} ${e.newCards.join(" ")}`;
  if (e.kind === "note") return e.text || "";
  if (e.kind === "show") return `${seatName(spot, e.actor)} muestra ${e.cards?.join(" ")}`;
  if (e.kind === "return") return `${fmtBb(e.amount)} bb devueltos a ${seatName(spot, e.actor)}`;
  if (e.kind === "collect") return `${seatName(spot, e.actor)} cobra ${fmtBb(e.amount)} bb`;
  const a = e as ActionEvent;
  const who = seatName(spot, a.actor);
  if (a.action === "pending") return `${who}: decisión pendiente`;
  if (a.label) return `${who} · ${a.label}`;
  // Fracción del bote de apuestas reales (misma convención que el menú).
  const frac = (() => {
    if (a.raiseTo == null || a.potBefore == null || a.amountAdded == null) return null;
    const toCall = a.toCall || 0;
    const mine = a.raiseTo - a.amountAdded;
    const opp = mine + toCall;
    const base = a.potBefore + toCall;
    return base > 0 ? (a.raiseTo - opp) / base : null;
  })();
  const pctTxt = frac != null && Number.isFinite(frac) ? ` (${Math.round(frac * 100)} % bote)` : "";
  if (a.action === "fold") return `${who} no va`;
  if (a.action === "check") return `${who} pasa`;
  if (a.action.startsWith("post")) return `${who} pone ${fmtBb(a.amountAdded)} bb`;
  if (a.action === "call") return `${who} iguala ${fmtBb(a.amountAdded)} bb${a.allIn ? " (all-in)" : ""}`;
  if (a.action === "bet") return `${who} apuesta ${fmtBb(a.raiseTo ?? a.amountAdded)} bb${a.allIn ? " (all-in)" : pctTxt}`;
  if (a.action === "raise")
    return a.raiseTo != null
      ? `${who} sube a ${fmtBb(a.raiseTo)} bb${a.allIn ? " (all-in)" : a.street === "preflop" ? "" : pctTxt}`
      : `${who} sube (tamaño no indicado)`;
  return `${who} ${ACTION_LABEL[a.action].toLowerCase()}`;
}

// ---------------------------------------------------------------------------
export function SpotHeader({ spot, snap, extra }: { spot: StudySpot; snap: Snapshot; extra?: React.ReactNode }) {
  const hero = spot.seats.find((s) => s.id === spot.heroId);
  const kind = spot.source.kind;
  const rake = spot.rake;
  return (
    <header className="sp-header" aria-label="Contexto del spot">
      <div className="sp-header-top">
        <span className={`sp-source sp-source-${kind}`}>
          <i aria-hidden="true" />
          {SOURCE_LABEL[kind]}
        </span>
        <b className="sp-street">{STREET_LABEL[snap.street]}</b>
        <span className="sp-format">
          {[spot.format.site, spot.format.stake, spot.format.tableSize ? `${spot.format.tableSize} jugadores en mesa` : null]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {extra}
      </div>
      <dl className="sp-metrics" tabIndex={0} aria-label="Métricas del spot (desplazable)">
        <div>
          <dt>Héroe</dt>
          <dd>
            {hero ? `${hero.position}${hero.role ? " · " + hero.role : ""}` : "Sin héroe"}
          </dd>
        </div>
        <div>
          <dt>Activos</dt>
          <dd>{snap.active.length}</dd>
        </div>
        <div>
          <dt>Bote</dt>
          <dd>{fmtBb(snap.pot)} bb</dd>
        </div>
        <div>
          <dt>Para pagar</dt>
          <dd>
            {snap.toCall ? `${fmtBb(snap.toCall)} bb · ${pct(snap.potOdds)}` : snap.toCall === 0 ? "0" : "—"}
          </dd>
        </div>
        <div>
          <dt>Stack efectivo</dt>
          <dd>{fmtBb(snap.effectiveStack)} bb</dd>
        </div>
        <div>
          <dt>SPR</dt>
          <dd>{fmtBb(snap.spr, 1)}</dd>
        </div>
        <div className="sp-rake">
          <dt>Rake</dt>
          <dd title={rake.note}>
            {rake.rate != null ? `${fmtBb(rake.rate * 100, 1)} %${rake.capBb ? ` · cap ${fmtBb(rake.capBb)} bb` : " · cap ?"}` : "No modelado"}
            {!rake.verified && <small> · no oficial</small>}
          </dd>
        </div>
        {spot.bonus > 0 && (
          <div>
            <dt>Bonus</dt>
            <dd>{fmtBb(spot.bonus)} bb</dd>
          </div>
        )}
      </dl>
    </header>
  );
}

// ---------------------------------------------------------------------------
export function StudyTable({ spot, snap }: { spot: StudySpot; snap: Snapshot }) {
  const ordered = useMemo(() => {
    const seats = [...spot.seats].sort((a, b) => (a.seat ?? 0) - (b.seat ?? 0));
    const h = seats.findIndex((s) => s.isHero);
    return h > 0 ? [...seats.slice(h), ...seats.slice(0, h)] : seats;
  }, [spot]);
  const n = ordered.length;
  return (
    <div className="sp-table" role="group" aria-label={`Mesa: ${STREET_LABEL[snap.street]}, bote ${fmtBb(snap.pot)} big blinds`}>
      <div className="sp-felt" aria-hidden="true" />
      <div className="sp-center">
        <CardRow cards={snap.board} slots={snap.street === "preflop" ? 0 : 5} size="sm" label={snap.board.length ? "Board visible: " + snap.board.join(" ") : "Preflop: sin board"} />
        {snap.street === "preflop" && <span className="sp-preflop">PREFLOP</span>}
        <span className="sp-pot">Bote {fmtBb(snap.pot)} bb</span>
      </div>
      {ordered.map((s, k) => {
        const angle = (Math.PI / 2) + (k * 2 * Math.PI) / n;
        const x = 50 + 41 * Math.cos(angle),
          y = 50 + 36 * Math.sin(angle);
        const folded = snap.folded.includes(s.id);
        const acting = snap.actor === s.id;
        const visible = snap.visibleCards[s.id];
        const bet = snap.streetBets[s.id];
        const isBtn = /BTN/.test(s.position);
        return (
          <div
            key={s.id}
            className={"sp-seat" + (s.isHero ? " is-hero" : "") + (folded ? " is-folded" : "") + (acting ? " is-acting" : "")}
            style={{ left: x + "%", top: y + "%" }}
            aria-label={`${s.isHero ? "Tú, " : ""}${s.position}${folded ? ", retirado" : ""}${acting ? ", le toca actuar" : ""}, stack ${fmtBb(snap.stacks[s.id])} bb`}
          >
            <span className="sp-seat-cards">
              {s.isHero && spot.heroCards ? (
                spot.heroCards.map((c) => <PlayingCard key={c} card={c} size="xs" />)
              ) : visible ? (
                visible.map((c) => <PlayingCard key={c} card={c} size="xs" />)
              ) : folded ? null : (
                <>
                  <PlayingCard hidden size="xs" />
                  <PlayingCard hidden size="xs" />
                </>
              )}
            </span>
            <b>
              {s.isHero ? "TÚ · " : ""}
              {s.position}
              {isBtn && <i className="sp-dealer" aria-label="Botón">D</i>}
            </b>
            <small>{fmtBb(snap.stacks[s.id], 1)} bb</small>
            {acting && <em className="sp-acting">Actúa</em>}
            {bet > 0 && <span className="sp-bet">{fmtBb(bet)}</span>}
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
export function HeroHand({
  spot,
  snap,
  blockers,
  onPickHint,
}: {
  spot: StudySpot;
  snap: Snapshot;
  blockers?: React.ReactNode;
  onPickHint?: string;
}) {
  const cards = spot.heroCards;
  if (!cards)
    return (
      <section className="sp-hero is-empty" aria-label="Tus cartas">
        <span className="pl-card pl-card-md is-unknown" aria-hidden="true">?</span>
        <span className="pl-card pl-card-md is-unknown" aria-hidden="true">?</span>
        <div>
          <b>Elige una mano del rango</b>
          <p>{onPickHint || "El solver trata un rango completo: selecciona una clase en la matriz y un combo concreto para ver tus cartas y su EV."}</p>
        </div>
      </section>
    );
  const cls = spot.heroClass || handClassOf(cards);
  const made = snap.board.length >= 3 ? MADE_LABEL[madeHand(cards, snap.board)] : null;
  const draw = snap.board.length >= 3 && snap.board.length < 5 ? drawOf(cards, snap.board) : "none";
  return (
    <section className="sp-hero" aria-label="Tus cartas">
      <CardRow cards={cards} size="lg" label={"Tus cartas: " + cards.join(" ")} />
      <div>
        <b>
          {cls} <small>· {classComboCount(cls)} combos en la clase</small>
        </b>
        {made && (
          <p>
            {made}
            {draw !== "none" ? " · " + DRAW_LABEL[draw] : ""} <small>(calculado con las cartas)</small>
          </p>
        )}
        {spot.heroComboNote && <p className="sp-note">{spot.heroComboNote}</p>}
        {blockers}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
export function Timeline({
  spot,
  index,
  onIndex,
  onDeclare,
  onSelectEvent,
}: {
  spot: StudySpot;
  index: number;
  onIndex: (i: number) => void;
  onDeclare?: (text: string) => void;
  onSelectEvent?: (e: TimelineEvent) => void;
}) {
  const [declaring, setDeclaring] = useState(false);
  const [text, setText] = useState(spot.declared?.text || "");
  const shown = spot.events.slice(0, index);
  const next = spot.events[index];
  const groups: { street: string; items: TimelineEvent[] }[] = [];
  for (const e of shown) {
    if (e.kind === "street" || !groups.length) groups.push({ street: e.street, items: [] });
    groups[groups.length - 1].items.push(e);
  }
  const end = spot.decisionIndex ?? spot.events.length;
  const maxIndex = spot.events.filter((e) => !(e.kind === "action" && e.action === "pending")).length;
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // Solo desplaza la lista (el marcador «Ahora» es el último); nunca la página.
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [index]);
  const pick = (e: TimelineEvent) => (onSelectEvent ? onSelectEvent(e) : onIndex(e.i));
  return (
    <section className="sp-timeline" aria-label="Historia hasta aquí">
      <div className="sp-timeline-head">
        <h3>Historia hasta aquí</h3>
        <span>
          Paso {Math.min(index, maxIndex)} / {maxIndex}
        </span>
      </div>
      {spot.missing.includes("previous-sequence") && (
        <div className="sp-missing">
          <Info size={15} aria-hidden="true" />
          <div>
            <b>Secuencia anterior no especificada</b>
            <p>
              Este spot empieza en el {STREET_LABEL[spot.startStreet].toLowerCase()} con el bote ya formado. No se fabrica ninguna línea
              preflop.
            </p>
            {spot.declared && (
              <p className="sp-declared">
                <span>Declarado por ti · no verificado</span> {spot.declared.text}
              </p>
            )}
            {onDeclare &&
              (declaring ? (
                <form
                  onSubmit={(ev) => {
                    ev.preventDefault();
                    onDeclare(text.trim());
                    setDeclaring(false);
                  }}
                >
                  <label className="field">
                    Describe la secuencia previa (posiciones, tipo de bote, tamaños)
                    <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Ej.: BTN abre 2,5 bb, BB paga. SRP 100 bb." />
                  </label>
                  <button className="secondary" type="submit">
                    Guardar como contexto declarado
                  </button>
                </form>
              ) : (
                <button className="text-button" onClick={() => setDeclaring(true)}>
                  <PencilLine size={14} aria-hidden="true" /> {spot.declared ? "Editar" : "Completar"} la secuencia previa
                </button>
              ))}
          </div>
        </div>
      )}
      {spot.missing.includes("open-size") && (
        <p className="sp-note">La tabla no fija el tamaño del open: el bote exacto queda sin especificar.</p>
      )}
      <ol className="sp-streets" ref={listRef}>
        {groups.map((g, gi) => (
          <li key={gi} className="sp-street-group">
            <span className="sp-street-label">{STREET_LABEL[g.street as keyof typeof STREET_LABEL]}</span>
            <ol className="sp-events">
              {g.items.map((e) => {
                if (e.kind === "street")
                  return (
                    <li key={e.i} className="sp-ev sp-ev-street">
                      <button onClick={() => pick(e)} aria-label={`Ir a: ${eventText(spot, e)}`}>
                        <CardRow cards={e.newCards} size="xs" />
                        <small>bote {fmtBb(e.potAfter)}</small>
                      </button>
                    </li>
                  );
                if (e.kind === "note")
                  return (
                    <li key={e.i} className="sp-ev sp-ev-note">
                      <span>{e.text}</span>
                    </li>
                  );
                if (e.kind !== "action")
                  return (
                    <li key={e.i} className="sp-ev sp-ev-other">
                      <button onClick={() => pick(e)}>{eventText(spot, e)}</button>
                    </li>
                  );
                const a = e as ActionEvent;
                const color = actionColor({ kind: a.allIn && a.action !== "call" ? "allin" : a.action, amount: a.raiseTo }, a.potBefore);
                const hero = spot.seats.find((s) => s.id === a.actor)?.isHero;
                return (
                  <li key={e.i} className={"sp-ev sp-ev-action" + (hero ? " is-hero" : "")}>
                    <button
                      onClick={() => pick(e)}
                      style={{ ["--ev" as any]: color }}
                      aria-label={`${eventText(spot, e)}. Bote ${fmtBb(a.potBefore)} → ${fmtBb(a.potAfter)} bb, stack restante ${fmtBb(a.stackAfter)} bb. Ir a este momento.`}
                      title={`Bote ${fmtBb(a.potBefore)} → ${fmtBb(a.potAfter)} bb · stack ${fmtBb(a.stackBefore)} → ${fmtBb(a.stackAfter)} bb`}
                    >
                      <i aria-hidden="true">{ACTION_GLYPH[a.allIn && a.action !== "call" ? "allin" : a.action] || "·"}</i>
                      <span>{eventText(spot, e)}</span>
                      <small>
                        {fmtBb(a.potBefore)}→{fmtBb(a.potAfter)} · st {fmtBb(a.stackAfter, 1)}
                      </small>
                    </button>
                  </li>
                );
              })}
            </ol>
          </li>
        ))}
        {next && (
          <li className="sp-street-group">
            <ol className="sp-events">
              <li className="sp-ev is-now" aria-current="step">
                <span>
                  <Crosshair size={13} aria-hidden="true" />{" "}
                  {next.kind === "action"
                    ? next.actor === spot.heroId
                      ? "Ahora: tu decisión"
                      : `Ahora: actúa ${seatName(spot, next.actor)}`
                    : next.kind === "street"
                      ? `Siguiente: se reparte el ${STREET_LABEL[next.street].toLowerCase()}`
                      : "Siguiente evento"}
                </span>
              </li>
            </ol>
          </li>
        )}
        {!next && index > 0 && (
          <li className="sp-street-group">
            <ol className="sp-events">
              <li className="sp-ev is-now">Fin de la secuencia</li>
            </ol>
          </li>
        )}
      </ol>
      <div className="sp-controls" role="group" aria-label="Navegar por la secuencia">
        <button className="secondary" disabled={index <= 0} onClick={() => onIndex(index - 1)}>
          <ChevronLeft size={16} aria-hidden="true" /> Anterior
        </button>
        <button className="secondary" disabled={spot.decisionIndex == null || index === spot.decisionIndex} onClick={() => onIndex(spot.decisionIndex as number)}>
          <Crosshair size={15} aria-hidden="true" /> Volver a la decisión
        </button>
        <button className="secondary" disabled={index >= Math.min(maxIndex, spot.source.kind === "hand-history" ? maxIndex : end)} onClick={() => onIndex(index + 1)}>
          Siguiente <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
export function SpotStudio({
  spot,
  index,
  onIndex,
  onDeclare,
  onSelectEvent,
  blockers,
  headerExtra,
  children,
  pickHint,
  decisionFirst = false,
}: {
  spot: StudySpot;
  index: number;
  onIndex: (i: number) => void;
  onDeclare?: (text: string) => void;
  onSelectEvent?: (e: TimelineEvent) => void;
  blockers?: React.ReactNode;
  headerExtra?: React.ReactNode;
  children?: React.ReactNode;
  pickHint?: string;
  /** En móvil, la decisión va justo después de la mesa (solver y práctica). */
  decisionFirst?: boolean;
}) {
  const snap = useMemo(() => snapshotAt(spot, index), [spot, index]);
  return (
    <div className="sp-studio">
      <SpotHeader spot={spot} snap={snap} extra={headerExtra} />
      <div className={"sp-grid" + (decisionFirst ? " decision-first" : "")}>
        <div className="sp-left" id="sec-mesa">
          <StudyTable spot={spot} snap={snap} />
          <HeroHand spot={spot} snap={snap} blockers={blockers} onPickHint={pickHint} />
        </div>
        {decisionFirst && <div className="sp-slot" id="sec-decision">{children}</div>}
        <div className="sp-right" id="sec-historia">
          <Timeline spot={spot} index={index} onIndex={onIndex} onDeclare={onDeclare} onSelectEvent={onSelectEvent} />
          {!decisionFirst && children}
        </div>
      </div>
      {spot.warnings.length > 0 && (
        <ul className="sp-warnings">
          {spot.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
export { roleOf };
