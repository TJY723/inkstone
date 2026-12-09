/* ============================================================
   14 — 命令面板（Ctrl/⌘ + K）
   输入即搜：功能、视图、章节、作品、AI 动作，回车直达。
   目的：任何操作都不用先想"这功能在哪个页面"。
   ============================================================ */

let _cmdkItems = [];    // 当前结果
let _cmdkSel = 0;       // 选中下标

/* ---------- 可执行的命令清单 ---------- */
function cmdkCommands() {
  const cmds = [
    { label: '新建作品',            hint: '创建一部新小说',        ico: ICO.plus,  run: () => novelDialog() },
    { label: '导入整本小说',        hint: '粘贴或拖入 txt/md',     ico: ICO.up,    run: () => openImportDialog() },
    { label: '导出作品',            hint: 'TXT / EPUB / Word',     ico: ICO.dl,    run: () => openExportDialog() },
    { label: '新建章节',            hint: '在当前作品末尾加一章',   ico: ICO.plus,  run: () => chapterDialog() },
    { label: '快速记录灵感',        hint: '随手记下零碎想法',       ico: ICO.wand,  run: () => ideaDialog() },
    { label: '打开创作智能体',      hint: '说需求，列步骤，审阅后采纳', ico: ICO.spark, run: () => agentToggle(true) },
    { label: '导入接口配置',        hint: 'JSON / .env / cURL / SDK',  ico: ICO.up,    run: () => aiImportDialog() },
    { label: '打开 AI 控制台',      hint: '用一句话描述需求',       ico: ICO.spark, run: () => openAIConsole() },
    { label: '让 AI 接着写',        hint: '续写当前章节',           ico: ICO.spark, run: () => { go('write', { ai: 'continue' }); } },
    { label: '让 AI 生成本章细纲',   hint: '先规划再动笔',           ico: ICO.spark, run: () => { if (S.view !== 'write') go('write'); setTimeout(() => runWriteAI('chapterplan'), 60); } },
    { label: '让 AI 补全世界观',     hint: '生成人物、地点、规则',   ico: ICO.spark, run: () => { if (S.view !== 'world') go('world'); setTimeout(() => aiSeedWorld(), 60); } },
    { label: '生成故事大纲',        hint: '按节排出全书结构',       ico: ICO.flow,  run: () => { if (S.view !== 'outline') go('outline'); setTimeout(() => (typeof openOutlineGenDialog === 'function' ? openOutlineGenDialog(8) : genOutline()), 60); } },
    { label: 'AI 审校',             hint: '找出设定与文风问题',     ico: ICO.warn,  run: () => { if (S.view !== 'review') go('review'); setTimeout(() => runReview(), 60); } },
    { label: '生成世界地图',        hint: '打开世界舆图工作室',     ico: ICO.pin,     run: () => go('world', { tab: 'map' }) },
    { label: '打开势力格局',        hint: '管理势力分布、成员与外交图', ico: ICO.shield, run: () => go('world', { tab: 'factions' }) },
    { label: '打开角色专属档案',     hint: '立绘、数值雷达与时间段状态', ico: ICO.user,   run: () => go('world', { tab: 'characters' }) },
    { label: '打开能力与特殊设定图',  hint: '阶位对照表与关系图',     ico: ICO.scale,   run: () => go('world', { tab: 'abilities' }) },
    { label: '打开物品流转台账',     hint: '物品归属链与冲突校验',   ico: ICO.box,     run: () => go('world', { tab: 'items' }) },
    { label: '打开交互式剧情树',     hint: '查看主线脉络与探索平行分支', ico: ICO.branch, run: () => go('outline', { mode: 'tree' }) },
    { label: '配置视觉风格圣经',     hint: '统一封面、立绘、场景画风基调', ico: ICO.palette, run: () => { if (S.novel && typeof openVisualStyleBibleDialog === 'function') openVisualStyleBibleDialog(S.novel, () => renderView(S.view)); else go('dash'); } },
    { label: '导出独立 HTML 世界展示站', hint: '世界展示站 / 设定集 / 酒馆角色卡 V2', ico: ICO.globe, run: () => { if (S.novel && typeof exportWorldShowcaseSite === 'function') exportWorldShowcaseSite(S.novel, S.entities, S.chapters, S.outline); else openExportDialog(); } },
    { label: '导出酒馆角色卡 V2',    hint: 'SillyTavern PNG / JSON 角色卡导出', ico: ICO.card, run: () => openExportDialog() },
    { label: '生成这一幕的画面',     hint: 'AI 生图呈现当前章节剧照', ico: ICO.spark,   run: () => { if (S.chapter && typeof openSceneVisualizerDialog === 'function') openSceneVisualizerDialog(S.chapter); else go('write'); } },
    { label: '生成人物关系图',       hint: '梳理人物之间的连线',     ico: ICO.flow,  run: () => go('world', { tab: 'graph' }) },
    { label: '从正文提取时间线',     hint: '自动找出时间节点',       ico: ICO.clock, run: () => { go('timeline'); setTimeout(() => genTimeline(), 60); } },
    { label: 'AI 设置',             hint: '配置模型与服务商',       ico: ICO.wand,  run: () => go('settings') },
    { label: '专注模式',            hint: '隐藏一切无关元素',       ico: ICO.zen,   run: () => toggleZen() }
  ];
  return cmds;
}

