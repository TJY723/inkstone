const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createPhase1Env}=require('./helpers/phase1-env.cjs');
async function fixture(){
 const env=await createPhase1Env();
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../../app/js/02-ai.js'),'utf8'),env.ctx);
 env.run("AI.cfg={provider:'openai-compatible',endpoint:'http://localhost/v1',model:'fixture'}");
 return env;
}
test('author-provided outlines stay complete in planning or raise a budget error',async()=>{
 const {ctx}=await fixture();
 const outline='闻遥回到南桥。'.repeat(470)+'结局：归潮钟不会再响。';
 const novelId=await ctx.dbAdd('novels',{title:'作者构思',generation:{outline,outlineAuthority:'user_confirmed',setting:'钟声受潮汐限制。',settingAuthority:'user_confirmed'}});
 const context=await ctx.buildNovelContext(novelId,{purpose:'chapters',budgetTokens:10000});
 assert.ok(context.text.includes(outline));
 assert.ok(context.sources.some(source=>source.requiredForPlan&&!source.truncated&&source.layer==='planning'));
 await assert.rejects(ctx.buildNovelContext(novelId,{purpose:'chapters',budgetTokens:1000}),{code:'CONTEXT_BUDGET_EXCEEDED'});
});
test('shared context retrieves historical evidence and notes.body, excludes future and candidates, and records budget',async()=>{
 const {ctx}=await fixture(),nid=await ctx.dbAdd('novels',{title:'Archive',generation:{setting:'Author canon',contextBudget:1800}});
 const ids=[];
 for(let i=1;i<=200;i++)ids.push(await ctx.dbAdd('chapters',{novelId:nid,orderNum:i,title:`Chapter ${i}`,content:i===2?'蓝铜钥匙藏在钟楼第三阶空心石中。':i===190?'FUTURE_ONLY_SECRET':`无关旅程 ${i}`,authority:'author_original'}));
 await ctx.dbAdd('notes',{novelId:nid,title:'工艺资料',body:'蓝铜钥匙齿距三毫米。'});
 await ctx.dbAdd('entities',{novelId:nid,kind:'character',name:'UNCONFIRMED_GUESS',description:'MUST_NOT_USE',aiMade:true,imported:true});
 const other=await ctx.dbAdd('novels',{title:'Other'});await ctx.dbAdd('notes',{novelId:other,title:'Other',body:'CROSS_BOOK_SECRET'});
 assert.equal(typeof ctx.buildNovelContext,'function');
 const result=await ctx.buildNovelContext(nid,{chapterId:ids[179],purpose:'body',query:'蓝铜钥匙',budgetTokens:1800});
 assert.ok(result.text.includes('第三阶'));assert.ok(result.text.includes('三毫米'));
 for(const bad of ['FUTURE_ONLY_SECRET','UNCONFIRMED_GUESS','CROSS_BOOK_SECRET'])assert.equal(result.text.includes(bad),false);
 assert.ok(result.sources.some(x=>x.store==='notes'&&x.id));
 assert.ok(result.budget.estimatedTokens<=result.budget.limit);assert.equal(result.novelId,nid);
});
test('context resolves chapter start/end and flashback without changing real present',async()=>{
 const {ctx}=await fixture(),nid=await ctx.dbAdd('novels',{title:'States'});
 const a=await ctx.dbAdd('chapters',{novelId:nid,orderNum:20,title:'Past',content:'Past'}),b=await ctx.dbAdd('chapters',{novelId:nid,orderNum:50,title:'Death',content:'Death'}),c=await ctx.dbAdd('chapters',{novelId:nid,orderNum:51,title:'After',content:''}),d=await ctx.dbAdd('chapters',{novelId:nid,orderNum:150,title:'Flashback',isFlashback:true,flashbackTargetChapterId:a});
 const eid=await ctx.dbAdd('entities',{novelId:nid,name:'Lin',kind:'character',authority:'user_confirmed',worldFacts:{life:'alive'},stateHistory:[{chapterId:b,phase:'end',worldFactPatch:{life:'dead'},authority:'user_confirmed'}]});
 assert.equal(typeof ctx.buildNovelContext,'function');
 const end=await ctx.buildNovelContext(nid,{chapterId:c,purpose:'body'}),past=await ctx.buildNovelContext(nid,{chapterId:d,purpose:'body'});
 assert.equal(end.entityStates.find(x=>x.entityId===eid).worldFacts.life,'dead');
 assert.equal(past.entityStates.find(x=>x.entityId===eid).worldFacts.life,'alive');
 assert.equal((await ctx.dbGet('entities',eid)).worldFacts.life,'alive');
});
test('actual summary uses semantic extraction with content CAS and preserves planning summary',async()=>{
 const {ctx}=await fixture(),nid=await ctx.dbAdd('novels',{title:'Summary'});
 const cid=await ctx.dbAdd('chapters',{novelId:nid,title:'A',content:'他把蓝铜钥匙藏进空心石。',contentVersion:1,planSummary:'原规划',summaryStale:true});
 assert.equal(typeof ctx.refreshChapterActualSummary,'function');
 ctx.aiGenerate=async()=>JSON.stringify({summary:'钥匙已藏入空心石。',provisionalFacts:[]});
 const saved=await ctx.refreshChapterActualSummary(nid,cid);
 assert.equal(saved.actualSummary,'钥匙已藏入空心石。');assert.equal(saved.planSummary,'原规划');
 await ctx.dbPut('chapters',{...saved,content:'作者改成把钥匙交给林澄。',contentVersion:2,summaryStale:true});
 ctx.aiGenerate=async()=>{const current=await ctx.dbGet('chapters',cid);await ctx.dbPut('chapters',{...current,content:'作者又修改了正文。',contentVersion:3,summaryStale:true});return JSON.stringify({summary:'过期摘要',provisionalFacts:[]});};
 await assert.rejects(ctx.refreshChapterActualSummary(nid,cid),/变化|过期/);
 assert.notEqual((await ctx.dbGet('chapters',cid)).actualSummary,'过期摘要');assert.equal((await ctx.dbGet('chapters',cid)).summaryStale,true);
});

