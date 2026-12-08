const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createPhase1Env } = require('./helpers/phase1-env.cjs');

test('anti-AI-slop engine injects standard/strict guides and custom banned words for prose but stays off for structured planning', async () => {
  const { ctx } = await createPhase1Env();
  const std = ctx.writingGuide({ styleId: 'terse', antiAiLevel: 'standard', antiAiBanned: '冷笑一声、缓缓说道' }, 'body');
  assert.match(std, /短句白描/);
  assert.match(std, /去 AI 味（标准）/);
  assert.match(std, /不由得/);
  assert.match(std, /冷笑一声、缓缓说道/);

  const strict = ctx.writingGuide({ styleId: 'author', antiAiLevel: 'strict' }, 'revision');
  assert.match(strict, /去 AI 味（强力）/);
  assert.match(strict, /议论文排比/);

  const off = ctx.writingGuide({ styleId: 'author', antiAiLevel: 'off' }, 'body');
  assert.doesNotMatch(off, /去 AI 味/);

  const structured = ctx.writingGuide({ styleId: 'terse', antiAiLevel: 'strict' }, 'outline');
  assert.doesNotMatch(structured, /去 AI 味/);
});

test('saving writing style and anti-AI-slop settings persists per novel and feeds the Agent system prompt', async () => {
  const h = await createPhase1Env(), c = h.ctx;
  const nid = await c.createNovel({ title: '山海余烬' });
  await c.selectNovel(nid);
  await c.agentLoad(nid);
  h.run('agentRenderStyleBar=()=>{};');

  await c.agentSaveWritingStyle({ styleId: 'realism', antiAiLevel: 'strict', antiAiBanned: '嘴角微扬' });
  const saved = await c.dbGet('novels', nid);
  assert.equal(saved.generation.styleId, 'realism');
  assert.equal(saved.generation.antiAiLevel, 'strict');
  assert.equal(saved.generation.antiAiBanned, '嘴角微扬');

  const env = c.agentEnv();
  assert.match(env.styleGuide, /身体真实感/);
  assert.match(env.styleGuide, /去 AI 味（强力）/);
  assert.match(env.styleGuide, /嘴角微扬/);
  const sys = c.agentSystemPrompt({ ...env, online: true });
  assert.match(sys, /文风与去 AI 味要求/);
  assert.match(sys, /身体真实感/);
});

test('Agent multi-session management supports listing, naming, switching, and deleting saved threads', async () => {
  const h = await createPhase1Env(), c = h.ctx;
  const nid = await c.createNovel({ title: '雾都档案' });
  await c.selectNovel(nid);
  await c.agentLoad(nid);
  h.run('agentRender=()=>{};agentRenderSessionBar=()=>{};');

  // 第一段对话并重命名
  c.AGENT.messages.push({ id: 'u1', role: 'user', text: '帮我理一下反派的动机', at: 1000 });
  await c.agentRenameCurrentSession('反派动机讨论');
  assert.equal(c.AGENT.sessionTitle, '反派动机讨论');

  // 归档第一段并开启第二段对话
  await c.agentArchiveConversation();
  assert.equal(c.AGENT.messages.length, 0);
  c.AGENT.messages.push({ id: 'u2', role: 'user', text: '第三章的伏笔怎么埋？', at: 2000 });
  await c.agentPersist(nid, c.AGENT.messages, true);

  let list = await c.agentListSessions(nid);
  assert.equal(list.current.title, '第三章的伏笔怎么埋？');
  assert.equal(list.archived.length, 1);
  assert.equal(list.archived[0].title, '反派动机讨论');

  // 重命名归档会话
  await c.agentRenameArchivedSession(nid, 0, '反派核心动机（终版）');
  list = await c.agentListSessions(nid);
  assert.equal(list.archived[0].title, '反派核心动机（终版）');

  // 切回第一段对话，第二段自动存入历史
  await c.agentArchiveConversation(list.archived[0].row);
  assert.equal(c.AGENT.sessionTitle, '反派核心动机（终版）');
  assert.equal(c.AGENT.messages[0].text, '帮我理一下反派的动机');

  list = await c.agentListSessions(nid);
  assert.equal(list.archived.length, 1);
  assert.equal(list.archived[0].title, '第三章的伏笔怎么埋？');

  // 删除归档会话
  await c.agentDeleteArchivedSession(nid, 0);
  list = await c.agentListSessions(nid);
  assert.equal(list.archived.length, 0);
});

