/* ============================================================
   09 — 应用引导与路由
   go / renderView / loadNovelData / refreshNovelSwitch
   ============================================================ */

/* ---------- 统一 AI 动作分发 ----------
   所有视图的 [data-aichip] 胶囊都走这里，避免各视图重复绑定、漏绑定。
   策略：若当前不在目标视图，先切过去（renderView 同步执行），再触发动作。 */
async function runAt(view, fn) {
  if (S.view !== view) await go(view);
  // 等一帧，确保目标 DOM 已就绪
  await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
  return fn();
}

const AI_ACTIONS = {
  /* 写作类 */
  continue:      () => runAt('write', () => runWriteAI('continue')),
  chapterplan:   () => runAt('write', () => runWriteAI('chapterplan')),
  naming:        () => runAt('write', () => runWriteAI('naming')),

  /* 世界观类 */
  character:     () => runAt('world', () => genKind('character')),
  location:      () => runAt('world', () => genKind('location')),
  item:          () => runAt('world', () => genKind('item')),
  rule:          () => runAt('world', () => genKind('rule')),
  event:         () => runAt('world', () => genKind('event')),
  fillgap:       () => runAt('world', () => aiSeedWorld()),

  /* 结构类 */
  outline:       () => runAt('outline', () => typeof openOutlineGenDialog === 'function' ? openOutlineGenDialog(8) : genOutline()),

  /* 审校类 */
  review:        () => runAt('review', () => runReview()),
  'review-char': () => runAt('review', () => runReview('review-char')),
  'review-rule': () => runAt('review', () => runReview('review-rule')),
  'review-pace': () => runAt('review', () => runReview('review-pace')),

  /* 资料类 */
  'notes-tidy':          () => runAt('notes', () => runNotesAI('tidy')),
  'entities-from-notes': () => runAt('notes', () => runNotesAI('entities')),

  /* 提示词类 */
  'prompt-improve':   () => runAt('prompts', () => aiDraftPrompts('写作')),
  'prompt-character': () => runAt('prompts', () => aiDraftPrompts('设定')),
  'prompt-review':    () => runAt('prompts', () => aiDraftPrompts('审查')),

  /* 地图 */
  'map-flat':     () => runAt('map', () => genMap('flat')),
  'map-terrain':  () => runAt('map', () => genMap('terrain')),
  'map-abstract': () => runAt('map', () => genMap('abstract')),

  /* 时间线 */
  'timeline-extract': () => runAt('timeline', () => genTimeline()),
  'timeline-check':   () => runAt('timeline', () => checkTimeConflicts()),

  /* 关系图谱 */
  'graph-main': () => runAt('graph', () => genGraph('main')),
  'graph-full': () => runAt('graph', () => genGraph('full')),

  /* 灵感 */
  'idea-expand':      () => runAt('ideas', () => expandIdea()),
  'idea-to-outline':  () => runAt('ideas', () => ideasToOutline()),

  /* 设置类 */
  'cfg-check':   () => openAIConsole()
};

function bindAIChips(scope) {
  $$('[data-aichip]', scope || document).forEach(b => {
    if (b.dataset.chipBound === '1') return;
    b.dataset.chipBound = '1';
    b.onclick = async () => {
      if (b.disabled) return;
      b.disabled = true;
      try {
        const act = b.dataset.aichip;

        // 生成动作需要当前作品 —— 缺了就当场补一个，而不是拦住用户
        const needNovel = !['cfg-check'].includes(act);
        if (needNovel && !S.novel) {
          await quickStartNovel();
          await refreshNovelSwitch();
        }
        if (needNovel && !S.ai.on) {
          toast('AI 功能已关闭', 'warn', { label: '去开启', run: () => go('settings') });
          return;
        }

        const fn = AI_ACTIONS[act];
        if (fn) await fn();
        else toast('该动作暂未接入：' + act, 'warn');
      } catch (error) {
        toast('操作未完成：' + (error.message || error), 'err');
      } finally { b.disabled = false; }
    };
  });
}

/* ---------- 视图切换 ---------- */
function go(view, opt) {
  if (S.view === 'generation' && view !== 'generation' && typeof flowSaveForm === 'function') {
    return flowSaveForm().then(() => renderView(view, opt || {})).catch(flowShowError);
  }
  renderView(view, opt || {});
}

