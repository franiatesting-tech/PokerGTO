# PokerLab GTO — estado y traspaso

**Última revisión: 27/11/2026 (Claude). Esta revisión SÍ implementa el encargo de `PROMPT_PARA_CLAUDE.md`** (etapas 1–3 completas, 4 y 5 parciales). Fuente de verdad operativa: este archivo. Las secciones «Historial» de abajo describen revisiones anteriores y se conservan sin cambios de fondo.

## Traspaso a Codex · 27/11/2026
- Encargo en `../CODEX_PROMPT.md` (raíz del repositorio) y reglas para agentes en `../AGENTS.md`.
- Material para contextualizar las tablas preflop: `docs/codex/PREFLOP_SECTIONS.md` (mapa de secciones, leyendas, tamaños, rivales y notas internas, con interpretaciones a verificar), `docs/codex/sheet/*.png` (render de cada sección con colores y coordenadas) y `docs/codex/PREFLOP_SHEET_TEXT.tsv` (2.808 celdas de texto con coordenada y relleno), generados por `scripts/render-preflop-sheet.py`.
- Pendientes principales trasladados: contexto completo de las 46 tablas, práctica preflop con decisiones de mesa, árboles de 4–5 tamaños por calle (biblioteca precalculada o subjuegos que quepan en el móvil), mesa del solver con 6 asientos e historia completa, página «Mi juego» con fortalezas/debilidades y práctica dirigida.

## Revisión 3 · 27/11/2026: spots realistas, memoria/almacenamiento, tracker y diseño «Lab»

- **Rangos reales en vez de genéricos** (`src/spot/ranges.ts`): los rangos de llegada salen de la secuencia preflop real y de las tablas de referencia. Bote simple: tabla de open de la posición (categoría «tight (micros)») contra la de call del que paga, con umbral en el tamaño de la hoja más cercano al open real. Supuesto declarado: quien paga un open mayor también paga uno menor. Bote de 3bet: categorías de 3bet contra las de pagar 3bet. Limp y 4bet+ usan rangos genéricos, y se dice. En tus 1.510 decisiones heads-up postflop, **986** reciben rangos de las tablas.
- **Árbol desde el flop** (`src/spot/scenario.ts`, esquema `pokerlab.scenario/2`): si la mano llega heads-up al flop (1.320 de 1.510), el solve empieza en el flop y la línea real (acciones traducidas al menú + cartas de turn/river) se recorre dentro del árbol. Así los rangos del turn/river quedan condicionados por la línea. Si no cabe en memoria, hay una «versión ligera» que empieza en la calle de la decisión (declarada). Presupuesto de memoria ajustable (192 MB por defecto; 384 MB si el dispositivo declara ≥ 6 GB).
- **Error corregido**: el combo exacto del héroe se añadía como «4h7h» y el motor exige el rango alto primero; ahora `comboText` lo escribe como «7h4h» (con prueba).
- **Práctica realista** (`src/practice/templates.ts`): mesa de 6 a 100 bb con ciegas, folds, open del tamaño de la hoja y call; bote y stacks exactos (BTN–BB 5,5 bb, CO–BB 6,5, CO–BTN 7,5, SB–BB 6, UTG–BB 6,5) y rangos de las tablas; flop aleatorio. Se resuelve el flop una vez y el nodo se elige **siguiendo las frecuencias del equilibrio** (worker `sample`), así que el turn y el river llegan con una línea coherente. Memoria del árbol mínimo comprimido: CO–BTN 116 MB, UTG–BB 120, CO–BB 171, BTN–BB 294, SB–BB 333 (las dos últimas necesitan 384 MB). Tiempo medido: ~40 s en Node, ~90–100 s en Chromium sin GPU. El motor se libera al salir de Práctica.
- **Memoria y almacenamiento**: historial, soluciones, repasos e intentos se guardan con gzip en IndexedDB (historial: ~25 MB → 1,9 MB). Límites de 6 soluciones y 80 repasos. Panel «Almacenamiento en este dispositivo» con el tamaño por apartado y botones para liberar memoria del motor, borrar soluciones y borrar práctica. El motor del solver se libera al salir, a los 30 s en segundo plano o con «Liberar». El estimador de memoria usa un worker efímero.
- **Tu historial en el móvil**: la importación acepta `.json`/`.json.gz` (paquete ya procesado) además de ZIP/TXT. El paquete privado `PokerLab_historial.json.gz` (1,6 MB) se entrega aparte y se importa una vez: queda solo en el navegador del móvil.
- **Tracker**: tabla por posición (manos, bb/100, VPIP, PFR, 3B, F3B, CB, FCB, WTSD, W$SD con n por celda) y gráfica de ganancias con líneas total, con showdown y sin showdown.
- **Diseño «Lab»** (`src/theme.css`): grafito plano, bordes finos, acento latón, tablas densas con números tabulares, cartas de cuatro colores con la cara llena, verde/rojo solo para ganancias y pérdidas; títulos funcionales; vocabulario de acciones en español en toda la app. Editar board, bote o stack de un spot real lo convierte en manual (sin historia inventada). axe-core: 0 violaciones en 6 pantallas.