/* toggleZen() 定义在 09-app.js，这里不再重复声明 */

/* ---------- 汇总所有可搜项 ---------- */
function cmdkAll() {
  const out = [];

  // 视图
  Object.keys(VIEWS).forEach(k => {
    const v = VIEWS[k];
    if (!v || !v.title) return;
    // 复用侧边栏里同一个图标，用户在两处看到的是同一个东西
    const navIco = document.querySelector(k === 'assistant' ? '#btn-ai-global svg' : `.rail-btn[data-view="${k}"] svg`);
    out.push({
      group: '页面', label: v.title, hint: S.view === k ? '当前页面' : '打开页面', ico: navIco ? navIco.outerHTML : ICO.book,
      run: () => go(k)
    });
  });

  // 命令
  cmdkCommands().forEach(c => out.push({ ...c, group: '操作' }));

  // 作品切换
  if (S.novels.length > 1) {
    S.novels.forEach(n => out.push({
      group: '作品', label: n.title, hint: '切换作品', ico: ICO.layers,
      run: async () => {
        await flushEditor();
        await selectNovel(n.id);
        await refreshNovelSwitch();
        renderView(S.view);
      }
    }));
  }

  // 章节跳转
  S.chapters.forEach(c => out.push({
    group: '章节',
    label: c.title || ('第 ' + (c.orderNum || 0) + ' 章'),
    hint: fmtNum(wordCount(c.content || '')) + ' 字',
    ico: ICO.text,
    run: async () => {
      await flushEditor();
      S.chapter = c;
      go('write');
    }
  }));

  return out;
}

/* ---------- 模糊匹配：按字符顺序命中即可 ---------- */
function cmdkScore(item, q) {
  if (!q) return 1;
  const hay = (item.label + ' ' + (item.hint || '') + ' ' + item.group).toLowerCase();
  const needle = q.toLowerCase();

  // 连续子串优先
  const idx = hay.indexOf(needle);
  if (idx >= 0) return 1000 - idx + (item.label.toLowerCase().startsWith(needle) ? 300 : 0);

  // 顺序散落命中
  let i = 0, hits = 0, last = -1;
  for (const ch of needle) {
    const at = hay.indexOf(ch, i);
    if (at < 0) return 0;
    hits += (at === last + 1) ? 2 : 1;
    last = at; i = at + 1;
  }
  return hits * 10;
}

