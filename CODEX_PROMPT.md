# Encargo para Codex: PokerLab GTO (móvil) · continuación

Eres el ingeniero principal de **PokerLab**, una PWA privada (React/TypeScript + motor postflop Rust/WebAssembly AGPL) para estudiar poker cash de Winamax España (NL2/NL10, 6-max, 100 bb) **fuera de la mesa**. La interfaz y los textos están en español. Continúa el trabajo en este repositorio, implementa de verdad (no maquetas), ejecuta las pruebas y deja una versión usable en el móvil.

## 0. Antes de tocar código
1. Lee, en este orden: `AGENTS.md` (raíz y `pokerlab/AGENTS.md`), `pokerlab/docs/ESTADO_Y_TRASPASO.md` (fuente de verdad del estado), `pokerlab/docs/codex/PREFLOP_SECTIONS.md`, `pokerlab/docs/ENGINE_COMPRESSION.md`, `pokerlab/docs/DESIGN_CRITIQUE.md`, `pokerlab/docs/ACCESSIBILITY_AUDIT.md`, `pokerlab/PROMPT_PARA_CLAUDE.md` (encargo original) y `pokerlab/docs/BIBLIOGRAFIA_Y_EVIDENCIA.md`.
2. Preparación (dentro de `pokerlab/`):
   ```bash
   npm ci && npm test && npm run build
   # Motor (si lo cambias): rustup target add wasm32-unknown-unknown
   # cargo install wasm-bindgen-cli --version 0.2.130 --locked && ./scripts/build-engine.sh
   # QA en navegador: npx vite preview --port 4173 &  node qa/flow.mjs  ·  node qa/practice.mjs  (W=320|390|430|1280)
   ```
   Playwright y Chromium deben estar instalados; los scripts de QA cargan `playwright` con `createRequire`.
3. **Datos privados del usuario** (incluidos en este ZIP, NUNCA en git): `pokerlab/src/initial-data.json` (3.319 manos Winamax anonimizadas, parseadas), `pokerlab/src/initial-data.ts` (la misma, comprimida para el build), `datos-privados/PokerLab_historial.json.gz` (paquete importable en la app), `pokerlab/docs/import-audit.json`, `pokerlab/docs/rake-audit.json`, `pokerlab/.openai/` (despliegue privado), `PokerLab_GTO.html` (build autónomo con datos), `pokerlab/qa/private/` (capturas con manos reales). **El repositorio de GitHub `franiatesting-tech/PokerGTO` es PÚBLICO** (rama de trabajo `ccr-9bdbc126-it8e0q`): compruébalo con `git status` antes de cada commit; las pruebas que necesitan el historial se marcan `skip` si falta.
4. No se dispone de los TXT originales de Winamax, solo del historial ya parseado. La app importa TXT/ZIP de Winamax (`src/parser.js`, `src/import.worker.ts`) y paquetes `.json`/`.json.gz` ya procesados.

## 1. Qué hay hoy (resumen verificable, ver ESTADO_Y_TRASPASO.md)
- **Modelo de spot** (`src/spot/model.ts`): `StudySpot`, eventos, `snapshotAt` sin fuga de futuro, `validateSpot` (las 3.319 manos validan), `classifyDecision` (0 validadas / 1.510 proxy HU postflop / 3.382 preflop / 583 multiway). Constructores: `from-history.ts`, `from-solver.ts` (ruta del motor → acciones y cartas con bote/stack), `from-chart.ts`, `scenario.ts` (decisión real → solve desde el flop recorriendo la línea real traducida al menú), `ranges.ts` (rangos de llegada desde las tablas, con heurísticas), `menu.ts` (menú: no ir, pasar, igualar, 1/3, 2/3, bote, overbet 120 %, all-in; traducción pseudo-armónica), `explain.ts` (explicación trazable), `hands.ts` (mano hecha/proyectos/bloqueadores).
- **Motor** (`engine/src/lib.rs` + `vendor/postflop-solver`, AGPL): DCFR HU postflop, rake con bonus y redondeo, `estimate()` de memoria, compresión 16 bits (bug del vendor corregido), rango rival por nodo, 5 tamaños de apuesta/raise, **mismos tamaños en flop, turn y river y para ambos jugadores**. Presupuesto de memoria 192 MB por defecto (384 si el dispositivo declara ≥ 6 GB).
- **Práctica** (`src/main.tsx` + `src/practice/templates.ts`, `srs.ts`): plantillas SRP de 6 jugadores (BTN–BB, CO–BB, CO–BTN, SB–BB, UTG–BB), un solve de flop y nodos elegidos por frecuencias del equilibrio; preflop pregunta la **categoría** de la tabla.
- **Análisis** (`src/analytics.ts`): tracker por posición (VPIP, PFR, 3B, F3B, CB, FCB, WTSD, W$SD, bb/100 con n), oportunidades con IC Wilson, cobertura, gráfica con/sin showdown.
- **Almacenamiento y memoria**: IndexedDB con gzip (`src/db.ts`), límites (6 soluciones, 80 repasos), panel de uso; el motor se libera al salir, a los 30 s en segundo plano o con un botón.
- **Diseño «Lab»** (`src/theme.css`, `src/spot/ui/*`): grafito plano, acento latón, cartas de cuatro colores, tablas densas. axe-core: 0 violaciones.
- Móvil: `scripts/build-mobile-artifact.mjs` genera una página única sin historial (el usuario importa el `.json.gz`).

