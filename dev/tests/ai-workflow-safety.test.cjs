const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { IDBFactory } = require('fake-indexeddb');
const source = name => fs.readFileSync(path.join(__dirname, '../../app/js', name), 'utf8');
const deferred = () => { let resolve; const promise = new Promise(r => resolve = r); return { promise, resolve }; };
const clone = value => value == null ? value : structuredClone(value);

function fixture() {
  const records = {
    novels: new Map([[1,{id:1,title:'A',generation:{seed:'A idea',chapterCount:1,chapterWords:800}}],[2,{id:2,title:'B',generation:{seed:'B idea',chapterCount:1,chapterWords:800}}]]),
    chapters: new Map([[10,{id:10,novelId:1,title:'第一章',content:'甲乙丙丁',status:'draft'}]]),
    outline: new Map([[11,{id:11,novelId:1,title:'A old',summary:'A original',orderNum:1}],[21,{id:21,novelId:2,title:'B old',summary:'B original',orderNum:1}]]), drafts: new Map()
  };
  let serial=100, failAdd=false;
  const nodes=new Map(),adoptions=[],toasts=[],snapshots=[];
  const makeNode=()=>({value:'',textContent:'',innerHTML:'',dataset:{},isConnected:true,disabled:false,style:{},children:[],
    classList:{values:new Set(),add(v){this.values.add(v);},contains(v){return this.values.has(v);},remove(v){this.values.delete(v);}},
    get lastElementChild(){return this.children[this.children.length-1];},setAttribute(){},querySelector(s){return find(s,this);},querySelectorAll(){return [];},addEventListener(){},focus(){},scrollIntoView(){},prepend(n){this.children.unshift(n);},appendChild(n){this.children.push(n);return n;},remove(){this.isConnected=false;}});
  const find=(selector,scope)=>{const key=scope?selector+'@'+(scope.key||(scope.key=++serial)):selector;if(!nodes.has(key))nodes.set(key,makeNode());return nodes.get(key);};
  const db={transaction(names){
    const staging=Object.fromEntries(names.map(name=>[name,new Map([...records[name]].map(([k,v])=>[k,clone(v)]))]));
    let pending=0,aborted=false,finish;
    const tx={error:null,abort(){aborted=true;queueMicrotask(()=>tx.onabort?.());},objectStore(name){return {
      get(id){return request(()=>staging[name].get(id));},
      index(){return {getAll(id){return request(()=>[...staging[name].values()].filter(r=>r.novelId===id));}};},
      delete(id){return request(()=>staging[name].delete(id));},
      put(row){return request(()=>{staging[name].set(row.id,clone(row));return row.id;});},
      add(row){return request(()=>{if(failAdd)throw new Error('simulated disk failure');const id=++serial;staging[name].set(id,clone({...row,id}));return id;});}
    };}};
    function request(fn){pending++;const r={};queueMicrotask(()=>{if(aborted)return;try{r.result=clone(fn());r.onsuccess?.({target:r});}catch(e){tx.error=e;r.error=e;r.onerror?.();tx.abort();}finally{pending--;if(!pending&&!aborted){clearTimeout(finish);finish=setTimeout(()=>{if(aborted||pending)return;for(const name of names)records[name]=staging[name];tx.oncomplete?.();},0);}}});return r;}
    return tx;
  }};
  const c=vm.createContext({console,Map,Set,Date,JSON,Promise,structuredClone,Event,setTimeout,clearTimeout,AbortController,URL,
    S:{novel:clone(records.novels.get(1)),chapter:clone(records.chapters.get(10)),outline:[clone(records.outline.get(11))],chapters:[clone(records.chapters.get(10))],view:'write',ai:{on:true}},
    VIEWS:{},ICO:{},_db:db,_novelSelection:1,AI:{busy:false,cfg:{provider:'openai-compatible',endpoint:'https://fixture.invalid',model:'fixture'}},
    $:find,$$:()=>[],esc:String,uid:()=>++serial,now:()=>123,wordCount:s=>s.length,statusText:s=>s,
    window:{confirm:()=>true,addEventListener(){}},document:{createElement:makeNode,addEventListener(){},body:{appendChild(){},contains:()=>false}},
    toast:(...v)=>toasts.push(v),snapshot:async ch=>snapshots.push(clone(ch)),markDirty(){},scheduleSave(){},flushEditor:async()=>{},
    candsHtml:()=>'<candidate>',runAI:async cfg=>cfg.onDone?.('AI替换'),genLocalOutline:()=> '1. 新章：新内容',
    dbGet:async(name,id)=>clone(records[name].get(id)),dbBy:async(name,key,value)=>clone([...records[name].values()].filter(r=>r[key]===value)),
    dbAdd:async(name,row)=>{if(failAdd)throw new Error('simulated disk failure');const id=++serial;records[name].set(id,clone({...row,id}));return id;},
    dbPut:async(name,row)=>records[name].set(row.id,clone(row)),dbDel:async(name,id)=>records[name].delete(id),
    loadNovels:async()=>{},touchNovel:async()=>{},loadNovelData:async()=>{},refreshNovelSwitch:async()=>{},renderView(){},updateCrumb(){},
    GEN:{runtime:{running:false},state:n=>n.generation,save:async(id,p)=>Object.assign(records.novels.get(id).generation,p),run:async()=>{}},
  });
  for(const helper of ['chapterContentPatch','contentFingerprint'])vm.runInContext(source('01-store.js').match(new RegExp('function '+helper+'[\\s\\S]*?\\n\\}'))[0],c);
  for(const name of ['03b-ai-panel.js','05b-write-ai.js','07-view-plan.js','16-view-generation.js','17-ai-collaboration.js'])vm.runInContext(source(name),c);
  c.runAI=async cfg=>cfg.onDone?.('1. 新章：AI替换');
  c.bindCand=(scope,apply)=>adoptions.push(apply);
  find('#w-body').value='甲乙丙丁';
  return {c,records,find,nodes,adoptions,toasts,snapshots,makeNode,failAdd:()=>{failAdd=true;},run:s=>vm.runInContext(s,c)};
}

