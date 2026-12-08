const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function setup({ save = async () => ({}), compose = async id => ({ novelId: id, draftId: 20, kind: 'item', title: '新候选', text: '新内容', status: 'ready' }), history } = {}) {
  const nodes = new Map(), saves = [], requests = [], messages = [];
  function makeNode(id) {
    const node = { id, value: '', hidden: false, disabled: false, textContent: '', children: new Set(),
      addEventListener() {}, focus() {}, querySelector(s) { return nodes.get(s); }, querySelectorAll() { return []; } };
    const remove = child => { for (const nested of child.children) remove(nested); nodes.delete('#' + child.id); };
    Object.defineProperty(node, 'innerHTML', {
      get() { return this.html || ''; },
      set(html) {
        for (const child of this.children) remove(child);
        this.children.clear(); this.html = html;
        for (const match of html.matchAll(/<[^>]+\bid="([^"]+)"[^>]*>/g)) {
          const child = makeNode(match[1]); child.hidden = /\bhidden\b/.test(match[0]); child.disabled = /\bdisabled\b/.test(match[0]);
          child.value = match[0].match(/\bvalue="([^"]*)"/)?.[1] || '';
          this.children.add(child); nodes.set('#' + child.id, child);
        }
      }
    });
    return node;
  }
  nodes.set('#view-assistant', makeNode('view-assistant'));
  const ctx = vm.createContext({ console, VIEWS: {}, ICO: {}, esc: String, emptyBox: () => '',
    S: { novel: { id: 1, title: 'A' }, view: 'assistant' }, AI: { busy: false },
    $: s => nodes.get(s), $$: () => [], window: { addEventListener() {} }, document: { addEventListener() {} },
    toast: (...args) => messages.push(args),
    GEN: { runtime: { running: false }, save: async (id, patch) => { saves.push({ id, patch }); return save(id, patch); } },
    dbBy: async (store, field, id) => history ? history(id) : [],
    COLLAB: { kinds: ['item'], labels: { item: '物品' }, runtime: { running: false }, composePreview: String,
      compose: async (id, input) => { requests.push({ id, input }); return compose(id, input); } }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/18-view-assistant.js'), 'utf8'), ctx);
  const render = () => {
    vm.runInContext('VIEWS.assistant.render()', ctx);
    nodes.get('#as-instruction').value = '设计本次的新物品'; nodes.get('#as-type').value = 'item';
    nodes.get('#as-length').value = 'full'; nodes.get('#as-words').value = '800';
  };
  render();
  return { ctx, nodes, saves, requests, messages, render, run: () => nodes.get('#as-generate').onclick(), pending: () => vm.runInContext('_assistantPendingId', ctx) };
}

test('double generation during configuration saving starts only one request', async () => {
  const held = deferred(), h = setup({ save: () => held.promise });
  const first = h.run(), second = h.run();
  assert.equal(h.pending(), 1); assert.equal(h.nodes.get('#as-generate').disabled, true);
  assert.equal(h.saves.length, 1); assert.equal(h.requests.length, 0);
  held.resolve({}); await Promise.all([first, second]);
  assert.equal(h.requests.length, 1); assert.equal(h.pending(), null); assert.equal(h.nodes.get('#as-generate').disabled, false);
});

test('late automatic history cannot refill the previous candidate during pending save', async () => {
  const save = deferred(), history = deferred();
  const h = setup({ save: () => save.promise, history: () => history.promise });
  h.ctx.oldCandidate = { novelId: 1, draftId: 4, kind: 'item', title: '旧候选', text: '旧内容', status: 'ready' };
  vm.runInContext('assistantShow(oldCandidate)', h.ctx);
  assert.ok(h.nodes.has('#as-adopt'));
  const task = h.run();
  history.resolve([{ id: 4, novelId: 1, intent: 'compose', title: '旧候选', text: '旧内容', payload: h.ctx.oldCandidate }]);
  await vm.runInContext('assistantHistory(1,_assistantRender,true)', h.ctx);
  assert.match(h.nodes.get('#as-history').innerHTML, /旧候选/);
  assert.equal(h.nodes.has('#as-adopt'), false);
  assert.match(h.nodes.get('#as-result').innerHTML, /准备本次创作/);
  save.resolve({}); await task;
  assert.equal(h.nodes.get('#as-result-title').value, '新候选');
});

for (const phase of ['save', 'compose']) {
  test(`${phase} failure releases pending and enables a retry`, async () => {
    let fail = true;
    const h = setup({
      save: async () => { if (phase === 'save' && fail) throw new Error('保存失败'); return {}; },
      compose: async id => { if (phase === 'compose' && fail) throw new Error('生成失败'); return { novelId: id, draftId: 30, kind: 'item', title: '重试候选', text: '重试内容', status: 'ready' }; }
    });
    await h.run();
    assert.equal(h.pending(), null); assert.equal(h.nodes.get('#as-generate').disabled, false);
    assert.match(h.nodes.get('#as-error').textContent, /失败/);
    fail = false; await h.run();
    assert.equal(h.nodes.get('#as-result-title').value, '重试候选'); assert.equal(h.pending(), null);
  });
}

test('switching novels while configuration is pending keeps the request and result on its captured novel', async () => {
  const held = deferred(), h = setup({ save: () => held.promise });
  const task = h.run();
  h.ctx.S.novel = { id: 2, title: 'B' }; h.render();
  const otherResult = h.nodes.get('#as-result');
  assert.equal(h.nodes.get('#as-generate').disabled, true);
  held.resolve({}); await task;
  assert.equal(h.saves[0].id, 1); assert.equal(h.requests[0].id, 1);
  assert.equal(h.ctx.S.novel.id, 2); assert.equal(h.nodes.get('#as-result'), otherResult);
  assert.equal(h.nodes.has('#as-result-title'), false);
  assert.equal(h.pending(), null); assert.equal(h.nodes.get('#as-generate').disabled, false);
});
