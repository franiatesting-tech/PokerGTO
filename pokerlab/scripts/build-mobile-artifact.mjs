// Genera una página para publicar como Artifact privado de claude.ai SIN el
// historial del usuario: compila con src/initial-data.ts apartado y convierte
// el HTML autónomo al formato de Artifact (sin <html>/<head>/<body>).
import fs from "node:fs";
import { execSync } from "node:child_process";
const DATA = "src/initial-data.ts", AWAY = "src/.initial-data.ts.away";
const out = process.argv[2] || "../handoff/pokerlab-movil.html";
const had = fs.existsSync(DATA);
if (had) fs.renameSync(DATA, AWAY);
try {
  execSync("npx vite build", { stdio: "inherit" });
  execSync("node scripts/finalize.mjs", { stdio: "inherit" });
} finally {
  if (had) fs.renameSync(AWAY, DATA);
}
const html = fs.readFileSync("../PokerLab_GTO.html", "utf8");
if (/initial-data/.test(html) && /H4sI/.test(html)) throw Error("El build contiene el historial: abortado");
const style = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n");
const a = html.indexOf('<script type="module">'), b = html.lastIndexOf("</script>");
if (a < 0 || b < a) throw Error("No se encontró el script principal");
const script = html.slice(a + '<script type="module">'.length, b);
const page = `<title>PokerLab GTO</title>
<meta name="description" content="Estudio de póker fuera de la mesa: replayer, solver con menú fijo y práctica.">
<meta name="theme-color" content="#070a0f">
<style>${style}
:root { color-scheme: dark; background: #070a0f; }
</style>
<div id="root"></div>
<script type="module">${script}</script>
`;
fs.mkdirSync(out.replace(/\/[^/]+$/, ""), { recursive: true });
fs.writeFileSync(out, page);
console.log("Artifact listo:", out, (page.length / 1048576).toFixed(2), "MB");
// Vuelve a generar el build local completo (con historial, si existe).
execSync("npx vite build && node scripts/finalize.mjs", { stdio: "ignore" });