test('genKind opens a confirmation dialog and never silently inserts entities into the database', async () => {
  const h = await createPhase1Env(), c = h.ctx;
  const nid = await c.createNovel({ title: '长夜行' });
  await c.selectNovel(nid);
  let opened = null;
  c.openDialog = opts => { opened = opts; };

  await c.genKind('character');
  assert.ok(opened, 'clicking generate character must open a confirmation dialog');
  assert.match(opened.title, /定制生成人物/);
  assert.equal((await c.dbBy('entities', 'novelId', nid)).length, 0, 'no entities may be silently written before confirmation');
});

test('creation workflow enforces clear order: world -> outline -> write (chapters last) -> review', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.resolve(__dirname, '../../app/index.html'), 'utf8');
  const primaryViews = [...html.matchAll(/class="rail-btn[^"]*"[^>]*data-view="([^"]+)"/g)]
    .map(m => m[1])
    .filter(v => ['dash', 'quick', 'generation', 'world', 'outline', 'write', 'review'].includes(v));
  assert.deepEqual(primaryViews, ['dash', 'quick', 'generation', 'world', 'outline', 'write', 'review'],
    'sidebar must separate beginner Quick Start and Pro Studio while ordering world -> outline -> write -> review');

  const h = await createPhase1Env(), c = h.ctx;
  const nid = await c.createNovel({ title: '青灯录' });
  await c.selectNovel(nid);
  let opened = null;
  c.openDialog = opts => { opened = opts; };

  c.openOutlineGenDialog(12);
  assert.ok(opened, 'clicking outline generation must open a confirmation dialog first');
  assert.match(opened.title, /定制生成故事大纲/);
  assert.equal((await c.dbBy('outline', 'novelId', nid)).length, 0, 'no outline nodes written before confirmation');

  const sys = c.agentSystemPrompt({ ...c.agentEnv(), online: true });
  assert.match(sys, /先建作品与设定.*大纲.*最后才生成章节正文/);
});

test('story kits library provides 16+ beginner-friendly kits with samples and cleanly populates generation state', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../../app/js/02c-writing-presets.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../../app/js/02h-story-kits.js'), 'utf8'), ctx);

  const presets = vm.runInContext('WRITING_PRESETS', ctx);
  assert.ok(presets.length >= 20, 'should provide at least 20 distinct writing presets');
  for (const p of presets) assert.ok(String(p.sample || '').trim().length >= 8, `preset ${p.id} must include a prose sample`);

  const kits = vm.runInContext('STORY_KITS', ctx);
  assert.ok(kits.length >= 18, 'should provide at least 18 popular one-click Story Kits');
  assert.equal(new Set(kits.map(k => k.id)).size, kits.length, 'kit ids must be unique');
  const presetIds = new Set(presets.map(p => p.id));
  for (const kit of kits) {
    assert.ok(presetIds.has(kit.preset.styleId), `kit ${kit.id} styleId must exist in WRITING_PRESETS`);
    assert.ok(Array.isArray(kit.seeds) && kit.seeds.length >= 3, `kit ${kit.id} must have >= 3 ready-to-roll story hooks`);
    assert.ok(String(kit.sample || '').trim().length >= 8, `kit ${kit.id} must include a sample line`);
  }

  const applied = ctx.applyStoryKitToGeneration(kits[0], { customField: 'keep' }, 1);
  assert.equal(applied.kitId, kits[0].id);
  assert.equal(applied.seed, kits[0].seeds[1]);
  assert.equal(applied.styleId, kits[0].preset.styleId);
  assert.equal(applied.antiAiLevel, kits[0].preset.antiAiLevel);
  assert.equal(applied.customField, 'keep');

  const synth = ctx.buildQuickSeedFromOptions(applied);
  assert.match(synth, /主角性格/);
  assert.ok(synth.length > 25);
});
