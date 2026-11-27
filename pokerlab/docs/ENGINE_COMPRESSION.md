# Compresión de memoria del motor · evaluación (27/11/2026)

El vendor b-inary ofrece almacenamiento comprimido (`allocate_memory(true)`: estrategias, regrets y valores contrafactuales en 16 bits con una escala por bloque). Esta revisión lo expone en PokerLab (`compress` en la entrada del motor, `estimate()` para conocer la memoria **antes** de reservarla) y lo evalúa contra el modo normal de 32 bits.

## 1. Bug corregido en el vendor

`vendor/postflop-solver/src/utility.rs` (`encode_signed_slice`, `encode_unsigned_slice`) calculaba `encoder = i16::MAX / scale` y convertía con `to_int_unchecked`. Con escalas diminutas (medido: `scale = 5,55e-35` en un turn con rake tras ~110 iteraciones) `encoder` desborda a infinito y el producto es NaN/∞: **comportamiento indefinido**. En x86 la conversión devuelve basura sin avisar; en WebAssembly lanza `RuntimeError: float unrepresentable in integer range` y el cálculo se interrumpe (reproducido a las iteraciones 99 y 112 de dos árboles).

Corrección: si la escala no es finita o el codificador desborda, el bloque se codifica como cero (sus valores son ≈1e-35 fichas, numéricamente nulos) y la conversión usa `as` saturante, que está bien definida. Comprobado con:

- `cargo test --release` del vendor sin features por defecto: **37 pasan, 4 ignoradas**.
- `engine/src/lib.rs` · `compressed_turn_long_run_stays_finite`: 300 iteraciones comprimidas, todos los EV finitos.
- El mismo árbol que fallaba en WASM termina 300 iteraciones (NashConv 0,0088 bb comprimido frente a 0,0203 bb normal).

## 2. Equivalencia normal / comprimido

Prueba nativa (`compression_matches_uncompressed_within_tolerance`, turn Ks3s9d3c, 1.000 iteraciones): ΔEV máximo por combo en la raíz **0,0046 bb**, Δfrecuencia máxima **0,18 %**, explotabilidad 0,0004 frente a 0,0020 bb. Tolerancias de la prueba: ΔEV < 1 % del bote inicial, Δfrecuencia < 5 %.

Benchmark con el WASM real en Node (`scripts/engine-bench.mjs` → `docs/engine-benchmarks.json`, hash del WASM en `docs/engine-wasm.sha256`), raíz del árbol, 23 combos OOP / 22 IP, rake 10 %:

| Caso | Iter. | Memoria normal → comprimida | Tiempo normal → comprimido | NashConv/2 (% bote) normal / comp. | ΔEV máx. acciones jugadas (≥5 %) | ΔEV máx. cualquier acción | Δfrecuencia máx. |
|---|---|---|---|---|---|---|---|
| Flop Ks3s9d · 33 % sin raise | 200 | 25,1 → 15,6 MB | 9,7 → 14,3 s | 0,024 / 0,022 | 0,0015 bb | 0,022 bb | 0,01 % |
| Flop Ks3s9d · 33 % + all-in, raise 2,5x | 200 | 573,1 → 353,1 MB | 219 → 305 s | 0,237 / 0,221 | 0,021 bb | 0,153 bb | 1,0 % |
| Turn Ks3s9d3c · 50 %/all-in, raise 2,5x | 300 | 1,8 → 1,1 MB | 0,9 → 1,4 s | 0,073 / 0,031 | 0,042 bb | 0,402 bb | 0,07 % |

Lectura:

- La compresión ahorra **≈38 %** de memoria (no 50 %: hay memoria auxiliar sin comprimir) y cuesta **≈40–55 %** más de tiempo en un solo hilo.
- En las acciones que la estrategia juega de verdad las diferencias son pequeñas (≤ 0,042 bb; ≤ 0,3 % del bote). Las diferencias grandes aparecen en el EV de acciones con frecuencia ≈0: ese valor converge más despacio en ambos modos y no debe usarse como evidencia fuerte. La explicación trazable ya baja la confianza cuando la acción de mayor EV apenas se juega o la ruta incluye acciones casi ausentes del equilibrio.
- Estimación del árbol de flop solicitado en el traspaso (Ks3s9d, 33 %/75 %/all-in, raise 2,5x): **1.776,3 MB normal / 1.092,7 MB comprimido** → sigue sin caber en 192 MB. Con un tamaño + all-in: 573,1 / 353,1 MB; con un tamaño + raise: 463,1 / 285,2 MB; una apuesta sin raise: 25,1 / 15,6 MB. La compresión sola no rescata ese flop dentro de 192 MB; ayuda en árboles cercanos al límite (entre ~192 y ~310 MB sin comprimir).

## 3. Uso en la app

Orden de planes (`src/solve-plan.js`): árbol solicitado → **mismo árbol comprimido** → árboles con menos tamaños (y su versión comprimida). La UI muestra la estimación de ambos modos antes de calcular, indica qué plan se resolverá y distingue «comprimido (mismo árbol)» de «simplificado (otro juego, otros EV)». La compresión puede desactivarse en el editor.

## 4. Pendiente

- Medir memoria y tiempo reales en Android e iPhone (el worker reserva la memoria del árbol más el módulo WASM; iOS puede limitar antes de 192 MB).
- Repetir la equivalencia con más iteraciones y en flops amplios; registrar la deriva por calle.
- Valorar un presupuesto configurable por dispositivo (`memoryLimitMb` ya existe en el motor; la UI usa 192).