test('old selection candidate rejects changed text without losing the new input',async()=>{
  const h=fixture();await h.c.applySelectionAI('rewrite',{start:1,end:3,text:'乙丙'});
  h.find('#w-body').value=h.c.S.chapter.content='新甲乙丙丁';
  await assert.rejects(async()=>h.adoptions[0]('AI替换'),/原文.*变化/);
  assert.equal(h.c.S.chapter.content,'新甲乙丙丁');assert.equal(h.find('#w-body').value,'新甲乙丙丁');
});

test('valid old selection snapshots the original and changes exactly the selected range',async()=>{
  const h=fixture();await h.c.applySelectionAI('rewrite',{start:1,end:3,text:'乙丙'});await h.adoptions[0]('AI替换');
  assert.equal(h.c.S.chapter.content,'甲AI替换丁');assert.equal(h.snapshots[0]?.content,'甲乙丙丁');
});

test('selection snapshot waits cannot replace text typed while the snapshot is being saved',async()=>{
  const h=fixture(),gate=deferred(),entered=deferred();
  h.c.snapshot=async()=>{entered.resolve();await gate.promise;};
  await h.c.applySelectionAI('rewrite',{start:1,end:3,text:'乙丙'});
  const pending=h.adoptions[0]('AI替换');
  await Promise.race([entered.promise,new Promise(r=>setTimeout(r,20))]);
  h.find('#w-body').value=h.c.S.chapter.content='作者新输入';gate.resolve();
  await assert.rejects(async()=>pending,/原文.*变化/);assert.equal(h.find('#w-body').value,'作者新输入');
});

test('selection and continuation candidates never write into another current chapter',async()=>{
  for(const mode of ['selection','continue']){
    const h=fixture();if(mode==='selection')await h.c.applySelectionAI('rewrite',{start:1,end:3,text:'乙丙'});else await h.c.runWriteAI('continue');
    h.c.S.chapter={id:20,novelId:1,content:'另一章'};h.find('#w-body').value='另一章';
    await assert.rejects(async()=>h.adoptions[0]('AI替换'),/章节|编辑位置/);assert.equal(h.find('#w-body').value,'另一章');
  }
});

test('candidate buttons await success, recover after failure, and ignore duplicate clicks',async()=>{
  const h=fixture(),button=h.find('button'),card=h.find('#candidate'),scope=h.find('scope'),gate=deferred();let calls=0;
  button.dataset.candApply='candidate';h.c.$$=selector=>selector==='[data-cand-apply]'?[button]:[];
  h.c.$=(selector)=>selector==='#candidate'?card:{textContent:'candidate'};
  // Restore the production binder after installing the fixture callbacks.
  const binder=vm.runInContext('('+source('05b-write-ai.js').match(/function bindCand\(scope, onApply\) \{[\s\S]*?\n\}/)[0]+')',h.c);
  binder(scope,async()=>{calls++;await gate.promise;throw new Error('保存失败');});
  const pending=button.onclick();await button.onclick();assert.equal(calls,1);assert.equal(card.classList.contains('applied'),false);
  gate.resolve();await pending;assert.equal(button.disabled,false);assert.equal(card.classList.contains('applied'),false);assert.ok(h.toasts.some(t=>t[0].includes('保存失败')));
});

