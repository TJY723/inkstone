const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createPhase1Env } = require('./helpers/phase1-env.cjs');

test('Visual Style Bible prefixes cover, portrait, scene, and map image prompts consistently', async () => {
  const env = await createPhase1Env();
  const { ctx } = env;
  const novel = {
    id: 1,
    title: '潮汐钟楼',
    genre: '蒸汽悬疑',
    description: '雾都钟楼与时间典当行的博弈',
    visualStyle: {
      artStyle: '东方水墨丹青',
      colorMood: '青瓷灰配琥珀金',
      lighting: '雨夜湿润侧逆光',
      eraMotif: '民国机械齿轮城邦',
      negativeRules: '不要糖水过曝'
    }
  };
  const vs = ctx.normalizeVisualStyle(novel.visualStyle);
  assert.equal(vs.artStyle, '东方水墨丹青');
  const prefix = ctx.visualStylePromptPrefix(novel);
  assert.match(prefix, /东方水墨丹青/);
  assert.match(prefix, /青瓷灰配琥珀金/);
  assert.match(prefix, /雨夜湿润侧逆光/);
  assert.match(prefix, /避开：不要糖水过曝/);

  const char = { id: 10, kind: 'character', name: '沈清秋', appearance: '玄色长风衣，左眼金框单片镜' };
  const loc = { id: 20, kind: 'location', name: '零号钟塔', description: '悬于雾海之上的巨型齿轮塔' };
  const faction = { id: 30, kind: 'faction', name: '守时人议会' };

  const coverP = ctx.composeBookCoverPrompt(novel, [char]);
  const portraitP = ctx.composeCharacterPortraitPrompt(char, novel, null, [char, loc, faction]);
  const sceneP = ctx.composeSceneImagePrompt({ novel, chapter: { title: '雨夜对峙', locationId: 20, content: '沈清秋站在零号钟塔顶层望向城邦。' }, entities: [char, loc, faction] });
  const mapP = ctx.composeMapIllustrationPrompt(novel, [loc]);

  for (const p of [coverP, portraitP, sceneP, mapP]) {
    assert.match(p, /东方水墨丹青/, 'Every grounded image prompt must inherit Visual Style Bible');
  }
  assert.match(coverP, /潮汐钟楼/);
  assert.match(coverP, /沈清秋/);
});

test('Faction distribution, entity bi-directional backlinks, trajectory & plot branches resolve accurately', async () => {
  const env = await createPhase1Env();
  const { ctx } = env;

  const entities = [
    { id: 1, kind: 'faction', name: '缄默钟楼', role: '地下情报网', relationships: [{ entityId: 2, relation: '敌对', note: '争夺时间矿脉' }] },
    { id: 2, kind: 'faction', name: '白银教会', role: '官方秩序' },
    { id: 10, kind: 'location', name: '下城典当街', factionId: 1, mapPos: { x: 180, y: 260 } },
    { id: 11, kind: 'location', name: '圣钟大教堂', factionId: 2, mapPos: { x: 640, y: 180 } },
    {
      id: 20,
      kind: 'character',
      name: '林烬',
      factionId: 1,
      locationId: 10,
      description: '常在下城典当街与缄默钟楼接头。',
      relationships: [{ entityId: 21, relation: '宿敌' }],
      timelineLedger: [
        { id: 't1', fromChapter: 1, toChapter: 3, locationId: 10, status: '潜伏调查' },
        { id: 't2', fromChapter: 4, toChapter: 8, locationId: 11, status: '孤身潜入圣钟大教堂' }
      ]
    },
    { id: 21, kind: 'character', name: '艾琳', factionId: 2, locationId: 11 }
  ];
  const chapters = [
    { id: 100, orderNum: 1, title: '雨夜当票', locationId: 10, content: '林烬走进下城典当街，收到来自缄默钟楼的密令。' },
    { id: 101, orderNum: 2, title: '钟声响起', locationId: 11, content: '白银教会封锁了全城。' }
  ];
  const outline = [
    { id: 200, title: '开局暗战', summary: '林烬与艾琳在下城典当街首次交锋', locationId: 10 }
  ];

  const dist = ctx.resolveFactionDistribution(entities, chapters);
  assert.equal(dist.groups.length, 2);
  const bell = dist.groups.find(g => g.faction.id === 1);
  assert.equal(bell.members.length, 1);
  assert.equal(bell.locations.length, 1);
  assert.equal(bell.chapters.length, 1);
  assert.equal(dist.diplomacy.length, 1);
  assert.equal(dist.diplomacy[0].stance, '敌对');

  const traj = ctx.resolveCharacterTrajectory(entities[4], entities);
  assert.equal(traj.length, 2);
  assert.equal(traj[0].locationName, '下城典当街');
  assert.equal(traj[1].locationName, '圣钟大教堂');

  const links = ctx.resolveEntityBacklinks(entities[2], entities, chapters, outline);
  assert.ok(links.linkedEntities.some(e => e.id === 1), 'Backlinks should include owning faction');
  assert.ok(links.linkedEntities.some(e => e.id === 20), 'Backlinks should include resident/mentioning character');
  assert.ok(links.chapters.some(c => c.id === 100));
  assert.ok(links.outlineBeats.some(o => o.id === 200));

  const branches = ctx.normalizePlotBranches([
    { id: 'b1', name: '林烬黑化线', forkChapterOrder: 3, premise: '不救艾琳直接夺取钟芯', nodes: [{ title: '独自掌灯', summary: '强行接管典当街' }] }
  ]);
  assert.equal(branches.length, 1);
  assert.equal(branches[0].forkChapterOrder, 3);
  assert.equal(branches[0].nodes[0].title, '独自掌灯');
});

