const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const js = f => fs.readFileSync(path.join(__dirname, '../../app/js', f), 'utf8');
test('the local outline helper survives loading the outline view', () => {
  const ctx = vm.createContext({ VIEWS: {}, S: { novel: null } });
  vm.runInContext(js('02b-ai-gen.js'), ctx);
  vm.runInContext(js('07-view-plan.js'), ctx);
  assert.equal(typeof ctx.genLocalOutline, 'function');
  const text = ctx.genLocalOutline({ novelTitle: '测试', count: 3 });
  assert.equal(typeof text, 'string');
  assert.ok(text.includes('第 1 节'));
});
test('the outline view accepts the local outline format as separate nodes', async () => {
  const rows=[];
  const ctx = vm.createContext({structuredClone,VIEWS:{}, S:{novel:{id:1,title:'测试'},outline:[]},
    dbDel:async()=>{}, dbAdd:async(k,v)=>rows.push(v), now:()=>1,
    touchNovel:async()=>{}, loadNovelData:async()=>{}, renderView:()=>{},toast:()=>{} });
  vm.runInContext(js('02b-ai-gen.js'),ctx);
  vm.runInContext(js('07-view-plan.js'),ctx);
  ctx.replaceOutlineRecords=async(novelId,expected,replacement)=>rows.push(...replacement);
  await ctx.applyOutline(ctx.genLocalOutline({count:3}),3);
  assert.equal(rows.length,3);
  assert.ok(rows.every(r=>r.title && r.summary));
});
test('the saved global AI off setting remains off after initialization',async()=>{
 const ctx=vm.createContext({S:{ai:{on:true}},dbGet:async(k,id)=>id==='aiOn'?{v:false}:null});
 vm.runInContext(js('02-ai.js'),ctx);await ctx.aiLoadCfg();assert.equal(ctx.S.ai.on,false);
});
