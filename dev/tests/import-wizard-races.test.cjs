const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
function setup(){
 const elements=new Map(),node=()=>({value:'',innerHTML:'',textContent:'',dataset:{},disabled:false,isConnected:true,scrollTop:0,addEventListener(){},classList:{add(){},remove(){}}});
 const $=s=>{if(!elements.has(s))elements.set(s,node());return elements.get(s);};
 const messages=[];let closed=0;
 const c=vm.createContext({console,$,$$:()=>[],S:{ai:{on:false}},ICO:{},fmtNum:String,wordCount:x=>x.length,kindLabel:String,esc:String,
  toast:(...x)=>messages.push(x),closeDialog:()=>closed++,loadPrompts:async()=>{},renderView:()=>{}});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../../app/js/10-import.js'),'utf8'),c);
 const session={title:'原作品',genre:'悬疑',premise:'',parsed:{chapters:[{title:'一',content:'原正文'}],totalWords:3},entities:[]};
 c.session=session;vm.runInContext('_imp=session',c);
 return {c,$,elements,messages,session,closed:()=>closed};
}
test('a file read belonging to an old wizard cannot replace a newly opened wizard',async()=>{
 const h=setup();let done;const text=new Promise(r=>done=r);const pending=h.c.readImportFile({name:'old.txt',size:20,text:()=>text});
 vm.runInContext('_imp={}',h.c);h.$('#imp-text').value='新向导正文';done('旧文件正文');await pending;
 assert.equal(h.$('#imp-text').value,'新向导正文');
});
test('the real drag-drop entry uses the same cancellable import wizard',async()=>{
 const h=setup();let dialog;h.c.openDialog=cfg=>dialog=cfg;
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../../app/js/13-drop.js'),'utf8'),h.c);
 await h.c.dropImport({name:'拖入作品.txt',size:30,text:async()=>'第一章 开始\n这是一段保留的正文。'});
 assert.equal(vm.runInContext('_imp.step',h.c),2);assert.equal(typeof dialog.onClose,'function');
 assert.match(vm.runInContext('_imp.parsed.chapters[0].content',h.c),/保留的正文/);
 dialog.onClose();assert.equal(vm.runInContext('_imp',h.c),null);
});
test('the latest selected file wins when file reads complete out of order',async()=>{
 const h=setup();let done;const old=new Promise(r=>done=r);const pending=h.c.readImportFile({name:'old.txt',size:20,text:()=>old});
 await h.c.readImportFile({name:'new.txt',size:20,text:async()=>'新文件正文'});done('旧文件正文');await pending;
 assert.equal(h.$('#imp-text').value,'新文件正文');
});
test('confirm stays disabled until extraction completes and an old extraction cannot affect the next wizard',async()=>{
 const h=setup();let done;h.c.refineEntitiesWithAI=()=>new Promise(r=>done=r);const task=h.c.goImportStep3();
 assert.equal(h.$('#imp-next').disabled,true);vm.runInContext('_imp={entities:[]}',h.c);h.$('#imp-ai-body').innerHTML='新向导';
 done([{name:'旧人物',kind:'character'}]);await task;assert.equal(h.$('#imp-ai-body').innerHTML,'新向导');
 assert.equal(vm.runInContext('_imp.entities.length',h.c),0);
});
test('confirmation runs once and cannot close a newly opened dialog when saving completes',async()=>{
 const h=setup();let done,calls=0;h.c.applyImport=()=>{calls++;return new Promise(r=>done=r);};
 const first=h.c.finishImport(),second=h.c.finishImport();assert.equal(calls,1);
 vm.runInContext('_imp={}',h.c);done(1);await Promise.all([first,second]);assert.equal(h.closed(),0);
});
