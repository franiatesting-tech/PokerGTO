# Fuentes para el rediseño y la estrategia de PokerLab

**Consulta: 27/11/2026.** Estas fuentes sirven para investigación y validación; no se incluyen sus soluciones comerciales ni su contenido completo. Separar lo que cada una prueba de lo que debe verificarse en el proyecto.

## Fuentes internas del paquete

| Fuente | Uso y precaución |
|---|---|
| `source/zeros-preflop-100bb.xlsx`, `../scripts/extract-preflop.py`, `../src/preflop-charts.json` | Tablas aportadas por el usuario, 46 matrices y coordenadas originales. 139 anotaciones son texto de leyenda, no manos. 106 casillas sin identificador legible y un color desconocido no tienen acción validada. Las tablas son cualitativas; perfiles como NL20 y NL50+ no equivalen automáticamente a Winamax NL2/NL10. |
| `rake-audit.json`, `rake-research.md`, `import-audit.json` | Modelo inferido de 3.319 manos Escape; identifica rake de la muestra, **no** acredita la tarifa oficial actual ni cap NL2. |
| `independent-lp-validation.json`, `solver-benchmarks.json` | Validación y benchmarks acotados. No certifican todos los nodos del motor avanzado con rake. |
| `ESTADO_Y_TRASPASO.md`, `GTO_WIZARD_ESTUDIO_SOLVER.md` | Estado verificable, límites y referencia funcional anterior. Leer antes de modificar el motor o afirmar diagnósticos históricos. |

## Investigación técnica y de producto, fuentes primarias

| Fuente | Aplicación verificable |
|---|---|
| [GTO Wizard, Study Mode](https://help.gtowizard.com/study-mode/) | Referencia funcional de navegación de nodos, matriz de estrategia, mano, vistas de rangos, EV/EQ/EQR, filtros y comparación. **Inspiración de interacción**, sin copiar diseño o datos. |
| [GTO Wizard, Trainer](https://help.gtowizard.com/how-to-use-the-trainer/) y [Practice Mode](https://blog.gtowizard.com/how-to-use-practice-mode-in-gto-wizard-to-improve-your-game/) | Configuración de drills, selección de spots y manos, y recorrido preflop a river; para PokerLab, cada ejercicio con EV necesita una solución propia válida. |
| [GTO Wizard, Analyzer & Reports](https://blog.gtowizard.com/redesigned_analyzer_and_upgraded_gto_reports/) | Filtros, análisis por familia y avisos por tamaño muestral. No autoriza trasladar las etiquetas «error» a resultados negativos sin resolver las decisiones. |
| [GTO Wizard, Train Like a Pro](https://blog.gtowizard.com/train-like-a-pro/) y [Fixing a Leak](https://blog.gtowizard.com/fixing-a-poker-leak-part-1-spotting-and-correcting-errors/) | Separar EV por error, frecuencia del spot, muestra y recurrencia. Son métricas útiles solo cuando el EV y la exposición están bien definidos. |
| [GTO Wizard, How Solvers Work](https://blog.gtowizard.com/how-solvers-work/) | Variables de entrada del solver, árbol de apuestas y consecuencias de abstraer sizes. Un árbol reducido resuelve otro juego. |
| [GTO Wizard, Equity/EV](https://blog.gtowizard.com/what-is-equity-in-poker/), [Equity Realization](https://blog.gtowizard.com/equity-realization/), [Blockers](https://blog.gtowizard.com/understanding-blockers-in-poker/) y [Turn Textures](https://blog.gtowizard.com/how-to-analyze-turn-textures-in-poker/) | Vocabulario y preguntas cuantificables para explicar un spot: distribución de rangos, nuts, EQR, pot odds y removal. Verificar en el solve concreto antes de afirmar mecanismos causales. |
| [GTO Wizard, Range Builder](https://blog.gtowizard.com/how-to-use-range-builder-in-gto-wizard-to-improve-your-game/) | Ejercicios de estrategia completa por clase y respuesta global, con comparación a una solución definida; las tablas aportadas no son esa solución. |
| [b-inary/postflop-solver](https://github.com/b-inary/postflop-solver), [API PostFlopGame](https://b-inary.github.io/postflop_solver/postflop_solver/struct.PostFlopGame.html) y [ejemplo oficial](https://github.com/b-inary/postflop-solver/blob/main/examples/basic.rs) | Motor open source que ya se distribuye en este proyecto, AGPL-3.0-or-later. La documentación expone estimaciones comprimida/sin comprimir y `allocate_memory(true)`. Repositorio marcado «Development suspended» al consultarlo: fijar commit, probar cambios y licencia. |
| [Tammelin et al., Solving Heads-Up Limit Texas Hold'em, IJCAI 2015](https://ijcai.org/proceedings/2015/97) | CFR+ y exploitabilidad en **heads-up limit**. No demuestra que una mano cash no-limit con rake particular esté resuelta por PokerLab. |
| [Moravčík et al., DeepStack, 2017](https://arxiv.org/abs/1701.01724) y [Brown & Sandholm, Safe and Nested Subgame Solving, 2017](https://arxiv.org/abs/1705.02955) | Resolver subgames exige manejar información oculta, valores/rangos previos y acciones fuera de abstracción; no basta con board + dos rangos arbitrarios para diagnosticar una mano histórica. |
| [Brown & Sandholm, Pluribus, Science 2019](https://www.science.org/doi/10.1126/science.aay2400) | Evidencia de investigación multijugador; no extender las garantías o métricas HU a mesas de 6 jugadores. |
| [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/) y [WAI-ARIA APG grid](https://www.w3.org/WAI/ARIA/apg/patterns/grid/) | Contraste, teclado, foco, tamaños táctiles y navegación accesible de matrices densas. Un `role=grid` sin gestión real del foco y flechas no resuelve la accesibilidad. |

## Preguntas abiertas para investigar antes de atribuir EV a una mano

1. ¿Existe una fuente oficial vigente de rake de Winamax España para Escape por stake, número de jugadores, promociones y fecha? Comparar cada regla con muestras y documentar discrepancias; no inferir una tarifa contractual de una auditoría histórica.
2. ¿Cómo se obtiene el rango de llegada a cada calle tras las acciones observadas sin filtrar cartas futuras, con rake y sizes exactos? Documentar procedencia, cobertura y sensibilidad.
3. ¿Cuánto cambia cada EV al variar ranges, sizes, promociones y convergencia? Rechazar la etiqueta «error» si la decisión histórica no existe en el árbol o si la conclusión no es robusta.
4. ¿Qué ahorra realmente la compresión en el WASM y cuánto cuesta en precisión/tiempo en Android/iOS? Comparar contra un solve de referencia y fijar presupuesto seguro por dispositivo.

**Regla editorial:** cada explicación numérica que llegue al usuario debe incluir el spot, el origen de los rangos, árbol/rake, unidades, métrica y limitación. Toda inferencia estratégica debe estar respaldada por ese cálculo; la bibliografía contextualiza, pero no sustituye la prueba local.
