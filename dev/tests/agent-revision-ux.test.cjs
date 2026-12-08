const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createPhase1Env } = require('./helpers/phase1-env.cjs');

async function revisionHarness() {
  const h = await createPhase1Env(), c = h.ctx;
  const id = await c.createNovel({ title: '雾港夜行' });
  const content = '雨下了整夜。林昭站在窗边。\n\n“你确定要接这个案子？”苏黎问道。\n\n桌上的蓝铜钥匙泛着冷光。';
  const ch = await c.createChapter({ title: '第一章', content });
  await c.selectNovel(id);
  await c.agentLoad(id);
  h.run("AI.cfg={provider:'openai-compatible',endpoint:'https://example.test',model:'test'};agentRender=()=>{};agentReload=async()=>{};agentShowResult=async()=>{}");
  h.run(`S.chapter=S.chapters.find(x=>x.id===${ch})`);
  const calls = [];
  const script = replies => {
    c.aiGenerate = async req => {
      calls.push(req);
      const r = replies[Math.min(calls.length - 1, replies.length - 1)];
      if (r instanceof Error) throw r;
      return r;
    };
  };
  return { h, c, id, ch, content, calls, script };
}

test('word and sentence redline diff handles Chinese, English, and long prose cleanly', async () => {
  const { c } = await revisionHarness();
  const zh = JSON.parse(JSON.stringify(c.agentDiffSegments('雨下了整夜。林昭站在窗边。', '雨下了一整夜。林昭靠在窗边。')));
  assert.equal(zh.filter(s => s.type !== 'ins').map(s => s.text).join(''), '雨下了整夜。林昭站在窗边。');
  assert.equal(zh.filter(s => s.type !== 'del').map(s => s.text).join(''), '雨下了一整夜。林昭靠在窗边。');
  assert.ok(zh.some(s => s.type === 'del' && s.text.includes('站')));
  assert.ok(zh.some(s => s.type === 'ins' && s.text.includes('靠')));

  const en = JSON.parse(JSON.stringify(c.agentDiffSegments('The old key lay cold.', 'The brass key felt cold.')));
  assert.equal(en.filter(s => s.type !== 'ins').map(s => s.text).join(''), 'The old key lay cold.');
  assert.equal(en.filter(s => s.type !== 'del').map(s => s.text).join(''), 'The brass key felt cold.');
  assert.ok(en.some(s => s.type === 'same' && s.text.includes('key')));

  const longA = Array.from({ length: 120 }, (_, i) => `第${i + 1}句雨落不停。`).join('');
  const longB = longA.replace('第60句雨落不停。', '第60句雷声骤响。');
  const longDiff = JSON.parse(JSON.stringify(c.agentDiffSegments(longA, longB)));
  assert.equal(longDiff.filter(s => s.type !== 'ins').map(s => s.text).join(''), longA);
  assert.equal(longDiff.filter(s => s.type !== 'del').map(s => s.text).join(''), longB);
});

test('single-step revision with ready text auto-stages directly to review without modifying prose, while incomplete or mixed plans still wait', async () => {
  const t = await revisionHarness(), { c } = t;
  // 1) 单步且已自带 text：直接呈现待审阅改稿卡片，正文一字不动
  t.script(['改得更干脆。<plan>{"steps":[{"tool":"propose_revision_batch","title":"改写这一句","args":{"instruction":"更干脆","items":[{"originalSnippet":"林昭站在窗边。","text":"林昭抵着冰凉的窗框。"}]}}]}</plan>']);
  await c.agentSend('把林昭站在窗边改得更有画面感');
  const autoReply = c.AGENT.messages.at(-1);
  assert.equal(autoReply.autoStagedRevision, true);
  assert.equal(autoReply.plan.state, 'done');
  assert.equal(autoReply.plan.steps[0].status, 'review');
  assert.equal(autoReply.plan.steps[0].results[0].type, 'batch');
  assert.equal((await c.dbGet('chapters', t.ch)).content, t.content, 'prose must remain untouched before adoption');

  // 2) 缺少 text（需要二次调用模型生成）时，不能跳过确认
  t.calls.length = 0;
  t.script(['准备重改。<plan>{"steps":[{"tool":"propose_revision_batch","title":"生成改写","args":{"instruction":"更紧张","items":[{"originalSnippet":"林昭站在窗边。"}]}}]}</plan>']);
  await c.agentSend('重改这句');
  const needConfirm = c.AGENT.messages.at(-1);
  assert.notEqual(needConfirm.autoStagedRevision, true);
  assert.equal(needConfirm.plan.state, 'proposed');
  assert.equal(needConfirm.plan.steps[0].status, 'pending');

  // 3) 混有其他写入步骤时，绝不跳过确认
  t.calls.length = 0;
  t.script(['顺便改简介。<plan>{"steps":[{"tool":"propose_revision_batch","args":{"items":[{"originalSnippet":"林昭站在窗边。","text":"林昭靠在窗边。"}]}},{"tool":"update_novel_info","args":{"description":"新简介"}}]}</plan>']);
  await c.agentSend('改这句并更新简介');
  const mixed = c.AGENT.messages.at(-1);
  assert.notEqual(mixed.autoStagedRevision, true);
  assert.equal(mixed.plan.state, 'proposed');
});

