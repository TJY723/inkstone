const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const clone = x => x == null ? x : JSON.parse(JSON.stringify(x));

function harness({ enabled = true, partial = null } = {}) {
  const records = new Map([[1, { id: 1, title: 'A', generation: { seed: '想法', chapterCount: 1, chapterWords: 800, setting: '', outline: '', chapters: [], partial } }], [2, { id: 2, title: 'B' }]]);
  const stores = { novels: records, chapters: new Map(), outline: new Map(), drafts: new Map(), entities: new Map(), notes: new Map(), ideas: new Map(), timeline: new Map() };
  let serial = 10, calls = 0;
  const nodes = new Map();
  const field = (id, value, dataset) => nodes.set(id, { value, dataset: dataset || {}, textContent: '', addEventListener() {}, focus() {}, querySelectorAll() { return []; }, querySelector(s) { return find(s); }, classList: { remove() {}, add() {} } });
  field('#flow-seed', '想法'); field('#flow-instructions', ''); field('#flow-count', '1'); field('#flow-words', '800'); field('#flow-title', 'A'); field('#flow-text', '', { stage: 'setting' });
  const find = s => { if (!nodes.has(s)) field(s, ''); return nodes.get(s); };
  const ctx = vm.createContext({ console, AbortController, URL, Date, Map, Set, setTimeout, clearTimeout,
    window: { addEventListener() {} }, document: { querySelector: find, querySelectorAll: () => [], addEventListener() {}, body: { classList: { remove() {} } } },
    VIEWS: {},
    ICO: {}, toast() {}, flushEditor: async () => {}, updateCrumb() {},
    loadNovelData: async () => {}, refreshNovelSwitch: async () => {} });
  vm.runInContext(fs.readFileSync(path.join(root, 'app/js/01-store.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'app/js/02-ai.js'), 'utf8'), ctx);
  vm.runInContext("AI.cfg={provider:'openai-compatible',endpoint:'http://localhost/v1',model:'mock',temperature:0.85}",ctx);
  Object.assign(ctx, {
    dbGet: async (s, id) => clone(stores[s]?.get(id)), dbAll: async s => clone([...stores[s].values()]),
    dbBy: async (s, f, v) => clone([...stores[s].values()].filter(o => o[f] === v)),
    dbPut: async (s, o) => { stores[s].set(o.id, clone(o)); return o.id; },
    dbAdd: async (s, o) => { o = { ...o, id: ++serial }; stores[s].set(o.id, clone(o)); return o.id; },
    dbAddUnique: async (s, o, key) => {
      const existing = [...stores[s].values()].find(row => row.novelId === o.novelId && row[key] === o[key]);
      if (existing) return existing.id;
      o = { ...o, id: ++serial }; stores[s].set(o.id, clone(o)); return o.id;
    },
    aiGenerate: async () => { calls++; if (calls === 1) return '新设定'; if (calls === 2) return '新大纲'; if (calls === 3) return '[{"title":"一","summary":"摘要"}]'; vm.runInContext('S.novel=S.novels.find(n=>n.id===2);S.view="dash"', ctx); return '新正文'; }
  });
  vm.runInContext('S.novels=' + JSON.stringify([...records.values()]) + ';S.novel=S.novels[0];S.view="generation";S.ai.on=' + enabled, ctx);
  for (const file of ['15-generation-engine.js', '16-view-generation.js']) vm.runInContext(fs.readFileSync(path.join(root, 'app/js', file), 'utf8'), ctx);
  return { ctx, records, nodes, find, calls: () => calls };
}

test('returning to a background-generated novel reads fresh plan before form saves', async () => {
  const h = harness();
  await vm.runInContext('flowRun("all")', h.ctx);
  assert.equal(h.records.get(1).generation.setting, '新设定');
  await vm.runInContext('selectNovel(1)', h.ctx);
  assert.equal(vm.runInContext('S.novel.generation.setting', h.ctx), '新设定');
});

test('global AI disabled blocks flow requests', async () => {
  const h = harness({ enabled: false });
  await vm.runInContext('flowRun("setting")', h.ctx);
  assert.equal(h.calls(), 0);
});

test('an interrupted setting candidate remains visible after reopening flow', () => {
  const h = harness({ partial: { stage: 'setting', text: '停止前的设定候选' } });
  vm.runInContext('VIEWS.generation.render()', h.ctx);
  assert.ok(h.find('#view-generation').innerHTML.includes('停止前的设定候选'));
});

test('creating a novel from flow cannot save the previous form into the new novel', async () => {
  const h = harness();
  vm.runInContext(fs.readFileSync(path.join(root, 'app/js/09-app.js'), 'utf8'), h.ctx);
  vm.runInContext('function render(v){S.view=v;} function setCrumb(){};VIEWS.dash={title:"总览",render(){}};', h.ctx);
  h.ctx.localStorage = { setItem() {} };
  vm.runInContext('VIEWS.generation.render()', h.ctx);
  const id = await vm.runInContext('createNovel({title:"新作品B",genre:"悬疑"})', h.ctx);
  await vm.runInContext('go("dash")', h.ctx);
  assert.equal(h.records.get(id).title, '新作品B');
  assert.ok(!h.records.get(id).generation?.seed, 'previous novel seed must not be copied into the new novel');
});

test('streaming progress keeps the stop control stable and its stopping state visible', () => {
  const h = harness();
  const progress = h.find('#flow-progress');
  let replacements = 0;
  Object.defineProperty(progress, 'innerHTML', {set() { replacements++; }});
  vm.runInContext('GEN.runtime.running=true;GEN.runtime.novelId=1;GEN.runtime.stage="body";flowUpdateProgress()', h.ctx);
  const stop = h.find('#flow-stop'), handler = stop.onclick;
  stop.onclick();
  vm.runInContext('flowUpdateProgress();flowUpdateProgress()', h.ctx);
  assert.equal(replacements, 1, 'stream chunks must not detach the button between mouse down and up');
  assert.equal(stop.onclick, handler);
  assert.equal(stop.disabled, true);
  assert.equal(stop.textContent, '正在停止…');
});

test('streaming queue reports completed chapter counts from live engine state',()=>{
 const h=harness();
 vm.runInContext('GEN.runtime.running=true;GEN.runtime.novelId=1;GEN.runtime.stage="body";GEN.runtime.planRows=[{key:"a",status:"done"},{key:"b",status:"running"}];flowUpdateProgress()',h.ctx);
 assert.equal(h.find('#flow-completed-count').textContent,'1 / 2 章初稿已完成');
});