function renderView(view, opt) {
  const v = VIEWS[view];
  if (!v) {
    toast('模块未加载：' + view, 'warn');
    return;
  }
  render(view);                       // 建容器 + 切到该视图
  try {
    v.render(opt || {});
    if (typeof prepareResponsivePanels === 'function') prepareResponsivePanels($('#view-' + view));
  } catch (e) {
    console.error('[view:' + view + ']', e);
    const box = $('#view-' + view);
    if (box) {
      box.innerHTML = `<div class="wrap wrap-narrow">
        ${emptyBox(ICO.warn, '这个视图渲染出错了',
          `<span style="color:var(--clay)">${esc(e.message || e)}</span><br>
           其他功能不受影响，可切换到别的页面继续。`,
          `<button class="btn" onclick="location.reload()">${ICO.refresh}重新载入</button>`)}
      </div>`;
    }
  }
  bindAIChips($('#view-' + view));
  syncNav(view);
  // 离开写作页时收起选中文字的浮动工具条，否则会挂在其他页面上
  if (view !== 'write' && typeof document.querySelector === 'function') document.querySelector('#selmenu')?.classList.remove('show');
  updateCrumb(view);
  if (view !== 'write') document.body.classList.remove('zen');
  try { localStorage.setItem('yan.lastView', view); } catch (e) {}
  if (typeof document.dispatchEvent === 'function' && typeof Event === 'function') document.dispatchEvent(new Event('novel-view-change'));
}