## Revisión 2 · 27/11/2026: menú de acciones, rediseño móvil y prueba en el teléfono

- **Menú fijo de decisiones** (`src/spot/menu.ts`): no ir, pasar, igualar, 1/3, 2/3, bote, overbet 120 % y all-in, para apuestas y raises (raise = sube la fracción del bote tras igualar, convención del motor). El motor admite ahora 5 tamaños de apuesta y 5 de raise. El editor solo permite activar o desactivar opciones del menú; el planificador de memoria (`src/solve-plan.js`) solo **quita** opciones (`MENU_PLANS`) y prueba antes la versión comprimida. Medido con el WASM: menú completo < 1 MB en river y 43 MB en turn; un flop con rangos amplios solo cabe con 2/3 sin raises (107 MB comprimido).
- **Tamaños históricos**: ya no se añaden al árbol. Cada apuesta real lleva su fracción del bote y se traduce a la opción disponible con el mapeo pseudo-armónico (Ganzfried y Sandholm, IJCAI 2013); la tabla de diferencias marca «aproximado» y el solver muestra la traducción aplicada. Efecto observado: una apuesta real de 11,5 bb (64 %) pasa a «2/3 bote · 12 bb», con frecuencia 18 % en el equilibrio (antes 0 %: nodo inalcanzable).
- **Rediseño** (`src/theme.css`, críticas en `docs/DESIGN_CRITIQUE.md`, accesibilidad en `docs/ACCESSIBILITY_AUDIT.md`): tema «Midnight», barra superior translúcida con el título de sección, 5 pestañas, Inicio con resultado, KPIs, «continuar último solve», repasos y accesos; decisión justo después de la mesa en Solver y Práctica; navegación por secciones en el Solver; métricas del spot en fila desplazable; selector de práctica plegado durante un ejercicio. axe-core 4.10.3: 0 violaciones en 6 pantallas; sin scroll horizontal a 320 px.
- **Probar en el móvil**: `scripts/build-mobile-artifact.mjs` genera una página de una sola pieza **sin historial** que se publicó como Artifact privado de claude.ai (solo visible para su propietario). En esa versión no hay service worker (sin modo offline/instalación) y las exportaciones no descargan archivos; los datos importados se guardan solo en el navegador del móvil. Para una PWA instalable con modo offline hace falta alojar `dist/` en un HTTPS propio y privado (no se ha publicado en ningún sitio público).

## Privacidad y repositorio

- El repositorio de GitHub de esta revisión es **público**. Por eso **no contiene** el historial (`src/initial-data.json`, `src/initial-data.ts`), las auditorías con IDs de mano o resultados (`docs/import-audit.json`, `docs/rake-audit.json`), la identidad del despliegue (`.openai/`), el HTML autónomo con datos (`../PokerLab_GTO.html`) ni capturas de QA con manos reales (`qa/private/`). Todo eso está en `.gitignore` y viaja solo en el ZIP privado de traspaso.
- La app funciona sin el historial: `src/initial-data-loader.ts` lo carga de forma diferida **si existe** (chunk aparte, ya no infla el bundle inicial) y, si no, arranca vacía para importar TXT/ZIP. `scripts/finalize.mjs` lo incrusta solo en el HTML autónomo local.
- Las pruebas que dependen del historial privado se marcan `skip` cuando falta; con el historial presente se ejecutan todas.
- No se ha tocado el sitio privado desplegado ni su audiencia (no hay acceso desde este entorno). La URL del sitio no figura en el repositorio.

## Qué se implementó (verificado)

