const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createPhase1Env}=require('./helpers/phase1-env.cjs');
const clone=v=>v==null?v:JSON.parse(JSON.stringify(v));

test('Task 1.1 & Req 1: AI-extracted unconfirmed candidate entities are isolated from all formal AI contexts until confirmed', async () => {
  const env = await createPhase1Env();
  const { ctx } = env;

  const novelId = await ctx.applyImport({
    title: '雾港迷踪',
    description: '海港悬疑故事',
    genre: '悬疑',
    chapters: [
      { title: '第一章 旧码头', content: '沈砚在旧码头捡到一枚怀表。' }
    ],
    entities: [
      { kind: 'character', name: '未确认路人甲', description: 'AI推测可能是幕后黑手', sourceQuote: '旧码头人影' }
    ]
  });

  // Also add one author-confirmed entity
  const confirmedId = await ctx.dbAdd('entities', {
    novelId,
    kind: 'character',
    name: '沈砚',
    description: '主角，旧港调查员',
    origin: 'user_edit',
    authority: 'user_confirmed',
    status: 'confirmed',
    createdAt: ctx.now()
  });
  await ctx.selectNovel(novelId);

  const allEntities = await ctx.dbBy('entities', 'novelId', novelId);
  assert.equal(allEntities.length, 2);
  const extracted = allEntities.find(e => e.name === '未确认路人甲');
  assert.equal(extracted.origin, 'ai_extracted');
  assert.equal(extracted.authority, 'candidate_reference');
  assert.equal(extracted.status, 'candidate');
  assert.equal(ctx.isUnconfirmedEntity(extracted), true);

  // 1. Check GEN.context isolation
  let capturedGenPrompt = '';
  ctx.aiGenerate = async req => { capturedGenPrompt = req.user; return '生成设定文本'; };
  await ctx.GEN.save(novelId, { seed: '怀表秘密' });
  await ctx.GEN.run(novelId, 'setting');
  assert.match(capturedGenPrompt, /沈砚/);
  assert.doesNotMatch(capturedGenPrompt, /未确认路人甲/);

  // 2. Check COLLAB.context isolation
  let capturedCollabPrompt = '';
  ctx.aiGenerate = async req => { capturedCollabPrompt = req.user; return '修改后段落'; };
  await ctx.COLLAB.revise(novelId, { original: '沈砚在旧码头捡到一枚怀表。', start: 0, end: 2, instruction: '加强动作描写' });
  assert.match(capturedCollabPrompt, /沈砚/);
  assert.doesNotMatch(capturedCollabPrompt, /未确认路人甲/);

  // 3. Check 03b-ai-panel buildRequest('continue') and buildRequest('review')
  const continueReq = await ctx.buildRequest('continue', { content: '正文开头' });
  assert.match(continueReq.user, /沈砚/);
  assert.doesNotMatch(continueReq.user, /未确认路人甲/);

  const reviewReq = await ctx.buildRequest('review', { content: '正文开头' });
  assert.match(reviewReq.user, /沈砚/);
  assert.doesNotMatch(reviewReq.user, /未确认路人甲/);

  // 4. Check 08-view-misc fillPrompt('{设定}')
  const filled = ctx.fillPrompt('设定列表：{设定}');
  assert.match(filled, /沈砚/);
  assert.doesNotMatch(filled, /未确认路人甲/);

  // 5. Check 21-agent agentNovelBrief()
  const brief = ctx.agentNovelBrief();
  assert.match(brief, /沈砚/);
  assert.doesNotMatch(brief, /未确认路人甲/);

  // Now confirm the candidate entity via confirmEntity()
  const promoted = await ctx.confirmEntity(extracted.id, { description: '作者确认：码头守夜人' });
  assert.equal(promoted.authority, 'user_confirmed');
  assert.equal(promoted.status, 'confirmed');
  assert.equal(ctx.isUnconfirmedEntity(promoted), false);

  const briefAfter = ctx.agentNovelBrief();
  assert.match(briefAfter, /未确认路人甲/);
  assert.match(briefAfter, /码头守夜人/);
  assert.ok(confirmedId > 0);
});

