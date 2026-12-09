/* ============================================================
   06 — 视图：世界观
   实体分类 / 搜索 / AI 批量补全 / 关系速览
   ============================================================ */

const KINDS = [
  { k: 'character', label: '人物', ico: ICO.user },
  { k: 'faction',   label: '势力', ico: ICO.shield },
  { k: 'location',  label: '地点', ico: ICO.pin },
  { k: 'item',      label: '物品', ico: ICO.box },
  { k: 'rule',      label: '规则', ico: ICO.scale },
  { k: 'event',     label: '事件', ico: ICO.flag }
];

let _worldFilter = 'all';
let _worldQuery  = '';
let _worldTab    = 'cards'; // cards | characters | factions | abilities | map | items | graph
let _worldSelectedCharId    = null;
let _worldSelectedLocId     = null;
let _worldHighlightFactionId = null;
let _worldHighlightItemId   = null;
let _worldCharRefUrl        = null;
let _worldGraphFocusId      = null;
let _worldScrubChapter      = null; // null = 最新综合状态
let _worldMapStyle          = null;

VIEWS.world = {
  title: '世界观',

  render(opt = {}) {
    const box = $('#view-world');
    if (opt.tab && ['cards', 'characters', 'factions', 'abilities', 'map', 'items', 'graph'].includes(opt.tab)) {
      _worldTab = opt.tab;
    }
    if (opt.locationId != null) _worldSelectedLocId = Number(opt.locationId);
    if (opt.factionId != null)  _worldHighlightFactionId = Number(opt.factionId);
    if (opt.itemId != null)     _worldHighlightItemId = Number(opt.itemId);
    if (opt.entityId != null) {
      const target = S.entities.find(e => e.id === Number(opt.entityId));
      if (target?.kind === 'character') {
        if (_worldSelectedCharId !== target.id) _worldCharRefUrl = null;
        _worldSelectedCharId = target.id;
      }
      if (target?.kind === 'location') _worldSelectedLocId = target.id;
      if (target?.kind === 'faction')  _worldHighlightFactionId = target.id;
      if (target?.kind === 'item')     _worldHighlightItemId = target.id;
    }

    if (!S.novel) {
      box.innerHTML = `<div class="wrap wrap-narrow">
        ${emptyBox(ICO.world, '先选择一部作品', '世界观设定隶属于具体的作品。',
          `<button class="btn btn-primary" id="wo-new">${ICO.plus}新建作品</button>`)}
      </div>`;
      $('#wo-new').onclick = () => novelDialog();
      return;
    }

    const charCnt    = S.entities.filter(e => e.kind === 'character').length;
    const factionCnt = S.entities.filter(e => e.kind === 'faction').length;
    const locCnt     = S.entities.filter(e => e.kind === 'location').length;
    const itemCnt    = S.entities.filter(e => e.kind === 'item').length;
    const tierCnt    = S.novel.worldSystem?.tiers?.length || 0;
    const tabs = [
      { id: 'cards',      label: '百科图鉴',     ico: ICO.world,  count: S.entities.length },
      { id: 'characters', label: '角色图鉴',     ico: ICO.user,   count: charCnt },
      { id: 'factions',   label: '势力格局',     ico: ICO.shield, count: factionCnt },
      { id: 'map',        label: '世界舆图',     ico: ICO.pin,    count: locCnt },
      { id: 'abilities',  label: '能力法则',     ico: ICO.scale,  count: tierCnt },
      { id: 'items',      label: '物品流转',     ico: ICO.box,    count: itemCnt },
      { id: 'graph',      label: '关系图谱',     ico: ICO.flow,   count: charCnt }
    ];

    const showAside = false;
    box.innerHTML = `
    <div class="split${showAside ? ' with-aside' : ''}">
      <div style="overflow-y:auto;min-height:0">
        <div class="wrap${showAside ? '' : ' ws-studio-wrap'}">
          <div class="vhead" style="display:flex;justify-content:space-between;align-items:flex-end;gap:14px;flex-wrap:wrap">
            <div>
              <span class="stage-eyebrow">世界工坊 · 结构化百科、视觉风格与动态图谱</span>
              <h1>${ICO.world}可视化世界观工作室</h1>
              <p>所有角色、势力、地点、器物与规则彼此互链并随剧情实时演化，可随时生成立绘/舆图与导出世界展示站。</p>
            </div>
            <div class="row-wrap">
              <button type="button" class="btn btn-sm" id="wo-style-bible">${ICO.palette}视觉风格圣经</button>
              <button type="button" class="btn btn-sm btn-primary" id="wo-export-site">${ICO.globe}导出展示站</button>
            </div>
          </div>

          <div class="ws-tabs" role="tablist" aria-label="世界观子模块">
            ${tabs.map(t => `<button type="button" class="ws-tab ${_worldTab === t.id ? 'on' : ''}" data-ws-tab="${t.id}" role="tab" aria-selected="${_worldTab === t.id}">
              ${t.ico}<span>${t.label}</span>
              <span class="ws-tab-cnt tnum">${t.count}</span>
            </button>`).join('')}
          </div>

          <div id="wo-studio-body"></div>

          ${S.entities.some(e => !isUnconfirmedEntity(e)) ? `<div class="outline-next-bar">
            <div><b>世界观已成型 · 下一步规划故事大纲</b><p>世界规则、地图地点与角色档案就位后，前往大纲页为每一节绑定发生地点。</p></div>
            <button class="btn btn-primary" id="wo-next-outline">前往第 02 步：故事大纲 ${ICO.arrow}</button>
          </div>` : ''}
        </div>
      </div>

      ${showAside ? aiPanel({
        title: '设定参谋',
        actions: [
          { label: '补齐缺失类别', act: 'fillgap' },
          { label: '设计反派角色', act: 'character' },
          { label: '扩展地理设定', act: 'location' },
          { label: '梳理核心规则', act: 'rule' }
        ],
        footer: `<div class="sec-head"><span class="sec-title">设定分布</span></div>
          <div class="card" style="padding:14px">
            ${KINDS.map(x => {
              const n = S.entities.filter(e => e.kind === x.k).length;
              const pct = S.entities.length ? n / S.entities.length : 0;
              return `<div style="margin-bottom:11px">
                <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:5px">
                  <span style="color:var(--ink-soft)">${x.label}</span>
                  <span style="color:var(--ink-faint)" class="tnum">${n}</span>
                </div>
                <div style="height:4px;background:var(--paper-sunk);border-radius:9px;overflow:hidden">
                  <i style="display:block;height:100%;width:${(pct*100).toFixed(0)}%;background:var(--jade);border-radius:9px"></i>
                </div>
              </div>`;
            }).join('')}
          </div>
          <div class="hr"></div>
          <div class="sec-head"><span class="sec-title">AI 判定</span></div>
          <div class="ai-hint">${ICO.info}<span id="wo-advice"></span></div>`
      }) : ''}
    </div>`;

    $$('[data-ws-tab]', box).forEach(btn => {
      btn.onclick = () => {
        _worldTab = btn.dataset.wsTab;
        renderView('world');
      };
    });
    const styleBtn = $('#wo-style-bible', box);
    if (styleBtn) styleBtn.onclick = () => openVisualStyleBibleDialog(S.novel, () => renderView('world'));
    const expSiteBtn = $('#wo-export-site', box);
    if (expSiteBtn) expSiteBtn.onclick = () => openExportDialog();
    const nextOl = $('#wo-next-outline', box);
    if (nextOl) nextOl.onclick = () => go('outline');

    const body = $('#wo-studio-body', box);
    if (_worldTab === 'cards' || typeof WORLD_STUDIO === 'undefined') {
      body.innerHTML = `
        <div class="ai-block" style="margin-bottom:22px">
          <div class="ai-block-head">
            ${ICO.spark}
            <span>AI 定制设定</span>
            <span class="spacer"></span>
            <span style="font-size:12px;color:var(--ink-mute)">先确认定位与要求，预览勾选后再加入世界观</span>
          </div>
          <div class="chips">
            ${KINDS.map(x => `<button class="chip" data-gen="${x.k}">${ICO.spark}生成${x.label}</button>`).join('')}
            <button class="chip" data-gen-all style="border-color:var(--gild-line);color:var(--gild-text)">${ICO.spark}批量补全</button>
          </div>
        </div>

        <div class="filters">
          <div class="search">
            ${ICO.search}
            <input class="input" id="wo-q" placeholder="搜索设定名称" value="${esc(_worldQuery)}">
          </div>
          <div class="seg" id="wo-kinds">
            <button class="${_worldFilter === 'all' ? 'on' : ''}" data-k="all">全部</button>
            ${KINDS.map(x => `<button class="${_worldFilter === x.k ? 'on' : ''}" data-k="${x.k}">${x.label}</button>`).join('')}
          </div>
          <span class="spacer" style="flex:1"></span>
          <button class="btn" id="wo-add">${ICO.plus}手动添加</button>
        </div>

        <div id="wo-grid"></div>`;
      renderEntities();
      bindWorld();
    } else {
      WORLD_STUDIO.renderTab(body, _worldTab, opt);
      refreshAdvice();
    }
  }
};

