# Mapa de la hoja preflop (ZerosPoker 100 bb) para implementar su contexto

Fuente: `docs/source/zeros-preflop-100bb.xlsx` (hoja `Sheet1`). Imágenes por sección en `docs/codex/sheet/*.png` (colores reales, coordenadas de fila/columna) y todo el texto con coordenadas en `docs/codex/PREFLOP_SHEET_TEXT.tsv` (generados con `scripts/render-preflop-sheet.py`).

**Estado actual en el código**: `scripts/extract-preflop.py` → `src/preflop-charts.json` extrae 46 matrices con `group`, `name`, `profile`, `header`, `sizing` y la etiqueta de color de cada mano, y separa 139 anotaciones. **No** modela el contexto completo (nivel de uso, rival, tamaños condicionados, notas de 4bet, a quién pertenece cada tabla). `src/spot/ranges.ts` usa heurísticas (open «tight», call con umbral de tamaño) que deben sustituirse por este contexto.

> Lo que sigue es un primer mapeo hecho leyendo el texto y las imágenes. Cada interpretación marcada «(interpretación)» debe verificarse con las imágenes antes de codificarla; si algo es ambiguo, se documenta y se expone en la interfaz, nunca se inventa.

## 1. OPEN RAISE · filas 7–25 · «USO GENÉRICO PARA TODOS LOS NIVELES» (AQ7)
- Tablas: `EARLY POSITION x3` (I10), `MIDDLE POSITION x3` (X10), `CO POSITION x3` (AM10), `BUTTON x2.5` (BB10), `SMALL BLIND x3` (BQ10). El sufijo es el **tamaño del open** en bb.
- Leyenda de color: I24 `Tight (Micros)` · I25 `Loose (Nl50+)` → dos perfiles anidados (interpretación: el rango loose = tight + celdas loose).
- SB: leyenda BR23–BV25 `LimpC x4`, `LimpC x3.5`, `LimpC x3`, `LimpC x2.5`, `LimpC x2.25`, `LimpC x2` → manos que SB juega limp y **pagan un raise de BB de hasta ese tamaño** (interpretación a verificar con el vídeo/leyenda).

## 2. ROL (aislar limpers) · filas 27–42
- Tablas: `MIDDLE POSITION x5`, `CO POSITION x5`, `BUTTON x5`, `SMALL BLIND x5`, `BIG BLIND x5` → tamaño de aislamiento 5 bb (interpretación: frente a un limper; revisar si se suma 1 bb por limper adicional).
- Leyendas por tipo de rival: X40–X42 `Rol siempre` / `Fold vs Fish tight o regular` / `Overlimp fish confirmed (call)`; BQ40–BQ42 (SB) `Fold vs Fish tight o regular` / `Overlimp fish Tight` / `Overlimp Regular`; CF38–CF42 (BB) `Rol siempre` / `Rol vs Fish` / `Check vs fish Tight` / `Check vs Regular`.
- La acción correcta depende del **tipo de limper** (fish tight, fish loose, regular): la práctica y el análisis deben pedir o inferir ese dato.

## 3. COLD CALL / 3BET frente a open · filas 45–98
- Bloque izquierdo `ADAPTADAS AL RAKE DE NL20` (AN45) y derecho `ADAPTADAS AL RAKE DE NL100` (DB45); título `TABLAS COLDCALL / 3Bet BB vs IP AS PFR`.
- Leyenda (G47–Q49 y BU47–CE49): `3bet / 5Bet`, `3bet / Fold4bet`, `3bet / C4bet 24bbs-` (3bet y pagar 4bet de hasta 24 bb), `CC vs 3.5x`, `CC vs 3x`, `CC vs 2.5x`, `CC vs 2.25x`, `CC vs 2x` (cold call frente a un open de ese tamaño; definir si «vs 3x» implica también tamaños menores y documentarlo).
- Fila 52: `BB VS SB` (IP; 3bet a 9–10 bb), `BB VS BTN`, `BB VS CO`, `BB VS EARLY` (OOP; 3bet a 10–12 bb).
- Fila 69: `SB VS BTN`, `SB VS CO`, `SB VS EARLY` (OOP; 3bet a 10–12 bb).
- Fila 83: `BTN vs CO`, `BTN vs EARLY`, `CO vs EARLY`, `MP vs EARLY` (IP; 3bet a 9–10 bb).
- CI80–CI81 (bloque NL100): `5bet All-IN`, `Fold 4bet vs 24bbs+` → leyenda adicional; localizar a qué tabla(s) aplica.
- El usuario juega NL2/NL10: elegir el bloque NL20 (rake más alto) por defecto y declararlo.