test('Task 1.1: stateHistory resolves start/mid/end phases, cognitive isolation, flashbacks, and dynamic chapter reordering', async () => {
  const env = await createPhase1Env();
  const { ctx } = env;

  const novelId = await ctx.createNovel({ title: '编年史测试', genre: '仙侠' });
  const ch1Id = await ctx.createChapter({ novelId, title: '第一章 初入山门', content: '十八岁少年入山。', orderNum: 1 });
  const ch2Id = await ctx.createChapter({ novelId, title: '第二章 秘境历练', content: '三年苦修。', orderNum: 2 });
  const ch3Id = await ctx.createChapter({ novelId, title: '第三章 真相揭晓', content: '得知师尊真名。', orderNum: 3 });
  const ch4Id = await ctx.createChapter({
    novelId,
    title: '第四章 旧日回忆（倒叙）',
    content: '回到初入山门那天。',
    orderNum: 4,
    isFlashback: true,
    flashbackTargetChapterId: ch1Id
  });

  await ctx.dbAdd('entities', { id: 900, novelId, kind: 'character', name: '师尊', authority: 'user_confirmed' });
  const heroId = await ctx.dbAdd('entities', {
    novelId,
    kind: 'character',
    name: '林澈',
    description: '青云宗弟子',
    attributes: { age: 18, realm: '炼气期', alive: true },
    worldFacts: { masterTrueIdentity: '魔宗旧主' },
    knownSecrets: [],
    believedFacts: { masterTrueIdentity: '正道高人' },
    relationships: [{ entityId: 900, relation: '师徒', status: '敬仰', note: '深信不疑' }],
    stateHistory: [],
    createdAt: ctx.now()
  });

  // Record state changes:
  // In Ch2 end: age becomes 21, realm becomes 筑基期
  await ctx.recordEntityStateChange(heroId, {
    chapterId: ch2Id,
    phase: 'end',
    summary: '秘境出关年满二十一',
    attributePatch: { age: 21, realm: '筑基期' }
  });

  // In Ch3 mid: learns secret & relationship changes; in Ch3 end: injured
  await ctx.recordEntityStateChange(heroId, {
    chapterId: ch3Id,
    phase: 'mid',
    summary: '目睹师尊出手得知真相',
    cognitivePatch: {
      addSecrets: ['师尊实为魔宗旧主'],
      believedFacts: { masterTrueIdentity: '魔宗旧主' }
    },
    relationshipPatches: [{ entityId: 900, relation: '敌对师徒', status: '决裂', note: '道心震动' }]
  });
  await ctx.recordEntityStateChange(heroId, {
    chapterId: ch3Id,
    phase: 'end',
    summary: '大战重伤',
    attributePatch: { status: '重伤' }
  });

  // Also add an unconfirmed AI candidate state change in Ch1 that must be skipped by default
  await ctx.recordEntityStateChange(heroId, {
    chapterId: ch1Id,
    phase: 'end',
    origin: 'ai_extracted',
    authority: 'candidate_reference',
    status: 'candidate',
    attributePatch: { age: 999 }
  });

  await ctx.selectNovel(novelId);
  const hero = await ctx.dbGet('entities', heroId);
  const chapters = await ctx.dbBy('chapters', 'novelId', novelId);

  // 1. At Ch1 start: age 18, believes master is 正道高人, does not know secret, candidate age 999 skipped
  const sCh1 = ctx.resolveEntityStateAtChapter(hero, ch1Id, 'start', chapters);
  assert.equal(sCh1.attributes.age, 18);
  assert.equal(sCh1.worldFacts.masterTrueIdentity, '魔宗旧主');
  assert.equal(sCh1.cognition.believedFacts.masterTrueIdentity, '正道高人');
  assert.deepEqual(clone(sCh1.cognition.knownSecrets), []);
  assert.equal(sCh1.skippedEntries.length, 1);

  // 2. At Ch3 start: Ch2 end is applied (age 21, 筑基期), but Ch3 mid/end are NOT applied yet and appear in inChapterTransitions!
  const sCh3Start = ctx.resolveEntityStateAtChapter(hero, ch3Id, 'start', chapters);
  assert.equal(sCh3Start.attributes.age, 21);
  assert.equal(sCh3Start.attributes.realm, '筑基期');
  assert.equal(sCh3Start.attributes.status, undefined);
  assert.equal(sCh3Start.cognition.believedFacts.masterTrueIdentity, '正道高人');
  assert.equal(sCh3Start.inChapterTransitions.length, 2);

  // 3. At Ch3 mid: secret is learned, relationship updated, but Ch3 end ('重伤') is still in inChapterTransitions
  const sCh3Mid = ctx.resolveEntityStateAtChapter(hero, ch3Id, 'mid', chapters);
  assert.deepEqual(clone(sCh3Mid.cognition.knownSecrets), ['师尊实为魔宗旧主']);
  assert.equal(sCh3Mid.cognition.believedFacts.masterTrueIdentity, '魔宗旧主');
  assert.equal(sCh3Mid.relationships[0].status, '决裂');
  assert.equal(sCh3Mid.attributes.status, undefined);
  assert.equal(sCh3Mid.inChapterTransitions.length, 1);

  // 4. At Ch3 end: '重伤' is now applied
  const sCh3End = ctx.resolveEntityStateAtChapter(hero, ch3Id, 'end', chapters);
  assert.equal(sCh3End.attributes.status, '重伤');
  assert.equal(sCh3End.inChapterTransitions.length, 0);

  // 5. At Ch4 (flashback to Ch1): resolves to Ch1 timeline (age 18, before Ch2/Ch3 transitions!)
  const sCh4Flashback = ctx.resolveEntityStateAtChapter(hero, ch4Id, 'end', chapters);
  assert.equal(sCh4Flashback.effectiveChapterId, ch1Id);
  assert.equal(sCh4Flashback.attributes.age, 18);
  assert.deepEqual(clone(sCh4Flashback.cognition.knownSecrets), []);

  // 6. Dynamic chapter reordering: move Ch2 after Ch3 -> Ch3 start no longer has Ch2's age=21 transition
  await ctx.reorderChapters(novelId, [ch1Id, ch3Id, ch2Id, ch4Id]);
  const reorderedChapters = await ctx.dbBy('chapters', 'novelId', novelId);
  const sCh3AfterReorder = ctx.resolveEntityStateAtChapter(hero, ch3Id, 'start', reorderedChapters);
  assert.equal(sCh3AfterReorder.attributes.age, 18);
  const sCh2AfterReorder = ctx.resolveEntityStateAtChapter(hero, ch2Id, 'end', reorderedChapters);
  assert.equal(sCh2AfterReorder.attributes.age, 21);
  assert.equal(sCh2AfterReorder.attributes.status, '重伤');
});