function syncNav(view) {
  $$('.rail-btn[data-view]').forEach(b => {
    const current = b.dataset.view === view;
    b.classList.toggle('on', current);
    if (current) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  const more = $('#rail-more');
  if (more) {
    more.open = false;
    const sum = $('summary', more);
    if (sum) sum.classList.toggle('on', ['notes', 'drafts', 'ideas', 'timeline', 'settings'].includes(view));
  }
  const assistant = $('#btn-ai-global');
  if (assistant) assistant.classList.toggle('on', view === 'assistant');
}

// 作品名已显示在顶栏的作品切换器里，面包屑只放当前页面
function updateCrumb(view) {
  const v = VIEWS[view];
  setCrumb([v ? v.title : view]);
}

/* ---------- 当前作品数据重载 ---------- */
async function loadNovelData() {
  const refresh = ++_novelRefresh;
  const selection = _novelSelection;
  if (!S.novel) {
    clearNovelData();
    return;
  }
  const id = S.novel.id;
  const data = await readNovelData(id);
  const current = () => S.novel?.id === id && selection === _novelSelection && refresh === _novelRefresh;
  if (!current()) return;
  applyNovelData(data);

  await loadNovels();
  if (!current()) return;
  S.novel = S.novels.find(n => n.id === id) || S.novel;
  
  // 计算统计数据
  computeStats(id);
}

/* ---------- 顶栏作品切换 ---------- */
function shortTitle(t, n = 9) {
  t = String(t || '未命名');
  return t.length > n ? t.slice(0, n) + '…' : t;
}

async function refreshNovelSwitch() {
  const box = $('#novel-switch');
  if (!box) return;

  // 当前作品 + 下拉选择；新建与导入用图标按钮，不再挤一排作品名
  const current = S.novel ? S.novel.title : '选择作品';
  const count = S.novels.length > 1 ? `（共 ${S.novels.length} 部）` : '';
  box.innerHTML = `
      <button data-novel="__all" class="ns-current" title="当前作品：${esc(current)}${count} · 点击切换" aria-label="切换作品，当前：${esc(current)}">
        ${ICO.book}<span class="ns-title">${esc(shortTitle(current, 14))}</span>${ICO.chevron}
      </button>
      <span class="ns-sep" aria-hidden="true"></span>
      <button data-novel="__new" class="ns-icon" title="新建作品" aria-label="新建作品">${ICO.plus}</button>
      <button data-novel="__import" class="ns-icon" title="导入整本小说" aria-label="导入整本小说">${ICO.up}</button>`;
  const caret = $('svg:last-of-type', $('.ns-current', box));
  if (caret) caret.classList.add('ns-caret');

  $$('button', box).forEach(b => {
    b.onclick = async () => {
      const k = b.dataset.novel;
      if (k === '__new') return novelDialog();
      if (k === '__import') return openImportDialog();
      if (k === '__all') return novelPickerDialog();
      if (S.novel && String(S.novel.id) === k) return;
      await flushEditor();
      await selectNovel(+k);
      await refreshNovelSwitch();
      const back = ['write', 'outline', 'world', 'notes', 'review'].includes(S.view);
      renderView(back ? S.view : 'dash');
      toast('已切换到《' + S.novel.title + '》');
    };
  });
}

/* ---------- 全部作品选择器 ---------- */
function novelPickerDialog() {
  openDialog({
    title: '全部作品',
    wide: true,
    hideOk: true,
    body: `<div class="novel-grid">${S.novels.map(n => {
      const c = S.counts[n.id] || { ch: 0, wc: 0 };
      return `<div class="novel" data-pick="${n.id}">
        <h3>${esc(n.title)}</h3>
        <div class="novel-desc">${esc(n.description || '暂无简介')}</div>
        <div class="novel-meta">
          <span class="tag tag-jade">${esc(n.genre || '未分类')}</span>
          <span>${c.ch} 章 · ${fmtNum(c.wc)} 字</span>
          ${S.novel && S.novel.id === n.id ? '<span class="tag tag-gild">当前</span>' : ''}
        </div>
      </div>`;
    }).join('')}</div>
    <div class="imp-foot">
      <button class="btn" id="np-close">关闭</button>
      <button class="btn" id="np-trash">回收站</button>
      <button class="btn" id="np-demo">${ICO.spark}载入示例世界（冷依依）</button>
      ${S.novel ? '<button class="btn btn-danger" id="np-delete">删除当前作品</button>' : ''}
      <button class="btn" id="np-import">${ICO.up}导入整本小说</button>
      <button class="btn btn-primary" id="np-new">${ICO.plus}新建作品</button>
    </div>`
  });
  $$('[data-pick]').forEach(el => el.onclick = async () => {
    closeDialog();
    await flushEditor();
    const id = +el.dataset.pick;
    if (S.novel && S.novel.id === id) return;
    await selectNovel(id);
    await refreshNovelSwitch();
    renderView(S.view);
    toast('已切换到《' + S.novel.title + '》');
  });
  $('#np-close').onclick = () => closeDialog();
  $('#np-new').onclick = () => { closeDialog(); novelDialog(); };
  $('#np-import').onclick = () => { closeDialog(); openImportDialog(); };
  $('#np-trash').onclick = () => novelTrashDialog().catch(e=>toast(e.message,'err'));
  $('#np-demo')?.addEventListener('click', async () => {
    closeDialog();
    if (typeof installDemoWorldZeroTheorem === 'function') {
      await installDemoWorldZeroTheorem({ select: true });
      await refreshNovelSwitch();
      renderView('dash');
      toast('已载入内置示例世界《冷依依 · 零号定理》', 'ok');
    }
  });
  const remove = $('#np-delete');
  if (remove) remove.onclick = () => confirmTrashNovel(S.novel);
}

function confirmTrashNovel(novel) {
  if (!novel) return;
  confirmDialog('删除作品',`将《${esc(novel.title)}》移到回收站。正文、设定和对话可随作品恢复。`,
    async()=>{
      if (S.novel?.id!==novel.id) throw new Error('当前作品已切换，请重新确认。');
      if (typeof AI!=='undefined' && AI.busy || typeof AGENT!=='undefined' && AGENT.busy) throw new Error('请先停止正在运行的 AI 任务。');
      await flushEditor();
      if (S.view==='generation' && typeof flowSaveForm==='function') await flowSaveForm();
      if (S.novel?.id!==novel.id) throw new Error('当前作品已切换，请重新确认。');
      if (!await setNovelTrashed(novel.id,true)) throw new Error('作品已不存在。');
      await loadNovels();
      await selectNovel(S.novels[0]?.id);
      await refreshNovelSwitch();
      renderView('dash');
      toast('作品已移到回收站','ok');
    },'移到回收站',5000);
}

async function novelTrashDialog() {
  const rows=(await dbAll('novels')).filter(n=>n.archived&&n.trashedAt).sort((a,b)=>b.trashedAt-a.trashedAt);
  openDialog({title:'作品回收站',hideOk:true,body:rows.length?rows.map(n=>
    `<p><b data-i18n-skip>${esc(n.title)}</b> <button class="btn btn-sm" data-restore-novel="${n.id}">恢复作品</button></p>`).join(''):'<p>回收站是空的。</p>'});
  $$('#dialog [data-restore-novel]').forEach(button=>button.onclick=async()=>{
    button.disabled=true;
    try {
      if (!await setNovelTrashed(+button.dataset.restoreNovel,false)) throw new Error('作品已不存在。');
      await loadNovels();
      if (!S.novel) await selectNovel(+button.dataset.restoreNovel);
      await refreshNovelSwitch();
      renderView(S.view);
      await novelTrashDialog();
      toast('作品已恢复','ok');
    } catch (error) { button.disabled=false; toast(error.message,'err'); }
  });
}

/* ---------- 专注模式 ---------- */
function toggleZen() {
  const on = document.body.classList.toggle('zen');
  toast(on ? '已进入专注模式 · 按 Esc 或右上角按钮退出' : '已退出专注模式');
}

/* ---------- 侧边栏展开 / 收起 ----------
   用户手动选择会被记住；没选过时，窄屏（< 1100px）自动收起。
   手机宽度（≤ 760px）始终是图标栏。                          */
const NAV_KEY = 'yan.navCollapsed';

function navPref() {
  try { const v = localStorage.getItem(NAV_KEY); return v === null ? null : v === '1'; } catch (e) { return null; }
}

function navApply() {
  const w = window.innerWidth;
  const pref = navPref();
  const collapsed = w <= 760 ? true : pref === null ? w < 1100 : pref;
  document.body.classList.toggle('nav-collapsed', collapsed);
  const btn = $('#btn-nav-toggle');
  if (btn) {
    const label = collapsed ? '展开侧栏' : '收起侧栏';
    btn.title = label;
    btn.dataset.tip = label;
    btn.setAttribute('aria-label', label);
    btn.setAttribute('aria-expanded', String(!collapsed));
    const txt = $('.rail-txt', btn);
    if (txt) txt.textContent = label;
  }
}

function navToggle() {
  const next = !document.body.classList.contains('nav-collapsed');
  try { localStorage.setItem(NAV_KEY, next ? '1' : '0'); } catch (e) {}
  navApply();
}

/* ---------- 外壳绑定 ---------- */
async function navigateAfterEditorSave(view) {
  try {
    await flushEditor();
    await go(view);
  } catch (error) { showEditorSaveError(error); }
}

function bindShell() {
  $$('.rail-btn[data-view]').forEach(b => {
    b.onclick = () => {
      const more = $('#rail-more');
      if (more) more.open = false;
      navigateAfterEditorSave(b.dataset.view);
    };
  });
  if (typeof document.addEventListener === 'function') {
    document.addEventListener('click', ev => {
      const more = $('#rail-more');
      if (more && more.open && !more.contains(ev.target)) more.open = false;
    });
  }

  const quick = $('#btn-quick-ai');
  // 顶栏「AI 助手」：打开 / 收起右侧的创作智能体
  if (quick) quick.onclick = () => (typeof agentToggle === 'function' ? agentToggle() : navigateAfterEditorSave('assistant'));

  const glob = $('#btn-ai-global');
  if (glob) glob.onclick = () => navigateAfterEditorSave('assistant');

  // 侧边栏收起 / 展开
  navApply();
  const navBtn = $('#btn-nav-toggle');
  if (navBtn) navBtn.onclick = () => navToggle();
  window.addEventListener('resize', debounce(navApply, 120));

  // 专注模式的退出按钮
  const zenExit = $('#btn-zen-exit');
  if (zenExit) zenExit.onclick = () => toggleZen();

  // 界面语言：按钮显示「另一种」语言，点一下切换（页面重新载入）
  const langBtn = $('#btn-lang');
  if (langBtn && typeof I18N !== 'undefined') {
    const other = I18N.lang === 'en' ? 'zh' : 'en';
    langBtn.textContent = other === 'en' ? 'EN' : '中';
    langBtn.title = other === 'en' ? 'Switch to English' : '切换到简体中文';
    langBtn.setAttribute('aria-label', langBtn.title);
    langBtn.onclick = () => I18N.set(other);
  }

  const mask = $('#mask');
  if (mask) mask.onclick = (e) => { if (e.target === mask) closeDialog(); };
  const maskAi = $('#mask-ai');
  if (maskAi) maskAi.onclick = (e) => { if (e.target === maskAi) $('#mask-ai').classList.remove('on'); };

  // 拖文件进来就能导入，不用先找入口
  bindGlobalDrop();

  // 顶栏搜索框 → 命令面板
  bindCmdk();

  // 夜间书写模式
  themeInit();
  const th = $('#btn-theme');
  if (th) th.onclick = () => themeToggle();
}

/* ---------- 夜间书写模式 ---------- */
const THEME_KEY = 'yan.theme';

function themeApply(mode) {
  const night = mode === 'night';
  document.documentElement.dataset.theme = night ? 'night' : 'day';
  const ico = $('#ico-theme');
  if (ico) {
    // 夜间显示太阳（点击回到白天），白天显示月亮
    ico.innerHTML = night
      ? '<circle cx="12" cy="12" r="4.2"/><path d="M12 2v2.4M12 19.6V22M4.2 12H2M22 12h-2.2M5.6 5.6L4 4M20 20l-1.6-1.6M18.4 5.6L20 4M4 20l1.6-1.6"/>'
      : '<path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/>';
  }
  const btn = $('#btn-theme');
  if (btn) btn.title = night ? '回到日间模式（Ctrl+J）' : '夜间书写模式（Ctrl+J）';
}

function themeToggle() {
  const next = document.documentElement.dataset.theme === 'night' ? 'day' : 'night';
  themeApply(next);
  try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
  toast(next === 'night' ? '夜间书写模式' : '日间模式', 'ok');
}

function themeInit() {
  let mode = 'day';
  try { mode = localStorage.getItem(THEME_KEY) || 'day'; } catch (e) {}
  // 没手动选过时，跟随系统
  if (!mode || mode === 'day') {
    try {
      if (!localStorage.getItem(THEME_KEY) &&
          window.matchMedia('(prefers-color-scheme: dark)').matches) mode = 'night';
    } catch (e) {}
  }
  themeApply(mode);
}

/* ---------- 快捷键 ---------- */
function bindKeys() {
  onKey('mod+s', async () => {
    try {
      await flushEditor();
      toast('已保存', 'ok');
    } catch (error) { showEditorSaveError(error); }
  });

  // Ctrl/⌘+K 打开命令面板：任何功能、页面、章节都能搜到
  onKey('mod+k', (e) => { e.preventDefault(); openCmdk(); });

  // 夜间模式：写作时最常按的一个键
  onKey('mod+j', (e) => { e.preventDefault(); themeToggle(); });

  // Ctrl/⌘+L：带当前正文选区直达右侧创作智能体（写作中最高频的改稿捷径）
  onKey('mod+l', (e) => {
    e.preventDefault();
    if (typeof agentFocusWithSelection === 'function') {
      const ta = S.view === 'write' ? $('#w-body') : null;
      const sel = ta && ta.selectionEnd > ta.selectionStart && S.chapter
        ? { chapterId: S.chapter.id, chapterTitle: S.chapter.title, start: ta.selectionStart, end: ta.selectionEnd, text: ta.value.slice(ta.selectionStart, ta.selectionEnd) }
        : null;
      agentFocusWithSelection(sel);
    } else if (typeof agentToggle === 'function') {
      agentToggle(true);
    }
  });

  const jump = ['dash', 'quick', 'generation', 'world', 'outline', 'write', 'review'];
  jump.forEach((v, i) => onKey('mod+' + (i + 1), () => navigateAfterEditorSave(v)));

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if ($('#mask').classList.contains('on') || $('#mask-ai').classList.contains('on')) return;
    if ($('#selmenu') && $('#selmenu').classList.contains('on')) return;
    if (document.body.classList.contains('zen')) toggleZen();
  });

  window.addEventListener('beforeunload', e => {
    if (typeof hasUnsavedEditor === 'function' && hasUnsavedEditor()) {
      e.preventDefault(); e.returnValue = '';
      flushEditor().catch(console.error);
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && typeof hasUnsavedEditor === 'function' && hasUnsavedEditor()) flushEditor().catch(showEditorSaveError);
  });
}

