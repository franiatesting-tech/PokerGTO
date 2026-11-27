import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const p=JSON.parse(fs.readFileSync(new URL('../src/preflop-charts.json',import.meta.url),'utf8'));
const ranks='AKQJT98765432';
test('46 workbook charts retain every class and its source coordinate',()=>{
 assert.equal(p.charts.length,46);
 assert.equal(new Set(p.charts.map(c=>c.id)).size,46);
 for(const c of p.charts){
  assert.equal(c.matrix.length,169,c.id);
  assert.equal(new Set(c.matrix.map(x=>x.hand)).size,169,c.id);
  for(let i=0;i<13;i++)for(let j=0;j<13;j++){
   const expected=i===j?ranks[i]+ranks[j]:i<j?ranks[i]+ranks[j]+'s':ranks[j]+ranks[i]+'o';
   assert.equal(c.matrix[i*13+j].hand,expected,`${c.id} ${i},${j}`);
  }
 }
 assert.equal(crypto.createHash('sha256').update(fs.readFileSync(new URL('../docs/source/zeros-preflop-100bb.xlsx',import.meta.url))).digest('hex'),p.sourceSha256);
});
test('sample transcriptions distinguish source categories and annotate overlaps',()=>{
 const ep=p.charts.find(c=>c.id==='rfi-13-7');
 assert.equal(ep.matrix.find(x=>x.cell==='G13').label,'Open raise · tight (micros)');
 assert.equal(ep.matrix.find(x=>x.cell==='N13').label,'Open raise · loose (NL50+)');
 assert.equal(ep.matrix.find(x=>x.cell==='I24').readable,false);
 assert.equal(ep.matrix.find(x=>x.cell==='I24').status,'annotation');
 assert.equal(ep.annotations.find(x=>x.cell==='I24').text,'Tight (Micros)');
 const bb=p.charts.find(c=>c.id==='vs-open-55-5');
 assert.equal(bb.matrix.find(x=>x.cell==='E55').label,'3bet / call 4bet ≤24 bb');
 assert.equal(bb.matrix.find(x=>x.cell==='E56').label,'3bet / 5bet');
 assert.equal(p.charts.find(c=>c.id==='vs-open-72-20').annotations.find(x=>x.cell==='V83').text,'BTN vs EARLY');
 assert.ok(p.anomalies.some(x=>x.cell==='BQ23'));
 assert.ok(p.charts.some(c=>c.profile==='NL100'));
});
test('legends never enter transferable hand classes',()=>{
 const all=p.charts.flatMap(c=>c.matrix);
 assert.equal(all.filter(c=>c.status==='annotation').length,139);
 assert.equal(p.charts.reduce((n,c)=>n+c.annotations.length,0),139);
 assert.ok(all.filter(c=>c.status==='annotation').every(c=>!c.readable));
 assert.ok(all.filter(c=>c.status==='unlabelled-color').every(c=>!c.readable));
 assert.equal(all.length,46*169);
});
