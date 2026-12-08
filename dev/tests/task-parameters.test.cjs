const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');const fs=require('node:fs');
function setup(){const ctx=vm.createContext({console,URL,TextDecoder,AbortController,setTimeout,clearTimeout});vm.runInContext(fs.readFileSync('app/js/02-ai.js','utf8'),ctx);vm.runInContext("AI.cfg={provider:'openai-compatible',endpoint:'http://localhost/v1',model:'baseline',temperature:1.2,topP:0.9,apiKey:'secret'}",ctx);return ctx;}
test('switching stores separate credentials and applies task overrides only to their saved endpoint',async()=>{
 const c=setup();let saved;
 c.dbPut=async(_,row)=>{saved=row.v;};
 const initial=c.aiConnectionList()[0];
 const novel={taskParams:{model:'overridden'},taskParamsEndpoint:c.aiRequestFingerprint(initial.endpoint)};
 const second={provider:'openai-compatible',endpoint:'https://other.example/v1',model:'editor',apiKey:'other-fixture-key'};
 await c.aiUseConnection(second);
 assert.equal(saved.apiKey,second.apiKey);
 assert.equal(saved.connections.find(cfg=>cfg.model===initial.model).apiKey,initial.apiKey);
 assert.equal(c.aiGenerationTaskParams(novel).model,undefined);
 await c.aiUseConnection({...initial,apiKey:''});
 assert.equal(c.aiGenerationTaskParams(novel).model,'overridden');
 assert.equal(saved.connections.find(cfg=>cfg.model===initial.model).apiKey,'');
 vm.runInContext('AI.busy=true',c);
 await assert.rejects(c.aiUseConnection(second),/等当前任务完成/);
 assert.equal(saved.model,initial.model);
});
test('task parameters inherit and sparse overrides never mutate global config',()=>{const c=setup();const p=c.aiTaskParameters({maxTokens:2000});assert.equal(p.temperature,1.2);assert.equal(p.topP,0.9);assert.equal(p.maxTokens,2000);const q=c.aiTaskParameters({taskParams:{temperature:0.6}});assert.equal(q.temperature,0.6);assert.equal(q.topP,0.9);assert.equal(vm.runInContext('AI.cfg.temperature',c),1.2);assert.equal(q.apiKey,undefined);assert.throws(()=>c.aiTaskParameters({taskParams:{apiKey:'x'}}),/不支持/);assert.throws(()=>c.aiTaskParameters({taskParams:{temperature:NaN}}),/参数/);});
test('frozen effective parameters survive changed settings and are validated',()=>{const c=setup();const p=c.aiTaskParameters({taskParams:{temperature:0.6},maxTokens:2000});vm.runInContext("AI.cfg.temperature=1.8;AI.cfg.model='changed'",c);const q=c.aiTaskParameters({parameterSnapshot:p});assert.equal(q.temperature,0.6);assert.equal(q.model,'baseline');assert.equal(q.maxTokens,2000);assert.throws(()=>c.aiTaskParameters({parameterSnapshot:{...p,topP:2}}),/参数/);});
test('a remote checkpoint cannot fall back to offline text after the provider switches',async()=>{const c=setup();const p=c.aiTaskParameters({});vm.runInContext("AI.cfg.provider='local'",c);await assert.rejects(c.aiGenerate({parameterSnapshot:p,localText:'Wrong local text'}),/服务商|接口地址/);});
test('official DeepSeek parameter capabilities reject ineffective overrides',()=>{const c=setup();vm.runInContext("AI.cfg.endpoint='https://api.deepseek.com';AI.cfg.model='deepseek-flash'",c);const p=c.aiTaskParameters({});assert.equal(p.topP,1);assert.equal(p.temperature,1.2);assert.throws(()=>c.aiTaskParameters({taskParams:{topP:0.5}}),/固定为 1/);assert.throws(()=>c.aiTaskParameters({taskParams:{presencePenalty:0.4}}),/不支持/);assert.equal(vm.runInContext('AI.cfg.topP',c),0.9);});
test('remote payload uses effective parameters and emits safe usage metadata',async()=>{const c=setup();let body;const records=[];c.fetch=async(url,opts)=>{body=JSON.parse(opts.body);const data=JSON.stringify({choices:[{message:{content:'完成'},finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:5,total_tokens:105}});let sent=false;return {ok:true,headers:{get:()=> 'application/json'},body:{getReader:()=>({read:async()=>sent?{done:true}:(sent=true,{done:false,value:Buffer.from(data)}),cancel:async()=>{},releaseLock(){}})}};};await c.aiGenerate({user:'测试',taskParams:{temperature:0.6,topP:0.8},onMetadata:x=>records.push(x)});assert.equal(body.temperature,0.6);assert.equal(body.top_p,0.8);assert.equal(records.at(-1).usage.totalTokens,105);assert.equal(records.at(-1).status,'complete');assert.ok(!JSON.stringify(records).includes('secret'));assert.equal(vm.runInContext('AI.cfg.temperature',c),1.2);});
test('generation checkpoint persists original task sampling across stop, settings change and resume',async()=>{
 const {createPhase1Env}=require('./helpers/phase1-env.cjs');const env=await createPhase1Env(),{ctx}=env;
 vm.runInContext(fs.readFileSync('app/js/02-ai.js','utf8'),ctx);env.run("AI.cfg={provider:'openai-compatible',endpoint:'http://localhost/v1',model:'original',temperature:1.2}");
 const nid=await ctx.createNovel({title:'参数恢复测试'});await ctx.GEN.save(nid,{seed:'明确的原始故事',chapterCount:1,chapterWords:800,taskParams:{temperature:0.6},chapters:[{key:'a',title:'第一章',summary:'寻找物证',status:'pending'}]});
 const snapshots=[];ctx.aiGenerate=async(req,chunk)=>{snapshots.push(req.parameterSnapshot);if(snapshots.length===1){chunk('已保存的开头。','已保存的开头。');const e=new Error('stop');e.name='AbortError';e.partial='已保存的开头。';throw e;}return '在开头之后继续完成。';};
 await assert.rejects(ctx.GEN.run(nid,'body'),/stop/);env.run("AI.cfg.temperature=1.8;AI.cfg.model='new-model'");await ctx.GEN.save(nid,{taskParams:{temperature:0.8}});await ctx.GEN.run(nid,'body');
 assert.equal(snapshots[0].temperature,0.6);assert.equal(snapshots[1].temperature,0.6);assert.equal(snapshots[1].model,'original');assert.equal((await ctx.dbBy('chapters','novelId',nid))[0].content.startsWith('已保存的开头。'),true);
});
test('an explicit new parameter attempt saves the old partial candidate and starts with the new sampling',async()=>{
 const {createPhase1Env}=require('./helpers/phase1-env.cjs');const env=await createPhase1Env(),{ctx}=env;
 vm.runInContext(fs.readFileSync('app/js/02-ai.js','utf8'),ctx);env.run("AI.cfg={provider:'openai-compatible',endpoint:'http://localhost/v1',model:'original',temperature:1.2}");
 const nid=await ctx.createNovel({title:'另起参数尝试'});await ctx.GEN.save(nid,{seed:'故事种子',chapterCount:1,chapterWords:800,chapters:[{key:'a',title:'第一章',summary:'寻找物证',status:'pending'}]});
 let sampling;ctx.aiGenerate=async(req,chunk)=>{sampling=req.parameterSnapshot.temperature;chunk('旧参数的部分草稿。','旧参数的部分草稿。');const e=new Error('stop');e.name='AbortError';e.partial='旧参数的部分草稿。';throw e;};
 await assert.rejects(ctx.GEN.generateChapter(nid,'a'),/stop/);assert.equal(sampling,1.2);
 await ctx.GEN.save(nid,{taskParams:{temperature:0.6}});ctx.aiGenerate=async req=>{sampling=req.parameterSnapshot.temperature;return '新参数的独立草稿。';};
 await ctx.GEN.generateChapter(nid,'a',{newAttempt:true});assert.equal(sampling,0.6);
 assert.ok((await ctx.dbBy('drafts','novelId',nid)).some(d=>d.text==='旧参数的部分草稿。'));assert.equal((await ctx.dbBy('chapters','novelId',nid))[0].content,'新参数的独立草稿。');
});
test('a tested connection is recognised as not yet in use until it is saved',()=>{
 const c=setup();const active=vm.runInContext('AI.cfg',c);
 assert.equal(c.aiSameConnection({...active},active),true);
 assert.equal(c.aiSameConnection({...active,endpoint:'http://localhost/v1/'},active),true,'trailing slash is the same endpoint');
 assert.equal(c.aiSameConnection({...active,apiKey:'new-fixture-key'},active),false);
 assert.equal(c.aiSameConnection({...active,model:'other'},active),false);
 assert.equal(c.aiSameConnection({...active},{provider:'local'}),false);
});
