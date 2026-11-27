# Winamax España Escape: auditoría del rake y contrato de implementación

Actualizado: 27 de noviembre de 2026. Fuente principal de evidencia: los TXT originales del usuario, del 15 al 26 de noviembre de 2026, importados y reconciliados en PokerLab. No se ha accedido a ninguna cuenta ni mesa en tiempo real.

## Resultado verificable

La siguiente regla reproduce **3.319 de 3.319 manos, sin una sola diferencia de un céntimo**:

1. Si no se reparte flop, rake = 0.
2. Si se reparte flop, base gravada = aportaciones totales de jugadores menos exceso no igualado. El dinero promocional conocido se excluye de la base.
3. Rake sin cap = 10% de esa base, redondeado al céntimo más próximo; los medios céntimos se redondean hacia arriba.
4. En NL10, limitar el resultado a 250 céntimos reproduce las tres manos donde el cap es vinculante, las tres con seis jugadores repartidos. En cinco jugadores el cap no llega a activarse y no queda identificado por separado.
5. En NL2, el corpus no alcanza el cap. No permite demostrar su valor: el máximo observado es 69 céntimos de rake sobre 690 céntimos de base.

En las estructuras del parser actual: `baseCents = hand.gross - hand.bonus - hand.uncalled`. Toda esta aritmética utiliza enteros en céntimos. Para 10%, el redondeo exacto es `Math.floor((baseCents + 5) / 10)`.

**Estado de evidencia:** `calibrated_on_user_histories`, no `official_tariff_verified`. La regla describe este corpus; no certifica cambios de tarifa posteriores, mesas ordinarias, mesas de 2–4 jugadores repartidos, torneos, Omaha ni otras jurisdicciones.

| Control | Escape NL2 | Escape NL10 |
|---|---:|---:|
| Manos | 2.123 | 1.196 |
| Sin flop | 923 | 587 |
| Sin flop con rake | 0 | 0 |
| Con flop | 1.200 | 609 |
| Con flop y rake cero por redondeo | 41 | 0 |
| Manos con promoción | 164 | 71 |
| Con flop y promoción | 125 | 49 |
| Mayor base gravada observada | 6,90 € | 47,18 € |
| Mayor rake observado | 0,69 € | 2,50 € |
| Coincidencia exacta del modelo | 2.123/2.123 | 1.196/1.196 |
| Cap identificable en los datos | No | 2,50 €, tres observaciones vinculantes |

El JSON `rake-audit.json` contiene los controles y los IDs de ejemplos. `rake-audit.py` reproduce los resultados leyendo la base local importada. No utiliza los resultados preliminares del prompt como constantes de interfaz.

## Lo que no debe simplificarse

### El cap no depende de los jugadores que quedan en river

La muestra contiene mesas con cinco o seis jugadores repartidos: NL2, 2.118 manos de seis y cinco de cinco; NL10, 1.132 de seis y 64 de cinco. Hay manos que llegan heads-up al flop y pagan más que el supuesto cap de una mesa inicialmente heads-up. Por ejemplo, (ID de mano en el ZIP privado) tiene seis jugadores repartidos y dos activos en flop, y paga 2,50 €.

El solver puede ser heads-up postflop y conservar un perfil de rake correspondiente a una mesa inicial 6-max. No cambiar automáticamente la tarifa a heads-up porque queden dos jugadores. No hay evidencia en este corpus para caps de mesas con dos, tres o cuatro jugadores repartidos.

### No-flop-no-drop no significa «all-in preflop sin rake»

Hay 114 manos con al menos un all-in preflop y flop repartido; las 114 pagan rake. El control correcto es si se repartió flop, aunque ya no existan decisiones postflop. En cambio, ninguna de las 1.510 manos terminadas sin flop paga rake.

### El dinero promocional no paga este rake observado

Si se aplica el 10% a la base que incluye el bonus, aparecen exactamente 125 discrepancias postflop en NL2 y 49 en NL10, antes del ajuste de cap. Son precisamente las manos postflop con promoción. Al excluirlo, NL2 queda sin diferencias y NL10 conserva solamente los tres casos limitados por cap.

El premio conocido aumenta el bote que se puede ganar y afecta a la estrategia, aunque no aumente la base gravada. No es equivalente a la esperanza de un premio que todavía no se ha revelado. Los TXT del corpus muestran `Escape to Pot` antes de las ciegas; esa es la información que puede usarse en los snapshots de estas manos.

### Las apuestas no igualadas son devoluciones

La base debe excluir la capa aportada por un único jugador. Winamax puede representar el exceso como un cobro de bote lateral, en lugar de una línea explícita de devolución. No gravarlo dos veces ni sumarlo al beneficio.

Ejemplo con cap: (ID de mano en el ZIP privado): bote bruto 45,61 €, promoción 10,00 €, exceso no igualado 7,61 €, base gravada 28,00 €, rake 2,50 €.

## Redondeo y precisión del solver

Un motor que use `min(rate * pot, cap)` en coma flotante no reproduce exactamente el redondeo a céntimos. El desfase de rake por terminal puede alcanzar 0,005 €: **0,25 bb en NL2 y 0,05 bb en NL10**. Esa cifra puede ser mayor que pequeñas diferencias entre acciones. Un objetivo de convergencia muy estricto no elimina esta divergencia del modelo.