### Etapa 1 · Modelo de spot y cronología únicos — hecho
- `src/spot/model.ts`: `StudySpot`, `ActionEvent`, `StreetEvent`, `Snapshot`, `Provenance`, esquema `pokerlab.spot/1`, JSON puro. `snapshotAt(spot, i)` = estado **antes** del evento *i*: board visible, bote, apuestas de la calle, stacks, activos, all-in, para pagar, pot odds, stack efectivo, SPR, acciones legales, cartas visibles. Nunca futuro.
- Constructores: `from-history.ts` (mano importada), `from-solver.ts` (ruta numérica del motor → acciones y cartas **semánticas** con bote/stack antes/después, contrastadas con las inversiones del motor; spot manual con `missing: ["previous-sequence"]`), `from-chart.ts` (tabla preflop: combo concreto válido de la clase con aviso explícito, secuencia derivada de la definición de la tabla, tamaños no fijados = `null`).
- `validateSpot`: cartas únicas, board que solo crece, bote y flujo de stacks cuadrados, stacks ≥ 0, legalidad (check sin apuesta pendiente, call ≤ pendiente, raise ≥ mínimo salvo all-in, acción incluida en las legales), cartas rivales solo tras `show`, héroe presente si hay cartas. **Las 3.319 manos validan sin incidencias**; 8 «raises» de Winamax contra un all-in sin más rivales se marcan `raise-vs-allin` (equivalen a call + exceso).
- `classifyDecision`: `validated` (hoy nunca) · `proxy` (HU postflop desde el inicio de la calle) · `reference` (preflop: solo tabla) · `insufficient` · `unsupported` (multiway en la calle). Resultado sobre las **5.475 decisiones**: 0 validadas, **1.510 proxy**, 3.382 referencia, 583 no soportadas.
- `scenario.ts`: decisión importada → escenario del solver con bote y stack efectivo al inicio de la calle, unidad = céntimos/bb del stake, rake calibrado, bonus excluido, **línea histórica de la calle y la acción tomada añadidas al árbol** (`addedLines`), combo exacto del héroe añadido a su rango y lista de **supuestos** y **diferencias** real/escenario.

### Etapa 2 · Diseño y accesibilidad — hecho (falta dispositivo real)
- Wireframes previos en `docs/WIREFRAMES.md`. Tokens en `src/spot/ui/spot.css` (superficies, texto AA, procedencia, palos a cuatro colores, escala tipográfica y espacios). Paleta de acciones estable (`palette.ts`) con contraste ≥ 4,5:1 para texto blanco (probado en `tests/palette.test.js`) y glifo + texto además del color.
- Componentes compartidos (`SpotStudio`): cabecera de contexto con chip de procedencia persistente, mesa con asientos/posiciones/stacks/apuestas/botón/actor, cartas del héroe con clase y mano hecha **calculada**, «Elige una mano del rango» si no hay combo, cronología por calle con bote antes→después y stack, «Anterior / Volver a la decisión / Siguiente», «Secuencia anterior no especificada» con formulario para declararla (marcada «no verificada»).
- Matriz 13×13 accesible (`MatrixGrid`, patrón APG grid: una parada de tabulación, flechas, Inicio/Fin, Intro) en solver, editor de rangos y biblioteca preflop. Cartas con `aria-label` («Rey de picas»), foco visible, movimiento reducido.
- QA en Chromium (Playwright, `qa/flow.mjs`) a **360, 390, 430 px y 1280 px**: sin desbordamiento horizontal y 0 errores de consola. Selección por teclado verificada. **Pendiente:** Android/iPhone reales, lector de pantalla real y zoom 200 %.

### Etapa 3 · Explicaciones y visualizaciones — hecho
- `src/spot/explain.ts`: explicación con `claim`, `evidence`, `assumptions`, `confidence`, `counterfactual`, `source`, solo con números del motor: EV por acción del combo en el nodo, frecuencias, pot odds (y umbral con rake), EV(call) − EV(fold), bloqueo calculado sobre el rango rival del nodo, contraste con otros combos de la misma clase, equity media y fracción ≥ 80 % de ambos rangos.
- Tolerancia de indiferencia = NashConv total medido (mín. 0,01 bb): umbral práctico ligado al error medido, **no** cota por combo. Confianza baja si la diferencia es menor, si hay node-lock o si la ruta incluye acciones casi ausentes del equilibrio (< 2 %); media si no hay convergencia, árbol simplificado o la acción de mayor EV apenas se juega.
- El motor devuelve ahora también el rango **rival** del nodo (reach, equity, EV). Visualizaciones: barras EV con origen común en 0, composición por acción (grupos de fuerza calculados con las cartas), distribución de equity de ambos rangos con texto alternativo, tabla de diferencias real/escenario.
- `src/spot/hands.ts`: mano hecha (set/trío/doble pareja/top pair/overpair…, «juega el board»), proyectos (color, color nut, OESD, gutshot, combinado) y bloqueadores; probados.

