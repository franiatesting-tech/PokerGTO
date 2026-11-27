import test from 'node:test';
import assert from 'node:assert/strict';
import {preflopQuestion,historyClusters,weightedCombo,similarSolvedRun} from '../src/practice-utils.js';

test('preflop trainer uses a readable source cell and excludes uncertain annotations',()=>{
 const chart={id:'c',name:'CO',group:'rfi',profile:'Genérico',matrix:[
  {hand:'AA',label:'Open',cell:'A1',status:'hand'},
  {hand:'72o',label:'Fold',cell:'B1',status:'fold'},
  {hand:'K2s',label:'Leyenda',cell:'C1',status:'annotation'},
  {hand:'K3s',label:'Color dudoso',cell:'D1',status:'unlabelled-color'}]};
 const q=preflopQuestion([chart],'c',()=>0,'AA');
 assert.equal(q.correct,'Open');assert.equal(q.cell,'A1');assert.deepEqual(q.options,['Fold','Open']);
});

test('historical loss is a study theme and not inferred decision error',()=>{
 const h={hero:'Hero',position:'CO',cards:['As','Ah'],netbb:-5,actions:[{player:'Hero',street:'preflop',type:'raises',before:{raises:0,call:0}}]};
 const charts=[{id:'c',name:'CO',group:'rfi'}];
 assert.deepEqual(historyClusters([h],charts).map(x=>[x.chartId,x.netbb,x.count]),[['c',-5,1]]);
 assert.equal(weightedCombo({combos:[{reach:0,ev:[0]},{reach:2,ev:[0],combo:'AsAh'}]},()=>.3).combo,'AsAh');
 assert.equal(similarSolvedRun({board:['Kh','7d','2s']},[{input:{board:'Ah 8c 3s'},root:{combos:[{}]}}]).match,3);
});

test('historical opponent is matched before using a positional chart',()=>{
 const h={hero:'Hero',position:'BB',cards:['As','Ah'],netbb:-2,seats:[{name:'Villain',position:'BTN'}],actions:[
  {player:'Villain',street:'preflop',type:'raises',before:{raises:0}},
  {player:'Hero',street:'preflop',type:'calls',before:{raises:1}}]};
 const charts=[{id:'sb',group:'vs-open',name:'BB vs SB'},{id:'btn',group:'vs-open',name:'BB vs BTN'}];
 assert.equal(historyClusters([h],charts)[0].chartId,'btn');
});
