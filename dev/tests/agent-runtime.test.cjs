const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createPhase1Env}=require('./helpers/phase1-env.cjs');

test('session persistence snapshots its owner before delayed save and switches without leaking',async()=>{
 const e=await createPhase1Env(),c=e.ctx;
 await c.agentLoad(11);c.AGENT.messages.push({id:'a',role:'user',text:'only A'});c.agentPersist();
 await c.agentLoad(22);c.AGENT.messages.push({id:'b',role:'user',text:'only B'});c.agentPersist();await e.drainTimers();
 assert.equal((await c.dbGet('settings','agent:chat:11')).v.messages[0].text,'only A');
 assert.equal((await c.dbGet('settings','agent:chat:22')).v.messages[0].text,'only B');
});

test('confirmed continuous plan runs twenty steps, once, and L1 receipts recover interrupted UI state',async()=>{
 const e=await createPhase1Env(),c=e.ctx,nid=await c.createNovel({title:'Runtime A'});await c.agentLoad(nid);
 const steps=Array.from({length:20},(_,i)=>c.agentPrepareStep(c.agentMakeStep('add_idea',{text:'idea '+i}),c.agentEnv()));
 const msg={id:'twenty',role:'agent',plan:{id:'p20',novelId:nid,novelTitle:'Runtime A',state:'proposed',steps}};
 c.AGENT.messages.push(msg);c.agentConfirmPlan(msg.id,{mode:'continuous_draft',direct:true});await c.agentRunPlan(msg.id);
 assert.equal((await c.dbBy('ideas','novelId',nid)).length,20);assert.equal(msg.plan.state,'done');
 steps[0].status='pending';steps[0].results=[];msg.plan.state='paused';await c.agentRunPlan(msg.id);
 assert.equal((await c.dbBy('ideas','novelId',nid)).length,20);assert.ok(steps[0].results[0].receiptId);
});

test('forged target IDs cannot escape authorized owner and L2 precise patches remain drafts',async()=>{
 const e=await createPhase1Env(),c=e.ctx,a=await c.createNovel({title:'Owner'}),ch=await c.createChapter({title:'one',content:'original body'}),b=await c.createNovel({title:'Other'});
 const foreign=await c.dbAdd('entities',{novelId:b,name:'other',kind:'character',description:'unchanged'});await c.selectNovel(a);await c.agentLoad(a);
 const msg={id:'foreign',role:'agent',plan:{id:'pf',novelId:a,state:'proposed',steps:[c.agentPrepareStep(c.agentMakeStep('upsert_entity_fact',{entityId:foreign,description:'wrong'}),c.agentEnv())]}};
 c.AGENT.messages.push(msg);c.agentConfirmPlan(msg.id,{mode:'continuous_draft',direct:true});await c.agentRunPlan(msg.id);
 assert.equal(msg.plan.steps[0].status,'failed');assert.equal((await c.dbGet('entities',foreign)).description,'unchanged');
 const patch={id:'patch',role:'agent',plan:{id:'pp',novelId:a,state:'proposed',steps:[c.agentPrepareStep(c.agentMakeStep('propose_revision_batch',{instruction:'replace',items:[{chapterId:ch,start:0,end:8,originalSnippet:'original',text:'revised'}]}),c.agentEnv())]}};
 c.AGENT.messages.push(patch);c.agentConfirmPlan(patch.id,{mode:'continuous_draft'});await c.agentRunPlan(patch.id);
 assert.equal((await c.dbGet('chapters',ch)).content,'original body');
 assert.equal((await c.dbBy('drafts','novelId',a)).filter(x=>x.batchId==='pp:'+patch.plan.steps[0].id).length,1);
});

function planMessage(c,nid,id,steps){return {id,role:'agent',plan:{id:'plan:'+id,novelId:nid,state:'proposed',steps:steps.map(([tool,args])=>c.agentPrepareStep(c.agentMakeStep(tool,args),c.agentEnv()))}};}