test('outline started in A replaces only A after switching to B',async()=>{
  const h=fixture(),gate=deferred(),entered=deferred();h.c.runAI=async cfg=>{entered.resolve();await gate.promise;await cfg.onDone('1. A generated：new');};
  const pending=h.c.genOutline(1);await entered.promise;
  h.c.S.novel=clone(h.records.novels.get(2));h.c.S.outline=[clone(h.records.outline.get(21))];gate.resolve();await pending;
  assert.equal(h.records.outline.get(21)?.title,'B old');assert.equal([...h.records.outline.values()].find(o=>o.title==='A generated')?.novelId,1);
});

test('outline generation refuses to overwrite author edits made during generation',async()=>{
  const h=fixture(),gate=deferred(),entered=deferred();h.c.runAI=async cfg=>{entered.resolve();await gate.promise;return cfg.onDone('1. generated：new');};
  const pending=h.c.genOutline(1);await entered.promise;h.records.outline.get(11).summary='Author changed';gate.resolve();
  await assert.rejects(pending,/大纲.*变化/);assert.equal(h.records.outline.get(11)?.summary,'Author changed');
});

test('outline insertion failure rolls back every deletion',async()=>{
  const h=fixture();h.failAdd();await assert.rejects(h.c.applyOutline('1. generated：new',1));
  assert.equal(h.records.outline.get(11)?.title,'A old');assert.equal(h.records.outline.get(21)?.title,'B old');
});

test('invalid outline counts never clear the existing structure',async()=>{
  const h=fixture();await assert.rejects(h.c.applyOutline('1. generated：new',0),/数量/);
  assert.equal(h.records.outline.get(11)?.title,'A old');
});

test('adopting an old chapter title cannot rename a different current chapter',async()=>{
  const h=fixture(),button=h.makeNode(),saved=[];button.dataset.name='AI title';
  h.c.genNames=()=> '1. AI title';h.c.$$=selector=>selector==='[data-name]'?[button]:[];
  h.c.saveChapter=async ch=>saved.push(clone(ch));await h.c.runWriteAI('naming');
  h.c.S.chapter={id:20,novelId:1,title:'Another title',content:'另一章'};h.find('#w-title').value='Another title';
  await button.onclick();assert.equal(saved.length,0);assert.equal(h.find('#w-title').value,'Another title');
});

test('flowRun keeps the clicked novel across a delayed save and editor flush',async()=>{
  const h=fixture(),gate=deferred(),entered=deferred(),calls=[];h.c.flowSaveForm=async()=>{entered.resolve();await gate.promise;};
  h.c.GEN.run=async(id)=>calls.push(id);h.c.flowUpdateProgress=()=>{};
  const pending=h.c.flowRun('setting');await entered.promise;h.c.S.novel=clone(h.records.novels.get(2));h.c._novelSelection=2;gate.resolve();await pending;
  assert.deepEqual(calls,[1]);
});

test('AI panel lookup stays within the requested page even when a hidden page precedes it',()=>{
  const h=fixture(),hidden={name:'hidden writing panel'},visible={name:'notes panel'};h.c.S.view='notes';
  h.c.$=(selector,scope)=>selector==='#view-notes'?{querySelector:()=>visible}:selector==='#ai-panel-body'?(scope?visible:hidden):null;
  assert.equal(typeof h.c.aiPanelBody,'function');assert.equal(h.c.aiPanelBody(),visible);
});

test('modern revision rechecks its source after awaiting the history snapshot',async()=>{
  const h=fixture(),gate=deferred(),entered=deferred();vm.runInContext(source('18-view-assistant.js'),h.c);
  const target=h.find('#w-body');target.id='w-body';target.selectionStart=1;target.selectionEnd=3;target.dispatchEvent=()=>{h.c.S.chapter.content=target.value;};
  h.c.isAIEditable=()=>true;const originalFind=h.c.$;h.c.$=(selector,scope)=>selector==='#ai-revision-mask'?null:originalFind(selector,scope);
  h.run('COLLAB.revise=async(id,input)=>({...input,text:"AI替换",draftId:1000})');
  h.c.snapshot=async()=>{entered.resolve();await gate.promise;};h.c.openTextRevision(target);
  const dialogNode=name=>[...h.nodes].find(([key])=>key.startsWith(name+'@'))?.[1];
  await dialogNode('#ar-generate').onclick();
  const pending=dialogNode('#ar-adopt').onclick();await entered.promise;
  target.value=h.c.S.chapter.content='作者新的原文';gate.resolve();await pending;
  assert.equal(target.value,'作者新的原文');assert.match(dialogNode('#ar-error').textContent,/原文.*变化/);
});