/* ---------- 渲染实体网格 ---------- */
function renderEntities() {
  const grid = $('#wo-grid');
  if (!grid) return;

  const q = _worldQuery.trim().toLowerCase();
  let list = S.entities.slice();
  if (_worldFilter !== 'all') list = list.filter(e => e.kind === _worldFilter);
  if (q) list = list.filter(e =>
    (e.name || '').toLowerCase().includes(q) ||
    (e.description || '').toLowerCase().includes(q));

  list.sort((a, b) => {
    const ia = KINDS.findIndex(x => x.k === a.kind);
    const ib = KINDS.findIndex(x => x.k === b.kind);
    return (ia - ib) || (a.name || '').localeCompare(b.name || '', 'zh');
  });

  if (!list.length) {
    grid.innerHTML = S.entities.length
      ? emptyBox(ICO.search, '没有匹配的设定', '换个关键词，或切换分类看看。')
      : emptyBox(ICO.world, '还没有任何设定',
          '可以让 AI 依据题材一次性生成人物、地点与规则，也可以手动添加。',
          `<button class="btn btn-ai" id="wo-ai-seed">${ICO.spark}AI 生成全套设定</button>`);
    const b = $('#wo-ai-seed');
    if (b) b.onclick = () => aiSeedWorld();
    return;
  }

  grid.innerHTML = `<div class="cur-grid">
    ${list.map(e => {
      const meta = KINDS.find(x => x.k === e.kind) || KINDS[0];
      const unconfirmed = typeof isUnconfirmedEntity === 'function' && isUnconfirmedEntity(e);
      const badgeHtml = unconfirmed
        ? `<span class="tag tag-gild" data-cand-badge="${e.id}">AI · 待确认</span>`
        : (e.aiMade ? '<span class="tag tag-gild">AI</span>' : '');
      const footHtml = `<div class="ent-foot">
        ${unconfirmed ? `<button class="btn btn-sm" data-confirm-ent="${e.id}">确认</button>` : ''}
        ${e.kind === 'character' ? `<button class="btn btn-sm btn-primary" data-dossier-ent="${e.id}">专属档案</button>` : ''}
        ${e.kind === 'location' ? `<button class="btn btn-sm btn-primary" data-jump-loc-map="${e.id}">舆图定位</button>` : ''}
        ${e.kind === 'faction' ? `<button class="btn btn-sm btn-primary" data-jump-fac="${e.id}">势力格局</button>` : ''}
        ${e.kind === 'item' ? `<button class="btn btn-sm btn-primary" data-jump-item="${e.id}">器物流转</button>` : ''}
        <button class="btn btn-sm" data-view-ent="${e.id}">详情</button>
        <button class="btn btn-sm btn-ai" data-ai-ent="${e.id}">${ICO.spark}扩写</button>
        <button class="btn btn-sm btn-ghost" data-del-ent="${e.id}">删除</button>
      </div>`;

      if (e.kind === 'character') {
        const fac = e.factionId ? S.entities.find(x => x.id === Number(e.factionId)) : null;
        return `<article class="ent cur-card cur-char-card ${e.aiMade ? 'ai-made' : ''}">
          <div class="cur-char-media" data-dossier-ent="${e.id}" data-i18n-skip>
            ${e.portrait
              ? `<img src="${esc(e.portrait)}" alt="${esc(e.name)}">`
              : `<div class="cur-char-mono">${esc((e.name || '?')[0])}</div>`}
            <div class="cur-char-scrim">
              <div class="row-wrap">
                ${e.powerRank ? `<span class="tag tag-gild">${esc(e.powerRank)}</span>` : ''}
                ${fac ? `<span class="tag tag-jade">${esc(fac.name)}</span>` : ''}
                ${badgeHtml}
              </div>
              <h4>${esc(e.name)}</h4>
              ${e.role ? `<div class="cur-sub">${esc(e.role)}</div>` : ''}
            </div>
          </div>
          <div class="cur-body">
            ${e.currentStatus ? `<div class="ent-meta-pills" data-i18n-skip><span class="tag tag-line">${esc(e.currentStatus)}</span></div>` : ''}
            <p data-i18n-skip>${esc(e.description || '（暂无人物简介）')}</p>
            ${footHtml}
          </div>
        </article>`;
      }

      if (e.kind === 'location') {
        const chCnt = S.chapters.filter(c => Number(c.locationId) === e.id).length;
        const fac = e.factionId ? S.entities.find(x => x.id === Number(e.factionId)) : null;
        const bannerSrc = e.portrait || S.novel?.worldMap?.backdropImage || '';
        return `<article class="ent cur-card cur-loc-card ${e.aiMade ? 'ai-made' : ''}">
          <div class="cur-loc-banner" data-jump-loc-map="${e.id}" data-i18n-skip>
            ${bannerSrc ? `<img src="${esc(bannerSrc)}" alt="${esc(e.name)}">` : `<div class="cur-loc-topo"></div>`}
            <div class="cur-loc-badge">
              <span class="tag tag-jade">${ICO.pin} 地点坐标</span>
              ${chCnt ? `<span class="tag tag-line">关联 ${chCnt} 章</span>` : ''}
              ${fac ? `<span class="tag tag-gild">${esc(fac.name)}</span>` : ''}
              ${badgeHtml}
            </div>
          </div>
          <div class="cur-body">
            <h4 data-i18n-skip>${esc(e.name)}</h4>
            <p data-i18n-skip>${esc(e.description || '（暂无地理风貌描述）')}</p>
            ${footHtml}
          </div>
        </article>`;
      }

      if (e.kind === 'faction') {
        const members = S.entities.filter(c => c.kind === 'character' && Number(c.factionId) === e.id);
        const locs = S.entities.filter(l => l.kind === 'location' && Number(l.factionId) === e.id);
        return `<article class="ent cur-card cur-fac-card ${e.aiMade ? 'ai-made' : ''}">
          <div class="cur-fac-crest" data-i18n-skip>
            <div class="cur-fac-emblem">
              ${e.portrait ? `<img src="${esc(e.portrait)}" alt="${esc(e.name)}">` : meta.ico}
            </div>
            <div style="min-width:0;flex:1">
              <div class="row-wrap" style="margin-bottom:4px">
                <span class="tag tag-jade">势力组织</span>
                ${e.role ? `<span class="tag tag-line">${esc(e.role)}</span>` : ''}
                ${badgeHtml}
              </div>
              <h4>${esc(e.name)}</h4>
            </div>
          </div>
          <div class="cur-body">
            <div class="cur-fac-metrics">
              <span>${ICO.user} 成员 <b>${members.length}</b></span>
              <span>${ICO.pin} 据点 <b>${locs.length}</b></span>
            </div>
            <p data-i18n-skip>${esc(e.description || '（暂无势力纲领描述）')}</p>
            ${footHtml}
          </div>
        </article>`;
      }

      // 物品 / 规则 / 事件 -> 档案铭牌卡片（各具色带区分）
      let extraMeta = '';
      if (e.kind === 'item' && typeof resolveItemOwnershipTimeline === 'function') {
        const tl = resolveItemOwnershipTimeline(e, S.entities);
        const cur = tl?.currentHolder(S.chapters.length || 1);
        if (cur) extraMeta = `<div class="ent-meta-pills" data-i18n-skip><span class="tag tag-jade">当前持有：${esc(cur.holderName)}</span></div>`;
      }
      return `<article class="ent cur-card cur-tablet-card cur-kind-${e.kind} ${e.aiMade ? 'ai-made' : ''}">
        <div class="ent-top">
          ${e.portrait ? `<div class="ent-avatar" data-i18n-skip><img src="${esc(e.portrait)}" alt="${esc(e.name)}"></div>` : `<div class="ent-ico ${e.kind}">${meta.ico}</div>`}
          <div style="min-width:0;flex:1">
            <div class="small muted">${esc(meta.label)}</div>
            <h4 data-i18n-skip>${esc(e.name)}</h4>
          </div>
          ${badgeHtml}
        </div>
        ${extraMeta}
        <p data-i18n-skip>${esc(e.description || '（暂无描述）')}</p>
        ${footHtml}
      </article>`;
    }).join('')}
  </div>`;
  bindEntityCards();
}

