"""Read-only transcription of the user's ZerosPoker 100bb workbook into chart JSON.

No interpolation of frequencies, EV or unprovided opponent positions. The original
workbook remains in docs/source; audit every unrecognized style/cell below.
"""
from pathlib import Path
import hashlib, json, re
import openpyxl

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'docs/source/zeros-preflop-100bb.xlsx'
OUT = ROOT / 'src/preflop-charts.json'
sheet = openpyxl.load_workbook(SOURCE, read_only=False, data_only=False).worksheets[0]
ranks = 'AKQJT98765432'

def palette(group):
    common = {'none':'Fold / sin acción indicada', 'FFFFFFFF':'Fold / sin acción indicada'}
    if group == 'rfi':
        return common | {'FF9FC5E8':'Open raise · tight (micros)', 'FFF4CCCC':'Open raise · loose (NL50+)',
          'FFD9D2E9':'Limp/call frente a 2,25×', 'FFFFE599':'Limp/call frente a 2×',
          'FF38761D':'Limp/call frente a 3,5×', 'FF6AA84F':'Limp/call frente a 3×',
          'FFB6D7A8':'Limp/call condicionado', 'FFD9EAD3':'Limp/call condicionado'}
    if group == 'rol':
        return common | {'FF9FC5E8':'ROL siempre', 'FFD9EAD3':'ROL frente a fish',
          'FFF4CCCC':'Fold frente a fish tight o regular'}
    if group == 'vs-open':
        return common | {'FFA61C00':'3bet / 5bet', 'FFE06666':'3bet / fold a 4bet',
          'FF8E7CC3':'3bet / call 4bet ≤24 bb', 'FF38761D':'Cold call vs 3,5×',
          'FF6AA84F':'Cold call vs 3×', 'FFB6D7A8':'Cold call vs 2,5×',
          'FFD9D2E9':'Cold call vs 2,25×', 'FFFFE599':'Cold call vs 2×'}
    if group == 'vs-cold4bet':
        return common | {'FF660000':'3bet / 5bet', 'FFE06666':'3bet / fold a 4bet',
          'FF8E7CC3':'3bet / call 4bet', 'FF5B0F00':'All-in'}
    return common | {'FFA61C00':'4bet / call all-in', 'FFE06666':'4bet / fold a 5bet',
       'FF660000':'All-in', 'FF5B0F00':'All-in / ajuste según nota',
       'FF20124D':'Call 3bet 13,5 bb', 'FF1155CC':'Call 3bet 12 bb',
       'FF38761D':'Call 3bet 9,5 bb', 'FF6AA84F':'Call 3bet 8 bb',
       'FFB6D7A8':'Call 3bet 7 bb', 'FFD9D2E9':'Call 3bet 6 bb',
       'FFFFE599':'Call 3bet 5 bb', 'FFE6B8AF':'Fold',
       'FFCC4125':'4bet a 27 bb contra 12 bb+',
       'FFCFE2F3':'Referencia de tabla, consultar nota'}

specs=[]
def add(row, cols, group, names, profiles, header_row, header_offset, sizing_row=None):
    for i,col in enumerate(cols):
        if (sheet.cell(row,col).value or '')!='AA':
            raise ValueError(f'Missing AA at {sheet.cell(row,col).coordinate}')
        specs.append((row,col,group,names[i],profiles[i],header_row,header_offset,sizing_row))