### Etapa 4 · Práctica y análisis histórico — parcial
- Replayer → «Estudiar esta decisión en el solver» (solo proxy) → solve real → el solver **recorre la línea histórica** y abre el nodo de la decisión con tu combo, marca «Acción tomada en la mano» y muestra la frecuencia de la ruta en el árbol → «Practicar este combo en este nodo» → feedback EV/frecuencia/ΔEV con explicación → «Ver solución completa» (reabre el run y el nodo) → «Volver al replayer» en la misma decisión.
- **Prueba de sensibilidad** (`sensitivity.ts`): 3 re-solves (rango rival más amplio, rango propio más amplio, otros tamaños) y veredicto «robusto» solo si la clasificación coincide en todas y ningún árbol se simplificó. En el ejemplo QA el resultado fue **no robusto (2/4)**, así que no se califica como error.
- Práctica v2: el ejercicio guarda el `StudySpot`, el nodo completo y un resumen del run, de modo que la pregunta, la explicación y «Ver solución» funcionan tras cerrar/reabrir. Preflop: combo de ejemplo + aviso, sin EV. Repetición espaciada (Leitner: 10 min, 1, 3, 7, 21 días) y progreso por concepto (calle, situación, rol, grupo de mano) con n.
- Manos: barra de cobertura con filtros por calle, tabla de **oportunidades** con k/n e IC Wilson (VPIP, PFR, RFI, 3bet, fold a 3bet, c-bet HU, fold a c-bet, WTSD) y resultado observado por posición, separados de cualquier EV.
- **Sigue pendiente:** rangos de llegada reconstruidos, pipeline de diagnóstico validado (hoy 0/5.475), drills generados desde errores validados.

### Etapa 5 · Rendimiento y motor — hecho lo viable
- Este entorno **sí** compila Rust → WASM. `scripts/build-engine.sh` es reproducible (cargo test + wasm32 + wasm-bindgen 0.2.130 + base64); hash en `docs/engine-wasm.sha256`.
- Nuevas APIs: `estimate(config)` (memoria normal y comprimida **sin reservarla**; la UI la muestra antes de calcular y dice qué plan se resolverá), `compress` y `memoryLimitMb` en la entrada, `lineErrors` (una línea añadida inválida ya no aborta el solve; si el tamaño ya existe se ignora), rango rival en `node()`.
- **Bug corregido en el vendor** (`vendor/postflop-solver/src/utility.rs`): con escalas ≈1e-35 la codificación comprimida dividía hasta infinito y usaba `to_int_unchecked` (UB: basura silenciosa en x86, *trap* en WASM a ~100 iteraciones). Ahora se trata como cero y se usa conversión saturante. Detalle y medidas en `docs/ENGINE_COMPRESSION.md`.
- Plan de memoria: árbol solicitado → mismo árbol comprimido → árboles simplificados (y su versión comprimida). La UI distingue «comprimido (mismo árbol)» de «simplificado (otro juego)».
- Bundle: el historial privado es un chunk diferido (2,5 MB) y el JS principal ronda 3,3 MB (incluye el WASM en base64 del worker).

## Verificación de esta revisión

| Comprobación | Resultado |
|---|---|
| `npm test` | 39/39 pruebas JS (modelo de spot, invariantes sobre 3.319 manos, ruta semántica, bloqueadores, explicaciones, cobertura, SRS, paleta, sensibilidad, planes de memoria, preflop, parser, solver didáctico). |
| `cargo test --release` (engine) | 6/6: rake, bonus, equivalencia comprimido/normal, compresión larga finita, líneas añadidas, estimación. |
| `npm run build` | Correcto (TypeScript + Vite + HTML autónomo). |
| QA navegador | `qa/flow.mjs` a 360/390/430/1280 px: mano importada → decisión del turn sin river visible → solve real WASM (~2–3 s) → nodo de la decisión → sensibilidad (~11 s) → práctica → ver solución → replayer; flop manual sin historia inventada; preflop sin EV; teclado en matriz. 0 errores de consola, sin scroll horizontal. Salida en `docs/qa-results.txt`; capturas solo en el ZIP privado. |
| Vendor | `cargo test --release --no-default-features --lib` en `vendor/postflop-solver`: 37 pasan, 4 ignoradas (tras la corrección de la codificación). |
| Benchmarks | `docs/engine-benchmarks.json` (Node + WASM real). Compresión: −38 % de memoria, +40–55 % de tiempo, ΔEV ≤ 0,042 bb en acciones jugadas; flop de ejemplo 1.776 MB → 1.093 MB (sigue sin caber en 192 MB). Detalle en `docs/ENGINE_COMPRESSION.md`. |