/* ---------- 绑定 ---------- */
function bindWorld() {
  $$('#wo-kinds button').forEach(b => b.onclick = () => {
    _worldFilter = b.dataset.k;
    $$('#wo-kinds button').forEach(x => x.classList.toggle('on', x === b));
    renderEntities();
  });

  const q = $('#wo-q');
  q.oninput = debounce(() => {
    _worldQuery = q.value;
    renderEntities();
  }, 180);

  $('#wo-add').onclick = () => entityDialog();

  $$('[data-gen]').forEach(b => b.onclick = () => genKind(b.dataset.gen));
  $('[data-gen-all]').onclick = () => aiSeedWorld();

  refreshAdvice();
}

/* ---------- 实体卡片按钮 ---------- */
function bindEntityCards() {
  $$('[data-confirm-ent]').forEach(b => b.onclick = async () => {
    const id = +b.dataset.confirmEnt;
    if (typeof confirmEntity === 'function') {
      try { await confirmEntity(id); } catch (error) { toast(error.message, 'warn'); return; }
    } else {
      const e = S.entities.find(x => x.id === id);
      if (e) {
        e.authority = 'user_confirmed';
        e.status = 'confirmed';
        e.confirmedAt = now();
        e.updatedAt = now();
        await dbPut('entities', e);
      }
    }
    await loadNovelData();
    renderView('world');
    toast('已确认为正式设定', 'ok');
  });

  $$('[data-dossier-ent]').forEach(b => b.onclick = () => {
    const id = +b.dataset.dossierEnt;
    if (_worldSelectedCharId !== id) _worldCharRefUrl = null;
    _worldSelectedCharId = id;
    _worldTab = 'characters';
    renderView('world');
  });

  $$('[data-jump-loc-map]').forEach(b => b.onclick = () => {
    _worldSelectedLocId = +b.dataset.jumpLocMap;
    _worldTab = 'map';
    renderView('world');
  });

  $$('[data-jump-fac]').forEach(b => b.onclick = () => {
    _worldHighlightFactionId = +b.dataset.jumpFac;
    _worldTab = 'factions';
    renderView('world');
  });

  $$('[data-jump-item]').forEach(b => b.onclick = () => {
    _worldHighlightItemId = +b.dataset.jumpItem;
    _worldTab = 'items';
    renderView('world');
  });

  $$('[data-view-ent]').forEach(b => b.onclick = () => {
    const e = S.entities.find(x => x.id === +b.dataset.viewEnt);
    if (e) openEntityShowcaseModal(e);
  });

  $$('[data-ai-ent]').forEach(b => b.onclick = () => {
    const e = S.entities.find(x => x.id === +b.dataset.aiEnt);
    if (e) aiExpandEntity(e);
  });

  $$('[data-del-ent]').forEach(b => b.onclick = () => {
    const e = S.entities.find(x => x.id === +b.dataset.delEnt);
    if (!e) return;
    confirmDialog('删除设定', `确定删除「${esc(e.name)}」？`, async () => {
      await dbDel('entities', e.id);
      await loadNovelData();
      renderView('world');
      toast('已删除', 'ok');
    });
  });
}

