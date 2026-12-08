const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {IDBFactory}=require('fake-indexeddb');
const {createPhase1Env}=require('./helpers/phase1-env.cjs');
const planRow=(key)=>({key,title:'第'+key+'章',summary:'核对记录',status:'pending'});

test('agent cannot execute two planned chapters under one-chapter authorization',async()=>{
 const {ctx}=await createPhase1Env(),id=await ctx.createNovel({title:'Limited'});
 ctx.S.novel.generation=await ctx.GEN.save(id,{seed:'故意预置两章',chapterCount:2,chapterWords:800,chapters:[planRow('1'),planRow('2')]});
 let requests=0;ctx.aiGenerate=async()=>{requests++;return '不该请求';};
 const step=ctx.agentPrepareStep(ctx.agentMakeStep('start_generation_flow',{stage:'body',chapterCount:1,chapterWords:800}),ctx.agentEnv());
 const msg={id:'limited',plan:{id:'limited-plan',novelId:id,state:'proposed',steps:[step]}};ctx.AGENT.messages.push(msg);
 await ctx.agentConfirmPlan(msg.id);await ctx.agentRunPlan(msg.id);
 assert.equal(step.status,'failed');assert.match(step.error,/授权/);assert.equal(requests,0);assert.equal((await ctx.dbGet('novels',id)).generation.chapterCount,2);
});

test('an approved naming task remains bound to its original chapter after switching chapters',async()=>{
 const {ctx}=await createPhase1Env(),id=await ctx.createNovel({title:'Fixed target'}),one=await ctx.createChapter({title:'First',content:'First body'}),two=await ctx.createChapter({title:'Second',content:'Second body'});
 ctx.S.chapter=ctx.S.chapters.find(ch=>ch.id===one);let request;ctx.genNames=()=>'';ctx.aiGenerate=async req=>{request=req;return '新标题一\n新标题二';};
 const step=ctx.agentPrepareStep(ctx.agentMakeStep('name_chapter',{count:3}),ctx.agentEnv()),msg={id:'naming',plan:{id:'naming-plan',novelId:id,state:'proposed',steps:[step]}};ctx.AGENT.messages.push(msg);
 await ctx.agentConfirmPlan(msg.id);ctx.S.chapter=ctx.S.chapters.find(ch=>ch.id===two);await ctx.agentRunPlan(msg.id);
 assert.equal(step.status,'review',step.error);assert.equal(step.results[0].chapterId,one);assert.equal(request.chapterId,one);assert.match(request.user,/First body/);assert.doesNotMatch(request.user,/Second body/);
});

test('resuming a stopped long chapter still writes its remaining segment after changing the word goal',async()=>{
 const {ctx}=await createPhase1Env(),id=await ctx.createNovel({title:'Long resume'});await ctx.GEN.save(id,{seed:'测试分段恢复',chapterCount:1,chapterWords:8500,chapters:[planRow('1')]});
 let calls=0;ctx.aiGenerate=async req=>{calls++;if(calls===3){const e=new Error('中止第三段');e.name='AbortError';throw e;}if(calls===4){assert.match(req.user,/第 3 段/);assert.match(req.user,/每章约 8500 字/);assert.match(req.user,/本次新增正文目标 3500 字/);}return '段落'+calls;};
 await assert.rejects(ctx.GEN.run(id,'body'),/中止第三段/);let row=(await ctx.dbGet('novels',id)).generation.chapters[0];assert.equal(row.completedParts,2);assert.equal(row.bodyComplete,false);
 await ctx.GEN.save(id,{chapterWords:800});await ctx.GEN.run(id,'body');row=(await ctx.dbGet('novels',id)).generation.chapters[0];assert.equal(calls,4);assert.equal(row.bodyComplete,true);assert.match(row.content,/段落1[\s\S]*段落2[\s\S]*段落4/);
});

test('cross-tab outline edits merge current body and preserve the generation checkpoint',async()=>{
 const indexedDB=new IDBFactory(),a=(await createPhase1Env({indexedDB})).ctx,b=(await createPhase1Env({indexedDB})).ctx;
 const id=await a.createNovel({title:'Merge latest'}),cid=await a.dbAdd('chapters',{novelId:id,title:'Old',summary:'Old plan',planSummary:'Old plan',generationKey:'1',content:'Old body',contentVersion:1});
 await a.GEN.save(id,{chapters:[{...planRow('1'),title:'Old',summary:'Old plan',chapterId:cid}]});
 const get=a.dbGet,by=a.dbBy,stale=await get('chapters',cid);let injected=false;
 a.dbBy=async(...args)=>{const rows=await by(...args);if(args[0]==='chapters'&&!injected){injected=true;await b.saveChapter({...stale,content:'Other tab writes new body'},true);}return rows;};
 a.dbGet=async(store,key)=>store==='chapters'&&key===cid?stale:get(store,key);
 vm.runInContext(fs.readFileSync('app/js/16-view-generation.js','utf8'),a);a.setCrumb=()=>{};
 await b.GEN.save(id,g=>({chapters:g.chapters.map(r=>({...r,content:'Streamed checkpoint',completedParts:1,parameterSnapshot:{temperature:1.2}}))}));
 await a.flowPersist(id,{_chapterEdits:[{key:'1',title:'New',summary:'New plan'}]});
 const chapter=await get('chapters',cid),row=(await get('novels',id)).generation.chapters[0];
 assert.equal(injected,true);assert.equal(chapter.content,'Other tab writes new body');assert.equal(chapter.contentVersion,2);assert.equal(chapter.planSummary,'New plan');assert.equal(row.content,'Streamed checkpoint');assert.equal(row.completedParts,1);assert.equal(row.parameterSnapshot.temperature,1.2);
});
