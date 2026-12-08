const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { IDBFactory } = require('fake-indexeddb');
const clone = value => value == null ? value : structuredClone(value);
const deferred = () => { let resolve; const promise = new Promise(r => resolve = r); return { promise, resolve }; };

function harness() {
  const stores = Object.fromEntries(['novels','chapters','entities','notes','outline','drafts','ideas','timeline','revisions'].map(k => [k, new Map()]));
  stores.novels.set(1, { id: 1, title: 'A', updatedAt: 1 });
  stores.novels.set(2, { id: 2, title: 'B', updatedAt: 2 });
  stores.chapters.set(10, { id: 10, novelId: 1, title: 'A章', content: '旧稿', wordCount: 2, orderNum: 1 });
  stores.chapters.set(20, { id: 20, novelId: 2, title: 'B章', content: '乙', wordCount: 1, orderNum: 1 });
  const nodes = new Map(), timers = new Map(), notices = [], keys = new Map(); let timer = 0, seq = 100;
  const find = selector => {
    if (!nodes.has(selector)) nodes.set(selector, { value: '', dataset: {}, textContent: '', innerHTML: '', className: '', querySelector: find, classList: { remove() {}, add() {}, contains() { return false; }, toggle() {} } });
    return nodes.get(selector);
  };
  const c = vm.createContext({ console, Map, Set, Date, structuredClone,
    VIEWS: {}, ICO: {}, document: { querySelector: find, querySelectorAll: () => [], addEventListener() {}, body: { classList: { remove() {} } } }, window: { addEventListener() {} },
    localStorage: { getItem() { return null; }, setItem() {} },
    setTimeout(fn) { const id = ++timer; timers.set(id, fn); return id; }, clearTimeout(id) { timers.delete(id); },
    onSelectForAI() {}, toast: (...args) => notices.push(args), onKey: (key, fn) => keys.set(key, fn),
    openDialog() {}, closeDialog() {}, confirmDialog(t, m, fn) { c.confirmAction = fn; }
  });
  const run = code => vm.runInContext(code, c);
  run(fs.readFileSync(path.join(__dirname, '../../app/js/01-store.js'), 'utf8'));
  Object.assign(c, {
    dbGet: async (k, id) => clone(stores[k].get(id)), dbAll: async k => clone([...stores[k].values()]),
    dbBy: async (k, f, value) => clone([...stores[k].values()].filter(row => row[f] === value)),
    dbPut: async (k, row, options = {}) => { const id = row.id ?? ++seq; if (options.existingOnly && !stores[k].has(id)) return false; stores[k].set(id, clone({ ...(options.merge ? stores[k].get(id) : {}), ...row, id })); return id; },
    dbAdd: async (k, row) => { const id = ++seq; stores[k].set(id, clone({ ...row, id })); return id; },
    dbDel: async (k, id) => stores[k].delete(id)
  });
  for (const file of ['05-view-write.js', '09-app.js']) run(fs.readFileSync(path.join(__dirname, '../../app/js', file), 'utf8'));
  c.renderView = () => {};
  return { c, run, stores, nodes, find, timers, notices, keys,
    async edit(text = '作者新稿') { await run('selectNovel(1)'); run('S.view="write";bindWrite(document,S.chapter)'); find('#w-body').value = text; find('#w-body').oninput(); },
    async drain() { const batch = [...timers.values()]; timers.clear(); for (const fn of batch) await fn(); }
  };
}

test('selecting a novel loads all its collections and clears them for a missing novel', async () => {
  const h = harness();
  for (const k of ['drafts', 'ideas', 'timeline']) { h.stores[k].set(11, { id: 11, novelId: 1 }); h.stores[k].set(21, { id: 21, novelId: 2 }); }
  await h.run('selectNovel(1)'); await h.run('selectNovel(2)');
  for (const k of ['drafts', 'ideas', 'timeline']) assert.equal(h.run(`S.${k}[0]?.novelId`), 2, k);
  await h.run('selectNovel(999)');
  for (const k of ['chapters', 'drafts', 'ideas', 'timeline']) assert.equal(h.run(`S.${k}.length`), 0, k);
});

