/* 作品总览 */
VIEWS.dash = {
  title: '总览',
  render() {
    const novel = S.novel;
    const box = $('#view-dash');
    if (!novel) {
      box.innerHTML = `<div class="wrap wrap-narrow">${emptyBox(ICO.book,'还没有作品','新建作品，或导入已经写好的小说。',
        '<button class="btn btn-primary" id="d-new">新建作品</button> <button class="btn" id="d-import">导入小说</button>')}</div>`;
      $('#d-new').onclick = () => novelDialog();
      $('#d-import').onclick = () => openImportDialog();
      return;
    }

    const stats = S.counts[novel.id] || {wc:0,ch:S.chapters.length};
    const done = S.chapters.filter(ch => ch.status==='done').length;
    const current = S.chapter || S.chapters[0];
    const excerpt = current?.content?.trim();
    const confirmedEnts = S.entities.filter(e => !isUnconfirmedEntity(e));
    const hasWorld = confirmedEnts.length > 0 || !!String(novel.generation?.setting || '').trim();
    const outlineAll = S.outline.length ? S.outline : (novel.generation?.chapters || []);
    const hasOutline = outlineAll.length > 0 || !!String(novel.generation?.outline || '').trim();
    const hasProse = stats.wc > 0 || S.chapters.some(ch => ch.content?.trim());
    const starting = !hasProse && !hasOutline;
    const characters = confirmedEnts.filter(e => e.kind === 'character');
    const factions = confirmedEnts.filter(e => e.kind === 'faction');
    const locations = confirmedEnts.filter(e => e.kind === 'location');
    const items = confirmedEnts.filter(e => e.kind === 'item');
    const vs = typeof normalizeVisualStyle === 'function' ? normalizeVisualStyle(novel.visualStyle) : {};
    const coverSrc = typeof novel.coverImage === 'string' ? novel.coverImage : (novel.coverImage?.dataUrl || '');
    const sparkModes = [
      { id: 'sentence',     num: '01', title: '从一句话开始',     desc: '写一句脑海里的画面或冲突，渐进推出世界' },
      { id: 'character',    num: '02', title: '从一个角色开始',   desc: '先捏一位主角，由ta生长出宿敌与舞台' },
      { id: 'relationship', num: '03', title: '从一段关系开始',   desc: '宿敌、师徒或暗恋，用张力撑起故事线' },
      { id: 'worldrule',    num: '04', title: '从一个法则开始',   desc: '定一条奇特规则或能力代价，推演世界格局' }
    ];

    // 实时微缩世界舆图预览 SVG
    const wmap = typeof normalizeWorldMap === 'function' ? normalizeWorldMap(novel.worldMap) : { routes: [] };
    const mw = 440, mh = 220;
    const mNodes = locations.slice(0, 12).map((l, i) => {
      const a = i * Math.PI * (3 - Math.sqrt(5)), r = Math.min(mw, mh) * 0.34 * Math.sqrt((i + 0.5) / Math.max(1, locations.length));
      return {
        id: l.id, name: l.name,
        x: l.mapPos?.x ? Math.max(36, Math.min(mw - 36, l.mapPos.x / 900 * mw)) : (mw / 2 + Math.cos(a) * r),
        y: l.mapPos?.y ? Math.max(28, Math.min(mh - 34, l.mapPos.y / 580 * mh)) : (mh / 2 + Math.sin(a) * r)
      };
    });
    let miniMapSvg = `<svg viewBox="0 0 ${mw} ${mh}" aria-label="世界舆图缩略预览"><rect width="${mw}" height="${mh}" fill="var(--map-parchment-a)" rx="10"/>`;
    (wmap.routes || []).forEach(rt => {
      const a = mNodes.find(n => n.id === rt.fromLocationId), b = mNodes.find(n => n.id === rt.toLocationId);
      if (a && b) miniMapSvg += `<line x1="${a.x.toFixed(0)}" y1="${a.y.toFixed(0)}" x2="${b.x.toFixed(0)}" y2="${b.y.toFixed(0)}" stroke="var(--map-parchment-border)" stroke-width="1.5" stroke-dasharray="4 3" opacity="0.75"/>`;
    });
    mNodes.forEach(n => {
      miniMapSvg += `<g transform="translate(${n.x.toFixed(0)},${n.y.toFixed(0)})"><circle r="6" fill="var(--jade)" stroke="var(--paper-raised)" stroke-width="1.8"/><text y="18" text-anchor="middle" font-size="11" font-weight="550" fill="var(--ink)">${esc(n.name.slice(0, 8))}</text></g>`;
    });
    miniMapSvg += `</svg>`;

    box.innerHTML = `<div class="mag-page">
      ${novel.demoKey === 'zero-theorem' ? `<div class="demo-banner">
        <div class="demo-banner-copy">
          <span class="tag tag-jade">${ICO.spark}内置旗舰示例世界</span>
          <span>无需配置 API，即可浏览完整角色立绘、城市舆图、时间段演化与独立展示站</span>
        </div>
        <div class="row-wrap">
          <button type="button" class="btn btn-sm btn-primary" id="d-remix-demo">${ICO.branch}复制为我的二创副本</button>
          <button type="button" class="btn btn-sm" id="d-new-own">${ICO.plus}新建我的原创世界</button>
        </div>
      </div>` : ''}
      <!-- 第一幕：数字杂志封面跨页（左文雅编排 + 右立体书封雕塑台） -->
      <section class="mag-spread">
        <div class="mag-editorial">
          <div class="mag-meta-row">
            <span class="tag tag-jade" data-i18n-skip>${esc(novel.genre || '未分类')}</span>
            ${vs.artStyle ? `<span class="tag tag-gild" data-i18n-skip>${esc(vs.artStyle)}</span>` : ''}
            <span class="small muted tnum">${done} / ${S.chapters.length} 章定稿</span>
          </div>
          <h1 data-i18n-skip>${esc(novel.title)}</h1>
          <p class="mag-premise" data-i18n-skip>${esc(novel.description || novel.premise || novel.generation?.seed || '把脑海里的世界，变成看得见的作品。从下面任一个灵感火花开始渐进搭建。')}</p>
          <div class="mag-acts">
            ${starting
              ? `<button class="btn btn-primary btn-lg" id="d-start-idea">${ICO.spark}开始词条拼装</button>
                 <button class="btn btn-lg" data-dash-view="world">${ICO.world}打开世界图鉴</button>`
              : `<button class="btn btn-primary btn-lg" id="d-continue">${ICO.edit}${hasProse ? '继续创作' : (current ? '去写正文' : '按大纲建章节')}</button>
                 <button class="btn btn-lg" data-dash-view="world">${ICO.world}世界观图鉴</button>`}
            <button class="btn btn-lg btn-ghost" id="d-visual-style">${ICO.palette}视觉风格圣经</button>
            <button class="btn btn-lg btn-ghost" id="d-export">${ICO.globe}导出展示站</button>
          </div>
          <dl class="mag-colophon">
            <div><dt>已创作字数</dt><dd class="tnum">${fmtNum(stats.wc)}</dd></div>
            <div><dt>已确立对象</dt><dd class="tnum">${confirmedEnts.length}</dd></div>
            <div><dt>势力阵营</dt><dd class="tnum">${factions.length}</dd></div>
            <div><dt>故事大纲</dt><dd class="tnum">${outlineAll.length} 节</dd></div>
          </dl>
        </div>

        <div class="mag-plinth">
          <button type="button" class="mag-book-obj" id="d-cover-btn" title="生成或上传作品封面">
            ${coverSrc
              ? `<img src="${esc(coverSrc)}" alt="${esc(novel.title)}">`
              : `<div class="mag-book-placeholder" data-i18n-skip>
                  <span>${esc(novel.genre || 'INKSTONE')}</span>
                  <b>${esc(shortTitle(novel.title, 10))}</b>
                  <small>点击生成或上传封面</small>
                </div>`}
          </button>
        </div>
      </section>

      <div class="mag-divider"></div>

      <!-- 第二幕：双栏编辑部版面（左：火花入口 + 手稿展台 | 右：角色橱窗 + 实时舆图） -->
      <section class="mag-issue">
        <div class="mag-col-left">
          <div class="mag-sec">
            <div class="mag-sec-head">
              <h2>火花启程 · 从任一瞬间长出世界</h2>
              <button type="button" class="btn btn-sm btn-ghost" data-dash-view="quick">自由词条拼装工坊 ${ICO.arrow}</button>
            </div>
            <div class="mag-spark-list">
              ${sparkModes.map(m => `<button type="button" class="mag-spark-row" data-spark-mode="${m.id}">
                <span class="mag-idx tnum">${m.num}</span>
                <div class="mag-spark-copy"><b>${m.title}</b><span>${m.desc}</span></div>
                <span class="mag-arrow">${ICO.arrow}</span>
              </button>`).join('')}
            </div>
          </div>

          <div class="mag-sec">
            <div class="mag-sec-head">
              <h2>手稿展台与目录</h2>
              <div class="row-wrap">
                ${hasProse && current ? `<button class="btn btn-sm btn-ghost" data-open-ch="${current.id}">打开当前章 ${ICO.arrow}</button>` : ''}
                <button class="btn btn-sm" id="d-first-ch">${hasOutline && !S.chapters.length ? '去按大纲建章' : '新建章节'}</button>
              </div>
            </div>
            ${hasProse && current && excerpt ? `<blockquote class="mag-pullquote" data-i18n-skip>
              <div class="mag-pull-ch">${esc(current.title)}</div>
              <p>${esc(excerpt.slice(-260))}</p>
            </blockquote>` : ''}
            ${S.chapters.length ? `<div class="mag-ch-list">${S.chapters.slice(0, 6).map((ch, i) => `
              <button type="button" class="mag-ch-row" data-open-ch="${ch.id}">
                <span class="mag-idx tnum">${String(i + 1).padStart(2, '0')}</span>
                <b data-i18n-skip>${esc(ch.title)}</b>
                <span class="small muted tnum">${fmtNum(ch.wordCount || 0)} 字</span>
                ${statusTag(ch.status)}
              </button>`).join('')}</div>` : `<p class="small muted">${hasOutline ? '大纲已就绪，前往大纲页或写作页落笔成章。' : '可先在右侧探索世界观，或点击上方从任一灵感火花起步。'}</p>`}
          </div>

          <div class="mag-col-foot">
            <button class="btn btn-sm btn-ghost" data-dash-view="outline">${ICO.branch}剧情树与平行分支 (${outlineAll.length})</button>
            <button class="btn btn-sm btn-ghost" data-dash-view="generation">专业精调参数</button>
            <button class="btn btn-sm btn-ghost" id="d-delete">删除作品</button>
          </div>
        </div>

        <aside class="mag-col-right" aria-label="世界图鉴橱窗">
          <div class="mag-sec">
            <div class="mag-sec-head">
              <h2>世界图鉴橱窗 · 人物群像</h2>
              <button type="button" class="btn btn-sm btn-ghost" data-dash-world="characters">完整图鉴 ${ICO.arrow}</button>
            </div>
            <div class="mag-cast-strip">
              ${characters.length ? characters.slice(0, 3).map(c => `<button type="button" class="mag-cast-card" data-open-char="${c.id}">
                <div class="mag-cast-art" data-i18n-skip>
                  ${c.portrait ? `<img src="${esc(c.portrait)}" alt="${esc(c.name)}">` : `<div class="mag-cast-mono">${esc((c.name || '?')[0])}</div>`}
                </div>
                <div class="mag-cast-info" data-i18n-skip><b>${esc(c.name)}</b><span>${esc(c.powerRank || c.role || '查看角色档案')}</span></div>
              </button>`).join('') : `<button type="button" class="mag-empty-slot" data-dash-world="characters">${ICO.user}<span>创建第一位主角，展示ta的立绘与时间线档案</span></button>`}
            </div>
          </div>

          <div class="mag-sec">
            <div class="mag-sec-head">
              <h2>世界舆图预览</h2>
              <button type="button" class="btn btn-sm btn-ghost" data-dash-world="map">进入舆图工作室 ${ICO.arrow}</button>
            </div>
            <button type="button" class="mag-minimap" data-dash-world="map">
              ${locations.length ? miniMapSvg : `<div class="mag-minimap-empty">${ICO.pin}<span>尚未标注地点，点击进入舆图画布</span></div>`}
            </button>
          </div>

          <div class="mag-world-idx">
            <button type="button" class="mag-world-row" data-dash-world="factions">
              <span>势力格局与外交网</span>
              <b class="tnum">${factions.length} 支势力</b>
            </button>
            <button type="button" class="mag-world-row" data-dash-world="abilities">
              <span>能力体系与特殊设定</span>
              <b class="tnum">${novel.worldSystem?.tiers?.length || 0} 阶体系</b>
            </button>
            <button type="button" class="mag-world-row" data-dash-world="items">
              <span>器物流转与归属台账</span>
              <b class="tnum">${items.length} 件器物</b>
            </button>
          </div>
        </aside>
      </section>
    </div>`;

    const start=$('#d-start-idea');
    if(start)start.onclick=async()=>{await go('quick');};
    const cont=$('#d-continue');
    if(cont)cont.onclick = () => current ? go('write') : go('outline');
    $('#d-export').onclick = () => openExportDialog();
    const vsBtn = $('#d-visual-style');
    if (vsBtn) vsBtn.onclick = () => openVisualStyleBibleDialog(novel, () => VIEWS.dash.render());
    const covBtn = $('#d-cover-btn');
    if (covBtn) {
      covBtn.onclick = () => openImageGenDialog({
        title: `生成作品封面 · ${novel.title || '未命名'}`,
        defaultSize: '800x1200',
        defaultPrompt: composeBookCoverPrompt(novel, S.entities),
        currentImage: coverSrc,
        onSave: async (res) => {
          const saved = await dbUpdateExisting('novels', novel.id, n => ({ ...n, coverImage: res.dataUrl, updatedAt: now() }));
          if (saved) Object.assign(novel, saved);
          else novel.coverImage = res.dataUrl;
          toast('作品封面已更新', 'ok');
          VIEWS.dash.render();
        }
      });
    }
    $$('[data-spark-mode]', box).forEach(btn => {
      btn.onclick = () => openSparkWeaverDialog(btn.dataset.sparkMode);
    });
    $('#d-first-ch').onclick = () => (hasOutline && !S.chapters.length) ? go('outline') : chapterDialog();
    $('#d-remix-demo')?.addEventListener('click', async () => {
      if (typeof cloneDemoWorldForRemix !== 'function') return;
      await cloneDemoWorldForRemix();
      renderView('dash');
      toast('已生成可自由修改的独立二创副本', 'ok');
    });
    $('#d-new-own')?.addEventListener('click', () => novelDialog());
    $('#d-delete').onclick = () => confirmTrashNovel(novel);
    $$('[data-dash-view]',box).forEach(button=>button.onclick=()=>go(button.dataset.dashView));
    $$('[data-dash-world]',box).forEach(button=>button.onclick=()=>go('world',{tab:button.dataset.dashWorld}));
    $$('[data-open-char]',box).forEach(button=>button.onclick=()=>go('world',{tab:'characters',entityId:Number(button.dataset.openChar)}));
    $$('[data-open-ch]',box).forEach(button=>button.onclick=()=>{
      const chapter=S.chapters.find(ch=>ch.id===Number(button.dataset.openCh));
      if (chapter) { S.chapter=chapter;go('write'); }
    });
  }
};

