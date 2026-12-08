const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.join(__dirname, '../..');
const js = f => fs.readFileSync(path.join(root, 'app/js', f), 'utf8');
const ctx = vm.createContext({ console });
vm.runInContext(js('00-i18n.js') + '\n' + js('i18n-en.js') + '\nI18N.load(I18N_EN);', ctx);
const I18N = vm.runInContext('I18N', ctx);
const t = s => { I18N._setLang('en'); return I18N.t(s); };

test('Chinese mode leaves text untouched', () => {
  I18N._setLang('zh');
  assert.equal(I18N.t('总览'), '总览');
});

test('exact interface strings are translated', () => {
  assert.equal(t('总览'), 'Overview');
  assert.equal(t('  保存 AI 设置 '), '  Save AI settings ');
  assert.equal(t('创作智能体'), 'Writing agent');
});

test('dynamic sentences with numbers and titles use patterns', () => {
  assert.equal(t('约 3 章篇幅'), '≈ 3 chapters long');
  assert.equal(t('有 2 章尚未定稿，可以继续推进。'), '2 chapters are not final yet; keep going.');
  assert.equal(t('已切换到《雾城》'), 'Switched to “雾城”');
  assert.equal(t('5 分钟前'), '5 min ago');
  assert.equal(t('确认并执行 3 步'), 'Confirm & run 3 steps');
});

test('non-breaking spaces from templates do not prevent a match', () => {
  assert.equal(t('砚 · Novel Studio  |  本地优先的小说创作工作台  |  数据存储于浏览器 IndexedDB'),
    'Yan · Novel Studio | a local-first novel workspace | data stored in browser IndexedDB');
});

test('fallback never produces half-translated text', () => {
  // 「重生」有译文，但整句还剩中文 → 保持原样
  assert.equal(t('主角重生了吗'), '主角重生了吗');
  // 全部可译 → 采用
  assert.equal(t('总览、设置'), 'Overview, Settings');
});

test('user content is skipped by the DOM translator', () => {
  for (const sel of ['.editor-body', '.ag-user', '.ent p', '.chap-t', 'textarea', '.ns-title']) {
    assert.ok(I18N.skip.includes(sel), sel);
  }
});

test('every sidebar label and top-bar control in index.html has a translation', () => {
  const html = fs.readFileSync(path.join(root, 'app/index.html'), 'utf8');
  const labels = [...html.matchAll(/<span class="rail-txt">([^<]+)<\/span>|<div class="rail-label">([^<]+)<\/div>|(?:title|aria-label|placeholder)="([^"]*[一-鿿][^"]*)"/g)]
    .map(m => m[1] || m[2] || m[3]).filter(s => /[一-鿿]/.test(s) && !/Switch language/.test(s));
  assert.ok(labels.length > 20);
  for (const s of labels) assert.ok(!/[一-鿿]/.test(t(s)), 'untranslated: ' + s);
});

test('dictionary placeholders are consistent', () => {
  for (const [k, v] of Object.entries(vm.runInContext('I18N_EN', ctx))) {
    const n = (k.match(/\{x\}/g) || []).length;
    const m = (v.match(/\{(?:x|\d)\}/g) || []).length;
    if (n) assert.ok(m <= n && (m > 0 || v === ''), `placeholder mismatch: ${k} → ${v}`);
    assert.ok(!/[一-鿿]/.test(v.replace(/《[^》]*》|「[^」]*」|“[^”]*”/g, '')), 'Chinese left in value: ' + k);
  }
});