## Límites que siguen vigentes
1. **0 decisiones históricas con diagnóstico GTO validado.** Un «proxy» usa rangos supuestos y empieza en la calle de la decisión; la sensibilidad solo perturba tres ejes.
2. Rake calibrado sobre el historial; tarifa oficial y cap NL2 sin verificar.
3. Motor HU postflop con árbol discreto: sin preflop multijugador ni multiway. Una línea histórica que el equilibrio casi no toma deja un nodo poco fiable (se avisa; usar node-lock).
4. Sin prueba en Android/iPhone reales ni lector de pantalla real.

## Próximos pasos recomendados
1. Reconstruir rangos de llegada por calle propagando reach desde rangos preflop autorizados y bloqueando cartas visibles; marcar `validated` solo con rango trazable + árbol con la línea real + sensibilidad robusta.
2. Ampliar la sensibilidad (más variantes de rango y tamaño, iteraciones mayores) y guardar el veredicto por decisión para alimentar drills desde errores validados.
3. QA en dispositivos reales (memoria del worker comprimido en iOS) y con TalkBack/VoiceOver.
4. Verificar la tarifa de rake vigente de Winamax y versionarla por fecha.

---

## Historial · encargo del 27/11/2026 (antes de esta revisión)

## Nuevo encargo de diseño y análisis · 27/11/2026

El usuario ha solicitado una mejora profunda de interfaz, diseño visual, accesibilidad, visualizaciones, explicación GTO y análisis de su juego. **Leer `PROMPT_PARA_CLAUDE.md` y `docs/BIBLIOGRAFIA_Y_EVIDENCIA.md`** antes de implementar. El requisito central es que todo spot del solver o práctica muestre claramente cartas del héroe (o indique que falta seleccionar combo), asientos, board visible, bote, stacks, rake, acciones previas desde el inicio conocido y la decisión actual. La línea histórica se reconstruye de datos reales; una situación manual sin secuencia anterior debe declarar los datos ausentes. No extrapolar el EV del solve a una mano histórica similar.

Este encargo está **documentado y empaquetado, no implementado en el código** en esta revisión. El sitio privado sigue en el commit `734394ca3b33e89a4118a496ee6bd82732811f3b`; las 20 pruebas y el build pasaron en esa versión. El trabajo prioritario para Claude es crear modelo de spot/cronología compartido, implementarlo en la UI, comprobarlo en móvil y después mejorar explicación y diagnóstico con evidencia. Consultar el prompt para criterios verificables.

**Actualizado: 27 de noviembre de 2026, editor de rangos, memoria y práctica.** Este archivo es la fuente de verdad operativa. El objetivo del usuario es una app móvil profesional que estudie su juego de cash Winamax, calcule estrategias GTO modernas con rake realista, detecte errores por spot y convierta los errores demostrados en práctica. **El producto aún no cumple todo ese objetivo.** No maquillar la cobertura. Leer también `docs/GTO_WIZARD_ESTUDIO_SOLVER.md` antes de continuar.

## Revisión actual: resultados comprobados y límites

- **Rangos:** `src/range-editor.tsx` y `src/range-model.js` añaden una matriz interactiva de 13×13 para OOP e IP, peso de clase 0–100 %, edición de los combos exactos y bloqueo por board. Se conservan los rangos ponderados al exportar y al volver a importar texto. No son rangos de llegada derivados de una línea histórica.
- **Memoria:** `src/solve-plan.js` y `src/pro.worker.ts` prueban automáticamente menos tamaños de apuesta/raise únicamente cuando el motor responde que supera 192 MiB. El resultado persiste `requestedInput`, `input` efectivo y `memoryFailures`; la UI anuncia los tamaños resueltos. **Esto cambia el árbol y sus EV.** Si el árbol mínimo tampoco cabe, se informa claramente. No se reducen rangos ni rake en silencio.
- **Ejemplo real reproducido en el WASM:** board `Ks 3s 9d`, OOP `KK,QQ,99,AKs,AJs,ATs`, IP `KQs,KJs,QJs,JJ,TT`, bote 6,5 bb, stack 100 bb, 10 % rake: árbol solicitado 1.776,3 MB; apuesta + all-in 573,1 MB; una apuesta + raise 463,1 MB; una apuesta sin raise 25,09 MB. El último completó 10 iteraciones y dio dos acciones y 23 combos en la raíz. El WASM **no fue recompilado** en este turno.
- **Práctica:** origen histórico, spot elegido o aleatorio; preflop y postflop. Preflop pregunta por la categoría verificable en el Excel, sin inventar EV. Postflop toma un combo ponderado por reach de una solución calculada guardada y muestra EV, frecuencia, ΔEV y una explicación condicionada. Un board aleatorio nuevo abre el solver y requiere cálculo. El emparejamiento con manos perdedoras usa posición/secuencia para preflop y textura del flop en postflop. **Perder una mano no prueba un error GTO**, ni un board similar es la mano histórica resuelta.
- **Verificación:** 20 pruebas JS y `npm run build` correctos. Prueba del motor con WASM real en Node: 26.311.308 bytes asignados para el árbol simplificado, 10 iteraciones. QA en navegador: pregunta preflop histórica con respuesta coloreada y explicación; cálculo de flop adaptado completo en 7,60 s, 120 iteraciones, NashConv/2 = 0,079 % del bote, 25,1 MB, con aviso visible del árbol cambiado. Falta QA de esta revisión en móvil real.

