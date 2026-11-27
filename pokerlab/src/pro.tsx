import React, { useEffect, useMemo, useRef, useState } from "react";
import { Play, Square, ChevronLeft, Target, Download, Info, SlidersHorizontal, ShieldCheck, BookOpen, History, Gauge } from "lucide-react";
import Worker from "./pro.worker?worker&inline";
import * as db from "./db";
import { RangeWorkbench } from "./range-editor";
import { spotFromRun, semanticPath, matchAction } from "./spot/from-solver.ts";
import { snapshotAt, type StudySpot } from "./spot/model.ts";
import { handClassOf, parseCards } from "./spot/cards.ts";
import { SpotStudio, fmtBb } from "./spot/ui/SpotStudio.tsx";
import { MatrixGrid } from "./spot/ui/MatrixGrid.tsx";
import { actionColor } from "./spot/ui/palette.ts";
import { CardRow } from "./spot/ui/PlayingCard.tsx";
import { CompositionChart, DifferencesTable, EquityDistribution, EvBars, ExplanationCard } from "./spot/ui/Analysis.tsx";
import { explainCombo, treeSimplified } from "./spot/explain.ts";
import { blockerEffect } from "./spot/hands.ts";
import { weightedCombo } from "./practice-utils.js";
import { scenarioFromHistory } from "./spot/scenario.ts";
import { TEMPLATES, randomFlop, templateSpot } from "./practice/templates.ts";
import preflopSource from "./preflop-charts.json";
import { robustness, sensitivityVariants } from "./spot/sensitivity.ts";
import { ALL_SIZES, MENU_DEFAULT, MENU_SIZES, engineToSizes, labelNode, sizesToEngine, streetBetsAlong, translateAction, type SizeId } from "./spot/menu.ts";

