const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createPhase1Env } = require('./helpers/phase1-env.cjs');

test('Modular Trait Mixer supports cross-genre mixing, custom traits in every dimension, and prompt compilation', async () => {
  const env = await createPhase1Env();
  const { ctx } = env;
  const dims = env.run('TRAIT_MIXER_DIMENSIONS');
  let mix = ctx.normalizeTraitMix({});
  mix = ctx.toggleTraitInMix(mix, 'world', '极寒冰河');
  mix = ctx.toggleTraitInMix(mix, 'world', '都市异能');
  mix = ctx.toggleTraitInMix(mix, 'cheat', '消费返现系统');
  mix = ctx.toggleTraitInMix(mix, 'cheat', '精神念力');
  for (const dim of dims) {
    assert.equal(dim.allowCustom, true, `dimension ${dim.id} must support custom traits`);
    mix = ctx.addCustomTraitToMix(mix, dim.id, `自定义_${dim.id}`);
  }

  const chips = ctx.traitMixerSummaryChips(mix);
  assert.ok(chips.some(c => c.label === '极寒冰河' && !c.custom));
  assert.ok(chips.some(c => c.label === '自定义_world' && c.custom));
  assert.ok(chips.some(c => c.label === '自定义_cheat' && c.custom));

  const g = { traitMix: mix, tags: {} };
  const brief = ctx.traitMixerBrief(g);
  assert.match(brief, /极寒冰河.*都市异能/);
  assert.match(brief, /消费返现系统.*精神念力/);
  assert.match(brief, /自定义_cheat（自定义词条）/);

  const synth = ctx.buildQuickSeedFromOptions(g);
  assert.match(synth, /极寒冰河 \+ 都市异能/);
  assert.match(synth, /主角性格/);

  // Inject into GEN.run('setting') even with blank seed
  const nid = await ctx.createNovel({ title: '冰河神豪', genre: '科幻' });
  await ctx.GEN.save(nid, { traitMix: mix, seed: '', chapterCount: 12, chapterWords: 2000 });
  let captured = '';
  ctx.aiGenerate = async req => { captured = req.system + '\n' + req.user; return '生成设定成功'; };
  await ctx.GEN.run(nid, 'setting');
  assert.match(captured, /极寒冰河/);
  assert.match(captured, /消费返现系统/);
  assert.match(captured, /自定义_style/);
});