function refreshAdvice() {
  const el = $('#wo-advice');
  if (!el) return;
  const cnt = k => S.entities.filter(e => e.kind === k).length;
  const gaps = [];
  if (cnt('character') < 3) gaps.push('人物偏少，情节会缺少支点');
  if (cnt('location')  < 2) gaps.push('地点不足，场景容易重复');
  if (cnt('rule')      < 2) gaps.push('核心规则未定义，力量体系会失稳');
  if (cnt('item')      < 1) gaps.push('缺少关键物品，缺乏叙事道具');
  el.textContent = gaps.length
    ? gaps.join('；') + '。'
    : '设定结构基本完整，可以开始推进正文。';
}

/* ---------- 定制生成一类设定：意图确认 → 生成预览 → 勾选入库 ---------- */
const WORLD_GEN_ROLES = {
  character: ['核心配角', '立体反派', '关键引路人', '灰色中间人', '市井小人物'],
  faction:   ['顶级皇朝 / 官方机构', '隐秘宗门 / 地下组织', '商业财团 / 商会', '异端反叛阵营'],
  location:  ['核心主舞台', '隐秘据点', '险地禁地', '日常落脚点'],
  item:      ['关键线索信物', '核心武器道具', '代价型奇物'],
  rule:      ['能力与力量法则', '社会秩序规矩', '禁忌与代价'],
  event:     ['旧案与隐情', '重大转折变故', '势力冲突事件']
};

