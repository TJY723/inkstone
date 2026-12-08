const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
function testHarness(file) {
  const testPath = path.join(root, 'tests', file);
  const context = { require: id => id === 'node:test' ? { test() {} } : require(id), __dirname: path.dirname(testPath), structuredClone, console, AbortController, URL, setTimeout, clearTimeout, Date };
  if (file === 'generation-engine.test.cjs') context.require = id => id === 'node:test' ? () => {} : require(id);
  vm.runInNewContext(fs.readFileSync(testPath, 'utf8') + '\n;globalThis.reviewSetup=setup;', context);
  return context.reviewSetup;
}

test('two simultaneous adoptions of the same candidate create only one object', async () => {
  const {createPhase1Env}=require('./helpers/phase1-env.cjs');const {ctx}=await createPhase1Env();
  const id=await ctx.createNovel({title:'One book'});ctx.aiGenerate=async()=>'{"kind":"item","title":"听雨匣","text":"读取雨声"}';
  const candidate = await ctx.COLLAB.compose(id, { instruction: '设计物品' });
  const receipts = await Promise.all([ctx.COLLAB.adopt(candidate), ctx.COLLAB.adopt(candidate)]);
  assert.equal((await ctx.dbBy('entities','novelId',id)).length, 1);
  assert.equal(receipts[0].id, receipts[1].id);
});

test('two tabs adopting the same saved candidate create only one object', async () => {
  const {createPhase1Env}=require('./helpers/phase1-env.cjs');const {IDBFactory}=require('fake-indexeddb'),indexedDB=new IDBFactory();
  const a=(await createPhase1Env({indexedDB})).ctx,b=(await createPhase1Env({indexedDB})).ctx;
  const id=await a.createNovel({title:'Two tabs'});a.aiGenerate=async()=>'{"kind":"item","title":"听雨匣","text":"读取雨声"}';
  const candidate = await a.COLLAB.compose(id, { instruction: '设计物品' });
  const receipts=await Promise.all([a.COLLAB.adopt(candidate), b.COLLAB.adopt(candidate)]);
  assert.equal((await a.dbBy('entities','novelId',id)).length,1);assert.equal(receipts[0].id,receipts[1].id);
});

test('long chapter final segment checkpoint persists before waiting for the following response', async () => {
  const setup = testHarness('generation-engine.test.cjs');
  let entered;
  const ready = new Promise(resolve => { entered = resolve; });
  const h = setup({ chapterCount: 1, chapterWords: 6000, chapters: [{ key: 'a', title: '章名', summary: '情节', status: 'pending' }] }, async (req, chunk, number) => {
    if (number === 1) { chunk('开头', '开头'); return '完整的第一段正文'; }
    return new Promise((resolve, reject) => {
      req.signal.addEventListener('abort', () => { const error = new Error('停止'); error.name = 'AbortError'; reject(error); }, { once: true });
      entered();
    });
  });
  const task = h.gen.generateChapter(1, 'a');
  await ready;
  const checkpoint = h.state().chapters[0].content;
  h.gen.stop();
  await assert.rejects(task);
  assert.equal(checkpoint.trim(), '完整的第一段正文');
});

test('reopening assistant during an active request keeps stop available', async () => {
  const setup = testHarness('ai-collaboration.test.cjs');
  const h = setup();
  const nodes = new Map();
  const element = () => {
    const node = { value: '', hidden: false, disabled: false, addEventListener() {}, querySelectorAll() { return []; }, querySelector(s) { return nodes.get(s); } };
    Object.defineProperty(node, 'innerHTML', { set(html) { this.html = html; for (const match of html.matchAll(/<[^>]+\bid="([^"]+)"[^>]*>/g)) { const child = element(); child.hidden = /\bhidden\b/.test(match[0]); child.disabled = /\bdisabled\b/.test(match[0]); nodes.set('#' + match[1], child); } }, get() { return this.html || ''; } });
    return node;
  };
  nodes.set('#view-assistant', element());
  Object.assign(h.c, { VIEWS: {}, ICO: {}, emptyBox() { return ''; }, esc: String,
    $: s => nodes.get(s), $$: () => [], window: { addEventListener() {} }, document: { addEventListener() {} },
    GEN: { save() {} }, assistantError() {} });
  h.c.S.view = 'assistant'; h.c.S.novel = structuredClone(h.stores.novels.get(1));
  h.ai.runtime.running = true; h.ai.runtime.novelId = 1;
  vm.runInContext(fs.readFileSync(path.join(root, '../app/js/18-view-assistant.js'), 'utf8'), h.c);
  vm.runInContext('VIEWS.assistant.render()', h.c);
  await Promise.resolve();
  assert.equal(nodes.get('#as-stop').hidden, false);
  assert.equal(nodes.get('#as-generate').disabled, true);
});


