const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
function setup(){
 const nodes=()=>({innerHTML:'',value:'乙正文',textContent:'',children:[],prepend(x){this.children.unshift(x);},querySelector(){return nodes();},remove(){}});
 const panels={notes:nodes(),prompts:nodes(),review:nodes()},hidden=nodes(),editor=nodes(),callbacks=[],writes=[],messages=[];
 const S={novel:{id:1,title:'甲'},chapter:{id:10,novelId:1,content:'甲正文'},notes:[{id:20,novelId:1,body:'资料原文'}],entities:[],ai:{on:true}};
 const ctx=vm.createContext({S,VIEWS:{},ICO:{},document:{createElement:nodes},
  $:(selector,root)=>root?root.querySelector(selector):selector==='#ai-panel-body'?hidden:selector==='#w-body'?editor:nodes(),
  $$:()=>[],aiPanelBody:view=>panels[view],esc:String,now:()=>1,todayStr:()=>'',wordCount:x=>x.length,
  candsHtml:()=>'',bindCand:(out,cb)=>callbacks.push(cb),runAI:async cfg=>cfg.onDone('生成候选'),
  dbAdd:async(k,row)=>writes.push([k,row]),dbPut:async(k,row)=>writes.push([k,row]),
  dbGet:async(k,id)=>k==='novels'?{id}:k==='notes'?S.notes.find(n=>n.id===id):k==='chapters'?S.chapter:null,
  loadNovelData:async()=>{},renderView:()=>{},touchNovel:async()=>{},markDirty:()=>{},scheduleSave:ch=>writes.push(['chapters',ch]),
  toast:(...args)=>messages.push(args),copyText:()=>{},hashStr:()=>1,genEntities:()=>[{name:'人物',kind:'character'}],kindLabel:String
 });
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../../app/js/08-view-misc.js'),'utf8'),ctx);ctx.fillPrompt=()=>'';
 return {ctx,S,panels,hidden,editor,callbacks,writes,messages};
}
for(const [fn,arg,view] of [['runNotesAI','tidy','notes'],['aiEntitiesFromNotes',null,'notes'],['runPrompt',{name:'模板',body:''},'prompts'],['aiFixIssue',{title:'问题',desc:'描述'},'review']])test(fn+' displays its result in its own panel after another view has mounted',async()=>{
 const h=setup();await h.ctx[fn](arg);assert.equal(h.hidden.children.length,0);assert.equal(h.panels[view].children.length,1);
});
for(const [fn,arg] of [['runNotesAI','tidy'],['runPrompt',{name:'模板',body:''}],['aiFixIssue',{title:'问题',desc:'描述'}]])test(fn+' cannot apply an old candidate into a newly selected novel',async()=>{
 const h=setup();await h.ctx[fn](arg);h.S.novel={id:2,title:'乙'};h.S.chapter={id:11,novelId:2,content:'乙正文'};
 await h.callbacks[0]('甲候选');assert.equal(h.writes.length,0);assert.equal(h.S.chapter.content,'乙正文');assert.ok(h.messages.length);
});
test('expanding a note cannot overwrite edits made after generation began',async()=>{
 const h=setup(),note=h.S.notes[0];await h.ctx.aiExpandNote(note);note.body='作者刚改的原文';
 await h.callbacks[0]('过期候选');assert.equal(h.writes.length,0);assert.equal(note.body,'作者刚改的原文');
});
