const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {IDBFactory}=require('fake-indexeddb');
const read=name=>fs.readFileSync(path.join(__dirname,'../../app/js',name),'utf8');
const clone=v=>JSON.parse(JSON.stringify(v));
async function setup(){
 const ctx=vm.createContext({console,AbortController,indexedDB:new IDBFactory(),VIEWS:{},document:{querySelectorAll:()=>[]},localStorage:{getItem:()=>null},refreshNovelSwitch:async()=>{},toast(){},renderView(){}});
 for(const name of ['01-store.js','08-view-misc.js','10-import.js'])vm.runInContext(read(name),ctx);
 await ctx.openDB();return ctx;
}
function model(req){
 const block=req.importBlock,text=block.text,quote=text.slice(0,Math.min(35,text.length));
 const evidence={sourceChapterIndex:block.sourceChapterIndex,sourceQuote:quote};
 const entities=[];
 for(const name of ['顾简','紫色蜡','第三十七号账册','潮落不回'])if(text.includes(name))entities.push({kind:name==='顾简'?'character':'item',name,description:name,...evidence,sourceQuote:name});
 return JSON.stringify({summary:{text:quote,...evidence},entities,timeline:[{title:'本段事件',text:quote,...evidence}],notes:[{title:'原文资料',text:quote,...evidence}]});
}
test('colon titles remain headings while numbered prose stays in the chapter',async()=>{
 const c=await setup(),r=c.parseNovelText('书名：复现\n第一章 初遇\n原来的事发生了。\n第2章：归来\n第二章独有事件。\n第2章。她回想起开头。');
 assert.equal(r.chapters.length,2);assert.match(r.chapters[1].content,/第2章。她回想起开头/);
});
test('offline extracts are never saved as verified semantic summaries',async()=>{
 const c=await setup(),chapters=[{title:'离线',content:'这是开头。'.repeat(60)+'后来铜铃成了关键。'}];
 const analysis=await c.extractImportedBook(chapters,{remote:false});const id=await c.applyImport({title:'离线导入',chapters,analysis});
 const [row]=await c.dbBy('chapters','novelId',id);assert.equal(analysis.coverage.complete,true);assert.equal(row.actualSummary,'');assert.equal(row.summarySyncedHash,undefined);
});
test('whitespace-only blocks do not discard model summaries of covered prose',async()=>{
 const c=await setup(),chapters=[{title:'空行边界',content:'甲'.repeat(40)+'\n'.repeat(40)+'乙'.repeat(40)}];c.aiGenerate=async req=>model(req);
 const analysis=await c.extractImportedBook(chapters,{remote:true,chunkSize:40,overlap:0});const id=await c.applyImport({title:'完整导入',chapters,analysis});
 const [row]=await c.dbBy('chapters','novelId',id);assert.equal(analysis.coverage.completedChunks,3);assert.equal(row.actualSummary,analysis.chapterSummaries[0].text);assert.match(row.actualSummary,/甲[\s\S]*乙/);
});
test('80 chapters including chapter 37 are covered and every layered candidate has exact evidence',async()=>{
 const c=await setup();assert.equal(typeof c.extractImportedBook,'function');
 const chapters=c.parseNovelText(fs.readFileSync(path.join(__dirname,'../../output/协作进度/80章导入中段证据样本.txt'),'utf8')).chapters;
 assert.equal(chapters.length,80);let calls=0;
 c.aiGenerate=async req=>{calls++;return model(req);};
 const result=await c.extractImportedBook(chapters,{remote:true});
 assert.equal(result.coverage.complete,true);assert.equal(result.coverage.completedChapters,80);assert.equal(calls,80);
 assert.equal(result.chapterSummaries.length,80);
 for(const name of ['顾简','紫色蜡','第三十七号账册','潮落不回'])assert.ok(result.entities.some(e=>e.name===name&&e.sourceChapterIndex===36),name);
 for(const row of [...result.entities,...result.timeline,...result.notes,...result.chapterSummaries])for(const ev of row.evidence){assert.equal(chapters[ev.sourceChapterIndex].content.slice(ev.sourceStart,ev.sourceEnd),ev.sourceQuote);}
});
test('long chapter covers its middle and boundary with merged distinct evidence; invented quotes are rejected',async()=>{
 const c=await setup(),content='甲'.repeat(53)+'顾简说道：潮落不回。'+'乙'.repeat(93)+'顾简收起紫色蜡。'+'丙'.repeat(60);
 c.aiGenerate=async req=>{const r=JSON.parse(model(req));if(req.importBlock.text.includes('顾简'))r.entities.push({kind:'character',name:'顾简',description:'其他证据',sourceQuote:req.importBlock.text.includes('紫色蜡')?'顾简收起紫色蜡。':'顾简说道：潮落不回。'});r.entities.push({kind:'character',name:'虚构',sourceQuote:'原文中并不存在的语句'});return JSON.stringify(r);};
 const result=await c.extractImportedBook([{content}],{remote:true,chunkSize:80,overlap:30});
 assert.equal(result.coverage.complete,true);assert.ok(result.coverage.totalChunks>2);
 assert.ok(!result.entities.some(e=>e.name==='虚构'));assert.ok(result.warnings.some(w=>/证据/.test(w)));
 const gu=result.entities.find(e=>e.name==='顾简');assert.ok(gu.evidence.some(e=>e.sourceQuote==='顾简说道：潮落不回。'));assert.ok(gu.evidence.some(e=>e.sourceQuote==='顾简收起紫色蜡。'));
});
test('failure, cancellation and resume do not report complete or regenerate successful chunks',async()=>{
 const c=await setup(),chapters=[{content:'第一段正文。'},{content:'第二段正文。'},{content:'第三段正文。'}];let calls=0;
 c.aiGenerate=async req=>{calls++;if(req.importBlock.sourceChapterIndex===1)throw new Error('中途失败');return model(req);};
 const partial=await c.extractImportedBook(chapters,{remote:true});assert.equal(partial.coverage.complete,false);assert.equal(partial.coverage.failedChunks,1);assert.equal(partial.coverage.completedChunks,2);
 c.aiGenerate=async req=>{calls++;return model(req);};const full=await c.extractImportedBook(chapters,{remote:true,previous:partial});assert.equal(full.coverage.complete,true);assert.equal(calls,4);
 const stop=new AbortController();calls=0;c.aiGenerate=async req=>{calls++;stop.abort();return model(req);};
 const cancelled=await c.extractImportedBook(chapters,{remote:true,signal:stop.signal});assert.equal(cancelled.coverage.complete,false);assert.equal(cancelled.coverage.cancelled,true);assert.equal(calls,1);
 c.aiGenerate=async req=>model(req);const changed=await c.extractImportedBook([{content:'改写正文'},...chapters.slice(1)],{remote:true,previous:full});assert.notEqual(changed.coverage.chapters[0].fingerprint,full.coverage.chapters[0].fingerprint);
});
test('import persists verified actual summaries and quarantines candidates; nested sources remap through backup',async()=>{
 const c=await setup();c.aiGenerate=async req=>model(req);
 const chapters=[{title:'中段',content:'顾简收起紫色蜡，暗号是潮落不回。'}],analysis=await c.extractImportedBook(chapters,{remote:true});
 await c.dbAdd('novels',{id:1,title:'别的书'});await c.dbAdd('chapters',{id:1,novelId:1,content:'别的书正文'});
 const nid=await c.applyImport({title:'导入书',chapters,entities:analysis.entities,analysis});
 const ch=(await c.dbBy('chapters','novelId',nid))[0],entities=await c.dbBy('entities','novelId',nid),drafts=await c.dbBy('drafts','novelId',nid);
 assert.equal(ch.content,chapters[0].content);assert.equal(ch.origin,'imported_original');assert.equal(ch.authority,'author_original');assert.ok(ch.actualSummary);assert.equal(ch.summarySyncedHash,c.contentFingerprint(ch.content));
 assert.ok(entities.every(e=>e.authority==='candidate_reference'&&e.status==='candidate'&&e.evidence.every(v=>v.sourceChapterId===ch.id)));
 assert.ok(drafts.length>=2);assert.equal(new Set(drafts.map(d=>d.batchId)).size,1);assert.ok(drafts.every(d=>d.status==='ready'&&d.sourceChapterId===ch.id&&d.evidence.every(v=>v.sourceChapterId===ch.id)));
 assert.equal((await c.dbBy('notes','novelId',nid)).length,0);assert.equal((await c.dbBy('timeline','novelId',nid)).length,0);
 const data={};for(const store of ['chapters','entities','notes','outline','drafts','timeline'])data[store]=clone(await c.dbBy(store,'novelId',nid));data.novels=[clone(await c.dbGet('novels',nid))];
 const valid=c.validateBackup({version:3,data}),copy=await c.commitImportedRows(valid),copyChapter=(await c.dbBy('chapters','novelId',copy.novelIds[0]))[0];
 assert.notEqual(copyChapter.id,ch.id);assert.ok((await c.dbBy('drafts','novelId',copy.novelIds[0])).every(d=>d.sourceChapterId===copyChapter.id&&d.evidence.every(e=>e.sourceChapterId===copyChapter.id)));
 const stale=await c.applyImport({title:'改写后',chapters:[{content:'已变化的正文'}],analysis});assert.equal((await c.dbBy('chapters','novelId',stale))[0].actualSummary,'');
 const incomplete=clone(analysis);incomplete.coverage.chunks[0].status='failed';const bad=await c.applyImport({title:'未完整分析',chapters,analysis:incomplete});assert.equal((await c.dbBy('chapters','novelId',bad))[0].actualSummary,'');
});
test('invalid summary/schema stays visibly failed, while offline scanning and blank chapters remain safe',async()=>{
 const c=await setup();c.aiGenerate=async()=>JSON.stringify({summary:{text:'虚构摘要',sourceQuote:'不存在'},entities:[],notes:[],timeline:[]});
 const bad=await c.extractImportedBook([{content:'只有真实正文'}],{remote:true});assert.equal(bad.coverage.complete,false);assert.equal(bad.chapterSummaries.length,0);assert.equal(bad.coverage.failedChunks,1);
 c.aiGenerate=async()=>'{"entities":[]}';const malformed=await c.extractImportedBook([{content:'只有真实正文'}],{remote:true});assert.equal(malformed.coverage.failedChunks,1);
 let last;const offline=await c.extractImportedBook([{content:'林昭说道：“走吧。”'.repeat(6)},{content:'  '}],{remote:false,chunkSize:40,onProgress:p=>last=clone(p)});
 assert.equal(offline.coverage.complete,true);assert.equal(last.completedChapters,2);assert.equal(offline.coverage.mode,'heuristic');assert.ok(offline.warnings.some(w=>/启发式/.test(w)));assert.ok(offline.entities.some(e=>e.name==='林昭'));
});
test('entities first discovered after retry default to selected instead of inheriting an empty old selection',async()=>{
 const c=await setup(),nodes=new Map();c.document.querySelector=id=>{if(!nodes.has(id))nodes.set(id,{value:'',innerHTML:'',className:'',textContent:'',querySelectorAll:()=>[]});return nodes.get(id);};c.ICO={};c.fmtNum=String;c.kindLabel=String;
 c.session={parsed:{chapters:[{content:'顾简'}]},entities:[],analysis:{},title:'作品'};vm.runInContext('_imp=session',c);
 c.refineEntitiesWithAI=async session=>{session.analysis=null;return [{kind:'character',name:'顾简',description:'原文出现'}];};
 await c.goImportStep3();assert.match(nodes.get('#imp-ai-body').innerHTML,/data-ei="0" checked/);
});