## 4. 3BET VS COLD 4BET · filas 101–131 · «USO GENÉRICO PARA TODOS LOS NIVELES» (V101)
- `SBvsBTn vs BB C4Bet 6%` y `4.8%`, `SBvsEP vs BB C4Bet 3%` (OOP; `3bet 10bbs vs 4bet 24 bbs`, `3bet 10.5bbs vs 4bet 24 bbs`): SB 3betea a un abridor y BB hace cold 4bet; el porcentaje es la frecuencia de cold 4bet del BB (perfil del rival).
- Leyendas: F115 `Call4bet Siempre.`, E116 `XX Allin`; E120–E122 `3bet / 5Bet`, `3bet / Fold4bet`, `3bet / C4bet`.
- Fila 118: `BTN vs C4Bet 5%`, `CO- MP vs C4Bet 3%` (IP; `3bet 9bbs vs 4bet 24 bbs`).

## 5. CALL 3BET / 4BET del abridor · filas 133–170 · «USO GENÉRICO NL400-» (AL133)
- IP (fila 136, `4Bet / Call3bet IP`): `BTN Vs 3Bet 15%`, `BTN Vs 3Bet 11.8%`, `CO Vs 3Bet 7.5%`, `EM-P Vs 3Bet 4.8%` → el porcentaje es la frecuencia de 3bet del rival.
- Leyenda D138–J147: `4Bet / All in`, `4Bet / Fold5bet`, `All In`, `Call3B 13.5bbs`, `Call3B 12bbs`, `Call3B 9.5bbs`, `Call3B 8bbs`, `Call3B 7bbs`, `Call3B 6bbs`, `Call3B 5bbs`, `Fold` (pagar un 3bet de hasta ese tamaño total).
- **Notas dentro de las matrices** (ocupan coordenadas de manos; hoy van a `annotations` y se descartan, pero son reglas): `vs 12bbs+` (Y138), `vs10bbs` (AA141), `vs 13.5bbs: KK+, AKs, Axs → 4bet a 27bbs; All in` (R145–U147), `vs 12bbs: KK+, AKs → hacemos a 25bbs` (R148–T149), `AT es 4bet vs 10bbs-` (U150), `AKs- QQ- son C3bet` (AV151), `AKo- KK- son C3bet` (BI151), `QQ+` (AG150). Deben convertirse en reglas estructuradas: tamaño del 3bet → acción y tamaño del 4bet.
- OOP (fila 154): `4Bet / Call3bet OOP` `Vs 3Bet 10%`, `7.4%`, `4.8%`.
- `SB VS BB (Generalmente)` (BY152) + `4Bet / Call3bet BB vs SB` `Vs 3Bet 15%` y `12%` (fila 154): tablas del **SB que abrió y recibe 3bet del BB** (hoy `ranges.ts` no las usa).
- Leyendas AF165–AF169: `4Bet-Call (22 -24bbs)`, `4Bet-Fold (22 -24bbs)`, `4Bet Allin 100bbs vs 8bbs+`, `Pasa al rango de C3bet vs 3bets pequeños`; BK168–BK169: `4bet-Call vs 7bbs-`, `Pasa al rango de Call3bet vs 7bbs-`; CC167–CC169: `C3b vs 9.5bbs`, `C3b vs 8bbs`, `C3b vs 7bbs`; CH167–CH169: `Allin`, `4B-Call`, `4B-Fold`.

## Modelo de datos propuesto (a implementar y probar)
```ts
interface PreflopContext {
  chartId: string; section: "open" | "rol" | "vs-open" | "vs-cold4bet" | "vs-3bet";
  usage: { level: "genérico" | "NL20-rake" | "NL100-rake" | "NL400-"; source: string /* celda */ };
  hero: { position: string; role: "opener" | "isolator" | "caller" | "3bettor" | "opener-facing-3bet" | "3bettor-facing-cold4bet" };
  villains: { position: string; action: string; size?: SizeRule; profile?: "fish-tight" | "fish" | "regular"; freq?: number /* 3bet% o cold4bet% */ }[];
  sequence: { actor: string; action: "post" | "fold" | "limp" | "open" | "iso" | "call" | "3bet" | "4bet" | "5bet"; sizeBb?: number | [number, number] }[];
  heroSizes: { open?: number; iso?: number; threeBet?: [number, number]; fourBet?: number[] };
  categories: { label: string; color: string; action: HeroAction; condition?: SizeRule | ProfileRule; source: string }[];
  rules: { text: string; source: string; when: SizeRule; hands: string[]; action: HeroAction }[]; // notas dentro de la matriz
  stackBb: 100; postflopRole: "IP" | "OOP";
}
```
Cada categoría y regla conserva la celda de origen. Una mano con varias categorías posibles según tamaño o rival debe resolverse con los datos del spot (tamaño real, perfil del rival) y, si faltan, mostrarse como condicional.