test('background reload retains the editor object and Ctrl+S cannot restore the old draft', async () => {
  const h = harness(); await h.edit(); h.run('globalThis.boundChapter=S.chapter');
  await h.run('loadNovelData()');
  assert.equal(h.run('boundChapter === S.chapter'), true);
  assert.equal(h.run('S.chapter.content'), '作者新稿');
  await h.drain(); h.run('bindKeys()'); await h.keys.get('mod+s')();
  assert.equal(h.stores.chapters.get(10).content, '作者新稿');
});

test('a refresh that read before a save cannot overwrite the newly saved editor buffer', async () => {
  const h = harness(); await h.run('selectNovel(1)'); h.run('S.view="write";bindWrite(document,S.chapter)');
  const entered = deferred(), release = deferred(), read = h.c.dbBy;
  h.c.dbBy = async (...args) => { const rows = await read(...args); if (args[0] === 'chapters') { entered.resolve(); await release.promise; } return rows; };
  const refresh = h.run('loadNovelData()'); await entered.promise;
  h.c.dbBy = read;
  h.find('#w-body').value = '查询期间的新稿'; h.find('#w-body').oninput(); await h.run('flushEditor()');
  release.resolve(); await refresh;
  await h.run('flushEditor()'); assert.equal(h.stores.chapters.get(10).content, '查询期间的新稿');
});

test('silent saves update counts and touch the chapter owner after switching novels', async () => {
  const h = harness(); await h.run('selectNovel(1)'); h.run('globalThis.chapterA=S.chapter'); await h.run('selectNovel(2)');
  await h.run('chapterA.content="新增四字";saveChapter(chapterA,true)');
  assert.equal(h.run('S.counts[1]?.wc'), 4);
  assert.equal(h.stores.novels.get(2).updatedAt, 2);
  assert.ok(h.stores.novels.get(1).updatedAt > 1);
});

test('delete cancels pending autosave and a stale chapter object cannot resurrect the row', async () => {
  const h = harness(); await h.edit(); h.run('globalThis.deletedChapter=S.chapter;chapterMenu(S.chapter)');
  h.find('#cm-del').onclick(); await h.c.confirmAction(); await h.drain();
  await h.run('saveChapter(deletedChapter,true)');
  assert.equal(h.stores.chapters.has(10), false);
});

test('delete waits for an in-flight save and remains deleted after that save resolves', async () => {
  const h = harness(); await h.edit(); const entered = deferred(), release = deferred(), put = h.c.dbPut;
  h.c.dbPut = async (k, row) => { if (k === 'chapters') { entered.resolve(); await release.promise; } return put(k, row); };
  const saving = h.run('flushEditor()'); await entered.promise;
  h.run('chapterMenu(S.chapter)'); h.find('#cm-del').onclick();
  const deleting = h.c.confirmAction(); release.resolve(); await Promise.all([saving, deleting]);
  assert.equal(h.stores.chapters.has(10), false);
});

test('failed deletion retains the edited chapter as pending instead of losing its autosave', async () => {
  const h = harness(); await h.edit(); const remove = h.c.dbDel;
  h.c.dbDel = async (k, id) => { if (k === 'chapters') throw new Error('delete failed'); return remove(k, id); };
  await assert.rejects(h.run('deleteChapter(S.chapter)'), /delete failed/);
  assert.equal(h.run('hasUnsavedEditor()'), true);
  await h.run('flushEditor()'); assert.equal(h.stores.chapters.get(10).content, '作者新稿');
});