test('unconfirmed L1 inference stays a candidate; explicit adoption is idempotent',async()=>{
 const e=await createPhase1Env(),c=e.ctx,nid=await c.createNovel({title:'Candidate'});
 const m=planMessage(c,nid,'candidate',[['save_note',{title:'Clue',text:'a speculative clue'}]]);c.AGENT.messages.push(m);
 await c.agentConfirmPlan(m.id,{mode:'continuous_draft'});await c.agentRunPlan(m.id);
 assert.equal((await c.dbBy('notes','novelId',nid)).length,0);assert.equal(m.plan.steps[0].results[0].type,'mutation');
 await c.agentResultAction(m.id,m.plan.steps[0].id,0,'apply');await c.agentResultAction(m.id,m.plan.steps[0].id,0,'apply');
 assert.equal((await c.dbBy('notes','novelId',nid)).length,1);
});

test('scope edits invalidate grants and omitted information stays unchanged while explicit empty clears',async()=>{
 const e=await createPhase1Env(),c=e.ctx,nid=await c.createNovel({title:'Keep title',description:'clear this'});
 const m=planMessage(c,nid,'scope',[['update_novel_info',{description:''}]]);c.AGENT.messages.push(m);await c.agentConfirmPlan(m.id,{direct:true});
 m.plan.steps[0].args.title='forged';await assert.rejects(c.agentRunPlan(m.id),/授权/);delete m.plan.steps[0].args.title;
 await c.agentRunPlan(m.id);const n=await c.dbGet('novels',nid);assert.equal(n.title,'Keep title');assert.equal(n.description,'');
});

test('authorized chapter planning updates linked metadata atomically and preserves imported body',async()=>{
 const e=await createPhase1Env(),c=e.ctx,nid=await c.createNovel({title:'Plan'}),cid=await c.createChapter({title:'old',content:'author original',generationKey:'key',planSummary:'old plan',origin:'imported_original',authority:'author_original'});
 const oid=await c.dbAdd('outline',{novelId:nid,generationKey:'key',level:'chapter',title:'old',summary:'old plan'});
 await c.GEN.save(nid,{chapters:[{key:'key',chapterId:cid,title:'old',summary:'old plan',status:'done'}]});
 const m=planMessage(c,nid,'plan',[['update_chapter_plan',{generationKey:'key',title:'new',summary:'new plan'}]]);c.AGENT.messages.push(m);await c.agentConfirmPlan(m.id,{direct:true});await c.agentRunPlan(m.id);
 assert.equal(m.plan.steps[0].status,'done',m.plan.steps[0].error);assert.equal((await c.dbGet('chapters',cid)).content,'author original');assert.equal((await c.dbGet('chapters',cid)).planSummary,'new plan');assert.equal((await c.dbGet('outline',oid)).summary,'new plan');
});

test('creating a novel moves only its command and plan, not unrelated private discussion',async()=>{
 const e=await createPhase1Env(),c=e.ctx,a=await c.createNovel({title:'Private A'});
 c.AGENT.messages.push({id:'private',role:'user',text:'private A history'},{id:'command',role:'user',text:'create B'});
 const m=planMessage(c,a,'create',[['create_novel',{title:'New B',premise:'new story'}],['add_idea',{text:'B idea'}]]);c.AGENT.messages.push(m);
 await c.agentConfirmPlan(m.id,{mode:'continuous_draft',direct:true});await c.agentRunPlan(m.id);
 const b=m.plan.novelId;assert.notEqual(b,a);assert.equal(c.S.novel.id,b);assert.equal(m.plan.state,'done');
 assert.equal((await c.dbBy('ideas','novelId',b))[0].text,'B idea');assert.equal((await c.dbBy('ideas','novelId',a)).length,0);
 assert.ok(!c.AGENT.messages.some(x=>x.text==='private A history'));
 const old=(await c.dbGet('settings','agent:chat:'+a)).v.messages;assert.ok(!old.some(x=>x.plan?.novelId===b));
 const count=(await c.dbAll('novels')).length;m.plan.steps[0].status='pending';m.plan.state='paused';await c.agentRunPlan(m.id);assert.equal((await c.dbAll('novels')).length,count);
});

test('switching books cancels pending execution and delayed model replies stay in the requesting session',async()=>{
 const e=await createPhase1Env(),c=e.ctx,a=await c.createNovel({title:'A'}),b=await c.createNovel({title:'B'});await c.selectNovel(a);
 let release,started;
 const entered=new Promise(resolve=>{started=resolve;});
 c.agentAskModel=()=>new Promise(resolve=>{release=resolve;started();});
 const pending=c.agentSend('A only command');await entered;await c.selectNovel(b);release('A reply<plan>{"steps":[{"tool":"add_idea","args":{"text":"A only"}}]}</plan>');await pending;
 assert.equal(c.AGENT.sessionId,b);assert.equal(c.AGENT.messages.length,0);
 await e.drainTimers();const stored=(await c.dbGet('settings','agent:chat:'+a)).v.messages;assert.equal(stored[1].plan.novelId,a);assert.equal(stored[1].text,'A reply');
});

