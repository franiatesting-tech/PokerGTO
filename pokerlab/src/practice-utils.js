export function preflopQuestion(charts, chartId, random = Math.random, hand) {
  const chart = charts.find((c) => c.id === chartId);
  if (!chart) throw Error("Tabla preflop no encontrada");
  const valid = chart.matrix.filter(
    (c) => c.status === "hand" || c.status === "fold",
  );
  const playable = valid.filter((c) => c.status === "hand"),
    folds = valid.filter((c) => c.status === "fold");
  const pool =
    playable.length && folds.length
      ? random() < 0.5
        ? playable
        : folds
      : valid;
  const chosen = hand
    ? valid.find((c) => c.hand === hand)
    : pool[Math.floor(random() * pool.length)];
  if (!chosen) throw Error("No hay una acción verificable para esa mano");
  const all = [...new Set(valid.map((c) => c.label))];
  const distractors = all
    .filter((x) => x !== chosen.label)
    .sort((a, b) => a.localeCompare(b, "es"));
  const options = [chosen.label, ...distractors.slice(0, 3)].sort((a, b) =>
    a.localeCompare(b, "es"),
  );
  return {
    chartId: chart.id,
    hand: chosen.hand,
    correct: chosen.label,
    options,
    cell: chosen.cell,
    profile: chart.profile,
    name: chart.name,
    group: chart.group,
    source: "ZerosPoker · hoja facilitada",
  };
}
export function historyTheme(hand) {
  const first = hand.actions?.find(
    (a) =>
      a.player === (hand.hero || "Hero") &&
      a.street === "preflop" &&
      !a.type.startsWith("posts") &&
      a.before,
  );
  const raises = first?.before?.raises || 0;
  const prior = hand.actions?.slice(0, hand.actions.indexOf(first)) || [];
  const limpers = prior.some(
    (a) => a.street === "preflop" && a.type === "calls",
  );
  const group =
    raises >= 2
      ? "vs-3bet"
      : raises === 1
        ? "vs-open"
        : limpers
          ? "rol"
          : "rfi";
  const lastRaise = prior
    .filter((a) => a.street === "preflop" && a.type === "raises")
    .at(-1);
  const villain = hand.seats?.find(
    (s) => s.name === lastRaise?.player,
  )?.position;
  return {
    group,
    position: hand.position,
    villain,
    firstAction: first?.type || "sin acción visible",
  };
}
/** Tabla de referencia que corresponde a la primera decisión preflop de una mano. */
export function chartForHand(hand, charts) {
  const theme = historyTheme(hand);
  const alias = (p) => (p === "UTG" ? "EP" : p === "HJ" ? "MP" : p);
  const pos = alias(theme.position),
    villain = alias(theme.villain);
  const chart =
    charts.find((c) =>
      c.group === theme.group &&
      (theme.group === "vs-open"
        ? c.name.startsWith(`${pos} vs ${villain}`)
        : c.name.startsWith(pos)),
    ) || null;
  const cards = hand.cards || [];
  let cls = null;
  if (cards.length === 2) {
    const R = "AKQJT98765432";
    let [a, b] = cards;
    if (R.indexOf(a[0]) > R.indexOf(b[0])) [a, b] = [b, a];
    cls = a[0] + b[0] + (a[0] === b[0] ? "" : a[1] === b[1] ? "s" : "o");
  }
  return { chartId: chart?.id || null, group: theme.group, hand: cls, theme };
}
export function historyClusters(hands, charts) {
  const m = new Map();
  for (const h of hands) {
    if (h.netbb >= 0 || !h.cards?.length) continue;
    const theme = historyTheme(h);
    const pos =
      theme.position === "UTG"
        ? "EP"
        : theme.position === "HJ"
          ? "MP"
          : theme.position;
    const villain =
      theme.villain === "UTG"
        ? "EP"
        : theme.villain === "HJ"
          ? "MP"
          : theme.villain;
    const chart = charts.find(
      (c) =>
        c.group === theme.group &&
        (theme.group === "vs-open"
          ? c.name.startsWith(`${pos} vs ${villain}`)
          : c.name.startsWith(pos) &&
            (!c.name.startsWith(`${pos} vs `) ||
              c.name.startsWith(`${pos} vs ${villain}`))),
    );
    if (!chart) continue;
    const id =
      theme.group +
      "|" +
      theme.position +
      (theme.group === "vs-open" ? "|" + villain : "");
    const v = m.get(id) || {
      id,
      group: theme.group,
      position: theme.position,
      villain: theme.villain,
      chartId: chart.id,
      count: 0,
      netbb: 0,
      example: h,
    };
    v.count++;
    v.netbb += h.netbb;
    if (h.netbb < v.example.netbb) v.example = h;
    m.set(id, v);
  }
  return [...m.values()].sort((a, b) => a.netbb - b.netbb);
}
export function weightedCombo(node, random = Math.random) {
  const cs = (node?.combos || []).filter(
    (c) => c.reach > 0 && c.ev?.every(Number.isFinite),
  );
  const total = cs.reduce((n, c) => n + c.reach, 0);
  if (!total) return null;
  let x = random() * total;
  for (const c of cs) {
    x -= c.reach;
    if (x < 0) return c;
  }
  return cs.at(-1);
}
export function boardTexture(board) {
  const ranks = board.map((c) => c[0]),
    suits = board.map((c) => c[1]);
  return {
    paired: new Set(ranks).size < ranks.length,
    flush: suits.some((s) => suits.filter((x) => x === s).length >= 3),
    high: ranks.some((r) => "AKQ".includes(r)),
  };
}
export function similarSolvedRun(hand, runs) {
  const board = hand.board || [];
  if (board.length < 3) return null;
  const texture = boardTexture(board.slice(0, 3));
  const eligible = runs.filter(
    (r) =>
      r.root?.combos?.length &&
      r.input?.board?.trim().split(/\s+/).length <= Math.min(board.length, 5),
  );
  const scored = eligible
    .map((r) => {
      const b = boardTexture(r.input.board.split(/\s+/).slice(0, 3));
      return {
        run: r,
        match:
          Number(b.paired === texture.paired) +
          Number(b.flush === texture.flush) +
          Number(b.high === texture.high),
      };
    })
    .sort((a, b) => b.match - a.match);
  return scored[0]?.match >= 2 ? scored[0] : null;
}