test('ordinary saves retain previous versions without duplicating unchanged saves', async () => {
  const h = harness(); await h.edit(); await h.run('flushEditor()'); await h.run('flushEditor()');
  const revs = [...h.stores.revisions.values()];
  assert.ok(revs.some(r => r.content === '旧稿'));
  assert.ok(revs.some(r => r.content === '作者新稿'));
  assert.equal(new Set(revs.map(r => r.content)).size, revs.length);
});

test('opening history waits until the current edit is saved', async () => {
  const h = harness(); await h.edit(); let shown = false;
  h.c.historyDialog = () => { shown = true; assert.ok([...h.stores.revisions.values()].some(row => row.content === '作者新稿')); };
  h.run('chapterMenu(S.chapter)'); await h.find('#cm-hist').onclick();
  assert.equal(shown, true);
});

test('failed autosave keeps the buffer retryable and never reports success', async () => {
  const h = harness(); await h.edit(); const put = h.c.dbPut;
  h.c.dbPut = async (k, row) => { if (k === 'chapters') throw new Error('disk full'); return put(k, row); };
  await assert.rejects(h.run('flushEditor()'), /disk full/);
  assert.notEqual(h.find('span').textContent.startsWith('已保存'), true);
  assert.equal(h.run('hasUnsavedEditor()'), true);
  h.c.dbPut = put; await h.run('flushEditor()'); assert.equal(h.stores.chapters.get(10).content, '作者新稿');
});

test('history retains at most forty latest snapshots, including saves in the same millisecond', async () => {
  const h = harness(); await h.run('selectNovel(1)'); h.c.now = () => 123;
  for (let i = 0; i < 45; i++) await h.run(`S.chapter.content="版本${i}";saveChapter(S.chapter,true)`);
  const versions = [...h.stores.revisions.values()];
  assert.equal(versions.length, 40);
  assert.ok(versions.some(row => row.content === '版本44'));
  assert.ok(!versions.some(row => row.content === '旧稿'));
});

test('failed collection loading leaves the old novel and all its collections together', async () => {
  const h = harness(); await h.run('selectNovel(1)'); const read = h.c.dbBy;
  h.c.dbBy = async (k, f, id) => { if (k === 'ideas' && id === 2) throw new Error('read failed'); return read(k, f, id); };
  await assert.rejects(h.run('selectNovel(2)'), /read failed/);
  assert.equal(h.run('S.novel.id'), 1); assert.equal(h.run('S.chapter.novelId'), 1);
});

test('out-of-order background refreshes for the same novel preserve the newest data', async () => {
  const h = harness(); await h.run('selectNovel(1)'); const read = h.c.dbBy, entered = deferred(), release = deferred();
  h.c.dbBy = async (...args) => { const rows = await read(...args); if (args[0] === 'notes') { entered.resolve(); await release.promise; } return rows; };
  const old = h.run('loadNovelData()'); await entered.promise; h.c.dbBy = read;
  h.stores.notes.set(99, { id: 99, novelId: 1, body: 'new note' }); await h.run('loadNovelData()');
  release.resolve(); await old; assert.equal(h.run('S.notes[0].body'), 'new note');
});

test('rapid saves remain ordered and an earlier failure does not poison the next save', async () => {
  const h = harness(); await h.run('selectNovel(1)'); const put = h.c.dbPut, entered = deferred(), release = deferred(); let first = true;
  h.c.dbPut = async (k, row) => { if (k === 'chapters' && first) { first = false; entered.resolve(); await release.promise; throw new Error('first failed'); } return put(k, row); };
  const saving = h.run('S.chapter.content="第一稿";saveChapter(S.chapter,true)'); await entered.promise;
  const second = h.run('S.chapter.content="最终稿";saveChapter(S.chapter,true)');
  release.resolve(); await assert.rejects(saving, /first failed/); await second;
  assert.equal(h.stores.chapters.get(10).content, '最终稿');
});