/* ---------- 统计计算 ---------- */
function computeStats(novelId) {
  const chs = S.chapters.filter(c => c.novelId === novelId);
  if (!chs.length) {
    S.stats[novelId] = { byChapter: [], byDay: {}, wordFreq: {} };
    return;
  }
  
  // 按章节统计
  const byChapter = chs.map(c => ({
    id: c.id,
    title: c.title,
    words: wordCount(c.content || ''),
    updatedAt: c.updatedAt
  }));
  
  // 按日统计（更新热力图）
  const byDay = {};
  chs.forEach(c => {
    if (!c.updatedAt) return;
    const day = new Date(c.updatedAt).toISOString().slice(0, 10);
    const wc = wordCount(c.content || '');
    if (!byDay[day]) byDay[day] = { count: 0, words: 0 };
    byDay[day].count++;
    byDay[day].words += wc;
  });
  
  // 词频统计（简化版：提取常用词）
  const allText = chs.map(c => c.content || '').join('');
  const wordFreq = computeWordFreq(allText);
  
  S.stats[novelId] = { byChapter, byDay, wordFreq };
}

function computeWordFreq(text) {
  // 提取中文词组（2-4 字）和常见词
  const words = {};
  const stopWords = new Set(['的', '了', '是', '在', '我', '有', '和', '就', '不', '人', '都', '一', '一个', '没有', '说', '到', '他', '这', '着', '你', '地', '为', '子', '中', '大', '来', '以', '时', '要', '于', '把', '可以', '但是', '如果', '因为', '所以']);
  
  // 2-4 字词组
  for (let len = 2; len <= 4; len++) {
    for (let i = 0; i <= text.length - len; i++) {
      const w = text.slice(i, i + len);
      if (!/^[\u4e00-\u9fa5]+$/.test(w)) continue;
      if (stopWords.has(w)) continue;
      words[w] = (words[w] || 0) + 1;
    }
  }
  
  // 取前 80 个高频词
  return Object.entries(words)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 80)
    .reduce((acc, [w, c]) => { acc[w] = c; return acc; }, {});
}