test('outline chapter adoption blocks a switched novel before creating any chapter',async()=>{
  const h=fixture(),writes=[];h.c.go=()=>{};h.c.S.view='outline';
  h.c.createChapter=async data=>{writes.push({novelId:h.c.S.novel.id,...data});return 100;};
  await h.c.writeFromNode(clone(h.records.outline.get(11)));
  h.c.S.novel=clone(h.records.novels.get(2));h.c.S.chapters=[];
  await assert.rejects(async()=>h.adoptions[0]('AI text'),/原作品|位置|切换/);assert.equal(writes.length,0);
});

test('a finished assistant adoption never attaches its receipt to a newer candidate',async()=>{
  const h=fixture(),gate=deferred();vm.runInContext(source('18-view-assistant.js'),h.c);h.c.S.view='assistant';
  h.c.receipt=gate.promise;h.run('COLLAB.adopt=()=>receipt');
  h.c.assistantShow({novelId:1,draftId:1,kind:'item',title:'A candidate',text:'A'});
  const pending=h.find('#as-adopt').onclick();
  h.c.assistantShow({novelId:1,draftId:2,kind:'item',title:'B candidate',text:'B'});h.find('#as-open').hidden=true;
  gate.resolve({store:'entities',id:100,novelId:1});await pending;
  assert.equal(h.find('#as-open').hidden,true);
});

for(const scenario of ['edited-during-snapshot','deleted-before-save'])test(`history restore preserves the current draft when ${scenario}`,async()=>{
  const h=fixture(),gate=deferred(),entered=deferred(),button=h.makeNode();button.dataset.restore='50';
  h.records.revisions=new Map([[50,{id:50,chapterId:10,content:'历史版本',at:100}]]);
  h.c.openDialog=()=>{};h.c.closeDialog=()=>{};h.c.fmtDate=String;h.c.fmtNum=String;h.c.$$=selector=>selector==='[data-restore]'?[button]:[];
  h.c.saveChapter=async()=>scenario==='deleted-before-save'?false:true;
  h.c.snapshot=async()=>{entered.resolve();await gate.promise;};
  await h.c.historyDialog(h.c.S.chapter);
  const pending=button.onclick();await entered.promise;
  if(scenario==='edited-during-snapshot')h.find('#w-body').value=h.c.S.chapter.content='作者新输入';
  gate.resolve();await pending;
  assert.equal(h.c.S.chapter.content,scenario==='edited-during-snapshot'?'作者新输入':'甲乙丙丁');
  assert.equal(h.toasts.some(t=>t[0].startsWith('已恢复')),false);
});

test('a failed title adoption retains a pending edit and can be retried',async()=>{
  const h=fixture(),button=h.makeNode(),pending=[];button.dataset.name='AI title';let fail=true;
  h.c.genNames=()=> '1. AI title';h.c.$$=selector=>selector==='[data-name]'?[button]:[];
  h.c.scheduleSave=ch=>pending.push(ch.id);h.c.saveChapter=async()=>{if(fail)throw new Error('disk full');return true;};
  await h.c.runWriteAI('naming');await button.onclick();assert.ok(pending.includes(10));
  fail=false;await button.onclick();assert.ok(h.toasts.some(t=>t[0].startsWith('已改为')));
});

test('a failed history restore keeps its replacement in the pending save buffer',async()=>{
  const h=fixture(),button=h.makeNode(),pending=[];button.dataset.restore='50';
  h.records.revisions=new Map([[50,{id:50,chapterId:10,content:'历史版本',at:100}]]);
  h.c.openDialog=()=>{};h.c.closeDialog=()=>{};h.c.fmtDate=String;h.c.fmtNum=String;h.c.$$=selector=>selector==='[data-restore]'?[button]:[];
  h.c.scheduleSave=ch=>pending.push(ch.id);h.c.saveChapter=async()=>{throw new Error('disk full');};
  await h.c.historyDialog(h.c.S.chapter);await button.onclick();assert.ok(pending.includes(10));
  assert.equal(h.toasts.some(t=>t[0].startsWith('已恢复')),false);
});