## Estado verificado

| Área | Estado actual | Evidencia y límite |
|---|---|---|
| App | PWA React/TypeScript, diseño responsivo, ruta conceptual de cuatro pasos en inicio, navegación Preflop/Solver/Manos/Práctica, IndexedDB, importación ZIP/TXT, filtros por stake/bonus, CSV/JSON, notas, replayer. | `npm run build` y prueba visual en navegador en escritorio y marco de 390 px de la nueva revisión; verificar aún 360/430 px y en dispositivo real. No es APK/IPA. |
| Biblioteca preflop | 46 matrices de 169 clases extraídas de la hoja ZerosPoker de 100 bb aportada por el usuario. Pestañas de secuencia, perfil y selector rápido de spot, matriz inmediata y filtro visual de acción, detalle por mano; categoría y celda de origen. Botón para trasladar **una categoría cualitativa** al solver como rango inicial supuesto y escoger OOP/IP. | `docs/source/zeros-preflop-100bb.xlsx`, `scripts/extract-preflop.py`, `src/preflop-charts.json`, `tests/preflop.test.js`. 139 anotaciones dentro de matrices son notas separadas, nunca manos; 106 casillas coloreadas sin identificador y 1 color no clasificado quedan sin acción verificada. No hay frecuencias, EV ni recálculo de rake preflop. Atribución visible a ZerosPoker. |
| Historial inicial | 3.319 manos anonimizadas Winamax Escape (2.123 NL2; 1.196 NL10); 5.475 decisiones reconstruidas; neto +2,28 €. | 3.319/3.319 balances cuadrados. `docs/import-audit.json`, `npm test`. Privado: no publicar ni compartir el ZIP con terceros. |
| Rake | Modelo calibrado sobre el historial: 10 % de base elegible (bote − bonus conocido − contribución no igualada), sin rake sin flop, redondeo al céntimo half-up. NL10 cap observado €2,50 en tres manos de 6 jugadores. | 3.319/3.319 importes exactos con el modelo. `docs/rake-audit.json`, `docs/rake-research.md`. **No** se verificó tarifa contractual actual de Winamax España; cap NL2 desconocido, máximo observado €0,69. NL2 usa cap técnico 1.000 bb en la UI, esencialmente sin tope para botes normales; esto no es una afirmación comercial. |
| Solver profesional | Motor postflop heads-up de b-inary (AGPL) modificado para bonus/rake centésimo y expuesto con wasm-bindgen. Flop/turn/river, apuestas/raises discretos, stack, rangos ponderados, árbol navegable, frecuencia/EV/equity por combo, node lock experimental, NashConv/2. **Nueva UI:** resultado primero, editor plegable, ejemplos por calle, resumen de spot, tarjetas de acciones y matriz Acción/EV/Equity. | Solución river probada en navegador (90 iter., 0,089 % del bote inicial en ejemplo). Métrica global del juego definido, no cota por mano. Fuente `vendor/postflop-solver/`, `engine/src/lib.rs`, `src/pro.worker.ts`, `src/pro.tsx`. Verificar emparejamiento del binario con fuentes al modificar. |
| Práctica | Combos de nodos calculados; al responder muestra **cada acción, EV, frecuencia**, elección propia y mayor EV con colores verde/rojo y diferencia en bb. Guarda intentos. | Probado flujo de clic en navegador y en 390 px. La etiqueta visual «buena elección» usa ΔEV ≤0,01 bb como criterio práctico, no una cota numérica garantizada; NashConv/2 es global. Selección uniforme, no ponderada por reach ni repetición espaciada. |
| Estudio de historial | Replayer reconstruye pot odds y permite abrir en laboratorio un river HU sin call pendiente, copiando board/bote/stack. | Rangos OOP/IP insertados son **supuestos**. No hay atribución GTO histórica válida ni valoración automática de la acción original. Cobertura histórica mostrada: 0/5.475. |
| Investigación | Marco metodológico y fuentes públicas ZerosPoker/GTO Wizard; validación de un juego reducido contra LP independiente. | `docs/gto-research.md`, `docs/independent-lp-validation.json`. No se ha adquirido ni reproducido contenido de pago o tablas privadas. Validación LP no certifica el motor de todos los árboles con rake. |

