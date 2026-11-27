import test from 'node:test';
import assert from 'node:assert/strict';
import {classes,legalClass,parseVisualRange,serializeVisualRange,updateClass,updateCombo} from '../src/range-model.js';
test('169 visual classes and exact weighted combo roundtrip',()=>{
 assert.equal(classes.length,169);
 const original='AKs:0.5,AsKh:0.3,QQ';
 const before=parseVisualRange(original,'2s 3d 4c');
 const after=parseVisualRange(serializeVisualRange(before,'2s 3d 4c'),'2s 3d 4c');
 assert.equal(after.size,before.size);
 for(const [k,c] of before)assert.equal(after.get(k)?.weight,c.weight,k);
});
test('editing one hand class preserves other exact combos and board blockers',()=>{
 const board='As 3d 9h';
 let range=parseVisualRange('AcKh:0.37,KK',board);
 range=updateClass(range,'AKs',board,.25);
 assert.equal(range.size,1+6+legalClass('AKs',board).length);
 assert.equal(range.get(['Ac','Kh'].sort().join(''))?.weight,.37);
 assert.ok(![...range.values()].some(c=>c.cards.includes('As')));
 range=updateCombo(range,['Ah','Kh'],.8);
 const round=parseVisualRange(serializeVisualRange(range,board),board);
 assert.equal(round.get(['Ah','Kh'].sort().join(''))?.weight,.8);
 range=updateClass(range,'AKs',board,0);
 assert.equal(range.size,7);
});
