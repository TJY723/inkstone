const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const js = f => fs.readFileSync(path.join(__dirname, '../../app/js', f), 'utf8');
const CJK = /[一-鿿]/;

function setup({ ui = 'zh', pref = 'auto', novel = null, chapters = [], entities = [] } = {}) {
  const ctx = vm.createContext({ console, URL, TextDecoder, AbortController, setTimeout, clearTimeout });
  vm.runInContext(js('01-store.js') + '\n' + js('02-ai.js') + '\n' + js('02b-ai-gen.js') + '\n' + js('02g-ai-gen-en.js') + '\n' + js('03b-ai-panel.js'), ctx);
  ctx.I18N = { lang: ui, t: s => s };
  vm.runInContext(`AI.cfg.contentLang = ${JSON.stringify(pref)}; S.novel = ${JSON.stringify(novel)}; S.chapters = ${JSON.stringify(chapters)}; S.entities = ${JSON.stringify(entities)};`, ctx);
  return ctx;
}

test('language detection tells Chinese from English and abstains on tiny samples', () => {
  const ctx = setup();
  assert.equal(ctx.aiDetectLang('雨下了整夜。林昭站在窗边，看着街口那盏忽明忽暗的路灯。'), 'zh');
  assert.equal(ctx.aiDetectLang('It rained all night. Lin stood by the window watching the streetlight flicker at the corner.'), 'en');
  assert.equal(ctx.aiDetectLang('Hi'), null);
});

test('auto follows the novel text, and an empty novel follows the interface language', () => {
  const en = { id: 1, title: 'Fog City', description: 'A detective returns to a city where everyone keeps the same secret about an old fire.' };
  assert.equal(setup({ ui: 'zh', novel: en }).aiContentLang(), 'en');
  const zh = { id: 2, title: '长夜行', description: '民国十七年的北地小城，一桩没有尸体的案子。' };
  assert.equal(setup({ ui: 'en', novel: zh }).aiContentLang(), 'zh');
  assert.equal(setup({ ui: 'en', novel: { id: 3, title: 'X' } }).aiContentLang(), 'en');
  assert.equal(setup({ ui: 'zh', novel: { id: 3, title: 'X' } }).aiContentLang(), 'zh');
});

test('an explicit writing language overrides detection', () => {
  const zh = { id: 2, title: '长夜行', description: '民国十七年的北地小城，一桩没有尸体的案子。' };
  assert.equal(setup({ pref: 'en', novel: zh }).aiContentLang(), 'en');
  assert.equal(setup({ pref: 'zh', ui: 'en' }).aiContentLang(), 'zh');
  assert.equal(setup({ pref: 'en' }).aiNewL('第一章', 'Chapter 1'), 'Chapter 1');
  assert.equal(setup({ ui: 'en' }).aiNewL('第一章', 'Chapter 1'), 'Chapter 1');
});

test('book language survives switching and exports ignore another book’s legacy preference', () => {
  const zh = { id: 1, title: '长夜行', description: '民国十七年的北地小城，一桩没有尸体的案子。' };
  const ctx = setup({ pref: 'en', novel: { id: 2, title: 'Harbor', contentLang: 'en' } });
  vm.runInContext(js('12-export.js'), ctx);
  assert.equal(ctx.chHeading({title:'The Bell'}, 0), 'Chapter 1: The Bell');
  ctx.other = zh;
  vm.runInContext('S.novel = other', ctx);
  assert.equal(ctx.chHeading({title:'雨夜来客'}, 0), '第 1 章　雨夜来客');
  vm.runInContext('S.novel.contentLang = "auto"', ctx);
  assert.equal(ctx.aiContentLang(), 'zh');
});

async function captured(ctx, req) {
  vm.runInContext("AI.cfg.provider = 'openai-compatible'; AI.cfg.endpoint = 'http://x/v1'; AI.cfg.model = 'm'; globalThis.__req = null; aiRemote = async r => { globalThis.__req = r; return 'ok'; };", ctx);
  await ctx.aiGenerate(req);
  return vm.runInContext('__req', ctx);
}

