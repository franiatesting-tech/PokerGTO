# Design Critique: PokerLab móvil (antes del rediseño, 27/11/2026)

Hecha con la skill `design:design-critique` sobre capturas a 390 px de Inicio, Manos, Preflop, Solver y Práctica. Etapa: refinamiento para empezar a probar en el móvil.

### Overall Impression
Los datos son sólidos y honestos, pero la primera pantalla de cada sección se gasta en titulares de marketing («Tu juego, bajo la lupa») y la información útil queda bajo el pliegue. Mayor oportunidad: un *app shell* móvil compacto y pantallas «datos primero».

### Usability
| Finding | Severity | Recommendation |
|---|---|---|
| Barra inferior con 6 pestañas y etiquetas de 9 px | 🔴 Critical | 5 pestañas (Inicio, Manos, Solver, Práctica, Preflop) con etiquetas ≥ 11 px; «Más» pasa al botón de perfil de la barra superior. |
| En Solver y Práctica la decisión queda tras mesa + historia (mucho scroll) | 🔴 Critical | En móvil: contexto → mesa → **decisión** → historia; navegación rápida por secciones fija bajo la cabecera. |
| Titulares de 34 px + descripción en cada página | 🟡 Moderate | Título compacto de 22 px; descripción solo en escritorio. |
| Inicio sin «siguiente paso» concreto | 🟡 Moderate | Tarjetas de KPI + continuar último solve / repasos pendientes / manos para revisar. |
| Métricas del spot en rejilla de 7 tarjetas (alto) | 🟡 Moderate | Fila compacta desplazable en horizontal con las 4 clave visibles. |
| Elementos antiguos y nuevos con estilos distintos | 🟢 Minor | Un único sistema de tokens para paneles, chips, botones y campos. |

### Visual Hierarchy
- **What draws the eye first**: el titular y la ilustración; deberían ser el resultado/decisión.
- **Reading flow**: titular → tarjetas de ruta → filtros → datos. Invertir: datos → acciones → contexto.
- **Emphasis**: el verde lima compite en demasiados elementos (badges, botones, iconos). Reservarlo para la acción principal.

### Consistency
| Element | Issue | Recommendation |
|---|---|---|
| Color | Verde fieltro + lima + menta + coral de la primera versión conviven con los tokens nuevos | Paleta única: tinta azul-grafito, acento verde-esmeralda, secundario violeta, estados semánticos |
| Radios y bordes | 5–18 px y bordes en casi todo | Radio 14–18 px, bordes sutiles, profundidad con sombra/superficie |
| Tipografía | Tamaños dispersos (8–34 px) | Escala 11/13/15/17/22/28 con números tabulares |

### Accessibility
- **Color contrast**: texto principal y paleta de acciones AA (probado); etiquetas de 8–9 px de la barra inferior insuficientes.
- **Touch targets**: botones ≥ 44 px salvo chips de la cronología (36 px, aceptable ≥ 24 px WCAG 2.2).
- **Text readability**: textos de 10–11 px en bloques largos → subir a 13 px en móvil.

### What Works Well
- La biblioteca preflop muestra la matriz inmediatamente y la barra fija de la mano seleccionada.
- La mesa de estudio y la cronología comunican el spot sin ambigüedad.

### Priority Recommendations
1. **App shell móvil** — barra superior translúcida fija con título de sección, barra inferior de 5 pestañas con píldora activa, respeto de *safe areas*.
2. **Sistema visual unificado** — nuevos tokens aplicados también a los componentes antiguos (paneles, KPIs, botones, campos, badges).
3. **Datos primero** — Inicio como panel de control; Solver/Práctica con la decisión justo después de la mesa y navegación por secciones.

**Aplicado en esta revisión**: ver `src/theme.css`, `src/main.tsx` (shell, Inicio), `src/spot/ui/SpotStudio.tsx` (orden decisión-primero, métricas compactas) y `docs/ESTADO_Y_TRASPASO.md`.
