const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createPhase1Env} = require('./helpers/phase1-env.cjs');

/* 智能体可用性：出错处理、选区、按原文片段定位改写、对话内采纳 */
async function harness() {
  const h = await createPhase1Env(), c = h.ctx;
  const id = await c.createNovel({ title: '雾城' });
  const content = '雨下了整夜。林昭站在窗边。\n\n“你确定要接这个案子？”苏黎问道。\n\n雨下了整夜。';
  const ch = await c.createChapter({ title: '第一章', content });
  await c.selectNovel(id); await c.agentLoad(id);
  h.run("AI.cfg={provider:'openai-compatible',endpoint:'https://example.test',model:'test'};agentRender=()=>{};agentReload=async()=>{};agentShowResult=async()=>{}");
  h.run(`S.chapter=S.chapters.find(x=>x.id===${ch})`);
  const calls = [];
  const script = replies => { c.aiGenerate = async req => { calls.push(req); const r = replies[Math.min(calls.length - 1, replies.length - 1)]; if (r instanceof Error) throw r; return r; }; };
  return { h, c, id, ch, content, calls, script };
}

test('snippet location needs no character offsets from the model', async () => {
  const { c, content } = await harness();
  const first = content.indexOf('雨下了整夜。'), last = content.lastIndexOf('雨下了整夜。');
  const quote = content.indexOf('“你确定');
  assert.deepEqual({ ...c.agentLocateSnippet(content, { originalSnippet: '“你确定要接这个案子？”' }) }, { start: quote, end: quote + 12 });
  // 出现两次：优先作者选区所在的那一处，其次离模型给的位置最近的一处，否则第一处
  assert.equal(c.agentLocateSnippet(content, { originalSnippet: '雨下了整夜。' }, { start: last, end: last + 6, text: '雨下了整夜。' }).start, last);
  assert.equal(c.agentLocateSnippet(content, { originalSnippet: '雨下了整夜。', start: last - 3 }).start, last);
  assert.equal(c.agentLocateSnippet(content, { originalSnippet: '雨下了整夜。' }).start, first);
  // 模型给的位置对得上就直接用；首尾多了空白也能找到；找不到返回 null
  assert.deepEqual({ ...c.agentLocateSnippet(content, { originalSnippet: '林昭', start: 6, end: 8 }) }, { start: 6, end: 8 });
  assert.equal(c.agentLocateSnippet(content, { originalSnippet: '  林昭站在窗边。 ' }).start, content.indexOf('林昭站在窗边。'));
  assert.equal(c.agentLocateSnippet(content, { originalSnippet: '不存在的句子' }), null);
  // 没给片段时用选区
  assert.deepEqual({ ...c.agentLocateSnippet(content, {}, { start: quote, end: quote + 12, text: content.slice(quote, quote + 12) }) }, { start: quote, end: quote + 12 });
});

test('a revision without chapterId or offsets targets the selection and is adopted from the chat', async () => {
  const t = await harness(), { c, h } = t;
  const quote = t.content.indexOf('“你确定');
  h.run(`AGENT.selection={chapterId:${t.ch},chapterTitle:'第一章',start:${quote},end:${quote + 12},text:${JSON.stringify(t.content.slice(quote, quote + 12))}}`);
  h.run(`agentCurrentSelection=()=>AGENT.selection`);
  t.script(['改得更紧张。<plan>{"steps":[{"tool":"propose_revision_batch","title":"改这句","args":{"instruction":"更紧张","items":[{"originalSnippet":"“你确定要接这个案子？”","text":"“这案子你真敢接？”"}]}}]}</plan>']);
  await c.agentSend('把这段改紧张一点');
  const user = c.AGENT.messages.at(-2), reply = c.AGENT.messages.at(-1);
  assert.equal(user.selection.text, '“你确定要接这个案子？”');
  assert.match(t.calls[0].system, /作者在正文里选中了一段文字/);
  assert.match(t.calls[0].system, new RegExp(`chapterId=${t.ch}`));
  assert.equal(reply.plan.selection.start, quote);
  assert.equal(c.AGENT.selection, null, 'selection is used for one message only');

  await c.agentConfirmPlan(reply.id, { mode: 'continuous_draft' }); await c.agentRunPlan(reply.id);
  const step = reply.plan.steps[0], r = step.results[0];
  assert.equal(step.status, 'review');
  assert.equal(r.type, 'batch');
  assert.deepEqual(JSON.parse(JSON.stringify(r.items.map(i => [i.original, i.text]))), [['“你确定要接这个案子？”', '“这案子你真敢接？”']]);
  assert.equal((await c.dbGet('chapters', t.ch)).content, t.content, 'nothing changes before adoption');
  // 授权范围没有被定位结果改动，后续还能继续使用同一授权
  assert.ok(c.agentExistingGrant(reply.plan));

  await c.agentResultAction(reply.id, step.id, 0, 'apply');
  assert.equal((await c.dbGet('chapters', t.ch)).content, t.content.replace('“你确定要接这个案子？”', '“这案子你真敢接？”'));
  assert.equal(r.applied, true);
});