test('Task 1.2 & Req 2 & Req 4: syncChapterPlan, saveChapter metadata/drift tracking, and legacy outline protection', async () => {
  const env = await createPhase1Env();
  const { ctx } = env;

  const novelId = await ctx.createNovel({ title: '大纲与偏离测试', genre: '奇幻' });
  await ctx.GEN.save(novelId, {
    seed: '核心种子',
    setting: '核心设定',
    outline: '全书大纲',
    chapterCount: 2,
    chapterWords: 1000,
    chapters: [
      { key: 'gk_1', title: '第一章 启程', summary: '原计划细纲一', status: 'pending', content: '', chapterId: null },
      { key: 'gk_2', title: '第二章 迷林', summary: '原计划细纲二', status: 'pending', content: '', chapterId: null }
    ]
  });

  // Generate Chapter 1 via GEN
  ctx.aiGenerate = async () => '这是生成的第1章正文。';
  await ctx.GEN.generateChapter(novelId, 'gk_1');
  await ctx.selectNovel(novelId);

  const ch1 = (await ctx.dbBy('chapters', 'novelId', novelId))[0];
  assert.equal(ch1.generationKey, 'gk_1');
  assert.equal(ch1.planSummary, '原计划细纲一');
  assert.equal(ch1.origin, 'ai_generated');
  assert.equal(ch1.authority, 'ai_draft');
  assert.equal(ch1.contentVersion, 1);
  assert.ok(ch1.contentHash);
  assert.equal(ch1.planSyncedHash, ch1.contentHash);
  assert.equal(ch1.planDrift, false);
  assert.equal(ch1.summaryStale, false);

  // Sync chapter plan via syncChapterPlan -> updates novel.generation.chapters, outline(level='chapter'), and chapter.planSummary
  const syncRes = await ctx.syncChapterPlan(novelId, 'gk_1', {
    title: '第一章 启程（修订）',
    summary: '修订后的章节细纲一'
  }, { syncChapterTitle: true });
  assert.equal(syncRes.ok, true);

  const novelAfterSync = await ctx.dbGet('novels', novelId);
  assert.equal(novelAfterSync.generation.chapters[0].title, '第一章 启程（修订）');
  assert.equal(novelAfterSync.generation.chapters[0].summary, '修订后的章节细纲一');

  const outlineAfterSync = (await ctx.dbBy('outline', 'novelId', novelId)).find(o => o.generationKey === 'gk_1');
  assert.equal(outlineAfterSync.level, 'chapter');
  assert.equal(outlineAfterSync.title, '第一章 启程（修订）');
  assert.equal(outlineAfterSync.summary, '修订后的章节细纲一');

  const ch1AfterSync = await ctx.dbGet('chapters', ch1.id);
  assert.equal(ch1AfterSync.title, '第一章 启程（修订）');
  assert.equal(ch1AfterSync.planSummary, '修订后的章节细纲一');

  // Test saveChapter metadata persistence when content is unchanged
  ch1AfterSync.actualSummary = '手动填写的实际摘要';
  ch1AfterSync.volume = '第一卷';
  await ctx.saveChapter(ch1AfterSync, true);
  const ch1MetaSaved = await ctx.dbGet('chapters', ch1.id);
  assert.equal(ch1MetaSaved.actualSummary, '手动填写的实际摘要');
  assert.equal(ch1MetaSaved.volume, '第一卷');
  assert.equal(ch1MetaSaved.contentVersion, 1);

  // Test saveChapter drift detection when prose content is edited (without calling AI!)
  let aiCalledDuringSave = false;
  ctx.aiGenerate = async () => { aiCalledDuringSave = true; return '不应调用'; };
  ch1MetaSaved.content = '作者大幅改写后的全新正文内容，偏离原生成稿。';
  await ctx.saveChapter(ch1MetaSaved, true);
  const ch1Edited = await ctx.dbGet('chapters', ch1.id);
  assert.equal(aiCalledDuringSave, false);
  assert.equal(ch1Edited.contentVersion, 2);
  assert.notEqual(ch1Edited.contentHash, ch1Edited.planSyncedHash);
  assert.equal(ch1Edited.summaryStale, true);
  assert.equal(ch1Edited.planDrift, true);

  // Test Req 4: Legacy unclassified outline node & chapter outline node protection during structure generation
  const legacyOutlineId = await ctx.dbAdd('outline', {
    novelId,
    title: '旧版未分类手工节点',
    summary: '没有 level 和 generationKey 的旧节点',
    orderNum: 99
  });
  await ctx.selectNovel(novelId);
  const currentOutlineSnapshot = clone(ctx.S.outline);
  assert.equal(ctx.classifyOutlineNode(currentOutlineSnapshot.find(o => o.id === legacyOutlineId)), 'legacy_unclassified');

  const repResult = await ctx.applyOutline('1. 起因：风起\n2. 转折：云涌', 2, {
    novelId,
    title: '大纲与偏离测试',
    outline: currentOutlineSnapshot
  });
  assert.equal(repResult.preservedLegacyCount, 1);
  assert.deepEqual(clone(repResult.unclassifiedIds), [legacyOutlineId]);
  assert.ok(repResult.preservedChapterIds.includes(outlineAfterSync.id));

  const outlinesFinal = await ctx.dbBy('outline', 'novelId', novelId);
  // 2 new beat nodes + 1 preserved chapter node + 1 preserved legacy_unclassified node = 4
  assert.equal(outlinesFinal.length, 4);
  assert.ok(outlinesFinal.some(o => o.id === legacyOutlineId && o.title === '旧版未分类手工节点'));
  assert.ok(outlinesFinal.some(o => o.id === outlineAfterSync.id && o.generationKey === 'gk_1'));
  assert.equal(outlinesFinal.filter(o => o.level === 'beat').length, 2);
});

