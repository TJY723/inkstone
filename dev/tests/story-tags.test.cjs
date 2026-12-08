const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const js = f => fs.readFileSync(path.join(__dirname, '../../app/js', f), 'utf8');

function load() {
  const c = vm.createContext({});
  for (const f of ['02c-writing-presets.js', '02e-style-vault.js', '02f-story-tags.js']) vm.runInContext(js(f), c);
  return c;
}

test('style vault compiles all 17 genres, 8 author/platform styles and 200 rules', () => {
  const c = load(); const v = vm.runInContext('STYLE_VAULT', c);
  assert.equal(v.genres.length, 17); assert.equal(v.authors.length, 8);
  assert.equal(v.tropes.length, 100); assert.equal(v.vertical.length, 100);
  for (const g of v.genres) { assert.ok(g.prompt.length > 200, g.file); assert.ok(g.rules.length > 100, g.file); }
  assert.ok(v.purifier.length > 100); assert.ok(v.distiller.length > 500);
});

test('every genre tag points to an existing vault genre and vertical volume', () => {
  const c = load(); const v = vm.runInContext('STYLE_VAULT', c); const tags = vm.runInContext('TAG_GENRES', c);
  const cats = [...new Set(v.vertical.map(r => r.category))];
  for (const t of tags) {
    if (t.vault) assert.ok(v.genres.some(g => g.id === t.vault), t.label);
    for (const i of t.vertical || []) assert.ok(cats[i], t.label);
  }
});

test('selected tags produce genre rules, author style, trope rules and craft rules', () => {
  const c = load();
  const authors = c.authorStyleOptions(); assert.ok(authors.length >= 30);
  const tropes = vm.runInContext('TROPE_TAGS()', c); assert.equal(tropes.length, 10);
  const author = authors.find(a => a.genre === '02');
  const g = { tags: { genre: 'xianxia', subs: ['凡人流'], romance: '单女主', lead: ['苟到无敌'], tropes: [tropes[5].label], author: author.id, dialog: '对白多' } };
  const body = c.tagGuide(g, 'body');
  assert.match(body, /仙侠修真/); assert.match(body, /凡人流/); assert.match(body, /单女主/);
  assert.match(body, new RegExp(author.label)); assert.match(body, /爽法要点/); assert.match(body, /写作打磨/); assert.match(body, /对白占比/);
  const plan = c.tagGuide(g, 'plan');
  assert.doesNotMatch(plan, /写作打磨/); assert.match(plan, /单女主/);
  assert.ok(body.length < 12000);
});

test('long books get a volume plan, short books do not', () => {
  const c = load();
  assert.equal(c.volumePlan(40), '');
  assert.match(c.volumePlan(1000), /1000 章/); assert.match(c.volumePlan(1000), /17 卷/);
  assert.equal(vm.runInContext('MAX_CHAPTERS', c), 2000);
});

function engine(generation, reply) {
  const novel = { id: 1, title: '长篇', genre: '', generation: { seed: '', chapterCount: 1000, chapterWords: 2000, setting: '', outline: '', chapters: [], ...generation } };
  const stores = { novels: new Map([[1, novel]]), entities: new Map(), outline: new Map(), chapters: new Map(), drafts: new Map() };
  const calls = []; let id = 10;
  const clone = x => JSON.parse(JSON.stringify(x));
  const c = vm.createContext({ console, AbortController, URL, Date, Map, Set, setTimeout, clearTimeout,
    S: { ai: { on: true } }, AI: { cfg: { provider: 'openai-compatible', endpoint: 'http://localhost/v1', model: 'm' }, busy: false },
    now: () => Date.now(), uid: () => 'k' + (++id), wordCount: s => String(s).length,
    dbGet: async (s, k) => stores[s].has(k) ? clone(stores[s].get(k)) : undefined,
    dbBy: async (s, f, v) => [...stores[s].values()].filter(o => o[f] === v).map(clone),
    dbPut: async (s, o) => { stores[s].set(o.id, clone(o)); return o.id; },
    dbAdd: async (s, o) => { o = { ...o, id: ++id }; stores[s].set(o.id, clone(o)); return o.id; },
    aiGenerate: async (req) => { calls.push(req); return reply(req, calls.length); } });
  for (const f of ['02c-writing-presets.js', '02e-style-vault.js', '02f-story-tags.js', '15-generation-engine.js']) vm.runInContext(js(f), c);
  return { gen: vm.runInContext('GEN', c), calls, state: () => stores.novels.get(1).generation };
}

test('a 1000-chapter book can start from tags alone and carries tags into the prompt', async () => {
  const h = engine({ tags: { genre: 'xuanhuan', romance: '单女主', subs: ['血脉觉醒'] } }, () => '设定内容');
  await h.gen.run(1, 'setting');
  assert.equal(h.state().setting, '设定内容');
  assert.match(h.calls[0].user, /按开书标签自拟/); assert.match(h.calls[0].user, /分为 \d+ 卷/);
  assert.match(h.calls[0].system, /东方玄幻/); assert.match(h.calls[0].system, /单女主/);
});

test('chapter count above the maximum and missing tags plus idea are rejected', async () => {
  let h = engine({ chapterCount: 2001, tags: { genre: 'xuanhuan' } }, () => 'x');
  await assert.rejects(h.gen.run(1, 'setting'), /2000/);
  h = engine({ tags: {} }, () => 'x');
  await assert.rejects(h.gen.run(1, 'setting'), /题材|想法/);
  assert.equal(h.calls.length, 0);
});

test('long-book chapter writing sends a nearby outline window instead of the whole plan', async () => {
  const chapters = Array.from({ length: 300 }, (_, i) => ({ key: 'r' + i, title: '章' + i, summary: '情节' + i, status: 'pending', content: '', chapterId: null }));
  const h = engine({ seed: '想法', chapterCount: 300, setting: '设', outline: '纲', chapters }, () => '正文');
  await h.gen.generateChapter(1, 'r150');
  const user = h.calls[0].user;
  assert.match(user, /前后章节细纲/); assert.match(user, /章149/); assert.doesNotMatch(user, /章10：/); assert.doesNotMatch(user, /章299：/);
});

test('changing tags marks an existing plan stale', async () => {
  const h = engine({ seed: '想法', setting: '设', outline: '纲', chapters: [{ key: 'a', title: 't', summary: 's', status: 'pending' }], tags: { genre: 'xuanhuan' } }, () => 'x');
  await h.gen.save(1, { tags: { genre: 'xuanhuan' } }); assert.notEqual(h.state().stale, true);
  await h.gen.save(1, { tags: { genre: 'xianxia' } }); assert.equal(h.state().stale, true);
});