test('inline item edit, per-item apply, per-item discard, and in-place undo/redo work atomically', async () => {
  const t = await revisionHarness(), { c } = t;
  t.script(['两处微调。<plan>{"steps":[{"tool":"propose_revision_batch","title":"两处精修","args":{"instruction":"更冷峻","items":[{"originalSnippet":"林昭站在窗边。","text":"林昭立在窗前。"},{"originalSnippet":"桌上的蓝铜钥匙泛着冷光。","text":"蓝铜钥匙在桌上泛着幽冷的光。"}]}}]}</plan>']);
  await c.agentSend('把首尾两句改冷峻一点');
  const msg = c.AGENT.messages.at(-1);
  const step = msg.plan.steps[0];
  const res = step.results[0];
  assert.equal(res.items.length, 2);

  // 原地微调第 1 条
  await c.agentSaveRevItemEdit(msg.id, step.id, 0, 0, '林昭静立在窗前。');
  assert.equal(res.items[0].text, '林昭静立在窗前。');

  // 单条采纳第 1 条，第 2 条仍保持待审阅
  await c.agentApplyRevItem(msg.id, step.id, 0, 0);
  assert.equal(res.items[0].status, 'adopted');
  assert.equal(res.items[1].status, 'ready');
  assert.ok(res.items[0].receiptId);
  let saved = (await c.dbGet('chapters', t.ch)).content;
  assert.ok(saved.includes('林昭静立在窗前。'));
  assert.ok(saved.includes('桌上的蓝铜钥匙泛着冷光。'), 'second item must not be applied yet');

  // 单条丢弃第 2 条，批次自动收口完成
  await c.agentDiscardRevItem(msg.id, step.id, 0, 1);
  assert.equal(res.items[1].status, 'discarded');
  assert.equal(step.status, 'done');

  // 原地一键撤销第 1 条，正文恢复原样
  await c.agentUndoRevReceipt(t.id, msg.id, step.id, 0, 0, res.items[0].receiptId);
  assert.equal(res.items[0].status, 'undone');
  assert.equal((await c.dbGet('chapters', t.ch)).content, t.content);

  // 原地一键恢复第 1 条
  await c.agentRedoRevReceipt(t.id, msg.id, step.id, 0, 0, res.items[0].receiptId);
  assert.equal(res.items[0].status, 'adopted');
  assert.ok((await c.dbGet('chapters', t.ch)).content.includes('林昭静立在窗前。'));
});

