const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const path=require('node:path');
test('compound context regressions preserve temporal boundaries, hard guards, sources, author text and live scheduling',()=>{
 const result=spawnSync(process.execPath,['dev/probes/context-compound-regressions.cjs'],{cwd:path.resolve(__dirname,'../..'),encoding:'utf8'});
 assert.equal(result.status,0,result.stderr||result.stdout);
 const rows={};for(const line of result.stdout.split(/\r?\n/)){const index=line.indexOf(' ');if(index>0)rows[line.slice(0,index)]=JSON.parse(line.slice(index+1));}
 for(const key of ['SPARSE_FUTURE','REVISION_UI_FUTURE','CURRENT_PHASE_FUTURE'])assert.equal(rows[key].leaked,false,key);
 assert.equal(rows.SUMMARY_BACKUP_SOURCE.restoredFactSourceId,rows.SUMMARY_BACKUP_SOURCE.restoredChapterId);
 assert.equal(rows.BUDGET_GUARD.lockedIncluded,true);assert.equal(rows.BUDGET_GUARD.guardIncluded,true);
 assert.equal(rows.LIVE_DEPENDENCY_SKIP.error,'');assert.equal(rows.LIVE_DEPENDENCY_SKIP.rows.find(row=>row.key==='live3').status,'done');
 assert.equal(rows.GEN_PERSIST_RACE.persisted,'AUTHOR NEW BODY');assert.ok(rows.GEN_PERSIST_RACE.drafts.includes('AI GENERATED BODY'));
});
