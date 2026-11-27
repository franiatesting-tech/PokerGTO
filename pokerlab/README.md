# PokerLab GTO

Para continuar el rediseño y el análisis con Claude, empezar por [`PROMPT_PARA_CLAUDE.md`](PROMPT_PARA_CLAUDE.md), [`docs/ESTADO_Y_TRASPASO.md`](docs/ESTADO_Y_TRASPASO.md) y [`docs/BIBLIOGRAFIA_Y_EVIDENCIA.md`](docs/BIBLIOGRAFIA_Y_EVIDENCIA.md).

Aplicación móvil instalable (PWA) para estudiar poker cash **fuera de la mesa**. React/TypeScript, biblioteca visual de 46 tablas preflop de ZerosPoker aportadas por el usuario, importación de historiales Winamax, replayer, análisis descriptivo y motor postflop heads-up DCFR en Rust/WebAssembly. Los cálculos se hacen en el navegador; se guardan en IndexedDB. La biblioteca **no es un solver preflop para Winamax** ni incluye frecuencias o EV de las tablas.

## Ejecutar

```bash
npm ci
npm run dev
```

Abrir la dirección local de Vite. Para generar la versión estática: `npm run build`; publicar el contenido de `dist/` sobre HTTPS y usar «Añadir a pantalla de inicio» en Android o iOS. `npm test` ejecuta las pruebas del parser y del motor didáctico de river. El proyecto no genera un APK ni una IPA.

El motor profesional está precompilado en `src/engine/` y `public/engine/`; sus fuentes están en `engine/` y `vendor/postflop-solver/`. Para modificarlo hay que recompilar Rust a wasm32 y regenerar los bindings con wasm-bindgen compatible. La distribución del motor y la aplicación enlazada está sujeta a **AGPL-3.0-or-later**; ver `vendor/postflop-solver/LICENSE`. Consultar `docs/ESTADO_Y_TRASPASO.md` y `docs/GTO_WIZARD_ESTUDIO_SOLVER.md` antes de afirmar cobertura GTO histórica o añadir recomendaciones. El extractor separa las leyendas del Excel de las manos del rango; las coordenadas tapadas quedan sin acción verificada.

Los datos de ejemplo iniciales proceden del historial del usuario y están anonimizados pero siguen siendo privados. **No están en este repositorio** (es público): `src/initial-data.ts` y `src/initial-data.json` están en `.gitignore`; sin ellos la app arranca vacía y permite importar TXT/ZIP propios. No compartir un despliegue o ZIP que los incluya con terceros.

## Revisión del 27/11/2026 · mesa de estudio (Claude)

- **Modelo único de spot y cronología** (`src/spot/`): mano importada, solve, tabla preflop y práctica comparten `StudySpot` con invariantes probadas sobre las 3.319 manos (sin fuga de cartas futuras).
- **Mesa de estudio compartida**: contexto y procedencia, mesa con asientos, tus cartas o «Elige una mano del rango», historia hasta aquí por calle y navegación «Anterior / Volver a la decisión / Siguiente».
- **Del replayer al solver**: una decisión heads-up postflop se traslada al motor con la línea histórica y tu acción añadidas al árbol, supuestos y diferencias explícitos, y prueba de sensibilidad antes de llamar «error» a nada.
- **Explicación trazable** (claim, evidencia, supuestos, confianza, contrafactual, fuente) derivada de EV, frecuencias, equity, pot odds y bloqueadores calculados.
- **Motor**: estimación de memoria previa, compresión de 16 bits (bug del vendor corregido) y rango rival por nodo. `scripts/build-engine.sh` recompila de forma reproducible.
- **Práctica** con instantánea del spot, repetición espaciada y progreso por concepto; **Manos** con cobertura (0/5.475 validadas) y oportunidades con k/n e IC.

Estado, evidencia y límites: [`docs/ESTADO_Y_TRASPASO.md`](docs/ESTADO_Y_TRASPASO.md). Wireframes: [`docs/WIREFRAMES.md`](docs/WIREFRAMES.md). Compresión: [`docs/ENGINE_COMPRESSION.md`](docs/ENGINE_COMPRESSION.md).

**Menú de decisiones**: no ir, pasar, igualar, 1/3, 2/3, bote, overbet 120 % y all-in (apuestas y raises); los tamaños históricos se traducen al menú. **Móvil**: `node scripts/build-mobile-artifact.mjs <salida.html>` genera una página única sin historial para probar en el teléfono.

Comandos: `npm ci && npm test && npm run build`; motor: `./scripts/build-engine.sh`; QA: `npx vite preview --port 4173` y `node qa/flow.mjs` (con `W=360|390|430|1280`).

## Revisión del 27 de noviembre de 2026

El solver permite editar rangos OOP/IP con matrices visuales, pesos y combos. Si un árbol supera 192 MiB prueba automáticamente árboles con menos tamaños y etiqueta los parámetros efectivamente resueltos; algunos flops siguen sin caber. El modo práctica permite elegir tabla preflop, solución postflop guardada, tema inspirado en resultados negativos o una pregunta aleatoria. El EV postflop pertenece al juego resuelto; la hoja preflop no contiene EV. Un board nuevo aleatorio se calcula antes de convertirlo en ejercicio. Ver `docs/ESTADO_Y_TRASPASO.md` para evidencia, límites y próximos pasos.
