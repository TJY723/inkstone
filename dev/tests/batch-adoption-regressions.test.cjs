const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createPhase1Env}=require('./helpers/phase1-env.cjs');

test('batch adoption is idempotent under repeated IDs and concurrent retries',async()=>{
 const {ctx}=await createPhase1Env(),nid=await ctx.dbAdd('novels',{title:'Idempotence'});
 const batch=await ctx.COLLAB.createBatchDrafts(nid,[{targetStore:'entities',kind:'character',title:'Unique',text:'Fact'}],'repeat');
 const ids=[batch.items[0].id,batch.items[0].id];
 await Promise.all([ctx.commitBatchAdoption(nid,batch.batchId,ids),ctx.commitBatchAdoption(nid,batch.batchId,ids)]);
 assert.equal((await ctx.dbBy('entities','novelId',nid)).length,1);
 assert.equal((await ctx.dbGet('drafts',ids[0])).status,'adopted');
});

test('batch candidates preserve expected entity and outline baselines',async()=>{
 const {ctx}=await createPhase1Env(),nid=await ctx.dbAdd('novels',{title:'CAS'});
 const eid=await ctx.dbAdd('entities',{novelId:nid,name:'Author',description:'New fact'});
 const oid=await ctx.dbAdd('outline',{novelId:nid,title:'Author plan',summary:'New plan'});
 const batch=await ctx.COLLAB.createBatchDrafts(nid,[{targetStore:'entities',entityId:eid,text:'Old suggestion',expectedDescription:'Old fact'},{targetStore:'outline',outlineId:oid,text:'Old suggestion',expectedSummary:'Old plan'}],'cas');
 const result=await ctx.commitBatchAdoption(nid,batch.batchId,batch.items.map(x=>x.id));
 assert.equal(result.aborted,true);
 assert.equal((await ctx.dbGet('entities',eid)).description,'New fact');
 assert.equal((await ctx.dbGet('outline',oid)).title,'Author plan');
 assert.equal((await ctx.dbGet('outline',oid)).summary,'New plan');
});

test('per-item adoption rejects a whole conflicting chapter and keeps independent chapters',async()=>{
 const {ctx}=await createPhase1Env(),nid=await ctx.dbAdd('novels',{title:'Atomic chapters'});
 const a=await ctx.dbAdd('chapters',{novelId:nid,title:'A',content:'abcdef'}),b=await ctx.dbAdd('chapters',{novelId:nid,title:'B',content:'uvwxyz'});
 const batch=await ctx.COLLAB.createBatchDrafts(nid,[{chapterId:a,start:0,end:1,originalSnippet:'a',text:'A'},{chapterId:a,start:2,end:3,originalSnippet:'WRONG',text:'C'},{chapterId:b,start:0,end:1,originalSnippet:'u',text:'U'}]);
 const result=await ctx.commitBatchAdoption(nid,batch.batchId,batch.items.map(x=>x.id),{atomicMode:'per_item'});
 assert.deepEqual(Array.from(result.appliedIds),[batch.items[2].id]);
 assert.equal((await ctx.dbGet('chapters',a)).content,'abcdef');
 assert.equal((await ctx.dbGet('chapters',b)).content,'Uvwxyz');
 assert.equal((await ctx.dbGet('drafts',batch.items[0].id)).status,'ready');
});

for(const window of ['read','write'])test(`input during IDB ${window} window survives adoption and later saves`,async()=>{
 const {ctx}=await createPhase1Env(),nid=await ctx.dbAdd('novels',{title:'Race'});
 const cid=await ctx.dbAdd('chapters',{novelId:nid,title:'Chapter',content:'Original'});
 await ctx.selectNovel(nid);ctx.S.view='write';ctx.S.chapter=ctx.S.chapters.find(x=>x.id===cid);
 const batch=await ctx.COLLAB.createBatchDrafts(nid,[{chapterId:cid,text:'Candidate',expectedContent:'Original'}]);
 const db=await ctx.openDB(),transaction=db.transaction.bind(db);let injected=false;
 db.transaction=(stores,mode,...rest)=>{
  const tx=transaction(stores,mode,...rest);
  if(mode==='readwrite'&&Array.isArray(stores)&&stores.includes('drafts')&&stores.includes('chapters')){
   const objectStore=tx.objectStore.bind(tx);
   tx.objectStore=name=>{
    const store=objectStore(name),method=window==='read'?'get':'put';
    if(name===(window==='read'?'novels':'chapters')){
     const original=store[method].bind(store);
     store[method]=(...args)=>{const req=original(...args);req.addEventListener('success',()=>{
      if(!injected){injected=true;ctx.S.chapter.content='Latest author input';ctx.document.querySelector('#w-body').value='Latest author input';ctx.scheduleSave(ctx.S.chapter);}
     });return req;};
    }return store;
   };
  }return tx;
 };
 await ctx.commitBatchAdoption(nid,batch.batchId,batch.items.map(x=>x.id));
 assert.equal(injected,true);assert.equal(ctx.S.chapter.content,'Latest author input');
 assert.equal(ctx.document.querySelector('#w-body').value,'Latest author input');
 await ctx.flushEditor();assert.equal((await ctx.dbGet('chapters',cid)).content,'Latest author input');
});

test('legacy candidate provenance is normalized for reads and excluded from generation',async()=>{
 const {ctx}=await createPhase1Env(),nid=await ctx.dbAdd('novels',{title:'Legacy'});
 const id=await ctx.dbAdd('entities',{novelId:nid,kind:'character',name:'Unconfirmed guess',description:'Guess',imported:true,aiMade:true});
 await ctx.selectNovel(nid);
 assert.equal(ctx.S.entities.find(x=>x.id===id).authority,'candidate_reference');
 let prompt='';ctx.aiGenerate=async req=>{prompt=req.user;return 'Setting';};
 await ctx.GEN.save(nid,{seed:'Author idea'});await ctx.GEN.run(nid,'setting');
 assert.equal(prompt.includes('Unconfirmed guess'),false);
});

test('malformed ranges never become full chapter replacement',async()=>{
 const {ctx}=await createPhase1Env(),nid=await ctx.dbAdd('novels',{title:'Range'});
 const cid=await ctx.dbAdd('chapters',{novelId:nid,title:'A',content:'abcdef'});
 for(const range of [{start:1,end:'3'},{start:1},{end:3},{start:NaN,end:3},{start:null,end:null}]){
  const batch=await ctx.COLLAB.createBatchDrafts(nid,[{chapterId:cid,...range,text:'Replace'}]);
  const result=await ctx.commitBatchAdoption(nid,batch.batchId,batch.items.map(x=>x.id));
  assert.equal(result.aborted,true);assert.equal((await ctx.dbGet('chapters',cid)).content,'abcdef');
 }
});

test('concurrent state changes append atomically and reject missing relationship targets',async()=>{
 const {ctx}=await createPhase1Env(),nid=await ctx.dbAdd('novels',{title:'State'});
 const cid=await ctx.dbAdd('chapters',{novelId:nid,title:'A',content:'Original'});
 const eid=await ctx.dbAdd('entities',{novelId:nid,name:'Author',description:'Preserve me'});
 await Promise.all(['one','two'].map(id=>ctx.recordEntityStateChange(eid,{id,chapterId:cid,summary:id})));
 const entity=await ctx.dbGet('entities',eid);
 assert.deepEqual(Array.from(entity.stateHistory,x=>x.id).sort(),['one','two']);
 assert.equal(entity.description,'Preserve me');
 await assert.rejects(ctx.recordEntityStateChange(eid,{chapterId:cid,relationshipPatches:[{entityId:9999}]}),/不存在/);
});