test('read-only search returns exact source positions without creating business records',async()=>{
 const e=await createPhase1Env(),c=e.ctx,nid=await c.createNovel({title:'Search'}),cid=await c.createChapter({title:'one',content:'first\n\n紫色蜡封仍在盒中。'});
 const m=planMessage(c,nid,'search',[['search_novel_text',{query:'紫色蜡封',limit:5}]]);c.AGENT.messages.push(m);await c.agentConfirmPlan(m.id);await c.agentRunPlan(m.id);
 const found=JSON.parse(m.plan.steps[0].results[0].text);assert.equal(found[0].chapterId,cid);assert.equal(found[0].paragraph,2);assert.ok(found[0].quote.includes('紫色蜡封'));
 assert.equal((await c.dbBy('notes','novelId',nid)).length,0);assert.equal((await c.dbBy('entities','novelId',nid)).length,0);assert.equal((await c.dbBy('drafts','novelId',nid)).length,0);
});

test('new chapter composition adoption and draft status have one undoable receipt',async()=>{
 const e=await createPhase1Env(),c=e.ctx,nid=await c.createNovel({title:'Compose'});
 c.aiGenerate=async()=>JSON.stringify({kind:'chapter',title:'New chapter',text:'Only candidate prose',assumptions:[]});
 const d=await c.COLLAB.compose(nid,{instruction:'new chapter',type:'chapter'}),r=await c.COLLAB.adopt(d,{title:'Author revised title',text:d.text});
 assert.equal((await c.dbGet('chapters',r.id)).title,'Author revised title');assert.equal((await c.dbGet('drafts',d.draftId)).status,'adopted');
 await c.undoAgentMutation(nid,r.receiptId);assert.equal(await c.dbGet('chapters',r.id),undefined);assert.equal((await c.dbGet('drafts',d.draftId)).payload.applied,undefined);
 await assert.rejects(c.COLLAB.adopt(d),/撤销|恢复/);
 await c.redoAgentMutation(nid,r.receiptId);assert.equal((await c.dbGet('chapters',r.id)).content,'Only candidate prose');
});

test('structural outline replacement keeps chapter nodes and receipt restores previous beats',async()=>{
 const e=await createPhase1Env(),c=e.ctx,nid=await c.createNovel({title:'Outline'});
 const beat=await c.dbAdd('outline',{novelId:nid,title:'Old beat',summary:'old',level:'beat'}),chapter=await c.dbAdd('outline',{novelId:nid,title:'Chapter plan',summary:'stable',level:'chapter',generationKey:'one'});
 const old=await c.dbBy('outline','novelId',nid),options={novelId:nid,title:'Outline',outline:old,operationKey:'test-replace-outline'};
 const r=await c.applyOutline('1. New beat: new summary',1,options);assert.ok(r.receiptId);assert.equal(await c.dbGet('outline',beat),undefined);assert.equal((await c.dbGet('outline',chapter)).title,'Chapter plan');
 assert.equal((await c.applyOutline('1. New beat: new summary',1,options)).receiptId,r.receiptId);
 await c.undoAgentMutation(nid,r.receiptId);assert.equal((await c.dbGet('outline',beat)).title,'Old beat');assert.equal((await c.dbBy('outline','novelId',nid)).length,2);
 await c.redoAgentMutation(nid,r.receiptId);assert.equal(await c.dbGet('outline',beat),undefined);assert.equal((await c.dbGet('outline',chapter)).summary,'stable');
});

