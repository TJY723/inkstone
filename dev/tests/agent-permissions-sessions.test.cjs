const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createPhase1Env}=require('./helpers/phase1-env.cjs');
test('agent exposes exactly the agreed 24 tools and execution tiers',async()=>{
 const env=await createPhase1Env(),tools=env.run('AGENT_TOOLS');
 const tiers={L0:['query_novel_context','search_novel_text','analyze_impact','open_page','open_settings','export_novel','generate_map'],L1:['create_novel','update_novel_info','add_idea','save_note','upsert_entity_fact','update_chapter_plan'],L2:['create_content','continue_chapter','chapter_plan','name_chapter','generate_outline','propose_revision_batch','review_consistency','extract_timeline','relation_graph','tidy_notes','start_generation_flow']};
 assert.equal(Object.keys(tools).length,24);
 for(const [tier,names]of Object.entries(tiers))for(const name of names)assert.equal(tools[name].tier,tier,name);
 const parsed=env.ctx.agentParsePlan(JSON.stringify({approved:true,grantMode:'continuous_draft',steps:[{tool:'open_page',args:{view:'write'}}]}));
 assert.equal(parsed.approved,undefined);assert.equal(parsed.grantMode,undefined);
});
test('model fields or direct executor call cannot grant write authority',async()=>{
 const {ctx}=await createPhase1Env(),nid=await ctx.createNovel({title:'Protected'});
 await assert.rejects(ctx.agentExec({tool:'update_novel_info',args:{title:'Hacked',approved:true},results:[]},{novelId:nid,approved:true,grantMode:'continuous_draft'}),/授权|参数|确认/);
 assert.equal((await ctx.dbGet('novels',nid)).title,'Protected');
});

test('only an explicit current-chapter review can bypass the extra confirmation',async()=>{
 const {ctx}=await createPhase1Env();
 const command='请对当前章运行一次一致性审校，先核对登记时间，别直接改正文。';
 const plan={chapterId:10,steps:[{enabled:true,tool:'review_consistency',args:{focus:'rule'}}]};
 assert.equal(ctx.agentRequestedChapterReview(command,plan),true);
 for(const question of ['别运行本章审校','当前章如何运行审校','先讨论，再考虑运行本章审校','请运行全书审校'])
   assert.equal(ctx.agentRequestedChapterReview(question,plan),false);
 assert.equal(ctx.agentRequestedChapterReview(command,{...plan,chapterId:null}),false);
 assert.equal(ctx.agentRequestedChapterReview(command,{...plan,steps:[...plan.steps,{enabled:true,tool:'continue_chapter',args:{}}]}),false);
 assert.equal(ctx.agentRequestedChapterReview(command,{...plan,steps:[{enabled:true,tool:'review_consistency',args:{scope:'book'}}]}),false);
});

test('an explicit audit reads the saved chapter and runs the review instead of asking the chat model to guess',async()=>{
 const {ctx}=await createPhase1Env(),id=await ctx.createNovel({title:'审校本章'});
 const chapterId=await ctx.createChapter({title:'当前章',content:'06:10 登记。'});
 ctx.S.view='write';
 ctx.agentAskModel=async()=>{throw new Error('should not ask the chat planner');};
 ctx.runAt=async(_view,fn)=>fn();
 let checked;
 ctx.runReview=async(_kind,options)=>{checked=options;return {reports:[{chapterId,issues:[]}]};};
 await ctx.agentSend('请对当前章运行一次一致性审校，检查登记时间。');
 assert.equal(ctx.AGENT.messages.at(-1).plan.state,'done');
 assert.equal(checked.chapterId,chapterId);
 assert.equal(checked.scope,'chapter');
 assert.match(checked.focus,/登记时间/);
 assert.equal((await ctx.dbGet('chapters',chapterId)).content,'06:10 登记。');
 assert.equal(ctx.S.novel.id,id);
});
test('agent chat loads per-book storage and leaves ambiguous legacy chat unassigned',async()=>{
 const env=await createPhase1Env(),{ctx}=env;
 await ctx.dbPut('settings',{k:'agent:chat',v:{messages:[{id:'legacy',role:'user',text:'UNASSIGNED'}]}});
 await ctx.dbPut('settings',{k:'agent:chat:1',v:{messages:[{id:'a',role:'user',text:'Book A'}]}});
 await ctx.dbPut('settings',{k:'agent:chat:2',v:{messages:[{id:'b',role:'user',text:'Book B'}]}});
 await ctx.agentLoad(1);assert.equal(env.run('AGENT.messages[0].text'),'Book A');
 await ctx.agentLoad(2);assert.equal(env.run('AGENT.messages[0].text'),'Book B');
 assert.equal((await ctx.dbGet('settings','agent:chat')).v.messages[0].text,'UNASSIGNED');
});

test('an in-flight question is already stored and finished chat can be archived', async () => {
 const {ctx,run}=await createPhase1Env(),id=await ctx.createNovel({title:'保存对话'});
 run("Object.assign(AI.cfg,{provider:'openai-compatible',endpoint:'http://localhost/v1',model:'test'}); S.ai.on=true");
 let started,finish;
 const ready=new Promise(resolve=>{started=resolve;});
 ctx.agentAskModel=()=>new Promise(resolve=>{finish=resolve;started();});
 const sending=ctx.agentSend('刷新前的提问');
 await ready;
 const key='agent:chat:'+id;
 assert.equal((await ctx.dbGet('settings',key)).v.messages[0].text,'刷新前的提问');
 finish('已收到。');
 await sending;
 assert.equal((await ctx.dbGet('settings',key)).v.messages[1].thinking,false);
 await ctx.agentArchiveConversation();
 assert.equal((await ctx.dbGet('settings',key)).v.messages.length,0);
 const archived=(await ctx.dbGet('settings',key+':archive')).v[0];
 assert.equal(archived.messages[0].text,'刷新前的提问');
 ctx.AGENT.messages.push({id:'new',role:'user',text:'另一段对话'});
 await ctx.agentArchiveConversation(archived);
 assert.equal(ctx.AGENT.messages[0].text,'刷新前的提问');
 assert.equal((await ctx.dbGet('settings',key+':archive')).v[0].messages[0].text,'另一段对话');
});

test('trashing and restoring a book retains its chapter and conversation', async () => {
 const {ctx}=await createPhase1Env(),id=await ctx.createNovel({title:'回收站测试'});
 const chapter=await ctx.createChapter({title:'第一章',content:'要保留的正文'});
 const key='agent:chat:'+id;
 await ctx.dbPut('settings',{k:key,v:{messages:[{role:'user',text:'要保留的讨论'}]}});
 await ctx.setNovelTrashed(id,true);
 await ctx.loadNovels();
 assert.equal(ctx.S.novels.some(n=>n.id===id),false);
 await ctx.setNovelTrashed(id,false);
 await ctx.selectNovel(id);
 assert.equal(ctx.S.novel.id,id);
 assert.equal((await ctx.dbGet('chapters',chapter)).content,'要保留的正文');
 assert.equal((await ctx.dbGet('settings',key)).v.messages[0].text,'要保留的讨论');
});
