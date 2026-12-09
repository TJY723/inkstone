/* ============================================================
   16b — 视图：一键开书 · 自由词条拼装工坊
   多维 2 级分类词条（支持末世+都市+系统+异能任意混搭） + 每个维度独立自定义词条
   + 18 套热门爆款灵感一键填入 + 世界观/地图优先的 4 步出书流水线
   ============================================================ */

let _quickCat = 'all';
let _quickShowAll = false;
let _quickShowKits = false;
let _quickSaveTimer = null;
const _quickOpenGroups = new Set(['world:urban', 'world:apoc', 'cheat:sys', 'cheat:power', 'lead:personality', 'hook:action', 'romance:rel', 'style:craft']);

function quickQuote(text) {
  const s = String(text || '').trim();
  if (!s) return '';
  return s.startsWith('“') ? s : `“${s}”`;
}

function quickHookList(g) {
  return String(g?.tags?.custom || '').split(/[、,，\s]+/).map(s => s.trim()).filter(Boolean);
}

VIEWS.quick = {
  title: '一键开书',

  render() {
    const box = $('#view-quick');
    if (!box) return;
    if (!S.novel) {
      box.innerHTML = `<div class="wrap wrap-narrow">${emptyBox(ICO.book, '先准备一部作品', '新建作品后，可以像搭积木一样自由混搭世界观、系统与爽点词条。',
        '<button class="btn btn-primary btn-lg" id="qk-new-novel">新建作品</button>')}</div>`;
      const nb = $('#qk-new-novel');
      if (nb) nb.onclick = () => novelDialog();
      return;
    }

    const novelId = S.novel.id;
    const g = GEN.state(S.novel);
    const t = g.tags || {};
    const mix = typeof normalizeTraitMix === 'function' ? normalizeTraitMix(g.traitMix, t) : {};
    const recipeChips = typeof traitMixerSummaryChips === 'function' ? traitMixerSummaryChips(mix, t) : [];
    const dims = typeof TRAIT_MIXER_DIMENSIONS !== 'undefined' ? TRAIT_MIXER_DIMENSIONS : [];

    const connected = AI.cfg.provider === 'openai-compatible' && !!String(AI.cfg.endpoint || '').trim() && !!String(AI.cfg.model || '').trim();
    const kits = typeof STORY_KITS !== 'undefined' ? STORY_KITS : [];
    const cats = typeof STORY_KIT_CATEGORIES !== 'undefined' ? STORY_KIT_CATEGORIES : [];
    const opts = typeof QUICK_OPTIONS !== 'undefined' ? QUICK_OPTIONS : { lead: [], cheat: [], romance: [], hook: [], rhythm: [] };
    const scales = typeof QUICK_SCALES !== 'undefined' ? QUICK_SCALES : [];
    const presets = typeof WRITING_PRESETS !== 'undefined' ? WRITING_PRESETS : [];
    const antiLevels = typeof ANTI_AI_LEVELS !== 'undefined' ? ANTI_AI_LEVELS : [];

    const allKitsInCat = _quickCat === 'all' ? kits : kits.filter(k => k.category === _quickCat);
    const featuredIds = ['daily-intel-rich', 'ice-apoc-hoard', 'mindread-family', 'mortal-xianxia', 'exile-hoard-heroine', 'highway-survival'];
    let visibleKits = allKitsInCat;
    const canCollapse = _quickCat === 'all' && allKitsInCat.length > 6;
    if (canCollapse && !_quickShowAll) {
      const picked = featuredIds.map(id => kits.find(k => k.id === id)).filter(Boolean);
      const active = kits.find(k => k.id === g.kitId);
      if (active && !picked.some(k => k.id === active.id)) picked[picked.length - 1] = active;
      visibleKits = picked.length ? picked : allKitsInCat.slice(0, 6);
    }

    const activeKit = kits.find(k => k.id === g.kitId) || null;
    const activeStyle = presets.find(p => p.id === (g.styleId || 'author')) || presets[0] || {};
    const activeAnti = g.antiAiLevel || 'standard';
    const activeRhythm = t.platform === '番茄短剧化' || g.pace === 'fast'
      ? 'tomato'
      : g.pace === 'slow' || t.tone === '温馨治愈' || t.tone === '虐恋'
        ? 'immersive'
        : 'qidian';

    const featuredStyleIds = ['binge', 'webnovel', 'plain', 'female', 'xianxia', 'dialogue', 'suspense', 'terse', 'cozy', 'dark'];
    const featuredStyles = featuredStyleIds.map(id => presets.find(p => p.id === id)).filter(Boolean);

    const doneChapters = g.chapters.filter(c => c.status === 'done').length;
    const hasSetting = !!String(g.setting || '').trim();
    const hasOutline = !!String(g.outline || '').trim();
    const hasChapters = g.chapters.length > 0;
    const confirmedLocs = S.entities.filter(e => e.kind === 'location' && (typeof isUnconfirmedEntity !== 'function' || !isUnconfirmedEntity(e))).length;
    const hasMapOrSystem = confirmedLocs > 0 || (S.novel.worldSystem?.tiers?.length || 0) > 0;
    const running = GEN.runtime.running && GEN.runtime.novelId === novelId;

    box.innerHTML = `<div class="qk-wrap">
      <header class="qk-head">
        <div class="qk-head-copy">
          <h1>自由词条拼装工坊</h1>
          <p>任意混搭世界背景、系统分类、异能宝物与核心爽点，每个维度都能添加自定义词条。先定设定与世界舆图，再定大纲，最后生成章节。</p>
        </div>
        <div class="qk-head-acts">
          <div class="qk-mode-switch" role="group" aria-label="创作模式切换">
            <button type="button" class="qk-mode-btn on" aria-pressed="true">快捷拼装</button>
            <button type="button" class="qk-mode-btn" id="qk-to-pro" aria-pressed="false">专业精调</button>
          </div>
          <button type="button" class="btn" id="qk-model-btn" title="切换或连接 AI 模型">
            ${ICO.spark}<span ${connected ? 'data-i18n-skip' : ''}>${connected ? esc(AI.cfg.model) : '连接 AI 模型'}</span>
          </button>
        </div>
      </header>

      <!-- 渐进式 4 灵感入口（一句话 / 角色 / 关系 / 法则） -->
      <section class="dash-spark-grid" aria-label="渐进式灵感入口">
        <button type="button" class="dash-spark-card" data-qk-spark="sentence"><div class="dash-spark-ico">${ICO.spark}</div><div class="dash-spark-txt"><b>从一句话推演</b><span>只写一句脑洞，长出整套角色与舞台</span></div></button>
        <button type="button" class="dash-spark-card" data-qk-spark="character"><div class="dash-spark-ico">${ICO.user}</div><div class="dash-spark-txt"><b>从角色出发</b><span>先定一位主角，外挂与矛盾自然生长</span></div></button>
        <button type="button" class="dash-spark-card" data-qk-spark="relationship"><div class="dash-spark-ico">${ICO.flow}</div><div class="dash-spark-txt"><b>从关系出发</b><span>用师徒、死敌或羁绊撑起开局</span></div></button>
        <button type="button" class="dash-spark-card" data-qk-spark="worldrule"><div class="dash-spark-ico">${ICO.scale}</div><div class="dash-spark-txt"><b>从法则出发</b><span>先立奇特世界规则，再演化众生百态</span></div></button>
      </section>

      <!-- Live Recipe Bar: 当前词条配方 -->
      <section class="qk-recipe-card" aria-label="当前故事配方">
        <div class="qk-recipe-head">
          <div class="qk-recipe-title">
            <span class="qk-recipe-badge">${ICO.spark}<span>当前故事配方</span></span>
            <span class="tag tag-line tnum">已选 ${recipeChips.length} 项</span>
            ${activeKit ? `<span class="tag tag-jade" data-i18n-skip>灵感基底：${esc(activeKit.title)}</span>` : ''}
          </div>
          <div class="row-wrap">
            <button type="button" class="btn btn-sm" id="qk-toggle-kits">${ICO.wand}${_quickShowKits ? '收起爆款灵感库' : `从 ${kits.length} 套爆款灵感填入`}</button>
            <button type="button" class="btn btn-sm btn-primary" id="qk-synth-top">${ICO.spark}按词条自动拼一句</button>
            ${recipeChips.length ? '<button type="button" class="btn btn-sm btn-ghost" id="qk-clear-mix">清空重配</button>' : ''}
          </div>
        </div>
        <div class="qk-recipe-body">
          ${recipeChips.length
            ? `<div class="qk-recipe-pills">
                ${recipeChips.map(c => `<button type="button" class="qk-recipe-pill ${c.custom ? 'custom' : ''}" data-qk-rm-dim="${esc(c.dimId)}" data-qk-rm-val="${esc(c.label)}" data-qk-rm-custom="${c.custom ? '1' : '0'}" title="点击移除此词条">
                  <span class="qk-recipe-dim">${esc(c.dimLabel.slice(0, 4))}</span>
                  <span class="${c.custom ? 'qk-custom-pill-txt' : ''}" ${c.custom ? 'data-i18n-skip' : ''}>${esc(c.label)}</span>
                  ${c.custom ? '<span class="qk-custom-badge">自定义</span>' : ''}
                  <span class="qk-pill-x" aria-hidden="true">×</span>
                </button>`).join('')}
              </div>`
            : '<p class="qk-recipe-empty">在下方点击任意词条即可开始混搭，例如：<b>极寒冰河 + 现代都市 + 消费返现系统 + 全家读心术</b>；每个维度都可以输入自定义词条。</p>'}
        </div>
      </section>

      <!-- Collapsible 18 Hot Story Kits Library -->
      ${_quickShowKits ? `<section class="qk-section qk-kits-drawer">
        <div class="qk-sec-head">
          <div>
            <h2>爆款灵感库（点一下自动填入上方词条，可继续任意混搭）</h2>
            <p>不知道怎么搭配时，先套一套热门配方，再在下面增删或加入自定义词条。</p>
          </div>
        </div>
        <div class="qk-cats" role="tablist" aria-label="热门题材频道">
          ${cats.map(c => `<button type="button" class="qk-cat ${_quickCat === c.id ? 'on' : ''}" data-qk-cat="${esc(c.id)}">${esc(c.label)}</button>`).join('')}
        </div>
        <div class="qk-kit-grid">
          ${visibleKits.map(kit => {
            const on = g.kitId === kit.id;
            return `<button type="button" class="qk-kit ${on ? 'on' : ''}" data-qk-kit="${esc(kit.id)}" aria-pressed="${on}">
              <div class="qk-kit-top">
                <span class="qk-kit-badge">${esc(kit.badge)}</span>
                ${on ? '<span class="qk-kit-check">已填入 ✓</span>' : ''}
              </div>
              <b class="qk-kit-title">${esc(kit.title)}</b>
              <p class="qk-kit-tag">${esc(kit.tagline)}</p>
              ${Array.isArray(kit.highlights) && kit.highlights.length ? `<div class="qk-kit-chips">${kit.highlights.map(h => `<span>${esc(h)}</span>`).join('')}</div>` : ''}
              <blockquote class="qk-kit-sample" data-i18n-skip>${esc(quickQuote(kit.sample))}</blockquote>
            </button>`;
          }).join('')}
        </div>
        ${canCollapse ? `<div class="qk-more-row">
          <button type="button" class="btn" id="qk-toggle-all">${_quickShowAll ? '收起部分模板' : `展开全部 ${allKitsInCat.length} 套爆款模板`}</button>
        </div>` : ''}
      </section>` : ''}

      <!-- Section 1: 6-Dimension Hierarchical Trait Mixer -->
      <section class="qk-section" id="qk-step-2">
        <div class="qk-sec-head">
          <div>
            <h2>1. 自由词条搭配与自定义（跨界混搭 · 二级分类）</h2>
            <p>点开大类可选更细的子分类，所有维度都可以随时添加自己的自定义词条。</p>
          </div>
        </div>

        <div class="qk-mixer-grid">
          ${dims.map(dim => {
            const pickedBuilt = mix[dim.id] || [];
            const pickedCustom = mix[dim.id + 'Custom'] || [];
            const totalPicked = pickedBuilt.length + pickedCustom.length;
            return `<article class="qk-dim-card" data-dim-card="${esc(dim.id)}">
              <header class="qk-dim-head">
                <div>
                  <h3>${esc(dim.label)}</h3>
                  <p>${esc(dim.hint)}</p>
                </div>
                <span class="tag ${totalPicked ? 'tag-jade' : 'tag-line'} tnum">已选 ${totalPicked}</span>
              </header>

              ${dim.groups.length > 1 ? `<div class="qk-group-tabs" role="group" aria-label="${esc(dim.label)}">
                ${dim.groups.map(gr => {
                  const key = `${dim.id}:${gr.id}`;
                  const isOpen = _quickOpenGroups.has(key);
                  const grCount = gr.subs.filter(s => pickedBuilt.includes(s)).length;
                  return `<button type="button" class="qk-group-tab ${isOpen ? 'open' : ''} ${grCount ? 'has-pick' : ''}" data-qk-group="${esc(key)}" aria-expanded="${isOpen}">
                    <span>${esc(gr.label)}</span>
                    ${grCount ? `<span class="qk-group-cnt tnum">${grCount}</span>` : ''}
                  </button>`;
                }).join('')}
              </div>` : ''}

              <div class="qk-group-panels">
                ${dim.groups.map(gr => {
                  const key = `${dim.id}:${gr.id}`;
                  const isOpen = dim.groups.length === 1 || _quickOpenGroups.has(key);
                  if (!isOpen) return '';
                  return `<div class="qk-sub-tray">
                    ${dim.groups.length > 1 ? `<div class="qk-sub-label">${esc(gr.label)}</div>` : ''}
                    <div class="qk-opt-pills">
                      ${gr.subs.map(sub => {
                        const on = pickedBuilt.includes(sub);
                        return `<button type="button" class="qk-pill ${on ? 'on' : ''}" data-qk-trait-dim="${esc(dim.id)}" data-qk-trait-val="${esc(sub)}" aria-pressed="${on}">${esc(sub)}</button>`;
                      }).join('')}
                    </div>
                  </div>`;
                }).join('')}
              </div>

              ${pickedCustom.length ? `<div class="qk-custom-list">
                <span class="qk-sub-label">本维度自定义词条</span>
                <div class="qk-opt-pills">
                  ${pickedCustom.map(item => `<button type="button" class="qk-pill custom on" data-qk-rm-dim="${esc(dim.id)}" data-qk-rm-val="${esc(item)}" data-qk-rm-custom="1" title="点击移除">
                    <span class="qk-custom-pill-txt" data-i18n-skip>${esc(item)}</span>
                    <span class="qk-pill-x" aria-hidden="true">×</span>
                  </button>`).join('')}
                </div>
              </div>` : ''}

              <div class="qk-custom-add">
                <input class="input qk-custom-input" data-qk-custom-input="${esc(dim.id)}" placeholder="${esc(dim.customPlaceholder || '输入自定义词条，逗号分隔或回车添加…')}">
                <button type="button" class="btn btn-sm" data-qk-custom-btn="${esc(dim.id)}">${ICO.plus}自定义词条</button>
              </div>
            </article>`;
          }).join('')}
        </div>
      </section>

      <!-- Section 2: 节奏、文风与梗概确认 -->
      <section class="qk-section">
        <div class="qk-sec-head">
          <div>
            <h2>2. 文风口味、篇幅与开局梗概</h2>
            <p>选好阅读节奏与去 AI 味强度，确认梗概后即可按顺序打造世界观、地图与大纲。</p>
          </div>
        </div>

        <div class="qk-sheet">
          <div class="qk-field">
            <label class="label">阅读节奏与追读风格</label>
            <div class="qk-rhythm-grid">
              ${opts.rhythm.map(r => `<button type="button" class="qk-scale ${activeRhythm === r.id ? 'on' : ''}" data-qk-rhythm="${esc(r.id)}" aria-pressed="${activeRhythm === r.id}">
                <b>${esc(r.label)}</b>
                <span>${esc(r.desc)}</span>
              </button>`).join('')}
            </div>
          </div>

          <div class="qk-divider"></div>

          <div class="qk-field">
            <div class="qk-field-bar">
              <label class="label mb-0" for="qk-style-select">文风口味与去 AI 味</label>
              <div class="qk-anti-seg" role="group" aria-label="去 AI 味强度">
                ${antiLevels.map(lv => `<button type="button" class="qk-seg-btn ${activeAnti === lv.id ? 'on' : ''}" data-qk-anti="${esc(lv.id)}">${esc(lv.id === 'off' ? '不去味' : lv.label)}</button>`).join('')}
              </div>
            </div>
            <div class="qk-style-pills">
              ${featuredStyles.map(st => `<button type="button" class="qk-pill ${activeStyle.id === st.id ? 'on' : ''}" data-qk-style="${esc(st.id)}">${esc(st.label)}</button>`).join('')}
              <select class="select qk-style-more" id="qk-style-select" aria-label="全部 20 种文风">
                ${presets.map(p => `<option value="${esc(p.id)}" ${p.id === activeStyle.id ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}
              </select>
            </div>
            <div class="qk-sample-box">
              <div class="qk-sample-meta">
                <b>${esc(activeStyle.label || '')}</b>
                <span>${esc(activeStyle.description || '')}</span>
              </div>
              ${activeStyle.sample ? `<p class="qk-sample-line" data-i18n-skip>${esc(quickQuote(activeStyle.sample))}</p>` : ''}
            </div>
          </div>

          <div class="qk-divider"></div>

          <div class="qk-field">
            <label class="label">打算写多长？</label>
            <div class="qk-scales">
              ${scales.map(sc => {
                const on = Number(g.chapterCount) === sc.count;
                return `<button type="button" class="qk-scale ${on ? 'on' : ''}" data-qk-scale="${esc(sc.id)}" aria-pressed="${on}">
                  <b>${esc(sc.label)}</b>
                  <span>${esc(sc.note)}</span>
                </button>`;
              }).join('')}
            </div>
          </div>

          <div class="qk-divider"></div>

          <div class="qk-field">
            <div class="qk-field-bar">
              <label class="label mb-0" for="qk-seed">开局故事梗概（点击上方词条后可一键合成，也可直接编辑）</label>
              <div class="row-wrap">
                <button type="button" class="btn btn-sm" id="qk-synth-seed">${ICO.spark}按选项自动拼一句话</button>
                <button type="button" class="btn btn-sm" id="qk-roll-seed">${ICO.refresh}换一个脑洞</button>
                <button type="button" class="btn btn-sm btn-ghost" id="qk-ask-agent">让 AI 聊方向</button>
              </div>
            </div>
            <textarea class="textarea qk-seed-input" id="qk-seed" rows="4" placeholder="选好上面词条后点「按选项自动拼一句话」，或直接写一句你最想看的开局画面…">${esc(g.seed || '')}</textarea>
          </div>
        </div>
      </section>

      <!-- Section 3: 世界优先的 4 步出书流水线 -->
      <section class="qk-section">
        <div class="qk-sec-head">
          <div>
            <h2>3. 按顺序出书（先立世界、画地图、建能力表与大纲，最后生成正文）</h2>
            <p>所有词条配方都会进入生成指令。世界观与地图建好后，每章都会明确发生在具体地点并校验角色状态。</p>
          </div>
          <button type="button" class="btn btn-primary btn-lg" id="qk-run-plan" ${running ? 'disabled' : ''}>${ICO.spark}一键生成设定 + 全书大纲</button>
        </div>

        <div id="qk-progress" class="flow-progress" role="status" aria-live="polite"></div>
        <div id="qk-error" class="flow-error" role="alert">${esc(g.error || '')}</div>
        ${!connected ? `<div class="qk-offline-banner">
          ${ICO.info}
          <span>当前尚未连接 AI 模型。点右上角「连接 AI 模型」填入 DeepSeek / OpenAI 兼容密钥后，就能按你拼好的词条配方一键出书。</span>
          <button type="button" class="btn btn-primary btn-sm" id="qk-connect-now">去连接模型</button>
        </div>` : ''}

        <div class="qk-stages">
          <article class="qk-stage ${hasSetting ? 'done' : 'active'}">
            <div class="qk-stage-head">
              <div class="qk-stage-title">
                <span class="qk-stage-num">${hasSetting ? '✓' : '1'}</span>
                <div>
                  <h3>第一步 · 人物与世界设定</h3>
                  <p>按自由词条配方立住主角外挂、核心反派、势力规则与特殊设定。</p>
                </div>
              </div>
              <button type="button" class="btn ${hasSetting ? '' : 'btn-primary'}" data-qk-run="setting" ${running ? 'disabled' : ''}>${ICO.spark}${hasSetting ? '重新生成设定' : '生成人物与设定'}</button>
            </div>
            ${hasSetting ? `<div class="qk-stage-body">
              <textarea class="textarea qk-stage-ta" id="qk-setting-text" rows="6">${esc(g.setting)}</textarea>
            </div>` : ''}
          </article>

          <article class="qk-stage ${hasMapOrSystem ? 'done' : hasSetting ? 'active' : ''}">
            <div class="qk-stage-head">
              <div class="qk-stage-title">
                <span class="qk-stage-num">${hasMapOrSystem ? '✓' : '2'}</span>
                <div>
                  <h3>第二步 · 搭建世界舆图、能力体系表与角色档案</h3>
                  <p>生成章节前，先在可视化世界观工作室铺好地图地点、力量阶位、物品归属与角色肖像。</p>
                </div>
              </div>
              <div class="row-wrap">
                <button type="button" class="btn" id="qk-open-map">${ICO.pin}打开世界舆图</button>
                <button type="button" class="btn" id="qk-open-abilities">${ICO.flow}能力与特殊设定图</button>
                <button type="button" class="btn" id="qk-open-chars">${ICO.user}角色专属档案</button>
              </div>
            </div>
          </article>

          <article class="qk-stage ${hasChapters ? 'done' : hasSetting ? 'active' : ''}">
            <div class="qk-stage-head">
              <div class="qk-stage-title">
                <span class="qk-stage-num">${hasChapters ? '✓' : '3'}</span>
                <div>
                  <h3>第三步 · 全书大纲与分章目录</h3>
                  <p>排清每章故事节拍与发生地点，确认满意后再动笔生成正文。</p>
                </div>
              </div>
              <div class="row-wrap">
                <button type="button" class="btn ${hasSetting && !hasOutline ? 'btn-primary' : ''}" data-qk-run="outline" ${running ? 'disabled' : ''}>${ICO.spark}${hasOutline ? '重写全书大纲' : '生成全书大纲'}</button>
                <button type="button" class="btn ${hasOutline && !hasChapters ? 'btn-primary' : ''}" data-qk-run="chapters" ${running ? 'disabled' : ''}>${ICO.spark}${hasChapters ? '重拆章节目录' : '拆出分章目录'}</button>
              </div>
            </div>
            ${hasOutline ? `<div class="qk-stage-body">
              <label class="label" for="qk-outline-text">全书故事大纲（可直接改字）</label>
              <textarea class="textarea qk-stage-ta" id="qk-outline-text" rows="6">${esc(g.outline)}</textarea>
            </div>` : ''}
            ${hasChapters ? `<div class="qk-stage-body">
              <div class="qk-ch-head">
                <span class="sec-title">已规划 ${g.chapters.length} 章目录</span>
                <button type="button" class="btn btn-sm btn-ghost" id="qk-open-outline-view">去大纲页精细管理 ${ICO.arrow}</button>
              </div>
              <div class="qk-ch-preview">
                ${g.chapters.slice(0, 12).map((c, i) => `<div class="qk-ch-item">
                  <span class="qk-ch-idx">${String(i + 1).padStart(2, '0')}</span>
                  <div>
                    <b data-i18n-skip>${esc(c.title)}</b>
                    <p data-i18n-skip>${esc((c.summary || '').slice(0, 110))}</p>
                  </div>
                </div>`).join('')}
                ${g.chapters.length > 12 ? `<p class="small muted">还有 ${g.chapters.length - 12} 章，可在「大纲」或「专业精调」查看全部。</p>` : ''}
              </div>
            </div>` : ''}
          </article>

          <article class="qk-stage ${doneChapters > 0 && doneChapters === g.chapters.length ? 'done' : hasChapters ? 'active' : 'locked'}">
            <div class="qk-stage-head">
              <div class="qk-stage-title">
                <span class="qk-stage-num">${doneChapters > 0 && doneChapters === g.chapters.length ? '✓' : '4'}</span>
                <div>
                  <h3>第四步 · 最后生成章节正文</h3>
                  <p>${hasChapters ? `已完成 ${doneChapters} / ${g.chapters.length} 章，生成时自动带入角色台账、能力表与地点约束。` : '请先完成上面的设定与分章大纲，章节正文放在最后一步生成。'}</p>
                </div>
              </div>
              ${hasChapters ? `<div class="row-wrap">
                <button type="button" class="btn btn-primary" id="qk-run-body" ${running ? 'disabled' : ''}>${ICO.spark}${doneChapters > 0 ? '继续生成未完成章节' : '开始逐章生成正文'}</button>
                ${doneChapters > 0 ? `<button type="button" class="btn" id="qk-go-write">去写作页阅读 / 精修 ${ICO.arrow}</button>` : ''}
              </div>` : ''}
            </div>
            ${hasChapters ? `<div class="qk-stage-body">
              <div class="qk-body-list">
                ${g.chapters.slice(0, 10).map((c, i) => {
                  const status = ({ done: '已写好', running: '写作中', paused: '已暂停', error: '待重试', pending: '待生成' })[c.status] || '待生成';
                  return `<div class="qk-body-row">
                    <span class="qk-ch-idx">${String(i + 1).padStart(2, '0')}</span>
                    <b class="grow" data-i18n-skip>${esc(c.title)}</b>
                    <span class="tag ${c.status === 'done' ? 'tag-ok' : 'tag-line'}">${status}</span>
                    ${c.chapterId
                      ? `<button type="button" class="btn btn-sm" data-qk-open-ch="${c.chapterId}">打开阅读</button>`
                      : `<button type="button" class="btn btn-sm" data-qk-gen-ch="${esc(c.key)}" ${running ? 'disabled' : ''}>写这一章</button>`}
                  </div>`;
                }).join('')}
              </div>
            </div>` : ''}
          </article>
        </div>

        <div class="qk-foot">
          <span>所有配置与进度自动保存在本机，并与「专业精调」实时同步。</span>
          <button type="button" class="link" id="qk-to-pro-foot">打开专业精调（高级标签 / 模型参数 / Skills）</button>
        </div>
      </section>
    </div>`;

    bindQuickView(box, novelId);
    quickUpdateProgress();
  }
};

function quickPersist(novelId, patch, novelPatch) {
  return (async () => {
    if (novelPatch && typeof dbUpdateExisting === 'function' && typeof _db !== 'undefined' && _db) {
      await dbUpdateExisting('novels', novelId, n => ({ ...n, ...novelPatch, updatedAt: now() }));
      if (S.novel?.id === novelId) Object.assign(S.novel, novelPatch);
    }
    const saved = await GEN.save(novelId, patch);
    if (S.novel?.id === novelId) S.novel.generation = saved;
    if (typeof agentRenderStyleBar === 'function') agentRenderStyleBar();
    return saved;
  })();
}

function quickUpdateProgress() {
  const el = $('#qk-progress');
  if (!el) return;
  const r = GEN.runtime;
  const active = r.running;
  const mine = active && r.novelId === S.novel?.id;
  const labels = { setting: '人物与世界设定', outline: '全书故事大纲', chapters: '分章目录', body: '章节正文' };
  const stageName = labels[r.stage] || '方案';
  const mode = active ? `${r.novelId}:${mine}:${stageName}` : 'idle';
  if (el.dataset.progressMode !== mode) {
    el.dataset.progressMode = mode;
    el.innerHTML = active
      ? `<span class="dot saving"></span><span>${mine ? '正在生成 ' + stageName : '另一部作品正在生成'} · 完成后自动保存</span><button type="button" class="btn btn-sm" id="qk-stop">停止生成</button>`
      : '';
    const stop = $('#qk-stop');
    if (stop) stop.onclick = () => { GEN.stop(); stop.disabled = true; stop.textContent = '正在停止…'; };
  }
}

async function quickRunStage(novelId, stage, chapterKey = null) {
  const errEl = $('#qk-error');
  if (errEl) errEl.textContent = '';
  try {
    if (S.novel?.id !== novelId) return;
    if (!S.ai.on) throw new Error('AI 功能已关闭，请先到设置中开启。');
    const seedEl = $('#qk-seed');
    const patch = {};
    if (seedEl) patch.seed = seedEl.value;
    const setEl = $('#qk-setting-text');
    if (setEl) patch.setting = setEl.value;
    const olEl = $('#qk-outline-text');
    if (olEl) patch.outline = olEl.value;
    if (Object.keys(patch).length) await quickPersist(novelId, patch);

    const novel = await dbGet('novels', novelId);
    const g = GEN.state(novel);
    const hasMix = typeof traitMixerSummaryChips === 'function' && traitMixerSummaryChips(g.traitMix, g.tags).length > 0;
    if (![g.seed, g.setting, g.outline].some(v => String(v || '').trim()) && !(g.tags && g.tags.genre) && !hasMix) {
      $('#qk-seed')?.focus();
      throw new Error('先在上方点选词条、填入自定义词条，或写一句你想写的故事梗概。');
    }
    if (AI.cfg.provider !== 'openai-compatible' || !AI.cfg.endpoint || !AI.cfg.model) {
      toast('请先连接一个 AI 模型再开始生成', 'warn');
      aiSwitchDialog();
      return;
    }
    if (stage === 'body') await quickPersist(novelId, { planningAuthority: 'user_confirmed' });

    const pending = chapterKey
      ? GEN.generateChapter(novelId, chapterKey, { onUpdate: quickUpdateProgress })
      : GEN.run(novelId, stage, { onUpdate: quickUpdateProgress });
    quickUpdateProgress();
    const res = await pending;
    await loadNovels();
    if (S.novel?.id === novelId) {
      const fresh = await dbGet('novels', novelId);
      if (fresh) S.novel = fresh;
      await loadNovelData();
      await refreshNovelSwitch();
      if (S.view === 'quick') VIEWS.quick.render();
    }
    if (res?.status === 'paused') toast('已暂停生成，保留了当前进度', 'warn');
    else toast(stage === 'plan' ? '设定与分章大纲已生成，请审阅后再生成正文' : '这一步已生成并保存', 'ok');
  } catch (err) {
    const msg = err?.message || String(err);
    if (errEl) errEl.textContent = msg;
    toast(msg, 'err');
  }
}

function quickSyncTagsFromMix(g, mix) {
  const leads = [...mix.lead, ...mix.leadCustom];
  const cheats = [...mix.cheat, ...mix.cheatCustom];
  const hooks = [...mix.hook, ...mix.hookCustom, ...mix.styleCustom];
  const rom = mix.romance[0] || mix.romanceCustom[0] || '';
  return {
    ...(g.tags || {}),
    lead: leads.slice(0, 4),
    cheat: cheats.slice(0, 4),
    romance: rom,
    custom: hooks.join('、')
  };
}

function bindQuickView(box, novelId) {
  const modelBtn = $('#qk-model-btn', box);
  if (modelBtn) modelBtn.onclick = () => aiSwitchDialog();
  const connectNow = $('#qk-connect-now', box);
  if (connectNow) connectNow.onclick = () => aiSwitchDialog();
  const toPro = $('#qk-to-pro', box);
  if (toPro) toPro.onclick = () => go('generation');
  const toProFoot = $('#qk-to-pro-foot', box);
  if (toProFoot) toProFoot.onclick = () => go('generation');
  const openOl = $('#qk-open-outline-view', box);
  if (openOl) openOl.onclick = () => go('outline');
  const goWrite = $('#qk-go-write', box);
  if (goWrite) goWrite.onclick = () => go('write');

  $('#qk-open-map', box)?.addEventListener('click', () => go('world', { tab: 'map' }));
  $('#qk-open-abilities', box)?.addEventListener('click', () => go('world', { tab: 'abilities' }));
  $('#qk-open-chars', box)?.addEventListener('click', () => go('world', { tab: 'characters' }));
  $$('[data-qk-spark]', box).forEach(btn => {
    btn.onclick = () => { if (typeof openSparkWeaverDialog === 'function') openSparkWeaverDialog(btn.dataset.qkSpark); };
  });

  const toggleKits = $('#qk-toggle-kits', box);
  if (toggleKits) toggleKits.onclick = () => { _quickShowKits = !_quickShowKits; VIEWS.quick.render(); };

  $$('[data-qk-cat]', box).forEach(btn => {
    btn.onclick = () => { _quickCat = btn.dataset.qkCat; VIEWS.quick.render(); };
  });

  const toggleAll = $('#qk-toggle-all', box);
  if (toggleAll) toggleAll.onclick = () => { _quickShowAll = !_quickShowAll; VIEWS.quick.render(); };

  $$('[data-qk-kit]', box).forEach(btn => {
    btn.onclick = async () => {
      const kit = typeof findStoryKit === 'function' ? findStoryKit(btn.dataset.qkKit) : null;
      if (!kit || S.novel?.id !== novelId) return;
      const g = GEN.state(S.novel);
      const next = applyStoryKitToGeneration(kit, g, 0);
      await quickPersist(novelId, next, { genre: kit.preset.genre || S.novel.genre, description: next.seed });
      if (S.novel?.id === novelId && S.view === 'quick') VIEWS.quick.render();
      toast(`已将「${kit.title}」填入配方，可继续自由叠加词条`, 'ok');
    };
  });

  /* 多维 2 级分类展开/折叠 */
  $$('[data-qk-group]', box).forEach(btn => {
    btn.onclick = () => {
      const key = btn.dataset.qkGroup;
      if (_quickOpenGroups.has(key)) _quickOpenGroups.delete(key);
      else _quickOpenGroups.add(key);
      VIEWS.quick.render();
    };
  });

  /* 点击内置词条（支持跨题材叠加与取消） */
  $$('[data-qk-trait-dim]', box).forEach(btn => {
    btn.onclick = async () => {
      if (S.novel?.id !== novelId) return;
      const dimId = btn.dataset.qkTraitDim;
      const val = btn.dataset.qkTraitVal;
      const g = GEN.state(S.novel);
      const cur = normalizeTraitMix(g.traitMix, g.tags);
      const nextMix = toggleTraitInMix(cur, dimId, val);
      await quickPersist(novelId, { traitMix: nextMix, tags: quickSyncTagsFromMix(g, nextMix) });
      if (S.novel?.id === novelId && S.view === 'quick') VIEWS.quick.render();
    };
  });

  /* 每个维度独立添加自定义词条 */
  const submitCustom = async dimId => {
    if (S.novel?.id !== novelId) return;
    const input = $(`[data-qk-custom-input="${dimId}"]`, box);
    const val = String(input?.value || '').trim();
    if (!val) { toast('先输入你要添加的词条内容', 'warn'); input?.focus(); return; }
    const g = GEN.state(S.novel);
    const cur = normalizeTraitMix(g.traitMix, g.tags);
    const nextMix = addCustomTraitToMix(cur, dimId, val);
    await quickPersist(novelId, { traitMix: nextMix, tags: quickSyncTagsFromMix(g, nextMix) });
    if (S.novel?.id === novelId && S.view === 'quick') {
      VIEWS.quick.render();
      toast('已加入自定义词条：' + val, 'ok');
    }
  };
  $$('[data-qk-custom-btn]', box).forEach(btn => {
    btn.onclick = () => submitCustom(btn.dataset.qkCustomBtn);
  });
  $$('[data-qk-custom-input]', box).forEach(input => {
    input.addEventListener('keydown', ev => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        submitCustom(input.dataset.qkCustomInput);
      }
    });
  });

  /* 点击配方栏或自定义栏的 × 移除词条 */
  $$('[data-qk-rm-dim]', box).forEach(btn => {
    btn.onclick = async () => {
      if (S.novel?.id !== novelId) return;
      const dimId = btn.dataset.qkRmDim;
      const val = btn.dataset.qkRmVal;
      const isCustom = btn.dataset.qkRmCustom === '1';
      const g = GEN.state(S.novel);
      const cur = normalizeTraitMix(g.traitMix, g.tags);
      const nextMix = isCustom ? removeCustomTraitFromMix(cur, dimId, val) : toggleTraitInMix(cur, dimId, val);
      await quickPersist(novelId, { traitMix: nextMix, tags: quickSyncTagsFromMix(g, nextMix) });
      if (S.novel?.id === novelId && S.view === 'quick') VIEWS.quick.render();
    };
  });

  const clearMixBtn = $('#qk-clear-mix', box);
  if (clearMixBtn) {
    clearMixBtn.onclick = async () => {
      if (S.novel?.id !== novelId) return;
      const empty = normalizeTraitMix({});
      await quickPersist(novelId, { kitId: '', traitMix: empty, tags: quickSyncTagsFromMix(GEN.state(S.novel), empty) });
      if (S.novel?.id === novelId && S.view === 'quick') VIEWS.quick.render();
      toast('已清空当前词条配方', 'ok');
    };
  }

  const doSynth = async () => {
    if (S.novel?.id !== novelId || typeof buildQuickSeedFromOptions !== 'function') return;
    const g = GEN.state(S.novel);
    const text = buildQuickSeedFromOptions(g);
    await quickPersist(novelId, { seed: text });
    const ta = $('#qk-seed', box);
    if (ta) {
      ta.value = text;
      ta.focus();
    }
    toast('已按当前词条配方自动拼好开局梗概', 'ok');
  };
  const synthBtn = $('#qk-synth-seed', box);
  if (synthBtn) synthBtn.onclick = doSynth;
  const synthTop = $('#qk-synth-top', box);
  if (synthTop) synthTop.onclick = doSynth;

  $$('[data-qk-rhythm]', box).forEach(btn => {
    btn.onclick = async () => {
      const r = (typeof QUICK_OPTIONS !== 'undefined' ? QUICK_OPTIONS.rhythm : []).find(x => x.id === btn.dataset.qkRhythm);
      if (!r) return;
      const g = GEN.state(S.novel);
      await quickPersist(novelId, {
        pace: r.pace,
        plotPace: r.plotPace,
        styleId: r.defaultStyle || g.styleId,
        tags: { ...(g.tags || {}), platform: r.platform }
      });
      if (S.novel?.id === novelId && S.view === 'quick') VIEWS.quick.render();
    };
  });

  const rollBtn = $('#qk-roll-seed', box);
  if (rollBtn) {
    rollBtn.onclick = async () => {
      if (S.novel?.id !== novelId) return;
      const g = GEN.state(S.novel);
      const kits = typeof STORY_KITS !== 'undefined' ? STORY_KITS : [];
      const kit = kits.find(k => k.id === g.kitId) || kits[Math.floor(Math.random() * kits.length)];
      if (!kit || !kit.seeds?.length) return;
      const nextIdx = ((Number(g.kitSeedIndex) || 0) + 1) % kit.seeds.length;
      const nextSeed = kit.seeds[nextIdx];
      await quickPersist(novelId, { kitId: kit.id, kitSeedIndex: nextIdx, seed: nextSeed });
      const ta = $('#qk-seed', box);
      if (ta) ta.value = nextSeed;
      toast('已换一个开局脑洞', 'ok');
    };
  }

  const askAgent = $('#qk-ask-agent', box);
  if (askAgent) {
    askAgent.onclick = () => {
      const seed = ($('#qk-seed', box)?.value || '').trim();
      const mixText = typeof traitMixerBrief === 'function' ? traitMixerBrief(GEN.state(S.novel)) : '';
      const prompt = seed || mixText
        ? `我选好了这组混搭词条与灵感，帮我构思 3 个高爽点、强反差的开局冲突（先只讨论，别直接写正文）：\n${mixText}\n${seed}`
        : '我是新手想开一本当下最受欢迎的爆款小说，给我 3 个让人停不下来的混搭词条组合与开局脑洞，先只讨论方向。';
      if (typeof agentAsk === 'function') agentAsk(prompt, true);
    };
  }

  $$('[data-qk-style]', box).forEach(btn => {
    btn.onclick = async () => {
      await quickPersist(novelId, { styleId: btn.dataset.qkStyle });
      if (S.novel?.id === novelId && S.view === 'quick') VIEWS.quick.render();
    };
  });

  const styleSel = $('#qk-style-select', box);
  if (styleSel) {
    styleSel.onchange = async () => {
      await quickPersist(novelId, { styleId: styleSel.value });
      if (S.novel?.id === novelId && S.view === 'quick') VIEWS.quick.render();
    };
  }

  $$('[data-qk-anti]', box).forEach(btn => {
    btn.onclick = async () => {
      await quickPersist(novelId, { antiAiLevel: btn.dataset.qkAnti });
      if (S.novel?.id === novelId && S.view === 'quick') VIEWS.quick.render();
    };
  });

  $$('[data-qk-scale]', box).forEach(btn => {
    btn.onclick = async () => {
      const sc = (typeof QUICK_SCALES !== 'undefined' ? QUICK_SCALES : []).find(x => x.id === btn.dataset.qkScale);
      if (!sc) return;
      await quickPersist(novelId, { chapterCount: sc.count, chapterWords: sc.words });
      if (S.novel?.id === novelId && S.view === 'quick') VIEWS.quick.render();
    };
  });

  const bindSave = (id, key) => {
    const el = $(id, box);
    if (!el) return;
    el.addEventListener('input', () => {
      clearTimeout(_quickSaveTimer);
      const val = el.value;
      _quickSaveTimer = setTimeout(() => { quickPersist(novelId, { [key]: val }).catch(() => {}); }, 350);
    });
  };
  bindSave('#qk-seed', 'seed');
  bindSave('#qk-setting-text', 'setting');
  bindSave('#qk-outline-text', 'outline');

  const runPlan = $('#qk-run-plan', box);
  if (runPlan) runPlan.onclick = () => quickRunStage(novelId, 'plan');
  const runBody = $('#qk-run-body', box);
  if (runBody) runBody.onclick = () => quickRunStage(novelId, 'body');
  $$('[data-qk-run]', box).forEach(btn => {
    btn.onclick = () => quickRunStage(novelId, btn.dataset.qkRun);
  });
  $$('[data-qk-gen-ch]', box).forEach(btn => {
    btn.onclick = () => quickRunStage(novelId, 'body', btn.dataset.qkGenCh);
  });
  $$('[data-qk-open-ch]', box).forEach(btn => {
    btn.onclick = async () => {
      await loadNovelData();
      const ch = S.chapters.find(c => c.id === Number(btn.dataset.qkOpenCh));
      if (ch) { S.chapter = ch; go('write'); }
      else toast('该章节尚未同步，请重试', 'warn');
    };
  });
}