test('discarding a revision batch clears it from review', async () => {
  const t = await harness(), { c } = t;
  t.script(['<plan>{"steps":[{"tool":"propose_revision_batch","args":{"items":[{"originalSnippet":"林昭站在窗边。","text":"林昭靠着窗。"}]}}]}</plan>']);
  await c.agentSend('改一下');
  const reply = c.AGENT.messages.at(-1);
  await c.agentConfirmPlan(reply.id, { mode: 'continuous_draft' }); await c.agentRunPlan(reply.id);
  await c.agentResultAction(reply.id, reply.plan.steps[0].id, 0, 'discard');
  const ready = (await c.dbBy('drafts', 'novelId', t.id)).filter(d => d.batchId && d.status === 'ready');
  assert.equal(ready.length, 0);
  assert.equal((await c.dbGet('chapters', t.ch)).content, t.content);
});

test('model errors are shown with retry instead of an unrelated offline plan', async () => {
  const t = await harness(), { c } = t;
  t.script([Object.assign(new Error('接口鉴权失败，请检查 API Key（401）'), { code: 'AI_HTTP_ERROR' }), '可以从人物入手。']);
  await c.agentSend('帮我想想第二章怎么写');
  let reply = c.AGENT.messages.at(-1);
  assert.equal(reply.plan, null);
  assert.equal(reply.failure.auth, true);
  assert.match(reply.failure.message, /401/);
  c.agentRetry(reply.id);
  while (c.AGENT.busy) await new Promise(r => setImmediate(r));
  reply = c.AGENT.messages.at(-1);
  assert.equal(reply.text, '可以从人物入手。');
  assert.equal(c.AGENT.messages.length, 2, 'the failed pair is replaced, not duplicated');
  assert.ok(!c.AGENT.messages.some(m => m.failure));
});

test('a busy AI lock is waited for instead of failing the request', async () => {
  const t = await harness(), { c, h } = t;
  t.script(['好的。']);
  h.run('AI.busy=true');
  const pending = c.agentSend('你好');
  // 测试环境使用假计时器：先让它等几轮，再释放锁
  for (let i = 0; i < 5; i++) { await new Promise(r => setImmediate(r)); await h.drainTimers(); }
  assert.equal(t.calls.length, 0, 'does not call the model while another task holds the lock');
  assert.equal(c.AGENT.messages.at(-1).waiting, true);
  h.run('AI.busy=false');
  while (c.AGENT.busy) { await h.drainTimers(); await new Promise(r => setImmediate(r)); }
  await pending;
  assert.equal(c.AGENT.messages.at(-1).text, '好的。');
  assert.equal(t.calls.length, 1);
});

test('offline, rewrite requests and story questions explain what needs a model', async () => {
  const t = await harness(), { c } = t;
  const env = { online: false, aiOn: true, hasChapter: true };
  for (const text of ['把第一章开头改得更紧张', '这段改一下', '苏黎为什么不信任林昭？']) {
    const p = c.agentLocalPlan(text, env);
    assert.equal(p.steps.length, 0, text);
    assert.equal(p.connect, true, text);
  }
  // 明确的离线操作照常执行；修改设定不算改写正文
  assert.equal(c.agentLocalPlan('设计两个反派', env).steps[0].tool, 'create_content');
  assert.notEqual(c.agentLocalPlan('修改人物设定，补两个反派', env).connect, true);
});

