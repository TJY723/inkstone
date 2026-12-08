const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const { IDBFactory } = require('fake-indexeddb');
function setup() {
  const nodes = new Map();
  const node = s => { if (!nodes.has(s)) nodes.set(s, { innerHTML:'', value:'', disabled:false, focus(){}, insertAdjacentHTML(){}, classList:{add(){},remove(){}} }); return nodes.get(s); };
  const ctx = vm.createContext({console, setTimeout, clearTimeout, VIEWS:{}, ICO:{}, S:{novel:{id:1}, view:'ideas', chapters:[], timeline:[], ideas:[], outline:[],entities:[]},
    $:node, $$:()=>[], now:()=>1, esc:String, wordCount:t=>String(t||'').length, hashStr:t=>t.length,
    toast(){}, genStatusHtml:()=>'', openDialog:opts=>ctx.dialog=opts, closeDialog(){}, loadNovelData:async()=>{}, renderView(){},go(){},touchNovel:async()=>{}});
  vm.runInContext(fs.readFileSync(path.join(root,'app/js/11-view-extra.js'),'utf8'),ctx);
  return {ctx,node};
}
test('timeline extracts whole Chinese dates and relative qualifiers',async()=>{
  const {ctx}=setup(); const added=[];
  ctx.S.chapters=[{id:3,title:'线索',content:'五月三日夜里，林昭收到一封很长的来信。五月四日清晨，苏黎来到档案馆查证。十年前，沈砚独自走入了旧观测台。'}];
  ctx.dbBy=async()=>[];ctx.dbAdd=async(s,o)=>added.push(o);ctx.dbDel=async()=>{};
  ctx.COLLAB={createBatchDrafts:async(id,items)=>{added.push(...items);return {batchId:'timeline-test',items};}};
  ctx.document={getElementById:()=>null};
  await vm.runInContext('genTimeline()',ctx);
  assert.deepEqual(added.map(x=>x.patch.time),['五月三日夜里','五月四日清晨','十年前']);
  assert.ok(added.every(x=>x.sourceChapterId===3&&x.patch.chapterId===3));
  assert.ok(added.every(x=>x.targetStore==='timeline'&&x.authority==='candidate_reference'));
});
test('timeline never invents numeric chronology for unresolved relative time',()=>{
  const {ctx}=setup();
  assert.equal(vm.runInContext('parseTimeToTimestamp("十年前")',ctx),null);
  assert.equal(vm.runInContext('parseTimeToTimestamp("翌日")',ctx),null);
  assert.equal(vm.runInContext('parseTimeToTimestamp("不明时间")',ctx),null);
  assert.equal(vm.runInContext('parseTimeToTimestamp("2026-02-30")',ctx),null);
});
test('simultaneous events are review hints, not proven story conflicts',()=>{
  const {ctx}=setup();ctx.S.timeline=[{time:'五月',timestamp:5,title:'甲吃饭'},{time:'五月',timestamp:5,title:'乙睡觉'}];
  vm.runInContext('checkTimeConflicts()',ctx);
  assert.doesNotMatch(ctx.dialog.body,/发现 1 处问题|未发现冲突|排序一致/);
  assert.match(ctx.dialog.body,/不代表|不能/);
});
test('cancelled idea outline generation does not silently manufacture an outline',async()=>{
  const {ctx}=setup();const added=[];ctx.S.ideas=[{id:1,novelId:1,text:'旧灵感'}];ctx.runAI=async()=>'';ctx.dbAdd=async(s,o)=>added.push(o);
  await vm.runInContext('ideasToOutline()',ctx);assert.equal(added.length,0);
});
test('idea outline keeps the originating novel after generation and does not navigate B',async()=>{
  const {ctx}=setup();const added=[],navigated=[];ctx.S.ideas=[{id:1,novelId:1,text:'A灵感'}];
  ctx.runAI=async()=>{ctx.S.novel={id:2};ctx.S.ideas=[];return 'A大纲：正确摘要';};
  ctx.dbBy=async()=>[];ctx.dbGet=async(s,id)=>({id});ctx.dbPut=async()=>{};ctx.dbAdd=async(s,o)=>added.push(o);ctx.go=v=>navigated.push(v);
  await vm.runInContext('ideasToOutline()',ctx);assert.equal(added[0].novelId,1);assert.equal(navigated.length,0);
});
function dialogSetup() {
  const h=setup();h.ctx.document={};
  vm.runInContext(fs.readFileSync(path.join(root,'app/js/03-ui.js'),'utf8'),h.ctx);
  // Application toast needs DOM timers; capture errors instead at this boundary.
  h.ctx.toast=(message)=>h.message=message;
  return h;
}
test('failed dialog save stays open and becomes retryable',async()=>{
  const h=dialogSetup();h.ctx.bad=async()=>{throw new Error('磁盘写入失败');};
  vm.runInContext('openDialog({title:"保存",body:"正文",onOk:bad})',h.ctx);
  await h.node('[data-dlg-ok]').onclick();
  assert.equal(h.node('[data-dlg-ok]').disabled,false);
  assert.match(h.message,/磁盘写入失败/);
});
test('an old pending dialog cannot close a newer dialog',async()=>{
  const h=dialogSetup();let release;h.ctx.pending=()=>new Promise(r=>release=r);
  let closed=0;h.node('#mask').classList.remove=()=>closed++;
  vm.runInContext('openDialog({title:"旧",body:"",onOk:pending})',h.ctx);
  const p=h.node('[data-dlg-ok]').onclick();
  vm.runInContext('openDialog({title:"新",body:""})',h.ctx);release();await p;
  assert.equal(closed,0);
});
async function databaseSetup(){
  const h=setup();h.ctx.indexedDB=new IDBFactory();h.ctx.structuredClone=structuredClone;
  h.ctx.document={querySelector:h.node,querySelectorAll:()=>[]};
  vm.runInContext(fs.readFileSync(path.join(root,'app/js/01-store.js'),'utf8'),h.ctx);
  await h.ctx.openDB();
  const novelId=await h.ctx.dbAdd('novels',{title:'A'});
  const ideaId=await h.ctx.dbAdd('ideas',{novelId,text:'完整的多行正文\n第二行原文'});
  return {...h,novelId,ideaId};
}
test('idea conversion commits the exact text and deletes its source atomically',async()=>{
  const h=await databaseSetup();const id=await h.ctx.convertIdeaToChapter(h.ideaId,h.novelId);
  const ch=await h.ctx.dbGet('chapters',id);assert.equal(ch.content,'完整的多行正文\n第二行原文');
  assert.equal(ch.novelId,h.novelId);assert.equal(await h.ctx.dbGet('ideas',h.ideaId),undefined);
});
test('repeated idea conversion cannot create duplicate chapters',async()=>{
  const h=await databaseSetup();const results=await Promise.allSettled([h.ctx.convertIdeaToChapter(h.ideaId,h.novelId),h.ctx.convertIdeaToChapter(h.ideaId,h.novelId)]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal((await h.ctx.dbAll('chapters')).length,1);
});
test('failed idea conversion leaves source and no partial chapter',async()=>{
  const h=await databaseSetup();await assert.rejects(h.ctx.convertIdeaToChapter(h.ideaId,h.novelId+1));
  assert.ok(await h.ctx.dbGet('ideas',h.ideaId));assert.equal((await h.ctx.dbAll('chapters')).length,0);
});
test('timeline replacement preserves manual events and rolls back failed writes',async()=>{
  const h=await databaseSetup();
  await h.ctx.dbAdd('timeline',{id:1,novelId:h.novelId,title:'手动',auto:false});
  await h.ctx.dbAdd('timeline',{id:2,novelId:h.novelId,title:'旧提取',auto:true});
  await assert.rejects(h.ctx.replaceAutoTimeline(h.novelId,[{id:1,title:'碰撞'}]));
  assert.equal((await h.ctx.dbAll('timeline')).length,2);
  await h.ctx.replaceAutoTimeline(h.novelId,[{title:'新提取'}]);
  assert.deepEqual((await h.ctx.dbAll('timeline')).map(x=>x.title),['手动','新提取']);
});
test('relationship graph does not convert explicit denial into friendship',async()=>{
  const {ctx,node}=setup();ctx.S.entities=[{id:1,kind:'character',name:'甲'},{id:2,kind:'character',name:'乙'}];
  ctx.S.chapters=[{content:'甲和乙都否认彼此是好友。'}];
  await ctx.genGraph('full');
  assert.doesNotMatch(node('#graph-canvas').innerHTML,/好友/);
});
test('draft append writes exact text, removes source and records prior content',async()=>{
  const h=await databaseSetup();const chId=await h.ctx.dbAdd('chapters',{novelId:h.novelId,content:'原章',title:'章'});
  const draftId=await h.ctx.dbAdd('drafts',{novelId:h.novelId,text:'完整草稿'});
  await h.ctx.transferDraftToChapter(draftId,h.novelId,{id:chId,content:'原章'});
  assert.equal((await h.ctx.dbGet('chapters',chId)).content,'原章\n\n完整草稿');
  assert.equal(await h.ctx.dbGet('drafts',draftId),undefined);
  assert.ok((await h.ctx.dbBy('revisions','chapterId',chId)).some(r=>r.content==='原章'));
});
test('draft append rejects changed chapter without losing source or new writing',async()=>{
  const h=await databaseSetup();const chId=await h.ctx.dbAdd('chapters',{novelId:h.novelId,content:'作者新写的内容'});
  const draftId=await h.ctx.dbAdd('drafts',{novelId:h.novelId,text:'完整草稿'});
  await assert.rejects(h.ctx.transferDraftToChapter(draftId,h.novelId,{id:chId,content:'旧正文'}));
  assert.equal((await h.ctx.dbGet('chapters',chId)).content,'作者新写的内容');assert.ok(await h.ctx.dbGet('drafts',draftId));
});
test('draft new chapter targets its source novel and cannot be consumed twice',async()=>{
  const h=await databaseSetup();const draftId=await h.ctx.dbAdd('drafts',{novelId:h.novelId,text:'草稿正文',intent:'续写'});
  const id=await h.ctx.transferDraftToChapter(draftId,h.novelId);
  assert.equal((await h.ctx.dbGet('chapters',id)).content,'草稿正文');
  await assert.rejects(h.ctx.transferDraftToChapter(draftId,h.novelId));
  assert.equal((await h.ctx.dbAll('chapters')).length,1);
});
test('saving an open timeline form cannot recreate a deleted event',async()=>{
  const h=await databaseSetup();const id=await h.ctx.dbAdd('timeline',{novelId:h.novelId,time:'五月三日',title:'原事件'});
  h.ctx.timelineDialog(await h.ctx.dbGet('timeline',id));
  h.node('#tl-time').value='五月四日';h.node('#tl-title').value='编辑事件';
  await h.ctx.dbDel('timeline',id);
  await assert.rejects(h.ctx.dialog.onOk(),/已删除|已变化/);
  assert.equal(await h.ctx.dbGet('timeline',id),undefined);
});
test('timeline extraction failure is reported and can be retried',async()=>{
  const {ctx,node}=setup();let message='';
  ctx.toast=t=>message=t;ctx.genTimeline=async()=>{throw new Error('存储空间不足');};
  ctx.bindTimeline();await node('#tl-gen').onclick();
  assert.match(message,/存储空间不足/);
});
