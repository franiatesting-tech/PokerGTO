# Encargo para Claude: PokerLab GTO móvil

Quiero que continúes **implementando** PokerLab, una PWA privada de estudio de cash Winamax en español. Tienes el repositorio completo en esta carpeta. Trabaja sobre él, ejecuta las pruebas, comprueba la interfaz en móvil y deja una versión usable. No te limites a entregar sugerencias o maquetas. El objetivo es una experiencia profesional, visual e intuitiva que me ayude a comprender las decisiones y estudiar errores **demostrados por cálculos válidos**, con explicaciones GTO rigurosas.

## 0. Toma de contacto obligatoria

1. Lee `README.md`, `docs/ESTADO_Y_TRASPASO.md`, `docs/GTO_WIZARD_ESTUDIO_SOLVER.md` y `docs/BIBLIOGRAFIA_Y_EVIDENCIA.md`. Inspecciona `src/main.tsx`, `src/pro.tsx`, `src/pro.worker.ts`, `src/preflop.tsx`, `src/range-editor.tsx`, `src/parser.js`, `engine/src/lib.rs` y las pruebas.
2. Ejecuta `npm ci && npm test && npm run build`. Preserva datos, identidad y permisos privados del sitio existente. No hagas público el historial ni el despliegue.
3. Identifica el estado real de cada función, los datos existentes y qué falta. Distingue entre lo implementado, un prototipo, una hipótesis y una función pendiente. Mantén un plan breve y avanza de forma autónoma hasta entregar cambios verificables.
4. Usa GTO Wizard como **referencia de patrones de estudio y claridad**, no copies su marca, diseño, código, imágenes, gráficos de pago ni soluciones privadas. Usa el XLSX facilitado como referencia provisional con atribución; no lo llames equilibrio calculado para Winamax.

## 1. Resultado de producto que quiero ver

En toda pantalla de **solver, práctica y replayer** debo poder responder en segundos:

- **¿Qué spot es?** Calle, formato/stake, jugadores y posiciones, héroe OOP/IP, BTN/blinds, tipo de bote, stacks efectivos en bb, bote actual, SPR, apuesta pendiente, rake y si el escenario es una mano importada, un supuesto manual o una solución guardada.
- **¿Qué cartas tengo?** Mis dos cartas concretas cuando sean conocidas, board visible **solo hasta el punto actual**, mano/clase correspondiente, bloqueadores relevantes y qué información es desconocida. Si el solver trata un rango sin combo seleccionado, indicar «Elige una mano del rango»; no inventar dos cartas. Si la práctica preflop pregunta por A3s, asignar de forma válida un combo concreto o indicar sin ambigüedad que A3s es una clase, no dos cartas específicas.
- **¿Cómo llegué aquí?** Una cronología legible desde blinds/preflop hasta la decisión actual, por calle, con actor/posición, fold/call/check/bet/raise, tamaño incremental y total de raise, bote antes y después, stack restante, board revelado y jugador que actúa. Resaltar la decisión actual y permitir retroceder a cada paso. No mostrar cartas futuras. Si el spot manual empieza en flop sin preflop reconstruido, mostrar «Secuencia anterior no especificada» y permitir completarla; no fabricar una línea preflop.
- **¿Qué puedo hacer y por qué?** Acciones legales y tamaños claramente nombrados, pot odds/call requerido cuando proceda, EV por acción condicionado al árbol y a la estrategia rival, frecuencia, equity, incertidumbre/convergencia y explicación apoyada en números. Comparar opción elegida, mejor EV estimado y alternativas cercanas; una acción de frecuencia baja no equivale por sí sola a error.

Diseña un concepto visual coherente de **mesa de estudio**: mesa/cartas y asientos como ancla central, «historia hasta aquí» como eje de navegación, capas de rangos/EV/explicación progresivas. En móvil, la decisión ocupa el primer plano; el detalle avanzado está accesible sin sobrecargar. Evita una pantalla de texto largo y tarjetas genéricas. Haz wireframes antes de cambiar los componentes y luego implementa el diseño con estados reales, vacíos, carga, error y resultados. Los gráficos deben responder preguntas precisas, tener unidades y denominadores.

## 2. Modelo de spot y cronología único

Crea un modelo tipado, serializable y versionado (por ejemplo `StudySpot`, `ActionEvent`, `DecisionSnapshot`, `Provenance`), compartido por historial, solver y práctica:

