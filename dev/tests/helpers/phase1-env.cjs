const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const { IDBFactory } = require('fake-indexeddb');

const readJs = name => fs.readFileSync(path.join(__dirname, '../../../app/js', name), 'utf8');
const clone = v => v == null ? v : JSON.parse(JSON.stringify(v));

async function createPhase1Env({indexedDB = new IDBFactory()} = {}) {
  const notices = [];
  const timers = new Map();
  const keys = new Map();
  const nodes = new Map();
  let timerSeq = 0;

  const find = selector => {
    if (!nodes.has(selector)) {
      nodes.set(selector, {
        value: '',
        dataset: {},
        textContent: '',
        innerHTML: '',
        className: '',
        querySelector: find,
        querySelectorAll: () => [],
        classList: { remove() {}, add() {}, contains() { return false; }, toggle() {} }
      });
    }
    return nodes.get(selector);
  };

  const ctx = vm.createContext({
    console,
    indexedDB,
    crypto: webcrypto,
    TextEncoder,
    TextDecoder,
    Uint8Array,
    DataView,
    btoa,
    atob,
    Blob,
    AbortController,
    URL,
    Date,
    Map,
    Set,
    Array,
    Object,
    Number,
    String,
    Boolean,
    RegExp,
    JSON,
    Math,
    Promise,
    Error,
    structuredClone,
    VIEWS: {},
    ICO: {},
    AI: { cfg: { provider: 'openai-compatible', endpoint: 'http://localhost:8080/v1', model: 'test-model' }, busy: false, abort: null },
    document: {
      querySelector: find,
      querySelectorAll: () => [],
      addEventListener() {},
      body: { classList: { remove() {} }, appendChild() {}, contains() { return false; } }
    },
    window: { addEventListener() {}, confirm: () => true },
    localStorage: { getItem: () => null, setItem() {} },
    setTimeout(fn) { const id = ++timerSeq; timers.set(id, fn); return id; },
    clearTimeout(id) { timers.delete(id); },
    toast: (...args) => notices.push(args),
    onKey: (k, fn) => keys.set(k, fn),
    onSelectForAI() {},
    openDialog() {},
    closeDialog() {},
    confirmDialog() {},
    refreshNovelSwitch: async () => {},
    renderView() {},
    kindLabel: k => ({ character: '人物', faction: '势力', location: '地点', item: '物品', rule: '规则', event: '事件' }[k] || k),
    genReview: ({ entities }) => entities.map(e => ({ level: 'info', title: e.name, desc: e.description || '' })),
    genContinue: () => '本地续写',
    aiGenerate: async () => 'AI生成内容'
  });

  for (const file of [
    '01-store.js',
    '02c-writing-presets.js',
    '02h-story-kits.js',
    '02i-image-gen.js',
    '02j-world-ledger.js',
    '02k-demo-world.js',
    '03b-ai-panel.js',
    '05-view-write.js',
    '06-view-world.js',
    '06b-world-studio.js',
    '07-view-plan.js',
    '08-view-misc.js',
    '09-app.js',
    '10-import.js',
    '12b-zip.js',
    '12-export.js',
    '12c-world-export.js',
    '15-generation-engine.js',
    '17-ai-collaboration.js',
    '20-agent-tools.js',
    '21-agent.js'
  ]) {
    vm.runInContext(readJs(file), ctx);
  }
  vm.runInContext('globalThis.S = S; globalThis.GEN = GEN; globalThis.COLLAB = COLLAB; globalThis.AGENT = AGENT;', ctx);
  ctx.renderView = () => {};
  ctx.refreshNovelSwitch = async () => {};
  await ctx.openDB();

  return {
    ctx,
    notices,
    timers,
    keys,
    nodes,
    find,
    run: code => vm.runInContext(code, ctx),
    async drainTimers() {
      const pending = [...timers.values()];
      timers.clear();
      for (const fn of pending) await fn();
    }
  };
}


module.exports={createPhase1Env};