/* ---------- 渲染 ---------- */
function cmdkRender(q) {
  const all = cmdkAll();
  const scored = all
    .map(it => ({ it, s: cmdkScore(it, q) }))
    .filter(x => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 40)
    .map(x => x.it);

  _cmdkItems = scored;
  if (_cmdkSel >= scored.length) _cmdkSel = 0;

  const list = $('#cmdk-list');
  if (!scored.length) {
    list.innerHTML = `<div class="cmdk-none">没有匹配的项</div>`;
    return;
  }

  let html = '';
  let lastGroup = '';
  scored.forEach((it, i) => {
    if (it.group !== lastGroup) {
      html += `<div class="cmdk-group">${esc(it.group)}</div>`;
      lastGroup = it.group;
    }
    html += `
      <div class="cmdk-item ${i === _cmdkSel ? 'on' : ''}" data-i="${i}">
        <span class="cmdk-ico">${it.ico || ''}</span>
        <span class="cmdk-label">${esc(it.label)}</span>
        <span class="cmdk-hint">${esc(it.hint || '')}</span>
      </div>`;
  });
  list.innerHTML = html;

  $$('.cmdk-item', list).forEach(el => {
    el.onmouseenter = () => {
      _cmdkSel = +el.dataset.i;
      cmdkPaint();
    };
    el.onclick = () => cmdkRun(+el.dataset.i);
  });
}

/* 只重画选中态，避免鼠标划过时重建 DOM */
function cmdkPaint() {
  $$('.cmdk-item').forEach(el => {
    el.classList.toggle('on', +el.dataset.i === _cmdkSel);
  });
  const on = $('.cmdk-item.on');
  if (on) on.scrollIntoView({ block: 'nearest' });
}

function cmdkRun(i) {
  const it = _cmdkItems[i];
  if (!it) return;
  cmdkClose();
  try {
    it.run();
  } catch (e) {
    console.error(e);
    toast('执行失败：' + (e.message || e), 'err');
  }
}

/* ---------- 开 / 关 ---------- */
function openCmdk() {
  let el = $('#cmdk');
  if (!el) {
    el = document.createElement('div');
    el.id = 'cmdk';
    el.className = 'cmdk';
    el.innerHTML = `
      <div class="cmdk-box">
        <div class="cmdk-head">
          <span class="cmdk-search">${ICO.search}</span>
          <input id="cmdk-input" placeholder="搜索页面、操作、章节……" autocomplete="off" spellcheck="false">
          <kbd>Esc</kbd>
        </div>
        <div class="cmdk-list" id="cmdk-list"></div>
        <div class="cmdk-foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
          <span><kbd>Enter</kbd> 执行</span>
        </div>
      </div>`;
    document.body.appendChild(el);

    const mask = el;
    mask.onclick = (e) => { if (e.target === mask) cmdkClose(); };

    const input = $('#cmdk-input', el);
    input.oninput = () => { _cmdkSel = 0; cmdkRender(input.value.trim()); };
    input.onkeydown = (e) => {
      // 中文输入法组字中，回车/方向键交给输入法
      if (e.isComposing) return;

      if (e.key === 'Escape') { e.preventDefault(); cmdkClose(); }
      else if (e.key === 'ArrowDown') {
        e.preventDefault();
        _cmdkSel = Math.min(_cmdkSel + 1, _cmdkItems.length - 1);
        cmdkPaint();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        _cmdkSel = Math.max(_cmdkSel - 1, 0);
        cmdkPaint();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        cmdkRun(_cmdkSel);
      }
    };
  }

  el.classList.add('on');
  const input = $('#cmdk-input', el);
  input.value = '';
  _cmdkSel = 0;
  cmdkRender('');
  setTimeout(() => input.focus(), 30);
}

function cmdkClose() {
  const el = $('#cmdk');
  if (el) el.classList.remove('on');
}

function cmdkOpen_() {
  const el = $('#cmdk');
  return !!el && el.classList.contains('on');
}

/* 顶栏那个搜索框：点了就开面板 */
function bindCmdk() {
  const trigger = $('#btn-search');
  if (trigger) trigger.onclick = () => openCmdk();

  // Esc 也能关（面板外）
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && cmdkOpen_()) { e.preventDefault(); cmdkClose(); }
  });
}
