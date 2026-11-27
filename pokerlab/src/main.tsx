import React, { useState, useEffect, useMemo, useRef } from "react";
import { gunzipSync, strFromU8 } from "fflate";
import { createRoot } from "react-dom/client";
import {
  Home,
  ChartNoAxesCombined,
  Layers,
  GraduationCap,
  Ellipsis,
  ArrowUpRight,
  ArrowRight,
  ChevronRight,
  ChevronLeft,
  Upload,
  Download,
  Settings,
  ShieldCheck,
  WifiOff,
  Search,
  Play,
  Pause,
  RotateCcw,
  Check,
  Plus,
  Minus,
  X,
  Spade,
  BookOpen,
  Target,
  Activity,
  SlidersHorizontal,
  Info,
  Clock,
  CheckCircle2,
  Trash2,
  Copy,
  Square,
  Menu,
} from "lucide-react";
import { hasInitialData, loadInitialData } from "./initial-data-loader";
import { spotFromHand } from "./spot/from-history.ts";
import { spotFromChart } from "./spot/from-chart.ts";
import { scenarioFromHistory } from "./spot/scenario.ts";
import { classifyDecision, heroDecisionIndexes, LEGAL_LABEL, snapshotAt, STREET_LABEL, SUPPORT_LABEL } from "./spot/model.ts";
import { SpotStudio } from "./spot/ui/SpotStudio.tsx";
import { EvBars, ExplanationCard } from "./spot/ui/Analysis.tsx";
import { actionColor } from "./spot/ui/palette.ts";
import { explainCombo } from "./spot/explain.ts";
import { coverageCounts, coverageRows, observedByPosition, opportunityStats, statsByPosition, winningsSeries, type PositionRow } from "./analytics.ts";
import { conceptProgress, dueItems, postflopConcepts, preflopConcepts, schedule } from "./practice/srs.ts";
import { aggregate } from "./parser.js";
import { handClass, expandRange, ENGINE } from "./solver.js";
import * as db from "./db";
import SolverWorker from "./solver.worker?worker&inline";
import ImportWorker from "./import.worker?worker&inline";
import "./style.css";
import "./spot/ui/spot.css";
import "./theme.css";
import { ProLab, comboKey } from "./pro";
import {PreflopLab} from "./preflop";
import preflopSource from "./preflop-charts.json";
import {preflopQuestion,historyClusters,weightedCombo,similarSolvedRun,chartForHand} from "./practice-utils.js";
import { spotFromRun } from "./spot/from-solver.ts";
import { MENU_DEFAULT, labelNode } from "./spot/menu.ts";
import { TEMPLATES, randomFlop, templateSpot } from "./practice/templates.ts";
import ProWorker from "./pro.worker?worker&inline";
const fmt = (n: number, d = 1): string =>
  new Intl.NumberFormat("es-ES", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
    useGrouping: true,
  }).format(Math.abs(n) < 0.5 * 10 ** -d ? 0 : n);
const euro = (c: number) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(
    c / 100,
  );
const signed = (n: number, d = 1) => (n > 0 ? "+" : "") + fmt(n, d);
const date = (s: string) =>
  new Date(s).toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
    timeZone: "Europe/Madrid",
  });