## 2. Problemas que el usuario ha señalado y que debes resolver
1. **Las tablas preflop no se entienden ni se contextualizan**: el Excel tiene leyendas que dicen para qué contexto es cada tabla, cuándo se usa, contra qué rival y con qué tamaños. Hoy solo se usan etiquetas de color.
2. **Las decisiones de la práctica no son realistas ni óptimas**: preflop pregunta categorías de la hoja en vez de decisiones de mesa; postflop, con rangos reales, el árbol del flop solo cabe en memoria con «2/3 del bote + all-in» (medido: CO–BTN 116 MB, BTN–BB 294 MB, SB–BB 333 MB comprimido con ese árbol mínimo), y los EV de acciones poco jugadas convergen mal con 100–150 iteraciones.
3. **El solver muestra un 1 contra 1 sin contexto**: hace falta ver la mesa completa (posiciones de todos, quién abrió, tamaños, quién foldeó), la historia hasta el nodo y rangos estimados de forma coherente con esa historia, para tomar decisiones de apuesta consecuentes.
4. **Falta un análisis de su juego** que lo categorice (fortalezas, debilidades, puntos de mejora frente a GTO) y que convierta las debilidades en práctica realista dirigida.
5. **Lógica de mesa, apuestas, posiciones y spots** mejorable en general.

## 3. Trabajo a realizar (por etapas; cada etapa con pruebas y actualización de ESTADO_Y_TRASPASO.md)

### Etapa A · Contexto completo de las tablas preflop (prioridad 1)
- Usa `docs/codex/PREFLOP_SECTIONS.md`, `docs/codex/sheet/*.png` y `docs/codex/PREFLOP_SHEET_TEXT.tsv`. Amplía `scripts/extract-preflop.py` (o crea `scripts/extract-preflop-context.py`) para generar, por tabla, un `PreflopContext` estructurado: sección, nivel de uso (genérico, rake NL20, rake NL100, NL400−), posición y rol del héroe, rivales y su acción, perfil del rival (fish tight/fish/regular) y frecuencias (3bet %, cold 4bet %), secuencia completa con tamaños (open ×3/×2,5, ISO ×5, 3bet 9–10/10–12 bb, 4bet 22–24/25–27 bb), postura postflop (IP/OOP), categorías con su acción y condición de tamaño, y **las notas de dentro de las matrices convertidas en reglas** («vs 13.5bbs: KK+, AKs, Axs → 4bet a 27 bb / all-in», «AT es 4bet vs 10bbs-», «AKs- QQ- son C3bet»…). Conserva siempre la celda de origen.
- Corrige lo que hoy está mal o falta: el bloque NL20 frente a NL100 (por defecto NL20 para NL2/NL10, declarado), «SB VS BB (Generalmente)» (tablas del SB que abre y recibe 3bet del BB), tablas vs cold 4bet, leyendas de ROL por tipo de rival, `LimpC xN` del SB, y la semántica de «CC vs 2.5x»/«Call3B 9.5bbs» (decide y documenta si incluyen tamaños menores; si la hoja no lo dice, muéstralo como supuesto).
- Pruebas: cada una de las 46 tablas tiene contexto completo; muestras por familia contrastadas con las imágenes; ninguna nota se cuenta como mano; las reglas de las notas se aplican a las manos correctas.
- Usa el contexto en: biblioteca preflop (mostrar contexto, tamaños y leyenda con su significado), rangos de llegada (`ranges.ts`, sustituir heurísticas), práctica preflop y análisis.

