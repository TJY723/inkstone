const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createPhase1Env}=require('./helpers/phase1-env.cjs');
async function fixture(){const env=await createPhase1Env();vm.runInContext(fs.readFileSync(path.join(__dirname,'../../app/js/02f-story-tags.js'),'utf8'),env.ctx);return env;}
test('quality preflight uses app word count and exact 15/25 percent boundaries without truncation',async()=>{
 const {ctx}=await fixture();for(const [n,status]of [[680,'pass'],[920,'pass'],[600,'warning'],[1000,'warning'],[599,'fail'],[1001,'fail']]){
 const ch={content:'字'.repeat(n)},r=ctx.qualityPreflight(ch,{targetWords:800});assert.equal(r.length.status,status);assert.equal(r.wordCount,n);assert.equal(ch.content.length,n);}
 const r=ctx.qualityPreflight({content:'相同段落。\n\n相同段落。'},{targetWords:8});assert.ok(r.issues.some(x=>x.category==='structure'));assert.equal(ctx.qualityPreflight({content:''}).issues[0].severity,'blocker');
 const craft=ctx.qualityPreflight({content:'命运的齿轮缓缓转动。\n总而言之，这一夜注定不凡。'});assert.equal(craft.metrics.clicheCount,1);assert.equal(craft.metrics.summaryTail,true);assert.ok(craft.metrics.sentenceLengthStdDev>0);assert.ok(craft.issues.every(x=>x.severity==='style'));
});
test('skills honor task and author conflict priority, disabled choices and never touch sampling',async()=>{
 const {ctx,run}=await fixture();const before=JSON.stringify(ctx.AI.cfg);
 const slow=ctx.selectWritingSkills({tags:{genre:'light',tone:'温馨治愈'},skillIds:['slow-burn','fast-hook']},'body',{});assert.ok(slow.conflicts.length);assert.equal(slow.skills.some(x=>x.id==='fast-hook'),false);
 const explicit=ctx.selectWritingSkills({skillIds:['slow-burn','fast-hook'],customSkills:[{id:'author-pace',text:'慢慢铺陈',group:'pace',tasks:['body']}]},'body',{});assert.ok(explicit.skills.some(x=>x.id==='author-pace'));assert.equal(explicit.skills.some(x=>x.id==='fast-hook'||x.id==='slow-burn'),false);
 assert.equal(ctx.selectWritingSkills({disabledSkillIds:['pov-boundary']},'body',{}).skills.some(x=>x.id==='pov-boundary'),false);
 assert.equal(ctx.selectWritingSkills({},'setting',{}).skills.some(x=>x.id==='scene-causality'),false);
 assert.ok(ctx.selectWritingSkills({},'body',{pace:'slow',chapterRole:'ending'}).skills.some(x=>x.id==='closing-resolution'));
 assert.equal(JSON.stringify(ctx.AI.cfg),before);assert.ok(explicit.fingerprint);
});
test('clock arithmetic finds the prior missed record contradiction and handles midnight',async()=>{
 const {ctx}=await fixture();
 const text='周一那一笔最早的底根动项写的是夜里四点五十分“调时校前”。接的是擦动手脚的钟点工作单，到六小时后的报停记录，中间被新填进的划横与“就地封存、随即报停巡查”贴过来。最后才出现06:00报停。';
 const found=ctx.qualityPreflight({content:text}).issues.find(i=>i.metric==='clock-arithmetic');
 assert.match(found.reason,/10:50/);
 assert.equal(text.slice(found.start,found.end),found.originalSnippet);
 assert.ok(!ctx.qualityPreflight({content:'23:50，一小时后是00:50。'}).issues.some(i=>i.metric==='clock-arithmetic'));
});