test('a failure on the second draft rolls back the whole batch and replay adds only once',async()=>{
 const e=await createPhase1Env(),c=e.ctx,nid=await c.createNovel({title:'Batch'}),db=await c.openDB(),txFn=db.transaction.bind(db);let calls=0,fail=true;
 db.transaction=(stores,...args)=>{const tx=txFn(stores,...args),tableFn=tx.objectStore.bind(tx);tx.objectStore=name=>{const t=tableFn(name);if(name==='drafts'){const add=t.add.bind(t);t.add=row=>{if(fail&&++calls===2)throw new Error('second candidate failure');return add(row);};}return t;};return tx;};
 const items=[{targetStore:'notes',title:'One',text:'first'},{targetStore:'notes',title:'Two',text:'second'}];
 await assert.rejects(c.COLLAB.createBatchDrafts(nid,items,'once',{replay:true}),/second candidate failure/);assert.equal((await c.dbBy('drafts','novelId',nid)).length,0);
 fail=false;const result=await c.COLLAB.createBatchDrafts(nid,items,'once',{replay:true});const replay=await c.COLLAB.createBatchDrafts(nid,items,'once',{replay:true});assert.equal(replay.items[0].id,result.items[0].id);assert.equal((await c.dbBy('drafts','novelId',nid)).length,2);
});

test('continuation adopts a precise insertion with a receipt, and undo restores imported text',async()=>{
 const e=await createPhase1Env(),c=e.ctx,nid=await c.createNovel({title:'Append'}),cid=await c.createChapter({title:'Original',content:'Author prose.',origin:'imported_original',authority:'author_original'});
 c.aiGenerate=async()=> 'Continuation';c.aiL=(zh)=>zh;c.buildRequest=async()=>({user:'',system:''});
 const m=planMessage(c,nid,'append',[['continue_chapter',{targetWords:200}]]);c.AGENT.messages.push(m);await c.agentConfirmPlan(m.id);await c.agentRunPlan(m.id);
 const s=m.plan.steps[0],r=s.results[0];assert.equal(s.status,'review',s.error);assert.equal((await c.dbGet('chapters',cid)).content,'Author prose.');
 r.text='Edited continuation';await c.agentResultAction(m.id,s.id,0,'apply');assert.equal((await c.dbGet('chapters',cid)).content,'Author prose.\n\nEdited continuation');assert.ok(r.receiptId);
 await c.undoAgentMutation(nid,r.receiptId);assert.equal((await c.dbGet('chapters',cid)).content,'Author prose.');
});

test('explicit flow stage uses existing generation engine; seed-only step creates a candidate',async()=>{
 const e=await createPhase1Env(),c=e.ctx,nid=await c.createNovel({title:'Flow'}),calls=[];
 c.GEN.run=async(...args)=>{calls.push(args.slice(0,2));return {status:'idle'};};c.navigateAfterEditorSave=async()=>{};
 const m=planMessage(c,nid,'flow',[['start_generation_flow',{seed:'Unconfirmed seed'}],['start_generation_flow',{seed:'Confirmed seed',stage:'plan',chapterCount:3,chapterWords:800}]]);
 c.AGENT.messages.push(m);await c.agentConfirmPlan(m.id,{mode:'continuous_draft'});await c.agentRunPlan(m.id);
 assert.equal(m.plan.steps[0].results[0].type,'mutation');assert.deepEqual(calls,[[nid,'plan']]);
 const g=(await c.dbGet('novels',nid)).generation;assert.equal(g.seed,'Confirmed seed');assert.equal(g.chapterCount,3);assert.equal(g.chapterWords,800);
});

test('step review pauses at a page, resumes original scope after reload, and continuous mode does not interrupt',async()=>{
 const e=await createPhase1Env(),c=e.ctx,nid=await c.createNovel({title:'Review modes'});let maps=0;
 c.runAt=async(view,fn)=>fn();c.genMap=()=>{maps++;};
 const steps=[['generate_map',{style:'flat'}],['add_idea',{text:'after page'}]];
 const a=planMessage(c,nid,'review',steps);c.AGENT.messages.push(a);await c.agentConfirmPlan(a.id,{direct:true});await c.agentRunPlan(a.id);
 assert.equal(a.plan.state,'paused');assert.equal(maps,1);assert.equal((await c.dbBy('ideas','novelId',nid)).length,0);
 c.AGENT.sessions.clear();await c.agentLoad(nid);await c.agentRunPlan(a.id);assert.equal(maps,1);assert.equal((await c.dbBy('ideas','novelId',nid)).length,1);
 const b=planMessage(c,nid,'continuous',steps);c.AGENT.messages.push(b);await c.agentConfirmPlan(b.id,{mode:'continuous_draft',direct:true});await c.agentRunPlan(b.id);
 assert.equal(b.plan.state,'done');assert.equal(maps,2);assert.equal((await c.dbBy('ideas','novelId',nid)).length,2);
});
