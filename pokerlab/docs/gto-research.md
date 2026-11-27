# Investigación GTO y especificación de estudio

Actualizado: 27 de noviembre de 2026. Documento de investigación y diseño: **las propuestas de este documento no significan que cada función esté implementada**. Consultar el documento de seguimiento y las pruebas del proyecto para conocer el estado ejecutable.

## 1. Qué puede afirmar PokerLab

Una solución numérica es una respuesta al juego que se ha definido: rangos iniciales, board conocido, posiciones, stacks, pot, rake, acciones legales y tamaños disponibles. No demuestra por sí misma la estrategia GTO del historial real completo. Un solve postflop con rangos inventados, aunque converja, sigue condicionado a esos rangos.

Separar siempre:

| Estado | Etiqueta visible | Requisito |
|---|---|---|
| Solución numérica condicionada | «Solver · rangos asumidos» | Motor real, entrada completa, métricas de convergencia y rangos editables |
| Solución con rangos externos | «Solver · rangos importados» | Procedencia, permiso de uso, juego de origen y diferencias documentadas |
| Heurística pedagógica | «Concepto · pendiente de solver» | Explicación, sin EV o frecuencia inventados |
| Acción histórica | «Resultado observado» | Moneda, bb, oportunidad y muestra; no confundir con pérdida de EV |
| Respuesta a un rival fijado | «Explotación · hipótesis» | Qué comportamiento se ha fijado y sensibilidad de la conclusión |
| Spot fuera del motor | «Sin cobertura» | Indicar preflop, multiway, formato especial o árbol incompleto |

El motor heads-up no resuelve el equilibrio multiway. Una mano que empezó multiway puede estudiarse desde un nodo posterior heads-up, pero los rangos de entrada deben reflejar esa historia y seguirán siendo hipótesis si no se han resuelto las calles anteriores. El rake dependiente del terminal hace que el juego no sea de suma cero: no aplicar automáticamente garantías del caso sin rake. Conservar la métrica calculada por el motor y definirla. NashConv/2 es la mitad de la suma de las mejoras unilaterales posibles respecto de las utilidades actuales; no es una cota uniforme del error de cada combo.

## 2. Fuentes primarias revisadas y alcance real

No se han adquirido, descargado ni reproducido tablas privadas, vídeos de pago o modelos de terceros. Los textos del currículo propuesto son originales. No hay afiliación con los autores citados.

