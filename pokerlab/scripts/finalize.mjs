import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const assets = fs.readdirSync("dist/assets").map((n) => "./assets/" + n);
const key = crypto
  .createHash("sha256")
  .update(assets.join())
  .digest("hex")
  .slice(0, 10);
let sw = fs
  .readFileSync("public/sw.js", "utf8")
  .replace("'pokerlab-v1'", `'pokerlab-${key}'`)
  .replace(
    "['./','./icon.svg','./manifest.webmanifest']",
    JSON.stringify([
      "./",
      "./icon.svg",
      "./icon-192.png",
      "./icon-512.png",
      "./manifest.webmanifest",
      ...assets,
    ]),
  );
fs.writeFileSync("dist/sw.js", sw);
let html = fs.readFileSync("dist/index.html", "utf8");
// El historial privado es un chunk diferido; en el HTML autónomo se incrusta
// para que funcione abriendo el archivo sin servidor (y sigue siendo privado).
const dataChunk = fs.readdirSync("dist/assets").find((n) => /^initial-data-.*\.js$/.test(n));
const inlineData = (code) => {
  if (!dataChunk) return code;
  const chunk = fs.readFileSync(path.join("dist/assets", dataChunk), "utf8");
  const m = chunk.match(/=`([A-Za-z0-9+/=]*)`/) || chunk.match(/="([A-Za-z0-9+/=]*)"/);
  if (!m) throw Error("No se pudo incrustar el historial en el HTML autónomo");
  return code.replaceAll(`import(\`./${dataChunk}\`)`, `Promise.resolve({default:${JSON.stringify(m[1])}})`);
};
html = html.replace(
  /<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/,
  (_, p) =>
    '<script type="module">' +
    inlineData(fs.readFileSync(path.join("dist", p), "utf8")).replaceAll("</script", "<\\/script") +
    "</script>",
);
html = html.replace(
  /<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/,
  (_, p) =>
    "<style>" + fs.readFileSync(path.join("dist", p), "utf8") + "</style>",
);
html = html
  .replace(/<link rel="manifest"[^>]+>/, "")
  .replace(/<link rel="icon"[^>]+>/, "");
fs.writeFileSync("../PokerLab_GTO.html", html);