test('Task 1.3 & Req 3: Imported original prose is protected as author_original and survives backup/restore remapping', async () => {
  const env = await createPhase1Env();
  const { ctx } = env;

  const novelId = await ctx.applyImport({
    title: '旧稿导入测试',
    description: '导入十万字旧稿',
    genre: '历史',
    chapters: [
      { title: '第一章 长安雪', content: '长安城下了一场大雪。', volume: '卷一' },
      { title: '第二章 故人来', content: '故人披雪入酒肆。', volume: '卷一' }
    ],
    entities: [
      { kind: 'character', name: '裴行俭', description: 'AI提取候选人物' }
    ]
  });

  const novel = await ctx.dbGet('novels', novelId);
  const chapters = (await ctx.dbBy('chapters', 'novelId', novelId)).sort((a, b) => a.orderNum - b.orderNum);
  const outlines = (await ctx.dbBy('outline', 'novelId', novelId)).sort((a, b) => a.orderNum - b.orderNum);

  assert.equal(chapters.length, 2);
  assert.equal(outlines.length, 2);
  assert.equal(novel.generation.chapters.length, 2);

  for (let i = 0; i < 2; i++) {
    assert.equal(chapters[i].origin, 'imported_original');
    assert.equal(chapters[i].authority, 'author_original');
    assert.equal(chapters[i].imported, true);
    assert.equal(chapters[i].status, 'draft');
    assert.ok(chapters[i].generationKey);
    assert.equal(novel.generation.chapters[i].key, chapters[i].generationKey);
    assert.equal(novel.generation.chapters[i].chapterId, chapters[i].id);
    assert.equal(outlines[i].generationKey, chapters[i].generationKey);
    assert.equal(outlines[i].chapterId, chapters[i].id);
    assert.equal(outlines[i].level, 'chapter');
  }

  // GEN.generateChapter must NOT overwrite imported original prose
  let aiCalls = 0;
  ctx.aiGenerate = async () => { aiCalls++; return 'AI重写内容'; };
  await ctx.GEN.generateChapter(novelId, chapters[0].generationKey);
  assert.equal(aiCalls, 0);
  assert.equal((await ctx.dbGet('chapters', chapters[0].id)).content, '长安城下了一场大雪。');

  // Add stateHistory to entity and verify backup export + restore remaps chapterId and entityId
  const ent = (await ctx.dbBy('entities', 'novelId', novelId))[0];
  await ctx.recordEntityStateChange(ent.id, {
    chapterId: chapters[1].id,
    flashbackTargetChapterId: chapters[0].id,
    phase: 'mid',
    summary: '酒肆相逢',
    relationshipPatches: [{ entityId: ent.id, relation: '自省', status: 'active' }]
  });

  const backup = await ctx.exportAll();
  await ctx.importData(backup);
  const allNovels = await ctx.dbAll('novels');
  assert.equal(allNovels.length, 2);
  const restoredNovel = allNovels.find(n => n.id !== novelId);
  const restoredChapters = (await ctx.dbBy('chapters', 'novelId', restoredNovel.id)).sort((a, b) => a.orderNum - b.orderNum);
  const restoredEnt = (await ctx.dbBy('entities', 'novelId', restoredNovel.id))[0];
  assert.equal(restoredEnt.stateHistory[0].chapterId, restoredChapters[1].id);
  assert.equal(restoredEnt.stateHistory[0].flashbackTargetChapterId, restoredChapters[0].id);
  assert.equal(restoredEnt.stateHistory[0].relationshipPatches[0].entityId, restoredEnt.id);
});