/* ---------- 交互式百科词条展示模态窗（双向引用 + 快速跳转） ---------- */
function openEntityShowcaseModal(ent) {
  if (!ent) return;
  const meta = KINDS.find(x => x.k === ent.kind) || KINDS[0];
  const links = typeof resolveEntityBacklinks === 'function'
    ? resolveEntityBacklinks(ent, S.entities, S.chapters, S.outline)
    : { linkedEntities: [], chapters: [], outlineBeats: [] };
  const parentFaction = ent.factionId ? S.entities.find(x => x.id === Number(ent.factionId)) : null;

  openDialog({
    title: `${meta.label}百科图鉴 · ${ent.name}`,
    wide: true,
    okText: '编辑设定',
    cancelText: '关闭',
    body: `
      <div class="ws-showcase-modal">
        <div class="row" style="gap:16px;align-items:flex-start;flex-wrap:wrap">
          ${ent.portrait ? `<img src="${esc(ent.portrait)}" alt="${esc(ent.name)}" style="width:116px;height:154px;object-fit:cover;border-radius:10px;border:1px solid var(--line)">` : ''}
          <div style="flex:1;min-width:240px">
            <div class="row-wrap" style="margin-bottom:8px" data-i18n-skip>
              <span class="tag tag-jade">${esc(meta.label)}</span>
              ${ent.role ? `<span class="tag tag-line">${esc(ent.role)}</span>` : ''}
              ${ent.powerRank ? `<span class="tag tag-gild">${esc(ent.powerRank)}</span>` : ''}
              ${parentFaction ? `<button type="button" class="tag tag-line" data-jump-ent="${parentFaction.id}">${esc(parentFaction.name)}</button>` : ''}
            </div>
            <p class="ws-user-text" style="line-height:1.85;color:var(--ink)" data-i18n-skip>${esc(ent.description || '（暂无描述）')}</p>
            ${ent.appearance ? `<p class="small muted" style="margin-top:8px" data-i18n-skip><b>视觉形象：</b>${esc(ent.appearance)}</p>` : ''}
          </div>
        </div>
        <div class="hr"></div>
        <div style="display:grid;gap:12px">
          <div>
            <div class="sec-title" style="margin-bottom:6px">关联实体与互链 (${links.linkedEntities.length})</div>
            <div class="row-wrap">
              ${links.linkedEntities.length
                ? links.linkedEntities.map(le => `<button type="button" class="chip" data-jump-ent="${le.id}" data-i18n-skip>${esc(le.name)} · ${esc(kindLabel(le.kind))}</button>`).join('')
                : '<span class="small muted">尚未关联其他人物、势力或地点</span>'}
            </div>
          </div>
          <div class="grid-2">
            <div>
              <div class="sec-title" style="margin-bottom:6px">提及章节 (${links.chapters.length})</div>
              <div class="row-wrap">
                ${links.chapters.length
                  ? links.chapters.slice(0, 8).map(ch => `<button type="button" class="btn btn-sm btn-ghost" data-jump-ch="${ch.id}" data-i18n-skip>${esc(ch.title)}</button>`).join('')
                  : '<span class="small muted">正文中尚未提及</span>'}
              </div>
            </div>
            <div>
              <div class="sec-title" style="margin-bottom:6px">涉及大纲节点 (${links.outlineBeats.length})</div>
              <div class="row-wrap">
                ${links.outlineBeats.length
                  ? links.outlineBeats.slice(0, 8).map(ob => `<button type="button" class="btn btn-sm btn-ghost" data-jump-outline="${ob.id}" data-i18n-skip>${esc(ob.title)}</button>`).join('')
                  : '<span class="small muted">大纲中尚未涉及</span>'}
              </div>
            </div>
          </div>
        </div>
      </div>`,
    onOk: () => {
      setTimeout(() => entityDialog(ent), 20);
    }
  });

  const dlg = $('#dialog');
  $$('[data-jump-ent]', dlg).forEach(b => b.onclick = () => {
    const target = S.entities.find(x => x.id === Number(b.dataset.jumpEnt));
    if (target) openEntityShowcaseModal(target);
  });
  $$('[data-jump-ch]', dlg).forEach(b => b.onclick = () => {
    const ch = S.chapters.find(x => x.id === Number(b.dataset.jumpCh));
    if (ch) { closeDialog?.(); S.chapter = ch; go('write'); }
  });
  $$('[data-jump-outline]', dlg).forEach(b => b.onclick = () => {
    closeDialog?.();
    go('outline');
  });
}

