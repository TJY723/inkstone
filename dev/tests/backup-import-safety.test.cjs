const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const {IDBFactory,IDBObjectStore}=require('fake-indexeddb');
const js=name=>fs.readFileSync(path.join(__dirname,'../../app/js',name),'utf8');
const copy=x=>JSON.parse(JSON.stringify(x));
async function setup(initial={}) {
  const messages=[];
  const ctx=vm.createContext({console, indexedDB:new IDBFactory(),crypto:webcrypto,TextEncoder,
    VIEWS:{},document:{querySelectorAll:()=>[]},localStorage:{getItem:()=>null},refreshNovelSwitch:async()=>{},renderView:()=>{},toast:(...args)=>messages.push(args)});
  for(const file of ['01-store.js','08-view-misc.js','10-import.js','12-export.js'])vm.runInContext(js(file),ctx);
  await ctx.openDB();
  for(const [table,rows] of Object.entries(initial))for(const row of rows)await ctx.dbPut(table,row);
  return {ctx,messages,all:async table=>copy(await ctx.dbAll(table))};
}
const fixture=()=>({version:3,data:{
 novels:[{id:1,title:'备份作品',generation:{chapters:[{key:'gen-a',chapterId:10,status:'done'}]}}],
 chapters:[{id:10,novelId:1,title:'备份章',content:'备份正文',status:'draft',generationKey:'gen-a',compositionKey:8}],
 entities:[{id:2,novelId:1,name:'人物'}],notes:[{id:3,novelId:1,body:'资料'}],
 outline:[{id:4,novelId:1,chapterId:10,generationKey:'gen-a'}],
 prompts:[{id:5,name:'模板',body:'模板正文'}],
 revisions:[{id:6,novelId:1,chapterId:10,content:'旧正文'}],
 drafts:[{id:8,novelId:1,intent:'compose',text:'候选',payload:{novelId:1,draftId:8,chapterId:10,applied:{store:'chapters',id:10}}},
 {id:9,novelId:1,intent:'generation',key:'gen-a',text:'流程草稿'}],
 ideas:[{id:11,novelId:1,body:'灵感'}],timeline:[{id:12,novelId:1,title:'时间线'}]
}});
const local={novels:[{id:1,title:'本机作品'}],chapters:[{id:10,novelId:1,content:'本机正文'}],settings:[{k:'ai',v:{apiKey:'keep-private'}}]};

test('a backup carries conversations to the restored book without copying credentials or executable plans',async()=>{
 const source=await setup({novels:[{id:1,title:'待迁移'}],settings:[
   {k:'ai',v:{apiKey:'private-key'}},
   {k:'agent:chat:1',v:{messages:[{role:'user',text:'这是角色的秘密',plan:{state:'running'}}]}},
   {k:'agent:chat:1:archive',v:[{at:20,messages:[{role:'agent',text:'旧的讨论'}]}]},
   {k:'agent:grant:old',v:{scope:'authorization'}}
 ]});
 const backup=await source.ctx.exportAll();
 assert.doesNotMatch(JSON.stringify(backup),/private-key|authorization|"plan"/);
 const target=await setup(local);
 const result=await target.ctx.importData(backup);
 const key='agent:chat:'+result.novelIds[0];
 assert.notEqual(result.novelIds[0],1);
 assert.equal((await target.ctx.dbGet('settings',key)).v.messages[0].text,'这是角色的秘密');
 assert.equal((await target.ctx.dbGet('settings',key+':archive')).v[0].messages[0].text,'旧的讨论');
 assert.equal((await target.ctx.dbGet('settings','ai')).v.apiKey,'keep-private');
});