### Etapa B · Práctica realista y decisiones óptimas
- **Preflop**: preguntar la decisión de mesa (no ir / igualar / subir a X bb / 3bet a X / 4bet a X / all-in) con la mesa de 6, las posiciones, la secuencia con tamaños y el perfil del rival cuando la tabla dependa de él. La respuesta correcta sale del contexto de la tabla; si depende de un dato no fijado, se fija en el escenario. Sin EV inventado.
- **Postflop**: el usuario quiere árboles tipo **GTO Wizard** con 4–5 tamaños por calle. Con rangos reales eso **no cabe** en el WASM del móvil (ver ENGINE_COMPRESSION.md y las cifras de arriba). Diseña e implementa una arquitectura viable, por ejemplo:
  - **Biblioteca de soluciones precalculadas**: un script de Node (`scripts/precompute-solutions.mjs`) que, con más memoria (escritorio/servidor), resuelve plantillas de spots (SRP y botes de 3bet por pares de posiciones) sobre un conjunto representativo de flops con menús por calle tipo GTO Wizard (por ejemplo flop 33/75/125 % y all-in, turn y river 33/75/125/200 % y all-in, raises 2,5–3× y all-in, sin donk), guarda estrategias, EV y reach por nodo de forma compacta (gzip, solo nodos alcanzables con frecuencia relevante) y la app descarga paquetes bajo demanda con límite de almacenamiento y botón de borrado. Declara el flop exacto o isomorfo: nunca extrapoles un board a otro.
  - **Resolución en el dispositivo** solo para subjuegos que caben (turn/river con rangos ya condicionados desde la biblioteca, o rangos estrechos), con presupuesto de memoria visible y liberación al terminar.
  - El árbol debe admitir **tamaños por calle y por jugador** (el vendor tiene `flop_bet_sizes`, `turn_bet_sizes`, `river_bet_sizes`, `turn_donk_sizes`, `river_donk_sizes`, `add_allin_threshold`, `force_allin_threshold`, `merging_threshold`; `lib.rs` hoy pasa los mismos tamaños a todo). Expón un editor de árbol tipo «custom solution» con plantillas por tipo de bote y límite de raises (podando líneas con `remove_lines` si hace falta).
- **Precisión**: objetivo de convergencia por spot (NashConv/2 ≤ 0,3 % del bote o mejor), más iteraciones para nodos de práctica, y comprobación de que **todas las alternativas** tienen EV fiable (las acciones con frecuencia ~0 convergen peor: marca su incertidumbre o usa más iteraciones). Añade pruebas de regresión con juegos pequeños verificables (river de ganador conocido, juegos de juguete con solución analítica, comparación con una solución de referencia de muchas iteraciones).
- La práctica guarda la instantánea del spot y la solución exacta; el feedback compara con la mejor acción y la tolerancia numérica, sin llamar error a una acción indiferente.

### Etapa C · Solver con contexto completo de la mano
- La mesa del solver muestra **los 6 asientos**, posiciones, stacks, quién abrió/pagó/foldeó y con qué tamaños, y la historia hasta el nodo (preflop incluido). Los dos jugadores del árbol HU se identifican por posición (BTN, BB…), no como «OOP/IP» sin más.
- Los rangos de llegada salen del contexto preflop de la Etapa A según la secuencia real (o de la plantilla) y se condicionan por la línea postflop dentro del árbol. Muestra la procedencia de cada rango y permite editarlo.
- Reconstrucción de manos importadas «tipo GTO Wizard»: el usuario elige el menú de tamaños por calle (4–5), la línea real se traduce a ese menú (mapeo pseudo-armónico ya implementado en `menu.ts`) y se ven las decisiones óptimas en cada punto de la mano con todas sus variables (bote, stack efectivo, SPR, rake, bloqueadores, pot odds).
- Mantén las garantías: árbol y rango declarados, sensibilidad antes de calificar una acción histórica como error, 0 decisiones «validadas» hasta que existan rangos trazables y robustez.

