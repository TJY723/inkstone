/* ============================================================
   16b — 视图：一键开书（可视化捏书 + 爆款配方小白向导）
   与「专业精调」（16-view-generation.js）实时共享同一份 novel.generation，
   让不懂写作术语的新手也能靠点击选项快速定好书，按「设定→大纲→章节」出书。
   ============================================================ */

let _quickCat = 'all';
let _quickShowAll = false;
let _quickSaveTimer = null;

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
      box.innerHTML = `<div class="wrap wrap-narrow">${emptyBox(ICO.book, '先准备一部作品', '新建作品后，选一套喜欢的题材配方就能立刻开书。',
        '<button class="btn btn-primary btn-lg" id="qk-new-novel">新建作品</button>')}</div>`;
      const nb = $('#qk-new-novel');
      if (nb) nb.onclick = () => novelDialog();
      return;
    }

    const novelId = S.novel.id;
    const g = GEN.state(S.novel);
    const t = g.tags || {};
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
    const selectedLeads = Array.isArray(t.lead) ? t.lead : [];
    const selectedCheats = Array.isArray(t.cheat) ? t.cheat : [];
    const selectedRomance = t.romance || '';
    const selectedHooks = quickHookList(g);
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
    const running = GEN.runtime.running && GEN.runtime.novelId === novelId;

    box.innerHTML = `<div class="qk-wrap">
      <header class="qk-head">
        <div class="qk-head-copy">
          <h1>快速开书</h1>
          <p>选一个你爱看的爆款题材，像捏角色一样点选主角、外挂和爽点，再按顺序出设定、定大纲，最后生成章节。</p>
        </div>
        <div class="qk-head-acts">
          <div class="qk-mode-switch" role="group" aria-label="创作模式切换">
            <button type="button" class="qk-mode-btn on" aria-pressed="true">快捷开书</button>
            <button type="button" class="qk-mode-btn" id="qk-to-pro" aria-pressed="false">专业精调</button>
          </div>
          <button type="button" class="btn" id="qk-model-btn" title="切换或连接 AI 模型">
            ${ICO.spark}<span ${connected ? 'data-i18n-skip' : ''}>${connected ? esc(AI.cfg.model) : '连接 AI 模型'}</span>
          </button>
        </div>
      </header>

      <!-- Section 1: 真实爆款题材模板 -->
      <section class="qk-section">
        <div class="qk-sec-head">
          <div>
            <h2>1. 先挑一个你爱看的爆款开局</h2>
            <p>涵盖当下最火的系统神豪、末世囤货、穿书读心、玄幻修仙、大女主复仇与脑洞无限，点一下直接套用。</p>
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
                ${on ? '<span class="qk-kit-check">已选用 ✓</span>' : ''}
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
          <button type="button" class="btn btn-ghost" id="qk-jump-step2">已选好，去下面自由定制 ↓</button>
        </div>` : ''}
      </section>

      <!-- Section 2: 可视化捏书选项界面 -->
      <section class="qk-section" id="qk-step-2">
        <div class="qk-sec-head">
          <div>
            <h2>2. 自由定制你的主角、外挂与爽点</h2>
            <p>不需要懂写作术语，直接点选你喜欢的元素；选完可以点「按选项自动拼一句话」，完全不用自己憋脑洞。</p>
          </div>
        </div>

        <div class="qk-sheet">
          <div class="qk-opt-grid">
            <div class="qk-opt-row">
              <div class="qk-opt-label"><b>主角人设</b><span>最多选 2 个</span></div>
              <div class="qk-opt-pills">
                ${opts.lead.map(item => `<button type="button" class="qk-pill ${selectedLeads.includes(item) ? 'on' : ''}" data-qk-lead="${esc(item)}" aria-pressed="${selectedLeads.includes(item)}">${esc(item)}</button>`).join('')}
              </div>
            </div>

            <div class="qk-opt-row">
              <div class="qk-opt-label"><b>金手指 / 外挂</b><span>最多选 2 个</span></div>
              <div class="qk-opt-pills">
                ${opts.cheat.map(item => `<button type="button" class="qk-pill ${selectedCheats.includes(item) ? 'on' : ''}" data-qk-cheat="${esc(item)}" aria-pressed="${selectedCheats.includes(item)}">${esc(item)}</button>`).join('')}
              </div>
            </div>

            <div class="qk-opt-row">
              <div class="qk-opt-label"><b>感情线走向</b><span>单选</span></div>
              <div class="qk-opt-pills">
                ${opts.romance.map(item => `<button type="button" class="qk-pill ${selectedRomance === item ? 'on' : ''}" data-qk-romance="${esc(item)}" aria-pressed="${selectedRomance === item}">${esc(item)}</button>`).join('')}
              </div>
            </div>

            <div class="qk-opt-row">
              <div class="qk-opt-label"><b>最想看的爽点</b><span>最多选 3 个</span></div>
              <div class="qk-opt-pills">
                ${opts.hook.map(item => `<button type="button" class="qk-pill ${selectedHooks.includes(item) ? 'on' : ''}" data-qk-hook="${esc(item)}" aria-pressed="${selectedHooks.includes(item)}">${esc(item)}</button>`).join('')}
              </div>
            </div>
          </div>

          <div class="qk-divider"></div>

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
              <label class="label mb-0" for="qk-seed">你的开局故事梗概（可自动生成，也可自己改）</label>
              <div class="row-wrap">
                <button type="button" class="btn btn-sm" id="qk-synth-seed">${ICO.spark}按选项自动拼一句话</button>
                <button type="button" class="btn btn-sm" id="qk-roll-seed">${ICO.refresh}换一个脑洞</button>
                <button type="button" class="btn btn-sm btn-ghost" id="qk-ask-agent">让 AI 聊方向</button>
              </div>
            </div>
            <textarea class="textarea qk-seed-input" id="qk-seed" rows="4" placeholder="点上面的热门模板或选项，这里会自动填好你的开局故事；你也可以直接写一句自己最想看的情节…">${esc(g.seed || '')}</textarea>
            ${activeKit ? `<div class="qk-kit-active-note">当前模板：<b>${esc(activeKit.title)}</b> · 随时可以点上方任意标签微调</div>` : ''}
          </div>
        </div>
      </section>

      <!-- Section 3: 严格按顺序出书 -->
      <section class="qk-section">
        <div class="qk-sec-head">
          <div>
            <h2>3. 按顺序出书（先设定和大纲，最后才生成章节）</h2>
            <p>每一步出来都能直接修改，确认故事走向合心意，再往下生成章节正文。</p>
          </div>
          <button type="button" class="btn btn-primary btn-lg" id="qk-run-plan" ${running ? 'disabled' : ''}>${ICO.spark}一键生成设定 + 全书大纲</button>
        </div>

        <div id="qk-progress" class="flow-progress" role="status" aria-live="polite"></div>
        <div id="qk-error" class="flow-error" role="alert">${esc(g.error || '')}</div>
        ${!connected ? `<div class="qk-offline-banner">
          ${ICO.info}
          <span>当前尚未连接 AI 模型。点右上角「连接 AI 模型」填入 DeepSeek / OpenAI 兼容密钥后，就能按你选好的配方一键出书。</span>
          <button type="button" class="btn btn-primary btn-sm" id="qk-connect-now">去连接模型</button>
        </div>` : ''}

        <div class="qk-stages">
          <article class="qk-stage ${hasSetting ? 'done' : 'active'}">
            <div class="qk-stage-head">
              <div class="qk-stage-title">
                <span class="qk-stage-num">${hasSetting ? '✓' : '1'}</span>
                <div>
                  <h3>第一步 · 人物与世界设定</h3>
                  <p>先立住主角、外挂规则、主要配角与核心矛盾。</p>
                </div>
              </div>
              <button type="button" class="btn ${hasSetting ? '' : 'btn-primary'}" data-qk-run="setting" ${running ? 'disabled' : ''}>${ICO.spark}${hasSetting ? '重新生成设定' : '生成人物与设定'}</button>
            </div>
            ${hasSetting ? `<div class="qk-stage-body">
              <textarea class="textarea qk-stage-ta" id="qk-setting-text" rows="6">${esc(g.setting)}</textarea>
            </div>` : ''}
          </article>

          <article class="qk-stage ${hasChapters ? 'done' : hasSetting ? 'active' : ''}">
            <div class="qk-stage-head">
              <div class="qk-stage-title">
                <span class="qk-stage-num">${hasChapters ? '✓' : '2'}</span>
                <div>
                  <h3>第二步 · 全书大纲与分章目录</h3>
                  <p>先把故事主线、爽点节奏和每章看点排清楚，确认满意后再写正文。</p>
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
                <span class="qk-stage-num">${doneChapters > 0 && doneChapters === g.chapters.length ? '✓' : '3'}</span>
                <div>
                  <h3>第三步 · 最后生成章节正文</h3>
                  <p>${hasChapters ? `已完成 ${doneChapters} / ${g.chapters.length} 章，每写完一章都会自动保存到写作页。` : '请先完成上面的设定与分章大纲，章节正文放在最后一步生成。'}</p>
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
    if (![g.seed, g.setting, g.outline].some(v => String(v || '').trim()) && !(g.tags && g.tags.genre)) {
      $('#qk-seed')?.focus();
      throw new Error('先点一套爆款模板，或写一句你想写的故事梗概。');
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

function quickToggleMulti(list, val, max) {
  const cur = Array.isArray(list) ? [...list] : [];
  const idx = cur.indexOf(val);
  if (idx >= 0) cur.splice(idx, 1);
  else {
    if (cur.length >= max) cur.shift();
    cur.push(val);
  }
  return cur;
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

  $$('[data-qk-cat]', box).forEach(btn => {
    btn.onclick = () => { _quickCat = btn.dataset.qkCat; VIEWS.quick.render(); };
  });

  const toggleAll = $('#qk-toggle-all', box);
  if (toggleAll) toggleAll.onclick = () => { _quickShowAll = !_quickShowAll; VIEWS.quick.render(); };
  const jumpStep2 = $('#qk-jump-step2', box);
  if (jumpStep2) jumpStep2.onclick = () => $('#qk-step-2', box)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  $$('[data-qk-kit]', box).forEach(btn => {
    btn.onclick = async () => {
      const kit = typeof findStoryKit === 'function' ? findStoryKit(btn.dataset.qkKit) : null;
      if (!kit || S.novel?.id !== novelId) return;
      const g = GEN.state(S.novel);
      const next = applyStoryKitToGeneration(kit, g, 0);
      await quickPersist(novelId, next, { genre: kit.preset.genre || S.novel.genre, description: next.seed });
      if (S.novel?.id === novelId && S.view === 'quick') VIEWS.quick.render();
      toast(`已套用「${kit.title}」，可直接往下定制或生成`, 'ok');
    };
  });

  /* 可视化捏书选项点击绑定 */
  $$('[data-qk-lead]', box).forEach(btn => {
    btn.onclick = async () => {
      const g = GEN.state(S.novel);
      const nextLead = quickToggleMulti(g.tags?.lead, btn.dataset.qkLead, 2);
      await quickPersist(novelId, { tags: { ...(g.tags || {}), lead: nextLead } });
      if (S.novel?.id === novelId && S.view === 'quick') VIEWS.quick.render();
    };
  });

  $$('[data-qk-cheat]', box).forEach(btn => {
    btn.onclick = async () => {
      const g = GEN.state(S.novel);
      const val = btn.dataset.qkCheat;
      const nextCheat = val === '无外挂纯智斗'
        ? (Array.isArray(g.tags?.cheat) && g.tags.cheat.includes(val) ? [] : [val])
        : quickToggleMulti((g.tags?.cheat || []).filter(x => x !== '无外挂纯智斗'), val, 2);
      await quickPersist(novelId, { tags: { ...(g.tags || {}), cheat: nextCheat } });
      if (S.novel?.id === novelId && S.view === 'quick') VIEWS.quick.render();
    };
  });

  $$('[data-qk-romance]', box).forEach(btn => {
    btn.onclick = async () => {
      const g = GEN.state(S.novel);
      const val = btn.dataset.qkRomance;
      const nextRom = g.tags?.romance === val ? '' : val;
      await quickPersist(novelId, { tags: { ...(g.tags || {}), romance: nextRom } });
      if (S.novel?.id === novelId && S.view === 'quick') VIEWS.quick.render();
    };
  });

  $$('[data-qk-hook]', box).forEach(btn => {
    btn.onclick = async () => {
      const g = GEN.state(S.novel);
      const nextHooks = quickToggleMulti(quickHookList(g), btn.dataset.qkHook, 3);
      await quickPersist(novelId, { tags: { ...(g.tags || {}), custom: nextHooks.join('、') } });
      if (S.novel?.id === novelId && S.view === 'quick') VIEWS.quick.render();
    };
  });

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

  const synthBtn = $('#qk-synth-seed', box);
  if (synthBtn) {
    synthBtn.onclick = async () => {
      if (S.novel?.id !== novelId || typeof buildQuickSeedFromOptions !== 'function') return;
      const g = GEN.state(S.novel);
      const text = buildQuickSeedFromOptions(g);
      await quickPersist(novelId, { seed: text });
      const ta = $('#qk-seed', box);
      if (ta) ta.value = text;
      toast('已按你的选项自动拼好开局梗概', 'ok');
    };
  }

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
      const prompt = seed
        ? `我想写这个故事，帮我给 3 个更有爽点和反转的开局方向（先只讨论，别直接写正文）：${seed}`
        : '我是新手想开一本当下最受欢迎的爆款小说，给我 3 个让人停不下来的开局脑洞和主角人设，先只讨论方向。';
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
