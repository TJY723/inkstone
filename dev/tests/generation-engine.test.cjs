const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sourceFile = path.join(__dirname, '../../app/js/15-generation-engine.js');
const clone = x => x == null ? x : JSON.parse(JSON.stringify(x));
const plan = [{ key: 'a', title: '雨夜', summary: '主角发现旧信', status: 'pending', content: '', chapterId: null },
  { key: 'b', title: '远行', summary: '主角踏上寻人之路', status: 'pending', content: '', chapterId: null }];
function setup(generation = {}, respond = async () => '正文内容', cfg = {}) {
  const stores = { novels: new Map([[1, { id: 1, title: '作品一', genre: '悬疑', description: '已有世界设定', custom: 'keep', generation: { seed: '一封旧信', chapterCount: 2, chapterWords: 800, ...clone(generation) } }], [2, { id: 2, title: '作品二' }]]), chapters: new Map(), outline: new Map(), drafts: new Map(), entities: new Map() };
  const calls = []; let serial = 10;
  const context = vm.createContext({ console, AbortController, URL, Date, Map, Set, setTimeout, clearTimeout,
    AI: { cfg: { provider: 'openai-compatible', endpoint: 'http://localhost:8080/v1', model: 'test', ...cfg }, busy: false, abort: null },
    S: { novel: { id: 1 } }, now: () => Date.now(), uid: () => `key${++serial}`,
    wordCount: t => String(t || '').length,
    dbGet: async (s, id) => clone(stores[s].get(id)),
    dbBy: async (s, field, value) => clone([...stores[s].values()].filter(x => x[field] === value)),
    dbPut: async (s, obj) => { const id = obj.id ?? ++serial; stores[s].set(id, clone({ ...obj, id })); return id; },
    dbAdd: async (s, obj) => { const id = ++serial; stores[s].set(id, clone({ ...obj, id })); return id; },
    dbDel: async (s, id) => stores[s].delete(id),
    aiGenerate: async (req, onChunk) => { calls.push(req); return respond(req, onChunk, calls.length); }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../../app/js/02c-writing-presets.js'),'utf8'),context);
  if (fs.existsSync(sourceFile)) vm.runInContext(fs.readFileSync(sourceFile, 'utf8'), context);
  const gen = vm.runInContext('typeof GEN === "undefined" ? null : GEN', context);
  assert.ok(gen, 'Generation engine must expose GEN');
  return { gen, stores, calls, context, novel: () => stores.novels.get(1), state: () => gen.state(stores.novels.get(1)) };
}

test('save merges fresh novel fields and serializes concurrent patches', async () => {
  const h = setup();
  h.stores.novels.get(1).title = '外部修改的标题';
  await Promise.all([h.gen.save(1, { seed: '新想法' }), h.gen.save(1, { instructions: '慢节奏' })]);
  assert.equal(h.novel().title, '外部修改的标题'); assert.equal(h.novel().custom, 'keep');
  assert.equal(h.state().seed, '新想法'); assert.equal(h.state().instructions, '慢节奏');
});

test('plan accepts fenced JSON and uses edited upstream context without replacing it', async () => {
  const h = setup({ setting: '手动微调设定', outline: '手动微调大纲', instructions: '保持冷峻文风' }, async () => '```json\n' + JSON.stringify(plan.map(({ title, summary }) => ({ title, summary }))) + '\n```');
  await h.gen.run(1, 'plan');
  assert.equal(h.calls.length, 1); assert.match(h.calls[0].user, /手动微调设定/); assert.match(h.calls[0].user, /手动微调大纲/); assert.match(h.calls[0].user, /保持冷峻文风/);
  assert.equal(h.state().chapters.length, 2); assert.ok(h.state().chapters.every(x => x.key && x.status === 'pending')); assert.equal(h.stores.chapters.size, 0);
});

for (const [label, response] of [['malformed JSON', 'not json'], ['wrong count', '[{"title":"一","summary":"概要"}]'], ['empty title', '[{"title":"","summary":"一"},{"title":"二","summary":"二"}]']]) {
  test('rejects ' + label + ' without discarding the previous plan', async () => {
    const h = setup({ setting: '设定', outline: '大纲', chapters: plan }, async () => response);
    await assert.rejects(h.gen.run(1, 'chapters'));
    assert.equal(h.state().chapters[0].key, 'a'); assert.equal(h.state().status, 'error'); assert.equal(h.context.AI.busy, false);
  });
}

test('body saves one chapter and associated outline and draft per key and then skips done', async () => {
  const h = setup({ setting: '设定', outline: '大纲', chapters: plan }, async (req, chunk, n) => '正式正文' + n);
  await h.gen.run(1, 'body'); await h.gen.run(1, 'body');
  assert.equal(h.calls.length, 2); assert.equal(h.stores.chapters.size, 2); assert.equal(h.stores.outline.size, 2); assert.equal(h.stores.drafts.size, 2);
  assert.ok(h.state().chapters.every(x => x.status === 'done' && x.chapterId));
  assert.match(h.calls[1].user, /正式正文1/); assert.match(h.calls[1].user, /主角发现旧信/);
});

test('failure preserves partial draft and retry never duplicates the completed chapters', async () => {
  let fail = true;
  const h = setup({ setting: '设定', outline: '大纲', chapters: plan }, async (req, chunk, n) => {
    if (n === 2 && fail) { chunk('半章', '半章'); const e = new Error('断流'); e.partial = '半章'; throw e; }
    return '完整正文' + n;
  });
  await assert.rejects(h.gen.run(1, 'body'), /断流/);
  assert.equal(h.state().chapters[0].status, 'done'); assert.equal(h.state().chapters[1].content, '半章'); assert.equal(h.stores.chapters.size, 1);
  fail = false; await h.gen.run(1, 'body');
  assert.equal(h.calls.length, 3); assert.equal(h.stores.chapters.size, 2); assert.equal(h.stores.outline.size, 2);
  assert.ok([...h.stores.drafts.values()].some(x => x.text === '半章' && x.intent === 'generation'));
});

test('stop aborts the active request, saves partial output, and releases the shared lock', async () => {
  let entered; const ready = new Promise(r => { entered = r; });
  const h = setup({ setting: '设定', outline: '大纲', chapters: plan }, (req, chunk) => new Promise((resolve, reject) => {
    chunk('取消前的半章', '取消前的半章'); entered();
    req.signal.addEventListener('abort', () => { const e = new Error('已停止'); e.name = 'AbortError'; e.partial = '取消前的半章'; reject(e); }, { once: true });
  }));
  const task = h.gen.run(1, 'body'); await ready; h.gen.stop(); await assert.rejects(task);
  assert.equal(h.state().chapters[0].status, 'paused'); assert.equal(h.state().chapters[0].content, '取消前的半章'); assert.equal(h.context.AI.busy, false); assert.equal(h.gen.runtime.running, false);
});

test('a resumed chapter gives one output length budget for the remaining text', async () => {
  const h = setup({chapterWords:2500, setting:'设定', outline:'大纲',
    chapters:[{...plan[0],status:'paused',content:'甲'.repeat(718)}]});
  await h.gen.generateChapter(1,'a');
  assert.match(h.calls[0].user,/本次新增正文目标 1782 字/);
  assert.doesNotMatch(h.calls[0].user,/目标约 2500 字，完整写出本章/);
  assert.match(h.calls[0].user,/先补完断句/);
  assert.match(h.calls[0].user,/\n甲{718}$/);
  assert.equal(h.state().chapters[0].content,'甲'.repeat(718)+'正文内容');
});

test('switching selected novel during generation cannot change the destination', async () => {
  const h = setup({ setting: '设定', outline: '大纲', chapters: plan }, async () => { h.context.S.novel = { id: 2 }; return '固定作品正文'; });
  await h.gen.generateChapter(1, 'a');
  assert.ok([...h.stores.chapters.values()].every(x => x.novelId === 1)); assert.equal(h.stores.novels.get(2).generation, undefined);
});

test('existing formal content is protected and recovered by generationKey after interrupted persistence', async () => {
  const h = setup({ setting: '设定', outline: '大纲', chapters: plan });
  h.stores.chapters.set(99, { id: 99, novelId: 1, generationKey: 'a', title: '作者标题', content: '作者修改的正式正文', orderNum: 1 });
  await h.gen.generateChapter(1, 'a');
  assert.equal(h.calls.length, 0); assert.equal(h.stores.chapters.size, 1); assert.equal(h.stores.chapters.get(99).content, '作者修改的正式正文'); assert.equal(h.state().chapters[0].chapterId, 99);
  await assert.rejects(h.gen.run(1, 'chapters'), /另建作品/);
});

test('upstream edits mark old chapter plans stale and explicit confirmation permits body', async () => {
  const h = setup({ setting: '旧设定', outline: '大纲', chapters: plan });
  await h.gen.save(1, { setting: '新设定' }); assert.equal(h.state().stale, true);
  await assert.rejects(h.gen.run(1, 'body'), /确认/); assert.equal(h.calls.length, 0);
  await h.gen.save(1, { stale: false }); await h.gen.generateChapter(1, 'a'); assert.equal(h.stores.chapters.size, 1);
});

test('edited chapter titles and summaries synchronize only generation-owned outlines', async () => {
  const h = setup({ setting: '设定', outline: '大纲', chapters: plan });
  await h.gen.generateChapter(1, 'a');
  h.stores.outline.set(999, { id: 999, novelId: 1, title: '手工大纲', summary: '不要覆盖' });
  const rows = clone(h.state().chapters); rows[0].title = '改过的章名'; rows[0].summary = '改过的细纲';
  await h.gen.save(1, { chapters: rows });
  const owned = [...h.stores.outline.values()].find(x => x.generationKey === 'a');
  assert.equal(owned.title, '改过的章名'); assert.equal(owned.summary, '改过的细纲'); assert.equal(h.stores.outline.get(999).title, '手工大纲');
});

test('refresh presents an interrupted running task as paused without losing its stable keys', () => {
  const h = setup({ status: 'running', chapters: [{ ...plan[0], status: 'running', content: '已保存片段' }] });
  assert.equal(h.state().status, 'paused'); assert.equal(h.state().chapters[0].status, 'paused'); assert.equal(h.state().chapters[0].key, 'a');
});

test('local mock and incomplete official API configuration fail clearly without a request', async () => {
  for (const cfg of [{ provider: 'local' }, { model: '' }, { endpoint: '' }, { endpoint: 'https://api.deepseek.com/v1', apiKey: '' }]) {
    const h = setup({}, undefined, cfg); await assert.rejects(h.gen.run(1, 'setting'), /配置|接口|密钥|模型/); assert.equal(h.calls.length, 0); assert.equal(h.context.AI.busy, false);
  }
});

test('another AI task cannot be interrupted or have its busy lock released', async () => {
  const h = setup(); h.context.AI.busy = true;
  await assert.rejects(h.gen.run(1, 'setting'), /正在/); assert.equal(h.context.AI.busy, true);
});

test('all runs missing stages in order and carries each result into the next prompt', async () => {
  const outputs = ['初始设定', '全书大纲', JSON.stringify(plan), '第一章内容', '第二章内容'];
  const h = setup({}, async (req, chunk, n) => outputs[n - 1]);
  await h.gen.run(1, 'all');
  assert.equal(h.calls.length, 5); assert.match(h.calls[1].user, /初始设定/); assert.match(h.calls[2].user, /全书大纲/);
  assert.equal(h.stores.chapters.size, 2); assert.equal(h.state().status, 'idle');
});

test('single-stage generation never automatically advances to the next stage', async () => {
  const h = setup({}, async () => '仅设定'); await h.gen.run(1, 'setting');
  assert.equal(h.calls.length, 1); assert.equal(h.state().setting, '仅设定'); assert.equal(h.state().outline, '');
});

test('single chapter requires a stable key and cannot silently run the full batch', async () => {
  const h = setup({ setting: '设定', outline: '大纲', chapters: plan });
  await assert.rejects(h.gen.generateChapter(1, ''), /章节/); assert.equal(h.calls.length, 0);
});

test('corrupt duplicate plan keys are rejected before any body is saved', async () => {
  const h = setup({ setting: '设定', outline: '大纲', chapters: [plan[0], { ...plan[1], key: 'a' }] });
  await assert.rejects(h.gen.run(1, 'body'), /细纲|标识/); assert.equal(h.calls.length, 0); assert.equal(h.stores.chapters.size, 0);
});

test('retry repairs a draft missing after the formal chapter was already committed', async () => {
  const h = setup({ setting: '设定', outline: '大纲', chapters: plan });
  h.stores.chapters.set(99, { id: 99, novelId: 1, generationKey: 'a', title: '雨夜', content: '已提交正文', orderNum: 1 });
  await h.gen.generateChapter(1, 'a');
  assert.equal(h.calls.length, 0); assert.ok([...h.stores.drafts.values()].some(x => x.key === 'a' && x.text === '已提交正文'));
});

test('refresh recovery preserves its old checkpoint and continues after it', async () => {
  const h = setup({ setting: '设定', outline: '大纲', status: 'running', chapters: [{ ...plan[0], status: 'running', content: '刷新前的片段。' }] }, async () => '重试后的正文');
  await h.gen.generateChapter(1, 'a');
  assert.ok([...h.stores.drafts.values()].some(x => x.text === '刷新前的片段。'));
  assert.equal(h.state().chapters[0].content, '刷新前的片段。\n\n重试后的正文');
});

test('failed retry without new text keeps the last partial checkpoint in the plan', async () => {
  const h = setup({ setting: '设定', outline: '大纲', chapters: [{ ...plan[0], status: 'paused', content: '上次的半章' }] }, async () => { throw new Error('连接失败'); });
  await assert.rejects(h.gen.generateChapter(1, 'a'), /连接失败/);
  assert.equal(h.state().chapters[0].content, '上次的半章');
});

test('25 chapters are requested in bounded batches and never replace the old plan until all batches validate', async () => {
  let fail = true;
  const h = setup({ setting: '设定', outline: '大纲', chapterCount: 25, chapters: plan }, async (req, chunk, n) => {
    if (n === 2 && fail) throw new Error('第二批断流');
    const count = n === 1 || n === 3 ? 12 : 1;
    return JSON.stringify(Array.from({ length: count }, (_, i) => ({ title: `第${n}批${i + 1}章`, summary: '推进剧情' })));
  });
  await assert.rejects(h.gen.run(1, 'chapters'), /第二批断流/);
  assert.equal(h.state().chapters[0].key, 'a'); assert.equal(h.state().chapterProgress.rows.length, 12);
  fail = false; await h.gen.run(1, 'chapters');
  assert.equal(h.calls.length, 4); assert.equal(h.state().chapters.length, 25); assert.equal(h.state().chapterProgress, null);
  assert.match(h.calls[0].user, /1[～—-]12/); assert.match(h.calls[2].user, /13[～—-]24/); assert.match(h.calls[3].user, /25[～—-]25/);
});

test('prompts include existing entity descriptions and the current author-edited chapter outline', async () => {
  const h = setup({ setting: '设定', outline: '大纲', chapters: plan });
  h.stores.entities.set(1, { id: 1, novelId: 1, kind: 'character', name: '陆远', description: '左手有烧伤，惧怕水面倒影', detail: '暗中寻找失踪姐姐' });
  await h.gen.generateChapter(1, 'a');
  assert.match(h.calls[0].user, /陆远/); assert.match(h.calls[0].user, /左手有烧伤/); assert.match(h.calls[0].user, /主角发现旧信/);
});

test('chapter word limits match the UI range of 500 to 10000', async () => {
  for (const value of [499, 10001]) {
    const h = setup({ chapterWords: value }); await assert.rejects(h.gen.run(1, 'setting'), /500.*10000/); assert.equal(h.calls.length, 0);
  }
});
test('a long chapter generates bounded parts and saves a single joined chapter',async()=>{
 const h=setup({chapterCount:1,chapterWords:9000,chapters:[plan[0]],heroineCount:2,supportingCount:6,plotPace:'slow',villainType:'hidden',villainDescription:'温和的馆长隐藏真实目的'},async(req,chunk,n)=>{const s='正文片段'+n;chunk(s,s);return s;});
 await h.gen.run(1,'body');assert.equal(h.calls.length,3);assert.equal(h.stores.chapters.size,1);
 assert.equal([...h.stores.chapters.values()][0].content,'正文片段1\n\n正文片段2\n\n正文片段3');
 assert.match(h.calls[1].user,/正文片段1/);assert.match(h.calls[0].user,/女主.*2/);assert.match(h.calls[0].user,/配角.*6/);assert.match(h.calls[0].user,/温和的馆长/);
});

test('changing upstream content invalidates completed batches from the earlier plan attempt', async () => {
  const h = setup({ setting: '旧设定', outline: '大纲', chapterCount: 13 }, async (req, chunk, n) => {
    if (n === 2) throw new Error('断流');
    return JSON.stringify(Array.from({ length: n === 4 ? 1 : 12 }, (_, i) => ({ title: `批${n}章${i}`, summary: '内容' })));
  });
  await assert.rejects(h.gen.run(1, 'chapters'), /断流/);
  await h.gen.save(1, { setting: '作者重写的设定' });
  await h.gen.run(1, 'chapters');
  assert.match(h.calls[2].user, /1-12/); assert.match(h.calls[2].user, /作者重写的设定/);
  assert.ok(h.state().chapters[0].title.startsWith('批3'));
});

test('writing presets are included in setting, outline, plan, and body with the saved author profile', async () => {
  const h = setup({ styleId: 'romance', perspective: 'first', pace: 'slow', styleStrength: 'strong' }, async (req, chunk, n) => n === 3 ? JSON.stringify(plan) : '生成文字');
  h.context.writingGuide = (profile, purpose) => `写作指南:${profile.styleId}:${profile.perspective}:${profile.pace}:${profile.styleStrength}:${purpose}`;
  await h.gen.run(1, 'all');
  for (const [i, purpose] of ['setting', 'outline', 'chapters', 'body', 'body'].entries()) {
    assert.match(h.calls[i].system, new RegExp(`写作指南:romance:first:slow:strong:${purpose}`));
  }
});

test('changing any saved writing preset marks an existing chapter plan stale', async () => {
  for (const field of ['styleId', 'perspective', 'pace', 'styleStrength']) {
    const h = setup({ setting: '设定', outline: '大纲', chapters: plan });
    await h.gen.save(1, { [field]: 'new-choice' }); assert.equal(h.state().stale, true, field);
  }
});

test('the global AI off switch prevents API calls and releases the owned busy lock', async () => {
  const h = setup(); h.context.S.ai = { on: false };
  await assert.rejects(h.gen.run(1, 'setting'), /关闭|开启/);
  assert.equal(h.calls.length, 0); assert.equal(h.context.AI.busy, false);
});

test('stop between chapters cannot save the previous chapter as the next partial draft', async () => {
  const h = setup({ setting: '设定', outline: '大纲', chapters: plan }, async () => '第一章完整正文');
  const dbBy = h.context.dbBy; let entityReads = 0;
  h.context.dbBy = async (...args) => { if (args[0] === 'entities' && ++entityReads === 2) h.gen.stop(); return dbBy(...args); };
  await assert.rejects(h.gen.run(1, 'body'));
  assert.equal(h.calls.length, 1); assert.equal(h.state().chapters[1].content, '');
});