const defaultInput = {
  board: "Ks 3s 9d 3c Qd",
  pot: 20,
  bet: 15,
  stack: 80,
  oop: "KK,QQ,99,AKs,AJs,ATs",
  ip: "KQs,KJs,QJs,JJ,TT",
  rake: 0,
};
const nodes = [
  "OOP · inicio",
  "IP · tras check",
  "IP · frente a bet",
  "OOP · check / bet",
];
function download(name: string, data: any, type = "application/json") {
  const b = new Blob(
      [typeof data === "string" ? data : JSON.stringify(data, null, 2)],
      { type },
    ),
    a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
function Card({
  value,
  small = false,
  hidden = false,
}: {
  value?: string;
  small?: boolean;
  hidden?: boolean;
}) {
  let suit = value?.[1];
  return (
    <span
      className={
        "card " + (small ? "small " : "") + (hidden ? "back" : suit || "")
      }
      aria-label={hidden ? "Carta oculta" : value}
    >
      {hidden ? (
        <Spade size={14} />
      ) : (
        <>
          <b>{value?.[0]}</b>
          <span>{{ s: "♠", h: "♥", d: "♦", c: "♣" }[suit || "s"]}</span>
        </>
      )}
    </span>
  );
}
function Badge({ children, tone = "" }: any) {
  return <span className={"badge " + tone}>{children}</span>;
}
function SectionTitle({ title, aside }: any) {
  return (
    <div className="section-title">
      <h2>{title}</h2>
      {aside}
    </div>
  );
}
function Empty({ title, children }: any) {
  return (
    <div className="empty">
      <Layers />
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
function Chart({ hands, unit, setUnit }: any) {
  const [focus, setFocus] = useState<number | null>(null);
  const series = useMemo(() => winningsSeries(hands, unit === "€" ? "€" : "bb"), [hands, unit]);
  const step = Math.max(1, Math.floor(series.length / 300));
  const pts = series.filter((_, i) => i % step === 0 || i === series.length - 1);
  const w = 800,
    ht = 220,
    padL = 44,
    padR = 10,
    padY = 16;
  const all = pts.flatMap((p) => [p.t, p.sd, p.nsd]);
  const min = Math.min(0, ...all),
    max = Math.max(0.0001, ...all);
  const y = (v: number) => padY + (1 - (v - min) / (max - min || 1)) * (ht - padY * 2);
  const x = (i: number) => padL + (i / Math.max(pts.length - 1, 1)) * (w - padL - padR);
  const path = (k: "t" | "sd" | "nsd") => pts.map((p, i) => (i ? "L" : "M") + x(i).toFixed(1) + "," + y(p[k]).toFixed(1)).join(" ");
  const ticks = [min, (min + max) / 2, max];
  const last = series[series.length - 1];
  const f = (v: number) => (unit === "€" ? euro(Math.round(v * 100)) : signed(v) + " bb");
  return (
    <section className="panel chart-panel" aria-label="Gráfica de ganancias">
      <SectionTitle
        title="Ganancias"
        aside={
          <div className="segmented">
            {["bb", "€"].map((u) => (
              <button key={u} onClick={() => setUnit(u)} className={u === unit ? "selected" : ""} aria-pressed={u === unit}>
                {u}
              </button>
            ))}
          </div>
        }
      />
      <div className="chart-legend" role="list">
        <span role="listitem"><i className="ln ln-t" />Total <b>{f(last.t)}</b></span>
        <span role="listitem"><i className="ln ln-sd" />Con showdown <b>{f(last.sd)}</b></span>
        <span role="listitem"><i className="ln ln-nsd" />Sin showdown <b>{f(last.nsd)}</b></span>
      </div>
      <div
        className="chart"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setFocus(Math.max(0, Math.min(pts.length - 1, Math.round(((e.clientX - r.left) / r.width) * (pts.length - 1)))));
        }}
        onPointerLeave={() => setFocus(null)}
      >
        <svg viewBox={`0 0 ${w} ${ht}`} role="img" aria-label={`Ganancia acumulada en ${hands.length} manos: total ${f(last.t)}, con showdown ${f(last.sd)}, sin showdown ${f(last.nsd)}`}>
          {ticks.map((t, k) => (
            <g key={k}>
              <line x1={padL} x2={w - padR} y1={y(t)} y2={y(t)} className="grid" />
              <text x={padL - 6} y={y(t) + 4} textAnchor="end" className="tick">
                {fmt(t, 0)}
              </text>
            </g>
          ))}
          <line x1={padL} x2={w - padR} y1={y(0)} y2={y(0)} className="zero" />
          <path d={path("nsd")} className="ln-nsd-path" />
          <path d={path("sd")} className="ln-sd-path" />
          <path d={path("t")} className="ln-t-path" />
          {focus !== null && <line x1={x(focus)} x2={x(focus)} y1={padY} y2={ht - padY} className="cursor" />}
        </svg>
        {focus !== null && (
          <div className="chart-tip">
            Mano {fmt(Math.min(hands.length, focus * step), 0)} · total {f(pts[focus].t)} · SD {f(pts[focus].sd)} · sin SD {f(pts[focus].nsd)}
          </div>
        )}
      </div>
      <div className="chart-dates">
        <span>{hands[0] ? date(hands[0].date) : "—"}</span>
        <span>{fmt(hands.length, 0)} manos · incluye promociones</span>
        <span>{hands.length ? date(hands.at(-1).date) : "—"}</span>
      </div>
    </section>
  );
}
function StatsTable({ hands }: any) {
  const { rows, total } = useMemo(() => statsByPosition(hands), [hands]);
  const cols: [keyof PositionRow, string, string][] = [
    ["vpip", "VPIP", "Pone dinero voluntariamente preflop"],
    ["pfr", "PFR", "Sube preflop"],
    ["threeBet", "3B", "3bet frente a un open"],
    ["foldTo3Bet", "F3B", "Fold frente a 3bet tras abrir"],
    ["cbet", "CB", "C-bet en flop heads-up"],
    ["foldToCbet", "FCB", "Fold frente a c-bet heads-up"],
    ["wtsd", "WTSD", "Llega a showdown tras ver el flop"],
    ["wsd", "W$SD", "Gana dinero en showdown"],
  ];
  const cell = (c: any) => (c.n ? Math.round((c.k / c.n) * 100) : null);
  return (
    <section className="panel stats-panel" aria-label="Estadísticas por posición">
      <SectionTitle title="Estadísticas por posición" aside={<Badge>% · n</Badge>} />
      <div className="table-scroll" tabIndex={0} aria-label="Tabla desplazable">
        <table className="tracker-table">
          <thead>
            <tr>
              <th scope="col">Pos</th>
              <th scope="col">Manos</th>
              <th scope="col">bb/100</th>
              {cols.map(([k, l, d]) => (
                <th scope="col" key={k as string} title={d}>
                  {l}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...rows, total].map((r) => (
              <tr key={r.position} className={r.position === "Total" ? "total" : ""}>
                <th scope="row">{r.position}</th>
                <td>{fmt(r.hands, 0)}</td>
                <td className={r.bb100 < 0 ? "negative" : "positive"}>{signed(r.bb100, 1)}</td>
                {cols.map(([k]) => {
                  const c: any = (r as any)[k];
                  const v = cell(c);
                  return (
                    <td key={k as string} title={`${c.k}/${c.n}`}>
                      {v == null ? "—" : v}
                      <small>{c.n}</small>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small-muted">Cada celda: porcentaje y, debajo, el número de oportunidades. Con pocas oportunidades la cifra es poco fiable. bb/100 es el resultado observado (incluye promociones).</p>
    </section>
  );
}
function App() {
  const [page, setPage] = useState("Inicio"),
    [hands, setHands] = useState<any[]>([]),
    [ready, setReady] = useState(false),
    [filter, setFilter] = useState("Todos"),
    [bonus, setBonus] = useState("Todos"),
    [unit, setUnit] = useState("bb"),
    [solution, setSolution] = useState<any>(null),
    [solutions, setSolutions] = useState<any[]>([]),
    [attempts, setAttempts] = useState<any[]>([]),
    [input, setInput] = useState<any>(defaultInput),
    [node, setNode] = useState(0),
    [combo, setCombo] = useState(""),
    [selected, setSelected] = useState<any>(null),
    [studySeed, setStudySeed] = useState<any>(null),
    [toast, setToast] = useState(""),
    [importing, setImporting] = useState(false),
    [progress, setProgress] = useState<any>(null),
    [solverError, setSolverError] = useState(""),
    [hero, setHero] = useState("_Delo_"),
    [iterations, setIterations] = useState(3000),
    [reduceMotion, setReduceMotion] = useState(false),
    [fourColor, setFourColor] = useState(true),
    [installEvent, setInstallEvent] = useState<any>(null),
    [drill, setDrill] = useState<any>(null),
    [answer, setAnswer] = useState<number | null>(null),
    [preflopDrill, setPreflopDrill] = useState<any>(null),
    [preflopAnswer, setPreflopAnswer] = useState<string | null>(null),
    [practiceMode, setPracticeMode] = useState('realista'),
    [practiceStreet, setPracticeStreet] = useState('preflop'),
    [practiceChartId, setPracticeChartId] = useState(preflopSource.charts[0].id),
    [historyClusterId, setHistoryClusterId] = useState(''),
    [proSolutions, setProSolutions] = useState<any[]>([]),
    [search, setSearch] = useState(""),
    [sort, setSort] = useState("recent"),
    [handPage, setHandPage] = useState(0),
    [more, setMore] = useState("Academia"),
    [lesson, setLesson] = useState<number | null>(null),
    [clearConfirm, setClearConfirm] = useState(false),
    [replayIndex, setReplayIndex] = useState<number | null>(null),
    [openRequest, setOpenRequest] = useState<any>(null),
    [srs, setSrs] = useState<Record<string, any>>({}),
    [coverageStreet, setCoverageStreet] = useState("Todas"),
    [practiceView, setPracticeView] = useState<number | null>(null),
    [preflopFocus, setPreflopFocus] = useState<any>(null),
    [pickerOpen, setPickerOpen] = useState(false),
    [tplId, setTplId] = useState("co-btn"),
    [tplStreet, setTplStreet] = useState("any"),
    [tplBusy, setTplBusy] = useState<any>(null),
    [tplError, setTplError] = useState(""),
    [tplMB, setTplMB] = useState(0),
    [budgetMb, setBudgetMb] = useState<number>(() => ((navigator as any).deviceMemory >= 6 ? 384 : 192));
  const tplWorker = useRef<Worker | null>(null),
    tplRun = useRef<any>(null);
  const worker = useRef<Worker | null>(null),
    fileInput = useRef<HTMLInputElement>(null);
  const message = (t: string) => {
    setToast(t);
    setTimeout(() => setToast(""), 4500);
  };
  const navigate = (p: string) => {
    setPage(p);
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    db.getZ("pro-solutions").then((s) => setProSolutions(s || [])).catch(() => {});
  }, [page]);
  useEffect(() => {
    setPracticeView(null);
    setPickerOpen(false);
  }, [drill?.created, preflopDrill?.created]);
  const clusters=useMemo(()=>historyClusters(hands,preflopSource.charts),[hands]);
  const saveSrs = (next: Record<string, any>) => {
    setSrs(next);
    db.putZ("srs", next).catch(() => {});
  };
  const openPreflopQuestion = (chartId = practiceChartId, hand?: string, origin = "Tabla de referencia elegida.") => {
    try {
      const chart = preflopSource.charts.find((c: any) => c.id === chartId);
      const q = preflopQuestion(preflopSource.charts, chartId, Math.random, hand);
      const d = { v: 2, kind: "preflop", key: `pf:${chartId}:${q.hand}`, created: Date.now(), origin, question: q, spot: spotFromChart(chart, q.hand), concepts: preflopConcepts(chart) };
      setPreflopDrill(d);
      setPreflopAnswer(null);
      setDrill(null);
      setPracticeChartId(chartId);
      db.putZ("drill", { drill: d, answer: null }).catch(() => {});
    } catch (e) {
      message(String((e as Error).message));
    }
  };
  const runSummary = (run: any) => ({
    runId: run.runId,
    engine: run.engine,
    input: run.input,
    requestedInput: run.requestedInput,
    metrics: run.metrics,
    tolerance: run.tolerance,
    memoryFailures: run.memoryFailures,
    scenario: run.scenario ? { assumptions: run.scenario.assumptions, heroRole: run.scenario.heroRole, origin: run.scenario.origin } : null,
  });
  const openProQuestion = (run: any, origin: string, nodeArg?: any, comboArg?: any) => {
    const raw = nodeArg || run?.root;
    const n = raw && run ? labelNode(run.nodes, raw) : raw,
      c = comboArg || weightedCombo(n);
    if (!c || !n?.actions?.length) {
      message("La solución guardada no tiene decisiones entrenables en ese nodo. Abre el árbol y elige otro.");
      return;
    }
    const role = n.player === 0 ? "OOP" : "IP";
    const spot = spotFromRun(run, n.path, { heroCombo: c.cards, heroRole: role });
    const d = {
      v: 2,
      kind: "postflop",
      key: `pro:${run.runId}:${JSON.stringify(n.path)}:${comboKey(c.cards)}`,
      created: Date.now(),
      origin,
      runId: run.runId,
      path: n.path,
      comboKey: comboKey(c.cards),
      spot,
      node: n,
      combo: c,
      run: runSummary(run),
      concepts: postflopConcepts(spot, n, c),
    };
    setDrill(d);
    setAnswer(null);
    setPreflopDrill(null);
    db.putZ("drill", { drill: d, answer: null }).catch(() => {});
  };
  const prepareRandomPostflop=()=>{
    const deck='AKQJT98765432'.split('').flatMap(r=>['s','h','d','c'].map(s=>r+s));
    for(let i=deck.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}
    const street=3+Math.floor(Math.random()*3),board=deck.slice(0,street).join(' ');
    setStudySeed({input:{board,oop:'AA,KK,QQ,JJ,AKs,AQs,AJs',ip:'TT,99,88,KQs,QJs,JTs,AKo',pot:street===3?6.5:street===4?14:24,stack:street===3?80:street===4?70:60,...MENU_DEFAULT,rakeRate:.1,rakeCap:25,unit:10,bonus:0,roundRake:true,addedLines:[],locked:[]},note:'Spot aleatorio de estudio. Ajusta ambos rangos y los tamaños; la respuesta aparece después de calcular.',created:Date.now()});
    navigate('Estudio');
  };
  // ---- Práctica realista: un solve de flop, muchas preguntas; motor liberable ----
  const releaseTpl = () => {
    tplWorker.current?.terminate();
    tplWorker.current = null;
    tplRun.current = null;
    setTplMB(0);
  };
  const sampleTpl = () => {
    if (!tplWorker.current || !tplRun.current) return prepareTpl();
    setTplBusy({ phase: "sample" });
    tplWorker.current.postMessage({ type: "sample", runId: tplRun.current.runId, street: tplStreet });
  };
  const prepareTpl = () => {
    releaseTpl();
    setTplError("");
    const t = TEMPLATES.find((x) => x.id === tplId) || TEMPLATES[0];
    const flop = randomFlop();
    let built: any;
    try {
      built = templateSpot(t, flop, preflopSource.charts as any);
    } catch (e) {
      setTplError(String((e as Error).message));
      return;
    }
    const w = new ProWorker();
    tplWorker.current = w;
    setTplBusy({ phase: "solve", done: 0, total: 120, flop });
    w.onmessage = (e: any) => {
      const d = e.data;
      if (d.type === "budget") setTplBusy((b: any) => ({ ...(b || {}), plan: d }));
      if (d.type === "progress") setTplBusy((b: any) => ({ ...(b || {}), phase: "solve", ...d }));
      if (d.type === "error") {
        setTplError(d.message);
        setTplBusy(null);
        releaseTpl();
      }
      if (d.type === "result") {
        tplRun.current = { ...d.result, scenario: built.scenario, context: built.context, template: t };
        setTplMB(d.result.metrics?.memoryBytes || 0);
        setTplBusy({ phase: "sample" });
        w.postMessage({ type: "sample", runId: d.result.runId, street: tplStreet });
      }
      if (d.type === "sample") {
        const r = tplRun.current;
        const nodes = { ...r.nodes };
        for (const n of d.nodes) nodes[JSON.stringify(n.path)] = n;
        r.nodes = nodes;
        const last = d.nodes[d.nodes.length - 1];
        const tree = r.input.betSizes !== r.requestedInput?.betSizes || r.input.raiseSizes !== r.requestedInput?.raiseSizes ? ` Árbol reducido por memoria: apuestas ${r.input.betSizes}; raises ${r.input.raiseSizes || "ninguno"}.` : "";
        openProQuestion(r, `Spot realista · ${r.template.label} · flop ${r.input.board}. La línea hasta tu decisión sigue las frecuencias del equilibrio.${tree}`, last);
        setTplBusy(null);
      }
    };
    w.onerror = (e: any) => {
      setTplError("No se pudo ejecutar el motor: " + e.message);
      setTplBusy(null);
      releaseTpl();
    };
    w.postMessage({ type: "solve", input: { ...built.scenario.input, memoryLimitMb: budgetMb }, iterations: 120, tolerance: 0.5, autoSimplify: true, allowCompression: true, timeLimitMs: 90000, runId: crypto.randomUUID() });
  };
  useEffect(() => {
    if (page !== "Práctica") releaseTpl();
  }, [page]);
  const reopenDrill = (d: any) => {
    if (d.kind === "preflop") {
      setPreflopDrill({ ...d, created: Date.now() });
      setPreflopAnswer(null);
      setDrill(null);
    } else {
      setDrill({ ...d, created: Date.now() });
      setAnswer(null);
      setPreflopDrill(null);
    }
  };
  const practiceNext = () => {
    if (practiceMode === "realista") {
      sampleTpl();
      return;
    }
    if (practiceMode === "review") {
      const due = dueItems(srs);
      if (!due.length) {
        message("No hay repasos pendientes ahora. Los fallos vuelven a los 10 minutos; los aciertos, más tarde.");
        return;
      }
      reopenDrill(due[0].drill);
      return;
    }
    if (practiceStreet === "preflop") {
      if (practiceMode === "history") {
        const cluster = clusters.find((c) => c.id === historyClusterId) || clusters[0];
        if (!cluster) {
          message("No hay pérdidas con una secuencia preflop comparable a las tablas.");
          return;
        }
        const h = hands.find((x) => x.id === cluster.example.id) || cluster.example;
        openPreflopQuestion(cluster.chartId, handClass(h.cards), "Tema inspirado en manos con resultado negativo (no demuestra un error).");
      } else openPreflopQuestion(practiceMode === "random" ? preflopSource.charts[Math.floor(Math.random() * preflopSource.charts.length)].id : practiceChartId);
      return;
    }
    if (practiceMode === "history") {
      const pool = hands.filter((x) => x.netbb < 0 && x.board?.length >= 3);
      const h = pool[Math.floor(Math.random() * pool.length)];
      const found = h && similarSolvedRun(h, proSolutions);
      if (found) {
        openProQuestion(found.run, "Analogía: board de textura similar a una mano con resultado negativo. No es tu línea histórica ni su evaluación.");
        return;
      }
      message("No hay un solve guardado con textura comparable. Resuelve y guarda un spot postflop primero.");
      return;
    }
    if (proSolutions.length) {
      openProQuestion(proSolutions[Math.floor(Math.random() * proSolutions.length)], "Spot aleatorio entre tus soluciones postflop realmente resueltas.");
      return;
    }
    message("Calcula un spot postflop primero para practicar con EV medido.");
    navigate("Estudio");
  };
  useEffect(() => {
    Promise.all([
      db.getZ("hands"),
      db.getZ("solutions"),
      db.getZ("attempts"),
      db.get("settings"),
      db.getZ("drill"),
      db.getZ("srs"),
    ])
      .then(async ([h, s, a, c, d, q]) => {
        if (q) setSrs(q);
        if (h) setHands(h);
        else if (hasInitialData)
          loadInitialData()
            .then((x) => setHands(x))
            .catch(() => message("No se pudo cargar el historial inicial."));
        if (s) {
          setSolutions(s);
          if (s.length) setSolution(s[0]);
        }
        if (a) setAttempts(a);
        if (c) {
          setReduceMotion(c.reduceMotion);
          setFourColor(c.fourColor);
        }
        if (d?.drill?.v === 2) {
          if (d.drill.kind === "preflop") {
            setPreflopDrill(d.drill);
            setPreflopAnswer(d.answer ?? null);
          } else {
            setDrill(d.drill);
            setAnswer(d.answer);
          }
        }
        setReady(true);
      })
      .catch(() => {
        setReady(true);
        message("Almacenamiento no disponible: exporta antes de cerrar.");
      });
    const onInstall = (e) => {
      e.preventDefault();
      setInstallEvent(e);
    };
    window.addEventListener("beforeinstallprompt", onInstall);
    // Sin service worker dentro de un marco (p. ej. Artifact de claude.ai) ni en file://.
    if ("serviceWorker" in navigator && location.protocol !== "file:" && window.top === window.self)
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    return () => {
      worker.current?.terminate();
      window.removeEventListener("beforeinstallprompt", onInstall);
    };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("reduce-motion", reduceMotion);
    document.documentElement.classList.toggle("two-color", !fourColor);
    if (ready) db.put("settings", { reduceMotion, fourColor }).catch(() => {});
  }, [reduceMotion, fourColor, ready]);
  const filtered = useMemo(
    () =>
      hands.filter(
        (h) =>
          (filter === "Todos" || h.bb === (filter === "NL2" ? 2 : 10)) &&
          (bonus === "Todos" ||
            (bonus === "Con bonus" ? h.bonus > 0 : !h.bonus)),
      ),
    [hands, filter, bonus],
  );
  const stats = useMemo(() => aggregate(filtered), [filtered]);
  // Spots para revisar: manos recientes con alguna decisión heads-up postflop
  // estudiable en el solver (proxy). El resultado no mide un error GTO.
  const reviewSeeds = useMemo(() => {
    const out: any[] = [];
    for (const h of [...filtered].reverse()) {
      if (out.length >= 3) break;
      if (!h.board?.length) continue;
      const s = spotFromHand(h);
      if (heroDecisionIndexes(s).some((d) => classifyDecision(s, d).status === "proxy")) out.push(h);
    }
    return out;
  }, [filtered]);
  const covAll = useMemo(() => (page === "Mis manos" ? coverageRows(filtered) : []), [filtered, page]);
  const coverage = useMemo(() => coverageCounts(coverageStreet === "Todas" ? covAll : covAll.filter((r) => r.street === coverageStreet)), [covAll, coverageStreet]);
  const opportunities = useMemo(() => (page === "Mis manos" ? opportunityStats(filtered) : []), [filtered, page]);
  const observed = useMemo(() => (page === "Mis manos" ? observedByPosition(filtered) : []), [filtered, page]);
  const cohorts = useMemo(
    () =>
      ["SB", "BB", "BTN"].map((pos) => {
        let rows = filtered.filter(
          (h) =>
            h.position === pos &&
            !h.bonus &&
            h.actions.find(
              (a) =>
                a.player === "Hero" &&
                a.before &&
                !a.type.startsWith("posts") &&
                a.street === "preflop",
            )?.type === "calls" &&
            h.actions.find(
              (a) =>
                a.player === "Hero" &&
                a.before &&
                !a.type.startsWith("posts") &&
                a.street === "preflop",
            )?.before.raises === 1,
        );
        return {
          pos,
          n: rows.length,
          net: rows.reduce((a, h) => a + h.netbb, 0),
          rows,
        };
      }),
    [filtered],
  );
  const saveSolution = async (result) => {
    const key = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(
        JSON.stringify({
          engine: ENGINE,
          input: result.input,
          iterations: result.iterations,
        }),
      ),
    );
    result.key = Array.from(new Uint8Array(key))
      .map((x) => x.toString(16).padStart(2, "0"))
      .join("");
    const next = [
      result,
      ...solutions.filter((s) => s.key !== result.key),
    ].slice(0, 15);
    setSolutions(next);
    setSolution(result);
    setNode(0);
    setCombo("");
    await db.putZ("solutions", next);
  };
  const runSolver = () => {
    setSolverError("");
    setProgress({ done: 0, total: iterations });
    worker.current?.terminate();
    const w = new SolverWorker();
    worker.current = w;
    w.onmessage = (e) => {
      const d = e.data;
      if (d.type === "progress") setProgress(d);
      if (d.type === "error") {
        setProgress(null);
        setSolverError(d.message);
        w.terminate();
      }
      if (d.type === "result") {
        setProgress(null);
        saveSolution(d.result)
          .then(() => message("Solución calculada y guardada"))
          .catch(() => message("Solución calculada; no se pudo guardar."));
        w.terminate();
      }
    };
    w.onerror = (e) => {
      setProgress(null);
      setSolverError(e.message);
      w.terminate();
    };
    w.postMessage({ input, iterations });
  };
  // Paquete de historial ya procesado (.json o .json.gz): se fusiona sin servidor.
  const importPack = async (f: File) => {
    const bytes = new Uint8Array(await f.arrayBuffer());
    const text = bytes[0] === 0x1f && bytes[1] === 0x8b ? strFromU8(gunzipSync(bytes)) : strFromU8(bytes);
    const data = JSON.parse(text);
    const incoming = Array.isArray(data) ? data : Array.isArray(data?.hands) ? data.hands : null;
    if (!incoming || incoming.some((h: any) => !h?.id || !Array.isArray(h.actions) || !Array.isArray(h.seats))) throw Error("El archivo no es un historial de PokerLab");
    const all = [...new Map([...hands, ...incoming].map((h) => [h.id, h])).values()].sort((a, b) => a.date.localeCompare(b.date));
    setHands(all);
    await db.putZ("hands", all);
    message(`${all.length - hands.length} manos nuevas · ${incoming.length - (all.length - hands.length)} ya estaban`);
  };
  const importFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const selectedFiles = Array.from(files);
    const packs = selectedFiles.filter((f) => /\.(json|gz|plab)$/i.test(f.name));
    if (packs.length) {
      setImporting(true);
      try {
        for (const f of packs) await importPack(f);
      } catch (e) {
        message("No se pudo importar: " + (e as Error).message);
      }
      setImporting(false);
      if (packs.length === selectedFiles.length) return;
    }
    setImporting(true);
    let w = new ImportWorker();
    let salt = (await db.get("salt").catch(() => null)) || crypto.randomUUID();
    await db.put("salt", salt).catch(() => {});
    w.onmessage = async (e) => {
      if (e.data.type === "error") {
        message(e.data.message);
        setImporting(false);
      } else {
        const incoming = e.data.hands,
          all = [
            ...new Map([...hands, ...incoming].map((h) => [h.id, h])).values(),
          ].sort((a, b) => a.date.localeCompare(b.date));
        setHands(all);
        await db
          .put("hands", all)
          .catch(() => message("No se pudo guardar: exporta una copia."));
        setImporting(false);
        message(
          `${all.length - hands.length} manos nuevas · ${incoming.length - (all.length - hands.length)} duplicadas`,
        );
      }
      w.terminate();
    };
    w.onerror = () => {
      setImporting(false);
      message("Error al importar");
      w.terminate();
    };
    let fs = await Promise.all(
      selectedFiles.map(async (f) => ({
        name: f.name,
        bytes: await f.arrayBuffer(),
      })),
    );
    w.postMessage({ files: fs, hero, salt });
  };
  const recordAttempt = (attempt: any, d: any) => {
    const list = [attempt, ...attempts].slice(0, 2000);
    setAttempts(list);
    db.putZ("attempts", list).catch(() => {});
    // Repasos acotados: como máximo 80 ejercicios (se descartan los más antiguos).
    const next = { ...srs, [d.key]: schedule(srs[d.key], d.key, d, attempt.correct) };
    const keys = Object.keys(next).sort((a, b) => (next[b].last || 0) - (next[a].last || 0));
    for (const k of keys.slice(80)) delete next[k];
    saveSrs(next);
  };
  const answerDrill = (idx: number) => {
    setAnswer(idx);
    const e = explainCombo({ run: drill.run, node: drill.node, combo: drill.combo, chosen: idx, chosenLabel: "tu respuesta", assumptions: drill.run.scenario?.assumptions || [] });
    recordAttempt(
      { date: new Date().toISOString(), kind: "postflop", key: drill.key, concepts: drill.concepts, correct: e.verdict!.kind !== "worse", verdict: e.verdict!.kind, loss: e.verdict!.gap, tolerance: e.verdict!.tolerance, answer: idx, runId: drill.runId, path: drill.path, comboKey: drill.comboKey },
      drill,
    );
    db.putZ("drill", { drill, answer: idx }).catch(() => {});
  };
  const answerPreflop = (option: string) => {
    setPreflopAnswer(option);
    const q = preflopDrill.question;
    recordAttempt({ date: new Date().toISOString(), kind: "preflop", key: preflopDrill.key, concepts: preflopDrill.concepts, correct: option === q.correct, answer: option, chartId: q.chartId, hand: q.hand }, preflopDrill);
    db.putZ("drill", { drill: preflopDrill, answer: option }).catch(() => {});
  };
  const nav = [
    { name: "Inicio", icon: Home },
    { name: "Preflop", icon: BookOpen },
    { name: "Estudio", label: "Solver", icon: Layers },
    { name: "Mis manos", label: "Manos", icon: ChartNoAxesCombined },
    { name: "Práctica", icon: Target },
    { name: "Más", icon: Ellipsis },
  ];
  const currency = (h: any) =>
    unit === "€" ? euro(h.net) : signed(h.netbb) + " bb";
  const FilterBar = () => (
    <div className="filters">
      <div className="segmented">
        {["Todos", "NL2", "NL10"].map((f) => (
          <button
            key={f}
            className={filter === f ? "selected" : ""}
            onClick={() => {
              setFilter(f);
              setHandPage(0);
            }}
          >
            {f === "Todos" ? "Todos los niveles" : f}
          </button>
        ))}
      </div>
      <select
        aria-label="Filtrar promociones"
        value={bonus}
        onChange={(e) => setBonus(e.target.value)}
      >
        {["Todos", "Sin bonus", "Con bonus"].map((b) => (
          <option key={b} value={b}>
            {b === "Todos" ? "Con y sin bonus" : b}
          </option>
        ))}
      </select>
    </div>
  );
  const HandRow = ({ h }: any) => (
    <button className="hand-row" onClick={() => setSelected(h)}>
      <span className="hole-cards">
        {h.cards.map((c: string) => (
          <Card key={c} value={c} small />
        ))}
      </span>
      <span className="hand-info">
        <b>
          {h.position} <span className="muted">· NL{h.bb}</span>
        </b>
        <small>
          {h.preflopType} · {date(h.date)} {h.bonus ? "· Bonus" : ""}
        </small>
      </span>
      <span className={"hand-result " + (h.net >= 0 ? "positive" : "negative")}>
        {currency(h)}
        <ChevronRight size={16} />
      </span>
    </button>
  );
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Spade fill="currentColor" />
          </div>
          <span>
            PokerLab <small>GTO</small>
          </span>
        </div>
        <div className="nav-caption">TU LABORATORIO</div>
        <nav>
          {nav.map(({ name, label, icon: Icon }) => (
            <button
              key={name}
              className={page === name ? "active" : ""}
              onClick={() => navigate(name)}
            >
              <Icon size={20} />
              <span>{label || name}</span>
              {name === "Estudio" && <span className="tiny-pill">CFR</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="local-note">
            <ShieldCheck size={18} />
            <div>
              <b>Tus datos, contigo</b>
              <small>Estudio local y privado</small>
            </div>
          </div>
          <button
            className="profile"
            onClick={() => {
              setMore("Ajustes");
              navigate("Más");
            }}
          >
            <span className="avatar">D</span>
            <span>
              Mi espacio<small>Jugador · NL2 / NL10</small>
            </span>
            <Settings size={17} />
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="mobile-brand">
            <span className="brand-dot" aria-hidden="true">
              <Spade fill="currentColor" size={15} />
            </span>
            <span className="mobile-title">{{ Inicio: "PokerLab", Estudio: "Solver", "Mis manos": "Mis manos", Práctica: "Práctica", Preflop: "Preflop", Más: "Más" }[page] || page}</span>
          </div>
          <div className="breadcrumb">
            Mi espacio <ChevronRight size={13} />
            <b>{page==='Estudio'?'Solver postflop':page}</b>
          </div>
          <div className="top-actions">
            <span className="status">
              <i className="dot lime" />
              Solo estudio
            </span>
            <button
              className="icon-button"
              aria-label="Importar historial"
              onClick={() => fileInput.current?.click()}
            >
              <Upload size={19} />
            </button>
            <button className="icon-button" aria-label="Ajustes, academia y datos" onClick={() => navigate("Más")}>
              <Settings size={19} />
            </button>
          </div>
        </header>
        <main>
          <input
            ref={fileInput}
            type="file"
            accept=".zip,.txt,.json,.gz"
            multiple
            hidden
            onChange={(e) => {
              importFiles(e.target.files);
              e.target.value = "";
            }}
          />
          {page === "Inicio" && (
            <div className="home">
              <section className="home-hero" aria-label="Resumen">
                <div className="home-hero-top">
                  <div>
                    <span className="eyebrow">TU LABORATORIO · {filter === "Todos" ? "NL2 + NL10" : filter}</span>
                    <h1 className="home-title">
                      {stats.n ? (
                        <>
                          <span className={stats.net >= 0 ? "positive" : "negative"}>{euro(stats.net)}</span> en {fmt(stats.n, 0)} manos
                        </>
                      ) : (
                        "Importa tus manos para empezar"
                      )}
                    </h1>
                    <p className="home-sub">Resultado observado tras rake. No mide la calidad de tus decisiones.</p>
                  </div>
                  <button className="icon-button" aria-label="Importar historial" disabled={importing} onClick={() => fileInput.current?.click()}>
                    <Upload size={18} />
                  </button>
                </div>
                <div className="kpi-row" role="list">
                  <div className="kpi" role="listitem">
                    <small>bb/100</small>
                    <b className={stats.bb >= 0 ? "positive" : "negative"}>{signed(stats.n ? (stats.bb / stats.n) * 100 : 0)}</b>
                  </div>
                  <div className="kpi" role="listitem">
                    <small>VPIP / PFR</small>
                    <b>
                      {fmt(stats.vpip, 0)} / {fmt(stats.pfr, 0)}
                    </b>
                  </div>
                  <div className="kpi" role="listitem">
                    <small>Decisiones</small>
                    <b>{fmt(stats.decisions, 0)}</b>
                  </div>
                  <div className="kpi" role="listitem">
                    <small>Diagnósticos validados</small>
                    <b>0</b>
                  </div>
                </div>
              </section>
              <section className="next-step" aria-label="Siguiente paso">
                {proSolutions.length > 0 && (
                  <button
                    className="next-card primary-card"
                    onClick={() => {
                      setOpenRequest({ runId: proSolutions[0].runId, path: proSolutions[0].decisionPath || [], comboKey: proSolutions[0].scenario?.heroCombo ? comboKey(proSolutions[0].scenario.heroCombo) : "", created: Date.now() });
                      navigate("Estudio");
                    }}
                  >
                    <Layers size={20} />
                    <span>
                      <b>Continuar último solve</b>
                      <small>
                        {proSolutions[0].input.board} · bote {fmt(proSolutions[0].input.pot)} bb{proSolutions[0].context ? " · de tu mano" : ""}
                      </small>
                    </span>
                    <ArrowRight size={18} />
                  </button>
                )}
                <button
                  className="next-card"
                  onClick={() => {
                    setPracticeMode(dueItems(srs).length ? "review" : "random");
                    navigate("Práctica");
                  }}
                >
                  <Target size={20} />
                  <span>
                    <b>{dueItems(srs).length ? `${dueItems(srs).length} repasos pendientes` : "Entrenar decisiones"}</b>
                    <small>{attempts.length} decisiones entrenadas · repaso espaciado</small>
                  </span>
                  <ArrowRight size={18} />
                </button>
              </section>
              <section className="quick-grid" aria-label="Accesos rápidos">
                {[
                  { p: "Mis manos", icon: ChartNoAxesCombined, t: "Revisar manos", d: "Replayer y cobertura" },
                  { p: "Estudio", icon: Layers, t: "Resolver spot", d: "Menú ⅓ · ⅔ · bote · 1,2× · all-in" },
                  { p: "Preflop", icon: BookOpen, t: "Tablas preflop", d: "46 tablas de referencia" },
                  { p: "Práctica", icon: Target, t: "Practicar", d: "Preflop y postflop" },
                ].map(({ p, icon: Icon, t, d }) => (
                  <button key={p} className="quick-card" onClick={() => navigate(p)}>
                    <Icon size={20} />
                    <b>{t}</b>
                    <small>{d}</small>
                  </button>
                ))}
              </section>
              <FilterBar />
              <section className="panel compact-panel">
                <SectionTitle
                  title="Manos para llevar al solver"
                  aside={
                    <button className="text-button" onClick={() => navigate("Mis manos")}>
                      Ver todas <ArrowUpRight size={14} />
                    </button>
                  }
                />
                {reviewSeeds.length ? (
                  reviewSeeds.map((h) => <HandRow key={h.id} h={h} />)
                ) : (
                  <p className="small-muted">Sin manos heads-up postflop con estos filtros.</p>
                )}
                <p className="small-muted">Manos recientes con una decisión heads-up postflop estudiable. El resultado no mide un error GTO.</p>
              </section>
              <Chart hands={filtered} unit={unit} setUnit={setUnit} />
            </div>
          )}
          {page === "Preflop" && <PreflopLab focus={preflopFocus} onSolver={({range,role,note})=>{setStudySeed({input:{board:'Ks 3s 9d',oop:role==='OOP'?range:'KK,QQ,99,AKs,AJs,ATs',ip:role==='IP'?range:'KQs,KJs,QJs,JJ,TT',pot:6.5,stack:100,...MENU_DEFAULT,rakeRate:.1,rakeCap:25,unit:10,bonus:0,roundRake:true,addedLines:[],locked:[]},note,created:Date.now()});navigate('Estudio')}}/>}
          {page === "Estudio" && (
            <ProLab
              seed={studySeed}
              openRequest={openRequest}
              onOpenHand={(id: string, i: number) => {
                const h = hands.find((x) => x.id === id);
                if (!h) {
                  message("La mano de origen ya no está en tu historial local.");
                  return;
                }
                setReplayIndex(i);
                setSelected(h);
              }}
              onPractice={({ run, node, combo }: any) => {
                openProQuestion(run, "Nodo elegido en el solver.", node, combo);
                navigate("Práctica");
              }}
            />
          )}
          {page === "Mis manos" && (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">TRACKER</div>
                  <h1>
                    Historial y estadísticas
                  </h1>
                  <p>
                    Resultados observados, decisiones reconstruidas y revisión
                    mano a mano.
                  </p>
                </div>
                <button
                  className="primary"
                  disabled={importing}
                  onClick={() => fileInput.current?.click()}
                >
                  <Upload size={16} />
                  {importing ? "Importando…" : "Importar"}
                </button>
              </div>
              <FilterBar />
              <div className="stats-grid four">
                <div className="stat">
                  <span>Neto</span>
                  <strong className={stats.net >= 0 ? "positive" : "negative"}>
                    {euro(stats.net)}
                  </strong>
                  <small>{fmt(stats.n, 0)} manos filtradas</small>
                </div>
                <div className="stat">
                  <span>Con bonus</span>
                  <strong>
                    {euro(
                      filtered
                        .filter((h) => h.bonus)
                        .reduce((a, h) => a + h.net, 0),
                    )}
                  </strong>
                  <small>{filtered.filter((h) => h.bonus).length} manos</small>
                </div>
                <div className="stat">
                  <span>Sin bonus</span>
                  <strong>
                    {euro(
                      filtered
                        .filter((h) => !h.bonus)
                        .reduce((a, h) => a + h.net, 0),
                    )}
                  </strong>
                  <small>{filtered.filter((h) => !h.bonus).length} manos</small>
                </div>
                <div className="stat">
                  <span>Diagnóstico GTO validado</span>
                  <strong>
                    {coverage.counts.validated} <em>/{fmt(coverage.total, 0)}</em>
                  </strong>
                  <small>{fmt(coverage.counts.proxy, 0)} estudiables como proxy con supuestos</small>
                </div>
              </div>
              <Chart hands={filtered} unit={unit} setUnit={setUnit} />
              <StatsTable hands={filtered} />
              <div className="notice">
                <Info size={17} />
                <span>
                  Los grupos con y sin bonus son distintos. Su comparación no
                  demuestra causalidad. El rake mostrado en los TXT es el de
                  toda la mesa.
                </span>
              </div>
              <section className="panel" aria-label="Cobertura del motor">
                <SectionTitle title="Cobertura de tus decisiones" aside={<Badge>{fmt(coverage.total, 0)} decisiones del héroe</Badge>} />
                <p className="section-description">
                  Qué se puede estudiar hoy con cálculo y con qué garantía. <b>Ninguna</b> decisión histórica tiene diagnóstico GTO validado: faltan rangos de llegada reconstruidos y pruebas de sensibilidad.
                </p>
                <div className="practice-segment" role="group" aria-label="Filtrar cobertura por calle">
                  {["Todas", "preflop", "flop", "turn", "river"].map((x) => (
                    <button key={x} className={coverageStreet === x ? "active" : ""} aria-pressed={coverageStreet === x} onClick={() => setCoverageStreet(x)}>
                      {x === "Todas" ? "Todas" : STREET_LABEL[x as "flop"]}
                    </button>
                  ))}
                </div>
                <div className="coverage-bar" role="img" aria-label={(["validated", "proxy", "reference", "insufficient", "unsupported"] as const).map((k) => `${SUPPORT_LABEL[k]}: ${coverage.counts[k]}`).join(", ")}>
                  {(["validated", "proxy", "reference", "insufficient", "unsupported"] as const).map((k) =>
                    coverage.counts[k] ? (
                      <span key={k} className={"cov-" + k} style={{ width: (coverage.counts[k] / coverage.total) * 100 + "%" }}>
                        {coverage.counts[k]}
                      </span>
                    ) : null,
                  )}
                </div>
                <div className="sp-coverage-legend">
                  {(["validated", "proxy", "reference", "insufficient", "unsupported"] as const).map((k) => (
                    <span key={k}>
                      <i className={"cov-" + k} />
                      {SUPPORT_LABEL[k]}: <b>{fmt(coverage.counts[k], 0)}</b> / {fmt(coverage.total, 0)}
                    </span>
                  ))}
                </div>
                <p className="small-muted">
                  Proxy = heads-up postflop convertible en un solve con rangos supuestos (se abre desde el replayer). Referencia = preflop, solo tabla cualitativa. No soportado = multiway en la calle. Denominador: decisiones voluntarias del héroe con los filtros actuales.
                </p>
              </section>
              <section className="panel" aria-label="Oportunidades y frecuencias">
                <SectionTitle title="Oportunidades y frecuencias" aside={<Badge>Descriptivo · IC Wilson 95 %</Badge>} />
                <table className="opp-table">
                  <thead>
                    <tr>
                      <th scope="col">Spot</th>
                      <th scope="col">k / n</th>
                      <th scope="col">Frecuencia</th>
                      <th scope="col">IC 95 %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {opportunities.map((o) => (
                      <tr key={o.id}>
                        <td>
                          {o.label}
                          <small>{o.definition}</small>
                        </td>
                        <td>
                          {fmt(o.k, 0)} / {fmt(o.n, 0)}
                        </td>
                        <td>{o.n ? fmt(o.p * 100) + " %" : "—"}</td>
                        <td>{o.n ? `${fmt(o.lo * 100)}–${fmt(o.hi * 100)} %` : "sin muestra"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="small-muted">Frecuencias observadas, no errores. Sin baseline GTO validado para tus mesas; los intervalos tratan las manos como independientes (sesiones y rivales repetidos reducen la precisión real).</p>
                <h3>Resultado observado por posición</h3>
                <table className="opp-table">
                  <thead>
                    <tr>
                      <th scope="col">Posición</th>
                      <th scope="col">Manos</th>
                      <th scope="col">bb/100 observado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {observed.map((o) => (
                      <tr key={o.position}>
                        <td>{o.position}</td>
                        <td>{fmt(o.n, 0)}</td>
                        <td className={o.bb100 < 0 ? "negative" : "positive"}>{signed(o.bb100)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="small-muted">Resultado neto incluye promociones y varianza; no es pérdida de EV ni ordena errores.</p>
              </section>
              <section className="panel">
                <SectionTitle
                  title="Prioridades de revisión"
                  aside={<Badge>Descriptivo · sin scoring GTO</Badge>}
                />
                <p className="section-description">
                  Primer call frente a una subida, sin bonus. Pérdidas
                  históricas; no pérdidas de EV.
                </p>
                <div className="cohorts">
                  {cohorts.map((c) => (
                    <button
                      key={c.pos}
                      onClick={() => {
                        setSearch(c.pos);
                        setSort("loss");
                        setHandPage(0);
                        document
                          .getElementById("hand-list")
                          ?.scrollIntoView({
                            behavior: reduceMotion ? "instant" : "smooth",
                          });
                      }}
                    >
                      <span className="position-badge">{c.pos}</span>
                      <div>
                        <b>Call desde {c.pos}</b>
                        <small>{c.n} manos observadas</small>
                      </div>
                      <strong className={c.net < 0 ? "negative" : "positive"}>
                        {signed(c.net)} bb
                      </strong>
                      <ChevronRight size={15} />
                    </button>
                  ))}
                </div>
              </section>
              <section className="panel" id="hand-list">
                <SectionTitle
                  title="Historial de manos"
                  aside={
                    <button
                      className="text-button"
                      onClick={() => download("PokerLab_manos.json", filtered)}
                    >
                      Exportar <Download size={14} />
                    </button>
                  }
                />
                <div className="search-row">
                  <div className="search-field">
                    <Search size={17} />
                    <input
                      placeholder="Posición, cartas o ID…"
                      aria-label="Buscar manos"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setHandPage(0);
                      }}
                    />
                  </div>
                  <select
                    aria-label="Orden de manos"
                    value={sort}
                    onChange={(e) => {
                      setSort(e.target.value);
                      setHandPage(0);
                    }}
                  >
                    <option value="recent">Más recientes</option>
                    <option value="loss">Mayor pérdida</option>
                    <option value="win">Mayor ganancia</option>
                  </select>
                </div>
                {(() => {
                  let list = filtered
                    .filter(
                      (h) =>
                        !search ||
                        (
                          h.id +
                          " " +
                          h.position +
                          " " +
                          h.cards.join(" ") +
                          " " +
                          handClass(h.cards)
                        )
                          .toLowerCase()
                          .includes(search.toLowerCase()),
                    )
                    .sort((a, b) =>
                      sort === "loss"
                        ? a.netbb - b.netbb
                        : sort === "win"
                          ? b.netbb - a.netbb
                          : b.date.localeCompare(a.date),
                    );
                  return (
                    <>
                      {list
                        .slice(handPage * 12, (handPage + 1) * 12)
                        .map((h) => (
                          <HandRow key={h.id} h={h} />
                        ))}
                      {!list.length && (
                        <Empty title="No hay manos con estos filtros">
                          Cambia los filtros o importa otro historial.
                        </Empty>
                      )}
                      <div className="pagination">
                        <span>
                          {list.length ? handPage * 12 + 1 : 0}–
                          {Math.min((handPage + 1) * 12, list.length)} de{" "}
                          {list.length}
                        </span>
                        <button
                          aria-label="Página anterior"
                          disabled={!handPage}
                          onClick={() => setHandPage(handPage - 1)}
                        >
                          <ChevronLeft size={18} />
                        </button>
                        <button
                          aria-label="Página siguiente"
                          disabled={(handPage + 1) * 12 >= list.length}
                          onClick={() => setHandPage(handPage + 1)}
                        >
                          <ChevronRight size={18} />
                        </button>
                      </div>
                    </>
                  );
                })()}
              </section>
            </>
          )}
          {page === "Práctica" && (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">ENTRENAMIENTO</div>
                  <h1>
                    Práctica
                  </h1>
                  <p>Tablas preflop sin EV inventado y decisiones postflop con EV medido en un solve guardado.</p>
                </div>
                <Badge tone="green">{attempts.length} decisiones entrenadas</Badge>
              </div>
              {(drill?.v === 2 || preflopDrill) && !pickerOpen && (
                <div className="practice-compact">
                  <button className="primary" onClick={practiceNext}>
                    Siguiente ejercicio <ArrowRight size={16} />
                  </button>
                  <button className="secondary" onClick={() => setPickerOpen(true)}>
                    Cambiar tipo
                  </button>
                </div>
              )}
              {(drill?.v === 2 || preflopDrill) && !pickerOpen && practiceMode === "realista" && tplMB > 0 && (
                <div className="engine-chip" role="status">
                  <span>Motor del spot activo · {fmt(tplMB / 1048576, 0)} MB · se libera al salir</span>
                  <button className="text-button" onClick={releaseTpl}>
                    Liberar
                  </button>
                </div>
              )}
              {(!(drill?.v === 2 || preflopDrill) || pickerOpen) && (
              <section className="panel practice-pick">
                <div className="section-title">
                  <h2>Elige qué entrenar</h2>
                  <Target size={18} />
                </div>
                <div className="practice-segment" role="group" aria-label="Origen del ejercicio">
                  {[
                    ["realista", "Spot realista"],
                    ["history", "De mis manos"],
                    ["selected", "Elegir"],
                    ["review", `Repasar (${dueItems(srs).length})`],
                  ].map(([key, label]) => (
                    <button key={key} className={practiceMode === key ? "active" : ""} aria-pressed={practiceMode === key} onClick={() => setPracticeMode(key)}>
                      {label}
                    </button>
                  ))}
                </div>
                {practiceMode === "realista" && (
                  <div className="tpl-form">
                    <label className="field">
                      Situación preflop
                      <select value={tplId} onChange={(e) => setTplId(e.target.value)}>
                        {TEMPLATES.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      Calle de la decisión
                      <select value={tplStreet} onChange={(e) => setTplStreet(e.target.value)}>
                        <option value="any">Cualquiera</option>
                        <option value="flop">Flop</option>
                        <option value="turn">Turn</option>
                        <option value="river">River</option>
                      </select>
                    </label>
                    <label className="field">
                      Memoria del motor
                      <select value={budgetMb} onChange={(e) => setBudgetMb(+e.target.value)}>
                        {[128, 192, 256, 384, 512].map((m) => (
                          <option key={m} value={m}>
                            {m} MB
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
                {practiceMode !== "review" && practiceMode !== "realista" && (
                  <div className="practice-segment" role="group" aria-label="Calle">
                    {[
                      ["preflop", "Preflop · tabla"],
                      ["postflop", "Postflop · solve"],
                    ].map(([key, label]) => (
                      <button key={key} className={practiceStreet === key ? "active" : ""} aria-pressed={practiceStreet === key} onClick={() => setPracticeStreet(key)}>
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                {practiceMode === "history" && practiceStreet === "preflop" && (
                  <label className="field">
                    Situaciones con pérdidas registradas
                    <select value={historyClusterId} onChange={(e) => setHistoryClusterId(e.target.value)}>
                      <option value="">Mayor pérdida acumulada</option>
                      {clusters.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.position}
                          {c.villain ? " vs " + c.villain : ""} · {c.group} · {c.count} manos · {fmt(c.netbb)} bb resultado
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {practiceMode === "selected" && practiceStreet === "preflop" && (
                  <label className="field">
                    Secuencia y posición
                    <select value={practiceChartId} onChange={(e) => setPracticeChartId(e.target.value)}>
                      {preflopSource.charts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.group} · {c.name} · {c.profile}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {practiceMode === "selected" && practiceStreet === "postflop" && (
                  <label className="field">
                    Solución calculada
                    <select value={practiceChartId} onChange={(e) => setPracticeChartId(e.target.value)}>
                      <option value="">Elige una solución</option>
                      {proSolutions.map((r) => (
                        <option key={r.runId} value={r.runId}>
                          {r.input.board} · bote {fmt(r.input.pot)} bb · {r.input.betSizes}
                          {r.context ? " · desde mano importada" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {practiceMode === "realista" && tplBusy && (
                  <div className="tpl-progress" role="status" aria-live="polite">
                    <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={tplBusy.total || 1} aria-valuenow={tplBusy.done || 0}>
                      <i style={{ width: tplBusy.phase === "solve" ? (100 * (tplBusy.done || 0)) / (tplBusy.total || 1) + "%" : "100%" }} />
                    </div>
                    <small>
                      {tplBusy.phase === "solve"
                        ? `Resolviendo el flop ${tplBusy.flop?.join(" ") || ""} · ${tplBusy.done || 0}/${tplBusy.total} iteraciones${tplBusy.plan ? ` · ${tplBusy.plan.message.replace("Preparando ", "")}` : ""}${tplBusy.memoryBytes ? ` · ${fmt(tplBusy.memoryBytes / 1048576, 0)} MB` : ""}`
                        : "Eligiendo una decisión según las frecuencias del equilibrio…"}
                    </small>
                  </div>
                )}
                {practiceMode === "realista" && tplError && <p className="error" role="alert">{tplError}</p>}
                {practiceMode === "realista" && tplMB > 0 && !tplBusy && (
                  <div className="engine-chip" role="status">
                    <span>Motor del spot activo · {fmt(tplMB / 1048576, 0)} MB</span>
                    <button className="text-button" onClick={releaseTpl}>
                      Liberar
                    </button>
                  </div>
                )}
                <p className="small-muted">
                  {practiceMode === "realista"
                    ? "Mesa de 6 a 100 bb con la secuencia preflop completa y rangos de las tablas. Se resuelve el flop una vez (puede tardar 1–2 min en el móvil) y de ese cálculo salen muchas preguntas de flop, turn y river. Al salir de Práctica se libera la memoria."
                    : practiceMode === "review"
                    ? "Repaso espaciado: los fallos vuelven a los 10 minutos; cada acierto alarga el intervalo (1, 3, 7 y 21 días)."
                    : practiceStreet === "preflop"
                      ? "Referencia: categorías del Excel facilitado (ZerosPoker). Algunos perfiles son NL20/NL50+ y no equivalen a NL2/NL10. Sin EV."
                      : "Postflop: EV condicional al árbol, rangos y rake de una solución guardada. «De mis manos» es una analogía por textura, nunca tu línea histórica."}
                </p>
                <button
                  className="primary"
                  disabled={!!tplBusy}
                  onClick={() => {
                    if (practiceMode === "realista") {
                      tplMB > 0 ? sampleTpl() : prepareTpl();
                      return;
                    }
                    if (practiceMode === "selected" && practiceStreet === "postflop") {
                      const r = proSolutions.find((x) => x.runId === practiceChartId);
                      if (r) openProQuestion(r, "Solución postflop seleccionada.", r.decisionPath ? r.nodes[JSON.stringify(r.decisionPath)] : undefined);
                      else message("Selecciona una solución guardada.");
                    } else practiceNext();
                  }}
                >
                  {practiceMode === "realista" ? (tplMB > 0 ? "Otra decisión del mismo flop" : "Preparar spot realista") : "Generar ejercicio"} <ArrowRight size={16} />
                </button>
                {practiceMode === "realista" && tplMB > 0 && (
                  <button className="secondary" disabled={!!tplBusy} onClick={prepareTpl}>
                    Nuevo flop
                  </button>
                )}
                {practiceStreet === "postflop" && practiceMode !== "review" && practiceMode !== "realista" && (
                  <div className="sp-row-actions">
                    {!proSolutions.length && (
                      <button className="secondary" onClick={() => navigate("Estudio")}>
                        Calcular un spot postflop
                      </button>
                    )}
                    <button className="secondary" onClick={prepareRandomPostflop}>
                      Crear un board nuevo para resolver
                    </button>
                  </div>
                )}
              </section>
              )}
              {preflopDrill ? (
                <section className="panel trainer preflop-practice" aria-label="Ejercicio preflop">
                  <SpotStudio decisionFirst spot={preflopDrill.spot} index={practiceView ?? preflopDrill.spot.decisionIndex} onIndex={(i) => setPracticeView(i)}>
                    <section className="sp-panel">
                      <span className="sp-source sp-source-preflop-chart">
                        <i aria-hidden="true" />
                        Tabla de referencia · {preflopDrill.question.group} · {preflopDrill.question.name} · {preflopDrill.question.profile}
                      </span>
                      {preflopDrill.origin && <p>{preflopDrill.origin}</p>}
                      <h3>¿Qué indica la tabla para la clase {preflopDrill.question.hand}?</h3>
                      <div className="action-buttons">
                        {preflopDrill.question.options.map((option: string) => (
                          <button
                            key={option}
                            disabled={preflopAnswer !== null}
                            onClick={() => answerPreflop(option)}
                            className={preflopAnswer === null ? "" : option === preflopDrill.question.correct ? (option === preflopAnswer ? "chosen-good" : "best-option") : option === preflopAnswer ? "chosen-bad" : "other-option"}
                          >
                            <span className="action-label">{option}</span>
                            {preflopAnswer !== null && <em>{option === preflopAnswer ? (option === preflopDrill.question.correct ? "✓ Tu respuesta" : "✕ Tu respuesta") : option === preflopDrill.question.correct ? "★ Respuesta de la tabla" : "Otra opción"}</em>}
                          </button>
                        ))}
                      </div>
                      {preflopAnswer !== null && (
                        <div className={"feedback " + (preflopAnswer === preflopDrill.question.correct ? "feedback-good" : "feedback-bad")} role="status">
                          <div className="result-line">
                            <span>{preflopAnswer === preflopDrill.question.correct ? "✓ Coincide con la tabla" : "✕ No coincide con la tabla"}</span>
                          </div>
                          <p>
                            Para la clase <b>{preflopDrill.question.hand}</b>, la casilla <b>{preflopDrill.question.cell}</b> del rango <b>{preflopDrill.question.group} · {preflopDrill.question.name}</b> indica <b>{preflopDrill.question.correct}</b>.{" "}
                            {preflopAnswer === preflopDrill.question.correct ? "Reconociste la categoría indicada." : `Elegiste ${preflopAnswer}; comprueba posición, secuencia y tamaño antes de trasladar el rango.`}
                          </p>
                          <p className="small-muted">La hoja no contiene frecuencias ni EV: no hay ΔEV que mostrar. Las cartas concretas son un ejemplo de la clase. Una mano perdida no demuestra una decisión equivocada.</p>
                          <button className="primary" onClick={practiceNext}>
                            Siguiente ejercicio <ArrowRight size={16} />
                          </button>
                        </div>
                      )}
                    </section>
                  </SpotStudio>
                </section>
              ) : drill?.v === 2 ? (
                (() => {
                  const acts = drill.node.actions;
                  const ex = answer !== null ? explainCombo({ run: drill.run, node: drill.node, combo: drill.combo, chosen: answer, chosenLabel: "tu respuesta", assumptions: drill.run.scenario?.assumptions || [] }) : null;
                  const best = drill.combo.ev.indexOf(Math.max(...drill.combo.ev));
                  const atDecision = (practiceView ?? drill.spot.decisionIndex) === drill.spot.decisionIndex;
                  return (
                    <section className="panel trainer" aria-label="Ejercicio postflop">
                      {drill.origin && <p className="small-muted">{drill.origin}</p>}
                      <SpotStudio decisionFirst spot={drill.spot} index={practiceView ?? drill.spot.decisionIndex} onIndex={(i) => setPracticeView(Math.min(i, drill.spot.decisionIndex))}>
                        <section className="sp-panel sp-decision">
                          <h3>Tu decisión con {drill.combo.combo}</h3>
                          {!atDecision && <p>Estás revisando un paso anterior. Pulsa «Volver a la decisión» para responder.</p>}
                          <div className="sp-actions">
                            {acts.map((a: any, i: number) => {
                              const gap = drill.combo.ev[best] - drill.combo.ev[i];
                              const cls = answer === null ? "" : i === best ? " is-best" : ex && gap <= ex.verdict!.tolerance ? " is-near" : " is-worse";
                              return (
                                <button key={i} className={"sp-action" + cls + (answer === i ? " is-chosen" : "")} style={{ ["--ac" as any]: actionColor(a, drill.node.pot) }} disabled={answer !== null || !atDecision} onClick={() => answerDrill(i)}>
                                  <b>{a.label}</b>
                                  {answer !== null && (
                                    <>
                                      <small>EV {signed(drill.combo.ev[i], 3)} bb · {fmt(drill.combo.strategy[i] * 100)} % en el solve</small>
                                      <em>{answer === i ? "◉ Tu respuesta" : ""}{i === best ? " ★ Mayor EV" : gap <= (ex?.verdict?.tolerance ?? 0) ? " ≈ indiferente" : ` −${fmt(gap, 3)} bb`}</em>
                                    </>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                          {answer !== null && ex && (
                            <div className={"feedback " + (ex.verdict!.kind === "worse" ? "feedback-bad" : "feedback-good")} role="status">
                              <div className="result-line">
                                <span>{ex.verdict!.kind === "best" ? "✓ Mayor EV en este cálculo" : ex.verdict!.kind === "indifferent" ? "≈ Indiferente dentro del error de cálculo" : "✕ Hay una opción con más EV"}</span>
                                <strong>{fmt(ex.verdict!.gap, 3)} bb de diferencia</strong>
                              </div>
                              <EvBars actions={acts} ev={drill.combo.ev} pot={drill.node.pot} best={best} chosen={answer} />
                              <div className="sp-row-actions">
                                <button className="primary" onClick={practiceNext}>
                                  Siguiente decisión <ArrowRight size={16} />
                                </button>
                                {!String(drill.run?.scenario?.origin?.spotId || "").startsWith("tpl:") && (
                                  <button
                                    className="secondary"
                                    onClick={() => {
                                      setOpenRequest({ runId: drill.runId, path: drill.path, comboKey: drill.comboKey, created: Date.now() });
                                      navigate("Estudio");
                                    }}
                                  >
                                    Ver solución completa
                                  </button>
                                )}
                                <button className="secondary" onClick={() => reopenDrill(drill)}>
                                  Repetir este spot
                                </button>
                              </div>
                            </div>
                          )}
                        </section>
                        {ex && <ExplanationCard e={ex} />}
                      </SpotStudio>
                    </section>
                  );
                })()
              ) : (
                <section className="panel">
                  <Empty title="Tu primera decisión">Elige una tabla preflop o calcula un spot postflop para generar ejercicios con EV y frecuencias reales.</Empty>
                </section>
              )}
              <section className="panel" aria-label="Progreso por concepto">
                <SectionTitle title="Progreso por concepto" aside={<Badge>{dueItems(srs).length} repasos pendientes</Badge>} />
                {(() => {
                  const rows = conceptProgress(attempts);
                  return rows.length ? (
                    <table className="opp-table">
                      <thead>
                        <tr>
                          <th scope="col">Concepto</th>
                          <th scope="col">n</th>
                          <th scope="col">Acierto</th>
                          <th scope="col">ΔEV medio</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.slice(0, 14).map((r) => (
                          <tr key={r.concept}>
                            <td>{r.concept}</td>
                            <td>{r.n}</td>
                            <td>{fmt((r.correct / r.n) * 100, 0)} %</td>
                            <td>{r.meanLoss == null ? "— (tabla)" : fmt(r.meanLoss, 3) + " bb"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="small-muted">Aún no hay intentos.</p>
                  );
                })()}
                <p className="small-muted">«Acierto» en postflop = mayor EV o dentro de la tolerancia numérica del solve; en preflop = coincide con la tabla. ΔEV es una métrica de entrenamiento dentro de cada árbol: no se suma como dinero ni predice tu winrate.</p>
                <button className="secondary full" onClick={() => download("PokerLab_practica.json", { attempts, srs })}>
                  <Download size={16} />
                  Exportar progreso
                </button>
              </section>
            </>
          )}
          {page === "Más" && (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">TU ESPACIO DE ESTUDIO</div>
                  <h1>
                    Más
                  </h1>
                  <p>
                    Conceptos, observaciones, cálculos y control de tus datos.
                  </p>
                </div>
              </div>
              <div className="more-tabs">
                {["Academia", "Pool", "Solver Jobs", "Ajustes"].map((x) => (
                  <button
                    key={x}
                    className={more === x ? "selected" : ""}
                    onClick={() => setMore(x)}
                  >
                    {x}
                  </button>
                ))}
              </div>
              {more === "Academia" && (
                <Academy lesson={lesson} setLesson={setLesson} />
              )}
              {more === "Pool" && (
                <>
                  <div className="notice">
                    <Info size={18} />
                    <span>
                      Solo tu muestra observada. Las manos foldeadas ocultan
                      cartas: los showdowns no estiman por sí solos la
                      frecuencia de farol del pool.
                    </span>
                  </div>
                  <Pool hands={hands} />
                  <section className="panel">
                    <h2>Antes de extraer conclusiones</h2>
                    <p>
                      Los intervalos Wilson tratan las manos como observaciones
                      independientes; la repetición de jugadores y sesiones
                      puede reducir la precisión real. No hay baseline GTO
                      comparable ni node-locking implementado.
                    </p>
                  </section>
                </>
              )}
              {more === "Solver Jobs" && (
                <section className="panel">
                  <SectionTitle
                    title="Cálculos locales"
                    aside={<Badge>{solutions.length} guardados</Badge>}
                  />
                  {progress && (
                    <p>
                      Cálculo en curso: {progress.done}/{progress.total}{" "}
                      <button
                        className="text-button"
                        onClick={() => navigate("Estudio")}
                      >
                        Abrir
                      </button>
                    </p>
                  )}
                  {solutions.length ? (
                    solutions.map((s) => (
                      <button
                        className="saved-row"
                        key={s.key}
                        onClick={() => {
                          setSolution(s);
                          setInput(s.input);
                          navigate("Estudio");
                        }}
                      >
                        <span>
                          {s.board.join(" ")}
                          <small>
                            {s.engine} · {s.iterations} iteraciones ·{" "}
                            {fmt(s.durationMs / 1000, 2)} s
                          </small>
                          <small>
                            {s.key?.slice(0, 16)} ·{" "}
                            {fmt(s.exploitabilityPct, 3)}% del bote
                          </small>
                        </span>
                        <Badge tone="green">Calculado</Badge>
                      </button>
                    ))
                  ) : (
                    <Empty title="Sin cálculos guardados">
                      El solver funciona en este dispositivo. Los resultados se
                      guardan tras finalizar.
                    </Empty>
                  )}
                </section>
              )}
              {more === "Ajustes" && (
                <div className="settings-grid">
                  <section className="panel">
                    <SectionTitle title="Tu aplicación" />
                    <div className="setting">
                      <div>
                        <b>Cuatro colores</b>
                        <small>Palos de cartas diferenciados</small>
                      </div>
                      <input
                        type="checkbox"
                        aria-label="Cuatro colores"
                        checked={fourColor}
                        onChange={(e) => setFourColor(e.target.checked)}
                      />
                    </div>
                    <div className="setting">
                      <div>
                        <b>Reducir movimiento</b>
                        <small>Transiciones y animaciones</small>
                      </div>
                      <input
                        type="checkbox"
                        aria-label="Reducir movimiento"
                        checked={reduceMotion}
                        onChange={(e) => setReduceMotion(e.target.checked)}
                      />
                    </div>
                    <label className="field">
                      Nombre del jugador al importar
                      <input
                        value={hero}
                        onChange={(e) => setHero(e.target.value)}
                      />
                    </label>
                    <button
                      className="secondary full"
                      onClick={() => fileInput.current?.click()}
                    >
                      <Upload size={16} />
                      Importar TXT / ZIP
                    </button>
                    <hr />
                    <h3>Instalar en Android</h3>
                    <p>
                      Abre la versión alojada en Chrome. En el menú ⋮ elige
                      «Añadir a pantalla de inicio» o «Instalar aplicación». La
                      opción depende del navegador y del alojamiento HTTPS.
                    </p>
                    {installEvent && (
                      <button
                        className="primary full"
                        onClick={async () => {
                          await installEvent.prompt();
                          setInstallEvent(null);
                        }}
                      >
                        Instalar PokerLab
                      </button>
                    )}
                    <p className="small-muted">
                      Los historiales, ejercicios y soluciones se guardan en
                      este navegador. Borrar sus datos también elimina tus
                      importaciones.
                    </p>
                  </section>
                  <StoragePanel
                    onCleared={(what: string) => {
                      if (what === "solves") setProSolutions([]);
                      if (what === "practice") {
                        setAttempts([]);
                        setSrs({});
                        setDrill(null);
                        setPreflopDrill(null);
                      }
                      message("Espacio liberado");
                    }}
                    releaseEngines={() => releaseTpl()}
                  />
                  <section className="panel">
                    <SectionTitle title="Privacidad y copias" />
                    <p>
                      Rivales anonimizados. Sin analítica externa, cuentas de
                      póker ni conexiones durante el juego.
                    </p>
                    <button
                      className="secondary full"
                      onClick={async () =>
                        download("PokerLab_copia_local.json", {
                          version: 1,
                          hands,
                          solutions,
                          attempts,
                          notes: await db.get("notes"),
                          salt: await db.get("salt"),
                          settings: { fourColor, reduceMotion },
                        })
                      }
                    >
                      <Download size={16} />
                      Exportar copia completa
                    </button>
                    <label className="secondary full file-button">
                      <Upload size={16} />
                      Restaurar copia
                      <input
                        hidden
                        type="file"
                        accept=".json"
                        onChange={async (e) => {
                          try {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            if (f.size > 80e6)
                              throw Error("Archivo demasiado grande");
                            const r = JSON.parse(await f.text());
                            if (
                              r.version !== 1 ||
                              !Array.isArray(r.hands) ||
                              !Array.isArray(r.solutions) ||
                              !Array.isArray(r.attempts) ||
                              r.hands.some(
                                (h) =>
                                  !h.id ||
                                  !Array.isArray(h.actions) ||
                                  !Array.isArray(h.cards) ||
                                  !Array.isArray(h.seats),
                              )
                            )
                              throw Error("Copia incompatible");
                            await db.putZ("hands", r.hands);
                            await db.putZ("solutions", r.solutions);
                            await db.putZ("attempts", r.attempts);
                            await db.put("notes", r.notes || {});
                            if (r.salt) await db.put("salt", r.salt);
                            if (r.settings) {
                              setFourColor(!!r.settings.fourColor);
                              setReduceMotion(!!r.settings.reduceMotion);
                            }
                            setDrill(null);
                            setAnswer(null);
                            await db.putZ("drill", null);
                            setHands(r.hands);
                            setSolutions(r.solutions);
                            setSolution(r.solutions[0] || null);
                            setAttempts(r.attempts);
                            message("Copia restaurada");
                          } catch (er) {
                            message("No se pudo restaurar: " + er.message);
                          }
                        }}
                      />
                    </label>
                    <hr />
                    <button
                      className="danger-button"
                      onClick={() => setClearConfirm(true)}
                    >
                      <Trash2 size={16} />
                      Eliminar mis datos locales
                    </button>
                    {clearConfirm && (
                      <div className="notice danger">
                        <div>
                          <p>
                            Se eliminarán manos, soluciones y progreso de este
                            navegador. Exporta antes si quieres conservarlos.
                          </p>
                          <button
                            className="danger-button"
                            onClick={async () => {
                              await db.reset();
                              await db.putZ("hands", []);
                              setHands([]);
                              setSolutions([]);
                              setSolution(null);
                              setAttempts([]);
                              setDrill(null);
                              setClearConfirm(false);
                              message("Datos locales eliminados");
                            }}
                          >
                            Eliminar definitivamente
                          </button>
                          <button
                            className="text-button"
                            onClick={() => setClearConfirm(false)}
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}
                    {hasInitialData && (
                      <button
                        className="text-button centered"
                        onClick={async () => {
                          const x = await loadInitialData();
                          setHands(x);
                          await db.putZ("hands", x);
                          message("Muestra inicial restaurada");
                        }}
                      >
                        Restaurar la muestra inicial privada
                      </button>
                    )}
                  </section>
                  <section className="panel full-span">
                    <SectionTitle title="Cobertura y metodología" />
                    <div className="coverage-grid">
                      <div>
                        <Badge tone="green">Disponible</Badge>
                        <p>
                          Importación TXT/ZIP, deduplicación, contabilidad,
                          replayer, filtros, exportación, river HU CFR,
                          práctica, caché local y academia.
                        </p>
                      </div>
                      <div>
                        <Badge tone="amber">Pendiente</Badge>
                        <p>
                          Turn/flop, raises, rake en solver, solver
                          multiway/preflop, all-in EV histórico, bootstrap por
                          sesión, scoring automático y nodelocking.
                        </p>
                      </div>
                    </div>
                    <p className="small-muted">
                      Parser {hands[0]?.parserVersion || "1.0.0"} · {ENGINE} ·
                      motor postflop AGPL-3.0-or-later. Rake de Winamax España no verificado
                      como regla general: se conserva el valor observado de cada
                      TXT. GTO no garantiza rentabilidad.
                    </p>
                  </section>
                </div>
              )}
            </>
          )}
          <footer>
            PokerLab GTO <span>·</span> Pensado para estudiar, después de jugar.
            <span className="footer-version">v1.0 · Local first</span>
          </footer>
        </main>
      </div>
      <nav className="bottom-nav" aria-label="Navegación principal">
        {nav.filter((x) => x.name !== "Más").map(({ name, label, icon: Icon }) => (
          <button
            key={name}
            className={page === name ? "active" : ""}
            aria-current={page === name ? "page" : undefined}
            onClick={() => navigate(name)}
          >
            <Icon size={21} />
            <span>{label || name}</span>
          </button>
        ))}
      </nav>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      {importing && (
        <div className="import-indicator" role="status">
          <Activity size={17} />
          Procesando historial localmente…
        </div>
      )}
      {selected && (
        <Replay
          hand={selected}
          initialIndex={replayIndex}
          onClose={() => {
            setSelected(null);
            setReplayIndex(null);
          }}
          reduceMotion={reduceMotion}
          onStudy={({ scenario, context }: any) => {
            setStudySeed({ scenario, context, created: Date.now() });
            setSelected(null);
            setReplayIndex(null);
            navigate("Estudio");
          }}
          onPreflop={(h: any) => {
            setPreflopFocus({ ...chartForHand(h, preflopSource.charts), created: Date.now() });
            setSelected(null);
            setReplayIndex(null);
            navigate("Preflop");
          }}
        />
      )}
    </div>
  );
}
function RangeMatrix({ combos, actions, selected, onSelect }: any) {
  const ranks = "AKQJT98765432".split("");
  const total = combos.reduce((a, c) => a + c.reach, 0);
  const freq = total
    ? combos.reduce((a, c) => a + c.reach * c.strategy[1], 0) / total
    : 0;
  return (
    <>
      <div className="range-legend">
        <span>
          <i className="dot mint" />
          {actions[0]} {fmt((1 - freq) * 100)}%
        </span>
        <span>
          <i className="dot coral" />
          {actions[1]} {fmt(freq * 100)}%
        </span>
      </div>
      <div className="range-matrix" role="group" aria-label="Matriz de rangos">
        {ranks.flatMap((a, i) =>
          ranks.map((b, j) => {
            let key = i === j ? a + b : i < j ? a + b + "s" : b + a + "o",
              rows = combos.filter((c) => c.class === key),
              reach = rows.reduce((s, c) => s + c.reach, 0),
              p = reach
                ? rows.reduce((s, c) => s + c.reach * c.strategy[1], 0) / reach
                : 0;
            return (
              <button
                key={key}
                title={key + " · " + rows.length + " combos"}
                disabled={!rows.length}
                className={
                  (rows.length ? "included " : "") +
                  (selected === key ? "picked" : "")
                }
                style={
                  rows.length
                    ? {
                        background: `linear-gradient(to right, #44847b ${100 * (1 - p)}%, #c77063 ${100 * (1 - p)}%)`,
                      }
                    : undefined
                }
                onClick={() => onSelect(key)}
              >
                {key}
              </button>
            );
          }),
        )}
      </div>
      <p className="small-muted">
        Selecciona una mano para ver sus combos. Celdas vacías: fuera del rango
        o bloqueadas.
      </p>
    </>
  );
}
function ComboDetails({ combos, selected, actions }: any) {
  const rows = selected
    ? combos.filter((c) => c.class === selected)
    : combos.slice(0, 3);
  return (
    <div className="combo-details">
      <div className="combo-head">
        <b>{selected || "Combos del rango"}</b>
        <span>Frecuencia · EV por acción</span>
      </div>
      {rows.map((c) => (
        <div key={c.combo} className="combo-row">
          <span className="hole-cards">
            {c.cards.map((x) => (
              <Card key={x} value={x} small />
            ))}
          </span>
          <div>
            {actions.map((a, i) => (
              <div key={a}>
                <span>
                  {a} <b>{fmt(c.strategy[i] * 100)}%</b>
                </span>
                <span>
                  {c.ev[i] === null ? "Sin reach" : signed(c.ev[i], 3) + " bb"}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
function Replay({ hand: h, onClose, reduceMotion, onStudy, onPreflop, initialIndex }: any) {
  const spot = useMemo(() => spotFromHand(h), [h]);
  const decisions = useMemo(() => heroDecisionIndexes(spot), [spot]);
  const [index, setIndex] = useState<number>(initialIndex ?? decisions[0] ?? 0),
    [focus, setFocus] = useState<number | null>(initialIndex ?? decisions[0] ?? null),
    [playing, setPlaying] = useState(false),
    [notes, setNotes] = useState(""),
    [studyError, setStudyError] = useState("");
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    db.get("notes")
      .then((n) => n?.[h.id] && setNotes(n[h.id]))
      .catch(() => {});
    closeRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const f = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", f);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", f);
    };
  }, [h.id]);
  const maxIndex = spot.events.length;
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(
      () =>
        setIndex((i) => {
          if (i >= maxIndex) {
            setPlaying(false);
            return i;
          }
          return i + 1;
        }),
      reduceMotion ? 1500 : 1000,
    );
    return () => clearInterval(id);
  }, [playing, maxIndex, reduceMotion]);
  const go = (i: number) => {
    const n = Math.max(0, Math.min(maxIndex, i));
    setIndex(n);
    setPlaying(false);
    setStudyError("");
    if (decisions.includes(n)) setFocus(n);
  };
  const snap = useMemo(() => snapshotAt(spot, index), [spot, index]);
  const coverage = snap.isHeroDecision ? classifyDecision(spot, index) : null;
  const studySpot = useMemo(() => ({ ...spot, decisionIndex: focus }), [spot, focus]);
  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <section className="replay-modal sp-replay" role="dialog" aria-modal="true" aria-label="Replayer de mano" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="eyebrow">HAND REPLAYER · MANO IMPORTADA</div>
            <h2>
              NL{h.bb} · {h.position} <span className="muted">{date(h.date)}</span>
            </h2>
          </div>
          <button ref={closeRef} className="icon-button" aria-label="Cerrar replayer" onClick={onClose}>
            <X />
          </button>
        </div>
        <div className="sp-decision-jumps" role="group" aria-label="Tus decisiones en esta mano">
          {decisions.map((d, k) => (
            <button key={d} className={d === focus ? "active" : ""} aria-pressed={d === focus} onClick={() => go(d)}>
              {STREET_LABEL[(spot.events[d] as any).street]} · decisión {k + 1}
            </button>
          ))}
          <button
            className="play"
            aria-label={playing ? "Pausar" : "Reproducir desde aquí"}
            onClick={() => {
              if (index >= maxIndex) setIndex(0);
              setPlaying(!playing);
            }}
          >
            {playing ? <Pause size={16} /> : <Play size={16} />}
          </button>
        </div>
        <SpotStudio spot={studySpot} index={index} onIndex={go}>
          {snap.isHeroDecision && coverage && (
            <section className="sp-panel" aria-label="Tu decisión">
              <h3>Tu decisión en este punto</h3>
              <p>
                Acciones posibles: <b>{snap.legalActions.map((x) => LEGAL_LABEL[x] || x).join(" · ")}</b>
                {snap.toCall ? (
                  <>
                    {" "}· para pagar {fmt(snap.toCall)} bb · pot odds brutas {fmt((snap.potOdds || 0) * 100)} % (sin rake ni acción futura)
                  </>
                ) : null}
                . La acción que tomaste aparece al pulsar «Siguiente».
              </p>
              <p>
                <span className={"sp-badge-status cov-" + coverage.status}>{SUPPORT_LABEL[coverage.status]}</span> {coverage.reasons.join(" ")}
              </p>
              {coverage.status === "proxy" && (
                <button
                  className="primary"
                  onClick={() => {
                    try {
                      onStudy({ scenario: scenarioFromHistory(spot, index, { charts: preflopSource.charts }), context: spot });
                    } catch (e) {
                      setStudyError(String((e as Error).message));
                    }
                  }}
                >
                  <Layers size={15} /> Estudiar esta decisión en el solver (supuestos visibles)
                </button>
              )}
              {coverage.status === "reference" && (
                <button className="secondary" onClick={() => onPreflop(h)}>
                  <BookOpen size={15} /> Consultar la tabla preflop de referencia
                </button>
              )}
              {studyError && <p className="error">{studyError}</p>}
            </section>
          )}
          {index === maxIndex && (
            <section className="sp-panel">
              <div className="profile-stat">
                <b>Resultado neto (observado)</b>
                <strong className={h.net < 0 ? "negative" : "positive"}>{signed(h.netbb)} bb</strong>
              </div>
              <p className="small-muted">
                Contribuciones + bonus − rake − adjudicaciones: {euro(h.balance)}. {h.returnInCollected > 0 ? `${fmt(h.returnInCollected / h.bb)} bb sin igualar incluidos en cobros; no son ganancia adicional.` : ""} Rake de mesa {euro(h.rake)}. El resultado no mide la calidad de las decisiones.
              </p>
            </section>
          )}
        </SpotStudio>
        <label className="field">
          Mis notas
          <textarea
            placeholder="Qué quiero revisar de esta mano…"
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              const value = e.target.value;
              db.get("notes")
                .then((n) => db.put("notes", { ...(n || {}), [h.id]: value }))
                .catch(() => {});
            }}
          />
        </label>
        <details>
          <summary>Trazabilidad</summary>
          <p className="small-muted break">
            ID {h.id}
            <br />
            Fuente {h.source} · offset de caracteres {h.offset}
            <br />
            Parser {h.parserVersion} · esquema {spot.schema}
            <br />
            SHA-256 {h.rawHash}
          </p>
        </details>
      </section>
    </div>
  );
}
const STORE_LABEL: Record<string, string> = {
  hands: "Historial de manos",
  "pro-solutions": "Soluciones del solver",
  srs: "Repasos de práctica",
  attempts: "Intentos de práctica",
  drill: "Ejercicio en curso",
  notes: "Notas",
  solutions: "Cálculos antiguos (river)",
};
function StoragePanel({ onCleared, releaseEngines }: any) {
  const [u, setU] = useState<any>(null);
  const refresh = () => db.usage().then(setU).catch(() => setU({ rows: [], total: 0 }));
  useEffect(() => {
    refresh();
  }, []);
  const mb = (b: number) => new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 }).format(b / 1048576) + " MB";
  const clear = async (keys: string[], what: string) => {
    for (const k of keys) await db.delZ(k);
    onCleared(what);
    refresh();
  };
  return (
    <section className="panel" aria-label="Almacenamiento">
      <SectionTitle title="Almacenamiento en este dispositivo" aside={u ? <Badge>{mb(u.total)}</Badge> : null} />
      <p className="small-muted">El solver solo usa memoria mientras calcula o exploras un spot: se libera al salir de la pantalla, a los 30 s en segundo plano o con «Liberar». En disco se guardan, comprimidos, el historial, como máximo 6 soluciones y 80 repasos.</p>
      {u && (
        <table className="opp-table">
          <tbody>
            {u.rows
              .filter((r: any) => r.bytes > 512)
              .sort((a: any, b: any) => b.bytes - a.bytes)
              .map((r: any) => (
                <tr key={r.key}>
                  <td>{STORE_LABEL[r.key] || r.key}</td>
                  <td>{mb(r.bytes)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      )}
      {u?.used != null && <p className="small-muted">Uso total del navegador para esta app: {mb(u.used)}{u.quota ? ` de ${mb(u.quota)} disponibles` : ""}.</p>}
      <div className="sp-row-actions">
        <button className="secondary" onClick={() => releaseEngines()}>
          Liberar memoria del motor
        </button>
        <button className="secondary" onClick={() => clear(["pro-solutions", "solutions"], "solves")}>
          Borrar soluciones guardadas
        </button>
        <button className="secondary" onClick={() => clear(["srs", "attempts", "drill"], "practice")}>
          Borrar práctica
        </button>
      </div>
    </section>
  );
}
function Pool({ hands }: any) {
  const rows = [2, 10].map((bb) => {
    let n = 0,
      k = 0;
    for (const h of hands.filter((h) => h.bb === bb && !h.bonus)) {
      for (const s of h.seats.filter((s) => s.name !== "Hero")) {
        n++;
        if (
          h.actions.some(
            (a) =>
              a.player === s.name &&
              a.street === "preflop" &&
              ["calls", "raises", "bets"].includes(a.type),
          )
        )
          k++;
      }
    }
    let p = n ? k / n : 0,
      z = 1.96,
      den = 1 + (z * z) / n,
      center = (p + (z * z) / (2 * n)) / den,
      half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den;
    return { bb, n, k, p, lo: center - half, hi: center + half };
  });
  return (
    <div className="pool-grid">
      {rows.map((r) => (
        <section className="panel" key={r.bb}>
          <Badge>NL{r.bb} · sin bonus</Badge>
          <h2>VPIP observado de rivales</h2>
          <div className="pool-value">
            {fmt(r.p * 100)}
            <em>%</em>
          </div>
          <p>
            {fmt(r.k, 0)} / {fmt(r.n, 0)} participaciones observables
          </p>
          <div className="interval">
            <i
              style={{
                left: r.lo * 100 + "%",
                width: (r.hi - r.lo) * 100 + "%",
              }}
            />
          </div>
          <p className="small-muted">
            IC Wilson 95%:{" "}
            {r.n ? `${fmt(r.lo * 100)}–${fmt(r.hi * 100)}%` : "Sin muestra"}.
            Cada asiento-mano cuenta una vez. No representa todo Winamax.
          </p>
        </section>
      ))}
    </div>
  );
}
const lessons = [
  {
    title: "Equilibrio, no adivinación",
    tag: "FUNDAMENTOS",
    time: "4 min",
    body: "Una estrategia de equilibrio no necesita conocer las cartas del rival. Define acciones para cada combinación posible a partir de rangos e información pública. En un juego heads-up de suma cero, ninguna desviación unilateral mejora el resultado contra un equilibrio exacto. Nuestro solver aproxima ese equilibrio dentro de un árbol reducido. Cambiar rangos, tamaños o reglas cambia el problema.",
    example:
      "Si el árbol solo permite apostar 75% del bote, la solución no demuestra que 75% sea el mejor tamaño entre todas las apuestas posibles.",
    link: "https://proceedings.neurips.cc/paper_files/paper/2007/hash/08d98638c6fcd194a4b1e6992063e944-Abstract.html",
    source: "Zinkevich et al. · Regret Minimization (2007)",
  },
  {
    title: "EV, equity y resultado",
    tag: "DECISIONES",
    time: "3 min",
    body: "La equity es tu fracción esperada del bote al llegar a showdown bajo unos rangos y runouts. El EV incorpora además inversiones, folds, apuestas futuras y reglas. El resultado es una sola realización. Perder 100 bb con una mano no demuestra un error de 100 bb: para medir la decisión hacen falta los valores de las alternativas en el mismo estado.",
    example:
      "Con bote de 10 bb, apuesta rival de 5 bb y call de 5 bb, ganarás un bote bruto de 20 bb. Sin rake, necesitas 25% de equity si no hay más apuestas ni efectos laterales.",
    link: "https://help.gtowizard.com/analyze-mode-guide/",
    source: "GTO Wizard · guía de análisis",
  },
  {
    title: "Pot odds, con números",
    tag: "MATEMÁTICAS",
    time: "3 min",
    body: "El umbral de un call que cierra la acción es C/(P+C), donde P ya incluye la apuesta rival y C es tu call. Si se descuenta rake, el denominador debe ser el bote neto elegible. En multiway, los botes laterales y posibles apuestas futuras hacen insuficiente esta fórmula simple.",
    example:
      "Un river all-in heads-up permite aislar esta cuenta. Antes del river debes incorporar realización de equity, apuestas futuras y posibles reverse implied odds.",
    link: "https://blog.gtowizard.com/how-solvers-work/",
    source: "GTO Wizard · fundamentos del solver",
  },
  {
    title: "Frecuencias mixtas y ΔEV",
    tag: "ESTRATEGIA",
    time: "4 min",
    body: "Una mezcla reparte acciones entre frecuencias. Elegir una acción poco frecuente no es automáticamente un error. Lo relevante es su EV y la incertidumbre de la referencia. En el entrenamiento, ΔEV es la diferencia entre el mejor valor por acción y el valor de tu elección, contra la estrategia rival promedio calculada.",
    example:
      "Si bet tiene EV 4,001 bb y check 4,000 bb, una diferencia de 0,001 bb puede ser menor que la precisión o sensibilidad del modelo. La exploitability global no certifica cada combo por separado.",
    link: "https://arxiv.org/abs/1809.04040",
    source: "Brown y Sandholm · Discounted Regret Minimization (2019)",
  },
  {
    title: "Blockers y rangos condicionados",
    tag: "RANGOS",
    time: "4 min",
    body: "Una carta en el board o en tu mano elimina combinaciones incompatibles. Ese bloqueo cambia la distribución de manos rivales, pero no implica por sí solo que debas farolear. La historia de acciones también debe condicionar los rangos. No uses cartas reveladas al final para fabricar un rango que supuestamente conocías antes de decidir.",
    example:
      "Si As está en el board, AsKs y AsQs tienen peso cero. El motor enumera únicamente pares de combos compatibles entre sí y con las cinco cartas comunitarias.",
    link: "https://help.gtowizard.com/range-builder/",
    source: "GTO Wizard · Range Builder",
  },
  {
    title: "Rake, bonus y botes laterales",
    tag: "MODELO",
    time: "5 min",
    body: "El rake reduce el dinero distribuido y puede romper la suma constante si depende de las acciones. Un bonus ya conocido forma parte del bote inicial; un premio aleatorio aún no revelado requiere otro modelo. Un jugador all-in solo puede ganar las capas de bote para las que es elegible. El exceso no igualado es una devolución, aunque el historial lo incluya como cobro.",
    example:
      "El laboratorio actual usa rake cero. Por eso no puntúa tus manos Winamax como si hubiera resuelto exactamente sus reglas económicas.",
    link: "https://github.com/b-inary/postflop-solver",
    source: "b-inary · documentación del motor postflop",
  },
  {
    title: "CFR y mejores respuestas",
    tag: "MOTOR",
    time: "5 min",
    body: "CFR acumula arrepentimiento contrafactual por conjunto de información y modifica la estrategia. El promedio de estrategias es el objeto que se evalúa. Una mejor respuesta debe elegir una acción después de agregar todas las manos rivales ocultas compatibles; elegirla por cada pareja de cartas produciría un rival clarividente y una métrica incorrecta.",
    example:
      "En este motor NashConv suma las ganancias de desviación unilateral. La exploitability reportada es NashConv/2 para el juego heads-up de suma cero y rake cero.",
    link: "https://proceedings.neurips.cc/paper_files/paper/2007/hash/08d98638c6fcd194a4b1e6992063e944-Abstract.html",
    source: "Zinkevich, Johanson, Bowling y Piccione (2007)",
  },
  {
    title: "Muestra pequeña, conclusiones pequeñas",
    tag: "ANÁLISIS",
    time: "3 min",
    body: "Un winrate observado depende de la varianza, la selección de mesas y la composición de manos. Las cohortes con bonus y sin bonus son grupos distintos. Tampoco puedes concluir que todos los calls desde ciegas son errores porque el resultado agregado sea negativo. Para priorizar estudio, combina recurrencia y resultado; para medir errores necesitas referencias comparables.",
    example:
      "Tu historial tiene 3.319 manos. Su resultado permite describir ese periodo, pero no establecer con precisión un winrate de largo plazo.",
    link: "https://help.gtowizard.com/analyze-mode-guide/",
    source: "GTO Wizard · alcance del análisis de manos",
  },
];
function Academy({ lesson, setLesson }: any) {
  const [pot, setPot] = useState(10),
    [call, setCall] = useState(5),
    [quiz, setQuiz] = useState<number | null>(null);
  if (lesson !== null) {
    const l = lessons[lesson];
    return (
      <section className="panel lesson">
        <button
          className="text-button"
          onClick={() => {
            setLesson(null);
            setQuiz(null);
          }}
        >
          <ChevronLeft size={15} />
          Volver a Academia
        </button>
        <div className="eyebrow">
          {l.tag} · {l.time}
        </div>
        <h2>{l.title}</h2>
        <p>{l.body}</p>
        <div className="lesson-example">
          <b>En la práctica</b>
          <p>{l.example}</p>
        </div>
        <div className="odds-calculator">
          <h3>Calculadora de pot odds</h3>
          <p className="small-muted">
            P = bote con apuesta rival incluida. Sin rake y sin apuestas
            futuras.
          </p>
          <div className="triple-fields">
            <label className="field">
              Bote P (bb)
              <input
                type="number"
                value={pot}
                min="0"
                onChange={(e) => setPot(Math.max(0, +e.target.value))}
              />
            </label>
            <label className="field">
              Call C (bb)
              <input
                type="number"
                value={call}
                min="0"
                onChange={(e) => setCall(Math.max(0, +e.target.value))}
              />
            </label>
            <div className="odds-result">
              <small>Equity mínima</small>
              <b>{fmt(pot + call ? (call / (pot + call)) * 100 : 0)}%</b>
            </div>
          </div>
        </div>
        <h3>Comprueba tu criterio</h3>
        <p>¿Una acción de baja frecuencia en el solver es siempre un error?</p>
        <div className="action-buttons">
          {["Sí, siempre", "No, hay que comparar el EV"].map((x, i) => (
            <button
              key={x}
              className={quiz === i ? "chosen" : ""}
              onClick={() => setQuiz(i)}
            >
              {x}
            </button>
          ))}
        </div>
        {quiz !== null && (
          <div className="notice">
            {quiz === 1
              ? "Exacto. La frecuencia por sí sola no mide el coste de la elección."
              : "No necesariamente. Una acción poco frecuente puede tener prácticamente el mismo EV."}
          </div>
        )}
        <a
          className="source-link"
          href={l.link}
          target="_blank"
          rel="noreferrer"
        >
          Fuente para ampliar: {l.source}
          <ArrowUpRight size={14} />
        </a>
        <p className="small-muted">
          Texto educativo original de PokerLab; no reproduce contenido de la
          fuente.
        </p>
      </section>
    );
  }
  return (
    <div className="academy-grid">
      {lessons.map((l, i) => (
        <button
          className="lesson-card"
          key={l.title}
          onClick={() => {
            setLesson(i);
            setQuiz(null);
          }}
        >
          <div className="lesson-number">{String(i + 1).padStart(2, "0")}</div>
          <span className="eyebrow">{l.tag}</span>
          <h2>{l.title}</h2>
          <p>{l.body.slice(0, 105)}…</p>
          <div>
            <span>
              <Clock size={13} />
              {l.time}
            </span>
            <ArrowUpRight size={18} />
          </div>
        </button>
      ))}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