/* 真实模型验收发现：系统提示里没有设定编号，模型猜的 entityId 指向了别的设定 */
async function withEntities() {
  const t = await harness(), { c, h } = t;
  const su = await c.dbAdd('entities', { novelId: t.id, kind: 'character', name: '苏黎', description: '法医。' });
  const lin = await c.dbAdd('entities', { novelId: t.id, kind: 'character', name: '林昭', description: '前刑警。' });
  const city = await c.dbAdd('entities', { novelId: t.id, kind: 'location', name: '寒山城', description: '北地小城。' });
  await c.loadNovelData();
  return { ...t, su, lin, city };
}

test('entity and chapter ids are listed for the model', async () => {
  const t = await withEntities(), { c } = t;
  const env = c.agentEnv();
  assert.match(env.ids, new RegExp(`林昭（人物）=${t.lin}`));
  assert.match(env.ids, new RegExp(`第一章=${t.ch}`));
  const sys = c.agentSystemPrompt({ ...env, online: true });
  assert.match(sys, /只能从这里取，不要猜/);
  assert.match(sys, new RegExp(`寒山城（地点）=${t.city}`));
});

test('a wrong entityId is corrected by name and never overwrites another setting', async () => {
  const t = await withEntities(), { c } = t;
  const fix = a => JSON.parse(JSON.stringify(c.agentReconcileEntity(a)));
  // 编号指向寒山城，名字是林昭 → 改回林昭
  assert.equal(fix({ entityId: t.city, kind: 'character', name: '林昭', description: 'x' }).entityId, t.lin);
  // 编号不存在 → 按名字找到
  assert.equal(fix({ entityId: 999, name: '苏黎' }).entityId, t.su);
  // 编号指向另一类设定，名字也不存在 → 当作新设定，不覆盖
  assert.equal(fix({ entityId: t.city, kind: 'character', name: '新人物' }).entityId, undefined);
  // 同类改名：保留编号
  assert.equal(fix({ entityId: t.city, kind: 'location', name: '雾城' }).entityId, t.city);
  // 没给编号但已有同名设定 → 修改它而不是再建一条
  assert.equal(fix({ name: '林昭', kind: 'character', description: 'y' }).entityId, t.lin);
  // 编号和名字一致：不动
  assert.deepEqual(fix({ entityId: t.lin, kind: 'character', name: '林昭' }), { entityId: t.lin, kind: 'character', name: '林昭' });

  // 整条链路：模型给错编号 → 计划里已纠正 → 执行后只改林昭
  t.script(['好的。<plan>{"steps":[{"tool":"upsert_entity_fact","title":"补林昭过去","args":{"entityId":' + t.city + ',"kind":"character","name":"林昭","description":"前刑警。十年前在火场外执勤。"}}]}</plan>']);
  await c.agentSend('把这个写进林昭的设定');
  const reply = c.AGENT.messages.at(-1);
  assert.equal(reply.plan.steps[0].args.entityId, t.lin);
  await c.agentConfirmPlan(reply.id, { mode: 'continuous_draft', direct: true }); await c.agentRunPlan(reply.id);
  assert.equal((await c.dbGet('entities', t.lin)).description, '前刑警。十年前在火场外执勤。', 'the save really ran, on 林昭');
  assert.equal((await c.dbGet('entities', t.city)).name, '寒山城');
  assert.equal((await c.dbGet('entities', t.city)).description, '北地小城。');
});

test('agent chat uses a steadier temperature and keeps suggestions in the author language', async () => {
  const t = await harness(), { c, h } = t;
  h.run('AI.cfg.temperature=1.25');
  t.script(['Sure.<plan>{"steps":[],"suggestions":["Decide what he saw","定下他看见了什么","Give Su Li a past"]}</plan>']);
  await c.agentSend('What does Lin know?');
  assert.equal(t.calls[0].taskParams.temperature, 0.7);
  assert.deepEqual([...c.AGENT.messages.at(-1).suggestions], ['Decide what he saw', 'Give Su Li a past']);
  t.script(['好。<plan>{"steps":[],"suggestions":["定下他看见了什么"]}</plan>']);
  t.calls.length = 0;
  await c.agentSend('林昭知道什么？');
  assert.deepEqual([...c.AGENT.messages.at(-1).suggestions], ['定下他看见了什么']);
});
