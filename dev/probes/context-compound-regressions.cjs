const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createPhase1Env}=require('../../dev/tests/helpers/phase1-env.cjs');
async function fixture(){const env=await createPhase1Env();vm.runInContext(fs.readFileSync(path.resolve('app/js/02-ai.js'),'utf8'),env.ctx);env.run("AI.cfg={provider:'openai-compatible',endpoint:'http://localhost/v1',model:'fixture'}");return env;}
(async()=>{
 {
  const {ctx}=await fixture();const nid=await ctx.dbAdd('novels',{title:'Sparse',generation:{chapters:[1,2,3,4].map(i=>({key:'k'+i,title:'Chapter '+i,summary:'Plan '+i}))}});
  await ctx.dbAdd('chapters',{novelId:nid,title:'Chapter 1',content:'Past event',orderNum:1,generationKey:'k1'});
  const future=await ctx.dbAdd('chapters',{novelId:nid,title:'Chapter 4',content:'FUTURE_CHAPTER_FOUR_SECRET',orderNum:4,generationKey:'k4'});
  const result=await ctx.buildNovelContext(nid,{purpose:'body',chapterIndex:2,planIndex:2,query:'FUTURE_CHAPTER_FOUR_SECRET'});
  console.log('SPARSE_FUTURE',JSON.stringify({leaked:result.text.includes('FUTURE_CHAPTER_FOUR_SECRET'),sources:result.sources.filter(x=>x.store==='chapters').map(x=>x.id),future}));
 }
 {
  const {ctx}=await fixture();const nid=await ctx.dbAdd('novels',{title:'Edit early chapter'});
  const first=await ctx.dbAdd('chapters',{novelId:nid,title:'Chapter 1',content:'First text',orderNum:1});
  await ctx.dbAdd('chapters',{novelId:nid,title:'Chapter 2',content:'FUTURE_CHAPTER_TWO_SECRET',orderNum:2});
  await ctx.selectNovel(nid);ctx.S.chapter=ctx.S.chapters.find(x=>x.id===first);
  let sent='';ctx.aiGenerate=async req=>{sent=req.user;return 'Edited';};
  await ctx.COLLAB.revise(nid,{original:'First text',start:0,end:5,instruction:'Polish wording',source:'w-body',purpose:'body'});
  console.log('REVISION_UI_FUTURE',JSON.stringify({leaked:sent.includes('FUTURE_CHAPTER_TWO_SECRET')}));
 }
 {
  const {ctx}=await fixture();const nid=await ctx.dbAdd('novels',{title:'Current phase evidence'});
  const cid=await ctx.dbAdd('chapters',{novelId:nid,title:'Chapter 1',content:'正文',orderNum:1});
  await ctx.dbAdd('timeline',{novelId:nid,chapterId:cid,title:'DEATH_AT_CURRENT_CHAPTER_END',description:'DEATH_AT_CURRENT_CHAPTER_END',phase:'end',authority:'user_confirmed'});
  const result=await ctx.buildNovelContext(nid,{chapterId:cid,phase:'start',purpose:'body',query:'DEATH_AT_CURRENT_CHAPTER_END'});
  console.log('CURRENT_PHASE_FUTURE',JSON.stringify({leaked:result.text.includes('DEATH_AT_CURRENT_CHAPTER_END'),temporal:result.temporal}));
 }
 {
  const {ctx}=await fixture();const nid=await ctx.dbAdd('novels',{title:'Summary backup'});
  const cid=await ctx.dbAdd('chapters',{novelId:nid,title:'Chapter 1',content:'钥匙藏在空心石。',orderNum:1});
  ctx.aiGenerate=async()=>JSON.stringify({summary:'钥匙已藏好。',provisionalFacts:[{subject:'钥匙',attribute:'位置',value:'空心石',sourceQuote:'钥匙藏在空心石。'}]});
  await ctx.refreshChapterActualSummary(nid,cid);
  const data={};for(const t of ['novels','chapters','entities','notes','outline','prompts','revisions','drafts','ideas','timeline'])data[t]=await ctx.dbAll(t);
  const restored=await ctx.commitImportedRows(ctx.validateBackup({version:3,data}));
  const restoredChapter=(await ctx.dbBy('chapters','novelId',restored.novelIds[0]))[0];
  console.log('SUMMARY_BACKUP_SOURCE',JSON.stringify({originalChapterId:cid,restoredChapterId:restoredChapter.id,restoredFactSourceId:restoredChapter.provisionalFacts[0].sourceChapterId}));
 }
 {
  const {ctx}=await fixture();const nid=await ctx.dbAdd('novels',{title:'Budget',generation:{setting:'大量一般背景。'.repeat(1800),contextBudget:512}});
  await ctx.dbAdd('entities',{novelId:nid,name:'LOCKED_MUST_KEEP',kind:'rule',authority:'canon_locked',description:'No resurrection'});
  await ctx.dbAdd('chapters',{novelId:nid,title:'Previous',content:'过去正文',orderNum:1,consistencyFlags:['CRITICAL_CANON_CONFLICT']});
  const cid=await ctx.dbAdd('chapters',{novelId:nid,title:'Next',content:'',orderNum:2});
  const result=await ctx.buildNovelContext(nid,{chapterId:cid,purpose:'body'});
  console.log('BUDGET_GUARD',JSON.stringify({budget:result.budget,lockedIncluded:result.text.includes('LOCKED_MUST_KEEP'),guardIncluded:result.text.includes('CRITICAL_CANON_CONFLICT'),layers:result.sources.map(x=>x.layer)}));
 }
 {
  const {ctx}=await fixture();const nid=await ctx.dbAdd('novels',{title:'Live dependency change'});
  await ctx.GEN.save(nid,{seed:'Story',setting:'Setting',outline:'Outline',chapterCount:3,chapterWords:500,chapters:[
   {key:'live1',title:'Current',summary:'当前独立场景',status:'pending'},
   {key:'live2',title:'Related',summary:'林渊的后续故事',status:'pending'},
   {key:'live3',title:'Independent',summary:'顾简独立支线',status:'pending',dependencyReviewed:true,dependsOn:[]}
  ]});
  let changed=false;ctx.aiGenerate=async req=>{if(req.purpose==='memory-summary')return JSON.stringify({summary:'实际事件',provisionalFacts:[]});if(!changed){changed=true;await ctx.GEN.save(nid,{dependencyChange:{entityId:99,name:'林渊'}});}return '实际正文';};
  let error='';try{await ctx.GEN.run(nid,'body');}catch(e){error=e.message;}
  const state=(await ctx.dbGet('novels',nid)).generation;
  console.log('LIVE_DEPENDENCY_SKIP',JSON.stringify({error,rows:state.chapters.map(r=>({key:r.key,status:r.status,dependencyState:r.dependencyState})),formalCount:(await ctx.dbBy('chapters','novelId',nid)).length}));
 }
 {
  const {ctx}=await fixture();const nid=await ctx.dbAdd('novels',{title:'Write race'});
  const cid=await ctx.dbAdd('chapters',{novelId:nid,title:'Blank placeholder',content:'',generationKey:'race',orderNum:1,origin:'user_edit',authority:'user_confirmed'});
  await ctx.GEN.save(nid,{seed:'Story',setting:'Setting',outline:'Outline',chapterCount:1,chapterWords:500,chapters:[{key:'race',title:'Blank placeholder',summary:'Scene',chapterId:cid,status:'pending'}]});
  let generated=false,reads=0,injected=false;const by=ctx.dbBy;
  ctx.aiGenerate=async()=>{generated=true;return 'AI GENERATED BODY';};
  ctx.dbBy=async(...args)=>{const result=await by(...args);if(generated&&args[0]==='chapters'&&++reads===2){injected=true;await ctx.dbPut('chapters',{...await ctx.dbGet('chapters',cid),content:'AUTHOR NEW BODY',contentVersion:2});}return result;};
  await ctx.GEN.generateChapter(nid,'race');
  console.log('GEN_PERSIST_RACE',JSON.stringify({injected,reads,persisted:(await ctx.dbGet('chapters',cid)).content,drafts:(await ctx.dbBy('drafts','novelId',nid)).map(x=>x.text)}));
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