test('generation, continuation, review, collaboration and agent requests consume the shared context',async()=>{
 const {ctx}=await fixture(),nid=await ctx.createNovel({title:'Shared routes'});
 const calls=[],purposes=[];
 ctx.buildNovelContext=async(id,spec)=>{assert.equal(id,nid);purposes.push(spec.purpose);return {text:'SHARED_CONTEXT_MARKER',entityStates:[],sources:[],budget:{limit:10000,estimatedTokens:10}};};
 ctx.aiGenerate=async req=>{calls.push(req);return 'Draft result';};
 for(const purpose of ['continue','review'])calls.push(await ctx.buildRequest(purpose,{content:'原文内容'}));
 await ctx.GEN.save(nid,{seed:'Shared request'});await ctx.GEN.run(nid,'setting');
 await ctx.COLLAB.revise(nid,{original:'原文内容',start:0,end:2,instruction:'改善表达'});
 ctx.agentGenerate=async req=>{calls.push(req);return '{}';};await ctx.agentAskModel('讨论故事',ctx.agentEnv());
 assert.equal(calls.length,5);assert.equal(purposes.length,5);
 for(const req of calls)assert.ok((req.system+'\n'+req.user).includes('SHARED_CONTEXT_MARKER'));
});

test('working continuity flags grounded canon conflicts without changing canon',async()=>{
 const {ctx}=await fixture(),nid=await ctx.dbAdd('novels',{title:'Canon guard'});
 const eid=await ctx.dbAdd('entities',{novelId:nid,name:'林渊',kind:'character',authority:'canon_locked',worldFacts:{element:'火'}});
 const cid=await ctx.dbAdd('chapters',{novelId:nid,orderNum:1,title:'A',content:'林渊施展冰系本命法术。',authority:'ai_draft'});
 const next=await ctx.dbAdd('chapters',{novelId:nid,orderNum:2,title:'B',content:''});
 ctx.aiGenerate=async()=>JSON.stringify({summary:'林渊施法。',provisionalFacts:[{entityId:eid,subject:'林渊',attribute:'element',value:'冰',sourceQuote:'林渊施展冰系本命法术。'}]});
 const chapter=await ctx.refreshChapterActualSummary(nid,cid);
 assert.equal(chapter.consistencyFlags.length,1);assert.equal(chapter.provisionalFacts[0].conflict,true);
 const context=await ctx.buildNovelContext(nid,{purpose:'body',chapterId:next,query:'林渊'});
 assert.ok(context.text.includes('后续不得沿用初稿偏差'));assert.equal((await ctx.dbGet('entities',eid)).worldFacts.element,'火');
});