### Etapa D · Página «Mi juego»: análisis y práctica dirigida
- Importa y usa los datos de Winamax del usuario (historial incluido; también futuros TXT/ZIP).
- Nueva página que categorice su juego: **fortalezas, debilidades y puntos de mejora frente a GTO**, cada uno con evidencia numérica, denominador, intervalo de confianza y nivel de certeza:
  - Preflop: adherencia de sus acciones reales a la tabla del contexto exacto (posición, secuencia, tamaño, rival) por spot; fugas (por ejemplo, demasiados calls fuera de rango en BB vs BTN).
  - Postflop: frecuencias por spot (c-bet, fold a c-bet, check-raise, WTSD/W$SD…) comparadas con **referencias calculadas** por el solver para esos spots (de la biblioteca), nunca con cifras inventadas; y decisiones históricas revisables como proxy con sensibilidad.
  - Separa resultado observado, frecuencia, diferencia descriptiva y EV validado. No sumes pérdidas solapadas. Muestras pequeñas → «poca evidencia».
- Desde cada debilidad, botón «Practicar esto»: genera escenarios realistas del mismo spot (mismas posiciones, tipo de bote, línea similar, textura del board de la misma clase) con los rangos del contexto, y registra el progreso por debilidad (repetición espaciada existente en `src/practice/srs.ts`).

### Etapa E · Lógica de mesa y apuestas
- Revisa y prueba: cálculo de bote y stacks en cada evento, apuesta frente a raise «a» (total de la calle), mínimo de raise, all-in corto que no reabre la acción, stack efectivo, side pots (marcarlos como no soportados por el motor HU), redondeo de tamaños a la ficha del stake (NL2 = 0,5 bb en céntimos), ciegas muertas, colocación de fichas en la mesa, orden de actuación preflop y postflop, botón y ciegas en mesas incompletas.
- Paleta de acciones estable y etiquetas en español del menú en toda la app.

## 4. Restricciones
- **Honestidad**: nada de EV inventado; toda cifra con su juego, rangos, árbol, rake, iteraciones y convergencia; distinguir «tabla de referencia», «solve condicionado» y «diagnóstico validado».
- **Privacidad**: el historial y las capturas no van a git ni a servicios de terceros; el sitio desplegado sigue siendo privado.
- **Móvil**: memoria del motor liberable, almacenamiento comprimido con límites y panel de borrado; nada debe llenar el almacenamiento del teléfono.
- **Licencia**: AGPL-3.0-or-later en el motor y la app; atribución visible a ZerosPoker en las tablas.
- **Diseño**: mantener el concepto «Lab» (laboratorio + tracker): sin degradados ni estética genérica de IA; accesibilidad WCAG 2.2 AA (axe 0 violaciones, matriz con teclado, objetivos táctiles); probar a 320, 390, 430 px y escritorio.

## 5. Criterios de aceptación
1. Cada una de las 46 tablas muestra su contexto completo y su leyenda con significado, y las notas internas funcionan como reglas; pruebas automáticas lo verifican.
2. La práctica preflop pregunta decisiones de mesa con tamaños; la postflop usa árboles de 4–5 tamaños por calle (biblioteca o subjuego que quepa) con precisión medida y mesa completa de 6.
3. El solver muestra los 6 asientos y la historia completa, y sus rangos salen del contexto con procedencia.
4. La página «Mi juego» lista fortalezas, debilidades y mejoras con evidencia y genera prácticas dirigidas.
5. `npm test`, `cargo test`, `npm run build`, `qa/flow.mjs` y `qa/practice.mjs` pasan; axe 0 violaciones; `docs/ESTADO_Y_TRASPASO.md` actualizado con hechos verificados y límites.
6. Entrega: commit en la rama de trabajo sin datos privados, y un nuevo ZIP de traspaso privado con `scripts/make-handoff.sh`.
