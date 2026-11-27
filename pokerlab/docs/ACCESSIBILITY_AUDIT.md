## Accessibility Audit: PokerLab móvil
**Standard:** WCAG 2.1 AA (+ 2.2 AA objetivo táctil) | **Date:** 27/11/2026 | Skill `design:accessibility-review` + axe-core 4.10.3 en Chromium

### Summary
**Issues found:** 3 (axe) | **Critical:** 0 | **Major:** 3 (corregidos) | **Minor:** 2 (pendientes)

Pantallas auditadas a 390 px con la app real y el historial privado: Inicio, Manos, Preflop, Solver, Práctica y Replayer. Tras las correcciones: **0 violaciones axe** en las seis.

### Findings

#### Perceivable
| # | Issue | WCAG Criterion | Severity | Recommendation |
|---|-------|---------------|----------|----------------|
| 1 | Combos activos del editor de rangos: texto #e8eef5 sobre #557b44 (4,17:1) | 1.4.3 Contrast | 🟡 Major | Fondo #2b6a3a, texto blanco — **corregido** |
| 2 | Ficha de apuesta de un asiento retirado heredaba opacidad 0,45 (3,4:1) | 1.4.3 Contrast | 🟡 Major | Opacidad solo en el contenido del asiento, no en la ficha — **corregido** |
| 3 | Reflow a 320 px (equivale a zoom 400 % en 1280 px) | 1.4.10 Reflow | ✅ | Sin scroll horizontal en todo el flujo QA |

#### Operable
| # | Issue | WCAG Criterion | Severity | Recommendation |
|---|-------|---------------|----------|----------------|
| 1 | Fila de métricas desplazable sin foco de teclado | 2.1.1 Keyboard | 🟡 Major | `tabIndex=0` + etiqueta — **corregido** |
| 2 | Matriz 13×13 | 2.1.1 / 2.4.3 | ✅ | Patrón grid: una parada de tabulación, flechas, Inicio/Fin, Intro (probado en QA) |
| 3 | Chips de tamaño y de cronología de 36–38 px | 2.5.5 (AAA en 2.1) / 2.5.8 (AA en 2.2, ≥ 24 px) | 🟢 Minor | Cumplen 2.2 AA; subir a 44 px si se busca AAA |

#### Understandable
| # | Issue | WCAG Criterion | Severity | Recommendation |
|---|-------|---------------|----------|----------------|
| 1 | Errores de board/bote/stack junto al control con `role=alert` | 3.3.1 | ✅ | — |

#### Robust
| # | Issue | WCAG Criterion | Severity | Recommendation |
|---|-------|---------------|----------|----------------|
| 1 | Cartas con `role=img` y nombre («Rey de picas»); botones con `aria-pressed`/`aria-current` | 4.1.2 | ✅ | — |
| 2 | Sin prueba con VoiceOver/TalkBack reales | — | 🟢 Minor | Probar en el móvil del usuario |

### Color Contrast Check
| Element | Foreground | Background | Ratio | Required | Pass? |
|---------|-----------|------------|-------|----------|-------|
| Texto principal | #e8eef5 | #131a24 | 15,0:1 | 4.5:1 | ✅ |
| Texto secundario | #9fb0c3 | #131a24 | 7,9:1 | 4.5:1 | ✅ |
| Botón principal | #062b16 | #4ade80 | 8,8:1 | 4.5:1 | ✅ |
| Paleta de acciones (8 tonos) | #ffffff | ver `palette.ts` | ≥ 4,5:1 | 4.5:1 | ✅ (test automático) |

### Priority Fixes
1. **Probar con VoiceOver/TalkBack en el móvil** — afecta a usuarios de lector de pantalla.
2. **Objetivos de 44 px en chips** si se quiere AAA.
