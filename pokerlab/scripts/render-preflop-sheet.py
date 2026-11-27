"""Renderiza la hoja preflop (docs/source/zeros-preflop-100bb.xlsx) a PNG por
secciones, con los colores reales de relleno, el texto de cada celda y la
coordenada de fila/columna, para auditar visualmente leyendas y tablas.
Uso: python3 scripts/render-preflop-sheet.py  →  docs/codex/sheet/*.png
"""
from pathlib import Path
import openpyxl
from openpyxl.utils import get_column_letter
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "docs/source/zeros-preflop-100bb.xlsx"
OUT = ROOT / "docs/codex/sheet"
OUT.mkdir(parents=True, exist_ok=True)
FONT = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 10)
HEAD = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 11)
CW, CH, MARGIN = 30, 19, 34

# (nombre, filas, columnas) de cada sección de la hoja.
SECTIONS = [
    ("01-open-raise", (6, 26), (4, 80)),
    ("02-rol-aislar-limp", (26, 44), (19, 92)),
    ("03-coldcall-3bet-nl20", (44, 100), (2, 66)),
    ("04-coldcall-3bet-nl100", (44, 100), (68, 130)),
    ("05-3bet-vs-cold4bet", (100, 132), (2, 50)),
    ("06-call3bet-4bet-ip", (132, 152), (2, 76)),
    ("07-call3bet-4bet-oop-y-sb-vs-bb", (151, 171), (28, 106)),
]

def fill_of(cell):
    f = cell.fill
    if f is None or f.patternType != "solid":
        return None
    rgb = f.fgColor.rgb if f.fgColor is not None and f.fgColor.type == "rgb" else None
    if isinstance(rgb, str) and len(rgb) == 8 and rgb not in ("00000000",):
        return "#" + rgb[2:]
    return None

def luminance(hexcol):
    r, g, b = (int(hexcol[i : i + 2], 16) for i in (1, 3, 5))
    return 0.299 * r + 0.587 * g + 0.114 * b

def render(ws, name, rows, cols):
    r0, r1 = rows
    c0, c1 = cols
    w = MARGIN + (c1 - c0 + 1) * CW
    h = MARGIN + (r1 - r0 + 1) * CH
    img = Image.new("RGB", (w, h), "white")
    d = ImageDraw.Draw(img)
    for ci, c in enumerate(range(c0, c1 + 1)):
        d.text((MARGIN + ci * CW + 3, 4), get_column_letter(c), fill="#555", font=HEAD)
    for ri, r in enumerate(range(r0, r1 + 1)):
        d.text((2, MARGIN + ri * CH + 3), str(r), fill="#555", font=HEAD)
        for ci, c in enumerate(range(c0, c1 + 1)):
            x, y = MARGIN + ci * CW, MARGIN + ri * CH
            cell = ws.cell(row=r, column=c)
            col = fill_of(cell)
            if col:
                d.rectangle([x, y, x + CW - 1, y + CH - 1], fill=col)
            d.rectangle([x, y, x + CW - 1, y + CH - 1], outline="#dddddd")
            v = cell.value
            if v is not None and not str(v).startswith("=HYPERLINK"):
                text = str(v).replace("\n", " ")
                ink = "white" if col and luminance(col) < 110 else "black"
                d.text((x + 2, y + 4), text, fill=ink, font=FONT)  # el texto largo desborda como en Excel
    img.save(OUT / f"{name}.png")
    return img.size

wb = openpyxl.load_workbook(SRC)
ws = wb["Sheet1"]
for name, rows, cols in SECTIONS:
    print(name, render(ws, name, rows, cols))
# Volcado de todo el texto con coordenadas (incluidas leyendas y notas).
lines = ["coordenada\tfila\tcolumna\trelleno\ttexto"]
for row in ws.iter_rows():
    for c in row:
        if isinstance(c.value, str) and c.value.strip():
            lines.append(f"{c.coordinate}\t{c.row}\t{c.column}\t{fill_of(c) or ''}\t{c.value.strip().replace(chr(10), ' | ')}")
(OUT.parent / "PREFLOP_SHEET_TEXT.tsv").write_text("\n".join(lines), encoding="utf-8")
print("texto:", len(lines) - 1, "celdas")
