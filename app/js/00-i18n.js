/* ============================================================
   00 — 界面语言（简体中文 / English）
   ------------------------------------------------------------
   界面模板仍以中文书写；选择 English 时，本模块在渲染后把界面文字
   按词典（i18n-en.js）替换成英文：
     1. 整句精确匹配
     2. 带 {x} 占位的句式（数字、书名等动态内容）
     3. 兜底：句中已知词组逐段替换
   作品正文、设定、资料、AI 生成的内容属于作者，不翻译（见 SKIP）。
   切换语言会保存选择并重新载入页面，数据不受影响。
   ============================================================ */

const I18N = (() => {
  const KEY = 'yan.lang';
  const CJK = /[一-鿿]/;
  let lang = 'zh';
  try { lang = localStorage.getItem(KEY) === 'en' ? 'en' : 'zh'; } catch (e) {}

  const exact = new Map();
  const patterns = [];
  let subRe = null;

  /* 作者内容与模型输出：完全不翻译 */
  const SKIP = [
    'textarea', 'input', 'script', 'style', 'pre', 'code', 'svg', '[data-i18n-skip]',
    '.editor-body', '.cand-text', '.idea-text', '.draft-body', '.tl-desc', '.tl-title', '.tpl-body',
    '.ag-user', '.ag-text:not(.ag-sys)', '.ag-res-text', '.ag-res-title', '.ag-live', '.ag-questions',
    '.assistant-stream', '.flow-partial', '.ns-title', '.dash-hero h1', '.dash-hero p',
    '.novel h3', '.novel-desc', '.ent h4', '.ent p', '.chap-t', '.tag-cloud', '.imp-ent b', '.imp-ent-d',
    '.ar-original', '.map-canvas', '.outline .node-body p', '.recent-list .node-body h4', '.draft-head b',
    '.issue-body p', '#flow-text', '.flow-chapter .input', '.ws-user-text', '.ws-prompt-preview', '.qk-custom-pill-txt'
  ].join(',');
  /* 混有作者内容（章节名、作品名）的位置：只做整句 / 句式匹配，不做逐段替换 */
  const EXACT_ONLY = '.cmdk-label, .node-body h4, .ag-step-txt b, .kv, option';
  const ATTRS = ['placeholder', 'title', 'aria-label', 'data-tip', 'alt'];

  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function load(dict) {
    for (const [k, v] of Object.entries(dict || {})) {
      if (typeof v !== 'string' || !CJK.test(k)) continue;   // 允许空字符串：某些量词在英文里不需要
      if (k.includes('{x}')) {
        const parts = k.split('{x}');
        const literal = parts.join('');
        if (!CJK.test(literal)) continue;
        patterns.push({
          re: new RegExp('^' + parts.map(escRe).join('([\\s\\S]+?)') + '$'),
          anchor: parts.reduce((a, b) => (b.length > a.length ? b : a), ''),
          weight: literal.length,
          v
        });
      } else exact.set(k, v);
    }
    patterns.sort((a, b) => b.weight - a.weight);
    const keys = [...exact.keys()].filter(k => k.length >= 2).sort((a, b) => b.length - a.length);
    subRe = keys.length ? new RegExp(keys.map(escRe).join('|'), 'g') : null;
  }

  /* 中文标点 → 英文标点，整理逐段替换后的空格 */
  function tidy(s) {
    return s
      .replace(/，/g, ', ').replace(/。/g, '. ').replace(/：/g, ': ').replace(/；/g, '; ')
      .replace(/！/g, '! ').replace(/？/g, '? ').replace(/、/g, ', ')
      .replace(/（/g, ' (').replace(/）/g, ') ')
      .replace(/\s+([,.;:!?)\]])/g, '$1').replace(/([(\[])\s+/g, '$1')
      .replace(/ {2,}/g, ' ').trim();
  }

  function fill(v, caps, depth) {
    let i = 0;
    return v.replace(/\{(x|\d)\}/g, (m, g) => {
      const c = g === 'x' ? caps[i++] : caps[Number(g) - 1];
      return c == null ? '' : translate(c, depth + 1, true);
    });
  }

  function translate(input, depth = 0, allowSub = true) {
    if (lang !== 'en' || input == null) return input;
    const str = String(input);
    if (!CJK.test(str)) return str;
    const lead = str.match(/^\s*/)[0];
    const trail = str.match(/\s*$/)[0];
    // 查词时把不换行空格、连续空白视为一个空格（模板里常有 &nbsp; 和缩进）
    const core = str.trim().replace(/[  \t]+/g, ' ');
    let out = exact.get(core);
    if (out == null && depth < 3) {
      for (const p of patterns) {
        if (p.anchor && !core.includes(p.anchor)) continue;
        const m = core.match(p.re);
        if (m) { out = fill(p.v, m.slice(1), depth); break; }
      }
    }
    // 兜底的逐段替换：只有整句都能译成英文时才采用；
    // 书名号、引号里的内容（作品名、人名）可以保留中文。半中半英的结果不如原文好读。
    if (out == null && allowSub && subRe) {
      subRe.lastIndex = 0;
      const r = core.replace(subRe, k => ' ' + exact.get(k) + ' ');
      if (r !== core && !CJK.test(r.replace(/《[^》]*》|「[^」]*」|“[^”]*”|『[^』]*』/g, ''))) out = tidy(r);
    }
    return out == null ? str : lead + out + trail;
  }

  /* ---------- DOM ---------- */
  function skipped(el) { return !el || (el.closest && el.closest(SKIP)); }

  function textNode(node) {
    const el = node.parentElement;
    if (!el || skipped(el)) return;
    const v = node.nodeValue;
    if (!v || !CJK.test(v)) return;
    const next = translate(v, 0, !el.closest(EXACT_ONLY));
    if (next !== v) node.nodeValue = next;
  }

  function attrs(el) {
    if (el.closest && el.closest('[data-i18n-skip]')) return;
    for (const a of ATTRS) {
      const v = el.getAttribute && el.getAttribute(a);
      if (v && CJK.test(v)) {
        const next = translate(v);
        if (next !== v) el.setAttribute(a, next);
      }
    }
  }

  function tree(root) {
    if (!root) return;
    if (root.nodeType === 3) { textNode(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) { if (skipped(root) && root.tagName !== 'TEXTAREA' && root.tagName !== 'INPUT') return; attrs(root); }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: n => (n.nodeType === 1 && n.matches(SKIP) && !/^(TEXTAREA|INPUT)$/.test(n.tagName)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    let n;
    while ((n = walker.nextNode())) {
      if (n.nodeType === 3) textNode(n);
      else attrs(n);
    }
  }

  function start() {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    document.documentElement.dataset.lang = lang;
    if (lang !== 'en') return;
    document.title = translate(document.title);
    tree(document.body);
    new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'childList') m.addedNodes.forEach(tree);
        else if (m.type === 'characterData') textNode(m.target);
        else if (m.type === 'attributes') attrs(m.target);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    // 浏览器原生对话框
    for (const fn of ['confirm', 'alert', 'prompt']) {
      const native = window[fn].bind(window);
      window[fn] = (msg, ...rest) => native(translate(msg), ...rest);
    }
  }

  async function set(next) {
    next = next === 'en' ? 'en' : 'zh';
    if (next === lang) return;
    try {
      if (typeof flushEditor === 'function') await flushEditor();
      if (typeof S !== 'undefined' && S.view === 'generation' && typeof flowSaveForm === 'function') await flowSaveForm();
    } catch (e) {
      if (typeof showEditorSaveError === 'function') showEditorSaveError(e);
      return;
    }
    try { localStorage.setItem(KEY, next); } catch (e) {}
    location.reload();
  }

  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('DOMContentLoaded', () => {
      if (typeof I18N_EN !== 'undefined') load(I18N_EN);
      start();
    });
  }

  return {
    get lang() { return lang; },
    t: (s, opts = {}) => translate(s, 0, opts.sub !== false),
    load, set, tree, skip: SKIP,
    _setLang(v) { lang = v; }       // 仅供测试
  };
})();
