# Continuidad del proyecto

Leer `docs/ESTADO_Y_TRASPASO.md`, `docs/GTO_WIZARD_ESTUDIO_SOLVER.md`, `docs/gto-research.md` y `docs/rake-research.md` antes de editar estrategia o rake. El XLSX provisional está en `docs/source/zeros-preflop-100bb.xlsx`: conservar la atribución a ZerosPoker y auditar su transcripción con `scripts/extract-preflop.py`. Las leyendas impresas sobre las matrices son anotaciones, no manos ni folds. Sus colores son categorías cualitativas condicionadas, no frecuencias ni EV; no completar celdas superpuestas por conjetura. No presentar resultados observados como errores de EV. No etiquetar rangos supuestos como GTO de Winamax. Cada nuevo resultado debe indicar juego, rango, rake, tamaños, versión de motor y convergencia. Mantener separadas la política de equilibrio condicionada y una respuesta explotativa con node lock. Respetar la licencia AGPL de `vendor/postflop-solver`.

Para cambios: `npm test`, `npm run build` y una prueba del flujo modificado en navegador móvil. Actualizar `docs/ESTADO_Y_TRASPASO.md` con hechos verificados, limitaciones y siguiente paso. No subir el historial a un servicio de terceros ni exponer un sitio público.


## Privacidad y repositorio (desde el 27/11/2026)

El repositorio de GitHub es **público**. Nunca añadir a git el historial (`src/initial-data.*`), auditorías con IDs de mano (`docs/import-audit.json`, `docs/rake-audit.json`), `.openai/`, `../PokerLab_GTO.html` ni `qa/private/`. Las pruebas que necesitan el historial deben marcarse `skip` cuando falte.

## Modelo de spot

Toda pantalla de replayer, solver o práctica se construye con `src/spot/` (`StudySpot`, `snapshotAt`, `validateSpot`, `classifyDecision`). No mostrar información posterior al índice actual. Para el motor: `scenarioFromHistory` (solo decisiones `proxy`) y `spotFromRun`. Un cambio del motor exige `./scripts/build-engine.sh`, `cargo test` y actualizar `docs/engine-wasm.sha256` y `docs/ENGINE_COMPRESSION.md`.
