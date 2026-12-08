const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createPhase1Env}=require('./helpers/phase1-env.cjs');
test('chapter-plan sync rejects cross-book chapter and outline links atomically',async()=>{
 const {ctx}=await createPhase1Env(),a=await ctx.createNovel({title:'A'}),b=await ctx.dbAdd('novels',{title:'B'});
 const foreign=await ctx.dbAdd('chapters',{novelId:b,title:'Foreign',content:'Other book'});
 const outline=await ctx.dbAdd('outline',{novelId:b,title:'Other plan'});
 await assert.rejects(ctx.syncChapterPlan(a,'key',{title:'Bad',summary:'Bad',chapterId:foreign}),/不属于|关联/);
 await assert.rejects(ctx.syncChapterPlan(a,'key',{title:'Bad',summary:'Bad',outlineId:outline}),/不属于|关联/);
 assert.equal((await ctx.dbBy('outline','novelId',a)).length,0);
});
test('outline adoption keeps stable chapter plan link and tracks actual content version',async()=>{
 const {ctx}=await createPhase1Env(),nid=await ctx.createNovel({title:'Outline links'});
 await ctx.GEN.save(nid,{chapters:[{key:'linked',title:'A',summary:'Plan',status:'pending'}]});
 const oid=await ctx.dbAdd('outline',{novelId:nid,generationKey:'linked',level:'chapter',title:'A',summary:'Plan'});
 const node=await ctx.dbGet('outline',oid),cid=await ctx.commitOutlineChapter(node,'New body',null);
 const chapter=await ctx.dbGet('chapters',cid);
 assert.equal(chapter.generationKey,'linked');assert.equal(chapter.planSummary,'Plan');assert.equal(chapter.contentVersion,1);assert.equal(chapter.contentHash,ctx.contentFingerprint('New body'));
 assert.equal((await ctx.dbGet('novels',nid)).generation.chapters[0].chapterId,cid);
});
test('draft transfer increments content version and invalidates semantic summary',async()=>{
 const {ctx}=await createPhase1Env();vm.runInContext(fs.readFileSync(path.join(__dirname,'../../app/js/11-view-extra.js'),'utf8'),ctx);
 const nid=await ctx.createNovel({title:'Transfer'}),cid=await ctx.dbAdd('chapters',{novelId:nid,title:'A',content:'Before',contentVersion:4,contentHash:ctx.contentFingerprint('Before'),planSummary:'Plan',actualSummary:'Old summary',summaryStale:false});
 const did=await ctx.dbAdd('drafts',{novelId:nid,text:'Appended'});
 await ctx.transferTextToChapter('drafts',did,nid,{id:cid,content:'Before'});
 const chapter=await ctx.dbGet('chapters',cid);
 assert.equal(chapter.contentVersion,5);assert.equal(chapter.contentHash,ctx.contentFingerprint(chapter.content));assert.equal(chapter.summaryStale,true);assert.equal(chapter.planDrift,true);
});

test('backup remaps deleted objects retained only in undo receipts without restoring them prematurely',async()=>{
 const {ctx}=await createPhase1Env(),nid=await ctx.createNovel({title:'Undo backup'});
 await ctx.dbAdd('drafts',{novelId:nid,intent:'agent-receipt',status:'undone',payload:{changes:[{store:'notes',id:42,before:null,after:{store:'notes',id:42,novelId:nid,title:'Deleted note',body:'Recoverable'}}]}});
 const data={};for(const table of ['novels','chapters','entities','notes','outline','prompts','revisions','drafts','ideas','timeline'])data[table]=await ctx.dbAll(table);
 const result=await ctx.commitImportedRows(ctx.validateBackup({version:3,data}));
 const receipt=(await ctx.dbBy('drafts','novelId',result.novelIds[0]))[0],change=receipt.payload.changes[0];
 assert.ok(Number.isInteger(change.id));assert.equal(change.after.id,change.id);assert.equal(change.after.novelId,result.novelIds[0]);
 assert.equal(await ctx.dbGet('notes',change.id),undefined);
});
test('backup remaps generic batch target ids and rejects cross-book targets',async()=>{
 const {ctx}=await createPhase1Env(),nid=await ctx.createNovel({title:'Generic target'}),noteId=await ctx.dbAdd('notes',{novelId:nid,title:'N',body:'Original'});
 await ctx.dbAdd('drafts',{novelId:nid,intent:'batch',status:'ready',targetStore:'notes',targetId:noteId,text:'Updated'});
 const data={};for(const table of ['novels','chapters','entities','notes','outline','prompts','revisions','drafts','ideas','timeline'])data[table]=await ctx.dbAll(table);
 const result=await ctx.commitImportedRows(ctx.validateBackup({version:3,data}));const clone=(await ctx.dbBy('drafts','novelId',result.novelIds[0]))[0];assert.notEqual(clone.targetId,noteId);assert.equal((await ctx.dbGet('notes',clone.targetId)).novelId,result.novelIds[0]);
 data.notes[0].novelId=result.novelIds[0];data.novels.push(await ctx.dbGet('novels',result.novelIds[0]));assert.throws(()=>ctx.validateBackup({version:3,data}),/另一部/);
});
test('flushing a clean or body-only editor cannot restore stale linked chapter metadata',async()=>{
 const {ctx}=await createPhase1Env(),nid=await ctx.createNovel({title:'Linked editor'}),cid=await ctx.dbAdd('chapters',{novelId:nid,title:'Before',summary:'Old plan',planSummary:'Old plan',content:'Original',generationKey:'linked'});
 await ctx.selectNovel(nid);ctx.S.chapter=ctx.S.chapters.find(c=>c.id===cid);
 await ctx.dbPut('chapters',{...(await ctx.dbGet('chapters',cid)),title:'Fresh title',summary:'Fresh plan',planSummary:'Fresh plan'});
 await ctx.flushEditor();assert.equal((await ctx.dbGet('chapters',cid)).summary,'Fresh plan');
 ctx.S.chapter.content='Author body';ctx.scheduleSave(ctx.S.chapter,'content');await ctx.flushEditor();
 const saved=await ctx.dbGet('chapters',cid);assert.equal(saved.title,'Fresh title');assert.equal(saved.summary,'Fresh plan');assert.equal(saved.content,'Author body');
});