- `source`: hand-history / manual / tabla preflop / solve / generado; identificadores y fecha de extracción.
- Asientos, héroe, rival(es), stacks iniciales y efectivos, moneda/bb, blinds, rake/promoción, contribuciones, manos privadas conocidas y board por calle.
- Eventos ordenados con `street`, `actor`, `action`, `amountAdded`, `raiseTo`, `potBefore`, `potAfter`, `stackBefore/After`, `boardVisible`, `legalActions`; señalar faltantes y derivaciones.
- Snapshot en cada nodo y un enlace reversible a la fuente. En el solver, mapear la ruta numérica a acciones/turn/river **semánticos**, conservando el árbol efectivamente resuelto. En práctica, guardar el snapshot y la solución exacta que origina la pregunta para que «Ver solución» funcione después de cerrar/reabrir.
- Validar invariantes: una carta no se repite, bote y contribuciones cuadran, apuestas y raises son legales, los stacks no son negativos, no se ven cartas futuras, el héroe existe cuando se muestran sus cartas. Historias multiway, side pots y líneas fuera del árbol deben quedar identificadas como no soportadas por el motor HU.

Prioriza la reconstrucción **fiel** de la mano importada. Si faltan rangos/acciones para transformar el historial en un solve, presenta la divergencia exacta y solicita o permite construir supuestos; no lo disfraces como el análisis GTO de esa mano. La selección de textura similar en la práctica debe mostrarse como analogía, nunca como equivalencia de la línea histórica.

## 3. Sistema visual e interacción

- Define tokens de color, tipografía, espacio, superficies, iconos, estados y tema de cuatro palos; prototipa pantallas clave a 360, 390 y 430 px, y escritorio. Revisa el flujo con una mano importada, un flop resuelto y una pregunta respondida.
- Usa color + texto/icono para distinguir mi respuesta, mejor EV, acción mezclada, error de entrada y resultado incierto. La paleta de acciones debe ser estable en matriz, timeline y botones. Contraste WCAG 2.2 AA, foco visible, navegación por teclado, lectores de pantalla, etiquetas de palos y cartas, zoom 200 %, movimiento reducido y objetivos táctiles cómodos. Para una matriz 13×13, aplica el patrón accesible de grid con flechas o una alternativa equivalente, sin 169 tabulaciones consecutivas.
- Muestra vista compacta y detalle expandible: contexto arriba; mesa y carta del héroe; acción actual; opciones; feedback. Timeline horizontal/vertical por calle con acceso a detalle; botones «Anterior», «Siguiente», «Volver a la decisión». Guardar contexto al alternar matrices y tabs.
- Visualizaciones útiles: 13×13 por acción/frecuencia/EV/equity, distribución ponderada de equity entre rangos, composición de valor/bluff/draw **calculada de verdad**, barras EV con origen común y bb, mapa de pérdidas por familias con tamaño de muestra, filtros de posición/calle/board/stack y cobertura. Ningún gráfico inferirá una población completa desde un solo board.
- La interfaz debe mostrar errores de entrada cerca del control, progreso de cálculo y presupuesto de memoria antes de resolver si es factible. Si simplifica apuestas, explicar qué se retiró, conservar entrada original y ofrecer comparar escenarios; nunca presentar el resultado adaptado como idéntico al solicitado.

## 4. Explicaciones GTO y análisis profundo

Diseña una **explicación trazable**, con campos `claim`, `evidence`, `assumptions`, `confidence`, `counterfactual` y `source`, derivada del estado y números del motor; el texto en español debe ser claro y particular de ese spot. Investiga la bibliografía adjunta y prueba matemáticamente lo que afirmes:

1. Distingue EV, equity de showdown, realización, frecuencia, pot odds, MDF heurística, bloqueadores, ventaja de rango/nuts, protección, valor, bluff, rake, posición y SPR. Esos mecanismos explican una acción **solo si hay métricas o contrafactuales que lo apoyen**. No usar frases genéricas como «apuesta para proteger» sin verificar el rango rival y la respuesta.
2. Para cada decisión, compara `EV(action)` de **ese combo en ese nodo** contra mejor acción del árbol. Explica unidades, coste hundido, rival supuesto, rangos condicionados, sizes y calidad de convergencia. La mayor frecuencia y el mayor EV pueden diferir, especialmente cerca de indiferencia numérica; configura tolerancias basadas en error de cálculo/sensibilidad, no en colores arbitrarios.
3. Calcula clases de mano/draw, efectos de bloqueo y rango/nuts desde combos válidos con board y pesos, no desde etiquetas memorizadas. Ofrece una visualización «si el rival cambia su frecuencia» solo mediante node lock o una simulación identificada como hipótesis. Nunca atribuyas una tendencia poblacional con pocas muestras.
4. Repite solves con rangos/tamaños razonablemente perturbados cuando se pretenda llamar «error» a una acción histórica. Muestra sensibilidad, intervalo y si la acción histórica falta del árbol. Avisa si el límite de memoria forzó una abstracción diferente.
5. En analítica del historial separa **resultados observados** (pérdida, netbb), **oportunidades y frecuencias** (numerador/denominador), **diferencias descriptivas** y **EV validado**. Normaliza por exposición, stake, promociones, posición y tipo de spot; muestra tamaño muestral e incertidumbre. Priorización de estudio: frecuencia del spot × pérdida de EV estimada **solo donde esté validada**. No sumar pérdidas de decisiones solapadas de una misma mano como si fueran dinero recuperable.
6. El tablero de errores debe etiquetar cobertura: resuelto con estado/rangos fiables, proxy/similar, insuficiente o no soportado. Hoy hay **0 de 5.475 decisiones históricas** con diagnóstico GTO completo; no conviertas automáticamente las manos perdedoras en «errores». Implementa filtros y drills desde errores validados según vayas ampliando cobertura.

