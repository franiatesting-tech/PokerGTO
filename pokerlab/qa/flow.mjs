// QA de extremo a extremo en Chromium: mano importada → replayer → solver real
// (WASM) → práctica → volver al solve y al replayer. Capturas en qa/private/
// (pueden contener manos reales: fuera de git).
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = process.env.BASE || "http://localhost:4173/";
// HAND=<id> fija una mano; si no, se usa la primera de «Spots para revisar».
const HAND = process.env.HAND || "";
const W = +(process.env.W || 390), H = +(process.env.H || 844);
const out = (n) => `qa/private/${W}-${n}.png`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
const log = (...a) => console.log(`[${W}]`, ...a);
await page.goto(BASE);
await page.waitForFunction(() => !!document.querySelector(".home .hand-row") || document.body.innerText.includes("Importa tus manos"), null, { timeout: 30000 });
const hscroll = async (label) => {
  const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (o > 1) log("OVERFLOW", label, o);
};
await hscroll("inicio");
if (HAND) {
  await page.getByRole("button", { name: "Manos", exact: true }).last().click();
  await page.getByText("Cobertura de tus decisiones").waitFor();
  await page.screenshot({ path: out("01-manos"), fullPage: false });
  await page.getByLabel("Buscar manos").fill(HAND);
  await page.locator(".hand-row").first().click();
} else {
  await page.locator(".hand-row").first().click();
}
await page.getByRole("dialog", { name: "Replayer de mano" }).waitFor();
await hscroll("replayer");
await page.screenshot({ path: out("02-replayer-preflop") });
// Ir a la decisión del turn.
// Última decisión postflop que se pueda llevar al solver (proxy).
const jumps = page.locator(".sp-decision-jumps button", { hasText: /Flop|Turn|River/ });
for (let k = (await jumps.count()) - 1; k >= 0; k--) {
  await jumps.nth(k).click();
  if (await page.getByRole("button", { name: /Estudiar esta decisión en el solver/ }).count()) break;
}
await page.screenshot({ path: out("03-replayer-turn"), fullPage: false });
const txt = await page.locator(".sp-replay").innerText();
log("replayer muestra 'Ahora: tu decisión':", txt.includes("Ahora: tu decisión"), "· proxy:", txt.includes("Proxy con supuestos"));
// El river no debe verse en la decisión del turn.
const boardCards = await page.locator(".sp-center .pl-card:not(.is-slot)").count();
log("cartas de board visibles en la decisión:", boardCards);
await page.getByRole("button", { name: /Estudiar esta decisión en el solver/ }).click();
await page.getByText("Supuestos y diferencias con la mano real").waitFor();
await page.getByText(/Árbol solicitado: /).waitFor({ timeout: 20000 });
await hscroll("solver-preview");
await page.screenshot({ path: out("04-solver-supuestos"), fullPage: true });
const t0 = Date.now();
await page.getByRole("button", { name: "Calcular estrategia" }).click();
await page.getByText("Rangos y matriz").waitFor({ timeout: 180000 });
await page.waitForFunction(() => document.body.innerText.includes("Acción tomada en la mano") || document.body.innerText.includes("no existe en el árbol"), null, { timeout: 60000 });
log("solve + ruta a la decisión en", ((Date.now() - t0) / 1000).toFixed(1), "s");
const sensBtn = page.getByRole("button", { name: /Calcular 3 variantes/ });
if (await sensBtn.count()) {
  const t1 = Date.now();
  await sensBtn.click();
  await page.getByText(/se mantiene en|no es robusta/).waitFor({ timeout: 240000 });
  log("sensibilidad:", ((Date.now() - t1) / 1000).toFixed(1), "s ·", (await page.getByText(/se mantiene en|no es robusta/).innerText()).slice(0, 120));
} else log("sensibilidad: sin botón (no hay combo/acción en el nodo)");
await hscroll("solver-result");
await page.screenshot({ path: out("05-solver-decision"), fullPage: false });
await page.screenshot({ path: out("06-solver-full"), fullPage: true });
const s2 = await page.locator("main").innerText();
log("explicación:", s2.includes("Por qué, con números"), "· EV bars:", s2.includes("origen común"), "· héroe:", s2.includes("TÚ"));
// Teclado en la matriz: foco + flechas.
const cellCount = await page.locator(".pl-matrix [role=gridcell][tabindex='0']").count();
log("celdas con tabindex 0 en la matriz:", cellCount);
await page.getByRole("button", { name: /^Practicar .* en este nodo/ }).click();
await page.getByRole("region", { name: "Ejercicio postflop" }).waitFor();
await page.screenshot({ path: out("07-practica"), fullPage: false });
await page.locator(".trainer .sp-action").first().click();
await page.getByText(/Mayor EV en este cálculo|Indiferente dentro del error|Hay una opción con más EV/).waitFor();
await page.screenshot({ path: out("08-practica-feedback"), fullPage: true });
await page.getByRole("button", { name: "Ver solución completa" }).click();
await page.getByText("Rangos y matriz").waitFor({ timeout: 20000 });
log("volver al solve: ok");
await page.getByRole("button", { name: /Volver al replayer/ }).first().click();
await page.getByRole("dialog", { name: "Replayer de mano" }).waitFor();
const t3 = await page.locator(".sp-replay").innerText();
log("volver al replayer en la decisión:", t3.includes("Ahora: tu decisión"));
await page.getByRole("button", { name: "Cerrar replayer" }).click();
// Spot manual de flop sin historia inventada.
await page.getByRole("button", { name: "Editar spot y rangos" }).click().catch(() => {});
await page.getByRole("button", { name: /CO abre 3 bb · BTN paga/ }).click();
const tplTxt = await page.locator("main").innerText();
log("plantilla realista: 6 asientos:", (await page.locator(".sp-seat").count()) === 6, "· sube a 3 bb:", /sube a 3 bb/.test(tplTxt));
await page.locator("label.field", { hasText: "Board" }).locator("input").first().fill("Ks 3s 9d");
const t4 = await page.locator("main").innerText();
log("manual flop: 'Secuencia anterior no especificada':", t4.includes("Secuencia anterior no especificada"));
await page.screenshot({ path: out("09-manual-flop"), fullPage: false });
// Preflop sin EV.
await page.getByRole("button", { name: "Práctica", exact: true }).last().click();
if (await page.getByRole("button", { name: "Cambiar tipo" }).count()) await page.getByRole("button", { name: "Cambiar tipo" }).click();
await page.getByRole("button", { name: "Elegir", exact: true }).click();
await page.getByRole("button", { name: "Preflop · tabla" }).click();
await page.getByRole("button", { name: /Generar ejercicio/ }).click();
await page.getByRole("region", { name: "Ejercicio preflop" }).waitFor();
await page.locator(".preflop-practice .action-buttons button").first().click();
const t5 = await page.locator(".preflop-practice").innerText();
log("preflop sin EV:", !/EV [+-]?\d/.test(t5), "· combo de ejemplo:", t5.includes("Combo de ejemplo"));
await page.screenshot({ path: out("10-preflop-feedback"), fullPage: false });
// Biblioteca preflop: teclado en la matriz (una parada de tabulación + flechas).
await page.getByRole("button", { name: "Preflop", exact: true }).last().click();
const grid = page.getByRole("grid").first();
await grid.waitFor();
await hscroll("preflop");
await grid.locator("[role=gridcell][tabindex='0']").focus();
await page.keyboard.press("ArrowDown");
await page.keyboard.press("ArrowRight");
await page.keyboard.press("Enter");
const sel = await grid.locator("[aria-selected=true]").getAttribute("aria-label");
log("preflop: selección por teclado →", sel);
await page.screenshot({ path: out("11-preflop"), fullPage: false });
log("errores de consola:", errors.length, errors.slice(0, 5));
await browser.close();