## Arquitectura

- `src/main.tsx`: UI principal, filtros, replayer, trainer y persistencia; conserva un solver didáctico antiguo de river para compatibilidad, separado del motor profesional.
- `src/preflop.tsx`, `src/preflop-charts.json`: biblioteca interactiva con trazabilidad a la celda, controles de secuencia/posición, detalle y transferencia limitada de una categoría al editor postflop. La transcripción se regenera con `python3 scripts/extract-preflop.py` desde el XLSX original.
- `src/pro.tsx`: editor postflop y visualizador de range matrix, EV, árbol, node lock.
- `src/pro.worker.ts`: worker embebido que carga wasm; crea juego, ejecuta iteraciones de DCFR, explora nodos. Límite UI 192 MiB y 60 s; completar antes si se alcanza objetivo. En guardados solo conserva nodos explorados, no toda la memoria del árbol.
- `engine/src/lib.rs`: API JSON wasm y puente al vendor. `vendor/postflop-solver/` es derivado AGPL; conservar atribución y código fuente al distribuir.
- `src/parser.js`, `src/import.worker.ts`, `src/db.ts`: parser, importación y estado local.
- `src/initial-data.ts`: historial inicial comprimido en el bundle. Esto impide ofrecer hoy una versión pública sin retirar datos y reconstruir los assets.
- `docs/rake-audit.py`: auditoría independiente; pruebas JS en `tests/core.test.js`.

### Auditoría de la tabla provisional

El XLSX incluye notas sobre uso con crédito, un enlace a explicaciones de ZerosPoker y referencias a PokerSnowie. Se conserva su título y atribución. En la extracción hay **46 matrices, 7.774 coordenadas**. Las **139 anotaciones** sobre las matrices se extraen en `annotations`; no son manos, ni `fold`, ni entran en rangos exportados. Hay **106 casillas coloreadas sin identificador legible** (`unlabelled-color`) y **1 color sin clasificación** (`unclassified-color`), que también se excluyen. Las coordenadas tapadas carecen de acción verificable. El usuario ha corregido expresamente la interpretación anterior: no mostrar «?» como si una nota fuese una mano dudosa. La anotación aparece en un desplegable con su texto y celda. Un cambio en el XLSX exige repetir extracción, revisar el diff y comprobar las muestras de todas las familias, no solo el hash. Investigar si las leyendas ocupan visualmente más celdas de las que tienen texto.

La importación al solver copia **solo las clases de una categoría visible** como rango preflop inicial, con pesos 1. No transforma la tabla en rangos de llegada al flop, no construye automáticamente el rango rival, no resuelve el equilibrio preflop y no verifica su adecuación al rake Escape. El board de ejemplo es un flop y el usuario debe editar ambos rangos y la secuencia antes de estudiar un spot real. Las categorías de call por tamaño son rótulos literales de la hoja; no se presupone monotonía ni se fusionan por umbral.

## Límites que bloquean el objetivo GTO completo

