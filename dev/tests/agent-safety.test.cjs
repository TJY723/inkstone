const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = file => fs.readFileSync(path.join(__dirname, '../../app/js', file), 'utf8');
async function harness() {
  const {createPhase1Env}=require('./helpers/phase1-env.cjs');
  const h=await createPhase1Env(),c=h.ctx;
  const id=await c.createNovel({title:'A'});await c.selectNovel(id);
  h.run("AI.cfg={provider:'openai-compatible',endpoint:'https://example.test',model:'test'};agentRender=()=>{};agentReload=async()=>{}");
  return {c,run:h.run,notes:()=>c.dbBy('notes','novelId',id)};
}

test('model reply keeps the novel that requested it after switching novels', async()=>{
  const h=await harness();let release;
  h.c.agentAskModel=()=>new Promise(r=>{release=r;});
  const pending=h.c.agentSend('记一下灵感：雨停了');
  while(!release) await new Promise(resolve=>setImmediate(resolve));
  h.run('S.novel={id:2,title:"B"}');
  release('可以。<plan>{"steps":[{"tool":"add_idea","args":{"text":"雨停了"}}]}</plan>');
  await pending;
  assert.equal(h.run('AGENT.messages[1].plan.novelId'),1);
});
test('repeated and concurrent result acceptance writes a note only once', async()=>{
  const h=await harness();
  h.run('AGENT.messages=[{id:"m",plan:{novelId:1,steps:[{id:"s",status:"review",results:[{type:"text",title:"资料",text:"内容"}]}]}}]');
  await Promise.all([h.c.agentResultAction('m','s',0,'apply'),h.c.agentResultAction('m','s',0,'apply')]);
  await h.c.agentResultAction('m','s',0,'apply');
  assert.equal((await h.notes()).length,1);
});
test('stopping the agent never aborts an unrelated global AI request',async()=>{
  const h=await harness();let stopped=0;
  h.c.AI.abort=()=>stopped++;
  h.c.agentStop();
  assert.equal(stopped,0);
});
test('failed result acceptance can be retried, while discarded results cannot be applied',async()=>{
  const h=await harness();
  h.run('AGENT.messages=[{id:"m",plan:{novelId:1,steps:[{id:"s",status:"review",results:[{type:"text",title:"资料",text:"内容"}]}]}}]');
  const commit=h.c.commitAgentMutation;h.c.commitAgentMutation=async()=>{throw Error('quota');};
  await h.c.agentResultAction('m','s',0,'apply');
  assert.equal(h.run('AGENT.messages[0].plan.steps[0].results[0].applied'),undefined);
  h.c.commitAgentMutation=commit;await h.c.agentResultAction('m','s',0,'apply');
  assert.equal((await h.notes()).length,1);
  h.run('AGENT.messages[0].plan.steps[0].results.push({type:"text",title:"丢弃",text:"内容"})');
  await h.c.agentResultAction('m','s',1,'discard');
  await h.c.agentResultAction('m','s',1,'apply');
  assert.equal((await h.notes()).length,1);
});
test('stopping an owned request uses only its controller',async()=>{
  const h=await harness();let stopped=0,globalStopped=0;
  h.run('AGENT.ctrl=new AbortController()');
  h.c.AI.abort=()=>globalStopped++;
  h.c.COLLAB.stop=()=>stopped++;
  h.c.agentStop();
  assert.equal(h.run('AGENT.ctrl.signal.aborted'),true);
  assert.equal(globalStopped,0);
  h.run('AGENT.composing=true');h.c.COLLAB.runtime.running=true;
  h.c.agentStop();assert.equal(stopped,1);
});
test('language switching refuses reload after a failed editor save',async()=>{
  let reloads=0;const saved=[];
  const c=vm.createContext({console,flushEditor:async()=>{throw Error('quota');},showEditorSaveError(){},
    localStorage:{getItem:()=>null,setItem:(...a)=>saved.push(a)},location:{reload(){reloads++;}}});
  vm.runInContext(source('00-i18n.js'),c);
  await vm.runInContext('I18N.set("en")',c);
  assert.equal(reloads,0);assert.equal(saved.length,0);
});
test('language switching saves the generation form before reloading',async()=>{
  const order=[];
  const c=vm.createContext({console,S:{view:'generation'},flushEditor:async()=>order.push('editor'),
    flowSaveForm:async()=>order.push('flow'),localStorage:{getItem:()=>null,setItem:()=>order.push('preference')},
    location:{reload:()=>order.push('reload')}});
  vm.runInContext(source('00-i18n.js'),c);
  await vm.runInContext('I18N.set("en")',c);
  assert.deepEqual(order,['editor','flow','preference','reload']);
});