test('resuming a partial chapter preserves its prefix and actually continues it',async()=>{
 const {ctx}=await fixture(),nid=await ctx.createNovel({title:'Resume'});
 await ctx.GEN.save(nid,{seed:'Story',setting:'Setting',outline:'Outline',chapterCount:1,chapterWords:800,chapters:[{key:'resume',title:'A',summary:'Finish a scene',status:'pending'}]});
 let requests=0,lastRequest='';
 ctx.aiGenerate=async(req,onChunk)=>{
  requests++;lastRequest=req.user;
  if(requests===1){onChunk('已经写好的前半章。','已经写好的前半章。');ctx.GEN.stop();const error=new Error('Stopped');error.name='AbortError';error.partial='已经写好的前半章。';throw error;}
  return '接着前半章推进，完成本章。';
 };
 await assert.rejects(ctx.GEN.run(nid,'body'),/Stopped/);
 await ctx.GEN.run(nid,'body');
 const chapter=(await ctx.dbBy('chapters','novelId',nid))[0];
 assert.ok(lastRequest.includes('已经写好的前半章。'));
 assert.ok(chapter.content.startsWith('已经写好的前半章。'));assert.ok(chapter.content.includes('接着前半章'));
 assert.equal(requests,2);
});

test('dependency impact blocks related or unknown chapters while allowing author-verified independent branch',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../../app/js/01-store.js'),'utf8');
 const env=vm.createContext({console,Map,Set,Date});vm.runInContext(source,env);
 assert.equal(typeof env.markGenerationDependencies,'function');
 const old={chapters:[{key:'33',summary:'林澄救援',status:'pending'},{key:'34',summary:'林澄处理结果',dependsOn:['33'],status:'pending'},{key:'35',summary:'远方顾简整理账册',dependsOn:[],dependencyReviewed:true,status:'pending'},{key:'40',summary:'未知后续',status:'pending'}]};
 const next=structuredClone(old);next.chapters[0].summary='林澄救援失败';
 env.markGenerationDependencies(old,next);
 assert.equal(next.chapters[1].dependencyState,'blocked');
 assert.equal(next.chapters[2].dependencyState,'ready');
 assert.equal(next.chapters[3].dependencyState,'uncertain');
});