function worldOnline() {
  return AI.cfg.provider === 'openai-compatible' && !!String(AI.cfg.endpoint || '').trim() && !!String(AI.cfg.model || '').trim();
}

function worldPreviewCandidatesDialog(novelId, meta, items, isOffline) {
  openDialog({
    title: `确认加入${meta.label}设定 · ${items.length} 条`,
    wide: true,
    okText: '确认加入世界观',
    body: `
      <div class="ai-hint" style="margin-bottom:12px">
        ${isOffline ? ICO.info : ICO.spark}
        <span>${isOffline
          ? '以下为本地示例模板，请按你的作品修改名称与描述，勾选确认后才会写入世界观。'
          : '请审阅以下候选设定，可直接修改名称与内容，取消勾选不需要的条目。'}</span>
      </div>
      <div class="gen-ent-list" id="wg-preview-list">
        ${items.map((e, i) => `
          <article class="gen-ent-card">
            <div class="gen-ent-head">
              <label class="gen-ent-check">
                <input type="checkbox" data-wg-pick="${i}" checked>
                <span class="tag tag-line">${esc((KINDS.find(x => x.k === (e.kind || meta.k)) || meta).label)}</span>
              </label>
              <input class="input gen-ent-name" data-wg-name="${i}" value="${esc(e.name || '')}" placeholder="设定名称">
            </div>
            <textarea class="textarea gen-ent-desc" rows="3" data-wg-desc="${i}" placeholder="设定描述">${esc(e.description || '')}</textarea>
          </article>`).join('')}
      </div>`,
    onOk: async () => {
      if (S.novel?.id !== novelId) { toast('已切换作品，未写入设定。', 'warn'); return; }
      const picked = $$('[data-wg-pick]', $('#dialog')).filter(el => el.checked).map(el => Number(el.dataset.wgPick));
      if (!picked.length) { toast('请至少勾选一条要加入的设定', 'warn'); return false; }
      let added = 0;
      for (const i of picked) {
        const name = String($(`[data-wg-name="${i}"]`, $('#dialog'))?.value || '').trim();
        const description = String($(`[data-wg-desc="${i}"]`, $('#dialog'))?.value || '').trim();
        if (!name) { toast('勾选的设定名称不能为空', 'err'); return false; }
        await dbAdd('entities', {
          novelId,
          kind: items[i].kind || meta.k,
          name,
          description,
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
      await touchNovel(novelId);
      await loadNovelData();
      if (S.view === 'world') renderView('world');
      else if (S.view === 'dash') renderView('dash');
      toast(`已确认加入 ${added} 条${meta.label}设定`, 'ok');
    }
  });
}

async function genKind(kind) {
  if (!S.novel) return;
  if (!S.ai.on) { toast('AI 功能已关闭，请在设置中开启。', 'warn'); return; }
  const novelId = S.novel.id;
  const meta = KINDS.find(x => x.k === kind) || KINDS[0];
  const online = worldOnline();
  const roles = WORLD_GEN_ROLES[kind] || [];
  let count = 1;
  let selectedRole = roles[0] || '';

  openDialog({
    title: `定制生成${meta.label}`,
    okText: online ? '开始生成候选' : '生成本地示例预览',
    okClass: online ? 'btn-primary' : 'btn',
    body: `
      <div class="ai-hint" style="margin-bottom:14px">
        ${online ? ICO.spark : ICO.info}
        <span>${online
          ? `将使用当前模型（${esc(AI.cfg.model)}）结合《${esc(S.novel.title)}》已有设定生成候选，确认后才会加入世界观。`
          : '尚未连接 AI 模型。连接后才能贴合你的剧情定制生成；现在继续只会展示本地示例供你修改确认，绝不自动写入。'}</span>
        ${online ? '' : '<button type="button" class="btn btn-primary btn-sm" id="wg-go-settings" style="margin-left:auto;flex-shrink:0">连接模型</button>'}
      </div>
      ${roles.length ? `<div class="field">
        <label class="label">${esc(meta.label)}定位（点击快速填入）</label>
        <div class="chips" id="wg-roles">${roles.map((r, i) => `<button type="button" class="chip${i === 0 ? ' on' : ''}" data-wg-role="${esc(r)}">${esc(r)}</button>`).join('')}</div>
      </div>` : ''}
      <div class="field">
        <label class="label">生成数量</label>
        <div class="seg" id="wg-count" style="width:100%">
          <button type="button" class="on" data-n="1" style="flex:1">1 条（精雕）</button>
          <button type="button" data-n="2" style="flex:1">2 条</button>
          <button type="button" data-n="3" style="flex:1">3 条</button>
        </div>
      </div>
      <div class="field">
        <label class="label" for="wg-note">具体要求（选填）</label>
        <textarea class="textarea" id="wg-note" rows="3" placeholder="写下你想要的身份、矛盾、秘密或剧情作用；留空则结合已有大纲和设定自动构思…"></textarea>
      </div>`,
    onOk: async () => {
      const note = dv('#wg-note');
      if (online) {
        const parts = [`为作品《${S.novel.title}》设计 ${count} 条具体可用的${meta.label}设定。`];
        if (selectedRole) parts.push(`定位倾向：${selectedRole}。`);
        if (note) parts.push(`作者具体要求：${note}`);
        parts.push('写清特点、动机或用途、限制以及情节作用，不要与已有设定重名。');
        const instruction = parts.join('\n');
        closeDialog();
        const items = [];
        try {
          toast(`正在用 ${AI.cfg.model} 生成${meta.label}候选…`);
          for (let i = 0; i < count; i++) {
            const extra = count > 1 ? `\n（共需 ${count} 条，这是第 ${i + 1} 条，与前面明显不同${items.length ? '，已生成：' + items.map(x => x.name).join('、') : ''}）` : '';
            const cand = await COLLAB.compose(novelId, { instruction: instruction + extra, type: kind, length: 'auto' });
            items.push({ kind, name: cand.title || `${meta.label} ${i + 1}`, description: cand.text || '' });
          }
          if (S.novel?.id !== novelId || !items.length) return;
          worldPreviewCandidatesDialog(novelId, meta, items, false);
        } catch (err) {
          if (err?.code !== 'AI_CANCELLED') toast('生成失败：' + (err.message || err), 'err');
        }
        return false;
      }

      const ents = genEntities({ novelTitle: S.novel.title, premise: note || S.novel.description }, kind, Math.max(count + 2, 4));
      const fresh = ents.filter(e => !S.entities.some(x => x.name === e.name)).slice(0, count);
      if (!fresh.length) { toast('已有同名的' + meta.label + '，换个要求再试', 'err'); return false; }
      closeDialog();
      worldPreviewCandidatesDialog(novelId, meta, fresh.map(e => ({ kind, name: e.name, description: e.description })), true);
      return false;
    }
  });

  const goSet = $('#wg-go-settings');
  if (goSet) goSet.onclick = () => { closeDialog(); navigateAfterEditorSave('settings'); };
  $$('#wg-roles button').forEach(b => b.onclick = () => {
    const active = b.classList.contains('on');
    $$('#wg-roles button').forEach(x => x.classList.remove('on'));
    if (!active) { b.classList.add('on'); selectedRole = b.dataset.wgRole; }
    else selectedRole = '';
  });
  $$('#wg-count button').forEach(b => b.onclick = () => {
    count = Number(b.dataset.n) || 1;
    $$('#wg-count button').forEach(x => x.classList.toggle('on', x === b));
  });
}

/* ---------- 手动添加 / 编辑实体 ---------- */
async function entityDialog(ent) {
  if (!S.novel) {
    await quickStartNovel();
    await refreshNovelSwitch();
  }
  let kind = ent ? ent.kind : 'character';
  const isEdit = !!ent;
  const candidate = isEdit && isUnconfirmedEntity(ent);

  openDialog({
    title: isEdit ? '编辑设定' : '新建设定',
    okText: candidate ? '保存候选' : isEdit ? '保存' : '添加',
    body: `
      <div class="field">
        <label class="label">类别</label>
        <div class="seg" id="en-kinds" style="width:100%;flex-wrap:wrap">
          ${KINDS.map(x => `<button class="${x.k === kind ? 'on' : ''}" data-k="${x.k}" style="flex:1">${x.label}</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <label class="label">名称 <span class="req">*</span></label>
        <input class="input" id="en-name" value="${esc(ent?.name || '')}" placeholder="例：沈砚舟 / 碎星渡 / 共鸣法则">
      </div>
      <div class="field">
        <label class="label">描述</label>
        <textarea class="textarea" id="en-desc" rows="5" placeholder="外貌、来历、用途，或它在故事中承担的作用。">${esc(ent?.description || '')}</textarea>
        <button class="btn btn-ai btn-sm" data-ai-edit="en-desc" style="margin-top:8px">按要求修改 / 扩展设定</button>
      </div>
      ${candidate && ent.evidence?.length ? `<details><summary>查看原文证据</summary>${ent.evidence.map(e=>`<p>${esc(S.chapters.find(c=>c.id===e.sourceChapterId)?.title || '来源章节已删除')}</p><blockquote data-i18n-skip>${esc(e.sourceQuote||'')}</blockquote>`).join('')}</details>` : ''}
      ${isEdit ? '' : `<button class="btn btn-ai" id="en-ai" style="margin-top:4px">${ICO.spark}让 AI 起草描述</button>`}`,
    onOk: async () => {
      const name = dv('#en-name');
      if (!name) { toast('请填写名称', 'err'); return false; }
      const description = dv('#en-desc');

      if (isEdit) {
        const saved = await dbUpdateExisting('entities',ent.id,current=>({...current,kind,name,description,updatedAt:now()}));
        if (!saved) { toast('该设定已删除', 'warn'); return false; }
        Object.assign(ent,saved);
        toast('已保存', 'ok');
        if (!candidate && typeof invalidateEntityDependencies === 'function') await invalidateEntityDependencies(ent);
      } else {
        await dbAdd('entities', {
          novelId: S.novel.id, kind, name, description,
          origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed',
          createdAt: now(), updatedAt: now()
        });
        await touchNovel();
        toast('已添加', 'ok');
      }
      await loadNovelData();
      renderView('world');
    }
  });

  $$('#en-kinds button').forEach(b => b.onclick = () => {
    kind = b.dataset.k;
    $$('#en-kinds button').forEach(x => x.classList.toggle('on', x === b));
  });

  const ai = $('#en-ai');
  if (ai) ai.onclick = () => {
    const name = dv('#en-name') || '无名';
    if(AI.cfg.provider==='openai-compatible')return draftIntoField($('#en-desc'),`为「${name}」起草${(KINDS.find(x=>x.k===kind)||KINDS[0]).label}描述，结合已有作品规则与作者要求，写具体信息和情节作用。`);
    const set = genEntities({ novelTitle: S.novel.title }, kind, 1)[0];
    $('#en-desc').value = set ? set.description : '';
  };
}

/* ---------- AI 扩写单条设定 ---------- */
async function aiExpandEntity(ent) {
  const panel = $('#ai-panel-body', $('#view-world'));
  if (!panel) return;
  const sec = document.createElement('div');
  sec.innerHTML = `<div class="sec-head"><span class="sec-title">扩写 · ${esc(ent.name)}</span>
    <button class="btn btn-sm btn-ghost" data-clr>清除</button></div><div id="ee-out"></div>`;
  panel.prepend(sec);
  sec.querySelector('[data-clr]').onclick = () => sec.remove();
  const out = $('#ee-out', sec);
  panel.scrollTop = 0;

  const label = (KINDS.find(x => x.k === ent.kind) || KINDS[0]).label;
  await runAI({
    container: out,
    intent: 'entity-expand',
    ctx: { selection: ent.description || ent.name, entityName: ent.name, kind: ent.kind },
    label: '正在扩写' + label,
    onDone: (text) => {
      out.innerHTML = candsHtml([{ text, label: '扩写后' }], { idPrefix: 'ent' });
      bindCand(out, async (t) => {
        const saved = await dbUpdateExisting('entities',ent.id,current=>({...current,description:t,updatedAt:now()}));
        if (!saved) { toast('该设定已删除', 'warn'); return; }
        Object.assign(ent,saved);
        await loadNovelData();
        toast('描述已更新', 'ok');
        if (!isUnconfirmedEntity(ent) && typeof invalidateEntityDependencies === 'function') await invalidateEntityDependencies(ent);
        renderEntities();
      });
    }
  });
}
