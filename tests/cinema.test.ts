import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { projectSchema, defaultScenery } from '../packages/contracts/index.js';
import { openStore } from '../server/store.js';
import { createSession, score, transition } from '../packages/core/index.js';
import { position } from '../packages/graphics/scenery.js';

const seed = (name:string) => projectSchema.parse(JSON.parse(readFileSync('projects/wolkenkrone/'+name+'.json','utf8')));
const atlas=seed('atlas'), classic=seed('project');

test('Bestehender Stand behält Snapshot, Verlauf und bearbeitete Bibliothek beim Laden der neuen Vorlage',()=>{
  const dir=mkdtempSync(resolve('.nexus-test-'));
  try {
    const file=join(dir,'state.json'), old=openStore(file,classic);
    const state=old.state;
    state.projects[0]={ ...classic, name:'Eigene Show' };
    state.session.phase='trial';
    state.session.active=1;
    state.session.captures={[classic.islands[0].id]:'a'};
    state.session.trials=['b'];
    state.session.revision=12;
    old.save(state);
    const before=readFileSync(file);
    const next=openStore(file,atlas,[atlas,classic]);
    assert.deepEqual(readFileSync(file),before);
    assert.deepEqual(next.state.session,state.session);
    assert.deepEqual(next.state.projects[0],state.projects[0]);
    assert.deepEqual(next.state.projects[1],atlas);
    next.save(next.state);
    assert.deepEqual(openStore(file,atlas,[atlas,classic]).state,next.state);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

test('Sieben-Reiche-Reise vergibt Inselpunkte einmalig und endet nach drei Final-Siegen',()=>{
  let session=createSession('test',atlas);
  assert.equal(new Set(atlas.islands.map(i=>i.realm)).size,7);
  const advance=()=>{session=transition(session,{type:'advance'});};
  advance();advance();
  for(let i=0;i<7;i++){
    assert.equal(session.active,i);
    advance();
    for(let t=0;t<(i===6?3:2);t++){
      assert.equal(session.phase,'trial');
      session=transition(session,{type:'result',team:'b'});
    }
    assert.equal(session.phase,'capture');
    advance();
  }
  assert.equal(session.phase,'ceremony');
  assert.equal(score(session).b,28);
});

test('Ungültige Grafikparameter werden abgewiesen und Altvorlagen erhalten Kartenpositionen',()=>{
  assert.equal(projectSchema.safeParse({...atlas,scenery:{...defaultScenery,zoom:30}}).success,false);
  classic.islands.forEach((island,i)=>{
    const point=position(island,i,classic.islands.length);
    assert(point.x>0 && point.x<100 && point.y>0 && point.y<100);
  });
});