/* ---------- 启动 ----------
   原则：不要用配置或引导挡住用户。打开就能写第一句话。   */
async function boot() {
  bindShell();
  bindKeys();

  try {
    await openDB();
  } catch (e) {
    document.body.innerHTML = `<div class="wrap wrap-narrow" style="padding-top:80px">
      ${emptyBox(ICO.warn, '无法打开本地数据库',
        '浏览器可能禁用了 IndexedDB（隐私模式或站点权限设置）。' +
        '请换用普通窗口或允许本页存储数据后重试。')}
    </div>`;
    return;
  }

  await aiLoadCfg();
  if (typeof imageAiLoadCfg === 'function') await imageAiLoadCfg();
  await loadPrompts();
  await loadNovels();

  if (S.novels.length) {
    let remembered;
    try { remembered=Number(localStorage.getItem('yan.activeNovel')); } catch (_) {}
    await selectNovel(S.novels.find(n=>n.id===remembered)?.id || S.novels[0].id);
  } else if (!(await dbAll('novels')).some(n=>n.trashedAt)) {
    // 首次打开时载入内置高质量示例世界《冷依依 · 零号定理》，零配置即可体验完整能力；如未加载模块则退回零配置开局。
    if (typeof installDemoWorldZeroTheorem === 'function') {
      await installDemoWorldZeroTheorem({ select: true });
    } else {
      await quickStartNovel({ prepareChapter: false });
    }
  }
  await refreshNovelSwitch();
  if (typeof agentInit === 'function') await agentInit();

  // 上次停在写作页，就还回写作页；否则去总览
  const last = localStorage.getItem('yan.lastView');
  const back = last && VIEWS[last] ? last : 'dash';
  renderView(back);

  // 直接进写作：把焦点放进正文
  if (back === 'write') setTimeout(() => { const b = $('#w-body'); if (b) b.focus(); }, 120);
}

/* 零配置开局：建一部「未命名作品」并备好第一章 */
async function quickStartNovel({prepareChapter=true}={}) {
  const n = new Date();
  const stamp = aiNewL(`${n.getMonth() + 1}月${n.getDate()}日`, n.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }));
  // 默认文字跟随写作语言：英文作品就用英文书名、简介与章节名
  await createNovel({
    title: aiNewL('未命名作品', 'Untitled novel'),
    genre: '玄幻',
    description: aiNewL(`创建于 ${stamp}。点这里可以改简介，或者让 AI 帮你写一句。`,
                        `Created ${stamp}. Click here to edit the description, or let AI write one.`)
  });
  if(prepareChapter)await createChapter({ title: aiNewL('第一章', 'Chapter 1'), content: '' });
  await loadNovelData();
}

document.addEventListener('DOMContentLoaded', boot);