const fmt = (n: number, d = 2) =>
  Number.isFinite(n) ? new Intl.NumberFormat("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d }).format(Math.abs(n) < 0.5 * 10 ** -d ? 0 : n) : "—";
const MB = (b: number) => fmt((b || 0) / 1048576, 1) + " MB";
export const comboKey = (cards: string[]) => cards.slice().sort().join("");
const defaults = {
  board: "Ks 3s 9d 3c Qd",
  oop: "KK,QQ,99,AKs,AJs,ATs",
  ip: "KQs,KJs,QJs,JJ,TT",
  pot: 20,
  stack: 80,
  ...MENU_DEFAULT,
  rakeRate: 0.1,
  rakeCap: 25,
  unit: 10,
  bonus: 0,
  roundRake: true,
  addedLines: [],
  locked: [],
};
const exportJson = (name: string, v: any) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(v, null, 2)], { type: "application/json" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const profileOf = (i: any) => (i.rakeRate === 0 ? "Sin rake" : i.unit === 2 ? "NL2" : i.unit === 10 ? "NL10" : "Personalizado");

export function ProLab({ onPractice, seed, openRequest, onOpenHand }: any) {
  const [input, setInput] = useState<any>(defaults),
    [profile, setProfile] = useState("NL10"),
    [iters, setIters] = useState(300),
    [tolerance, setTolerance] = useState(0.1),
    [run, setRun] = useState<any>(null),
    [node, setNode] = useState<any>(null),
    [progress, setProgress] = useState<any>(null),
    [error, setError] = useState(""),
    [cls, setCls] = useState(""),
    [ckey, setCkey] = useState(""),
    [saved, setSaved] = useState<any[]>([]),
    [showAdvanced, setShowAdvanced] = useState(false),
    [showBuilder, setShowBuilder] = useState(true),
    [autoSimplify, setAutoSimplify] = useState(true),
    [allowCompression, setAllowCompression] = useState(true),
    [budget, setBudget] = useState(""),
    [matrixView, setMatrixView] = useState<"strategy" | "ev" | "equity">("strategy"),
    [live, setLive] = useState(false),
    [lock, setLock] = useState(""),
    [importNote, setImportNote] = useState(""),
    [origin, setOrigin] = useState<any>(null),
    [estimate, setEstimate] = useState<any>(null),
    [decisionPath, setDecisionPath] = useState<number[] | null>(null),
    [declared, setDeclared] = useState<any>(null),
    [sens, setSens] = useState<any>(null),
    [engineMB, setEngineMB] = useState(0),
    // Presupuesto de memoria del motor: 384 MB en dispositivos con ≥ 6 GB declarados, 192 MB si no.
    [budgetMb, setBudgetMb] = useState<number>(() => ((navigator as any).deviceMemory >= 6 ? 384 : 192));
  const worker = useRef<any>(null);
  const estimator = useRef<any>(null);
  const current = useRef<any>(null);
  const savedRef = useRef<any[]>([]);
  savedRef.current = saved;

  const persist = async (r: any) => {
    // Biblioteca acotada: 6 soluciones como máximo (comprimidas en el dispositivo).
    const s = [r, ...savedRef.current.filter((x) => x.runId !== r.runId)].slice(0, 6);
    setSaved(s);
    await db.putZ("pro-solutions", s).catch(() => {});
  };
  const openRun = (r: any, path: number[] | null = null, key = "") => {
    current.current = r;
    setRun(r);
    const n = (path && r.nodes[JSON.stringify(path)]) || r.root;
    setNode(n);
    setInput(r.input);
    setProfile(profileOf(r.input));
    setOrigin(r.scenario ? { scenario: r.scenario, context: r.context } : null);
    setDecisionPath(r.decisionPath || null);
    setDeclared(r.declared || null);
    setSens(r.sensitivity || null);
    setShowBuilder(false);
    setCkey(key);
    setCls(key ? handClassOf([key.slice(0, 2), key.slice(2)]) : "");
  };
  // Spot realista de una plantilla (secuencia preflop completa y rangos de las tablas).
  const loadTemplate = (id: string, flop: string[] = randomFlop()) => {
    const t = TEMPLATES.find((x) => x.id === id) || TEMPLATES[0];
    const built = templateSpot(t, flop, preflopSource.charts as any);
    setRun(null);
    setNode(null);
    setLive(false);
    setOrigin({ scenario: built.scenario, context: built.context });
    setInput(built.scenario.input);
    setProfile(profileOf(built.scenario.input));
    setImportNote("");
    setShowBuilder(true);
    setCkey("");
    setCls("");
  };
  useEffect(() => {
    db.getZ("pro-solutions").then((s) => {
      if (s?.length) {
        setSaved(s);
        if (!seed && !openRequest) {
          openRun(s[0], s[0].decisionPath);
          setLive(false);
        }
      } else if (!seed && !openRequest) loadTemplate("co-btn", ["Ks", "7h", "2c"]);
    });
    return () => {
      worker.current?.terminate();
      estimator.current?.terminate();
    };
  }, []);
  // Semilla: spot manual (tabla/aleatorio) o decisión de una mano importada.
  useEffect(() => {
    if (!seed) return;
    setError("");
    setRun(null);
    setNode(null);
    setLive(false);
    setShowBuilder(true);
    setDecisionPath(null);
    setDeclared(null);
    setSens(null);
    setCkey("");
    setCls("");
    if (seed.scenario) {
      setInput(seed.scenario.input);
      setProfile(profileOf(seed.scenario.input));
      setOrigin({ scenario: seed.scenario, context: seed.context });
      setImportNote("");
    } else {
      setInput(seed.input);
      setProfile(profileOf(seed.input));
      setOrigin(null);
      setImportNote(seed.note || "");
    }
  }, [seed]);
  // Volver a una solución concreta (desde la práctica).
  useEffect(() => {
    if (!openRequest) return;
    db.getZ("pro-solutions").then((s) => {
      const r = (s || []).find((x: any) => x.runId === openRequest.runId);
      if (!r) {
        setError("Esa solución ya no está en tu biblioteca (se guardan las 12 más recientes). La práctica conserva una instantánea del nodo.");
        return;
      }
      openRun(r, openRequest.path, openRequest.comboKey || "");
      setLive(false);
    });
  }, [openRequest]);
  // Estimación de memoria antes de calcular (sin reservar memoria).
  useEffect(() => {
    if (!showBuilder) return;
    const t = setTimeout(() => {
      try {
        // Worker efímero: se cierra en cuanto responde (no retiene memoria).
        estimator.current?.terminate();
        const w = new Worker();
        estimator.current = w;
        w.onmessage = (e: any) => {
          if (e.data.type === "estimate") setEstimate(e.data.rows);
          w.terminate();
          if (estimator.current === w) estimator.current = null;
        };
        w.postMessage({ type: "estimate", input: { ...input, memoryLimitMb: budgetMb }, autoSimplify, allowCompression });
      } catch {
        setEstimate(null);
      }
    }, 500);
    return () => clearTimeout(t);
  }, [input, autoSimplify, allowCompression, showBuilder, budgetMb]);

  // Liberar el motor: termina el worker y con él toda la memoria del árbol.
  const releaseEngine = () => {
    worker.current?.terminate();
    worker.current = null;
    setLive(false);
    setEngineMB(0);
  };
  useEffect(() => {
    let timer: any;
    const onVis = () => {
      if (document.hidden) timer = setTimeout(releaseEngine, 30000);
      else clearTimeout(timer);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      clearTimeout(timer);
    };
  }, []);
  function walkLine(r: any, w: any) {
    const sc = r.scenario;
    if (!sc?.line) return;
    w.postMessage({ type: "explore-line", line: sc.line, runId: r.runId });
  }
  function launch() {
    setError("");
    setBudget("");
    worker.current?.terminate();
    setProgress({ done: 0, total: iters });
    setLive(false);
    const w = new Worker();
    worker.current = w;
    w.onmessage = async (e: any) => {
      const d = e.data;
      if (d.type === "progress") setProgress(d);
      if (d.type === "budget") setBudget(`${d.message} Apuestas: ${d.betSizes} · raises: ${d.raiseSizes || "ninguno"}${d.compress ? " · almacenamiento comprimido" : ""}`);
      if (d.type === "error") {
        setError(d.message);
        setProgress(null);
      }
      if (d.type === "result") {
        const r = { ...d.result, scenario: origin?.scenario || null, context: origin?.context || null, declared };
        current.current = r;
        setRun(r);
        setNode(r.root);
        setInput(r.input);
        setCkey("");
        setCls("");
        setProgress(null);
        setBudget("");
        setShowBuilder(false);
        setLive(true);
        setEngineMB(r.metrics?.memoryBytes || 0);
        await persist(r);
        if (r.scenario?.line) walkLine(r, w);
        else if (r.scenario) {
          setDecisionPath([]);
          r.decisionPath = [];
        }
      }
      if (d.type === "node" || d.type === "line") {
        const list = d.type === "node" ? [d.node] : d.nodes;
        const nodes = { ...current.current.nodes };
        for (const n of list) nodes[JSON.stringify(n.path)] = n;
        const last = list[list.length - 1];
        const r = { ...current.current, nodes };
        if (d.type === "line") {
          r.lineMapping = d.mapping || [];
          r.decisionPath = d.ok ? last.path : null;
          setDecisionPath(r.decisionPath);
          if (!d.ok) setError(d.message + " Se muestra el último nodo alcanzado.");
          const hero = r.scenario?.heroCombo;
          if (d.ok && hero) {
            setCkey(comboKey(hero));
            setCls(handClassOf(hero));
          }
        } else {
          setCkey("");
          setCls("");
        }
        current.current = r;
        setRun(r);
        setNode(last);
        await persist(r);
      }
    };
    w.onerror = (e: any) => {
      setError("No se pudo ejecutar el motor: " + e.message);
      setProgress(null);
    };
    w.postMessage({
      type: "solve",
      input: { ...input, betSizes: input.betSizes.trim(), raiseSizes: input.raiseSizes.trim(), memoryLimitMb: budgetMb },
      iterations: iters,
      tolerance,
      autoSimplify,
      allowCompression,
      runId: crypto.randomUUID(),
    });
  }
  function explore(path: number[]) {
    const key = JSON.stringify(path);
    if (run.nodes[key]) {
      setNode(run.nodes[key]);
      if (!(run.scenario && decisionPath && JSON.stringify(decisionPath) === key)) {
        setCkey("");
        setCls("");
      } else if (run.scenario?.heroCombo) {
        setCkey(comboKey(run.scenario.heroCombo));
        setCls(handClassOf(run.scenario.heroCombo));
      }
      return;
    }
    if (!live) {
      setError("Ese nodo no está guardado y el motor ya se liberó para ahorrar memoria. Recalcula el spot para explorarlo.");
      return;
    }
    worker.current.postMessage({ type: "explore", path, runId: run.runId });
  }

  // Acciones etiquetadas con el menú (No ir, Pasar, Igualar, 1/3, 2/3, Bote, Overbet, All-in).
  const nodeL = useMemo(() => (run && node ? labelNode(run.nodes, node) : node), [run, node]);
  const actions = nodeL?.actions || [],
    rows: any[] = node?.combos || [];
  const total = rows.reduce((a, c) => a + c.reach, 0);
  const pct = run ? (run.metrics.nashConv / 2 / run.input.pot) * 100 : 0;
  const selectedCombo = rows.find((c) => comboKey(c.cards) === ckey) || null;
  const classRows = cls ? rows.filter((c) => handClassOf(c.cards) === cls) : [];
  const heroRole = origin?.scenario?.heroRole ?? null;
  const nodeRole = node?.player === 0 ? "OOP" : node?.player === 1 ? "IP" : null;
  const atDecision = !!(decisionPath && node && JSON.stringify(node.path) === JSON.stringify(decisionPath));
  const historicalIndex =
    atDecision && origin?.scenario?.decisionStep ? translateAction(node, origin.scenario.decisionStep, streetBetsAlong(run.nodes, node.path)).index : -1;
  // Spot mostrado: con solución → ruta semántica; sin solución → contexto real o spot manual.
  const spot: StudySpot | null = useMemo(() => {
    if (run && node) {
      const heroCards = heroRole ? origin.scenario.heroCombo : selectedCombo?.cards || null;
      const role = heroRole || (selectedCombo ? nodeRole : null);
      const s = spotFromRun(run, node.path, { heroCombo: heroCards, heroRole: role as any });
      return declared ? { ...s, declared } : s;
    }
    if (origin?.context) return { ...origin.context, decisionIndex: origin.scenario.origin.decisionIndex };
    const s = spotFromRun({ runId: "preview", input, nodes: {}, root: null as any, metrics: {} }, [], {});
    return declared ? { ...s, declared } : s;
  }, [run, node, origin, ckey, declared, input]);
  const spotIndex = spot ? (spot.decisionIndex ?? spot.events.length) : 0;
  const onSpotIndex = (i: number) => {
    if (!spot) return;
    if (!run || !node) {
      if (origin?.context?.source?.kind === "hand-history" && onOpenHand) onOpenHand(origin.context.source.id, i);
      return;
    }
    if (i >= spotIndex) return;
    const e: any = spot.events[i];
    if (e?.sourceRef?.kind === "solver-path") explore(e.sourceRef.ref.path.slice(0, -1));
    else if (e?.kind === "note") explore([]);
    else if (origin?.context?.source?.kind === "hand-history" && onOpenHand) onOpenHand(origin.context.source.id, i);
  };
  // Frecuencia con la que el árbol toma cada paso de la ruta actual (reach del rango que actúa).
  const lineFreqs = useMemo(() => {
    if (!run || !node) return [];
    const out: { label: string; freq: number }[] = [];
    for (let k = 0; k < node.path.length; k++) {
      const parent = run.nodes[JSON.stringify(node.path.slice(0, k))];
      if (!parent || parent.chance || !parent.actions) continue;
      const cs = parent.combos || [];
      const w = cs.reduce((a: number, c: any) => a + c.reach, 0);
      const f = w ? cs.reduce((a: number, c: any) => a + c.reach * c.strategy[node.path[k]], 0) / w : 0;
      const pl = labelNode(run.nodes, parent);
      out.push({ label: `${parent.player === 0 ? "OOP" : "IP"} ${pl.actions[node.path[k]].label}`, freq: f });
    }
    return out;
  }, [run, node]);
  const explanation = useMemo(() => {
    if (!run || !node?.actions || !selectedCombo) return null;
    const own = heroRole && heroRole === nodeRole && origin.scenario.heroCombo && comboKey(origin.scenario.heroCombo) === ckey;
    return explainCombo({
      run,
      node: nodeL,
      combo: selectedCombo,
      chosen: own && historicalIndex >= 0 ? historicalIndex : null,
      chosenLabel: "la acción tomada en la mano",
      assumptions: origin?.scenario?.assumptions || ["Rangos de partida introducidos a mano: hipótesis, no rangos reconstruidos de una mano real."],
      lineFreqs,
    });
  }, [run, node, ckey, historicalIndex, lineFreqs]);
  const blockers = useMemo(() => {
    if (!node?.opponent?.length || !spot?.heroCards || !nodeRole) return null;
    // El bloqueo se mide sobre el rango del rival del jugador que actúa.
    if (heroRole && heroRole !== nodeRole) return null;
    const b = blockerEffect(spot.heroCards, node.opponent, node.board);
    return (
      <p>
        Bloqueas el <b>{fmt(b.share * 100, 1)} %</b> del rango rival en este nodo (ponderado por reach){b.byGroup.strong.total ? <>; de sus manos fuertes, el {fmt((b.byGroup.strong.blocked / b.byGroup.strong.total) * 100, 1)} %</> : null}.
      </p>
    );
  }, [node, spot]);

  // Fila base de la prueba de sensibilidad: el solve actual en el nodo de la decisión.
  const baseRow: any = useMemo(() => {
    if (!run || !decisionPath || !origin?.scenario?.heroCombo) return null;
    const n = run.nodes[JSON.stringify(decisionPath)];
    const c = n?.combos?.find((x: any) => comboKey(x.cards) === comboKey(origin.scenario.heroCombo));
    if (!c) return null;
    const hist = translateAction(n, origin.scenario.decisionStep, streetBetsAlong(run.nodes, decisionPath)).index;
    if (hist < 0) return null;
    const best = c.ev.indexOf(Math.max(...c.ev));
    const tol = Math.max(0.01, run.metrics.nashConv);
    const gap = c.ev[best] - c.ev[hist];
    const nl = labelNode(run.nodes, n);
    return { id: "base", label: "Escenario base", change: "—", bestLabel: nl.actions[best].label, histLabel: nl.actions[hist].label, gap, tolerance: tol, verdict: hist === best ? "best" : gap <= tol ? "indifferent" : "worse", simplified: treeSimplified(run) };
  }, [run, decisionPath, origin]);
  const runSensitivity = () => {
    if (!run || !baseRow) return;
    const w = new Worker();
    const variants = sensitivityVariants(run.input, origin.scenario.heroRole);
    const rows: any[] = [];
    setSens({ running: true, rows: [], variants: variants.length });
    w.onmessage = (e: any) => {
      if (e.data.type === "sensitivity-row") {
        rows.push(e.data.row);
        setSens({ running: true, rows: [...rows], variants: variants.length });
      }
      if (e.data.type === "sensitivity-done" || e.data.type === "error") {
        const result = { running: false, rows: [...rows], variants: variants.length, error: e.data.type === "error" ? e.data.message : "" };
        setSens(result);
        const r = { ...current.current, sensitivity: result };
        current.current = r;
        setRun(r);
        persist(r);
        w.terminate();
      }
    };
    w.postMessage({ type: "sensitivity", variants, line: origin.scenario.line, decisionStep: origin.scenario.decisionStep, heroKey: comboKey(origin.scenario.heroCombo), iterations: 300, tolerance: run.tolerance ?? 0.1 });
  };
  const changed = !!run && JSON.stringify(run.input) !== JSON.stringify(input);
  const simplified = run ? treeSimplified(run) : false;
  const metricOf = (cs: any[]) => {
    const w = cs.reduce((s, c) => s + c.reach, 0);
    const evOf = (c: any) => c.ev.reduce((v: number, e: number, i: number) => v + c.strategy[i] * e, 0);
    return w ? cs.reduce((s, c) => s + c.reach * (matrixView === "equity" ? c.equity : evOf(c)), 0) / w : 0;
  };
  const byClass = useMemo(() => {
    const m = new Map<string, any[]>();
    for (const c of rows) {
      const k = handClassOf(c.cards);
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(c);
    }
    return m;
  }, [node]);
  const evVals = [...byClass.values()].map((cs) => metricOf(cs));
  const evMin = evVals.length ? Math.min(...evVals) : 0,
    evMax = evVals.length ? Math.max(...evVals) : 1;
  const heat = (v: number) => {
    const t = matrixView === "equity" ? Math.max(0, Math.min(1, v)) : evMax === evMin ? 0.5 : (v - evMin) / (evMax - evMin);
    return `hsl(${10 + 130 * t} 52% ${24 + 8 * t}%)`;
  };
  const cell = (k: string) => {
    const cs = byClass.get(k) || [];
    if (!cs.length) return { disabled: true };
    const w = cs.reduce((s, c) => s + c.reach, 0);
    const freqs = actions.map((_: any, n: number) => (w ? cs.reduce((s, c) => s + c.reach * c.strategy[n], 0) / w : 0));
    let acc = 0;
    const gradient = freqs
      .map((p: number, n: number) => {
        const lo = acc;
        acc += p * 100;
        return `${actionColor(actions[n], node.pot)} ${lo}% ${acc}%`;
      })
      .join(",");
    const description =
      matrixView === "strategy"
        ? actions.map((a: any, n: number) => `${a.label} ${Math.round(freqs[n] * 100)} %`).join(", ")
        : `${matrixView === "equity" ? "equity" : "EV"} ${fmt(metricOf(cs) * (matrixView === "equity" ? 100 : 1), matrixView === "equity" ? 1 : 2)}${matrixView === "equity" ? " %" : " bb"}`;
    return {
      style: { background: matrixView === "strategy" ? `linear-gradient(to right,${gradient})` : heat(metricOf(cs)) },
      description: description + ` · ${cs.length} combos`,
      className: k === cls ? "is-picked" : "",
    };
  };
  const preset = (street: "Flop" | "Turn" | "River") => {
    const board = street === "Flop" ? "Ks 3s 9d" : street === "Turn" ? "Ks 3s 9d 3c" : "Ks 3s 9d 3c Qd";
    setInput({ ...input, board, pot: street === "Flop" ? 6.5 : street === "Turn" ? 14 : 20, stack: street === "Flop" ? 100 : street === "Turn" ? 94 : 80, addedLines: [] });
    setRun(null);
    setNode(null);
    setOrigin(null);
    setShowBuilder(true);
  };
  const nextPlan = estimate?.find((r: any) => !r.error && r.bytes <= r.limit);
  const requestedRow = estimate?.[0];
  const semantic = run && node ? semanticPath(run, node.path) : [];
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">MOTOR DCFR · HEADS-UP</div>
          <h1>
            Solver postflop
          </h1>
          <p>Contexto, historia hasta aquí, acciones con EV y explicación con números.</p>
        </div>
        <span className="badge green">
          <ShieldCheck size={12} />
          Rust / WebAssembly
        </span>
      </div>
      {importNote && (
        <div className="notice">
          <BookOpen size={17} />
          <span>
            <b>Rango importado de la biblioteca.</b> {importNote}
          </span>
        </div>
      )}
      {live && engineMB > 0 && (
        <div className="engine-chip" role="status">
          <span>
            Motor activo · {MB(engineMB)} en memoria
          </span>
          <button className="text-button" onClick={releaseEngine}>
            Liberar
          </button>
        </div>
      )}
      {run && node && (
        <nav className="section-nav" aria-label="Secciones del solve">
          {[
            ["sec-mesa", "Mesa"],
            ["sec-decision", "Decisión"],
            ["sec-rango", "Rango"],
            ["sec-porque", "Por qué"],
            ["sec-historia", "Historia"],
            ...(origin?.scenario ? [["sec-supuestos", "Supuestos"]] : []),
          ].map(([id, label]) => (
            <a key={id} href={"#" + id} onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
              {label}
            </a>
          ))}
        </nav>
      )}
      {spot && (
        <SpotStudio
          decisionFirst
          spot={spot}
          index={spotIndex}
          onIndex={onSpotIndex}
          onDeclare={!origin ? (text) => {
            const d = { text, at: new Date().toISOString() };
            setDeclared(d);
            if (run) {
              const r = { ...run, declared: d };
              current.current = r;
              setRun(r);
              persist(r);
            }
          } : undefined}
          blockers={blockers}
          pickHint={run ? "Selecciona una clase en la matriz y luego un combo: verás tus cartas, su EV por acción y la explicación." : "Calcula la estrategia y elige una mano del rango para ver tus cartas y su EV."}
          headerExtra={
            <>
              {changed && <strong className="pro-changed">Cambios sin calcular: el resultado corresponde al escenario anterior.</strong>}
              {origin?.context?.source?.kind === "hand-history" && onOpenHand && (
                <button className="text-button" onClick={() => onOpenHand(origin.context.source.id, origin.scenario.origin.decisionIndex)}>
                  <History size={14} /> Volver al replayer
                </button>
              )}
            </>
          }
        >
          {run && node && !node.chance && !node.terminal && (
            <section className="sp-panel sp-decision" aria-label="Decisión actual">
              <h3>
                Decisión de {nodeRole}
                {origin?.scenario ? ` (${nodeRole === "OOP" ? origin.scenario.origin.oopPosition : origin.scenario.origin.ipPosition})` : ""} · {semantic.length ? semantic.map((s) => s.label).join(" → ") : "raíz del árbol"}
              </h3>
              {lineFreqs.length > 0 && (
                <p className={lineFreqs.some((x) => x.freq < 0.02) ? "error" : "small-muted"}>
                  Frecuencia de la ruta en el árbol: {lineFreqs.map((x) => `${x.label} ${fmt(x.freq * 100, 1)} %`).join(" → ")}.
                  {lineFreqs.some((x) => x.freq < 0.02) &&
                    " Alguna acción de la línea casi no aparece en el equilibrio: este nodo apenas se alcanza y su estrategia es poco fiable. Para estudiarlo, fija la frecuencia del rival con node-lock o añade ese tamaño a los tamaños estándar."}
                </p>
              )}
              <div className="sp-actions">
                {actions.map((a: any, i: number) => {
                  const f = total ? rows.reduce((s, c) => s + c.reach * c.strategy[i], 0) / total : 0;
                  const ev = selectedCombo ? selectedCombo.ev[i] : total ? rows.reduce((s, c) => s + c.reach * c.ev[i], 0) / total : 0;
                  return (
                    <button key={i} className={"sp-action" + (i === historicalIndex && selectedCombo && heroRole === nodeRole ? " is-chosen" : "")} style={{ ["--ac" as any]: actionColor(a, node.pot) }} onClick={() => explore([...node.path, i])} aria-label={`${a.label}: rango ${fmt(f * 100, 1)} %, EV ${fmt(ev, 3)} bb${selectedCombo ? " para " + selectedCombo.combo : " media del rango"}. Avanzar por esta acción.`}>
                      <b>{a.label}</b>
                      <small>Rango {fmt(f * 100, 1)} %</small>
                      <small>
                        EV {fmt(ev, 3)} bb {selectedCombo ? `· ${selectedCombo.combo} ${fmt(selectedCombo.strategy[i] * 100, 0)} %` : "· media"}
                      </small>
                      {i === historicalIndex && heroRole === nodeRole && <em>Acción tomada en la mano</em>}
                    </button>
                  );
                })}
              </div>
              {selectedCombo ? (
                <EvBars actions={actions} ev={selectedCombo.ev} pot={node.pot} best={selectedCombo.ev.indexOf(Math.max(...selectedCombo.ev))} chosen={heroRole === nodeRole && historicalIndex >= 0 && comboKey(origin.scenario.heroCombo) === ckey ? historicalIndex : null} />
              ) : (
                <p className="small-muted">Elige una mano del rango para ver el EV de cada acción con ese combo. Las cifras actuales son medias del rango ponderadas por reach.</p>
              )}
              <p className="small-muted">EV incremental desde el nodo (fold = 0; lo ya invertido está hundido), contra la estrategia rival de este cálculo. Tocar una acción avanza por el árbol.</p>
            </section>
          )}
          {run && node?.chance && (
            <section className="sp-panel">
              <h3>Elige la siguiente carta</h3>
              <div className="chance-cards">
                {node.cards.map((c: any) => (
                  <button key={c.id} onClick={() => explore([...node.path, c.id])} aria-label={"Carta " + c.card}>
                    <CardRow cards={[c.card]} size="sm" />
                  </button>
                ))}
              </div>
              <p className="small-muted">El árbol conserva los rangos condicionados por toda la secuencia resuelta.</p>
            </section>
          )}
          {run && node?.terminal && (
            <section className="sp-panel">
              <h3>Fin de la línea</h3>
              <p>Usa «Anterior» o toca un paso de la historia para comparar decisiones.</p>
            </section>
          )}
        </SpotStudio>
      )}
      {origin?.scenario && (
        <section className="sp-panel" aria-label="Supuestos del escenario" id="sec-supuestos">
          <h3>{origin.context?.source?.kind === "hand-history" ? "Supuestos y diferencias con la mano real" : "Supuestos del spot"}</h3>
          <p>
            Este solve es una <b>hipótesis condicionada</b>, no el análisis GTO de tu mano: los rangos de llegada no se reconstruyen y las calles anteriores no entran en el árbol.
          </p>
          {origin.scenario.differences?.length > 0 && <DifferencesTable rows={origin.scenario.differences} />}
          <details>
            <summary>{origin.scenario.assumptions.length} supuestos explícitos</summary>
            <ul>
              {origin.scenario.assumptions.map((a: string) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </details>
          {baseRow && (
            <div className="sp-panel" aria-live="polite">
              <h3>Prueba de sensibilidad de la acción tomada</h3>
              <p>
                Antes de llamar «error» a <b>{baseRow.histLabel}</b> se repite el solve con rangos y tamaños perturbados. Base: mejor acción <b>{baseRow.bestLabel}</b>, diferencia {fmt(baseRow.gap, 3)} bb (tolerancia {fmt(baseRow.tolerance, 3)} bb).
              </p>
              {!sens?.rows?.length && !sens?.running && (
                <button className="secondary" onClick={runSensitivity}>
                  Calcular 3 variantes (re-solves locales)
                </button>
              )}
              {sens?.rows?.length > 0 && (
                <table className="diff-table">
                  <thead>
                    <tr>
                      <th scope="col">Variante</th>
                      <th scope="col">Cambio</th>
                      <th scope="col">Mejor acción</th>
                      <th scope="col">ΔEV de la tomada</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[baseRow, ...sens.rows].map((r: any) => (
                      <tr key={r.id}>
                        <th scope="row">{r.label}</th>
                        <td>{r.change}</td>
                        <td>{r.error ? "—" : r.bestLabel}</td>
                        <td className={r.error ? "st-aproximado" : r.verdict === "worse" ? "st-supuesto" : "st-igual"}>{r.error ? r.error : `${fmt(r.gap, 3)} bb · ${r.verdict === "best" ? "mejor" : r.verdict === "indifferent" ? "indiferente" : "peor"}`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {sens?.running && <p>Calculando variante {sens.rows.length + 1} de {sens.variants}…</p>}
              {sens && !sens.running && sens.rows.length > 0 && <p><b>{robustness(sens.rows, baseRow).text}</b></p>}
            </div>
          )}
          {run?.lineMapping?.length > 0 && (
            <p className="small-muted">
              Traducción de la línea al árbol resuelto:{" "}
              {run.lineMapping
                .map((m: any) => (m.kind === "card" ? `[${m.card}]` : `${m.player} ${m.kind}${m.fromFrac != null ? ` ${fmt(m.amount, 2)} bb (${fmt(m.fromFrac * 100, 0)} %)` : ""} → ${m.toLabel}${m.exact ? "" : " (aprox.)"}`))
                .join(" · ")}
            </p>
          )}
          {!baseRow && run && decisionPath && origin?.scenario && (
            <p className="small-muted">
              Prueba de sensibilidad no disponible: tu combo no tiene reach en el nodo de la decisión o la acción tomada no se pudo localizar en el árbol resuelto.
            </p>
          )}
          {run?.metrics?.lineErrors?.length > 0 && (
            <div className="error" role="alert">
              Líneas no añadidas al árbol: {run.metrics.lineErrors.join(" · ")}
            </div>
          )}
        </section>
      )}
      <section className="pro-spot-bar">
        <div>
          <small>SPOT · {run ? "SOLUCIÓN CALCULADA" : "SIN CALCULAR"}</small>
          <b>{(run?.input.board || input.board).replaceAll(" ", "  ·  ")}</b>
          <span>
            {profileOf(run?.input || input)} · bote {fmt(run?.input.pot ?? input.pot)} bb · stack {fmt(run?.input.stack ?? input.stack)} bb · rangos supuestos
          </span>
        </div>
        <button className="secondary" onClick={() => setShowBuilder(!showBuilder)}>
          <SlidersHorizontal size={15} /> {showBuilder ? "Cerrar editor" : "Editar spot y rangos"}
        </button>
      </section>
      <div className={"study-grid " + (!showBuilder ? "solution-focus" : "")}>
        {showBuilder && (
          <section className="panel solver-config pro-config">
            <div className="pro-presets">
              <small>SITUACIÓN REAL (TABLAS DE REFERENCIA, FLOP AL AZAR)</small>
              <div className="tpl-chips">
                {TEMPLATES.map((t) => (
                  <button key={t.id} onClick={() => loadTemplate(t.id)} className={origin?.context?.source?.id === t.id ? "active" : ""}>
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="section-title">
              <h2>Construye el escenario</h2>
              <SlidersHorizontal size={17} />
            </div>
            <label className="field">
              Mesa y rake
              <select
                value={profile}
                onChange={(e) => {
                  const p = e.target.value;
                  setProfile(p);
                  setInput({ ...input, rakeRate: p === "Sin rake" ? 0 : 0.1, rakeCap: p === "NL2" ? 1000 : 25, unit: p === "NL2" ? 2 : p === "Sin rake" ? 100 : 10, roundRake: p !== "Sin rake" });
                }}
              >
                <option>NL10</option>
                <option>NL2</option>
                <option>Sin rake</option>
                <option>Personalizado</option>
              </select>
            </label>
            <p className="small-muted">
              {profile === "NL2" ? "NL2: 10 %; cap no identificado. 1.000 bb como límite técnico desactivado para botes habituales." : "NL10: 10 %; cap 2,50 € observado en manos de seis jugadores repartidos."} Se excluye bonus conocido y se redondea al céntimo. Calibrado sobre tu historial, no tarifa oficial.
            </p>
            <label className="field">
              Board
              <input
                value={input.board}
                onChange={(e) => {
                  // Cambiar el board rompe la historia real: pasa a ser un spot manual.
                  setOrigin(null);
                  setInput({ ...input, board: e.target.value });
                }}
                aria-describedby="board-help"
              />
            </label>
            {(() => {
              const cards = parseCards(input.board);
              const bad = cards.length < 3 || cards.length > 5 || new Set(cards).size !== cards.length || cards.some((c) => !/^[2-9TJQKA][cdhs]$/.test(c));
              return bad ? (
                <p className="error" id="board-help" role="alert">
                  Board inválido: 3, 4 o 5 cartas distintas, p. ej. «Ks 3s 9d».
                </p>
              ) : (
                <p className="small-muted" id="board-help">
                  <CardRow cards={cards} size="xs" />
                </p>
              );
            })()}
            <div className="triple-fields">
              {[
                ["pot", "Bote (bb)"],
                ["stack", "Stack (bb)"],
                ["bonus", "Bonus (bb)"],
              ].map(([k, l]) => (
                <label className="field" key={k}>
                  {l}
                  <input
                    type="number"
                    inputMode="decimal"
                    value={input[k]}
                    onChange={(e) => {
                      setOrigin(null);
                      setInput({ ...input, [k]: +e.target.value });
                    }}
                    aria-invalid={input[k] < 0 || (k !== "bonus" && !(input[k] > 0))}
                  />
                  {k !== "bonus" && !(input[k] > 0) && <small className="error">Debe ser mayor que 0</small>}
                </label>
              ))}
            </div>
            <RangeWorkbench board={input.board} oop={input.oop} ip={input.ip} onChange={(role: string, value: string) => setInput({ ...input, [role === "OOP" ? "oop" : "ip"]: value })} />
            <SizeMenu
              label="Apostar"
              value={engineToSizes(input.betSizes)}
              onChange={(ids) => setInput({ ...input, betSizes: sizesToEngine(ids), addedLines: [] })}
              min={1}
              kind="bet"
            />
            <SizeMenu
              label="Subir (raise)"
              value={engineToSizes(input.raiseSizes)}
              onChange={(ids) => setInput({ ...input, raiseSizes: sizesToEngine(ids), addedLines: [] })}
              min={0}
              kind="raise"
            />
            <p className="small-muted">Menú fijo: no ir, pasar, igualar, 1/3, 2/3, bote, overbet 120 % y all-in. Desactiva opciones para aligerar el árbol; nunca se añaden otros tamaños. Rangos: QQ+, AJs+, KQs, AsKh:0.5.</p>
            <button className="text-button" onClick={() => setShowAdvanced(!showAdvanced)}>
              {showAdvanced ? "Ocultar" : "Mostrar"} precisión y rake
            </button>
            {showAdvanced && (
              <>
                <div className="triple-fields">
                  {[
                    ["rakeRate", "Tasa 0–1"],
                    ["rakeCap", "Cap (bb)"],
                    ["unit", "Cént./bb"],
                  ].map(([k, l]) => (
                    <label className="field" key={k}>
                      {l}
                      <input type="number" step="any" value={input[k]} onChange={(e) => setInput({ ...input, [k]: +e.target.value })} />
                    </label>
                  ))}
                </div>
                <label className="field">
                  Máximo de iteraciones
                  <select value={iters} onChange={(e) => setIters(+e.target.value)}>
                    {[100, 300, 1000, 3000].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Objetivo NashConv/2 · % bote
                  <select value={tolerance} onChange={(e) => setTolerance(+e.target.value)}>
                    {[0.05, 0.1, 0.25, 0.5].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
            <label className="pro-memory-toggle">
              <input type="checkbox" checked={allowCompression} onChange={(e) => setAllowCompression(e.target.checked)} />
              <span>Si no cabe, probar primero almacenamiento comprimido (mismo árbol; diferencias de EV medidas en docs/ENGINE_COMPRESSION.md).</span>
            </label>
            <label className="pro-memory-toggle">
              <input type="checkbox" checked={autoSimplify} onChange={(e) => setAutoSimplify(e.target.checked)} />
              <span>Si aun así no cabe, probar tamaños más simples y mostrar el árbol realmente resuelto.</span>
            </label>
            <div className="sp-panel" aria-live="polite">
              <h3>
                <Gauge size={15} /> Presupuesto de memoria antes de calcular
              </h3>
              {!estimate ? (
                <p>Estimando…</p>
              ) : requestedRow?.error ? (
                <p className="error" role="alert">
                  {requestedRow.error}
                </p>
              ) : (
                <>
                  <p>
                    Árbol solicitado: <b>{MB(requestedRow.uncompressed)}</b> sin compresión · <b>{MB(requestedRow.compressed)}</b> comprimido · límite {MB(requestedRow.limit)} · combos {requestedRow.combos?.join(" / ")}.
                  </p>
                  <p>
                    <label className="field inline-field">
                      Presupuesto de memoria
                      <select value={budgetMb} onChange={(e) => setBudgetMb(+e.target.value)}>
                        {[128, 192, 256, 384, 512].map((m) => (
                          <option key={m} value={m}>
                            {m} MB{m === 192 ? " (seguro en móvil)" : m >= 384 ? " (móviles con mucha RAM)" : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                    {nextPlan ? (
                      <>
                        Se resolverá: <b>{nextPlan.reason}</b> ({MB(nextPlan.bytes)}; apuestas {nextPlan.betSizes}; raises {nextPlan.raiseSizes || "ninguno"}).
                        {nextPlan.betSizes !== requestedRow.betSizes || nextPlan.raiseSizes !== requestedRow.raiseSizes ? " Cambia el árbol y sus EV." : ""}
                      </>
                    ) : (
                      <b className="error">Ningún plan cabe en el presupuesto: reduce rangos, sube el presupuesto o empieza el árbol más tarde.</b>
                    )}
                  </p>
                  {!nextPlan && origin?.context && origin.scenario.origin.rootStreet === "flop" && (origin.scenario.line || []).some((l: any) => l.kind === "card") && (
                    <button
                      className="secondary"
                      onClick={() => {
                        const sc = scenarioFromHistory(origin.context, origin.scenario.origin.decisionIndex, { charts: preflopSource.charts as any, rootAtStreet: true });
                        setOrigin({ scenario: sc, context: origin.context });
                        setInput(sc.input);
                      }}
                    >
                      Versión ligera: empezar el árbol en la calle de la decisión
                    </button>
                  )}
                  <p>
                  </p>
                  {requestedRow.lineErrors?.length > 0 && <p className="error">Líneas inválidas: {requestedRow.lineErrors.join(" · ")}</p>}
                </>
              )}
            </div>
            {error && (
              <div className="error" role="alert">
                {error}
              </div>
            )}
            {progress ? (
              <>
                <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done}>
                  <i style={{ width: (100 * progress.done) / progress.total + "%" }} />
                </div>
                <p className="small-muted">{budget}</p>
                <p className="small-muted">
                  {progress.done}/{progress.total} · NashConv/2 {fmt(progress.metric, 3)} % · {MB(progress.memoryBytes)}
                  {progress.compressed ? " · comprimido" : ""}
                </p>
                <button
                  className="secondary full"
                  onClick={() => {
                    worker.current?.terminate();
                    setProgress(null);
                    setLive(false);
                  }}
                >
                  <Square size={15} />
                  Cancelar
                </button>
              </>
            ) : (
              <button className="primary full" onClick={launch}>
                <Play size={16} />
                Calcular estrategia
              </button>
            )}
            <p className="small-muted">Cálculo local. Presupuesto 192 MB; hasta 60 s antes de finalizar con el resultado alcanzado.</p>
          </section>
        )}
        <div>
          {error && !showBuilder && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          {run && node ? (
            <section className="panel" id="sec-rango">
              <div className="solution-top">
                <div>
                  <span className={"badge " + (pct <= run.tolerance ? "green" : "amber")}>{pct <= run.tolerance ? "Objetivo medido alcanzado" : "Revisar convergencia"}</span>
                  <h2>Rangos y matriz</h2>
                </div>
                <button className="icon-button" aria-label="Exportar cálculo avanzado" onClick={() => exportJson("PokerLab_DCFR.json", { ...run, context: undefined })}>
                  <Download size={18} />
                </button>
              </div>
              {simplified && (
                <div className="pro-memory-note">
                  <b>Árbol adaptado al límite de memoria.</b> Solicitado: apuestas <b>{run.requestedInput.betSizes}</b>, raises <b>{run.requestedInput.raiseSizes || "ninguno"}</b>. Resuelto: apuestas <b>{run.input.betSizes}</b>, raises <b>{run.input.raiseSizes || "ninguno"}</b>. Board, rangos, bote, stack y rake son los solicitados; la solución es de otro juego y no sustituye al original.
                </div>
              )}
              {run.input.compress && !simplified && <div className="notice compact-notice">Resuelto con almacenamiento comprimido de 16 bits: mismo árbol que el solicitado; pequeñas diferencias numéricas documentadas.</div>}
              <div className="solution-metrics">
                <div>
                  <small>NashConv / 2</small>
                  <b>
                    {fmt(pct, 3)}% <em>bote inicial</em>
                  </b>
                </div>
                <div>
                  <small>Iteraciones</small>
                  <b>{run.metrics.iterations}</b>
                </div>
                <div>
                  <small>Memoria</small>
                  <b>{MB(run.metrics.memoryBytes)}</b>
                </div>
              </div>
              <p className="small-muted">
                {fmt(run.durationMs / 1000, 2)} s · {run.metrics.combos.join(" / ")} combos · {fmt(run.input.rakeRate * 100, 0)} % rake. Con rake se miden ganancias de desviación de ambos jugadores; no se presupone suma cero.
              </p>
              <div className="tree-nav">
                <button className="secondary" disabled={!node.path.length} onClick={() => explore(node.path.slice(0, -1))}>
                  <ChevronLeft size={15} />
                  Atrás
                </button>
                <button className="text-button" onClick={() => explore([])}>
                  Raíz
                </button>
                {decisionPath && !atDecision && (
                  <button className="text-button" onClick={() => explore(decisionPath)}>
                    <Target size={14} /> Decisión de la mano
                  </button>
                )}
                <span>{semantic.length ? semantic.map((s) => s.label).join(" → ") : "Inicio del árbol"} · bote {fmt(node.pot)} bb</span>
              </div>
              {!node.chance && !node.terminal && rows.length > 0 && (
                <>
                  <div className="pro-view-head">
                    <div>
                      <h3>Rango de {nodeRole} en este nodo</h3>
                      <small>Flechas para moverte por la matriz; Intro para elegir una mano.</small>
                    </div>
                    <div className="pro-view-tabs" role="group" aria-label="Métrica de la matriz">
                      {(
                        [
                          ["strategy", "Acción"],
                          ["ev", "EV"],
                          ["equity", "Equity"],
                        ] as const
                      ).map(([view, label]) => (
                        <button key={view} className={matrixView === view ? "active" : ""} aria-pressed={matrixView === view} onClick={() => setMatrixView(view)}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <MatrixGrid label={`Matriz de ${nodeRole}: ${matrixView === "strategy" ? "frecuencia por acción" : matrixView === "ev" ? "EV medio" : "equity media"}`} cell={cell} selected={cls} onSelect={(k) => { setCls(k); const first = (byClass.get(k) || [])[0]; if (first && !(ckey && handClassOf([ckey.slice(0, 2), ckey.slice(2)]) === k)) setCkey(comboKey(first.cards)); }} />
                  <div className="legend-row">
                    {matrixView === "strategy"
                      ? actions.map((a: any, i: number) => (
                          <span key={i}>
                            <i style={{ background: actionColor(a, node.pot) }} />
                            {a.label}
                          </span>
                        ))
                      : <span>{matrixView === "equity" ? "Equity media por clase (0–100 %)" : `EV medio por clase de ${fmt(evMin, 2)} a ${fmt(evMax, 2)} bb`}; escala relativa a este nodo.</span>}
                  </div>
                  {cls && (
                    <div className="pro-combos" role="list" aria-label={"Combos de " + cls}>
                      {classRows.map((c) => (
                        <button key={c.combo} role="listitem" className={"pro-combo" + (comboKey(c.cards) === ckey ? " is-selected" : "")} onClick={() => setCkey(comboKey(c.cards))} aria-pressed={comboKey(c.cards) === ckey}>
                          <span className="profile-stat">
                            <CardRow cards={c.cards} size="xs" />
                            <span>
                              Eq. {fmt(c.equity * 100, 1)} % · reach {fmt(c.reach, 2)}
                            </span>
                          </span>
                          {actions.map((a: any, i: number) => (
                            <span className="pro-ev-row" key={i}>
                              <span>
                                <i style={{ background: actionColor(a, node.pot) }} />
                                {a.label}
                              </span>
                              <b>{fmt(c.strategy[i] * 100, 1)}%</b>
                              <span>{fmt(c.ev[i], 3)} bb</span>
                            </span>
                          ))}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="sp-row-actions">
                    <button className="primary" onClick={() => onPractice({ run, node: nodeL, combo: selectedCombo || weightedCombo(node), spot })}>
                      <Target size={16} />
                      {selectedCombo ? `Practicar ${selectedCombo.combo} en este nodo` : "Practicar este nodo (combo por reach)"}
                    </button>
                  </div>
                  <details className="lock-panel">
                    <summary>Laboratorio de hipótesis · node-lock</summary>
                    <p className="small-muted">Fija la misma mezcla rival para todos los combos de este nodo y recalcula desde la raíz. Es un supuesto explotativo, no una estrategia de equilibrio. Compáralo con el caso sin lock.</p>
                    <label className="field">
                      Frecuencias 0–1 por orden de acción
                      <input value={lock} onChange={(e) => setLock(e.target.value)} placeholder={actions.map(() => fmt(1 / actions.length, 2).replace(",", ".")).join(", ")} />
                    </label>
                    <button
                      className="secondary full"
                      onClick={() => {
                        const f = lock.split(",").map(Number);
                        if (f.length !== actions.length || Math.abs(f.reduce((a, b) => a + b, 0) - 1) > 0.0001 || f.some((x) => x < 0 || !Number.isFinite(x))) {
                          setError("Las frecuencias deben sumar 1 y coincidir con el número de acciones.");
                          return;
                        }
                        setInput({ ...run.input, locked: [{ path: node.path, frequencies: f }] });
                        setShowBuilder(true);
                        setError("Lock preparado. Pulsa Calcular estrategia para resolver la respuesta a esa hipótesis.");
                      }}
                    >
                      Preparar re-solve
                    </button>
                    <button className="text-button" onClick={() => setInput({ ...input, locked: [] })}>
                      Quitar locks ({input.locked?.length || 0})
                    </button>
                  </details>
                </>
              )}
            </section>
          ) : (
            <section className="panel empty-solver">
              <h2>Sin solución para este spot todavía.</h2>
              <p>Revisa el presupuesto de memoria y pulsa «Calcular estrategia». Después podrás recorrer el árbol, elegir una mano y practicar ese nodo.</p>
            </section>
          )}
          {explanation && (
            <div id="sec-porque">
              <ExplanationCard e={explanation} />
            </div>
          )}
          {run && node?.actions && rows.length > 0 && <CompositionChart node={nodeL} />}
          {run && node?.actions && <EquityDistribution node={node} />}
          {saved.length > 0 && (
            <section className="panel saved-solutions">
              <div className="section-title">
                <h2>Tu biblioteca de cálculos</h2>
                <span className="badge">{saved.length} guardados</span>
              </div>
              {saved.slice(0, 8).map((s) => (
                <button
                  className="saved-row"
                  key={s.runId}
                  onClick={() => {
                    openRun(s, s.decisionPath);
                    setLive(s.runId === current.current?.runId && live);
                  }}
                >
                  <span>
                    {s.input.board}
                    {s.context ? " · desde mano " + String(s.context.source.id).slice(-6) : " · manual"}
                    <small>
                      {fmt(s.input.rakeRate * 100, 0)} % rake · {s.metrics.iterations} iter. · {Object.keys(s.nodes).length} nodos guardados{s.input.compress ? " · comprimido" : ""}
                    </small>
                  </span>
                </button>
              ))}
            </section>
          )}
          <div className="notice compact-notice">
            <Info size={15} /> Rake calibrado sobre tu historial Escape, no tarifa oficial vigente. Solución del árbol seleccionado; no representa todos los tamaños posibles.
          </div>
        </div>
      </div>
    </>
  );
}
export { snapshotAt };

/** Selector del menú de tamaños: solo opciones del menú, activables. */
function SizeMenu({ label, value, onChange, min, kind }: { label: string; value: SizeId[]; onChange: (ids: SizeId[]) => void; min: number; kind: "bet" | "raise" }) {
  return (
    <fieldset className="size-menu">
      <legend>{label}</legend>
      <div role="group" aria-label={label}>
        {MENU_SIZES.map((m) => {
          const on = value.includes(m.id);
          return (
            <button
              key={m.id}
              type="button"
              className={on ? "on" : ""}
              aria-pressed={on}
              disabled={on && value.length <= min}
              onClick={() => onChange(on ? value.filter((x) => x !== m.id) : ALL_SIZES.filter((x) => x === m.id || value.includes(x)))}
            >
              {kind === "bet" ? m.bet : m.raise}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