test('saved title and count are reflected in the chapter list and writing sidebar', async () => {
  const h = harness(); await h.edit('统计四字'); h.find('#w-title').value='新标题';h.find('#w-title').oninput();await h.run('flushEditor()');
  assert.equal(h.find('#w-aside-count').textContent, '4');
  assert.equal(h.find('[data-ch="10"] .chap-t').textContent, '新标题');
});

test('keyboard navigation waits for saving and remains in place on a failed save', async () => {
  const h = harness(), hold = deferred(); let navigated = false;
  h.c.flushEditor = () => hold.promise; h.c.go = () => { navigated = true; };
  h.run('bindKeys()'); const action = h.keys.get('mod+2')();
  assert.equal(navigated, false); hold.resolve(); await action; assert.equal(navigated, true);
  navigated = false; h.c.flushEditor = async () => { throw new Error('cannot save'); };
  await h.keys.get('mod+2')(); assert.equal(navigated, false);
});

async function realStore() {
  const c = vm.createContext({ console, indexedDB: new IDBFactory() });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../../app/js/01-store.js'), 'utf8'), c);
  await c.openDB();
  await c.dbPut('novels', { id: 1, title: 'A' });
  await c.dbPut('chapters', { id: 10, novelId: 1, title: '第一章', content: '旧稿' });
  return c;
}

test('a stale chapter editor cannot overwrite a newer body, even after retrying', async () => {
  const c = await realStore();
  const first = await c.dbGet('chapters', 10);
  const second = await c.dbGet('chapters', 10);
  c.trackEditorChapter?.(first);
  c.trackEditorChapter?.(second);
  first.content = '先保存的正文';
  second.content = '另一页的草稿';
  await c.saveChapter(first, true, new Set(['content']));
  await assert.rejects(c.saveChapter(second, true, new Set(['content'])), /其他页面/);
  await assert.rejects(c.saveChapter(second, true, new Set(['content'])), /其他页面/);
  assert.equal((await c.dbGet('chapters', 10)).content, first.content);
  assert.equal(second.content, '另一页的草稿');
  second.title = '新标题';
  await c.saveChapter(second, true, new Set(['title']));
  assert.equal((await c.dbGet('chapters', 10)).content, first.content);
  assert.equal((await c.dbGet('chapters', 10)).title, '新标题');
});

test('an editor save checks for changes again inside the write transaction', async () => {
  const c = await realStore();
  const edited = await c.dbGet('chapters', 10);
  c.trackEditorChapter(edited);
  edited.content = '过期草稿';
  const put = c.dbPut;
  c.dbPut = async (store, row, options) => {
    if (store === 'chapters') {
      await c.dbUpdateExisting(store, row.id, current => ({ ...current, content: '写入前出现的新稿' }));
    }
    return put(store, row, options);
  };
  await assert.rejects(c.saveChapter(edited, true, new Set(['content'])), /其他页面/);
  assert.equal((await c.dbGet('chapters', 10)).content, '写入前出现的新稿');
});

test('touching a novel cannot roll back generation saved while the timestamp update is in progress', async () => {
  const c = await realStore();
  const touching = c.touchNovel(1);
  await c.dbPut('novels', { id: 1, title: 'A', generation: { setting: '最新生成设定' } });
  await touching;
  assert.equal((await c.dbGet('novels', 1)).generation?.setting, '最新生成设定');
});

test('AI routing returns the completion promise and propagates action failure', async () => {
  const h = harness(); h.c.requestAnimationFrame = callback => callback();
  h.c.setTimeout = callback => { callback(); return 1; };
  const gate = deferred(); h.c.action = () => gate.promise; let done = false;
  const action = h.run('runAt("dash",action)').then(() => { done = true; });
  await Promise.resolve(); assert.equal(done, false);
  gate.resolve(); await action; assert.equal(done, true);
  h.c.action = async () => { throw new Error('action failed'); };
  await assert.rejects(h.run('runAt("dash",action)'), /action failed/);
});