test('Task 1.5 & Req 3: commitBatchAdoption enforces in-transaction CAS, range merging, rollback, and editor coordination', async () => {
  const env = await createPhase1Env();
  const { ctx, find } = env;

  const novelId = await ctx.createNovel({ title: '批量事务与编辑器协同', genre: '悬疑' });
  const ch1Id = await ctx.createChapter({ novelId, title: '第一章', content: '甲乙丙丁戊己庚辛壬癸', orderNum: 1 });
  const ch2Id = await ctx.createChapter({ novelId, title: '第二章', content: '一二三四五六七八九十', orderNum: 2 });
  await ctx.selectNovel(novelId);

  // Bind write editor to Chapter 1
  ctx.S.view = 'write';
  ctx.S.chapter = ctx.S.chapters.find(c => c.id === ch1Id);
  find('#w-body').value = ctx.S.chapter.content;
  ctx.bindWrite(ctx.document, ctx.S.chapter);
  const boundChapterRef = ctx.S.chapter;
  assert.equal(boundChapterRef.id, ch1Id);
  assert.equal(find('#w-body').value, '甲乙丙丁戊己庚辛壬癸');

  // 1. Two non-overlapping range edits on Ch1 + one range edit on Ch2 + one new entity draft
  const batch1 = await ctx.COLLAB.createBatchDrafts(novelId, [
    {
      chapterId: ch1Id,
      start: 0,
      end: 2,
      originalSnippet: '甲乙',
      text: '【首改】'
    },
    {
      chapterId: ch1Id,
      start: 6,
      end: 8,
      originalSnippet: '庚辛',
      text: '【尾改】'
    },
    {
      chapterId: ch2Id,
      start: 2,
      end: 4,
      originalSnippet: '三四',
      text: '【二章改】'
    },
    {
      targetStore: 'entities',
      kind: 'item',
      title: '青铜钥匙',
      text: '开启地下室的钥匙'
    }
  ], 'batch_ok_1');

  const res1 = await ctx.commitBatchAdoption(novelId, 'batch_ok_1', batch1.items.map(i => i.id));
  assert.equal(res1.ok, true);
  assert.equal(res1.aborted, false);
  assert.equal(res1.appliedIds.length, 4);

  const ch1After = await ctx.dbGet('chapters', ch1Id);
  const ch2After = await ctx.dbGet('chapters', ch2Id);
  assert.equal(ch1After.content, '【首改】丙丁戊己【尾改】壬癸');
  assert.equal(ch2After.content, '一二【二章改】五六七八九十');

  // Verify active editor (#w-body) and S.chapter reference were updated in-place and Ctrl+S / flushEditor() cannot restore old text!
  assert.equal(ctx.S.chapter === boundChapterRef, true);
  assert.equal(ctx.S.chapter.content, '【首改】丙丁戊己【尾改】壬癸');
  assert.equal(find('#w-body').value, '【首改】丙丁戊己【尾改】壬癸');
  await ctx.flushEditor();
  assert.equal((await ctx.dbGet('chapters', ch1Id)).content, '【首改】丙丁戊己【尾改】壬癸');

  // Verify revisions were recorded for both chapters
  const revsCh1 = await ctx.dbBy('revisions', 'chapterId', ch1Id);
  assert.ok(revsCh1.some(r => r.content === '甲乙丙丁戊己庚辛壬癸'));
  assert.ok(revsCh1.some(r => r.content === '【首改】丙丁戊己【尾改】壬癸'));

  // 2. Test all_or_nothing atomic rollback when one item in the batch has a CAS conflict
  const batchConflict = await ctx.COLLAB.createBatchDrafts(novelId, [
    {
      chapterId: ch1Id,
      start: 0,
      end: 4,
      originalSnippet: '【首改】',
      text: '不会落库的修改'
    },
    {
      chapterId: ch2Id,
      start: 0,
      end: 2,
      originalSnippet: '错误旧锚点', // mismatch!
      text: '冲突修改'
    }
  ], 'batch_conflict_1');

  const resConflict = await ctx.commitBatchAdoption(novelId, 'batch_conflict_1', batchConflict.items.map(i => i.id), {
    atomicMode: 'all_or_nothing'
  });
  assert.equal(resConflict.ok, false);
  assert.equal(resConflict.aborted, true);
  assert.equal(resConflict.conflicts.length, 1);
  assert.equal(resConflict.conflicts[0].reason, 'snippet_mismatch');
  // Ch1 must remain untouched because the transaction aborted atomically!
  assert.equal((await ctx.dbGet('chapters', ch1Id)).content, '【首改】丙丁戊己【尾改】壬癸');

  // 3. Test per_item mode: applies valid item on Ch1 and reports conflict on Ch2
  const resPerItem = await ctx.commitBatchAdoption(novelId, 'batch_conflict_1', batchConflict.items.map(i => i.id), {
    atomicMode: 'per_item'
  });
  assert.equal(resPerItem.aborted, false);
  assert.equal(resPerItem.appliedIds.length, 1);
  assert.equal(resPerItem.conflicts.length, 1);
  assert.equal((await ctx.dbGet('chapters', ch1Id)).content, '不会落库的修改丙丁戊己【尾改】壬癸');

  // 4. Test user concurrent edit in #w-body before batch commit: user's edit is flushed first and protected by CAS!
  const batchStaleAgainstEditor = await ctx.COLLAB.createBatchDrafts(novelId, [
    {
      chapterId: ch1Id,
      expectedContent: '不会落库的修改丙丁戊己【尾改】壬癸',
      text: 'AI试图覆盖整章'
    }
  ], 'batch_vs_editor');

  // User types in #w-body (dirty buffer, timer not drained yet)
  find('#w-body').value = '作者在编辑器里刚刚亲手改写的新正文';
  find('#w-body').oninput();
  assert.equal(ctx.hasUnsavedEditor(), true);

  const resVsEditor = await ctx.commitBatchAdoption(novelId, 'batch_vs_editor', batchStaleAgainstEditor.items.map(i => i.id));
  assert.equal(resVsEditor.ok, false);
  assert.equal(resVsEditor.aborted, true);
  assert.equal(resVsEditor.conflicts[0].reason, 'cas_content_mismatch');
  // User's manual edit in #w-body was safely flushed and preserved in IDB!
  assert.equal((await ctx.dbGet('chapters', ch1Id)).content, '作者在编辑器里刚刚亲手改写的新正文');
  assert.equal(find('#w-body').value, '作者在编辑器里刚刚亲手改写的新正文');
});
