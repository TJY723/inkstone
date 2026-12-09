/* ============================================================
   05 — 视图：写作工作区
   章节列表 | 编辑纸面 | AI 参谋
   ============================================================ */

VIEWS.write = {
  title: '写作',

  render(opt = {}) {
    const box = $('#view-write');

    if (!S.novel) {
      box.innerHTML = `<div class="wrap wrap-narrow">
        ${emptyBox(ICO.book, '先选择一部作品',
          '写作区需要一个作品作为容器。创建一部，或从总览页进入已有作品。',
          `<button class="btn btn-primary" id="w-new">${ICO.plus}新建作品</button>`)}
      </div>`;
      $('#w-new').onclick = () => novelDialog();
      return;
    }

    if (!S.chapters.length) {
      const outlineCount = S.outline.length || (S.novel.generation?.chapters?.length || 0);
      const hasOutline = outlineCount > 0 || !!String(S.novel.generation?.outline || '').trim();
      box.innerHTML = `<div class="wrap wrap-narrow">
        ${hasOutline
          ? emptyBox(ICO.text, '大纲已就绪，可以生成章节了',
              `已有${outlineCount ? ` ${outlineCount} 节` : ''}大纲规划。可以按大纲批量建立章节，或先由 AI 起草第一章。`,
              `<div class="row-center">
                 <button class="btn btn-primary" id="w-from-outline">${ICO.spark}按大纲建章节</button>
                 <button class="btn btn-ai" id="w-ai-first">${ICO.spark}AI 起草第一章</button>
                 <button class="btn" id="w-manual">${ICO.plus}手动新建章节</button>
               </div>`)
          : emptyBox(ICO.layers, '先写大纲，再生成章节',
              '这部作品还没有故事大纲和章节。建议先规划大纲或通过创作流程搭好设定与大纲，章节放在最后生成。',
              `<div class="row-center">
                 <button class="btn btn-primary" id="w-go-outline">先去写大纲</button>
                 <button class="btn" id="w-go-flow">打开创作流程</button>
                 <button class="btn btn-ghost" id="w-manual">${ICO.plus}跳过大纲，新建空白章</button>
               </div>`)}
      </div>`;
      const goOl = $('#w-go-outline'); if (goOl) goOl.onclick = () => go('outline');
      const goFl = $('#w-go-flow'); if (goFl) goFl.onclick = () => go('generation');
      const fromOl = $('#w-from-outline'); if (fromOl) fromOl.onclick = () => (S.outline.length && typeof outlineToChapters === 'function' ? outlineToChapters() : go('generation'));
      const aiFirst = $('#w-ai-first'); if (aiFirst) aiFirst.onclick = () => aiWriteFirstChapter();
      const manual = $('#w-manual'); if (manual) manual.onclick = () => chapterDialog();
      return;
    }

    if (!S.chapter || !S.chapters.includes(S.chapter)) S.chapter = S.chapters[0];
    const ch = S.chapter;
    try { localStorage.setItem('yan.chapter.' + S.novel.id, String(ch.id)); } catch (_) {}

    box.innerHTML = `
    <div class="split with-aside">
      <div class="writing">
        <div class="chapters">
          <div class="chapters-head">
            <span>章节</span>
            <button class="btn btn-sm btn-icon" id="w-add" title="新建章节">${ICO.plus}</button>
            <button class="btn btn-sm btn-icon" id="w-ai-outline" title="AI 生成章纲">${ICO.spark}</button>
          </div>
          <div class="chapters-list" id="w-list">
            ${S.chapters.map(c => `
              <div class="chap ${c.id === ch.id ? 'on' : ''}" data-ch="${c.id}">
                <div class="chap-t">${esc(c.title || '未命名')}</div>
                <div class="chap-m">
                  <span>${fmtNum(c.wordCount || 0)} 字</span>
                  ${c.aiTouched ? '<span class="ai-mark">AI</span>' : ''}
                  <span>${statusText(c.status)}</span>
                </div>
              </div>`).join('')}
          </div>
        </div>

        <div class="editor">
          <div class="editor-bar">
            <input class="editor-title" id="w-title" value="${esc(ch.title)}" placeholder="章节标题">
            <select class="select" id="w-location" title="本章发生地点（与世界舆图联动）" aria-label="本章发生地点" style="width:auto;max-width:150px;height:32px;min-height:32px;padding:0 10px;font-size:13px">
              <option value="">未绑定地点</option>
              ${S.entities.filter(e => e.kind === 'location' && (typeof isUnconfirmedEntity !== 'function' || !isUnconfirmedEntity(e))).map(l =>
                `<option value="${l.id}" ${Number(ch.locationId) === l.id ? 'selected' : ''} data-i18n-skip>${esc(l.name)}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-sm btn-ghost btn-icon" id="w-loc-map" title="在世界舆图查看地点" aria-label="在世界舆图查看地点">${ICO.pin}</button>
            <button class="btn btn-sm btn-ghost" id="w-state-card" title="查看本章人物状态、数值、持有物校验台账">状态台账</button>
            <button class="btn btn-sm btn-ghost" id="w-scene-img" title="总结本幕人物与地点，AI 生成场景画面">${ICO.spark}这一幕画面</button>
            <button class="btn btn-sm btn-ghost" id="w-continue" title="AI 续写当前章">${ICO.spark}续写</button>
            <div class="typo-wrap">
              <button class="btn btn-sm btn-ghost" id="w-typo" type="button" title="正文字体、字号与行距" aria-label="排版设置" data-i18n-skip>Aa</button>
              <div class="typo-pop" id="w-typo-pop" hidden>
                <div class="typo-row">
                  <span>正文字体</span>
                  <div class="typo-seg" data-typo-group="font">
                    <button type="button" data-typo-font="sans">清雅黑</button>
                    <button type="button" data-typo-font="serif">轻盈宋</button>
                    <button type="button" data-typo-font="kai">温润楷</button>
                  </div>
                </div>
                <div class="typo-row">
                  <span>字号</span>
                  <div class="typo-seg" data-typo-group="size">
                    <button type="button" data-typo-size="16">16</button>
                    <button type="button" data-typo-size="17.5">17.5</button>
                    <button type="button" data-typo-size="19">19</button>
                    <button type="button" data-typo-size="21">21</button>
                  </div>
                </div>
                <div class="typo-row">
                  <span>行距</span>
                  <div class="typo-seg" data-typo-group="lh">
                    <button type="button" data-typo-lh="1.85">紧凑</button>
                    <button type="button" data-typo-lh="2.02">舒适</button>
                    <button type="button" data-typo-lh="2.2">宽松</button>
                  </div>
                </div>
              </div>
            </div>
            <button class="btn btn-sm btn-ghost" id="w-status">${statusText(ch.status)}</button>
            <button class="btn btn-sm btn-ghost btn-icon" id="w-more" title="更多">${ICO.flow}</button>
          </div>

          <div class="w-state-drawer" id="w-state-drawer" hidden></div>
          ${Array.isArray(ch.sceneImages) && ch.sceneImages.length ? `<div class="w-scene-gallery" id="w-scene-gallery">
            ${ch.sceneImages.map((img, i) => `<button type="button" class="w-scene-thumb" data-w-img="${i}" title="点击查看大图">
              <img src="${esc(img.dataUrl)}" alt="${esc(img.caption || '场景画面')}">
              <span data-i18n-skip>${esc(img.caption || `场景 ${i + 1}`)}</span>
            </button>`).join('')}
          </div>` : ''}

          <div class="editor-scroll" id="w-scroll">
            <div class="editor-paper">
              <div class="editor-stage">
                <div class="editor-backdrop" id="w-backdrop" aria-hidden="true"></div>
                <textarea class="editor-body" id="w-body"
                  placeholder="从这里开始写。也可以选中一段文字，让 AI 润色、扩写或接着写。">${esc(ch.content)}</textarea>
              </div>
            </div>
          </div>

          <div class="editor-foot">
            <span id="w-count">${wordCount(ch.content)} 字</span>
            <span id="w-save" style="display:flex;align-items:center;gap:6px">
              <i class="dot"></i><span>未改动</span>
            </span>
            <span class="spacer"></span>
            <span>${esc(S.novel.title)}</span>
          </div>
        </div>
      </div>

      ${aiPanel({
        title: '写作参谋',
        actions: [
          { label: '续写本章', act: 'continue' },
          { label: '本章细纲', act: 'chapterplan' },
          { label: '一致性检查', act: 'review' },
          { label: '为本章命名', act: 'naming' }
        ],
        footer: `<div class="sec-head"><span class="sec-title">选中即改</span></div>
          <p style="font-size:12.5px;color:var(--ink-mute);line-height:1.7">
            在正文中选中一段文字，浮条会出现，可直接润色、扩写、精简或从该处续写。</p>
          <div class="hr"></div>
          <div class="sec-head"><span class="sec-title">本章状态</span></div>
          <div class="card" style="padding:14px;font-size:12.5px;line-height:2;color:var(--ink-mute)">
            <div>序号 · <span style="color:var(--ink)">第 ${ch.orderNum || '—'} 章</span></div>
            <div>字数 · <span id="w-aside-count" style="color:var(--ink)">${fmtNum(ch.wordCount || 0)}</span></div>
            <div>状态 · <span id="w-aside-status" style="color:var(--ink)">${statusText(ch.status)}</span></div>
            <div>AI 参与 · <span style="color:var(--ink)">${ch.aiTouched ? '是' : '否'}</span></div>
          </div>
          <div id="w-conflict" style="margin-top:12px"></div>`
      })}
    </div>`;

    bindWrite(box, ch);

    if (opt.ai) runWriteAI(opt.ai);
  }
};

function statusText(s) {
  return ({ done: '已定稿', writing: '进行中' })[s] || '草稿';
}

/* ---------- 事件绑定 ---------- */
function bindWrite(box, ch) {
  trackEditorChapter(ch, !isEditorDirty(ch.id));
  // 章节切换
  $$('[data-ch]', box).forEach(el => el.onclick = async () => {
    await flushEditor();
    S.chapter = S.chapters.find(c => c.id === +el.dataset.ch) || null;
    renderView('write');
  });

  $('#w-add').onclick = () => chapterDialog();
  $('#w-ai-outline').onclick = () => runWriteAI('chapterplan');
  $('#w-continue').onclick = () => runWriteAI('continue');
  $('#w-more').onclick = () => chapterMenu(ch);
  bindEditorTypography(box);

  const wLoc = $('#w-location', box);
  if (wLoc) {
    wLoc.onchange = async () => {
      const nextLoc = wLoc.value ? Number(wLoc.value) : null;
      ch.locationId = nextLoc;
      const saved = await dbUpdateExisting('chapters', ch.id, c => ({ ...c, locationId: nextLoc, updatedAt: now() }));
      if (saved) Object.assign(ch, saved);
      toast(nextLoc ? '已绑定本章发生地点' : '已取消本章地点绑定', 'ok');
    };
  }
  const wLocMap = $('#w-loc-map', box);
  if (wLocMap) {
    wLocMap.onclick = () => go('world', { tab: 'map', locationId: ch.locationId ? Number(ch.locationId) : undefined });
  }
  const sceneBtn = $('#w-scene-img', box);
  if (sceneBtn && typeof openSceneVisualizerDialog === 'function') {
    sceneBtn.onclick = () => openSceneVisualizerDialog(ch);
  }
  $$('[data-w-img]', box).forEach(btn => btn.onclick = () => {
    const img = ch.sceneImages?.[+btn.dataset.wImg];
    if (!img) return;
    openDialog({
      title: `场景剧照 · ${ch.title || ''}`,
      wide: true,
      hideOk: true,
      body: `<div style="display:grid;gap:12px">
        <img src="${esc(img.dataUrl)}" alt="${esc(img.caption || '')}" style="width:100%;max-height:520px;object-fit:contain;border-radius:var(--r-md);background:var(--paper-sunk)">
        <p class="small muted ws-prompt-preview" data-i18n-skip>${esc(img.prompt || '')}</p>
      </div>`
    });
  });
  const stateBtn = $('#w-state-card', box);
  const stateDrawer = $('#w-state-drawer', box);
  if (stateBtn && stateDrawer) {
    stateBtn.onclick = () => {
      const open = stateDrawer.hidden;
      stateDrawer.hidden = !open;
      if (open) {
        const chars = S.entities.filter(e => e.kind === 'character' && (typeof isUnconfirmedEntity !== 'function' || !isUnconfirmedEntity(e)));
        const factions = S.entities.filter(e => e.kind === 'faction' && (typeof isUnconfirmedEntity !== 'function' || !isUnconfirmedEntity(e)));
        const chNum = Number(ch.orderNum) || 1;
        const rows = chars.map(c => {
          const snap = typeof resolveCharacterSnapshotAtChapter === 'function'
            ? resolveCharacterSnapshotAtChapter(c, chNum, S.entities) : null;
          if (!snap) return null;
          const fac = c.factionId ? factions.find(f => f.id === Number(c.factionId)) : null;
          return { ...snap, id: c.id, factionId: fac?.id || null, portrait: c.portrait || '', factionName: fac?.name || '' };
        }).filter(Boolean);
        const itemsEnts = S.entities.filter(e => e.kind === 'item');
        stateDrawer.innerHTML = rows.length
          ? `<div class="sec-head" style="margin:0;flex-wrap:wrap;gap:8px">
               <span class="sec-title">第 ${chNum} 章 · 角色状态、形象锚点与持有物台账</span>
               <div class="row-wrap">
                 <button type="button" class="btn btn-sm btn-ai" id="w-drawer-scene">${ICO.spark}生成本幕插画</button>
                 <button type="button" class="btn btn-sm btn-ghost" id="w-drawer-style">${ICO.palette}视觉风格圣经</button>
                 <button type="button" class="btn btn-sm btn-ghost" id="w-open-world-char">在角色档案编辑</button>
               </div>
             </div>
             ${rows.slice(0, 6).map(r => `<div class="w-state-row" data-i18n-skip>
               ${r.portrait ? `<img src="${esc(r.portrait)}" alt="${esc(r.name)}" style="width:26px;height:26px;border-radius:50%;object-fit:cover;border:1px solid var(--line)">` : ''}
               <button type="button" class="codex-link-chip" data-ws-open-char="${r.id}"><b>${esc(r.name)}</b></button>
               ${r.factionName ? `<button type="button" class="tag tag-line" data-ws-open-fac="${r.factionId}">${esc(r.factionName)}</button>` : ''}
               ${r.powerRank ? `<span class="tag tag-jade">${esc(r.powerRank)}</span>` : ''}
               ${r.locationName ? (r.locationId ? `<button type="button" class="tag tag-line" data-ws-open-loc="${r.locationId}">${ICO.pin} ${esc(r.locationName)}</button>` : `<span class="tag tag-line">${ICO.pin} ${esc(r.locationName)}</span>`) : ''}
               ${r.status ? `<span class="small muted">${esc(r.status)}</span>` : ''}
               ${r.appearance ? `<span class="small muted">外貌：${esc(r.appearance.slice(0, 40))}</span>` : ''}
               ${r.itemsHeld.length ? `<span class="small">持有：${r.itemsHeld.map(it => {
                 const m = itemsEnts.find(x => (it.itemEntityId && x.id === Number(it.itemEntityId)) || x.name === it.name);
                 return m ? `<button type="button" class="codex-link-chip" data-ws-open-item="${m.id}">${esc(it.name)}</button>` : esc(it.name);
               }).join('、')}</span>` : ''}
             </div>`).join('')}`
          : `<div class="small muted">尚未录入角色档案，可在「世界观 → 角色图鉴」完善人物数值、外貌锚点与分章持有物。</div>`;
        $('#w-open-world-char', stateDrawer)?.addEventListener('click', () => go('world', { tab: 'characters' }));
        $$('[data-ws-open-char]', stateDrawer).forEach(b => b.onclick = () => go('world', { tab: 'characters', entityId: +b.dataset.wsOpenChar }));
        $$('[data-ws-open-fac]', stateDrawer).forEach(b => b.onclick = () => go('world', { tab: 'factions', factionId: +b.dataset.wsOpenFac }));
        $$('[data-ws-open-loc]', stateDrawer).forEach(b => b.onclick = () => go('world', { tab: 'map', locationId: +b.dataset.wsOpenLoc }));
        $$('[data-ws-open-item]', stateDrawer).forEach(b => b.onclick = () => go('world', { tab: 'items', itemId: +b.dataset.wsOpenItem }));
        $('#w-drawer-scene', stateDrawer)?.addEventListener('click', () => {
          if (typeof openSceneVisualizerDialog === 'function') openSceneVisualizerDialog(ch);
        });
        $('#w-drawer-style', stateDrawer)?.addEventListener('click', () => {
          if (typeof openVisualStyleBibleDialog === 'function') openVisualStyleBibleDialog(S.novel, () => VIEWS.write.render());
        });
      }
    };
  }

  // 状态循环
  $('#w-status').onclick = async () => {
    const order = ['draft', 'writing', 'done'];
    ch.status = order[(order.indexOf(ch.status || 'draft') + 1) % 3];
    markDirty();
    scheduleSave(ch,'status');
    try {
      await flushEditor(ch);
      if (S.chapter === ch) $('#w-status').textContent = statusText(ch.status);
      toast('状态：' + statusText(ch.status), 'ok');
    } catch (_) { /* flushEditor keeps the pending change available for retry. */ }
  };

  // 标题
  $('#w-title').oninput = () => {
    ch.title = $('#w-title').value;
    markDirty();
    scheduleSave(ch,'title');
  };

  // 正文
  const body = $('#w-body');
  body.oninput = () => {
    editorClearHighlight();
    ch.content = body.value;
    $('#w-count').textContent = wordCount(ch.content) + ' 字';
    markDirty();
    scheduleSave(ch,'content');
  };
  if (typeof body.addEventListener === 'function') body.addEventListener('scroll', editorSyncBackdrop);

  // 快捷键
  body.onkeydown = (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const s = body.selectionStart;
      body.setRangeText('　　', s, body.selectionEnd, 'end');
      body.dispatchEvent(new Event('input'));
    }
  };

  onSelectForAI(body);
}

/* ---------- 保存 ---------- */
let _saveTimer = null;
const _pendingEditor = new Map();
const _pendingEditorFields = new Map();
const _savingEditor = new Map();

function isEditorDirty(id) { return _pendingEditor.has(id) || _savingEditor.has(id); }
function hasUnsavedEditor() { return _pendingEditor.size > 0 || _savingEditor.size > 0; }

function cancelEditorSave(id) {
  _pendingEditor.delete(id);
  _pendingEditorFields.delete(id);
  if (!_pendingEditor.size) { clearTimeout(_saveTimer); _saveTimer = null; }
}

function showEditorSaveError(error) {
  const el = $('#w-save');
  if (el) { el.querySelector('.dot').className = 'dot saving'; el.querySelector('span').textContent = error.code === 'CHAPTER_SAVE_CONFLICT' ? '保存冲突 · 草稿留在本页' : '保存失败 · 请重试'; }
  toast('保存失败，内容仍保留在编辑器中：' + (error.message || error), 'err');
}

function markDirty() {
  const el = $('#w-save');
  if (!el) return;
  el.querySelector('.dot').className = 'dot saving';
  el.querySelector('span').textContent = '未保存';
}

function scheduleSave(ch,...fields) {
  chapterChanged(ch);
  const existing=_pendingEditorFields.get(ch.id);
  _pendingEditorFields.set(ch.id,fields.length&&(!_pendingEditor.has(ch.id)||existing)?new Set([...(existing||[]),...fields]):null);
  _pendingEditor.set(ch.id, ch);
  clearTimeout(_saveTimer);
  _saveTimer = setTimeout(() => flushEditor().catch(showEditorSaveError), 900);
}

async function flushEditor(ch) {
  if (ch && !isEditorDirty(ch.id)) return;
  clearTimeout(_saveTimer);
  _saveTimer = null;
  const targets = ch ? [ch] : [..._pendingEditor.values()];
  for (const target of targets) {
    const pending = _pendingEditor.get(target.id);
    const content = target.content, title = target.title;
    const fields=_pendingEditorFields.get(target.id);
    const task = saveChapter(target, true, fields);
    _savingEditor.set(target.id, task);
    try {
      const saved = await task;
      if (saved === false || (target.content === content && _pendingEditor.get(target.id) === pending && _pendingEditorFields.get(target.id)===fields && (fields||target.title===title))) { _pendingEditor.delete(target.id);_pendingEditorFields.delete(target.id); }
      if (saved !== false && S.chapter === target) updateEditorSaved(target);
    } catch (error) {
      _pendingEditor.set(target.id, target);
      showEditorSaveError(error);
      throw error;
    } finally {
      if (_savingEditor.get(target.id) === task) _savingEditor.delete(target.id);
    }
  }
}

function updateEditorSaved(ch) {
  if (isEditorDirty(ch.id) && _pendingEditor.has(ch.id)) return;
  const el = $('#w-save');
  if (el) {
    el.querySelector('.dot').className = 'dot saved';
    el.querySelector('span').textContent = '已保存 · ' + fmtDate(ch.updatedAt);
  }
  // 更新左侧列表字数
  const list = $('#w-list');
  const item = list ? $(`[data-ch="${ch.id}"] .chap-m span`, list) : null;
  if (item) item.textContent = fmtNum(ch.wordCount || 0) + ' 字';
  const title = list ? $(`[data-ch="${ch.id}"] .chap-t`, list) : null;
  if (title) title.textContent = ch.title || '未命名';
  const state = list ? $(`[data-ch="${ch.id}"] .chap-m span:last-child`, list) : null;
  if (state) state.textContent = statusText(ch.status);
  const asideCount = $('#w-aside-count'), asideStatus = $('#w-aside-status');
  if (asideCount) asideCount.textContent = fmtNum(ch.wordCount || 0);
  if (asideStatus) asideStatus.textContent = statusText(ch.status);
}

/* ---------- 纸面排版设置（字体 / 字号 / 行距，即时持久化） ---------- */
const TYPO_KEY = 'yan.proseTypo';
const TYPO_FONTS = {
  sans:  'var(--font-prose)',
  serif: 'var(--font-prose-serif)',
  kai:   'var(--font-prose-kai)'
};

function editorLoadTypography() {
  try {
    const raw = JSON.parse(localStorage.getItem(TYPO_KEY) || '{}');
    return {
      font: Object.hasOwn(TYPO_FONTS, raw.font) ? raw.font : 'sans',
      size: [16, 17.5, 19, 21].includes(Number(raw.size)) ? Number(raw.size) : 17.5,
      lh: [1.85, 2.02, 2.2].includes(Number(raw.lh)) ? Number(raw.lh) : 2.02
    };
  } catch (_) {
    return { font: 'sans', size: 17.5, lh: 2.02 };
  }
}

function editorApplyTypography(cfg = editorLoadTypography()) {
  if (typeof document === 'undefined' || !document.documentElement?.style) return cfg;
  const root = document.documentElement.style;
  root.setProperty('--prose-font', TYPO_FONTS[cfg.font] || TYPO_FONTS.sans);
  root.setProperty('--prose-size', cfg.size + 'px');
  root.setProperty('--prose-lh', String(cfg.lh));
  try { localStorage.setItem(TYPO_KEY, JSON.stringify(cfg)); } catch (_) {}
  if (typeof editorSyncBackdrop === 'function') editorSyncBackdrop();
  return cfg;
}

function bindEditorTypography(box) {
  let cfg = editorApplyTypography();
  const btn = $('#w-typo', box), pop = $('#w-typo-pop', box);
  if (!btn || !pop || typeof pop.querySelectorAll !== 'function') return;
  const syncActive = () => {
    $$('[data-typo-font]', pop).forEach(b => b.classList.toggle('on', b.dataset.typoFont === cfg.font));
    $$('[data-typo-size]', pop).forEach(b => b.classList.toggle('on', Number(b.dataset.typoSize) === cfg.size));
    $$('[data-typo-lh]', pop).forEach(b => b.classList.toggle('on', Number(b.dataset.typoLh) === cfg.lh));
  };
  syncActive();
  btn.onclick = (e) => {
    e.stopPropagation();
    pop.hidden = !pop.hidden;
    if (!pop.hidden) syncActive();
  };
  pop.onclick = (e) => {
    e.stopPropagation();
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.typoFont) cfg = editorApplyTypography({ ...cfg, font: t.dataset.typoFont });
    if (t.dataset.typoSize) cfg = editorApplyTypography({ ...cfg, size: Number(t.dataset.typoSize) });
    if (t.dataset.typoLh) cfg = editorApplyTypography({ ...cfg, lh: Number(t.dataset.typoLh) });
    syncActive();
  };
  if (typeof document.addEventListener === 'function') {
    const close = (e) => {
      if (!pop.isConnected) { document.removeEventListener('click', close); return; }
      if (!pop.hidden && !pop.contains(e.target) && e.target !== btn) pop.hidden = true;
    };
    document.addEventListener('click', close);
  }
}

/* ---------- 纸面高亮锚定与保位同步（改稿交互联动） ---------- */
let _editorHighlightTimer = null;
let _editorHighlightState = null;

function editorSyncBackdrop() {
  const body = typeof document !== 'undefined' && $('#w-body');
  const backdrop = typeof document !== 'undefined' && $('#w-backdrop');
  if (!body || !backdrop) return;
  if (body.clientWidth > 0) backdrop.style.width = body.clientWidth + 'px';
  backdrop.scrollTop = body.scrollTop;
  backdrop.scrollLeft = body.scrollLeft;
}

function editorClearHighlight() {
  clearTimeout(_editorHighlightTimer);
  _editorHighlightTimer = null;
  _editorHighlightState = null;
  const backdrop = typeof document !== 'undefined' && $('#w-backdrop');
  if (backdrop) {
    backdrop.innerHTML = '';
    backdrop.className = 'editor-backdrop';
  }
}

function editorMeasureRangeY(body, start, end) {
  if (!body || typeof document === 'undefined' || typeof getComputedStyle !== 'function') return null;
  const div = document.createElement('div');
  const cs = getComputedStyle(body);
  ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'boxSizing', 'textAlign']
    .forEach(k => { div.style[k] = cs[k]; });
  div.style.position = 'absolute';
  div.style.visibility = 'hidden';
  div.style.pointerEvents = 'none';
  div.style.whiteSpace = 'pre-wrap';
  div.style.wordWrap = 'break-word';
  div.style.overflowWrap = 'break-word';
  div.style.width = (body.clientWidth || 620) + 'px';
  div.style.top = '0';
  div.style.left = '-9999px';
  const val = String(body.value || '');
  const s = Math.max(0, Math.min(val.length, start));
  const e = Math.max(s, Math.min(val.length, end));
  div.textContent = val.slice(0, s);
  const marker = document.createElement('span');
  marker.textContent = val.slice(s, e) || '\u200b';
  div.appendChild(marker);
  document.body.appendChild(div);
  const top = marker.offsetTop;
  document.body.removeChild(div);
  return top;
}

function editorHighlightRange(chapterId, start, end, opts = {}) {
  if (typeof document === 'undefined') return false;
  if (S.view !== 'write' || !S.chapter || S.chapter.id !== chapterId) return false;
  const body = $('#w-body'), backdrop = $('#w-backdrop');
  if (!body || !backdrop) return false;
  const val = String(body.value || '');
  const s = Math.max(0, Math.min(val.length, Number(start) || 0));
  const e = Math.max(s, Math.min(val.length, Number(end) || s));
  if (e <= s) { editorClearHighlight(); return false; }

  const kind = opts.kind || 'anchor';
  clearTimeout(_editorHighlightTimer);
  _editorHighlightTimer = null;
  _editorHighlightState = { chapterId, start: s, end: e, kind };

  const tail = val.slice(e);
  backdrop.innerHTML = `${esc(val.slice(0, s))}<mark class="ed-hl ed-hl-${esc(kind)}">${esc(val.slice(s, e))}</mark>${esc(tail)}${tail.endsWith('\n') ? '\n' : ''}`;
  backdrop.className = 'editor-backdrop active ed-hl-mode-' + kind;
  editorSyncBackdrop();

  if (opts.scroll !== false) {
    const y = editorMeasureRangeY(body, s, e);
    if (y !== null) {
      const targetTop = Math.max(0, y - Math.round((body.clientHeight || 480) * 0.32));
      const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (typeof body.scrollTo === 'function' && !reduced) {
        body.scrollTo({ top: targetTop, behavior: 'smooth' });
      } else {
        body.scrollTop = targetTop;
      }
      editorSyncBackdrop();
    }
  }

  if (kind === 'flash' || kind === 'undo') {
    if (typeof document.querySelector === 'function') document.querySelector('#selmenu')?.classList.remove('show');
    const duration = opts.duration || 1800;
    _editorHighlightTimer = setTimeout(() => {
      if (backdrop) backdrop.classList.add('fading');
      _editorHighlightTimer = setTimeout(() => editorClearHighlight(), 280);
    }, duration);
  }
  return true;
}

function editorSyncChapterInPlace(updatedCh, highlight) {
  if (!updatedCh || typeof document === 'undefined') return false;
  if (S.view !== 'write' || !S.chapter || S.chapter.id !== updatedCh.id) return false;
  const body = $('#w-body');
  if (!body) return false;
  const prevScrollTop = body.scrollTop;
  Object.assign(S.chapter, updatedCh);
  if (body.value !== updatedCh.content) body.value = updatedCh.content;
  const titleEl = $('#w-title');
  if (titleEl && titleEl.value !== updatedCh.title) titleEl.value = updatedCh.title;
  const countEl = $('#w-count');
  if (countEl) countEl.textContent = wordCount(updatedCh.content) + ' 字';
  body.scrollTop = prevScrollTop;
  trackEditorChapter(S.chapter, true);
  updateEditorSaved(S.chapter);
  if (highlight && Number.isInteger(highlight.start) && Number.isInteger(highlight.end) && highlight.end > highlight.start) {
    editorHighlightRange(updatedCh.id, highlight.start, highlight.end, { kind: highlight.kind || 'flash', scroll: highlight.scroll !== false });
  } else {
    editorSyncBackdrop();
  }
  return true;
}

/* ---------- 章节菜单 ---------- */
function chapterMenu(ch) {
  openDialog({
    title: ch.title || '章节操作',
    okText: '关闭',
    hideOk: false,
    body: `<div style="display:grid;gap:8px">
      <button class="btn" id="cm-plan" style="justify-content:flex-start">${ICO.spark}生成本章细纲</button>
      <button class="btn" id="cm-hist" style="justify-content:flex-start">${ICO.hist}查看历史版本</button>
      <button class="btn" id="cm-export" style="justify-content:flex-start">${ICO.dl}导出本章（TXT）</button>
      <button class="btn" id="cm-rename" style="justify-content:flex-start">${ICO.text}重命名</button>
      <button class="btn" id="cm-ai-name" style="justify-content:flex-start">${ICO.spark}让 AI 取标题</button>
      <div class="hr" style="margin:6px 0"></div>
      <button class="btn btn-danger" id="cm-del" style="justify-content:flex-start">${ICO.trash}删除本章</button>
    </div>`,
    onOk: () => {}
  });

  $('#cm-plan').onclick = () => { closeDialog(); runWriteAI('chapterplan'); };
  $('#cm-ai-name').onclick = () => { closeDialog(); runWriteAI('naming'); };
  $('#cm-hist').onclick = async () => {
    try { await flushEditor(ch); closeDialog(); await historyDialog(ch); }
    catch (_) { /* Keep the menu and edited text available when saving fails. */ }
  };
  $('#cm-export').onclick = () => {
    downloadText(ch.title + '\n\n' + (ch.content || ''), (ch.title || 'chapter') + '.txt');
    toast('已导出', 'ok');
  };
  $('#cm-rename').onclick = () => { closeDialog(); renameChapterDialog(ch); };
  $('#cm-del').onclick = () => {
    closeDialog();
    confirmDialog('删除章节', `确定删除「${esc(ch.title)}」？此操作不可撤销。`, async () => {
      await deleteChapter(ch);
      await loadNovelData();
      if (S.chapter && S.chapter.id === ch.id) S.chapter = S.chapters[0] || null;
      renderView('write');
      toast('章节已删除', 'ok');
    });
  };
}

/* ---------- 新建 / 重命名章节 ---------- */
async function chapterDialog() {
  if (!S.novel) {
    await quickStartNovel();
    await refreshNovelSwitch();
  }
  const novelId = S.novel.id;
  const next = S.chapters.length + 1;
  openDialog({
    title: '新建章节',
    okText: '创建',
    body: `
      <div class="ai-hint" style="margin-bottom:16px">
        ${ICO.spark}
        <span>留空标题，AI 会依据前后章节自动命名。</span>
      </div>
      <div class="field">
        <label class="label">章节标题</label>
        <input class="input" id="ch-title" placeholder="${aiL(`第 ${next} 章 `, `Chapter ${next}`)}">
      </div>
      <div class="field">
        <label class="label">写作方式</label>
        <div class="seg" id="ch-mode" style="width:100%">
          <button class="on" data-m="blank" style="flex:1">空白开始</button>
          <button data-m="plan" style="flex:1">先出细纲</button>
          <button data-m="draft" style="flex:1">AI 起草</button>
        </div>
      </div>`,
    onOk: async () => {
      let title = dv('#ch-title') || `第 ${next} 章`;
      const mode = $('#ch-mode .on').dataset.m;
      const id = await createChapter({ title, novelId });
      await refreshNovelSwitch();
      if (S.novel?.id !== novelId) return id;
      renderView('write');
      if (mode === 'plan') runWriteAI('chapterplan');
      if (mode === 'draft') runWriteAI('continue');
      return id;
    }
  });

  $$('#ch-mode button').forEach(b => b.onclick = () =>
    $$('#ch-mode button').forEach(x => x.classList.toggle('on', x === b)));
}

function renameChapterDialog(ch) {
  openDialog({
    title: '重命名章节',
    okText: '保存',
    body: `<div class="field">
      <label class="label">章节标题</label>
      <input class="input" id="rn-title" value="${esc(ch.title)}">
    </div>
    <button class="btn btn-ai" id="rn-ai" style="margin-top:10px">${ICO.spark}让 AI 起一个</button>`,
    onOk: async () => {
      const t = dv('#rn-title');
      if (!t) { toast('标题不能为空', 'err'); return false; }
      await flushEditor(ch);
      const previousTitle = ch.title;
      ch.title = t;
      try {
        if (await saveChapter(ch, true, new Set(['title'])) === false) throw new Error('原章节已删除。');
      } catch (error) {
        ch.title = previousTitle;
        throw error;
      }
      renderView('write');
      toast('已重命名', 'ok');
    }
  });
  $('#rn-ai').onclick = async () => {
    const t = genNames(S.novel.genre, '章节标题', 1, ch.content || ch.title).replace(/^\d+\.\s*/, '');
    $('#rn-title').value = t;
  };
}