add(13,[7,22,37,52,67],'rfi',['EP (UTG)','MP (HJ)','CO','BTN','SB'],['Genérico']*5,10,2)
add(30,[22,37,52,67,82],'rol',['MP (HJ)','CO','BTN','SB','BB'],['Genérico']*5,27,2)
add(55,[5,20,35,50,71,86,101,116],'vs-open',['BB vs SB','BB vs BTN','BB vs CO','BB vs EP']*2,['NL20']*4+['NL100']*4,52,2,53)
add(72,[20,35,50,86,101,116],'vs-open',['SB vs BTN','SB vs CO','SB vs EP']*2,['NL20']*3+['NL100']*3,69,2,70)
add(86,[5,20,35,50,71,86,101,116],'vs-open',['BTN vs CO','BTN vs EP','CO vs EP','MP vs EP']*2,['NL20']*4+['NL100']*4,83,2,84)
add(107,[5,20,35],'vs-cold4bet',['SB vs BTN; BB cold 4bet 6%','SB vs BTN; BB cold 4bet 4,8%','SB vs EP; BB cold 4bet 3%'],['Genérico']*3,104,2,105)
add(121,[20,35],'vs-cold4bet',['BTN vs cold 4bet 5%','CO–MP vs cold 4bet 3%'],['Genérico']*2,118,2,119)
add(139,[16,31,46,61],'vs-3bet',['BTN · vs 3bet 15%','BTN · vs 3bet 11,8%','CO · vs 3bet 7,5%','EP–MP · vs 3bet 4,8%'],['NL400−']*4,137,2)
add(157,[31,46,61,78,93],'vs-3bet',['OOP · vs 3bet 10%','OOP · vs 3bet 7,4%','OOP · vs 3bet 4,8%','BB vs SB · 3bet 15%','BB vs SB · 3bet 12%'],['NL400−']*5,155,2)

charts=[]; anomalies=[]
for row,col,group,name,profile,header_row,off,sizing_row in specs:
    colors=palette(group); matrix=[]; annotations=[]
    for i,a in enumerate(ranks):
        for j,b in enumerate(ranks):
            cell=sheet.cell(row+i,col+j)
            expected=a+b if i==j else (a+b if i<j else b+a)
            raw=str(cell.value).replace('.0','').strip() if cell.value is not None else ''
            color=(cell.fill.fgColor.rgb if cell.fill.patternType=='solid' and cell.fill.fgColor.type=='rgb' else 'none')
            # The workbook prints rank pair without suitedness. Its matrix position is authoritative.
            valid=raw.upper()==expected.upper()
            code=expected + ('' if i==j else 's' if i<j else 'o')
            label=colors.get(color,'Color sin leyenda confirmada')
            if raw and not valid:
                # Text printed over the chart is a legend/note, NOT a hand.
                # Keep it alongside the matrix so it cannot enter a range.
                status='annotation'; label='Anotación superpuesta: no hay dato de esta mano'
                annotations.append({'cell':cell.coordinate,'text':raw,'color':color})
            elif color not in colors:
                status='unclassified-color'; label='Color sin acción verificada'
                anomalies.append({'chart':name,'cell':cell.coordinate,'raw':raw,'color':color,'reason':'unknown-color'})
            elif not raw and color not in ('none','FFFFFFFF'):
                status='unlabelled-color'; label='Casilla sin mano legible; consultar fuente'
            elif not raw:
                status='fold'; label='Fold / sin acción indicada'
            else:
                status='hand' if color not in ('none','FFFFFFFF') else 'fold'
            matrix.append({'hand':code,'label':label,'color':color,'cell':cell.coordinate,
              'status':status,'readable':status in ('hand','fold')})
    h=sheet.cell(header_row,col+off)
    sizing=sheet.cell(sizing_row,col+off).value if sizing_row else None
    charts.append({'id':f'{group}-{row}-{col}', 'group':group,'name':name,'profile':profile,
      'stackBb':100,'header':str(h.value or '').strip(),'sizing':str(sizing or '').strip(),
      'origin':sheet.cell(row,col).coordinate,'matrix':matrix,'annotations':annotations})

data={'source':'ZerosPoker — Tablas juego preflop 100bbs (deepstack), usuario aportó el XLSX',
 'sourceSha256':hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
 'credit':'ZerosPoker (zerospoker.com). Transcripción visual de la hoja facilitada; no es un solve propio ni una tabla GTO de Winamax.',
 'purpose':'Estudio post-sesión. Sin frecuencias ni EV en el original.',
 'charts':charts,'anomalies':anomalies}
OUT.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
print('charts',len(charts),'anomalies',len(anomalies),'bytes',OUT.stat().st_size)
for row,col,group,name,*_ in specs:
    a=[x for x in anomalies if x['cell']==sheet.cell(row,col).coordinate]
    if a:print('origin anomaly',a)