## 5. Preflop y práctica

- Fuente original: `docs/source/zeros-preflop-100bb.xlsx`. La extracción `scripts/extract-preflop.py` produce `src/preflop-charts.json` con **46 matrices**. Hay **139 anotaciones** dentro de matrices, separadas de las manos; **106 casillas coloreadas sin identificador** y un color no clasificado. No infieras esas manos ni trates las leyendas como casillas dudosas. Conserva coordenada, etiqueta literal, perfil, secuencia y atribución. Las categorías son cualitativas, sin frecuencias ni EV preflop y no calibradas para NL2/NL10 Winamax.
- Simplifica la consulta preflop a pocas pulsaciones: posición, acción previa, rival, sizing y perfil; muestra la matriz inmediatamente, mano destacada, leyenda clara y notas disponibles. No colapses «BB vs SB» y «BB vs BTN». Añade ruta desde tabla al solver solo como hipótesis visible.
- Elige práctica: (a) temas inspirados en historial, (b) secuencia/posición/board/tipo escogidos, (c) aleatorio entre **spots realmente resueltos**. Un board nuevo debe resolverse antes de pedir una respuesta con EV. Preflop responde según la hoja sin inventar EV. Postflop elige combos legales ponderados por reach y reproduce la cronología hasta el nodo. Explica acierto, error, EV, frecuencia y por qué con datos del solve; ofrece siguientes ejemplos enfocados, repetición espaciada y progreso por concepto.
- Distingue `tabla de referencia`, `solve condicionado` y `diagnóstico histórico validado` con señales visuales persistentes.

## 6. Solver, rigor y rendimiento

El motor actual es b-inary postflop-solver modificado, HU postflop, Rust/WASM AGPL; `engine/src/lib.rs` limita 192 MiB **sin compresión**, y `src/solve-plan.js` reduce tamaños si excede ese presupuesto. Un flop de ejemplo pidió 1.776,3 MB y se resolvió con una apuesta sin raises en ~25,1 MB, NashConv/2 0,079 % del bote después de 120 iteraciones. No es un solve del árbol original.

Investiga y, si el entorno permite compilar, evalúa `memory_usage().1` y `allocate_memory(true)` del vendor con pruebas de equivalencia de EV/frecuencia/convergencia frente al modo sin compresión y perfiles de memoria reales en móvil; si no, documenta el bloqueo y continúa con UI y análisis. No cambies solver, rake ni bins sin pruebas independientes. Revisa licencia AGPL y atribución. No prometas preflop multijugador o postflop multiway usando un motor HU. El rake está calibrado a 3.319 manos Escape del historial; **la tarifa oficial vigente y el cap NL2 siguen sin verificarse**.

## 7. Orden de entrega y criterios verificables

Trabaja en etapas completas y actualiza el documento de estado tras cada una:

1. **Contexto del spot:** modelo tipado, cronología exacta, cartas/asientos/bote/stack y distinción de origen; vista responsive compartida para replayer, solver y práctica. Es la prioridad más alta.
2. **Diseño y accesibilidad:** prototipos, sistema visual implementado, estados, matriz accesible y QA a 360/390/430 px, teclado y lector de pantalla en un dispositivo real si está disponible.
3. **Explicaciones y visualizaciones:** cálculos, evidencia y contrafactuales comprobados con pruebas representativas; cobertura y filtros descriptivos honestos.
4. **Práctica y análisis histórico:** selector, ejercicios y progreso; pipeline GTO histórico solo cuando la validación de rangos/árbol/rake lo permita.
5. **Rendimiento y motor:** memoria, compresión si es viable, benchmarks, bundle y robustez de persistencia.

Aceptaré la entrega cuando pueda abrir una mano importada, ver **mis cartas, posiciones y toda la secuencia hasta una decisión** sin fuga del futuro; saltar a un solver que enumere supuestos; moverme a un nodo y entender cada acción con bote/stack/EV; practicar ese mismo nodo y recibir feedback verificable; volver al solve y al replayer sin perder el contexto. También deben funcionar un spot manual de flop sin historia inventada, una respuesta preflop sin EV ficticio y un árbol simplificado por memoria con parámetros claramente expuestos.

Ejecuta pruebas significativas (invariantes del replay, ruta semántica, bloqueadores, EV y persistencia), `npm test`, `npm run build`, QA visual y una solución real con el WASM. Documenta resultados y límites. Conserva un ZIP de traspaso con fuentes, XLSX, pruebas, bibliografía, prompt y `docs/ESTADO_Y_TRASPASO.md` actualizado. La app es de estudio **fuera de la mesa** y los datos personales siguen privados.
