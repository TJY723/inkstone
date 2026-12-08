const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createPhase1Env}=require('./helpers/phase1-env.cjs');
const plain=x=>JSON.parse(JSON.stringify(x));
async function setup(){const env=await createPhase1Env();env.nid=await env.ctx.dbAdd('novels',{title:'Book'});return env;}
test('agent mutation API exists and rejects content or arbitrary authority writes',async()=>{
 const {ctx,nid}=await setup();assert.equal(typeof ctx.commitAgentMutation,'function');
 await assert.rejects(ctx.commitAgentMutation(nid,'bad',[{store:'chapters',patch:{content:'Overwrite'}}]),/字段|正文/);
 await assert.rejects(ctx.commitAgentMutation(nid,'bad2',[{store:'notes',patch:{authority:'user_confirmed'}}]),/字段/);
});
test('concurrent stable operation key creates once and returns persisted records',async()=>{
 const {ctx,nid}=await setup();const changes=[{store:'notes',patch:{title:'Note',body:'Fact'}}];
 const [a,b]=await Promise.all([ctx.commitAgentMutation(nid,'step',changes),ctx.commitAgentMutation(nid,'step',changes)]);
 assert.equal((await ctx.dbBy('notes','novelId',nid)).length,1);assert.equal(a.receiptId,b.receiptId);assert.equal(b.replayed,true);assert.deepEqual(plain(a.records),plain(b.records));
});
test('mutation CAS and cross novel target checks roll back the entire operation',async()=>{
 const {ctx,nid}=await setup(),other=await ctx.dbAdd('novels',{title:'Other'}),id=await ctx.dbAdd('notes',{novelId:nid,title:'A',body:'Author'});
 await assert.rejects(ctx.commitAgentMutation(nid,'cas',[{store:'ideas',patch:{text:'First'}},{store:'notes',id,patch:{body:'AI'},expected:{body:'Old'}}]),/变化|并发|基线/);
 assert.equal((await ctx.dbBy('ideas','novelId',nid)).length,0);
 await assert.rejects(ctx.commitAgentMutation(nid,'cross',[{store:'novels',id:other,patch:{title:'Hijack'}}]),/作品/);
});
test('receipt write failure rolls back business writes',async()=>{
 const {ctx,nid}=await setup(),db=await ctx.openDB(),transaction=db.transaction.bind(db);
 db.transaction=(stores,...args)=>{const tx=transaction(stores,...args),objectStore=tx.objectStore.bind(tx);tx.objectStore=name=>{const table=objectStore(name);if(name==='drafts'){const add=table.add.bind(table);table.add=value=>{if(value.intent==='agent-receipt')throw new Error('receipt failure');return add(value);};}return table;};return tx;};
 await assert.rejects(ctx.commitAgentMutation(nid,'fail',[{store:'notes',patch:{body:'Lost'}}]),/receipt failure/);
 assert.equal((await ctx.dbBy('notes','novelId',nid)).length,0);
});
test('undo redo are atomic idempotent and refuse later author edits',async()=>{
 const {ctx,nid}=await setup(),id=await ctx.dbAdd('notes',{novelId:nid,title:'A',body:'Before'});
 const r=await ctx.commitAgentMutation(nid,'edit',[{store:'notes',id,patch:{body:'After'},expected:{body:'Before'}},{store:'ideas',patch:{text:'Added'}}]);
 await ctx.undoAgentMutation(nid,r.receiptId);await ctx.undoAgentMutation(nid,r.receiptId);assert.equal((await ctx.dbGet('notes',id)).body,'Before');assert.equal((await ctx.dbBy('ideas','novelId',nid)).length,0);
 await ctx.redoAgentMutation(nid,r.receiptId);await ctx.redoAgentMutation(nid,r.receiptId);assert.equal((await ctx.dbGet('notes',id)).body,'After');
 await ctx.dbPut('notes',{...(await ctx.dbGet('notes',id)),title:'Author new title'});await assert.rejects(ctx.undoAgentMutation(nid,r.receiptId),/变化|修改|冲突/);
 assert.equal((await ctx.dbBy('ideas','novelId',nid)).length,1);
});
test('notes timeline candidates remain isolated and adoption carries evidence and receipt',async()=>{
 const {ctx,nid}=await setup(),cid=await ctx.dbAdd('chapters',{novelId:nid,title:'A',content:'Source quote'});
 const evidence=[{sourceChapterId:cid,sourceChapterIndex:0,sourceQuote:'Source',sourceStart:0,sourceEnd:6}];
 const b=await ctx.COLLAB.createBatchDrafts(nid,['notes','timeline'].map(targetStore=>({targetStore,intent:'import-analysis',title:'Extract',text:'Fact',sourceChapterId:cid,evidence,authority:'candidate_reference',origin:'ai_extracted'})));
 assert.equal((await ctx.dbBy('notes','novelId',nid)).length,0);assert.equal((await ctx.dbGet('drafts',b.items[0].id)).authority,'candidate_reference');
 const r=await ctx.commitBatchAdoption(nid,b.batchId,b.items.map(x=>x.id));assert.ok(r.receiptId);
 const note=(await ctx.dbBy('notes','novelId',nid))[0],event=(await ctx.dbBy('timeline','novelId',nid))[0];assert.equal(note.body,'Fact');assert.equal(event.description,'Fact');assert.equal(event.chapterId,cid);assert.equal(note.authority,'user_confirmed');assert.equal(note.origin,'ai_extracted');assert.deepEqual(plain(note.evidence),evidence);
 assert.equal(typeof note.compositionKey,'number');assert.equal((await ctx.commitBatchAdoption(nid,b.batchId,b.items.map(x=>x.id))).receiptId,null);
 await ctx.undoAgentMutation(nid,r.receiptId);assert.equal((await ctx.dbBy('notes','novelId',nid)).length,0);await ctx.redoAgentMutation(nid,r.receiptId);assert.equal((await ctx.dbBy('notes','novelId',nid)).length,1);
});
test('adoption rejects source from another novel and stale notes baseline',async()=>{
 const {ctx,nid}=await setup(),other=await ctx.dbAdd('novels',{title:'Other'}),cid=await ctx.dbAdd('chapters',{novelId:other,content:'Other'}),noteId=await ctx.dbAdd('notes',{novelId:nid,body:'New'});
 for(const item of [{targetStore:'notes',text:'Cross',sourceChapterId:cid},{targetStore:'notes',noteId,text:'Old',expectedBody:'Old'}]){const b=await ctx.COLLAB.createBatchDrafts(nid,[item]);const r=await ctx.commitBatchAdoption(nid,b.batchId,b.items.map(x=>x.id));assert.equal(r.aborted,true);}
 assert.equal((await ctx.dbGet('notes',noteId)).body,'New');
});
test('chapter batch undo redo retains history and monotonically increments content version',async()=>{
 const {ctx,nid}=await setup(),cid=await ctx.dbAdd('chapters',{novelId:nid,title:'A',content:'Original',contentVersion:1});
 const b=await ctx.COLLAB.createBatchDrafts(nid,[{chapterId:cid,text:'Candidate',expectedContent:'Original'}]);const r=await ctx.commitBatchAdoption(nid,b.batchId,b.items.map(x=>x.id));assert.ok(r.receiptId);
 await ctx.undoAgentMutation(nid,r.receiptId);let ch=await ctx.dbGet('chapters',cid);assert.equal(ch.content,'Original');assert.equal(ch.contentVersion,3);assert.equal(ch.summaryStale,true);
 await ctx.redoAgentMutation(nid,r.receiptId);ch=await ctx.dbGet('chapters',cid);assert.equal(ch.content,'Candidate');assert.equal(ch.contentVersion,4);assert.ok((await ctx.dbBy('revisions','chapterId',cid)).length>=4);
});
test('create novel transaction is idempotent and undo refuses subsequent content',async()=>{
 const {ctx}=await setup();assert.equal(typeof ctx.commitAgentCreateNovel,'function');const info={title:'Created',genre:'Fantasy',premise:'Seed',firstChapterTitle:'Opening'};
 const [a,b]=await Promise.all([ctx.commitAgentCreateNovel('create-1',info),ctx.commitAgentCreateNovel('create-1',info)]);assert.equal(a.novelId,b.novelId);assert.equal(b.replayed,true);assert.equal((await ctx.dbGet('novels',a.novelId)).generation.seed,'Seed');assert.equal((await ctx.dbGet('chapters',a.chapterId)).content,'');
 await ctx.dbPut('chapters',{...(await ctx.dbGet('chapters',a.chapterId)),content:'Later author words'});await assert.rejects(ctx.undoAgentMutation(a.novelId,a.receiptId),/变化|修改|冲突|内容/);
});
test('backup clone receipts refer to clone and undo never edits original book',async()=>{
 const {ctx,nid}=await setup();const r=await ctx.commitAgentMutation(nid,'backup',[{store:'notes',patch:{title:'Clone note',body:'Fact'}}]);
 const backup=await ctx.exportAll(),result=await ctx.commitImportedRows(ctx.validateBackup(backup));const cloneId=result.novelIds[0];const receipt=(await ctx.dbBy('drafts','novelId',cloneId)).find(x=>x.intent==='agent-receipt');await ctx.undoAgentMutation(cloneId,receipt.id);
 assert.equal((await ctx.dbBy('notes','novelId',cloneId)).length,0);assert.equal((await ctx.dbBy('notes','novelId',nid)).length,1);assert.notEqual(receipt.id,r.receiptId);
});
test('generation chapter plan edits require a matching baseline and preserve stable plan identity',async()=>{
 const {ctx,nid}=await setup(),cid=await ctx.dbAdd('chapters',{novelId:nid,content:''});const generation={seed:'Seed',chapters:[{key:'c1',chapterId:cid,title:'Old',summary:'Before',status:'pending'}]};await ctx.dbPut('novels',{...(await ctx.dbGet('novels',nid)),generation});
 await assert.rejects(ctx.commitAgentMutation(nid,'unsafe-plan',[{store:'novels',patch:{generation:{chapters:[{...generation.chapters[0],title:'New'}]}}}]),/基线/);
 const r=await ctx.commitAgentMutation(nid,'safe-plan',[{store:'novels',patch:{generation:{chapters:[{...generation.chapters[0],title:'New'}]}},expected:{generation}}]);assert.ok(r.receiptId);assert.equal((await ctx.dbGet('novels',nid)).generation.chapters[0].title,'New');
 await assert.rejects(ctx.commitAgentMutation(nid,'unsafe-status',[{store:'novels',patch:{generation:{chapters:[{...generation.chapters[0],status:'done'}]}},expected:{generation:(await ctx.dbGet('novels',nid)).generation}}]),/字段|身份|规划/);
});
test('create novel undo archives parent, hides it from list, and restores original ids',async()=>{
 const {ctx}=await setup();const r=await ctx.commitAgentCreateNovel('archive',{title:'Archive'});await ctx.undoAgentMutation(r.novelId,r.receiptId);assert.equal((await ctx.dbGet('novels',r.novelId)).archived,true);await ctx.loadNovels();assert.equal(ctx.S.novels.some(n=>n.id===r.novelId),false);assert.equal(await ctx.dbGet('chapters',r.chapterId),undefined);await ctx.redoAgentMutation(r.novelId,r.receiptId);assert.equal((await ctx.dbGet('novels',r.novelId)).archived,undefined);assert.ok(await ctx.dbGet('chapters',r.chapterId));
});
test('duplicate updates to one record produce one reversible receipt snapshot',async()=>{
 const {ctx,nid}=await setup(),id=await ctx.dbAdd('notes',{novelId:nid,title:'Before',body:'Before'});const r=await ctx.commitAgentMutation(nid,'two-fields',[{store:'notes',id,patch:{title:'After'}},{store:'notes',id,patch:{body:'After'}}]);await ctx.undoAgentMutation(nid,r.receiptId);assert.equal((await ctx.dbGet('notes',id)).title,'Before');assert.equal((await ctx.dbGet('notes',id)).body,'Before');
});
test('stale source evidence and missing novel reject adoption instead of accepting stale reference',async()=>{
 const {ctx,nid}=await setup(),cid=await ctx.dbAdd('chapters',{novelId:nid,content:'Author changed'});const b=await ctx.COLLAB.createBatchDrafts(nid,[{targetStore:'notes',text:'Extract',sourceChapterId:cid,evidence:[{sourceChapterId:cid,sourceStart:0,sourceEnd:3,sourceQuote:'Old'}]}]);assert.equal((await ctx.commitBatchAdoption(nid,b.batchId,b.items.map(x=>x.id))).aborted,true);
 await ctx.dbDel('novels',nid);assert.equal((await ctx.commitBatchAdoption(nid,b.batchId,b.items.map(x=>x.id))).aborted,true);
});
for(const window of ['read','write'])test(`undo preserves author input arriving during the IDB ${window} window`,async()=>{
 const {ctx,nid}=await setup(),cid=await ctx.dbAdd('chapters',{novelId:nid,title:'A',content:'Original',contentVersion:1});const b=await ctx.COLLAB.createBatchDrafts(nid,[{chapterId:cid,text:'Candidate',expectedContent:'Original'}]);const r=await ctx.commitBatchAdoption(nid,b.batchId,b.items.map(x=>x.id));await ctx.selectNovel(nid);ctx.S.view='write';ctx.S.chapter=ctx.S.chapters.find(x=>x.id===cid);
 const db=await ctx.openDB(),transaction=db.transaction.bind(db);let injected=false;db.transaction=(stores,mode,...args)=>{const tx=transaction(stores,mode,...args);if(mode==='readwrite'&&Array.isArray(stores)&&stores.includes('revisions')&&stores.includes('drafts')){const objectStore=tx.objectStore.bind(tx);tx.objectStore=name=>{const table=objectStore(name),method=window==='read'?'get':'put';if(name==='chapters'){const original=table[method].bind(table);table[method]=(...args)=>{const req=original(...args);req.addEventListener('success',()=>{if(!injected){injected=true;ctx.S.chapter.content='Latest author input';ctx.document.querySelector('#w-body').value='Latest author input';ctx.scheduleSave(ctx.S.chapter);}});return req;};}return table;};}return tx;};
 if(window==='read')await assert.rejects(ctx.undoAgentMutation(nid,r.receiptId),/输入|修改|冲突/);else await ctx.undoAgentMutation(nid,r.receiptId);
 assert.equal(injected,true);assert.equal(ctx.S.chapter.content,'Latest author input');assert.equal(ctx.document.querySelector('#w-body').value,'Latest author input');await ctx.flushEditor();assert.equal((await ctx.dbGet('chapters',cid)).content,'Latest author input');
});
test('batch receipt failure rolls back prose references and adoption statuses',async()=>{
 const {ctx,nid}=await setup(),cid=await ctx.dbAdd('chapters',{novelId:nid,title:'A',content:'Original'}),b=await ctx.COLLAB.createBatchDrafts(nid,[{chapterId:cid,text:'Candidate'},{targetStore:'notes',text:'Note'}]);const db=await ctx.openDB(),transaction=db.transaction.bind(db);db.transaction=(stores,...args)=>{const tx=transaction(stores,...args),objectStore=tx.objectStore.bind(tx);tx.objectStore=name=>{const table=objectStore(name);if(name==='drafts'){const add=table.add.bind(table);table.add=row=>{if(row.intent==='batch-receipt')throw new Error('batch receipt failure');return add(row);};}return table;};return tx;};await assert.rejects(ctx.commitBatchAdoption(nid,b.batchId,b.items.map(x=>x.id)),/batch receipt failure/);assert.equal((await ctx.dbGet('chapters',cid)).content,'Original');assert.equal((await ctx.dbBy('notes','novelId',nid)).length,0);assert.equal((await ctx.dbGet('drafts',b.items[0].id)).status,'ready');
});
test('undone note receipt and archived creation can be cloned and restored without touching old book',async()=>{
 const {ctx,nid}=await setup(),r=await ctx.commitAgentMutation(nid,'deleted-backup',[{store:'notes',patch:{body:'Restore clone'}}]);await ctx.undoAgentMutation(nid,r.receiptId);let imported=await ctx.commitImportedRows(ctx.validateBackup(await ctx.exportAll())),cloneId=imported.novelIds[0],receipt=(await ctx.dbBy('drafts','novelId',cloneId)).find(x=>x.operationKey==='deleted-backup');await ctx.redoAgentMutation(cloneId,receipt.id);assert.equal((await ctx.dbBy('notes','novelId',cloneId))[0].body,'Restore clone');assert.equal((await ctx.dbBy('notes','novelId',nid)).length,0);
 const created=await ctx.commitAgentCreateNovel('created-backup',{title:'Created'});await ctx.undoAgentMutation(created.novelId,created.receiptId);imported=await ctx.commitImportedRows(ctx.validateBackup(await ctx.exportAll()));const novels=await ctx.dbAll('novels'),clonedCreation=novels.find(n=>imported.novelIds.includes(n.id)&&n.agentOperationKey==='created-backup');receipt=(await ctx.dbBy('drafts','novelId',clonedCreation.id)).find(x=>x.creation);await ctx.redoAgentMutation(clonedCreation.id,receipt.id);assert.equal((await ctx.dbBy('chapters','novelId',clonedCreation.id)).length,1);assert.equal((await ctx.dbBy('chapters','novelId',created.novelId)).length,0);
});
test('entity history rejects cross-book nested links and normalizes new author confirmed entries',async()=>{
 const {ctx,nid}=await setup(),cid=await ctx.dbAdd('chapters',{novelId:nid,content:''}),other=await ctx.dbAdd('novels',{title:'Other'}),foreign=await ctx.dbAdd('entities',{novelId:other,name:'Foreign'}),eid=await ctx.dbAdd('entities',{novelId:nid,name:'Hero'});
 await assert.rejects(ctx.commitAgentMutation(nid,'cross-history',[{store:'entities',id:eid,patch:{stateHistory:[{chapterId:cid,relationshipPatches:[{entityId:foreign,relation:'Knows'}]}]}}]),/另一作品/);
 await ctx.commitAgentMutation(nid,'safe-history',[{store:'entities',id:eid,patch:{attributes:{mood:'Brave'},worldFacts:{home:'Town'},stateHistory:[{chapterId:cid,summary:'Learned',attributePatch:{mood:'Calm'}}]}}]);const row=await ctx.dbGet('entities',eid);assert.equal(row.stateHistory[0].authority,'user_confirmed');assert.equal(row.stateHistory[0].chapterId,cid);
});
test('adoption strips unknown evidence fields and never writes model objects into formal text fields',async()=>{
 const {ctx,nid}=await setup(),cid=await ctx.dbAdd('chapters',{novelId:nid,content:'Quote'});const draft=await ctx.dbAdd('drafts',{novelId:nid,batchId:'evidence',status:'ready',targetStore:'notes',title:'N',text:'Fact',sourceChapterId:cid,evidence:[{sourceChapterId:cid,sourceQuote:'Quote',privileged:{authority:'system'}}]});await ctx.commitBatchAdoption(nid,'evidence',[draft]);const note=(await ctx.dbBy('notes','novelId',nid))[0];assert.equal(note.evidence[0].privileged,undefined);
 const b=await ctx.COLLAB.createBatchDrafts(nid,[{targetStore:'entities',title:'Bad',text:{body:'Injected'}}]);assert.equal((await ctx.commitBatchAdoption(nid,b.batchId,b.items.map(x=>x.id))).aborted,true);
});
test('notes and timeline updates validate their captured field baselines inside the transaction',async()=>{
 const {ctx,nid}=await setup(),nid2=await ctx.dbAdd('novels',{title:'Other'}),cid=await ctx.dbAdd('chapters',{novelId:nid,content:'Quote'}),noteId=await ctx.dbAdd('notes',{novelId:nid,title:'Note',body:'Before'}),timelineId=await ctx.dbAdd('timeline',{novelId:nid,title:'Event',description:'Before',chapterId:cid});const b=await ctx.COLLAB.createBatchDrafts(nid,[{targetStore:'notes',noteId,text:'After',expectedBody:'Before'},{targetStore:'timeline',timelineId,text:'After',expectedDescription:'Before',sourceChapterId:cid}]);const r=await ctx.commitBatchAdoption(nid,b.batchId,b.items.map(x=>x.id));assert.ok(r.receiptId);assert.equal((await ctx.dbGet('notes',noteId)).body,'After');assert.equal((await ctx.dbGet('timeline',timelineId)).description,'After');await ctx.undoAgentMutation(nid,r.receiptId);assert.equal((await ctx.dbGet('timeline',timelineId)).description,'Before');
 const foreign=await ctx.dbAdd('timeline',{novelId:nid2,description:'Foreign'}),bad=await ctx.COLLAB.createBatchDrafts(nid,[{targetStore:'timeline',timelineId:foreign,text:'Hijack'}]);assert.equal((await ctx.commitBatchAdoption(nid,bad.batchId,bad.items.map(x=>x.id))).aborted,true);
});
test('compose stable task keys replay persisted candidates without another model request',async()=>{
 const {ctx,nid}=await setup();let calls=0;ctx.aiGenerate=async()=>{calls++;return JSON.stringify({kind:'note',title:'Candidate',text:'Generated once'});};const input={instruction:'Write a note',type:'note',taskKey:'compose-stable'};const [a,b]=await Promise.all([ctx.COLLAB.compose(nid,input),ctx.COLLAB.compose(nid,input)]);assert.equal(a.draftId,b.draftId);assert.equal(calls,1);assert.equal((await ctx.dbGet('drafts',a.draftId)).operationKey,'compose-stable');await ctx.COLLAB.compose(nid,input);assert.equal(calls,1);
});
test('replayed mutation records stay identical when several fields of one object were changed',async()=>{
 const {ctx,nid}=await setup(),id=await ctx.dbAdd('notes',{novelId:nid,body:'Before'}),changes=[{store:'notes',id,patch:{title:'After'}},{store:'notes',id,patch:{body:'After'}}];const first=await ctx.commitAgentMutation(nid,'same-record-results',changes),retry=await ctx.commitAgentMutation(nid,'same-record-results',changes);assert.deepEqual(plain(first.records),plain(retry.records));
});
test('novel selection notifies session only after all new collections are committed',async()=>{
 const {ctx,nid}=await setup(),cid=await ctx.dbAdd('chapters',{novelId:nid,title:'A',content:'A'});let switched=0;ctx.agentSwitchNovel=async id=>{switched++;assert.equal(id,nid);assert.equal(ctx.S.novel.id,nid);assert.equal(ctx.S.chapters[0].id,cid);};await ctx.selectNovel(nid);await ctx.selectNovel(nid);assert.equal(switched,1);
});
test('undoing creation refuses deleting a chapter when author input arrives during the delete request',async()=>{
 const {ctx}=await setup(),r=await ctx.commitAgentCreateNovel('creation-delete-input',{title:'Creation'});await ctx.selectNovel(r.novelId);ctx.S.view='write';const db=await ctx.openDB(),transaction=db.transaction.bind(db);let injected=false;db.transaction=(stores,mode,...args)=>{const tx=transaction(stores,mode,...args);if(mode==='readwrite'&&Array.isArray(stores)&&stores.includes('revisions')){const objectStore=tx.objectStore.bind(tx);tx.objectStore=name=>{const table=objectStore(name);if(name==='chapters'){const del=table.delete.bind(table);table.delete=(...args)=>{const req=del(...args);req.addEventListener('success',()=>{if(!injected){injected=true;ctx.S.chapter.content='Do not delete these words';ctx.scheduleSave(ctx.S.chapter);}});return req;};}return table;};}return tx;};await assert.rejects(ctx.undoAgentMutation(r.novelId,r.receiptId),/输入|修改|冲突/);assert.equal(injected,true);await ctx.flushEditor();assert.equal((await ctx.dbGet('chapters',r.chapterId)).content,'Do not delete these words');assert.equal((await ctx.dbGet('drafts',r.receiptId)).status,'applied');
});
test('editing an existing formal record preserves earlier provenance when candidate has no new evidence',async()=>{
 const {ctx,nid}=await setup(),cid=await ctx.dbAdd('chapters',{novelId:nid,content:'Quote'}),evidence=[{sourceChapterId:cid,sourceQuote:'Quote'}],id=await ctx.dbAdd('notes',{novelId:nid,body:'Before',origin:'imported_original',evidence});const b=await ctx.COLLAB.createBatchDrafts(nid,[{targetStore:'notes',noteId:id,text:'After',expectedBody:'Before'}]);await ctx.commitBatchAdoption(nid,b.batchId,b.items.map(x=>x.id));const note=await ctx.dbGet('notes',id);assert.deepEqual(plain(note.evidence),evidence);assert.equal(note.origin,'imported_original');
});
test('content CAS checks actual prose even when stale persisted hash metadata matches the candidate',async()=>{
 const {ctx,nid}=await setup(),hash=ctx.contentFingerprint('Original'),cid=await ctx.dbAdd('chapters',{novelId:nid,title:'A',content:'Author changed',contentHash:hash,contentVersion:1});const b=await ctx.COLLAB.createBatchDrafts(nid,[{chapterId:cid,text:'Candidate',baseRevisionHash:hash}]);assert.equal((await ctx.commitBatchAdoption(nid,b.batchId,b.items.map(x=>x.id))).aborted,true);await assert.rejects(ctx.commitAgentMutation(nid,'hash-cas',[{store:'chapters',id:cid,patch:{title:'AI'},expected:{hash}}]),/基线|变化/);const r=await ctx.commitAgentMutation(nid,'actual-hash',[{store:'chapters',id:cid,patch:{title:'Safe'},expected:{hash:ctx.contentFingerprint('Author changed')}}]);assert.ok(r.receiptId);
});
test('agent-created outline rows follow the existing per-novel ordering architecture',async()=>{
 const {ctx,nid}=await setup();await ctx.dbAdd('outline',{novelId:nid,title:'First',orderNum:1});const r=await ctx.commitAgentMutation(nid,'ordered-outline',[{store:'outline',patch:{title:'Second',summary:'Plan'}}]);assert.equal((await ctx.dbGet('outline',r.records[0].id)).orderNum,2);
});