| Fuente | Hallazgo utilizable | Límite de transferencia |
|---|---|---|
| [ZerosPoker: Curso absoluto de juego postflop](https://zerospoker.com/curso/curso-absoluto-de-juego-postflop/) | El catálogo público organiza el estudio por posición, iniciativa, secuencia, SPR, board y sizing, combinando teoría y explotación. | Solo se revisó el catálogo público. No conocemos ni reproducimos sus rangos, soluciones ni contenido de pago. |
| [ZerosPoker: Escalando niveles cash #07 P1](https://zerospoker.com/video/escalando-niveles-con-zeros-en-cash-games-07-p1/) | Un comentario público de **ChusHansen**, 31/03/2025, describe cómo el rake alto desincentiva ciertos cold calls y menciona excepciones con recreacionales detrás. | Es opinión pedagógica cualitativa de ese autor, no una tabla calculada ni una cita de Zeros. El vídeo está restringido. |
| [GTO Wizard: Crush 3-Bet Pots OOP in Cash Games](https://blog.gtowizard.com/crush-3-bet-pots-oop-in-cash-games/) · 16/07/2024 | La SB sufre posición y riesgo de squeeze; la BB tiene mejor precio y puede cerrar acción. El rake y profundidad afectan la construcción. | Sus ejemplos incluyen NL500, 100bb y open BTN a 2,5bb. No utilizar sus porcentajes como objetivos para NL2/NL10 Winamax. |
| [GTO Wizard: Playing In Position Against Two Callers](https://blog.gtowizard.com/playing-in-position-against-two-callers/) · 09/03/2026 | En los ejemplos la c-bet multiway es más selectiva y suele reducir tamaño; importa qué caller tiene ventaja en cada board. | Estudio **8-max cEV, 100bb simétricos, 20 flops ponderados**, con árbol específico. No es cash 6-max con rake Winamax. No trasladar frecuencias. |
| [GTO Wizard: Customizable Raked Solutions](https://blog.gtowizard.com/customizable-raked-solutions-with-gto-wizard-ai/) · 28/12/2023 | El rake porcentual/cap modifica incentivos; la comparación también parte de rangos preflop dependientes del rake. | Cambiar rake postflop no transforma automáticamente un rango preflop ajeno en un rango equilibrado para Winamax. |
| [GTO Wizard: Principles of River Play](https://blog.gtowizard.com/principles-of-river-play/) · 21/02/2023 | Estudiar rangos de apuesta y de call, polarización, bloqueadores, posición y EV de check frente a bet. | No universalizar sus ejemplos ni considerar el check OOP como terminal. Una regla de equity simple puede fallar con raises/rake. |
| [GTO Wizard: How to Use Nodelocking](https://help.gtowizard.com/how-to-use-nodelocking/) | Distingue bloqueos de combos/frecuencias y la reoptimización de lo que queda libre. | Una respuesta a restricciones es condicional, no una estimación automática del rival real. Las limitaciones de su producto no son necesariamente las del motor local. |
| [GTO Wizard: Mathematical Misconceptions in Poker](https://blog.gtowizard.com/mathematical-misconceptions-in-poker/) · 14/07/2022 | Pot odds, MDF y ratio valor/farol tienen supuestos distintos. La equity bruta antes del river no es EV realizada. | No convertir MDF en obligación universal de defensa ni aplicar fórmulas de apuesta inicial a un raise sin reconstruir las contribuciones. |
| [GTO Wizard: Does Your Range Affect Your Strategy?](https://blog.gtowizard.com/does-your-range-affect-your-strategy/) · 23/06/2022 | Distingue acciones de EV inferior y desequilibrios de frecuencia entre acciones indiferentes. | Una desviación de frecuencia en una sola mano no demuestra pérdida de EV. Sus juegos didácticos sin rake no son un benchmark Winamax. |

Se localizó además el catálogo oficial [Simplifying Solvers, Run It Once](https://www.runitonce.com/courses/simplifying-solvers/), pero la apertura devolvió 403; no se utiliza aquí como prueba detallada ni se afirma haber revisado las clases de Phil Galfond. La excelencia de un jugador o una marca no sustituye la especificación y validación del modelo.

## 3. Rangos preflop: procedencia y construcción lícita

Orden recomendado para obtener rangos:

1. Solución propia de un motor preflop con número de jugadores, rake, stacks y tamaños adecuados; conservar configuración y precisión. Esto todavía requiere trabajo independiente del motor postflop.
2. Rangos del usuario o de un proveedor cuyo permiso permita este uso; conservar archivo original, autor, licencia, fecha, stakes, posiciones y tamaños. No extraer una biblioteca privada de capturas ni presentar matrices ajenas como propias.
3. Rangos originales de trabajo, visibles y editables, **rotulados como hipótesis**. Servirán para explorar sensibilidad, no para certificar un error preflop o un equilibrio real.

No generar pesos «GTO» por ranking de manos, porcentajes globales VPIP/PFR, una regla por posición o una recomendación de un artículo. Un VPIP 34% no determina cuáles son los combos, ni las frecuencias de cold call ante un opener concreto.

Guardar rangos a nivel de combo con peso entre 0 y 1; expandir pares/suited/offsuit, retirar cartas incompatibles con el board, comprobar soporte conjunto posible y normalizar al calcular probabilidades. Conservar los pesos relativos originales. La mano real de Hero se usa para consultar su combo y retirar incompatibilidades del cálculo correspondiente; no colapsar públicamente todo su rango a su mano observada al resolver un juego de información imperfecta.

Un rango de river no equivale al rango preflop sin filtrar. Si ya existe un solve anterior coherente, obtener el posterior de cada combo mediante su peso inicial por la probabilidad de la secuencia de acciones y la compatibilidad de cartas. Si la línea no está en el árbol o su reach es cero, no inventar ese posterior: ampliar/resolver o marcar hipótesis. No usar cartas futuras ni el showdown del rival para construir una decisión anterior; sí se pueden mostrar después como información histórica.

## 4. Protocolo reproducible para cada decisión

1. **Reconstruir el nodo.** Board visible hasta ese momento, jugadores activos, posiciones, pot antes de actuar, cantidad pendiente, stacks detrás, apuestas de la calle, size total frente a incremento, folds y all-ins. Los botes secundarios y promociones requieren soporte explícito.
2. **Fijar economía.** Perfil Winamax con fecha y ámbito, porcentaje/cap aplicables, tratamiento de no-flop-no-drop y contribuciones no igualadas. Separar dinero promocional/bonus del rake ordinario. Conservar el rake observado para auditoría; no usarlo como si fuese el rake de todos los terminales contrafactuales.
3. **Declarar rangos y árbol.** Origen de ambos rangos, acciones/sizes permitidos en cada calle y detalle del motor. Incluir la acción histórica exacta cuando sea legal. El tamaño vecino no demuestra el EV del tamaño real.
4. **Resolver.** Guardar configuración, hash/versiones, iteraciones, tiempo, criterio de parada y convergencia. Mostrar EV por acción y política media del combo. La frecuencia recomendada no reemplaza el gap de EV.
5. **Comparar.** En escenario s, pérdida de la acción a: `L_s(a) = max_b EV_s(b) - EV_s(a)`. Usar todas las acciones legales del árbol; si falta la real, no asignarle una pérdida numérica exacta.
6. **Repetir supuestos.** Evaluar rangos alternativos explícitos y un árbol con tamaños adicionales cuando sea viable. Registrar el intervalo entre escenarios y si cambia la acción preferida.
7. **Transformar en estudio.** Explicar el mecanismo, presentar acciones equivalentes como válidas y programar repaso con la configuración vinculada. No atribuir error por el resultado monetario o porque ganó una mano improbable.

Cada informe debería poder exportar: ID de mano/nodo, instantánea conocida, rango textual y pesos, escenario, rake, árbol, versión motor, convergencia, EVs, política, hora de cálculo, fuente/licencia y advertencias concretas. Una captura de frecuencias sin estos datos no permite reproducir el análisis.

### Sensibilidad original propuesta

Crear variantes explícitas «más valor», «base», «más faroles» multiplicando el peso de una categoría declarada por 0,5 / 1 / 1,5, retirando incompatibilidades y renormalizando. Son **experimentos**, no estimaciones de población Winamax. La clasificación valor/farol debe depender del nodo y de rangos de respuesta; una mano puede tener showdown value y también apostar como farol.

Mostrar por separado pérdida mínima/máxima entre escenarios, estabilidad de la acción preferida y error numérico estimado. La estabilidad de EV entre dos iteraciones es una comprobación empírica, no una cota matemática. La métrica global de convergencia tampoco certifica individualmente cada combo raro.

«Candidato robusto a corregir» exige que la acción real pierda valor material en todos los escenarios examinados, que el gap supere de forma convincente la incertidumbre numérica, y que no falten acciones o datos. Si cambia la conclusión, etiquetar «sensible al rango». Nunca presentar robustez sobre tres escenarios como garantía sobre todos los rivales posibles.

## 5. Estadística personal: separar señales y errores

El historial inicial contiene 3.319 manos. Esa cifra no es el tamaño de muestra de cada decisión: river frente a overbet puede tener muy pocas oportunidades. Contar y mostrar denominadores por filtro, sin prometer identificación perfecta.

| Filtro prioritario | Qué revisar | Lo que no demuestra |
|---|---|---|
| SB cold call frente a un open, sin callers previos | Precio, riesgo de squeeze, rango del opener, stack, alternativa 3bet | Que todos los calls de SB sean errores |
| BB frente a open, separado por posición y size | Precio y cierre de acción, realización de equity, rake, profundidad | Que deba copiar la estrategia de SB |
| Cold call a 3bet | Quién abrió/3beteó, posibles acciones detrás, rake y profundidad | Un benchmark de MTT no valida cash |
| C-bet flop HU frente a multiway | Rango/board, posición del caller, número activo al decidir | Que una frecuencia global alta sea EV perdido |
| River frente a apuesta ≥ pot | Odds netas, combos compatibles, bloqueadores y rango condicionado | Que una mano perdida fuera mal call |
| Grandes pozos con bonus | Mecánica del bonus y economía específica | Que ganancias del bonus validen la estrategia ordinaria |

Una c-bet exige una oportunidad definida: agresor preflop final, llega al flop, nadie ha apostado antes y puede apostar. Separar all-ins y multiway. Los porcentajes no se deben calcular sobre todas las manos.

Las pérdidas históricas desde SB/BB incluyen ciegas hundidas. Comparar correctamente con la alternativa fold desde el nodo; incluso esa diferencia histórica **no es** el contrafactual EV del solver. Evitar sumar pérdidas de decisiones solapadas de la misma mano como dinero que se habría ganado: mostrar métricas por decisión, y una atribución por mano claramente definida.

Sin un muestreo representativo de oportunidades y cartas ocultas, no estimar «la población no farolea» a partir solo de showdowns. Una frecuencia observada puede describir acciones; el contenido exacto de rangos necesita un modelo explícito y validación fuera de muestra.

## 6. Currículo original para práctica

| Módulo | Ejercicio | Verificación y límite |
|---|---|---|
| 1. Leer una decisión | Reconstruir pot, coste, stack y precio de call | Matemática exacta de contribuciones; no recomendación preflop |
| 2. Pot odds de river | Elegir call/fold ante rangos explícitos y rake configurado | Evaluación exacta condicionada; incluir empates |
| 3. Rangos y bloqueadores | Comparar dos combos ante el mismo rango de apuesta | Mostrar combos retirados y EV, sin regla universal de blocker |
| 4. Valor y tamaño | Elegir check/bet entre tamaños del árbol | Solver HU; mostrar qué manos pagan y por qué |
| 5. Mezclas | Aceptar acciones de EV equivalente y practicar frecuencias en conjunto | No penalizar una acción indiferente aislada |
| 6. SB frente a open | Construir una hipótesis 3bet/call/fold y explicar costes | Concepto hasta disponer de solver/rangos preflop válidos |
| 7. BB frente a open | Contrastar dos tamaños/posiciones manteniendo el resto | No introducir objetivos numéricos universales |
| 8. C-bet y textura | Separar HU y multiway; anticipar cambios de rango | HU resuelto si hay entradas; multiway concepto sin motor compatible |
| 9. Turn y SPR | Comparar planes con distinta profundidad y secuencias | Resolver continuidad; no usar equity bruta como EV |
| 10. Explotación controlada | Bloquear una hipótesis de rival y comparar con baseline | Solo si node locking está implementado; hipótesis visible |
| 11. Revisión personal | Repetir errores robustos con cartas/boards compatibles | Vincular a informe reproducible, sin filtrar por resultado |
| 12. Transferencia | Resolver casos nuevos del mismo concepto | Separar precisión de práctica de resultados monetarios |

Sesión sugerida: 5 decisiones de fundamentos, 5 de un patrón personal y 2 casos nuevos. La cola puede priorizar recurrencia, pérdida de EV **condicionada** y estabilidad de la conclusión. Mostrar si las manos se muestrean por reach o se equilibran artificialmente para practicar categorías; ese muestreo cambia qué significa la puntuación.

En una pregunta de mezcla, evaluar calidad inmediata mediante gap de EV. La fidelidad de frecuencias requiere muchas oportunidades comparables y una métrica agregada separada. El feedback debe incluir la razón de la acción, alternativas equivalentes, supuestos y una pregunta de transferencia; no solo una marca verde/roja.

## 7. Criterios de aceptación antes de anunciar «GTO real»

- Motor real ejecutado en el dispositivo o servicio declarado; no valores mock ni una política prefijada presentada como solve.
- Rangos, árbol y economía reproducibles y visibles; alcance heads-up/multiway/preflop explícito.
- Validación de evaluación de manos, empates, bloqueadores, apuestas y terminales con rake.
- Comprobaciones en juegos pequeños con solución independiente; resultados estables al mejorar precisión y ampliar tamaños pertinentes.
- Métrica de convergencia calculada, sin convertir iteraciones o tiempo en promesa de precisión.
- Estados de error, cancelación, memoria y tiempo; los móviles requieren límites y caché coherente de entradas.
- Revisión de una decisión solo con la información disponible en ese instante.
- Biblioteca de escenarios con permiso de uso o autoría propia; ninguna atribución falsa a Zeros u otros profesionales.
- Análisis fuera de mesa y práctica. No integración oculta ni automatización de decisiones durante juego real.

El objetivo defendible es un laboratorio de estudio serio que calcula y explica decisiones **dentro de supuestos auditables**, amplía cobertura gradualmente y convierte hallazgos sustentados en práctica. Identificar perfectamente todos los errores de 3.319 manos o resolver cada spot del póker completo no está justificado por este alcance.