test('clearing workspace content removes conversations and grants but retains AI connection settings',async()=>{
 const h=await setup({novels:local.novels,settings:[...local.settings,
   {k:'agent:chat:1',v:{messages:[{role:'user',text:'需要清空'}]}},
   {k:'agent:chat:1:archive',v:[]},{k:'agent:grant:plan',v:{}},{k:'agent:effect:step',v:{}}
 ]});
 await h.ctx.clearStoredContent();
 assert.deepEqual(await h.all('settings'),local.settings);
});
for(const [label,initial] of [['empty',{}],['both IDs collide',local],['novel ID collides',{novels:local.novels}],['chapter ID collides',{novels:[{id:2,title:'本机作品'}],chapters:[{id:10,novelId:2,content:'本机正文'}]}]]) {
 test('backup restores an entire independent novel when '+label,async()=>{
  const h=await setup(initial),source=fixture();await h.ctx.importData(source);
  const novel=(await h.all('novels')).find(n=>n.title==='备份作品');assert.ok(novel);
  const ch=(await h.all('chapters')).find(c=>c.novelId===novel.id);assert.ok(ch,'restored novel must retain its chapter');assert.equal(ch.content,'备份正文');
  assert.equal(novel.generation.chapters[0].chapterId,ch.id);
  assert.equal(novel.generation.chapters[0].key,ch.generationKey);
  const drafts=await h.all('drafts'),draft=drafts.find(d=>d.intent==='compose');
  assert.equal(ch.compositionKey,draft.id);assert.equal(draft.payload.draftId,draft.id);
  assert.equal(draft.payload.novelId,novel.id);assert.equal(draft.payload.chapterId,ch.id);
  assert.equal(draft.payload.applied.id,ch.id);
  assert.equal(drafts.find(d=>d.intent==='generation').key,ch.generationKey);
  for(const store of ['entities','notes','outline','revisions','drafts','ideas','timeline'])assert.ok((await h.all(store)).every(r=>r.novelId===novel.id),store);
  for(const store of ['outline','revisions'])assert.equal((await h.all(store))[0].chapterId,ch.id);
  assert.equal((await h.all('prompts'))[0].body,'模板正文');
  for(const row of initial.chapters||[])assert.deepEqual(await h.ctx.dbGet('chapters',row.id),row);
  assert.deepEqual(source,fixture(),'source backup is never mutated');
 });
}
test('identical backup is skipped as a whole; changed backup creates a fresh complete copy',async()=>{
 const h=await setup(local),source=fixture();await h.ctx.importData(source);await h.ctx.importData(copy(source));
 assert.equal((await h.all('novels')).length,2);assert.equal((await h.all('chapters')).length,2);
 assert.ok(h.messages.some(m=>/已导入过|重复|跳过/.test(m[0])));
 source.data.chapters[0].content='备份的新稿';await h.ctx.importData(source);
 assert.equal((await h.all('novels')).length,3);assert.equal((await h.all('chapters')).length,3);
 assert.deepEqual(await h.ctx.dbGet('settings','ai'),local.settings[0]);
});
for(const [label,mutate] of [
 ['future version',x=>x.version=99],['missing version',x=>delete x.version],['bad table',x=>x.data.chapters={}],
 ['orphan novel',x=>x.data.chapters[0].novelId=999],['duplicate ID',x=>x.data.novels.push(copy(x.data.novels[0]))],
 ['cross-novel chapter',x=>{x.data.novels.push({id:2,title:'别的作品'});x.data.revisions[0].novelId=2;}],
 ['cross-novel applied candidate',x=>{x.data.novels.push({id:2,title:'别的作品'});x.data.chapters.push({id:99,novelId:2});x.data.drafts[0].payload.applied.id=99;}],
 ['cross-novel composition source',x=>{x.data.novels.push({id:2,title:'别的作品'});x.data.drafts.push({id:99,novelId:2});x.data.chapters[0].compositionKey=99;}],
 ['invalid chapter text',x=>x.data.chapters[0].content={bad:'body'}],
 ['invalid generation chapters',x=>x.data.novels[0].generation.chapters={}]
])test('invalid backup rejects '+label+' without writes',async()=>{
 const h=await setup(local),source=fixture();mutate(source);await assert.rejects(h.ctx.importData(source));
 assert.deepEqual(await h.all('novels'),local.novels);assert.deepEqual(await h.all('chapters'),local.chapters);
 assert.equal((await h.all('entities')).length,0);
});
test('concurrent imports of one backup commit one copy and do not import private settings',async()=>{
 const h=await setup(local),source=fixture();source.data.settings=[{k:'ai',v:{apiKey:'untrusted'}}];
 const results=await Promise.all([h.ctx.importData(source),h.ctx.importData(copy(source))]);
 assert.equal(results.filter(r=>r.skipped).length,1);assert.equal((await h.all('novels')).length,2);
 assert.deepEqual(await h.ctx.dbGet('settings','ai'),local.settings[0]);
});
test('older supported backup versions restore their available content',async()=>{
 const h=await setup();await h.ctx.importData({version:1,data:{novels:[{id:5,title:'旧版本'}],chapters:[{id:4,novelId:5,content:'旧稿'}],revisions:[{id:2,chapterId:4,content:'更早稿'}]}});
 const ch=(await h.all('chapters'))[0],rev=(await h.all('revisions'))[0];assert.equal(rev.chapterId,ch.id);assert.equal(rev.novelId,ch.novelId);
});
for (const hasOwner of [true,false]) test('legacy orphan revisions are preserved as visible recovery drafts, owner exists: '+hasOwner,async()=>{
 const h=await setup(),source={version:3,data:{novels:hasOwner?[{id:1,title:'仍在的作品'}]:[],revisions:[{id:8,novelId:1,chapterId:10,content:'不能丢失的旧稿',at:123}]}};
 await assert.doesNotReject(h.ctx.importData(source));
 const drafts=await h.all('drafts');assert.equal(drafts.length,1);assert.equal(drafts[0].text,'不能丢失的旧稿');
 assert.ok((await h.all('novels')).some(n=>n.id===drafts[0].novelId));
 await h.ctx.importData(copy(source));assert.equal((await h.all('drafts')).length,1);
 assert.ok(h.messages.some(m=>/历史/.test(m[0])));
});
test('a write failure rolls back every new record and the duplicate marker',async()=>{
 const h=await setup(local);const original=IDBObjectStore.prototype.put;
 IDBObjectStore.prototype.put=function(value,...args){if(this.name==='drafts')throw new Error('injected storage failure');return original.call(this,value,...args);};
 try{await assert.rejects(h.ctx.importData(fixture()),/storage failure/);}finally{IDBObjectStore.prototype.put=original;}
 assert.deepEqual(await h.all('novels'),local.novels);assert.deepEqual(await h.all('chapters'),local.chapters);
 assert.deepEqual(await h.all('settings'),local.settings);
 await h.ctx.importData(fixture());assert.equal((await h.all('novels')).length,2);
});
test('missing optional deleted chapter references are cleared instead of linking a local chapter',async()=>{
 const h=await setup(),source=fixture();source.data.novels[0].generation.chapters.push({key:'deleted',chapterId:99});
 source.data.drafts[0].payload.chapterId=99;await h.ctx.importData(source);
 const novel=(await h.all('novels')).find(n=>n.title==='备份作品');assert.equal(novel.generation.chapters[1].chapterId,null);
 assert.equal((await h.all('drafts'))[0].payload.chapterId,null);
});
test('plain text import creates draft chapters and commits all contents together',async()=>{
 const h=await setup();const id=await h.ctx.applyImport({title:'导入作品',chapters:[{title:'第一章',content:'原始正文'}]});
 assert.equal((await h.all('chapters'))[0].status,'draft');assert.equal((await h.all('chapters'))[0].novelId,id);
});
test('plain text import failure leaves no partial novel',async()=>{
 const h=await setup(local);const original=IDBObjectStore.prototype.add;
 IDBObjectStore.prototype.add=function(value,...args){if(this.name==='chapters')throw new Error('injected chapter failure');return original.call(this,value,...args);};
 try{await assert.rejects(h.ctx.applyImport({title:'不完整书',chapters:[{content:'正文'}]}));}finally{IDBObjectStore.prototype.add=original;}
 assert.deepEqual(await h.all('novels'),local.novels);
});
test('onlyWritten export rejects books containing only empty chapters',async()=>{
 const h=await setup();let downloads=0;h.ctx.exportTXT=()=>downloads++;
 vm.runInContext("S.novel={id:1,title:'空作品'};S.chapters=[{id:1,content:'  '}];",h.ctx);
 await h.ctx.exportNovel('txt',{onlyWritten:true});assert.equal(downloads,0);
 assert.ok(h.messages.some(m=>/没有正文/.test(m[0])));
});
test('export dialog bottom cancel uses the dialog close contract',async()=>{
 const h=await setup();let config;h.ctx.ICO={};h.ctx.openDialog=c=>{config=c;};h.ctx.$$=()=>[];
 vm.runInContext("S.novel={id:1,title:'测试'};",h.ctx);h.ctx.openExportDialog();
 assert.match(config.body,/data-dlg-cancel/);
});
test('export flushes the editor and refuses a changed target before downloading',async()=>{
 const h=await setup();let downloads=0,flushed=0;h.ctx.exportTXT=()=>downloads++;
 vm.runInContext("S.novel={id:1,title:'原作品'};S.chapters=[{id:1,content:'原稿'}];",h.ctx);
 h.ctx.flushEditor=async()=>{flushed++;vm.runInContext("S.novel={id:2,title:'新作品'};S.chapters=[{id:2,content:'新作品正文'}];",h.ctx);};
 await h.ctx.exportNovel('txt',{onlyWritten:true},1);assert.equal(flushed,1);assert.equal(downloads,0);
});
test('clearing contents clears all caches and restore markers but preserves AI settings',async()=>{
 const h=await setup(local);await h.ctx.importData(fixture());
 vm.runInContext("S.drafts=[{id:1}];S.ideas=[{id:2}];S.timeline=[{id:3}];S.counts={1:{wc:5}};S.stats={1:{}};",h.ctx);
 assert.equal(typeof h.ctx.clearStoredContent,'function');await h.ctx.clearStoredContent();
 assert.deepEqual(await h.all('novels'),[]);assert.deepEqual(await h.all('settings'),local.settings);
 assert.equal(vm.runInContext('S.drafts.length+S.ideas.length+S.timeline.length+Object.keys(S.counts).length+Object.keys(S.stats).length',h.ctx),0);
 await h.ctx.importData(fixture());assert.equal((await h.all('novels')).length,1);
});
test('clearing contents is rejected while a generation job can still write records',async()=>{
 const h=await setup(local);h.ctx.AI={busy:true};assert.equal(typeof h.ctx.clearStoredContent,'function');
 await assert.rejects(h.ctx.clearStoredContent(),/AI|任务/);assert.deepEqual(await h.all('novels'),local.novels);
});
test('clearing contents invalidates an already pending novel selection',async()=>{
 const h=await setup(local);let release,started;const held=new Promise(r=>release=r),ready=new Promise(r=>started=r),read=h.ctx.dbBy;
 h.ctx.dbBy=async(...args)=>{const rows=await read(...args);started();await held;return rows;};
 const selecting=h.ctx.selectNovel(1);await ready;await h.ctx.clearStoredContent();release();await selecting;
 assert.equal(vm.runInContext('S.novel',h.ctx),null);assert.equal(vm.runInContext('S.chapters.length',h.ctx),0);
});
