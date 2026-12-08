const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createPhase1Env} = require('./helpers/phase1-env.cjs');

/* 智能体自动查阅：只读查询无需确认，结果交回模型继续回答 */
async function harness() {
  const h = await createPhase1Env(), c = h.ctx;
  const id = await c.createNovel({ title: '雾城' });
  const ch = await c.createChapter({ title: '第一章 雨夜来客', content: '雨下了整夜。林昭站在窗边。\n\n苏黎问他要不要接案子。' });
  const ent = await c.dbAdd('entities', { novelId: id, kind: 'character', name: '林昭', description: '前刑警，现私家侦探。' });
  await c.selectNovel(id); await c.agentLoad(id);
  h.run("AI.cfg={provider:'openai-compatible',endpoint:'https://example.test',model:'test'};agentRender=()=>{};agentReload=async()=>{}");
  const calls = [];
  const script = replies => { c.aiGenerate = async req => { calls.push(req); return replies[Math.min(calls.length - 1, replies.length - 1)]; }; };
  return { h, c, id, ch, ent, calls, script };
}

test('read-only lookups run without confirmation and feed the model in the same turn', async () => {
  const t = await harness();
  t.script([
    '我先查一下。<plan>{"steps":[{"tool":"search_novel_text","title":"搜索林昭","args":{"query":"林昭","limit":5}}]}</plan>',
    `林昭在第一章出场。<plan>{"steps":[{"tool":"upsert_entity_fact","title":"补充林昭","args":{"entityId":${t.ent},"description":"前刑警。十年前离开警队。"}}]}</plan>`
  ]);
  await t.c.agentSend('查一下林昭');
  const reply = t.c.AGENT.messages.at(-1);
  assert.equal(t.calls.length, 2);
  assert.match(t.calls[1].user, /本轮已自动查阅的作品资料/);
  assert.match(t.calls[1].user, new RegExp(`chapterId=${t.ch}`));
  assert.match(t.calls[1].user, new RegExp(`entityId=${t.ent}`));
  assert.equal(reply.text, '林昭在第一章出场。');
  assert.equal(reply.lookups.length, 1);
  assert.equal(reply.lookups[0].status, 'done');
  assert.match(reply.lookups[0].summary, /找到 2 处/);
  assert.equal(reply.lookups[0].forModel, undefined, 'model-only text is not persisted');
  // 只读步骤不留在待确认计划里；写入步骤照常等作者确认
  assert.deepEqual(reply.plan.steps.map(s => s.tool), ['upsert_entity_fact']);
  assert.equal(reply.plan.state, 'proposed');
  assert.equal((await t.c.dbGet('entities', t.ent)).description, '前刑警，现私家侦探。');
  assert.equal((await t.c.dbBy('drafts', 'novelId', t.id)).length, 0);
});

test('lookups stop after three rounds and never leave read steps to confirm', async () => {
  const t = await harness();
  t.script(['再查。<plan>{"steps":[{"tool":"search_novel_text","title":"搜索","args":{"query":"雨"}}]}</plan>']);
  await t.c.agentSend('查雨');
  const reply = t.c.AGENT.messages.at(-1);
  assert.equal(t.calls.length, 4);
  assert.equal(reply.lookups.length, 3);
  assert.equal(reply.plan, null);
});

test('a failed lookup is reported to the model instead of breaking the turn', async () => {
  const t = await harness();
  t.script([
    '<plan>{"steps":[{"tool":"query_novel_context","title":"读别的书","args":{"query":"x","chapterId":999}}]}</plan>',
    '那一章不在这部作品里。'
  ]);
  await t.c.agentSend('看看第999章');
  const reply = t.c.AGENT.messages.at(-1);
  assert.equal(reply.lookups[0].status, 'failed');
  assert.match(t.calls[1].user, /查询失败/);
  assert.equal(reply.text, '那一章不在这部作品里。');
});

test('lookup and change previews are readable instead of raw JSON', async () => {
  const t = await harness();
  const found = await t.c.agentReadTool('search_novel_text', { query: '林昭', limit: 5 }, t.id);
  const html = t.c.agentLookupItemHtml({ ...found, title: '搜索林昭', status: 'done' }, true);
  assert.match(html, new RegExp(`data-ag-jump="chapters\\|${t.ch}"`));
  assert.match(html, /<mark>林昭<\/mark>/);
  assert.doesNotMatch(html.replace(/<details class="ag-raw"[\s\S]*$/, ''), /"store":/);

  t.h.run(`S.entities=[{id:${t.ent},novelId:${t.id},kind:'character',name:'林昭',description:'前刑警，现私家侦探。'}]`);
  const step = t.c.agentPrepareStep(t.c.agentMakeStep('upsert_entity_fact', { entityId: t.ent, description: '前刑警。十年前离开警队。' }), t.c.agentEnv());
  const preview = t.c.agentStepPreviewHtml(step);
  assert.match(preview, /原来/);
  assert.match(preview, /前刑警，现私家侦探。/);
  assert.match(preview, /十年前离开警队/);
  assert.match(preview, /「林昭」/);
});

test('plan header and step summary keep their separators', async () => {
  const t = await harness();
  const step = t.c.agentMakeStep('create_content', { kind: 'character', count: 2 });
  const html = t.c.agentArgsSummary(step);
  assert.equal(html.replace(/<[^>]+>/g, ''), ' · 人物 · 2 个');
  // 每一项单独成节点，英文界面才能整句翻译（如「2 个」）
  assert.equal(html, ' · <span>人物</span> · <span>2 个</span>');
});