test('Time-sliced character state ledger & item ownership track chapter spans, detect conflicts, and ground Chapter-N context', async () => {
  const env = await createPhase1Env();
  const { ctx } = env;
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/02-ai.js'), 'utf8'), ctx);
  const nid = await ctx.createNovel({
    title: '寒城铁律',
    genre: '末世',
    worldSystem: {
      name: '九阶灵能体系',
      tiers: [
        { rank: 1, name: '一阶 · 初醒', unitScale: '灵能 100 点', abilities: '感官强化' },
        { rank: 2, name: '二阶 · 域控', unitScale: '灵能 500 点', abilities: '念力护盾' }
      ],
      relations: [{ fromLabel: '一阶 · 初醒', toLabel: '二阶 · 域控', label: '觉醒进阶', kind: 'upgrade' }]
    }
  });

  const locA = await ctx.dbAdd('entities', { novelId: nid, kind: 'location', name: '雪原零号基地', description: '地下供暖避难所', origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed' });
  const locB = await ctx.dbAdd('entities', { novelId: nid, kind: 'location', name: '沉没地铁站', description: '异兽巢穴入口', origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed' });
  const itemA = await ctx.dbAdd('entities', {
    novelId: nid, kind: 'item', name: '苍青罗盘', description: '能感应十公里内物资箱',
    itemMeta: { unique: true },
    ownershipHistory: [],
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed'
  });

  const charA = await ctx.dbAdd('entities', {
    novelId: nid, kind: 'character', name: '林昭', role: '主角',
    appearance: '灰风衣配左眼战术目镜，右腕戴旧表',
    currentStatus: '蛰伏求生', locationId: locA, powerRank: '一阶 · 初醒',
    baseStats: [{ label: '战力', value: 45, max: 100, unit: '点' }, { label: '灵能', value: 100, max: 500, unit: '点' }],
    abilities: ['微光视界'],
    timelineLedger: [
      { id: 's1', fromChapter: 1, toChapter: 5, timeLabel: '极寒第3天', locationId: locA, status: '疯狂囤货修固堡垒', powerRank: '一阶 · 初醒', unitChange: '空间 50m³ → 200m³', stats: [{ label: '灵能', value: 180, max: 500, unit: '点' }], abilities: ['微光视界'], items: [{ itemEntityId: itemA, name: '苍青罗盘', action: '获得' }], note: '基地建立完成' },
      { id: 's2', fromChapter: 6, toChapter: 12, timeLabel: '极寒半月', locationId: locB, status: '深入地铁站清剿', powerRank: '二阶 · 域控', unitChange: '空间 200m³ → 1000m³', stats: [{ label: '灵能', value: 460, max: 500, unit: '点' }], abilities: ['念力护盾'], items: [{ itemEntityId: itemA, name: '苍青罗盘', action: '转出' }], note: '将罗盘交由苏黎侦查外围' }
    ],
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed'
  });

  const charB = await ctx.dbAdd('entities', {
    novelId: nid, kind: 'character', name: '苏黎', role: '队友',
    appearance: '银发短马尾，手提黑色工具箱',
    timelineLedger: [
      { id: 'sb1', fromChapter: 6, toChapter: 12, locationId: locA, status: '留守警戒', items: [{ itemEntityId: itemA, name: '苍青罗盘', action: '获得' }] }
    ],
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed'
  });

  await ctx.selectNovel(nid);
  const allEnts = await ctx.dbBy('entities', 'novelId', nid);
  const hero = allEnts.find(e => e.id === charA);

  // Chapter 3 snapshot
  const snap3 = ctx.resolveCharacterSnapshotAtChapter(hero, 3, allEnts);
  assert.equal(snap3.locationName, '雪原零号基地');
  assert.equal(snap3.powerRank, '一阶 · 初醒');
  assert.equal(snap3.unitChange, '空间 50m³ → 200m³');
  assert.ok(snap3.itemsHeld.some(it => it.name === '苍青罗盘'));
  assert.equal(snap3.stats.find(s => s.label === '灵能').value, 180);

  // Chapter 8 snapshot (post transfer & advancement)
  const snap8 = ctx.resolveCharacterSnapshotAtChapter(hero, 8, allEnts);
  assert.equal(snap8.locationName, '沉没地铁站');
  assert.equal(snap8.powerRank, '二阶 · 域控');
  assert.ok(!snap8.itemsHeld.some(it => it.name === '苍青罗盘'));
  assert.ok(snap8.abilities.includes('念力护盾'));

  // Item ownership timeline check (no conflict because transfer occurs cleanly at ch6)
  const compass = allEnts.find(e => e.id === itemA);
  const ownTl = ctx.resolveItemOwnershipTimeline(compass, allEnts);
  assert.equal(ownTl.currentHolder(4).holderName, '林昭');
  assert.equal(ownTl.currentHolder(8).holderName, '苏黎');
  assert.equal(ownTl.conflicts.length, 0);

  // Add conflicting ownership claim for charB at chapter 2 -> must detect unique-item conflict
  await ctx.dbUpdateExisting('entities', charB, e => ({
    ...e,
    timelineLedger: [...e.timelineLedger, { id: 'sb_bad', fromChapter: 2, toChapter: 4, items: [{ itemEntityId: itemA, name: '苍青罗盘', action: '持有' }] }]
  }));
  const updatedEnts = await ctx.dbBy('entities', 'novelId', nid);
  const conflictIssues = ctx.auditWorldLedgerConsistency(await ctx.dbGet('novels', nid), updatedEnts, []);
  assert.ok(conflictIssues.some(i => i.level === 'err' && /苍青罗盘/.test(i.desc)));

  // Context grounding for chapter 8 bound to locB
  const chIds = [];
  for (let i = 1; i <= 8; i++) {
    chIds.push(await ctx.createChapter({ novelId: nid, title: `第${i}章`, orderNum: i, locationId: i === 8 ? locB : locA, content: `第${i}章内容` }));
  }
  const built = await ctx.buildNovelContext(nid, { chapterId: chIds[7], purpose: 'body' });
  assert.match(built.text, /沉没地铁站/);
  assert.match(built.text, /二阶 · 域控/);
  assert.match(built.text, /灰风衣配左眼战术目镜/);
});

test('AI Image Generation Engine composes grounded prompts, validates API config, redacts secrets, and never stores API keys in backups', async () => {
  const { ctx } = await createPhase1Env();
  const nid = await ctx.createNovel({ title: '夜港谜案', genre: '悬疑' });
  const locId = await ctx.dbAdd('entities', { novelId: nid, kind: 'location', name: '三号雾港码头', description: '旧铁轨旁的煤气路灯与潮湿栈桥', origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed' });
  await ctx.dbAdd('entities', {
    novelId: nid, kind: 'character', name: '沈砚', role: '侦探',
    appearance: '深灰风衣，银丝框眼镜，领口别着铜怀表链',
    currentStatus: '雨夜勘察现场',
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed'
  });
  await ctx.selectNovel(nid);

  const ents = await ctx.dbBy('entities', 'novelId', nid);
  const portraitPrompt = ctx.composeCharacterPortraitPrompt(ents[1], await ctx.dbGet('novels', nid), 1, ents);
  assert.match(portraitPrompt, /沈砚/);
  assert.match(portraitPrompt, /银丝框眼镜/);

  const scenePrompt = ctx.composeSceneImagePrompt({
    novel: await ctx.dbGet('novels', nid),
    chapter: { title: '第三章 雾灯', orderNum: 3, locationId: locId, content: '沈砚蹲在栈桥木板旁，借着灯影辨认鞋印。' },
    excerpt: '沈砚蹲在栈桥木板旁，借着灯影辨认鞋印。',
    entities: ents,
    chapterNum: 3
  });
  assert.match(scenePrompt, /三号雾港码头/);
  assert.match(scenePrompt, /银丝框眼镜/);

  // Reject unconfigured image generation without faking
  await assert.rejects(ctx.aiGenerateImage({ prompt: scenePrompt }, { provider: 'none' }), /尚未配置视觉生图接口/);

  // Save image config with secret & mock fetch response
  await ctx.imageAiSaveCfg({
    provider: 'openai-compatible',
    preset: 'seedream',
    endpoint: 'https://ark.example.com/api/v3/images/generations',
    model: 'image-2.6',
    apiKey: 'secret-image-token-999'
  });

  let fetchedUrl = '';
  let fetchedBody = null;
  ctx.fetch = async (url, init) => {
    fetchedUrl = url;
    fetchedBody = JSON.parse(init.body);
    return {
      ok: true,
      json: async () => ({ data: [{ b64_json: 'AAAA' }] })
    };
  };
  const img = await ctx.aiGenerateImage({ prompt: scenePrompt, size: '1280x720' });
  assert.equal(fetchedUrl, 'https://ark.example.com/api/v3/images/generations');
  assert.equal(fetchedBody.model, 'image-2.6');
  assert.equal(img.dataUrl, 'data:image/png;base64,AAAA');

  // Verify secret redaction when remote fails
  ctx.fetch = async () => ({ ok: false, status: 401, text: async () => 'Invalid token secret-image-token-999' });
  await assert.rejects(ctx.aiGenerateImage({ prompt: 'test' }), err => {
    assert.doesNotMatch(err.message, /secret-image-token-999/);
    assert.match(err.message, /\[已隐藏密钥\]/);
    return true;
  });

  // Backup export must NOT expose imageAi apiKey, while preserving worldSystem and timelineLedger
  const backup = await ctx.exportAll();
  const rawJson = JSON.stringify(backup);
  assert.doesNotMatch(rawJson, /secret-image-token-999/);
});

test('Backup export and import preserves worldSystem, worldMap routes, timelineLedger, and remaps locationId foreign keys cleanly', async () => {
  const { ctx } = await createPhase1Env();
  const nid = await ctx.createNovel({
    title: '山海长卷',
    genre: '玄幻',
    worldSystem: {
      name: '灵脉九境',
      tiers: [{ rank: 1, name: '引气境', unitScale: '灵力 100 点', abilities: '灵视' }],
      relations: []
    },
    worldMap: {
      style: 'tactical',
      routes: []
    }
  });
  const loc1 = await ctx.dbAdd('entities', { novelId: nid, kind: 'location', name: '青云城', origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed' });
  const loc2 = await ctx.dbAdd('entities', { novelId: nid, kind: 'location', name: '落星谷', origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed' });
  const item1 = await ctx.dbAdd('entities', { novelId: nid, kind: 'item', name: '玄铁令', origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed' });
  await ctx.dbUpdateExisting('novels', nid, n => ({
    ...n,
    worldMap: { style: 'tactical', routes: [{ id: 'r1', fromLocationId: loc1, toLocationId: loc2, label: '北驿道', travelTime: '二日' }] }
  }));
  await ctx.dbAdd('entities', {
    novelId: nid, kind: 'character', name: '叶孤舟', locationId: loc1,
    timelineLedger: [{ id: 'lg1', fromChapter: 1, toChapter: 4, locationId: loc2, items: [{ itemEntityId: item1, name: '玄铁令', action: '获得' }] }],
    origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed'
  });
  await ctx.dbAdd('outline', { novelId: nid, title: '第一幕', summary: '初入青云城', locationId: loc1, orderNum: 1 });
  await ctx.createChapter({ novelId: nid, title: '第一章', content: '落日照在青云城头。', locationId: loc1 });

  const backup = await ctx.exportAll();
  const restored = await ctx.importData(backup);
  assert.equal(restored.skipped, false);
  assert.equal(restored.novelIds.length, 1);

  const clonedId = restored.novelIds[0];
  assert.notEqual(clonedId, nid);
  const clonedNovel = await ctx.dbGet('novels', clonedId);
  const clonedEnts = await ctx.dbBy('entities', 'novelId', clonedId);
  const clonedLoc1 = clonedEnts.find(e => e.name === '青云城').id;
  const clonedLoc2 = clonedEnts.find(e => e.name === '落星谷').id;
  const clonedItem1 = clonedEnts.find(e => e.name === '玄铁令').id;
  assert.notEqual(clonedLoc1, loc1);
  assert.equal(clonedNovel.worldSystem.name, '灵脉九境');
  assert.equal(clonedNovel.worldMap.routes[0].fromLocationId, clonedLoc1);
  assert.equal(clonedNovel.worldMap.routes[0].toLocationId, clonedLoc2);

  const clonedChar = clonedEnts.find(e => e.name === '叶孤舟');
  assert.equal(clonedChar.locationId, clonedLoc1);
  assert.equal(clonedChar.timelineLedger[0].locationId, clonedLoc2);
  assert.equal(clonedChar.timelineLedger[0].items[0].itemEntityId, clonedItem1);

  const clonedCh = (await ctx.dbBy('chapters', 'novelId', clonedId))[0];
  const clonedOl = (await ctx.dbBy('outline', 'novelId', clonedId))[0];
  assert.equal(clonedCh.locationId, clonedLoc1);
  assert.equal(clonedOl.locationId, clonedLoc1);
});