test('Ecosystem exports build valid Showcase HTML, Character Sheet, Lorebook MD, World Info & SillyTavern V2 PNG', async () => {
  const env = await createPhase1Env();
  const { ctx } = env;
  const novel = {
    id: 1,
    title: '雾海<测试>',
    genre: '奇幻',
    description: '群像世界观导出测试',
    visualStyle: { artStyle: '暗黑哥特概念原画', colorMood: '冷青银' },
    worldSystem: {
      name: '星辉序列',
      tiers: [{ rank: 1, name: '微光者', unitScale: '100 流明', abilities: '夜视与微弱感知', limit: '畏惧强光' }]
    },
    worldMap: { routes: [{ id: 'r1', fromLocationId: 10, toLocationId: 11, label: '跨海栈桥', travelTime: '两日' }] }
  };
  const entities = [
    { id: 2, kind: 'faction', name: '星象塔', role: '观测者' },
    { id: 10, kind: 'location', name: '雾港', factionId: 2, mapPos: { x: 200, y: 200 }, description: '常年大雾弥漫的港口' },
    { id: 11, kind: 'location', name: '灯塔遗迹', mapPos: { x: 520, y: 310 } },
    { id: 20, kind: 'rule', name: '燃星禁律', description: '凡燃星者不可直视深海之眼。', tags: ['禁律', '规则'] },
    {
      id: 30,
      kind: 'character',
      name: '陆沉',
      factionId: 2,
      locationId: 10,
      role: '主角',
      powerRank: '微光者',
      appearance: '黑色大衣，银色怀表',
      description: '冷静寡言的观测员。',
      baseStats: [{ label: '感知', value: 85, max: 100, unit: '点' }, { label: '理智', value: 60, max: 100, unit: '点' }],
      timelineLedger: [{ id: 'l1', fromChapter: 1, toChapter: 4, locationId: 10, status: '驻守雾港' }],
      relationships: [{ entityId: 2, relation: '成员' }]
    }
  ];
  const chapters = [{ id: 1, orderNum: 1, title: '第一章 潮声', content: '海风吹过雾港。', wordCount: 7, locationId: 10 }];
  const outline = [{ id: 1, title: '初临雾港', summary: '陆沉奉命调查异常潮汐', locationId: 10 }];
  const timeline = [{ time: '第1日', title: '大雾降临', description: '港口能见度归零' }];

  const siteHtml = ctx.buildWorldShowcaseHTML(novel, entities, chapters, outline, timeline);
  assert.match(siteHtml, /<!DOCTYPE html>/);
  assert.match(siteHtml, /雾海&lt;测试&gt;/, 'Title must be HTML escaped against XSS');
  assert.match(siteHtml, /陆沉/);
  assert.match(siteHtml, /星象塔/);
  assert.match(siteHtml, /跨海栈桥/);
  assert.match(siteHtml, /themeBtn/);

  const charHtml = ctx.buildCharacterSheetHTML(entities[4], novel, entities);
  assert.match(charHtml, /陆沉 · 角色图鉴/);
  assert.match(charHtml, /星象塔/);
  assert.match(charHtml, /驻守雾港/);

  const md = ctx.buildLorebookMarkdown(novel, entities, chapters, timeline);
  assert.match(md, /## 视觉风格圣经/);
  assert.match(md, /## 势力格局/);
  assert.match(md, /## 编年时间轴/);

  const wi = ctx.buildWorldInfoLorebook(novel, entities);
  const entryList = Object.values(wi.entries);
  assert.ok(entryList.some(e => /星辉序列/.test(e.comment) && e.constant === true));
  assert.ok(entryList.some(e => /燃星禁律/.test(e.comment) && e.constant === true));

  const card = ctx.buildSillyTavernCardV2(entities[4], novel, entities);
  assert.equal(card.spec, 'chara_card_v2');
  assert.equal(card.spec_version, '2.0');
  assert.equal(card.data.name, '陆沉');
  assert.match(card.data.description, /所属势力：星象塔/);
  assert.ok(Array.isArray(card.data.character_book.entries) && card.data.character_book.entries.length >= 4);

  // PNG tEXt 'chara' chunk round-trip verification
  const packed = await ctx.exportSillyTavernCardV2PNG(entities[4], novel, entities);
  assert.ok(packed instanceof Uint8Array);
  let pos = 8;
  let foundChara = null;
  while (pos + 12 <= packed.length) {
    const view = new DataView(packed.buffer, packed.byteOffset + pos, packed.length - pos);
    const len = view.getUint32(0, false);
    const type = String.fromCharCode(packed[pos + 4], packed[pos + 5], packed[pos + 6], packed[pos + 7]);
    if (type === 'tEXt') {
      const data = packed.subarray(pos + 8, pos + 8 + len);
      const nul = data.indexOf(0);
      const key = Buffer.from(data.subarray(0, nul)).toString('latin1');
      if (key === 'chara') {
        const storedCrc = view.getUint32(8 + len, false);
        const calcCrc = ctx._weCrc32(packed.subarray(pos + 4, pos + 8 + len));
        assert.equal(storedCrc, calcCrc, 'Injected tEXt chunk CRC32 must match PNG spec');
        const b64 = Buffer.from(data.subarray(nul + 1)).toString('latin1');
        foundChara = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
      }
    }
    pos += 12 + len;
  }
  assert.ok(foundChara, 'PNG output must contain embedded tEXt chara chunk');
  assert.equal(foundChara.spec, 'chara_card_v2');
  assert.equal(foundChara.data.name, '陆沉');
});

test('Backup export and import preserves visualStyle, plotBranches, and remaps factionId foreign keys', async () => {
  const env = await createPhase1Env();
  const { ctx } = env;

  const novelId = await ctx.createNovel({
    title: '白夜档案',
    genre: '都市',
    visualStyle: { artStyle: '赛博霓虹胶片', colorMood: '霓虹青紫' },
    plotBranches: [{ id: 'pb1', name: '潜行路线', forkChapterOrder: 2, premise: '绕开正面交火', nodes: [] }]
  });
  const facId = await ctx.dbAdd('entities', { novelId, kind: 'faction', name: '夜巡司', origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed' });
  const locId = await ctx.dbAdd('entities', { novelId, kind: 'location', name: '南门哨所', factionId: facId, origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed' });
  const charId = await ctx.dbAdd('entities', { novelId, kind: 'character', name: '陈陌', factionId: facId, locationId: locId, origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed' });

  const exported = await ctx.exportAll();
  const res = await ctx.importData(exported);
  assert.ok(res && Array.isArray(res.novelIds) && res.novelIds.length === 1);

  const novels = await ctx.dbAll('novels');
  const importedNovel = novels.find(n => n.id !== novelId);
  assert.ok(importedNovel);
  assert.equal(importedNovel.visualStyle.artStyle, '赛博霓虹胶片');
  assert.equal(importedNovel.plotBranches[0].name, '潜行路线');

  const ents = await ctx.dbBy('entities', 'novelId', importedNovel.id);
  const newFac = ents.find(e => e.kind === 'faction' && e.name === '夜巡司');
  const newLoc = ents.find(e => e.kind === 'location' && e.name === '南门哨所');
  const newChar = ents.find(e => e.kind === 'character' && e.name === '陈陌');
  assert.ok(newFac && newFac.id !== facId);
  assert.equal(newLoc.factionId, newFac.id, 'Location factionId must be remapped to cloned faction ID');
  assert.equal(newChar.factionId, newFac.id, 'Character factionId must be remapped to cloned faction ID');
  assert.notEqual(newChar.id, charId);
});

test('installDemoWorldZeroTheorem installs idempotently with canonical Leng Yiyi persona and cloneDemoWorldForRemix remaps all foreign keys', async () => {
  const env = await createPhase1Env();
  const { ctx } = env;

  const firstId = await ctx.installDemoWorldZeroTheorem({ select: true });
  const secondId = await ctx.installDemoWorldZeroTheorem({ select: true });
  assert.equal(secondId, firstId, 'Installing demo world twice without remix must return existing ID');

  const demoNovel = await ctx.dbGet('novels', firstId);
  assert.equal(demoNovel.demoKey, 'zero-theorem');
  assert.match(demoNovel.title, /冷依依/);
  assert.ok(Array.isArray(demoNovel.plotBranches) && demoNovel.plotBranches.length === 2);

  const ents = await ctx.dbBy('entities', 'novelId', firstId);
  const chars = ents.filter(e => e.kind === 'character');
  const factions = ents.filter(e => e.kind === 'faction');
  const locs = ents.filter(e => e.kind === 'location');
  const items = ents.filter(e => e.kind === 'item');
  const rules = ents.filter(e => e.kind === 'rule');
  const events = ents.filter(e => e.kind === 'event');
  assert.equal(chars.length, 4);
  assert.equal(factions.length, 3);
  assert.equal(locs.length, 5);
  assert.equal(items.length, 3);
  assert.equal(rules.length, 2);
  assert.equal(events.length, 2);
  assert.equal(ents.some(e => JSON.stringify(e).includes('bz-portrait.jpg')), false);

  const lyy = chars.find(c => c.name === '冷依依');
  assert.ok(lyy);
  for (const trait of ['18岁', '165cm', '冷银白色长直发', '浅冰蓝灰色', '交叉银色发夹', '蓝色水晶长耳坠', '白衬衫', '黑领带', '外套', '百褶裙', '短靴', '唐玖延']) {
    assert.ok(
      (lyy.appearance + lyy.description).includes(trait),
      `Canonical trait "${trait}" must be preserved on 冷依依`
    );
  }
  assert.ok(Array.isArray(lyy.gallery) && lyy.gallery.length >= 4);

  const tls = await ctx.dbBy('timeline', 'novelId', firstId);
  const outline = await ctx.dbBy('outline', 'novelId', firstId);
  const chaps = await ctx.dbBy('chapters', 'novelId', firstId);
  assert.equal(tls.length, 5);
  assert.equal(outline.length, 6);
  assert.equal(chaps.length, 3);
  assert.ok(chaps.some(c => Array.isArray(c.sceneImages) && c.sceneImages.length > 0));

  const remixId = await ctx.cloneDemoWorldForRemix();
  assert.notEqual(remixId, firstId);
  const remixNovel = await ctx.dbGet('novels', remixId);
  assert.ok(!remixNovel.demoKey, 'Cloned remix novel must clear demoKey');
  assert.equal(remixNovel.plotBranches.length, 2);

  const rEnts = await ctx.dbBy('entities', 'novelId', remixId);
  const rChars = rEnts.filter(e => e.kind === 'character');
  const rLyy = rChars.find(c => c.name === '冷依依');
  const rObs = rEnts.find(e => e.kind === 'faction' && e.name === '霜港观测院');
  const rLocIds = new Set(rEnts.filter(e => e.kind === 'location').map(l => l.id));
  const rItemIds = new Set(rEnts.filter(e => e.kind === 'item').map(it => it.id));
  assert.equal(rLyy.factionId, rObs.id, 'Remix character factionId must point to cloned faction');
  assert.ok(rLocIds.has(rLyy.locationId), 'Remix character locationId must point to cloned location');
  for (const row of rLyy.timelineLedger || []) {
    if (row.locationId) assert.ok(rLocIds.has(row.locationId), 'Remix ledger locationId must remap');
    for (const it of row.items || []) {
      if (it.itemEntityId) assert.ok(rItemIds.has(it.itemEntityId), 'Remix ledger itemEntityId must remap');
    }
  }
});

test('collectNovelVisualAssets deduplicates URLs, excludes unconfirmed entities, and gathers cover/map/portraits/scenes', async () => {
  const env = await createPhase1Env();
  const { ctx } = env;
  const novel = {
    title: '视觉集',
    coverImage: 'data:image/png;base64,COVER',
    worldMap: { backdropImage: 'data:image/png;base64,MAP' }
  };
  const entities = [
    { kind: 'character', name: '冷依依', authority: 'user_confirmed', portrait: 'assets/a.jpg', gallery: [{ label: '二号', url: 'assets/a.jpg' }, { label: '三号', url: 'assets/b.jpg' }] },
    { kind: 'character', name: '待确认幽灵', authority: 'ai_unconfirmed', status: 'candidate', portrait: 'assets/ghost.jpg' }
  ];
  const chapters = [
    { title: '第一章', sceneImages: [{ dataUrl: 'assets/scene1.jpg' }, { dataUrl: 'data:image/png;base64,COVER' }] }
  ];
  const assets = ctx.collectNovelVisualAssets(novel, entities, chapters);
  const urls = Array.from(assets.map(a => a.url));
  assert.deepEqual(urls, [
    'data:image/png;base64,COVER',
    'data:image/png;base64,MAP',
    'assets/a.jpg',
    'assets/b.jpg',
    'assets/scene1.jpg'
  ]);
});

test('aiGenerateImage passes referenceImage, falls back on HTTP 400 when image param unsupported, and redacts API keys', async () => {
  const env = await createPhase1Env();
  const { ctx } = env;
  const calls = [];
  ctx.fetch = async (_url, opts) => {
    const body = JSON.parse(opts.body);
    calls.push(body);
    if (calls.length === 1) {
      return { ok: false, status: 400, text: async () => 'unknown response_format sk-topsecret123456' };
    }
    if (calls.length === 2 && body.image) {
      return { ok: false, status: 400, text: async () => 'image parameter unsupported' };
    }
    return {
      ok: true,
      json: async () => ({ data: [{ b64_json: 'AAAA' }] })
    };
  };
  const cfg = {
    provider: 'openai-compatible',
    endpoint: 'https://example.com/v1/images/generations',
    model: 'seedream-test',
    apiKey: 'sk-topsecret123456'
  };
  const res = await ctx.aiGenerateImage({
    prompt: '银发少女站在雨夜断桥上',
    referenceImage: 'data:image/png;base64,REF'
  }, cfg);
  assert.equal(calls.length, 3);
  assert.equal(calls[0].image, 'data:image/png;base64,REF');
  assert.equal(calls[2].image, undefined);
  assert.ok(res.dataUrl.startsWith('data:image/'));

  ctx.fetch = async () => ({ ok: false, status: 500, text: async () => 'bad key sk-topsecret123456' });
  await assert.rejects(
    () => ctx.aiGenerateImage({ prompt: 'test', referenceImage: 'data:image/png;base64,REF' }, cfg),
    err => !err.message.includes('sk-topsecret123456')
  );
});

test('buildWorldShowcaseHTML renders atmospheric theme, character filmstrip, atlas backdrop, trajectory selector, and illustrated reader', async () => {
  const env = await createPhase1Env();
  const { ctx } = env;
  const demoId = await ctx.installDemoWorldZeroTheorem({ select: true });
  const novel = await ctx.dbGet('novels', demoId);
  const ents = await ctx.dbBy('entities', 'novelId', demoId);
  const chaps = await ctx.dbBy('chapters', 'novelId', demoId);
  const outline = await ctx.dbBy('outline', 'novelId', demoId);
  const tl = await ctx.dbBy('timeline', 'novelId', demoId);

  const html = ctx.buildWorldShowcaseHTML(novel, ents, chaps, outline, tl);
  assert.match(html, /class="dark"/);
  assert.match(html, /data-sc-char=/);
  assert.match(html, /data-sc-ref=/);
  assert.match(html, /id="sc-ter-btn"/);
  assert.match(html, /id="sc-traj-sel"/);
  assert.match(html, /city-map\.jpg/);
  assert.match(html, /id="sc-font-up"/);
  assert.match(html, /零号定理双人同盟确立/);
  assert.match(html, /分支 A · 天台亮牌/);
});