test('clock arithmetic recognizes an explicit registration followed by a stated elapsed time',async()=>{
 const {ctx}=await fixture();
 const text='值班员在06:10完成第一次登记。一小时后，时钟显示06:25。';
 const issue=ctx.qualityPreflight({content:text}).issues.find(row=>row.metric==='clock-arithmetic');
 assert.match(issue.reason,/07:10/);
 assert.equal(issue.suggestedPatch,issue.originalSnippet.replace('06:25','07:10'));
 assert.ok(!ctx.qualityPreflight({content:'值班员在06:10完成第一次登记。一小时后，另一座钟显示06:25。'}).issues.some(row=>row.metric==='clock-arithmetic'));
});
test('broken model JSON retries with a simple format and verifies the exact quote',async()=>{
 const {ctx}=await fixture(),novelId=await ctx.dbAdd('novels',{title:'Q'});
 const chapterId=await ctx.dbAdd('chapters',{novelId,title:'A',content:'他把封好的钥匙交给她。'});
 let calls=0;
 ctx.aiGenerate=async()=>++calls===1?'broken JSON':'canon|major|他把封好的钥匙交给她。|交接缺少来源';
 const report=await ctx.reviewChapterQuality(novelId,chapterId);
 assert.equal(calls,2);
 assert.equal(report.modelStatus,'completed');
 assert.equal(report.issues[0].originalSnippet,'他把封好的钥匙交给她。');
});
test('semantic review validates exact evidence, severity and ownership and stays read only',async()=>{
 const {ctx}=await fixture(),nid=await ctx.dbAdd('novels',{title:'Q'}),cid=await ctx.dbAdd('chapters',{novelId:nid,title:'A',content:'他把钥匙交给她。我们突然看见结局。',contentVersion:2});
 ctx.aiGenerate=async()=>JSON.stringify({issues:[{category:'pov',severity:'major',originalSnippet:'我们突然看见结局。',reason:'第三人称跳至第一人称',suggestedPatch:'沈砚看见门口的人。',confidence:0.9},{category:'canon',severity:'blocker',originalSnippet:'不存在',reason:'fake'},{category:'style',severity:'blocker',originalSnippet:'他把钥匙交给她。',reason:'喜好',suggestedPatch:'他递出钥匙。'}]});
 const r=await ctx.reviewChapterQuality(nid,cid,{targetWords:20});assert.equal(r.issues.filter(x=>x.source==='model').length,2);assert.equal(r.issues.find(x=>x.category==='style').severity,'style');assert.equal((await ctx.dbGet('chapters',cid)).contentVersion,2);
 const other=await ctx.dbAdd('novels',{title:'Other'});await assert.rejects(ctx.reviewChapterQuality(other,cid),/作品|章节/);
});
test('quality repair makes anchored drafts, refuses stale evidence, adopts with snapshots and targeted recheck',async()=>{
 const {ctx}=await fixture(),nid=await ctx.dbAdd('novels',{title:'Q'}),content='门开了。他看着已经离开的少女。门又关上。',cid=await ctx.dbAdd('chapters',{novelId:nid,title:'A',content,contentVersion:1});
 ctx.aiGenerate=async()=>JSON.stringify({issues:[{category:'semantic',severity:'major',originalSnippet:'他看着已经离开的少女。',reason:'空间关系不清',suggestedPatch:'他听着少女远去的脚步。',confidence:.8}]});
 const report=await ctx.reviewChapterQuality(nid,cid);const b=await ctx.createQualityRevisionCandidates(nid,report.issues);
 assert.equal((await ctx.dbGet('chapters',cid)).content,content);assert.equal(b.items.length,1);assert.equal(b.items[0].baseRevisionHash,ctx.contentFingerprint(content));assert.equal(b.items[0].expectedVersion,1);assert.equal(b.items[0].originalSnippet,'他看着已经离开的少女。');
 const adopted=await ctx.commitBatchAdoption(nid,b.batchId,b.items.map(x=>x.id),{atomicMode:'all_or_nothing'});assert.equal(adopted.conflicts.length,0);assert.ok((await ctx.dbBy('revisions','chapterId',cid)).length);
 const checked=await ctx.recheckQualityCandidates(nid,b.batchId);assert.equal(checked.reports.length,1);assert.equal(checked.scope,'affected-chapters');
 const stale=await ctx.createQualityRevisionCandidates(nid,report.issues);assert.equal(stale.items.length,0);assert.ok(stale.conflicts.length);
});
test('quality review marks concurrent edits stale and rejects ambiguous or forged quotes',async()=>{
 const {ctx}=await fixture(),nid=await ctx.dbAdd('novels',{title:'Q'}),content='钥匙不见了。钥匙不见了。',cid=await ctx.dbAdd('chapters',{novelId:nid,title:'A',content,contentVersion:1});
 ctx.aiGenerate=async()=>{await ctx.dbPut('chapters',{...(await ctx.dbGet('chapters',cid)),content:'作者已经找到了钥匙。',contentVersion:2});return JSON.stringify({issues:[{originalSnippet:'钥匙不见了。',reason:'重复不明',suggestedPatch:'',severity:'major'},{start:99,originalSnippet:'钥匙不见了。',reason:'位置伪造'}]});};
 const report=await ctx.reviewChapterQuality(nid,cid);assert.equal(report.stale,true);assert.ok(report.modelStatus.includes('2-unverified'));assert.equal(report.issues.filter(x=>x.source==='model').length,0);assert.equal((await ctx.dbGet('chapters',cid)).content,'作者已经找到了钥匙。');
});
test('timeline scans chapter 80 and creates only evidence candidates, retaining manual records',async()=>{
 const env=await fixture(),{ctx}=env;vm.runInContext(fs.readFileSync(path.join(__dirname,'../../app/js/11-view-extra.js'),'utf8'),ctx);
 const nid=await ctx.dbAdd('novels',{title:'Timeline'});for(let i=1;i<=80;i++)await ctx.dbAdd('chapters',{novelId:nid,title:`第${i}章`,content:`翌日，沈砚将第${i}份记录封存，原件交给林澄。`});
 await ctx.dbAdd('timeline',{novelId:nid,title:'手动保留',time:'五月'});ctx.document.getElementById=()=>null;ctx.genStatusHtml=()=>'';env.find('.sec-head').insertAdjacentHTML=()=>{};
 const dry=await ctx.genTimeline({novelId:nid,dryRun:true});assert.equal(dry.length,80);assert.equal((await ctx.dbBy('drafts','novelId',nid)).length,0);
 ctx.S.novel={id:nid};ctx.S.chapters=await ctx.dbBy('chapters','novelId',nid);const result=await ctx.genTimeline({novelId:nid});assert.equal(result.items.length,80);assert.equal((await ctx.dbBy('timeline','novelId',nid)).length,1);assert.ok(result.items[79].evidence[0].sourceQuote.includes('第80份'));assert.equal(result.items[79].authority,'candidate_reference');
});
test('relationship graph scans beyond old text limit and uses only verified machine evidence',async()=>{
 const env=await fixture(),{ctx}=env;vm.runInContext(fs.readFileSync(path.join(__dirname,'../../app/js/11-view-extra.js'),'utf8'),ctx);
 ctx.S.novel={id:7};ctx.S.entities=[{id:1,kind:'character',name:'沈砚'},{id:2,kind:'character',name:'林澄'},{id:3,kind:'character',name:'模型猜测人',aiMade:true,imported:true}];ctx.S.chapters=[{id:7,title:'旧章',content:'无'.repeat(300005)},{id:80,title:'第80章',content:'沈砚与林澄是搭档。'}];
 let call;ctx.aiGenerate=async req=>{call=req;const [r]=JSON.parse(req.user);return JSON.stringify({items:[{i:r.i,quote:r.quote,supported:true,label:'协作搭档',reason:'逐字原文支持'},{i:999,quote:'伪证据',supported:true,label:'编造关系'}]});};
 await ctx.genGraph('full',{semantic:true});const svg=env.find('#graph-canvas').innerHTML;assert.equal(call.novelId,7);assert.equal(call.purpose,'relation-refinement');assert.match(svg,/第80章.*沈砚与林澄是搭档/);assert.match(svg,/协作搭档（机器候选）/);assert.doesNotMatch(svg,/编造关系|模型猜测人/);
});
test('targeted recheck sends only changed-area windows and rejects evidence outside the shown excerpt',async()=>{
 const {ctx}=await fixture(),nid=await ctx.dbAdd('novels',{title:'Q'}),original='旧句有问题。',text='不在复检范围。'+'远'.repeat(1400)+original+'远'.repeat(1400),cid=await ctx.dbAdd('chapters',{novelId:nid,title:'A',content:text,contentVersion:3});
 const start=text.indexOf(original),batch=await ctx.COLLAB.createBatchDrafts(nid,[{targetStore:'chapters',chapterId:cid,intent:'quality-revision',text:'已修订短句。',originalSnippet:original,start,end:start+original.length,expectedContent:text,expectedVersion:3,reason:'旧句主体错误'}],'recheck');
 await ctx.commitBatchAdoption(nid,'recheck',batch.items.map(x=>x.id));
 let request;ctx.aiGenerate=async req=>{request=req;return JSON.stringify({issues:[{category:'semantic',severity:'major',originalSnippet:'不在复检范围。',reason:'不在提供选区'}]});};
 const result=await ctx.recheckQualityCandidates(nid,'recheck');assert.ok(request.user.includes('旧句主体错误'));assert.ok(request.user.includes('已修订短句。'));assert.ok(!request.user.includes('不在复检范围。'));assert.equal(result.reports[0].issues.filter(i=>i.source==='model').length,0);assert.equal(result.reports[0].scope,'localized');
 const latest=await ctx.dbGet('chapters',cid);await ctx.dbPut('chapters',{...latest,content:latest.content+'作者新写'});request=null;const skipped=await ctx.recheckQualityCandidates(nid,'recheck');assert.equal(skipped.skipped.length,1);assert.equal(request,null);
});
test('generic draft box cannot bypass a revision anchor, append a report or delete a receipt',async()=>{
 const env=await fixture(),{ctx}=env;vm.runInContext(fs.readFileSync(path.join(__dirname,'../../app/js/11-view-extra.js'),'utf8'),ctx);
 const nid=await ctx.dbAdd('novels',{title:'Q'}),content='正式原文。',cid=await ctx.dbAdd('chapters',{novelId:nid,title:'A',content});
 const blocked=[];for(const fields of [{intent:'quality-report',status:'report'},{intent:'quality-revision',status:'ready',batchId:'b1',targetStore:'chapters',chapterId:cid},{intent:'batch-receipt',status:'applied'},{intent:'agent-append',status:'ready'}])blocked.push(await ctx.dbAdd('drafts',{novelId:nid,text:'不得普通并入',...fields}));
 for(const id of blocked){await assert.rejects(ctx.transferDraftToChapter(id,nid,{id:cid,content}),/审核流程/);await assert.rejects(ctx.transferDraftToChapter(id,nid),/审核流程/);await ctx.deleteOrdinaryTextDraft(id,nid);assert.ok(await ctx.dbGet('drafts',id));}
 assert.equal((await ctx.dbGet('chapters',cid)).content,content);assert.equal((await ctx.dbBy('chapters','novelId',nid)).length,1);
 const ordinary=await ctx.dbAdd('drafts',{novelId:nid,intent:'灵感扩写',text:'可以采纳。'});await ctx.transferDraftToChapter(ordinary,nid,{id:cid,content});assert.match((await ctx.dbGet('chapters',cid)).content,/可以采纳/);
});
