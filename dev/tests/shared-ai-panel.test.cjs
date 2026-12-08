const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
function setup(){
 const states=[],messages=[];
 const c=vm.createContext({AI:{busy:false,abort:null,cfg:{provider:'openai-compatible'}},S:{ai:{on:true},novel:{title:'守书人',genre:'悬疑'},entities:[{name:'雨匣',kind:'item',description:'只能读取一天以内的雨声'}]},
  toast:(...args)=>messages.push(args),aiNotifyState:()=>states.push(c.AI.busy),$:()=>null,genReview:()=>[],genEntities:()=>[{name:'旧本地示例',description:'示例说明'}],
  aiGenerate:async()=> '候选',});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../../app/js/03b-ai-panel.js'),'utf8'),c);
 return {c,states,messages};
}
test('shared AI request preparation failure releases the lock and reports a readable error',async()=>{
 const h=setup();h.c.buildRequest=async()=>{throw new Error('准备失败');};
 await h.c.runAI({intent:'outline'});
 assert.equal(h.c.AI.busy,false);assert.deepEqual(h.states,[true,false]);
 assert.ok(h.messages.some(m=>m[0].includes('准备失败')));
});
test('shared AI lock and notifications include completion work and release on completion errors',async()=>{
 const h=setup();h.c.buildRequest=async()=>({user:'请求'});
 let calls=0;
 await h.c.runAI({intent:'outline',onDone:async()=>{calls++;assert.equal(h.c.AI.busy,true);throw new Error('保存失败');}});
 assert.equal(calls,1);assert.equal(h.c.AI.busy,false);assert.deepEqual(h.states,[true,false]);
 assert.ok(h.messages.some(m=>m[0].includes('保存失败')));
 h.states.length=0;const result=await h.c.runAI({intent:'outline'});
 assert.equal(result,'候选');assert.deepEqual(h.states,[true,false]);
});
test('remote consistency review sends the actual text and known entity rules',async()=>{
 const h=setup();const req=await h.c.buildRequest('review',{content:'雨匣读出了十年前的雨声。'});
 assert.equal(typeof req.user,'string');assert.ok(req.user.includes('雨匣读出了十年前的雨声。'));
 assert.ok(req.user.includes('只能读取一天以内的雨声'));assert.ok(req.user.includes('无法确认'));
});
for(const intent of ['entity-expand','note-expand','notes-tidy','prompt-run'])test(`${intent} sends its source and author instruction to the configured API`,async()=>{
 const h=setup();const req=await h.c.buildRequest(intent,{selection:'原始雨匣设定',prompt:'作者要求保留记忆代价',entityName:'雨匣',kind:'item',noteTitle:'钟楼规则',content:'正文中的雨匣'});
 assert.equal(typeof req.user,'string');assert.ok(req.user.includes('原始雨匣设定')||intent==='prompt-run'&&req.user.includes('正文中的雨匣'));
 assert.ok(req.user.includes('作者要求保留记忆代价'));
});
