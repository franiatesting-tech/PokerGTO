import fs from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import { parseHistory, anonymize, aggregate } from "../src/parser.js";
const files = unzipSync(
  fs.readFileSync("../data/Winamax_historial_descifrado.zip"),
);
let hands = [];
for (const [n, bytes] of Object.entries(files)) {
  if (n.endsWith(".txt")) hands.push(...parseHistory(strFromU8(bytes), n));
}
hands = [...new Map(hands.map((h) => [h.id, h])).values()].sort((a, b) =>
  a.date.localeCompare(b.date),
);
console.log(aggregate(hands));
console.log("unknown", hands.flatMap((h) => h.unknown).slice(0, 15));
console.log(
  "stakes",
  [2, 10].map((bb) => ({
    blindCents: bb,
    ...aggregate(hands.filter((h) => h.bb === bb)),
  })),
);
console.log("bonus", aggregate(hands.filter((h) => h.bonus)));
await anonymize(hands, crypto.randomUUID());
fs.writeFileSync("src/initial-data.json", JSON.stringify(hands));
fs.writeFileSync(
  "docs/import-audit.json",
  JSON.stringify(
    {
      all: aggregate(hands),
      stakes: [2, 10].map((bb) => ({
        blindCents: bb,
        ...aggregate(hands.filter((h) => h.bb === bb)),
      })),
      bonus: aggregate(hands.filter((h) => h.bonus)),
      versions: [...new Set(hands.map((h) => h.parserVersion))],
      unknown: hands.flatMap((h) => h.unknown),
      balanceErrors: hands
        .filter((h) => h.balance || h.summaryBalance)
        .map((h) => ({
          id: h.id,
          balance: h.balance,
          summary: h.summaryBalance,
        })),
    },
    null,
    2,
  ),
);