1. **Rangos preflop propios ausentes.** Ya hay tablas provisionales del usuario con atribución, pero no hay solver preflop multijugador con rake de Escape ni rangos verificados por posición, stack, sizings y acción previa. La hoja incluye perfiles distintos y categorías cualitativas, no políticas mixtas o EV. No llamarlas rangos óptimos para NL2/NL10 Winamax.
2. **Historial sin ranges de llegada condicionados.** Para un river real deben reconstruirse rangos tras toda la secuencia (incluido flop y turn) sin usar cartas futuras; el resultado del solve del board aislado no prueba que la jugada real fuera un error. Multiway, side pots, promociones complejas y all-ins requieren soporte explícito o quedar sin cobertura.
3. **Árbol discreto.** El solver optimiza solo tamaños elegidos. Si el tamaño histórico falta, no asignar un gap de EV exacto. El node lock es una hipótesis rival, no población inferida de showdowns.
4. **Rake pendiente de verificación externa.** Historial audita un modelo para su muestra, no la tabla oficial vigente. Cap NL2 no identificable. Investigar con tarifa/documentación oficial o nuevas manos que alcancen el tope; versionar por fecha/formato.
5. **Validación cuantitativa.** Añadir propiedades del motor modificado: terminales rake por bonus/no flop/cap/redondeo, juegos pequeños comparados con un método independiente, convergencia en varios árboles y estabilidad con refinamiento de tamaños. No aceptar un porcentaje bonito sin evidencia.
6. **Móvil real.** Probar memoria/tiempo y accesibilidad en Android e iPhone; flops grandes pueden superar recursos. El bundle inicial ronda 5 MB JS + wasm; dividir datos/código sería mejor.

## Trabajo prioritario de memoria y diagnóstico

El código Rust `engine/src/lib.rs` compara `memory_usage().0` con 192 MiB y llama `allocate_memory(false)`. El vendor b-inary tiene una estimación de memoria comprimida y `allocate_memory(true)`; preparar un build reproducible de Rust/wasm-bindgen, medir memoria y tiempo, confirmar resultados con compresión y un presupuesto prudente en Android/iOS. Este entorno no dispone de `cargo`, `rustc` ni `wasm-pack`. No atribuir al binario actual esa función. Añadir tests del worker y varios árboles con rake antes de prometer cobertura general.

El diagnóstico automático del historial sigue en **0 decisiones históricas GTO validadas**. La práctica histórica es temáticamente similar y descriptiva. Para juzgar una acción real hay que reconstruir el estado HU exacto, rangos condicionados por todas las acciones, tamaño histórico dentro del árbol, rake y convergencia, además de sensibilidad; clasificar multiway/no soportado sin inferir EV.

## Próximos pasos, en orden

1. Crear un catálogo de **oportunidades** por posición, tipo de bote, tamaño, stack, calle, board, número de jugadores, acción e iniciativa, con denominadores y filtros; separar observación estadística de diagnóstico de EV.
2. Definir serialización de estado histórico exacto de cada decisión y clasificar soporte: HU, multiway, side pots, rake especial, acciones fuera del árbol. Al entrar en un solve, listar diferencias entre estado real y escenario simplificado.
3. Adquirir o resolver rangos preflop autorizados para el árbol Winamax concreto. Probar el solver preflop por formato/rake/tamaños; guardar provenance, pesos por combo y convergencia. No copiar charts privados de ZerosPoker ni de otros jugadores.
4. Propagar posterior de rangos por cada línea resuelta, bloquear cartas visibles y almacenar reach. Re-solve histórico solo cuando rango y árbol son trazables; comparar acción real si está representada, repetir sensibilidad de rangos/tamaños y clasificar robustez sin prometer certeza perfecta.
5. Generar ejercicios vinculados a cada revisión válida, repetir por intervalo y medir progreso por concepto, sin sumar EV de acciones solapadas como ganancias monetarias.
6. Optimizar para hardware móvil; asegurar privacidad/exportación/borrado y pruebas en dispositivo. Si se desea una app de tienda, envolver PWA o crear cliente nativo con revisión de rendimiento y políticas.

## Comandos y comprobaciones

```bash
npm ci
npm test
npm run build
npm run dev
```

Control de la entrega anterior: 14/14 pruebas JS (incluye separación de anotaciones), build TypeScript/Vite correcto; biblioteca preflop y solver revisados visualmente en escritorio y 390 px, sin desbordamiento horizontal en ese marco. Cálculo nuevo del ejemplo river completado en navegador: 90 iteraciones, NashConv/2 de 0,089 % del bote inicial, resultado leído desde la nueva UI. Falta prueba de 360/430 px y de hardware real. El solver avanzado **no** tiene aún una batería de regresión propia amplia. La validación LP independiente del solver simple dio diferencia de valor 0,00248 bb y exploitability 0,01331 bb en un juego de 16×16; `docs/independent-lp-validation.json`.

## Reglas para informar al usuario

Escribir “solución condicionada a rangos/árbol/rake”, “resultado observado” y “escenario explotativo” con precisión. No afirmar que se conocen perfectamente sus errores: todavía hay 0 decisiones históricas validadas con rangos y contexto GTO completos. No atribuir tablas privadas a ZerosPoker ni usar a un jugador famoso como prueba matemática. Explicar cualquier caso no cubierto y priorizar un plan para ampliar la cobertura.