test('deterministic 200-chapter orchestration resumes chapter 101 without regenerating finished chapters',async()=>{
 const {ctx}=await fixture(),nid=await ctx.createNovel({title:'200章工程编排桩测试'});
 const plan=Array.from({length:200},(_,i)=>({key:`chapter-${i+1}`,title:`第${i+1}章`,summary:`完成独立情节${i+1}`,status:'pending'}));
 await ctx.GEN.save(nid,{seed:'Synthetic test, no real model',setting:'设定',outline:'规划',chapterCount:200,chapterWords:500,contextBudget:1200,chapters:plan});
 const counts=new Map();let stopped=false,summaryCalls=0;
 ctx.aiGenerate=async(req,onChunk)=>{
  if(req.purpose==='memory-summary'){summaryCalls++;return JSON.stringify({summary:'本章实际事件已完成。',provisionalFacts:[]});}
  const key=ctx.GEN.runtime.chapterKey;counts.set(key,(counts.get(key)||0)+1);
  if(key==='chapter-101'&&!stopped){stopped=true;onChunk('第一百零一章的已保存部分。','第一百零一章的已保存部分。');ctx.GEN.stop();const error=new Error('Injected stop');error.name='AbortError';error.partial='第一百零一章的已保存部分。';throw error;}
  return `工程模型桩正文 ${key}，完成本章独立事件。`;
 };
 await assert.rejects(ctx.GEN.run(nid,'body'),/Injected stop/);
 const before=(await ctx.dbBy('chapters','novelId',nid)).map(ch=>({id:ch.id,content:ch.content}));
 assert.equal(before.length,100);
 await ctx.GEN.run(nid,'body');
 const chapters=await ctx.dbBy('chapters','novelId',nid);
 assert.equal(chapters.length,200);assert.equal(new Set(chapters.map(ch=>ch.generationKey)).size,200);
 for(const old of before)assert.equal(chapters.find(ch=>ch.id===old.id).content,old.content);
 for(const [key,count]of counts)assert.equal(count,key==='chapter-101'?2:1);
 assert.ok(chapters.find(ch=>ch.generationKey==='chapter-101').content.startsWith('第一百零一章的已保存部分。'));
 assert.equal((await ctx.dbGet('novels',nid)).generation.chapters.filter(row=>row.status==='done').length,200);
 assert.equal(summaryCalls,199);
});

test('editing a chapter plan pauses dependent rows but real scheduling still writes an independent branch',async()=>{
 const {ctx}=await fixture(),nid=await ctx.createNovel({title:'Selective scheduling'});
 const cid=await ctx.dbAdd('chapters',{novelId:nid,generationKey:'33',orderNum:1,title:'33',content:'作者原文必须保留',authority:'author_original',origin:'imported_original'});
 await ctx.GEN.save(nid,{seed:'Story',setting:'Setting',outline:'Outline',chapterCount:3,chapterWords:500,chapters:[
  {key:'33',title:'33',summary:'林澄救援',status:'done',chapterId:cid},
  {key:'34',title:'34',summary:'林澄的后续',dependsOn:['33'],status:'pending'},
  {key:'35',title:'35',summary:'远方顾简整理账册',dependsOn:[],dependencyReviewed:true,status:'pending'}]});
 await ctx.syncChapterPlan(nid,'33',{summary:'林澄救援失败'});
 const calls=[];ctx.aiGenerate=async req=>{calls.push(ctx.GEN.runtime.chapterKey);return '独立支线正文。';};
 await ctx.GEN.run(nid,'body');
 const novel=await ctx.dbGet('novels',nid),chapters=await ctx.dbBy('chapters','novelId',nid);
 assert.equal(novel.generation.chapters.find(row=>row.key==='34').status,'paused');
 assert.equal(novel.generation.chapters.find(row=>row.key==='35').status,'done');
 assert.deepEqual(calls,['35']);assert.equal((await ctx.dbGet('chapters',cid)).content,'作者原文必须保留');assert.equal(chapters.length,2);
});

test('editing normalized legacy chapter marks semantic summary stale and planning drift',async()=>{
 const {ctx}=await fixture(),nid=await ctx.createNovel({title:'Legacy editing'});
 const cid=await ctx.dbAdd('chapters',{novelId:nid,title:'A',content:'Old',summary:'Original plan',generationKey:'a'});
 await ctx.selectNovel(nid);const chapter=ctx.S.chapters.find(ch=>ch.id===cid);chapter.content='New body';
 await ctx.saveChapter(chapter,true);
 const saved=await ctx.dbGet('chapters',cid);assert.equal(saved.summaryStale,true);assert.equal(saved.planDrift,true);assert.equal(saved.planSummary,'Original plan');
});
