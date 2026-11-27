# Referencia funcional de GTO Wizard y plan para PokerLab

**Investigación: 27 de noviembre de 2026.** Referencia de experiencia de estudio, no copia de código, diseño, datos ni soluciones comerciales. Las páginas de ayuda pueden describir funciones de épocas distintas; se indican enlaces verificables y se evita asumir paridad o actualidad de cada variante.

## Modelo de interacción

GTO Wizard organiza la consulta alrededor de un **selector de spot**, seguido de board, matriz de estrategia, información del bote/posiciones, acciones del rango y detalle de la mano. La documentación enumera vistas Strategy, Ranges, Breakdown y Reports, con cambios de métrica entre estrategia, EV, equity, EQR y pesos. [Study Mode](https://help.gtowizard.com/study-mode/).

En PokerLab, la solución de un árbol concreto debe explicarse siempre como **condicionada** a ambos rangos, rake, board, stack, bote y tamaños disponibles. Las tablas ZerosPoker facilitadas son orientación preflop cualitativa, no un solve GTO para Winamax.

| Área documentada | Opciones y posibilidades | PokerLab hoy | Siguiente implementación necesaria |
|---|---|---|---|
| Selector de spot | Formato, posiciones, secuencia, solución, stack, board; salto a acciones relevantes. | Biblioteca preflop por secuencia/perfil/posición; solver con board/rangos editables. | Selector de posición, tipo de bote y secuencia que prellene rangos **condicionados** con procedencia y marque si no existe solve válido. |
| Constructor de solución | Rangos OOP/IP, bote, stack, calle inicial, acciones, árboles fixed/dynamic/automatic, tamaños por jugador/calle, editor de nodos, guardados/etiquetas. | Dos rangos textuales ponderados, bote/stack, árbol de apuestas discretas, ejemplos flop/turn/river, precisión, saved runs. | Editor visual de rangos con pesos/combinaciones; plantillas de árboles por formato; estimación de memoria antes de calcular; editor local de tamaños por nodo con validación. **No** presentar selección automática de mejor tamaño hasta resolverla y compararla de verdad. |
| Strategy | Matriz con mezcla de acciones, mesa, frecuencias agregadas, mano y sus combos; alternancia de métrica. | Matriz 13×13 con colores de acción; ahora pestañas Acción/EV/Equity; acciones muestran frecuencia y EV; desglose por combo. | Infobox de posiciones, bote y SPR; selector de acción para filtrar matriz; EV-regret de una acción frente a mejor acción. |
| Ranges | Ambos rangos, buckets de equity, manos, draws, distribución y exportación. | Rangos de entrada textuales y visualización del jugador que actúa; export JSON de solución. | Dos matrices lado a lado, pesos por combo y reach por calle, exportación legible, filtros por mano/draw. |
| Breakdown | Composición por acción, tipo de mano y equity. | Tabla de acciones agregada. | Agregaciones por categorías de manos reales según board; mantener denominadores y pesos explícitos. |
| Reports | Informes agregados por texturas y runouts, sobre muchas soluciones. | No hay informes agregados. | Resolver/cargar lotes autorizados, muestrear boards, contabilizar cobertura; no extrapolar un único board a toda la población. |
| Compare EV / Nodes | Comparación de dos acciones o soluciones, codificación de diferencias EV, comparación tras node lock. | EV por acción y combo; node lock único de frecuencias uniformes para todo el nodo. | Comparación pareada y regret por combo, lado a lado con parámetros compatibles; node lock selectivo por combo/categoría y comparación antes/después. |
| Trainer | Spot/calle/mano completa, filtros de board/mano, decisiones cercanas, dificultad simple/agrupada/estándar, frecuencia/RNG y drills guardados. | Pregunta de un combo de un nodo resuelto, feedback de frecuencia y EV; historial de intentos. | Muestreo ponderado por reach, filtros de dificultad/delta EV, repetición espaciada, manos completas solo con rangos encadenados y cobertura validada. |
| Analyze | Revisión de historiales y filtrado de errores. | Importación/replayer, filtros básicos; **0/5.475** decisiones históricas con diagnóstico GTO validado. | Serializar estado real, reconstruir rangos de llegada, marcar cada diferencia respecto del escenario resuelto y solo entonces comparar EV. |

### Documentación primaria consultada

- [Study Mode](https://help.gtowizard.com/study-mode/): selector, matriz, infobox, Strategy/Ranges/Breakdown/Reports, EV comparison.
- [How To Build Custom Solutions](https://help.gtowizard.com/how-to-build-custom-solutions/): prefill, editor de rangos, sizing/árbol, resumen y guardado.
- [How To Use Nodelocking](https://help.gtowizard.com/how-to-use-nodelocking/): combo/categoría/frecuencia, parcial y comparación de nodos. Algunas frases introductorias antiguas dicen “coming soon”; usar las instrucciones detalladas de la misma página sin afirmar disponibilidad de cuentas.
- [How To Use the Trainer](https://help.gtowizard.com/how-to-use-the-trainer/): modos spot/calle/mano, filtros, RNG, dificultad y selección de manos.
- [Manage Training Drills](https://help.gtowizard.com/manage-training-drills/): guardado y organización de ejercicios.
- [Custom Solving FAQ](https://help.gtowizard.com/custom-solving-faq/): importación de rangos, historial de spots y entrenamiento desde una solución.

## Cambios realizados en esta revisión

1. **Estudio primero.** Si hay una solución guardada, el solver abre directamente en el resultado; una barra superior resume board, rake/mesa, bote, stack y que los rangos son supuestos. «Editar spot y rangos» muestra el constructor cuando hace falta.
2. **Inicio guiado.** Ejemplos explícitos de flop/turn/river que cambian board, bote y stack; el usuario puede editar todos los parámetros. No son reconstrucciones de su historial.
3. **Lectura de resultados.** Acciones en tarjetas con frecuencia y EV; matriz con vistas Acción, EV y Equity; detalle por combo y navegación del árbol. Los colores de EV/Equity son una escala relativa dentro de la solución actual, no un juicio universal.
4. **Preflop rápido.** Secuencia en pestañas, perfil cuando procede y posición/spot en un selector; la matriz aparece inmediatamente, con filtro visual por categoría.
5. **Leyendas del XLSX.** 139 textos superpuestos se guardan como `annotations`; no se incluyen como manos ni fold. Hay 106 casillas coloreadas sin mano legible y 1 color no clasificado, mostrados como coordenadas sin acción verificable. El usuario puede abrir las anotaciones originales con su celda; no se rellena contenido ausente.

## Orden de trabajo para Claude

**P0, fidelidad:** revisar cada familia del XLSX visualmente; las notas pueden cubrir más de una coordenada, y las celdas sin texto no deben convertirse automáticamente en folds ni en manos del rango. Crear una auditoría de overlays por coordenada y una vista de las imágenes originales si se necesita recuperar contexto. Luego construir el estado histórico exacto y los rangos de llegada. Validar rake y árbol contra muestras verificables antes de calificar errores.

**P1, ergonomía:** editor visual de rangos OOP/IP, selector de posiciones y secuencia, infobox de SPR/pot odds, comparación de EV por acción y filtros de matriz. Registrar fuente, fecha, stack y rake de cada preset.

**P2, profundidad:** selector de sizing por calle/jugador, node lock por combo y comparación de soluciones con parámetros alineados; informes por texturas solamente cuando haya un conjunto amplio de solves convergidos.

**P3, práctica:** drills etiquetados desde errores validados, muestreo por reach, cercanía EV y progreso espaciado. Evitar confundir frecuencia más alta con acción de EV máximo o un EV incremental con beneficio monetario esperado.

En todo momento, mostrar cobertura y límites del motor: HU postflop, árbol discreto, recursos móviles, rake calibrado por historial y ningún equilibrio preflop multijugador propio.

## Estado de implementación del 27/11/2026

Se añadió matriz visual editable de rangos por jugador con pesos y combos exactos, más fallback progresivo de tamaños de apuesta cuando el WASM supera 192 MiB. El resultado identifica el árbol efectivo. La compresión del vendor b-inary (`memory_usage().1`, `allocate_memory(true)`) es una opción técnica documentada pendiente de recompilación, validación cuantitativa y medición en móvil. No se ha implementado en el binario actual. Los flops amplios pueden seguir fuera de presupuesto. La práctica histórica agrupa pérdidas por contexto preflop o textura de board postflop; no evalúa todavía el EV de la acción histórica ni usa rangos condicionados por la línea observada. Ver `ESTADO_Y_TRASPASO.md`.


## Estado tras la revisión de Claude (27/11/2026)

- Selector/infobox: cabecera de contexto con procedencia, bote, para pagar, pot odds, stack efectivo, SPR y rake en replayer, solver y práctica.
- Strategy/Ranges/Breakdown: matriz accesible Acción/EV/Equity, combos de la clase, composición por acción con grupos calculados, distribución de equity de **ambos** rangos (el motor ya devuelve el rango rival por nodo).
- Compare EV: barras EV con origen común, acción tomada en la mano marcada en el árbol (añadida como línea), prueba de sensibilidad con tres variantes.
- Trainer: muestreo por reach, instantánea persistente, repetición espaciada y progreso por concepto. Sin drills desde errores validados (no hay errores validados).
- Analyze: cobertura por decisión (0 validadas / 1.510 proxy / 3.382 referencia / 583 no soportadas) y oportunidades con denominadores; los resultados observados se muestran aparte.
