# Wireframes · Mesa de estudio (27/11/2026)

Prototipos de baja fidelidad hechos **antes** de tocar los componentes. Ancla común en
replayer, solver y práctica: contexto arriba → mesa + cartas del héroe → decisión actual →
opciones → feedback/explicación. La cronología («historia hasta aquí») es el eje de navegación.

## Móvil 360–430 px (una columna)

```
┌──────────────────────────────────────┐
│ [Mano importada] NL10 · 6-max · Turn │  ← chip de procedencia persistente + calle
│ Bote 29,5 bb · Para pagar 10 bb (25%)│  ← fila de métricas que hace wrap
│ Ef. 95,5 bb · SPR 3,2 · Rake 10% est.│
├──────────────────────────────────────┤
│        (BB 85,5)   ●Actúa             │
│   CO ·fold     ┌─────────────┐        │  ← mesa ovalada, asientos por posición
│   HJ ·fold     │ K♠ 7♥ 2♣ 9♠ │        │     board solo hasta el punto actual
│   UTG·fold     │ Bote 29,5 bb│        │
│                └─────────────┘  SB    │
│            [A♥][K♦]  TÚ · BTN · IP    │  ← cartas del héroe siempre visibles
├──────────────────────────────────────┤
│ AKo · Top pair + kicker · 12 combos  │  ← clase, mano hecha, bloqueadores
├──────────────────────────────────────┤
│ HISTORIA HASTA AQUÍ                  │
│ Preflop  SB 0,5 · BB 1 · UTG F · …   │  ← chips por calle, scroll horizontal
│ Flop K♠7♥2♣  BB X · TÚ B2 · BB C     │
│ Turn 9♠  BB X · TÚ B5 · BB R15 ◀ hoy │  ← decisión actual resaltada
│ [◀ Anterior] [Volver a la decisión] [Siguiente ▶]                        │
├──────────────────────────────────────┤
│ TU DECISIÓN  Fold | Call 10 | Raise  │  ← acciones con paleta estable
│ (práctica: elegir → feedback EV)     │
├──────────────────────────────────────┤
│ ▸ Supuestos y diferencias (5)        │  ← progresivo: detalle plegado
│ ▸ Rangos · Matriz Acción/EV/Equity   │
│ ▸ Explicación trazable               │
└──────────────────────────────────────┘
```

## Escritorio ≥ 1150 px (dos columnas)

```
┌────────────── contexto / procedencia / métricas (ancho completo) ───────────────┐
├───────────────────────────────┬──────────────────────────────────────────────────┤
│ Mesa + cartas del héroe       │ Decisión actual: acciones con EV/frecuencia       │
│                               │ Explicación trazable (claim · evidencia · …)      │
│ Cronología vertical por calle │ Matriz 13×13 (grid accesible) + combos            │
│ (clic = ir a ese punto)       │ Composición del rango · equity · bloqueadores     │
└───────────────────────────────┴──────────────────────────────────────────────────┘
```

## Estados

| Estado | Qué se ve |
|---|---|
| Vacío (solver sin solución) | Mesa con el spot editable, «Secuencia anterior no especificada», botón calcular y estimación de memoria previa. |
| Cargando | Barra de progreso con iteración, NashConv/2 y MB; botón cancelar. |
| Error | Mensaje junto al control que lo causó (rango, board, memoria). |
| Resultado | Decisión con acciones, EV por combo y explicación; aviso persistente si el árbol se simplificó. |
| Sin combo | «Elige una mano del rango» en el lugar de las cartas del héroe; nunca dos cartas inventadas. |
| Preflop (tabla) | Combo de ejemplo de la clase con aviso explícito; sin EV. |

## Señales persistentes de origen

`Tabla de referencia` (ámbar) · `Solve condicionado` (verde azulado) · `Mano importada` (azul) ·
`Supuesto manual` (gris) · `Diagnóstico histórico validado` (verde, hoy 0 casos).