Para comparaciones estrictas, implementar el rake en los terminales usando céntimos enteros y tamaños de apuestas legales en la moneda de la mesa. Si el engine no permite cambiar esta lógica, etiquetar `rake_rounding_approximation`, conservar tasa y cap, cuantificar la discrepancia y no identificar pequeños ΔEV como errores firmes.

## Modelo recomendado para el producto

Guardar por perfil:

- `site = winamax.es`, `format = Escape`, `game = NLHE`, `bigBlindCents`.
- `dealtPlayersMin = 5`, `dealtPlayersMax = 6`, separados de `activePlayersAtNode = 2`.
- `rate = 0.10`, `noFlopNoDrop = true`, `promotionTaxable = false`, `uncalledTaxable = false`.
- `rounding = half_up_cent`.
- NL10 con seis jugadores repartidos: `capCents = 250`, `capStatus = observed_binding`, `bindingExamples = 3`. Con cinco, cap no identificado; la máxima base observada es 2.092 céntimos.
- NL2: `capCents = null`, `capStatus = not_identifiable`, `maxValidatedTaxablePotCents = 690`.
- `sourceKind = imported_hand_histories`, `sourcePeriod`, `auditHash`, `officialVerified = false`.

La interfaz debe distinguir el valor monetario realmente observado de cada mano del modelo empleado para alternativas contrafactuales. Para NL2, cualquier árbol con terminales por encima del ámbito validado necesita un cap confirmado o una comparación de sensibilidad claramente rotulada. No inventar un cap oficial a partir de los 69 céntimos máximos observados.

Una tabla secundaria publicada en otros idiomas propone 70 céntimos para NL2 y 250 para NL10 en 5+ jugadores. No se utiliza como prueba primaria ni se ha confirmado su aplicabilidad actual a España. Puede orientar una futura comprobación documental, pero no debe convertirse silenciosamente en una regla «verificada».

## Pagos de un river heads-up con rake

Si el bote inicial bruto es P, el bonus conocido D y la apuesta igualada B:

- Check/check: base gravada P−D.
- Bet/fold: la apuesta B se devuelve; base gravada P−D.
- Bet/call: base gravada P+2B−D.

En una convención centrada donde cada jugador tiene P/2 de referencia, si el jugador 0 gana sin apuesta adicional: `u0=P/2−rake`, `u1=−P/2`. En showdown tras bet/call: `uWinner=P/2+B−rake`, `uLoser=−P/2−B`. En empate: cada jugador recibe `−rake/2` respecto a esa referencia, sujeto a las reglas discretas de reparto de céntimos.

**El rake puede hacer que la suma de pagos dependa de la acción.** No implementar `u1 = -u0`. Deben calcularse ambos pagos. Para evaluar un perfil σ, `NashConv = (BR0(σ1)−u0(σ)) + (BR1(σ0)−u1(σ))`. En este juego no debe presentarse automáticamente NashConv/2 como la misma garantía de exploitability del juego de suma cero. Si se emplea CFR en el juego general de dos jugadores con rake, no extrapolar sin prueba la garantía de convergencia de suma cero; informar la ganancia unilateral realmente medida.

La incertidumbre del cap y del rango es distinta del error de resolución. Debe conservarse por separado en resultados y en el ranking de decisiones.

## Comprobación de fuentes públicas primarias

Consultado el 27/11/2026:

- [Página oficial Escape de Winamax España](https://www.winamax.es/escape): la lectura pública devolvió HTTP 403. No se pudo verificar directamente la tabla vigente ni su cap. La búsqueda dirigida en ambos motores no devolvió texto primario utilizable de esa página.
- [DGOJ: resolución Winamax de 29/04/2019](https://ordenacionjuego.es/cmis/document/alfresco/881eb320-16e9-4f33-a98b-fb356b21f707): fuente primaria histórica, consultada. Explica el carácter del bote cash neto de la comisión del operador; no contiene la tarifa actual de Escape ni acredita los caps actuales.
- [DGOJ: resolución y condiciones anexas Winamax de 08/03/2019](https://ordenacionjuego.es/cmis/document/alfresco/6383e0eb-4571-4e99-bb33-4afdb49ca901): fuente primaria histórica, consultada. No sirve para fijar el rake actual de estas mesas.

No se sustituye la jurisdicción española por una tabla francesa. No se mezclan tarifas de mesas regulares con Escape. La separación 5,75% + 4,25% aparece en fuentes secundarias, pero los TXT solo permiten identificar la detracción total del 10%, no certificar su reparto interno.

## Validación que falta

1. Documento o captura oficial de las condiciones de Escape España vigentes, incluyendo caps por número de jugadores repartidos, redondeo y tratamiento promocional.
2. Manos NL2 cuyo bote gravado active el cap.
3. Manos de mesas inicialmente cortas para validar otros caps.
4. Casos adicionales de split pot/odd chip para comprobar distribución del rake y del céntimo residual; el total ya cuadra en el corpus.
5. Prueba diferencial del adapter del solver contra este contrato monetario en cada terminal, especialmente folds, all-in con exceso, bonus y redondeos.