test('English novels get one output-language instruction on every model request', async () => {
  const req = await captured(setup({ pref: 'en' }), { system: '你是中文小说作者。', user: '续写' });
  assert.match(req.system, /^你是中文小说作者。/);
  assert.match(req.system, /Output language: English/);
  assert.equal((req.system.match(/Output language: English/g) || []).length, 1);
});

test('Chinese novels and agent chat requests are left unchanged', async () => {
  const zh = await captured(setup({ pref: 'zh' }), { system: '你是中文小说作者。', user: '续写' });
  assert.equal(zh.system, '你是中文小说作者。');
  const chat = await captured(setup({ pref: 'en' }), { system: 'agent', user: 'hi', chat: true });
  assert.equal(chat.system, 'agent');
});

test('the offline generator writes English for English novels', () => {
  const ctx = setup({ pref: 'en' });
  for (const text of [
    ctx.genContinue({ content: 'He waited.', targetWords: 300, characters: [{ name: 'Mira' }] }),
    ctx.genLocalOutline({ count: 8 }),
    ctx.genChapterPlan({ beats: 4 }),
    ctx.genNames('Fantasy', 'chapter titles', 6, 'seed'),
    ctx.genExpand({ selection: 'The door opened. Nobody came in.' }),
    ctx.genCondense({ selection: 'Then he left. So she stayed. And then the rain stopped.' }),
    ctx.genPolish({ selection: 'It was very very cold.' })
  ]) assert.ok(text && !CJK.test(text), text);
  const ents = ctx.genEntities({ novelTitle: 'Fog City' }, 'character', 3);
  assert.equal(ents.length, 3);
  for (const e of ents) assert.ok(e.name && !CJK.test(e.name + e.description));
  assert.match(ctx.genLocalOutline({ count: 2 }), /^Part 1 · /);
  for (const i of ctx.genReview({ content: 'Short.', entities: [] })) assert.ok(!CJK.test(i.title + i.desc));
});

test('the Chinese offline generator is unchanged for Chinese novels', () => {
  const ctx = setup({ pref: 'zh' });
  assert.ok(CJK.test(ctx.genContinue({ content: '', targetWords: 300 })));
  assert.match(ctx.genLocalOutline({ count: 2 }), /^第 1 节 · /);
  for (const line of ctx.genNames('玄幻', '章节标题', 6, '种子').split('\n')) assert.match(line, /^\d+\. \S+/);
});

test('exports use English chapter headings for English novels', () => {
  const load = lang => {
    const ctx = vm.createContext({ console, aiContentLang: () => lang });
    vm.runInContext(js('12-export.js'), ctx);
    return ctx;
  };
  const en = load('en');
  assert.equal(en.chHeading({ title: 'The Long Night' }, 0), 'Chapter 1: The Long Night');
  assert.equal(en.chHeading({ title: 'Prologue' }, 0), 'Prologue');
  assert.equal(en.chHeading({ title: '' }, 4), 'Chapter 5');
  const zh = load('zh');
  assert.equal(zh.chHeading({ title: '雨夜来客' }, 0), '第 1 章　雨夜来客');
  assert.equal(zh.chHeading({ title: '第一章 雨夜来客' }, 0), '第一章 雨夜来客');
});

test('English exports count chapters with correct plurals and plain titles', () => {
  const ctx = vm.createContext({ console, aiContentLang: () => 'en', I18N_EN: { '悬疑': 'Mystery' } });
  vm.runInContext(js('12-export.js'), ctx);
  assert.equal(ctx.expCount(1, '6'), '1 chapter · 6 words');
  assert.equal(ctx.expCount(3, '900'), '3 chapters · 900 words');
  assert.equal(ctx.expGenre('悬疑'), 'Mystery');
  const zh = vm.createContext({ console, aiContentLang: () => 'zh' });
  vm.runInContext(js('12-export.js'), zh);
  assert.equal(zh.expCount(3, '900'), '共 3 章 · 900 字');
  assert.equal(zh.expGenre('悬疑'), '悬疑');
});
