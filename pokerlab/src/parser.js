export const PARSER_VERSION = "1.0.0";
const money = (s) => Math.round(Number(String(s).replace(",", ".")) * 100);
const cards = (s) => s?.match(/[2-9TJQKA][cdhs]/g) || [];
export function parseHistory(text, source = "import.txt", hero = "_Delo_") {
  if (!text.includes("Winamax Poker -"))
    throw Error(
      "Formato no reconocido: importa TXT o ZIP de historiales Winamax, no archivos .dat cifrados.",
    );
  const hands = [];
  const chunks = text.split(/(?=Winamax Poker -)/);
  let offset = 0;
  for (const raw of chunks) {
    const start = offset;
    offset += raw.length;
    if (!raw.trim()) continue;
    const header = raw.match(
      /HandId: #([^ ]+).*?\(([\d.,]+)€\/([\d.,]+)€\).*? - (\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d) UTC/,
    );
    if (!header) continue;
    const h = {
      id: header[1],
      date: header[4].replaceAll("/", "-").replace(" ", "T") + "Z",
      bb: money(header[3]),
      sb: money(header[2]),
      source,
      offset: start,
      parserVersion: PARSER_VERSION,
      hero,
      button: Number(raw.match(/Seat #(\d+) is the button/)?.[1] || 0),
      seats: [],
      actions: [],
      unknown: [],
      bonus: 0,
      rake: 0,
      payout: 0,
      board: [],
      raw,
    };
    let street = "preflop",
      board = [],
      summary = false,
      shown = {},
      dealt = {},
      pot = 0,
      contrib = {},
      round = {},
      folded = {},
      collected = {},
      minRaise = h.bb,
      highest = 0,
      raises = 0,
      acted = {};
    const lines = raw.split(/\r?\n/);
    for (let li = 0; li < lines.length; li++) {
      let l = lines[li].trim(),
        m;
      if (!l) continue;
      if (l.startsWith("*** SUMMARY")) {
        summary = true;
        continue;
      }
      if (
        (m = l.match(/^Total pot ([\d.,]+)€ \| (?:Rake ([\d.,]+)€|No rake)/))
      ) {
        h.payout = money(m[1]);
        h.rake = m[2] ? money(m[2]) : 0;
        continue;
      }
      if (summary) continue;
      if ((m = l.match(/^Seat (\d+): (.+) \(([\d.,]+)€\)$/))) {
        h.seats.push({ seat: +m[1], name: m[2], stack: money(m[3]) });
        contrib[m[2]] = 0;
        round[m[2]] = 0;
        continue;
      }
      if ((m = l.match(/^Escape to Pot: total ([\d.,]+)€/))) {
        h.bonus += money(m[1]);
        pot += money(m[1]);
        continue;
      }
      if ((m = l.match(/^Dealt to (.+) \[(.+)\]/))) {
        dealt[m[1]] = cards(m[2]);
        continue;
      }
      if ((m = l.match(/^\*\*\* (FLOP|TURN|RIVER) \*\*\*/))) {
        street = m[1].toLowerCase();
        board = cards(l);
        h.board = board;
        round = {};
        highest = 0;
        minRaise = h.bb;
        acted = {};
        h.actions.push({ type: "street", street, board: [...board], pot });
        continue;
      }
      if ((m = l.match(/^(.+) shows \[(.+?)\]/))) {
        shown[m[1]] = cards(m[2]);
        h.actions.push({
          type: "show",
          player: m[1],
          cards: cards(m[2]),
          street,
          board: [...board],
          pot,
        });
        continue;
      }
      if ((m = l.match(/^Uncalled bet \(([\d.,]+)€\) returned to (.+)$/))) {
        let v = money(m[1]);
        contrib[m[2]] -= v;
        pot -= v;
        round[m[2]] = (round[m[2]] || 0) - v;
        h.actions.push({
          type: "return",
          player: m[2],
          amount: v,
          street,
          pot,
          board: [...board],
        });
        continue;
      }
      if ((m = l.match(/^(.+) collected ([\d.,]+)€ from (.+)$/))) {
        collected[m[1]] = (collected[m[1]] || 0) + money(m[2]);
        h.actions.push({
          type: "collect",
          player: m[1],
          amount: money(m[2]),
          pot,
          street,
          board: [...board],
          potName: m[3],
        });
        continue;
      }
      if (
        (m = l.match(
          /^(.+) (posts small blind|posts big blind|posts ante|folds|checks|calls|bets|raises)(?: ([\d.,]+)€)?(?: to ([\d.,]+)€)?(.*)$/,
        ))
      ) {
        const name = m[1],
          type = m[2],
          seat = h.seats.find((s) => s.name === name);
        if (!seat) {
          h.unknown.push({ line: li, text: l });
          continue;
        }
        const stack = seat.stack - (contrib[name] || 0),
          call = Math.min(stack, Math.max(0, highest - (round[name] || 0))),
          amt =
            type === "raises"
              ? money(m[4]) - (round[name] || 0)
              : m[3]
                ? money(m[3])
                : 0,
          active = h.seats.filter((s) => !folded[s.name]),
          canAct = active.filter((s) => s.stack > (contrib[s.name] || 0));
        const reopening =
          !acted[name] || highest - acted[name].highest >= acted[name].minRaise;
        let legal = call > 0 ? ["fold", "call"] : ["check"];
        if (stack > call && canAct.length > 1 && reopening)
          legal.push(highest ? "raise" : "bet");
        const snapshot = {
          pot,
          call,
          stack,
          highest,
          minRaiseTo: highest + minRaise,
          maxRaiseTo: stack + (round[name] || 0),
          legal,
          board: [...board],
          contrib: { ...contrib },
          round: { ...round },
          folded: Object.keys(folded),
          active: active.length,
          canAct: canAct.length,
          raises,
          eligiblePot:
            h.bonus +
            active.reduce(
              (a, s) => a + Math.min(contrib[s.name] || 0, seat.stack),
              0,
            ) +
            h.seats
              .filter((s) => folded[s.name])
              .reduce((a, s) => a + (contrib[s.name] || 0), 0),
        };
        const a = {
          player: name,
          type,
          amount: amt,
          to: m[4] ? money(m[4]) : null,
          allin: m[5].includes("all-in"),
          street,
          board: [...board],
          pot,
          before: snapshot,
        };
        h.actions.push(a);
        if (type === "folds") folded[name] = true;
        else if (amt) {
          contrib[name] = (contrib[name] || 0) + amt;
          pot += amt;
          if (type !== "posts ante") {
            round[name] = (round[name] || 0) + amt;
            if (round[name] > highest) {
              let inc = round[name] - highest;
              if (inc >= minRaise) minRaise = inc;
              highest = round[name];
            }
          }
        }
        if (type === "raises" && street === "preflop") raises++;
        if (!type.startsWith("posts")) acted[name] = { highest, minRaise };
        continue;
      }
      if (!/^(Winamax|Table:|\*\*\*|.* mucks)/.test(l))
        h.unknown.push({ line: li, text: l });
    }
    let seats = h.seats
      .slice()
      .sort(
        (a, b) => ((a.seat - h.button + 6) % 6) - ((b.seat - h.button + 6) % 6),
      );
    // Actual occupied positions clockwise from button; heads-up button is SB.
    if (seats[0]?.seat !== h.button) {
      h.unknown.push({
        line: 1,
        text: "Button sin asiento: posiciones no verificadas",
      });
      seats.forEach((s) => (s.position = "?"));
    } else {
      const labels =
        seats.length === 2
          ? ["BTN/SB", "BB"]
          : [
              "BTN",
              "SB",
              "BB",
              ...({ 3: [], 4: ["CO"], 5: ["HJ", "CO"], 6: ["UTG", "HJ", "CO"] }[
                seats.length
              ] || []),
            ];
      seats.forEach((s, i) => (s.position = labels[i] || "?"));
    }
    h.seats = h.seats.map((s) => ({
      ...s,
      position: seats.find((t) => t.name === s.name)?.position,
      cards: shown[s.name] || dealt[s.name] || [],
      invested: contrib[s.name] || 0,
      collected: collected[s.name] || 0,
    }));
    const hs = h.seats.find((s) => s.name === hero);
    h.cards = dealt[hero] || [];
    h.position = hs?.position || "?";
    h.net = hs ? hs.collected - hs.invested : 0;
    h.netbb = h.net / h.bb;
    h.heroPresent = !!hs;
    h.gross = pot;
    h.balance =
      pot - h.rake - Object.values(collected).reduce((a, b) => a + b, 0);
    h.summaryBalance =
      h.payout - Object.values(collected).reduce((a, b) => a + b, 0);
    const heroPre = h.actions.filter(
      (a) =>
        a.player === hero &&
        a.street === "preflop" &&
        a.before &&
        !a.type.startsWith("posts"),
    );
    h.vpip = heroPre.some((a) => ["calls", "raises", "bets"].includes(a.type));
    h.pfr = heroPre.some((a) => a.type === "raises");
    h.showdown = h.actions.some((a) => a.type === "show" && a.player === hero);
    h.decisions = h.actions.filter(
      (a) => a.player === hero && a.before && !a.type.startsWith("posts"),
    ).length;
    h.preflopType =
      raises === 0
        ? "Limped"
        : raises === 1
          ? "SRP"
          : raises === 2
            ? "3-bet"
            : "4-bet+";
    const levels = [
      ...new Set(Object.values(contrib).filter((x) => x > 0)),
    ].sort((a, b) => a - b);
    let prev = 0;
    h.potLayers = levels.map((level) => {
      let contributors = h.seats.filter((s) => (contrib[s.name] || 0) >= level),
        amount = (level - prev) * contributors.length;
      prev = level;
      return {
        amount,
        eligible: contributors
          .filter((s) => !folded[s.name])
          .map((s) => s.name),
        uncalled: contributors.length === 1,
      };
    });
    const solo = h.potLayers.filter((p) => p.uncalled);
    h.uncalled = solo.reduce((a, p) => a + p.amount, 0);
    h.returnInCollected = solo
      .filter((p) => p.eligible.includes(hero))
      .reduce((a, p) => a + p.amount, 0);
    h.firstContext = heroPre.length
      ? heroPre[0].before.raises
        ? "vs open"
        : "sin raise"
      : "";
    hands.push(h);
  }
  return hands;
}
export async function anonymize(hands, salt) {
  const names = [...new Set(hands.flatMap((h) => h.seats.map((s) => s.name)))];
  let map = {};
  for (const name of names) {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(salt + name),
    );
    map[name] =
      "Rival " +
      Array.from(new Uint8Array(digest))
        .slice(0, 4)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
  }
  for (const h of hands) {
    const rawHash = Array.from(
      new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(h.raw)),
      ),
    )
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    const namesMap = { ...map, [h.hero]: "Hero" };
    const walk = (v) =>
      typeof v === "string"
        ? namesMap[v] || v
        : Array.isArray(v)
          ? v.map(walk)
          : v && typeof v === "object"
            ? Object.fromEntries(
                Object.entries(v).map(([k, val]) => [
                  namesMap[k] || k,
                  walk(val),
                ]),
              )
            : v;
    Object.assign(h, walk({ ...h, raw: undefined }), { rawHash });
    delete h.raw;
  }
  return hands;
}
export function aggregate(hands) {
  const n = hands.length;
  return {
    n,
    net: hands.reduce((a, h) => a + h.net, 0),
    bb: hands.reduce((a, h) => a + h.netbb, 0),
    vpip: n ? (hands.filter((h) => h.vpip).length / n) * 100 : 0,
    pfr: n ? (hands.filter((h) => h.pfr).length / n) * 100 : 0,
    decisions: hands.reduce((a, h) => a + h.decisions, 0),
    rake: hands.reduce((a, h) => a + h.rake, 0),
    invalid: hands.filter(
      (h) => h.balance || h.summaryBalance || h.unknown.length,
    ).length,
  };
}