test('a completed history restore leaves a newer dialog open',async()=>{
  const h=fixture(),button=h.makeNode(),gate=deferred(),entered=deferred();let closes=0;button.dataset.restore='50';
  h.records.revisions=new Map([[50,{id:50,chapterId:10,content:'历史版本',at:100}]]);
  h.c._dialogVersion=1;h.c.openDialog=()=>{};h.c.closeDialog=()=>{closes++;};h.c.fmtDate=String;h.c.fmtNum=String;h.c.$$=selector=>selector==='[data-restore]'?[button]:[];
  h.c.saveChapter=async()=>true;h.c.snapshot=async()=>{entered.resolve();await gate.promise;};
  await h.c.historyDialog(h.c.S.chapter);const pending=button.onclick();await entered.promise;
  h.c._dialogVersion=2;gate.resolve();await pending;assert.equal(closes,0);
});

for(const mode of ['commit','abort'])test(`outline replacement ${mode} respects actual IndexedDB transaction boundaries`,async()=>{
  const c=vm.createContext({console,indexedDB:new IDBFactory(),structuredClone,VIEWS:{},toast(){},loadNovelData:async()=>{},renderView(){}});
  vm.runInContext(source('01-store.js'),c);vm.runInContext(source('07-view-plan.js'),c);await c.openDB();
  await c.dbPut('novels',{id:1,title:'A'});await c.dbPut('novels',{id:2,title:'B'});
  await c.dbPut('outline',{id:11,novelId:1,title:'A original'});await c.dbPut('outline',{id:21,novelId:2,title:'B original'});
  const expected=await c.dbBy('outline','novelId',1);
  if(mode==='abort'){
    vm.runInContext(`const begin=_db.transaction.bind(_db);_db.transaction=(names,mode)=>{const tx=begin(names,mode);if(mode==='readwrite'&&names.includes('outline')){const table=tx.objectStore('outline'),add=table.add.bind(table);table.add=row=>{const request=add(row);request.addEventListener('success',()=>tx.abort());return request;};}return tx;}`,c);
    await assert.rejects(c.replaceOutlineRecords(1,expected,[{novelId:1,title:'replacement'}]));
    assert.equal((await c.dbGet('outline',11)).title,'A original');
  }else{
    await c.replaceOutlineRecords(1,expected,[{novelId:1,title:'replacement'}]);
    assert.equal(await c.dbGet('outline',11),undefined);assert.equal((await c.dbBy('outline','novelId',1))[0].title,'replacement');
  }
  assert.equal((await c.dbGet('outline',21)).title,'B original');
});

test('outline chapter adoption cannot append twice after node persistence fails',async()=>{
  const h=fixture();h.c.S.view='outline';h.c.S.chapter.title=h.c.S.chapters[0].title='A old';h.records.chapters.get(10).title='A old';
  h.c.go=()=>{};let fail=true;
  h.c.saveChapter=async ch=>{h.records.chapters.set(ch.id,clone(ch));return true;};
  const put=h.c.dbPut;h.c.dbPut=async(name,row)=>{if(name==='outline'&&fail)throw new Error('node write failed');return put(name,row);};
  h.records.revisions=new Map();
  // The real transaction also aborts if a node put fails after the chapter request.
  const transaction=h.c._db.transaction.bind(h.c._db);h.c._db.transaction=names=>{const tx=transaction(names);if(names.includes('chapters')&&names.includes('outline')){const objectStore=tx.objectStore.bind(tx);tx.objectStore=name=>{const table=objectStore(name);if(name==='outline'){const write=table.put;table.put=row=>{if(fail){tx.error=new Error('node write failed');tx.abort();return {};}return write(row);};}return table;};}return tx;};
  await h.c.writeFromNode(clone(h.records.outline.get(11)));
  await assert.rejects(h.adoptions[0]('AI候选'),/node write failed/);fail=false;
  await h.adoptions[0]('AI候选');
  assert.equal(h.records.chapters.get(10).content,'甲乙丙丁\n\nAI候选');
});

test('offline notes tidy preserves supplied facts and removes repeated paragraphs',async()=>{
  const h=fixture();h.c.AI.cfg.provider='local';h.c.S.entities=[];h.c.genEntities=()=>[{name:'random person',description:'invented'}];
  const request=await h.c.buildRequest('notes-tidy',{selection:'观测台位于城东。\r\n\r\n档案馆位于城西。\n\n观测台位于城东。'});
  assert.equal(request.localText,'观测台位于城东。\n\n档案馆位于城西。');
});

for(const intent of ['note-expand','entity-expand','prompt-run'])test(`offline ${intent} explains the missing model instead of fabricating entity output`,async()=>{
  const h=fixture();h.c.AI.cfg.provider='local';h.c.S.entities=[];h.c.genEntities=()=>[{name:'random person',description:'invented'}];
  const request=await h.c.buildRequest(intent,{selection:'事实',content:'事实',prompt:'保持事实'});
  assert.equal(request,null);assert.ok(h.toasts.some(t=>/模型|接口/.test(t[0])));
});