test('AI chips prevent double invocation and become retryable after a failed action', async () => {
  const h = harness(); const chip = { dataset: { aichip: 'test' }, disabled: false }, gate = deferred(); let calls = 0;
  h.c.document.querySelectorAll = () => [chip];
  h.c.chipAction = async () => { calls++; await gate.promise; throw new Error('disk full'); };
  h.run('S.novel={id:1};AI_ACTIONS.test=chipAction;bindAIChips(document)');
  const first = chip.onclick(); await chip.onclick();
  assert.equal(calls, 1); assert.equal(chip.disabled, true);
  gate.resolve(); await first;
  assert.equal(chip.disabled, false); assert.ok(h.notices.some(row => /disk full/.test(row[0])));
});

test('a chapter deleted by another tab while history is saving cannot be recreated', async () => {
  const c = await realStore();
  const ch = await c.dbGet('chapters', 10); ch.content = '新稿';
  const snapshot = c.snapshot; let first = true;
  c.snapshot = async target => { if (first) { first = false; await c.dbDel('chapters', 10); } return snapshot(target); };
  await c.saveChapter(ch, true); assert.equal(await c.dbGet('chapters', 10), undefined);
});

test('full backup flushes pending text and reads all content tables in one transaction', async () => {
  const c = await realStore(); let flushed = false;
  c.flushEditor = async () => { flushed = true; await c.dbPut('chapters', { id: 10, novelId: 1, content: '未保存的新稿' }); };
  const transactions = [];
  c.observeTransaction = (names, mode) => transactions.push({ names: [...names], mode });
  vm.runInContext('globalThis.originalTransaction=_db.transaction.bind(_db);_db.transaction=(names,mode)=>{observeTransaction(names,mode);return originalTransaction(names,mode)};', c);
  const backup = await c.exportAll();
  assert.equal(flushed, true); assert.equal(backup.data.chapters[0].content, '未保存的新稿');
  const reads = transactions.filter(tx => tx.mode === 'readonly');
  assert.equal(reads.length, 1); assert.ok(reads[0].names.includes('novels') && reads[0].names.includes('chapters'));
  assert.ok(!('settings' in backup.data));
});

test('a chapter creation keeps its original novel when the selection changes during insert', async () => {
  const h = harness(); await h.run('selectNovel(1)'); const entered = deferred(), release = deferred(), add = h.c.dbAdd;
  h.c.dbAdd = async (k, row) => { if (k === 'chapters') { entered.resolve(); await release.promise; } return add(k, row); };
  const creating = h.run('createChapter({title:"新章",content:"属于甲"})'); await entered.promise;
  await h.run('selectNovel(2)'); release.resolve(); const id = await creating;
  assert.equal(h.stores.chapters.get(id).novelId, 1);
  assert.equal(h.run('S.chapter?.id'), 20);
  assert.equal(h.stores.novels.get(2).updatedAt, 2);
});

for (const method of ['dbPut', 'dbAdd', 'dbDel']) test(`${method} waits for transaction completion and rejects a late abort`, async () => {
  const h = harness();
  // Reload only the actual persistence implementation; this test drives the IDB event boundary.
  const code = fs.readFileSync(path.join(__dirname, '../../app/js/01-store.js'), 'utf8');
  h.run(code.slice(code.indexOf('function dbAdd('), code.indexOf('/* ---------- 全局状态')));
  const request = {}, tx = { objectStore: () => ({ put: () => request, add: () => request, delete: () => request }) };
  h.c.testDB = { transaction: () => tx }; h.run('_db=testDB');
  let settled = false;
  const promise = h.run(`${method}('chapters', { id:10 })`);
  promise.then(() => { settled = true; }, () => { settled = true; });
  request.result = 10; request.onsuccess(); await Promise.resolve();
  assert.equal(settled, false, 'request success is not a committed transaction');
  tx.error = new Error('transaction aborted'); tx.onabort();
  await assert.rejects(promise, /transaction aborted/);
});