/* ---------- 渐进式火花世界编织器（Spark-to-World） ---------- */
function openSparkWeaverDialog(initialMode = 'idea') {
  const novel = S.novel;
  if (!novel) { toast('请先选择或创建作品', 'warn'); return; }
  const modes = [
    { k: 'idea', title: '从一句话开始', placeholder: '例：在一个每到午夜记忆都会被拍卖的城市里，失忆的拍卖师发现自己才是最后一件拍品。', hint: '自动延展核心矛盾、核心舞台、关键势力与 2-3 个对立角色' },
    { k: 'character', title: '从一个角色开始', placeholder: '例：林烬，左眼失明的旧时代修复师，能看见器物最后一位主人的遗憾。', hint: '以该角色为中心，反推他所处的势力纠葛、宿敌与核心秘密' },
    { k: 'relation', title: '从一段关系开始', placeholder: '例：彼此隐瞒身份的同居侦探与窃贼，必须在天亮前联手盗回同一件证物。', hint: '构建双主角张力、共同困境、第三方势力与情感/利益冲突网' },
    { k: 'world', title: '从一个世界规则开始', placeholder: '例：寿命可以像货币一样转账抵押，穷人把睡眠时间典当给不眠之城的上层。', hint: '推导规则代价、统治势力、反抗者群体、典型地标与关键道具' }
  ];
  const modeKey = ({ sentence: 'idea', relationship: 'relation', worldrule: 'world' })[initialMode] || initialMode;
  let activeMode = modes.find(m => m.k === modeKey) || modes[0];
  let draftResult = null;

  openDialog({
    title: '火花工坊 · 从零散灵感长出世界',
    wide: true,
    okText: '采纳选中的世界档案',
    body: `
      <div class="field">
        <label class="label">选择你的起点</label>
        <div class="chips" id="sw-modes">
          ${modes.map(m => `<button type="button" class="chip ${m.k === activeMode.k ? 'on' : ''}" data-sw-mode="${m.k}">${esc(m.title)}</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <label class="label" for="sw-seed">你的灵感火花 <span id="sw-hint" class="muted" style="font-weight:400">${esc(activeMode.hint)}</span></label>
        <textarea class="textarea" id="sw-seed" rows="3" data-i18n-skip placeholder="${esc(activeMode.placeholder)}"></textarea>
      </div>
      <div class="row-wrap" style="justify-content:space-between;align-items:center;margin-bottom:10px">
        <div class="row-wrap">
          <button type="button" class="btn btn-primary" id="sw-expand">${ICO.spark} AI 推演世界设定包</button>
          <button type="button" class="btn btn-ghost" id="sw-save-desc">仅写入作品简介</button>
        </div>
        <span class="small muted" id="sw-status">不强制填表，先写出 1 句话即可推演并勾选采纳</span>
      </div>
      <div id="sw-preview" class="ws-preview-box">
        <div class="small muted">推演结果将在此处按「角色 / 势力 / 地点 / 规则 / 核心冲突」分组展示，支持逐项编辑与勾选是否加入档案。</div>
      </div>`,
    onOk: async () => {
      if (!draftResult) { toast('请先点击「AI 推演世界设定包」，或点击「仅写入作品简介」', 'warn'); return false; }
      const dlg = $('#dialog');
      const checked = $$('[data-sw-check]:checked', dlg);
      if (!checked.length && !$('#sw-apply-meta', dlg)?.checked) {
        toast('请至少勾选一项要采纳的内容', 'warn');
        return false;
      }
      if ($('#sw-apply-meta', dlg)?.checked) {
        const nextDesc = dv('#sw-meta-desc');
        const nextTitle = dv('#sw-meta-title');
        const patch = {};
        if (nextDesc) patch.description = nextDesc;
        if (nextTitle && (!novel.title || novel.title === '未命名作品')) patch.title = nextTitle;
        if (draftResult.visualStyle) {
          patch.visualStyle = normalizeVisualStyle({ ...novel.visualStyle, ...draftResult.visualStyle });
        }
        const saved = await dbUpdateExisting('novels', novel.id, n => ({ ...n, ...patch, updatedAt: now() }));
        if (saved) Object.assign(novel, saved);
      }
      let added = 0;
      const existingNames = new Set((S.entities || []).filter(e => !isUnconfirmedEntity(e)).map(e => String(e.name || '').trim().toLowerCase()));
      for (const chk of checked) {
        const idx = Number(chk.dataset.swCheck);
        const row = draftResult.items[idx];
        if (!row) continue;
        const nameInput = $(`[data-sw-name="${idx}"]`, dlg)?.value.trim() || row.name;
        const descInput = $(`[data-sw-desc="${idx}"]`, dlg)?.value.trim() || row.description;
        if (!nameInput || existingNames.has(nameInput.toLowerCase())) continue;
        existingNames.add(nameInput.toLowerCase());
        await dbAdd('entities', {
          novelId: novel.id,
          kind: row.kind,
          name: nameInput,
          role: row.role || '',
          description: descInput,
          tags: Array.isArray(row.tags) ? row.tags : [],
          attributes: row.attributes || {},
          aiMade: true,
          origin: 'user_confirmed',
          authority: 'user_confirmed',
          status: 'confirmed',
          confirmedAt: now(),
          createdAt: now(),
          updatedAt: now()
        });
        added++;
      }
      await touchNovel(novel.id);
      await loadNovelData();
      toast(`已采纳并写入 ${added} 项世界档案`, 'ok');
      if (S.view === 'world') VIEWS.world.render();
      else if (S.view === 'dash') VIEWS.dash.render();
      else if (S.view === 'quick' && VIEWS.quick?.render) VIEWS.quick.render();
    }
  });

  const dlg = $('#dialog');
  $$('[data-sw-mode]', dlg).forEach(btn => {
    btn.onclick = () => {
      activeMode = modes.find(m => m.k === btn.dataset.swMode) || modes[0];
      $$('[data-sw-mode]', dlg).forEach(x => x.classList.toggle('on', x === btn));
      const seedEl = $('#sw-seed', dlg);
      const hintEl = $('#sw-hint', dlg);
      if (seedEl) seedEl.placeholder = activeMode.placeholder;
      if (hintEl) hintEl.textContent = activeMode.hint;
    };
  });

  const saveDescBtn = $('#sw-save-desc', dlg);
  if (saveDescBtn) {
    saveDescBtn.onclick = async () => {
      const seed = dv('#sw-seed');
      if (!seed) { toast('请先输入你的灵感火花', 'warn'); return; }
      const nextDesc = novel.description ? `${novel.description}\n${seed}` : seed;
      const saved = await dbUpdateExisting('novels', novel.id, n => ({ ...n, description: nextDesc, updatedAt: now() }));
      if (saved) Object.assign(novel, saved);
      else novel.description = nextDesc;
      toast('已追加到作品简介', 'ok');
      if (S.view === 'dash') VIEWS.dash.render();
    };
  }

  const expandBtn = $('#sw-expand', dlg);
  if (expandBtn) {
    expandBtn.onclick = async () => {
      const seed = dv('#sw-seed');
      if (!seed) { toast('请先输入一段灵感、角色、关系或规则', 'warn'); return; }
      const connected = AI.cfg.provider === 'openai-compatible' && !!String(AI.cfg.endpoint || '').trim() && !!String(AI.cfg.model || '').trim();
      if (!connected) { toast('请先在设置中配置 AI 模型接口后再推演，或直接写入作品简介', 'warn'); return; }
      const st = $('#sw-status', dlg);
      expandBtn.disabled = true;
      if (st) st.textContent = 'AI 正在从你的火花推演世界设定包…';
      try {
        const prompt = [
          `作品题材：${novel.genre || '未限定'}；现有书名：${novel.title || '未命名'}`,
          `起点模式：${activeMode.title}`,
          `用户输入的灵感火花：\n${seed}`,
          '',
          '请基于上述灵感推演一个可落地的小说世界初始化包，严格返回合法 JSON（不要 Markdown 代码块之外的多余解释）：',
          '{',
          '  "title": "建议书名（若已有书名可沿用或优化）",',
          '  "description": "凝练的作品核心梗概（80-150字）",',
          '  "visualStyle": { "artStyle": "画风关键词", "colorMood": "色彩情绪", "lighting": "光影基调" },',
          '  "items": [',
          '    { "kind": "character|faction|location|item|rule", "name": "名称", "role": "定位/职阶", "description": "80字内具体设定与冲突点", "tags": ["标签1"] }',
          '  ]',
          '}',
          '要求 items 包含 5-7 条互相关联的档案：至少 2 个 character、1 个 faction、1-2 个 location、1 个 rule 或 item。'
        ].join('\n');
        const raw = await aiGenerate({
          novelId: novel.id,
          intent: 'spark-world',
          purpose: 'setting',
          system: '你是擅长世界观结构化设计的创意总监。必须输出纯 JSON。',
          user: prompt,
          maxTokens: 1800,
          temperature: 0.75
        });
        const clean = String(raw || '').replace(/```json\s*/gi, '').replace(/```/g, '').trim();
        const parsed = JSON.parse(clean.slice(clean.indexOf('{'), clean.lastIndexOf('}') + 1));
        const allowedKinds = new Set(['character', 'faction', 'location', 'item', 'rule']);
        const items = Array.isArray(parsed.items) ? parsed.items.filter(x => x && x.name && allowedKinds.has(x.kind)) : [];
        if (!items.length) throw new Error('模型未返回有效设定条目');
        draftResult = {
          title: String(parsed.title || '').trim(),
          description: String(parsed.description || '').trim(),
          visualStyle: parsed.visualStyle || null,
          items
        };
        if (st) st.textContent = `已推演 ${items.length} 条互相咬合的世界档案，请审阅后勾选采纳`;
        const prev = $('#sw-preview', dlg);
        if (prev) {
          prev.innerHTML = `
            <div class="card" style="padding:12px 14px;margin-bottom:10px">
              <label class="row" style="gap:8px;align-items:center;margin-bottom:8px">
                <input type="checkbox" id="sw-apply-meta" checked>
                <b>更新作品核心梗概与视觉基调</b>
              </label>
              <div class="grid-2">
                <input class="input" id="sw-meta-title" data-i18n-skip value="${esc(draftResult.title || novel.title || '')}" placeholder="作品名称">
                <input class="input" id="sw-meta-desc" data-i18n-skip value="${esc(draftResult.description || '')}" placeholder="核心梗概">
              </div>
            </div>
            <div class="ws-checklist">
              ${items.map((it, i) => `
                <div class="ws-check-row">
                  <input type="checkbox" data-sw-check="${i}" checked>
                  <div style="flex:1;min-width:0">
                    <div class="row" style="gap:6px;margin-bottom:4px">
                      <span class="tag">${esc(kindLabel(it.kind))}</span>
                      <input class="input" data-sw-name="${i}" data-i18n-skip value="${esc(it.name)}" style="max-width:200px">
                      <span class="small muted" data-i18n-skip>${esc(it.role || '')}</span>
                    </div>
                    <textarea class="textarea" rows="2" data-sw-desc="${i}" data-i18n-skip>${esc(it.description || '')}</textarea>
                  </div>
                </div>`).join('')}
            </div>`;
        }
      } catch (e) {
        if (st) st.textContent = '推演失败：' + (e.message || e);
        toast('火花推演失败：' + (e.message || e), 'err');
      } finally {
        expandBtn.disabled = false;
      }
    };
  }
}
function statusTag(s) {
  if (s === 'done')   return '<span class="tag tag-jade">已定稿</span>';
  if (s === 'writing')return '<span class="tag tag-gild">进行中</span>';
  return '<span class="tag tag-line">草稿</span>';
}

/* ---------- 新建作品 ---------- */
function novelDialog(prefill) {
  const genres = ['玄幻','仙侠','都市','科幻','历史','悬疑','奇幻','现实'];
  let sel = (prefill && prefill.genre) || '玄幻';

  openDialog({
    title: '新建作品',
    okText: '创建',
    body: `
      <div class="field">
        <label class="label" for="nv-title">作品名 <span>· 可稍后填写</span></label>
        <input class="input" id="nv-title" placeholder="例：沉钟" value="${esc(prefill?.title || '')}">
      </div>

      <div class="field">
        <label class="label">题材</label>
        <div class="genre-grid" id="nv-genres">
          ${genres.map(g => `<button class="genre ${g === sel ? 'on' : ''}" data-g="${g}">${g}</button>`).join('')}
        </div>
      </div>

      <div class="field">
        <label class="label">一句话简介</label>
        <textarea class="textarea" id="nv-desc" rows="2" placeholder="例：一个能听见器物记忆的人，被迫去指认一桩所有人都否认发生过的案子。">${esc(prefill?.description || '')}</textarea>
      </div>

      <div class="field">
        <label class="label" for="nv-start">创建后从哪一步开始？</label>
        <select class="input" id="nv-start">
          <option value="quick">一键开书 · 选配方快速起步（小白推荐）</option>
          <option value="generation">专业精调 · 自定义详细参数</option>
          <option value="outline">直接进入大纲页</option>
          <option value="write">跳过大纲，直接新建第一章</option>
        </select>
      </div>`,
    onOk: async () => {
      const title = dv('#nv-title') || aiNewL('未命名作品', 'Untitled novel');
      const next = dv('#nv-start');
      const description = dv('#nv-desc');
      const id = await createNovel({
        title, description, genre: sel, seed:description
      });
      if(S.novel?.id!==id)return;
      if(next==='write')await createChapter({novelId:id,title:aiL('第一章','Chapter 1'),content:''});
      if(S.novel?.id!==id)return;
      toast('作品已创建', 'ok');
      await refreshNovelSwitch();
      await go(['quick','generation','outline','write'].includes(next)?next:'quick');
      if(next==='write')$('#w-body')?.focus();
    }
  });

  $$('#nv-genres .genre').forEach(b => b.onclick = () => {
    sel = b.dataset.g;
    $$('#nv-genres .genre').forEach(x => x.classList.toggle('on', x === b));
  });
}

/* ---------- AI 批量补全初始设定（先确认范围与意图，绝不静默硬塞） ---------- */
async function aiSeedWorld() {
  if (!S.novel) return;
  if (!S.ai.on) { toast('AI 功能已关闭，请在设置中开启。', 'warn'); return; }
  const novelId = S.novel.id;
  const online = AI.cfg.provider === 'openai-compatible' && !!String(AI.cfg.endpoint || '').trim() && !!String(AI.cfg.model || '').trim();
  const kinds = [
    { k: 'character', label: '人物', count: 2 },
    { k: 'location',  label: '地点', count: 2 },
    { k: 'rule',      label: '规则', count: 1 },
    { k: 'item',      label: '物品', count: 1 }
  ];

  openDialog({
    title: '批量补全世界观',
    okText: online ? '前往创作流程生成' : '生成本地示例预览',
    okClass: online ? 'btn-primary' : 'btn',
    body: `
      <div class="ai-hint" style="margin-bottom:14px">
        ${online ? ICO.spark : ICO.info}
        <span>${online
          ? `将使用当前模型（${esc(AI.cfg.model)}）根据《${esc(S.novel.title)}》的构思在「创作流程」中生成完整设定方案，由你审阅确认后再写入世界观。`
          : '尚未连接 AI 模型。连接模型后可按剧情生成整套原创世界观；现在继续只会展示本地示例供你勾选与编辑，绝不自动写入。'}</span>
        ${online ? '' : '<button type="button" class="btn btn-primary btn-sm" id="ws-go-settings" style="margin-left:auto;flex-shrink:0">连接模型</button>'}
      </div>
      ${online ? `<div class="field">
        <label class="label" for="ws-seed">本次补全的重点方向（选填）</label>
        <textarea class="textarea" id="ws-seed" rows="3" placeholder="例：补足主角的师门渊源、核心反派势力以及故事发生的主城格局…">${esc(S.novel.generation?.seed || S.novel.description || '')}</textarea>
      </div>` : `<div class="field">
        <label class="label">选择要预览的示例类别</label>
        <div style="display:grid;gap:6px">
          ${kinds.map(x => `<label style="display:flex;align-items:center;gap:8px;font-size:13px"><input type="checkbox" data-ws-kind="${x.k}" checked><span>${esc(x.label)}（示例 ${x.count} 条 · 当前已有 ${S.entities.filter(e => e.kind === x.k).length} 条）</span></label>`).join('')}
        </div>
      </div>`}`,
    onOk: async () => {
      if (S.novel?.id !== novelId) return;
      if (online) {
        const seedText = dv('#ws-seed') || S.novel.description || `为《${S.novel.title}》设计人物、地点、物品和世界规则。`;
        await GEN.save(novelId, { seed: seedText });
        const n = await dbGet('novels', novelId);
        if (S.novel?.id !== novelId) return;
        S.novel = n;
        closeDialog();
        await go('generation');
        _flowTab = 'setting';
        VIEWS.generation.render();
        return flowRun('setting');
      }
      const chosen = $$('[data-ws-kind]', $('#dialog')).filter(el => el.checked).map(el => el.dataset.wsKind);
      if (!chosen.length) { toast('请至少勾选一个类别', 'warn'); return false; }
      const previewItems = [];
      for (const item of kinds.filter(x => chosen.includes(x.k))) {
        const ents = genEntities({ novelTitle: S.novel.title, premise: S.novel.description }, item.k, item.count + 2);
        const fresh = ents.filter(e => !S.entities.some(x => x.name === e.name)).slice(0, item.count);
        for (const e of fresh) previewItems.push({ kind: item.k, name: e.name, description: e.description });
      }
      if (!previewItems.length) { toast('没有可预览的新示例条目', 'warn'); return false; }
      closeDialog();
      if (typeof worldPreviewCandidatesDialog === 'function') {
        worldPreviewCandidatesDialog(novelId, { k: 'character', label: '世界观' }, previewItems, true);
      }
      return false;
    }
  });
  const goSet = $('#ws-go-settings');
  if (goSet) goSet.onclick = () => { closeDialog(); navigateAfterEditorSave('settings'); };
}

/* ---------- AI 开篇向导 ---------- */
function aiStartDialog() {
  let sel = '玄幻';
  openDialog({
    title: '让 AI 帮我开篇',
    okText: '开始生成',
    wide: true,
    okClass: 'btn-ai',
    body: `
      <div class="ai-hint" style="margin-bottom:16px">
        ${ICO.spark}
        <span>一句话就够。AI 会先帮你建立作品、生成设定与故事大纲，确认大纲后再由你决定何时生成章节。</span>
      </div>
      <div class="field">
        <label class="label">你脑子里的那个画面 <span class="req">*</span></label>
        <textarea class="textarea" id="as-idea" rows="3"
          placeholder="例：一个替人保管记忆的当铺，某天收到了一枚属于自己的记忆。"></textarea>
      </div>
      <div class="field">
        <label class="label">题材</label>
        <div class="genre-grid" id="as-genres">
          ${['玄幻','仙侠','都市','科幻','历史','悬疑','奇幻','现实']
            .map(g => `<button class="genre ${g === sel ? 'on' : ''}" data-g="${g}">${g}</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <label class="label">作品名 <span style="color:var(--ink-faint);font-weight:400">留空则由 AI 拟定</span></label>
        <input class="input" id="as-title" placeholder="留空自动生成">
      </div>`,
    onOk: async () => {
      const idea = dv('#as-idea');
      if (!idea) { toast('请先写一句你的想法', 'err'); return false; }
      let title = dv('#as-title');
      if (!title) title = genNames(sel, '书名', 1, idea).replace(/^\d+\.\s*/, '').trim() || '未命名';
      await createNovel({ title, description: idea, genre: sel });
      await refreshNovelSwitch();
      if(AI.cfg.provider==='openai-compatible'){
        const id=S.novel.id;await GEN.save(id,{seed:idea});const n=await dbGet('novels',id);
        if(S.novel?.id!==id)return;S.novel=n;closeDialog();await go('generation');return flowRun('plan');
      }
      closeDialog();
      go('dash');
      await aiSeedWorld();
      return false;
      await aiWriteFirstChapter();
    }
  });
  $$('#as-genres .genre').forEach(b => b.onclick = () => {
    sel = b.dataset.g;
    $$('#as-genres .genre').forEach(x => x.classList.toggle('on', x === b));
  });
}

/* 生成第一章 */
async function aiWriteFirstChapter() {
  if (!S.novel) return;
  if (AI.busy || !S.ai.on) { toast('AI 正忙或已关闭，请稍后重试', 'warn'); return; }
  const novel = { ...S.novel };
  AI.busy = true;
  if (typeof aiNotifyState === 'function') aiNotifyState();
  try {
    toast('AI 正在写第一章开篇…');
    const text = await aiGenerate({
      system: '你是中文小说协作作者，只输出小说正文，遵循已有设定和文风。\n' + (typeof writingGuide === 'function' ? writingGuide(novel.generation || {}, 'body') : ''),
      user: `为《${novel.title}》（${novel.genre}）写约 500 字开篇。作品简介：${novel.description || ''}\n已有设定：${S.entities.map(e => e.name + '：' + e.description).join('\n')}`,
      maxTokens: 2000,
      localText: genContinue({ content: '', novelTitle: novel.title, targetWords: 500 }),
      step: 999
    }, null);
    if (!String(text || '').trim()) throw new Error('AI 没有返回正文');
    const chapters = await dbBy('chapters','novelId',novel.id);
    const id = await dbAdd('chapters',{ novelId:novel.id,title:aiL('第一章 开端','Chapter 1: Beginnings'),content:text,summary:'',
      orderNum:Math.max(0,...chapters.map(c=>c.orderNum||0))+1,status:'writing',aiTouched:true,wordCount:wordCount(text),createdAt:now(),updatedAt:now() });
    await touchNovel(novel.id);
    if(S.novel?.id===novel.id) {
      await loadNovelData(); S.chapter=S.chapters.find(c=>c.id===id); go('write');
    }
    toast('第一章已生成', 'ok');
  } catch(err) { toast('生成失败：'+err.message,'err'); }
  finally { AI.busy=false; if(typeof aiNotifyState === 'function')aiNotifyState(); }
}