test('inline vary generates an alternative version and version switching syncs the persisted draft before adoption', async () => {
  const t = await revisionHarness(), { c } = t;
  t.script([
    '第一版。<plan>{"steps":[{"tool":"propose_revision_batch","args":{"instruction":"更紧张","items":[{"originalSnippet":"“你确定要接这个案子？”苏黎问道。","text":"“这案子你真敢接？”苏黎压低了声音。"}]}}]}</plan>',
    '“这案子不能接。”苏黎只看了他一眼。'
  ]);
  await c.agentSend('把对话改紧张');
  const msg = c.AGENT.messages.at(-1), step = msg.plan.steps[0], res = step.results[0];

  await c.agentVaryRevItem(msg.id, step.id, 0, 0, 'restraint');
  assert.equal(res.items[0].versions.length, 2);
  assert.equal(res.items[0].versionIndex, 1);
  assert.equal(res.items[0].text, '“这案子不能接。”苏黎只看了他一眼。');

  // 切回 v1 再切回 v2，确认草稿箱同步
  await c.agentSwitchRevVersion(msg.id, step.id, 0, 0, -1);
  assert.equal(res.items[0].versionIndex, 0);
  assert.equal((await c.dbGet('drafts', res.items[0].draftId)).text, '“这案子你真敢接？”苏黎压低了声音。');

  await c.agentSwitchRevVersion(msg.id, step.id, 0, 0, 1);
  assert.equal(res.items[0].versionIndex, 1);
  await c.agentApplyRevItem(msg.id, step.id, 0, 0);
  assert.ok((await c.dbGet('chapters', t.ch)).content.includes('“这案子不能接。”苏黎只看了他一眼。'));
});

test('punctuation-tolerant snippet locating and safe rebase preserve unrelated author edits while blocking same-range conflicts', async () => {
  const t = await revisionHarness(), { c } = t;
  // 标点/空白容错唯一匹配（英文引号匹配中文弯引号）
  const loc = c.agentLocateSnippet(t.content, { originalSnippet: '"你确定要接这个案子?"苏黎问道。' });
  assert.ok(loc);
  assert.equal(t.content.slice(loc.start, loc.end), '“你确定要接这个案子？”苏黎问道。');

  // 建立带前后锚点的改稿草案
  t.script(['改首句。<plan>{"steps":[{"tool":"propose_revision_batch","args":{"items":[{"originalSnippet":"林昭站在窗边。","text":"林昭守在窗边。"}]}}]}</plan>']);
  await c.agentSend('改一下林昭');
  const msg = c.AGENT.messages.at(-1), step = msg.plan.steps[0], res = step.results[0];
  const draftId = res.items[0].draftId;

  // 作者顺手在末尾（完全不同的段落）补了一句话
  const chRow = await c.dbGet('chapters', t.ch);
  const authorEdited = chRow.content + '\n\n远处传来钟声。';
  await c.saveChapter({ ...chRow, content: authorEdited }, false);

  // 默认严格 CAS 仍拒绝（保持既有安全契约不变）
  const strict = await c.commitBatchAdoption(t.id, res.batchId, [draftId]);
  assert.equal(strict.aborted, true);

  // 显式 allowSafeRebase: true 时安全对齐并保留作者在末尾的新增句子
  const rebased = await c.commitBatchAdoption(t.id, res.batchId, [draftId], { allowSafeRebase: true });
  assert.equal(rebased.ok, true);
  assert.deepEqual(Array.from(rebased.rebasedIds), [draftId]);
  const afterRebase = (await c.dbGet('chapters', t.ch)).content;
  assert.ok(afterRebase.includes('林昭守在窗边。'));
  assert.ok(afterRebase.includes('远处传来钟声。'), 'author edit elsewhere must be preserved');

  // 若作者改到了同一段，哪怕开启 allowSafeRebase 也必须坚决拒写
  const batch2 = await c.COLLAB.createBatchDrafts(t.id, [{
    chapterId: t.ch, start: 0, end: 6, originalSnippet: '雨下了整夜。',
    contextBefore: '', contextAfter: '林昭守在窗边。',
    text: '暴雨倾盆。', expectedContent: afterRebase, expectedVersion: (await c.dbGet('chapters', t.ch)).contentVersion
  }], 'conflict-same-range');
  const chRow2 = await c.dbGet('chapters', t.ch);
  await c.saveChapter({ ...chRow2, content: chRow2.content.replace('雨下了整夜。', '细雨绵绵。') }, false);
  const blocked = await c.commitBatchAdoption(t.id, batch2.batchId, [batch2.items[0].id], { allowSafeRebase: true });
  assert.equal(blocked.aborted, true);
  assert.ok((await c.dbGet('chapters', t.ch)).content.startsWith('细雨绵绵。'));
});
