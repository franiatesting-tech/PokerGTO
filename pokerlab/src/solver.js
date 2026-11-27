// Original finite river HU solver. Full chance enumeration, simultaneous CFR.
export const ENGINE = "pokerlab-river-cfr/1.0.0";
export const RANKS = "23456789TJQKA",
  SUITS = "cdhs";
export const deck = [...RANKS].flatMap((r) => [...SUITS].map((s) => r + s));
export function score5(cs) {
  const ranks = cs.map((c) => RANKS.indexOf(c[0]) + 2).sort((a, b) => b - a),
    uniq = [...new Set(ranks)],
    flush = cs.every((c) => c[1] === cs[0][1]);
  let straight =
    uniq.length === 5 && uniq[0] - uniq[4] === 4
      ? uniq[0]
      : uniq.join(",") === "14,5,4,3,2"
        ? 5
        : 0;
  const groups = uniq
    .map((r) => [ranks.filter((x) => x === r).length, r])
    .sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  let cat, t;
  if (flush && straight) {
    cat = 8;
    t = [straight];
  } else if (groups[0][0] === 4) {
    cat = 7;
    t = groups.map((g) => g[1]);
  } else if (groups[0][0] === 3 && groups[1][0] === 2) {
    cat = 6;
    t = groups.map((g) => g[1]);
  } else if (flush) {
    cat = 5;
    t = ranks;
  } else if (straight) {
    cat = 4;
    t = [straight];
  } else if (groups[0][0] === 3) {
    cat = 3;
    t = groups.map((g) => g[1]);
  } else if (groups[0][0] === 2 && groups[1][0] === 2) {
    cat = 2;
    t = groups.map((g) => g[1]);
  } else if (groups[0][0] === 2) {
    cat = 1;
    t = groups.map((g) => g[1]);
  } else {
    cat = 0;
    t = ranks;
  }
  return [cat, ...t, ...Array(5 - t.length).fill(0)].reduce(
    (a, b) => a * 15 + b,
    0,
  );
}
export function evaluate(cs) {
  if (
    cs.length < 5 ||
    cs.length > 7 ||
    new Set(cs).size !== cs.length ||
    cs.some((c) => !deck.includes(c))
  )
    throw Error("Cartas inválidas o repetidas");
  let best = 0;
  for (let a = 0; a < cs.length - 4; a++)
    for (let b = a + 1; b < cs.length - 3; b++)
      for (let c = b + 1; c < cs.length - 2; c++)
        for (let d = c + 1; d < cs.length - 1; d++)
          for (let e = d + 1; e < cs.length; e++)
            best = Math.max(best, score5([cs[a], cs[b], cs[c], cs[d], cs[e]]));
  return best;
}
export function handClass(cs) {
  let [a, b] = cs;
  if (RANKS.indexOf(a[0]) < RANKS.indexOf(b[0])) [a, b] = [b, a];
  return a[0] + b[0] + (a[0] === b[0] ? "" : a[1] === b[1] ? "s" : "o");
}
export function expandRange(text, board = []) {
  const out = new Map();
  for (let token of text
    .replaceAll(";", ",")
    .split(/[\s,]+/)
    .filter(Boolean)) {
    let [spec, wt = "1"] = token.split(":");
    let weight = Number(wt);
    if (!Number.isFinite(weight) || weight <= 0 || weight > 1)
      throw Error("Pesos entre 0 y 1: AKs:0.5");
    let list = [];
    if (/^[2-9TJQKA][cdhs][2-9TJQKA][cdhs]$/.test(spec)) {
      list = [[spec.slice(0, 2), spec.slice(2)]];
    } else {
      let m = spec.match(/^([2-9TJQKA])([2-9TJQKA])([so]?)(\+?)$/);
      if (!m)
        throw Error(
          "Rango no válido: " + spec + ". Usa QQ, AKs, AKo, JJ+ o AsKh:0.5.",
        );
      let [_, a, b, s, plus] = m;
      let types = [[a, b]];
      if (plus) {
        if (a === b)
          types = [...RANKS.slice(RANKS.indexOf(a))].map((r) => [r, r]);
        else
          types = [...RANKS.slice(RANKS.indexOf(b), RANKS.indexOf(a))].map(
            (r) => [a, r],
          );
      }
      for (const [r1, r2] of types)
        for (const s1 of SUITS)
          for (const s2 of SUITS) {
            if (r1 === r2 && SUITS.indexOf(s1) >= SUITS.indexOf(s2)) continue;
            if ((s === "s" && s1 !== s2) || (s === "o" && s1 === s2)) continue;
            list.push([r1 + s1, r2 + s2]);
          }
    }
    for (const cs of list) {
      if (cs[0] === cs[1]) throw Error("Combo con cartas repetidas");
      if (cs.some((c) => board.includes(c))) continue;
      let key = cs.slice().sort().join("");
      out.set(key, {
        cards: cs,
        combo: cs.join(""),
        weight,
        class: handClass(cs),
      });
    }
  }
  return [...out.values()];
}
const strategy = (r) => {
  let a = Math.max(0, r[0]),
    b = Math.max(0, r[1]);
  return a + b ? [a / (a + b), b / (a + b)] : [0.5, 0.5];
};
const zero = (n) => Array.from({ length: n }, () => [0, 0]);
export function prepareGame(input) {
  const board = input.board.trim().split(/[\s,]+/);
  if (
    board.length !== 5 ||
    new Set(board).size !== 5 ||
    board.some((c) => !deck.includes(c))
  )
    throw Error("Introduce cinco cartas distintas: Ks 3s 9d 3c Qd");
  const pot = Number(input.pot),
    bet = Number(input.bet),
    stack = Number(input.stack);
  if (
    ![pot, bet, stack].every(Number.isFinite) ||
    pot <= 0 ||
    bet <= 0 ||
    stack <= 0 ||
    bet > stack
  )
    throw Error("Bote y apuesta positivos; apuesta ≤ stack efectivo.");
  if (Number(input.rake || 0) !== 0)
    throw Error(
      "Este motor solo admite rake cero. El rake de sala no está modelado.",
    );
  const a = expandRange(input.oop, board),
    b = expandRange(input.ip, board);
  if (!a.length || !b.length)
    throw Error("Rango vacío después de retirar bloqueos");
  if (a.length > 120 || b.length > 120)
    throw Error("Límite móvil: 120 combos por jugador. Reduce los rangos.");
  let sa = a.map((c) => evaluate([...c.cards, ...board])),
    sb = b.map((c) => evaluate([...c.cards, ...board])),
    pairs = [],
    total = 0;
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++) {
      if (a[i].cards.some((c) => b[j].cards.includes(c))) continue;
      let w = a[i].weight * b[j].weight;
      total += w;
      pairs.push([i, j, w, Math.sign(sa[i] - sb[j])]);
    }
  if (!total) throw Error("No hay repartos compatibles entre los rangos.");
  pairs.forEach((p) => (p[2] /= total));
  return { a, b, pairs, pot, bet, board, input };
}
export function createSolver(input) {
  const g = prepareGame(input),
    { a, b, pairs, pot, bet } = g,
    P = pot / 2,
    B = P + bet;
  let regs = [zero(a.length), zero(b.length), zero(b.length), zero(a.length)],
    sum = regs.map((x) => zero(x.length)),
    t = 0;
  function step() {
    t++;
    let s = regs.map((r) => r.map(strategy)),
      d = regs.map((r) => zero(r.length));
    for (let i = 0; i < a.length; i++) {
      for (let k = 0; k < 2; k++) {
        sum[0][i][k] += s[0][i][k];
        sum[3][i][k] += s[0][i][0] * s[3][i][k];
      }
    }
    for (let j = 0; j < b.length; j++)
      for (let k = 0; k < 2; k++) {
        sum[1][j][k] += s[1][j][k];
        sum[2][j][k] += s[2][j][k];
      }
    for (const [i, j, q, sign] of pairs) {
      const x = s[0][i][0],
        y = s[1][j][0],
        z = s[2][j][0],
        w = s[3][i][0],
        show = sign * P,
        call = sign * B,
        cv = w * -P + (1 - w) * call,
        ck = y * show + (1 - y) * cv,
        bt = z * P + (1 - z) * call,
        v = x * ck + (1 - x) * bt;
      d[0][i][0] += q * (ck - v);
      d[0][i][1] += q * (bt - v);
      const ipCheck = -show,
        ipBet = -cv,
        ipV = y * ipCheck + (1 - y) * ipBet;
      d[1][j][0] += q * x * (ipCheck - ipV);
      d[1][j][1] += q * x * (ipBet - ipV);
      const ipFold = -P,
        ipCall = -call,
        ipBV = z * ipFold + (1 - z) * ipCall;
      d[2][j][0] += q * (1 - x) * (ipFold - ipBV);
      d[2][j][1] += q * (1 - x) * (ipCall - ipBV);
      d[3][i][0] += q * (1 - y) * (-P - cv);
      d[3][i][1] += q * (1 - y) * (call - cv);
    }
    for (let n = 0; n < 4; n++)
      for (let k = 0; k < regs[n].length; k++)
        for (let c = 0; c < 2; c++) regs[n][k][c] += d[n][k][c];
  }
  function result() {
    const s = sum.map((arr) =>
      arr.map((v) => {
        let z = v[0] + v[1];
        return z ? [v[0] / z, v[1] / z] : [0.5, 0.5];
      }),
    );
    return { ...analyze(g, s), iterations: t, engine: ENGINE, input };
  }
  return {
    step,
    result,
    g,
    get iterations() {
      return t;
    },
  };
}
export function analyze(g, s) {
  const { a, b, pairs, pot, bet } = g,
    P = pot / 2,
    B = P + bet;
  let v = 0,
    br0 = 0,
    br1 = 0,
    root = zero(a.length),
    rootMass = new Float64Array(a.length),
    ipC = zero(b.length),
    ipB = zero(b.length),
    oopCB = zero(a.length),
    oopCBMass = new Float64Array(a.length),
    ipCMass = new Float64Array(b.length),
    ipBMass = new Float64Array(b.length);
  for (const [i, j, q, sign] of pairs) {
    const x = s[0][i][0],
      y = s[1][j][0],
      z = s[2][j][0],
      w = s[3][i][0],
      show = sign * P,
      call = sign * B,
      cv = -w * P + (1 - w) * call,
      ck = y * show + (1 - y) * cv,
      bt = z * P + (1 - z) * call;
    v += q * (x * ck + (1 - x) * bt);
    root[i][0] += q * ck;
    root[i][1] += q * bt;
    rootMass[i] += q;
    oopCB[i][0] += q * (1 - y) * -P;
    oopCB[i][1] += q * (1 - y) * call;
    oopCBMass[i] += q * (1 - y);
    ipC[j][0] += q * x * -show;
    ipC[j][1] += q * x * -cv;
    ipCMass[j] += q * x;
    ipB[j][0] += q * (1 - x) * -P;
    ipB[j][1] += q * (1 - x) * -call;
    ipBMass[j] += q * (1 - x);
  }
  // Best response respects information sets: maximize AFTER summing hidden opponent combos.
  let bestCheck = new Float64Array(a.length);
  for (const [i, j, q, sign] of pairs)
    bestCheck[i] += q * s[1][j][0] * sign * P;
  for (let i = 0; i < a.length; i++)
    br0 += Math.max(bestCheck[i] + Math.max(...oopCB[i]), root[i][1]);
  for (let j = 0; j < b.length; j++)
    br1 += Math.max(...ipC[j]) + Math.max(...ipB[j]);
  let nashConv = Math.max(0, br0 - v) + Math.max(0, br1 + v);
  const make = (combos, n, values, mass) =>
    combos.map((c, i) => ({
      ...c,
      strategy: s[n][i],
      ev: values[i].map((x) => (mass[i] > 1e-14 ? x / mass[i] : null)),
      reach: mass[i] * (n === 3 ? s[0][i][0] : 1),
      node: n,
    }));
  return {
    ev: v,
    br: [br0, br1],
    nashConv,
    exploitability: nashConv / 2,
    exploitabilityPct: (nashConv / 2 / pot) * 100,
    nodes: [
      make(a, 0, root, rootMass),
      make(b, 1, ipC, ipCMass),
      make(b, 2, ipB, ipBMass),
      make(a, 3, oopCB, oopCBMass),
    ],
    pairs: pairs.length,
    board: g.board,
    actions: [
      ["Check", "Bet"],
      ["Check", "Bet"],
      ["Fold", "Call"],
      ["Fold", "Call"],
    ],
    convention:
      "bb; utilidad neta centrada: mitad del bote inicial pertenece a cada jugador. Aportes anteriores hundidos; rake cero.",
  };
}
export function solve(input, iterations = 3000) {
  const s = createSolver(input);
  for (let i = 0; i < iterations; i++) s.step();
  return s.result();
}
