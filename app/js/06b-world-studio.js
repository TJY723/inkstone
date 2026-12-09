/* ============================================================
   06b — 可视化世界观工作室五大核心子视图
   1. characters : 角色专属档案（立绘生成/上传、基础数值+雷达图、分章节区间状态/能力/持有物台账）
   2. abilities  : 能力体系与特殊设定图（阶位数值对照表 + 可交互关系网 SVG + 模板/AI定制确认）
   3. map        : 世界舆图工作室（4种地图风格切换、拖拽标注坐标、路线连通、绑定章节/角色）
   4. items      : 物品所属与流转台账（分章所属关系图 + 流转时间轴 + 唯一物品冲突警告）
   5. graph      : 人物关系图谱（圆形立绘节点、作者定义关系+正文线索边、点击打开角色档案）
   ============================================================ */

const WORLD_STUDIO = (() => {
  let _worldShowTerritories = true;
  let _worldTrajectoryCharId = '';
  let _worldMapInspectorOpen = true;

  const _relColors = {
    '同盟': 'var(--rel-ally)', '同伴': 'var(--rel-ally)', '搭档': 'var(--rel-ally)', '好友': 'var(--rel-ally)', '挚友': 'var(--rel-ally)',
    '师徒': 'var(--rel-mentor)', '师父': 'var(--rel-mentor)', '徒弟': 'var(--rel-mentor)', '同门': 'var(--rel-mentor)',
    '亲情': 'var(--rel-kin)', '父子': 'var(--rel-kin)', '母女': 'var(--rel-kin)', '兄弟': 'var(--rel-kin)', '姐妹': 'var(--rel-kin)',
    '敌对': 'var(--rel-rival)', '仇敌': 'var(--rel-rival)', '对手': 'var(--rel-rival)',
    '爱恋': 'var(--rel-love)', '夫妻': 'var(--rel-love)', '恋人': 'var(--rel-love)'
  };

  function _confirmed(kind) {
    return S.entities.filter(e => (!kind || e.kind === kind) && (typeof isUnconfirmedEntity !== 'function' || !isUnconfirmedEntity(e)));
  }

  function _maxChap() {
    return Math.max(12, S.chapters.length, S.outline.length, S.novel?.generation?.chapters?.length || 0);
  }

  function _saveEntityPatch(id, updater) {
    return dbUpdateExisting('entities', id, current => {
      if (!current || current.novelId !== S.novel?.id) return null;
      return { ...updater(current), updatedAt: now() };
    });
  }

  async function _saveNovelWorld(novelId, field, value) {
    const saved = await dbUpdateExisting('novels', novelId, n => ({ ...n, [field]: value, updatedAt: now() }));
    if (saved && S.novel?.id === novelId) S.novel[field] = saved[field];
    return saved;
  }

  function renderRadarSvg(stats) {
    const numStats = (Array.isArray(stats) ? stats : []).filter(s => Number.isFinite(Number(s.value)) && Number(s.max) > 0).slice(0, 6);
    if (numStats.length < 3) return `<div class="small muted" style="text-align:center;padding:18px">至少 3 项数值指标后<br>自动绘制多维能力雷达图</div>`;
    const size = 216, cx = size / 2, cy = size / 2, R = 68;
    const rings = [0.33, 0.66, 1];
    let svg = `<svg viewBox="0 0 ${size} ${size}" width="210" height="210" aria-label="能力数值雷达图">`;
    for (const r of rings) {
      const pts = numStats.map((_, i) => {
        const a = (i / numStats.length) * Math.PI * 2 - Math.PI / 2;
        return `${(cx + Math.cos(a) * R * r).toFixed(1)},${(cy + Math.sin(a) * R * r).toFixed(1)}`;
      }).join(' ');
      svg += `<polygon points="${pts}" fill="none" stroke="var(--line-strong)" stroke-width="1" opacity="0.7"/>`;
    }
    const poly = [];
    numStats.forEach((s, i) => {
      const a = (i / numStats.length) * Math.PI * 2 - Math.PI / 2;
      const ratio = Math.max(0.08, Math.min(1, Number(s.value) / Number(s.max)));
      const x1 = cx + Math.cos(a) * R, y1 = cy + Math.sin(a) * R;
      const lx = cx + Math.cos(a) * (R + 20), ly = cy + Math.sin(a) * (R + 20);
      svg += `<line x1="${cx}" y1="${cy}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="var(--line)" stroke-width="1"/>`;
      svg += `<text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="middle" font-size="11" fill="var(--ink-soft)">${esc(s.label)}</text>`;
      poly.push(`${(cx + Math.cos(a) * R * ratio).toFixed(1)},${(cy + Math.sin(a) * R * ratio).toFixed(1)}`);
    });
    svg += `<polygon points="${poly.join(' ')}" fill="var(--radar-fill)" stroke="var(--radar-stroke)" stroke-width="2"/>`;
    svg += `</svg>`;
    return svg;
  }

  /* ============================================================
     1. 角色专属档案（Portrait + Stats + Time-Sliced Ledger）
     ============================================================ */
  function renderCharacters(box) {
    const chars = S.entities.filter(e => e.kind === 'character');
    if (!chars.length) {
      box.innerHTML = emptyBox(ICO.user, '还没有角色设定', '创建或由 AI 定制第一位角色后，这里会生成ta的专属立绘、数值雷达与时间段持有物档案。',
        `<div class="row-center">
          <button class="btn btn-primary" id="ws-char-add">${ICO.plus}新建角色</button>
          <button class="btn btn-ai" id="ws-char-ai">${ICO.spark}AI 定制角色</button>
        </div>`);
      $('#ws-char-add', box).onclick = () => openQuickCharModal(box);
      $('#ws-char-ai', box).onclick = () => genKind('character');
      return;
    }

    let sel = chars.find(c => c.id === _worldSelectedCharId) || chars[0];
    _worldSelectedCharId = sel.id;
    const maxCh = _maxChap();
    const snap = typeof resolveCharacterSnapshotAtChapter === 'function'
      ? resolveCharacterSnapshotAtChapter(sel, _worldScrubChapter, S.entities)
      : null;
    const ledger = typeof normalizeTimelineLedger === 'function' ? normalizeTimelineLedger(sel.timelineLedger) : [];
    const stats = snap?.stats || [];
    const locs = _confirmed('location');
    const factions = _confirmed('faction');
    const charFaction = sel.factionId ? factions.find(f => f.id === Number(sel.factionId)) : null;
    const galleryList = [];
    if (sel.portrait) galleryList.push({ label: '主定妆立绘', url: sel.portrait });
    (Array.isArray(sel.gallery) ? sel.gallery : []).forEach((g, idx) => {
      const url = typeof g === 'string' ? g : (g?.url || '');
      const label = (typeof g === 'object' && g?.label) || `切面 ${idx + 1}`;
      if (url && !galleryList.some(x => x.url === url)) galleryList.push({ label, url });
    });
    const activePoster = (_worldCharRefUrl && galleryList.some(g => g.url === _worldCharRefUrl))
      ? _worldCharRefUrl
      : (sel.portrait || galleryList[0]?.url || '');
    const isRefView = Boolean(activePoster && sel.portrait && activePoster !== sel.portrait);
    const itemsList = _confirmed('item');
    const heldItems = (snap?.itemsHeld || []).map(it => {
      const match = itemsList.find(x => (it.itemEntityId && x.id === Number(it.itemEntityId)) || x.name === it.name);
      return { name: it.name, id: match?.id || null };
    });
    const mentionedChaps = S.chapters.filter(c => (c.content || '').includes(sel.name) || (c.summary || '').includes(sel.name));

    box.innerHTML = `
      <div class="codex-char-shell">
        <div class="codex-char-stage">
          <aside class="codex-poster-col">
            <div class="codex-poster ${isRefView ? 'is-ref-view' : ''}" data-i18n-skip>
              ${activePoster
                ? `<img src="${esc(activePoster)}" alt="${esc(sel.name)}">`
                : `<div class="codex-poster-mono">${esc((sel.name || '?')[0])}</div>`}
              <div class="codex-poster-overlay">
                <div class="row-wrap">
                  ${snap?.role ? `<span class="tag tag-line">${esc(snap.role)}</span>` : ''}
                  ${charFaction ? `<button type="button" class="tag tag-jade" data-char-jump-fac="${charFaction.id}">${esc(charFaction.name)}</button>` : ''}
                  ${snap?.powerRank ? `<span class="tag tag-gild">${esc(snap.powerRank)}</span>` : ''}
                </div>
                <h2>${esc(sel.name)}</h2>
                ${snap?.status ? `<div class="codex-poster-meta">${esc(snap.status)}</div>` : ''}
              </div>
            </div>
            ${galleryList.length > 1 ? `<div class="codex-ref-strip" data-i18n-skip>
              ${galleryList.map(g => `<button type="button" class="codex-ref-thumb ${g.url === activePoster ? 'on' : ''}" data-char-ref="${esc(g.url)}" title="${esc(g.label)}">
                <img src="${esc(g.url)}" alt="${esc(g.label)}">
                <span>${esc(g.label)}</span>
              </button>`).join('')}
            </div>` : ''}
            <div class="row-wrap" style="justify-content:center">
              <button type="button" class="btn btn-ai btn-sm" id="ws-char-gen-img">${ICO.spark}AI 生成立绘</button>
              <button type="button" class="btn btn-sm" id="ws-char-up-img">${ICO.up}上传肖像</button>
              <input type="file" id="ws-char-file" accept="image/*" style="display:none">
            </div>
          </aside>

          <section class="codex-dossier">
            <div class="codex-dossier-top">
              <div class="ws-scrubber" style="flex:1;min-width:240px">
                <span class="sec-title">时间线切面</span>
                <select class="select" id="ws-char-scrub-sel" style="width:auto;min-width:130px">
                  <option value="latest" ${_worldScrubChapter == null ? 'selected' : ''}>最新综合状态</option>
                  ${Array.from({ length: maxCh }, (_, i) => i + 1).map(n => `<option value="${n}" ${_worldScrubChapter === n ? 'selected' : ''}>第 ${n} 章</option>`).join('')}
                </select>
                <input type="range" id="ws-char-scrub-range" min="1" max="${maxCh}" value="${_worldScrubChapter || maxCh}">
              </div>
              <div class="row-wrap">
                <button type="button" class="btn btn-sm" id="ws-char-export-html">${ICO.globe}导出图鉴 HTML</button>
                <button type="button" class="btn btn-sm" id="ws-char-export-st">${ICO.card}酒馆 V2 卡</button>
                <button type="button" class="btn btn-primary btn-sm" id="ws-char-edit-base">${ICO.edit}编辑外貌与基础档案</button>
              </div>
            </div>

            <div class="codex-section">
              <div class="codex-kv-strip">
                <div>
                  <label>外貌与衣着特征（用于生图与正文防走样）</label>
                  <p data-i18n-skip>${esc(snap?.appearance || '尚未填写，点击右上角补充身高、发色、神态、标志服饰')}</p>
                </div>
                <div>
                  <label>此时所在地点与状态</label>
                  <p data-i18n-skip>${snap?.locationId ? `<button type="button" class="codex-link-chip" data-char-jump-loc="${snap.locationId}">${ICO.pin} ${esc(snap.locationName)}</button>` : (snap?.locationName ? `${ICO.pin} ${esc(snap.locationName)}` : '未绑定地点')} · ${esc(snap?.status || '状态待填写')}</p>
                </div>
                <div>
                  <label>当前掌握能力</label>
                  <p data-i18n-skip>${snap?.abilities?.length ? esc(snap.abilities.join('、')) : '尚未录入能力标签'}</p>
                </div>
                <div>
                  <label>当前持有物品</label>
                  <p data-i18n-skip>${heldItems.length ? heldItems.map(it => it.id ? `<button type="button" class="codex-link-chip" data-char-jump-item="${it.id}">${esc(it.name)}</button>` : esc(it.name)).join(' ') : '此时暂无关键持有物'}</p>
                </div>
              </div>
              <p class="ws-user-text" style="color:var(--ink-soft);line-height:1.85" data-i18n-skip>${esc(sel.description || '暂无人物简介。')}</p>
              ${mentionedChaps.length ? `<div class="codex-appearances" data-i18n-skip>
                <span class="small muted">正文出场章节：</span>
                ${mentionedChaps.slice(0, 8).map(ch => `<button type="button" class="tag tag-line" data-char-jump-chap="${ch.id}">第${ch.orderNum || (S.chapters.indexOf(ch) + 1)}章 ${esc(shortTitle(ch.title || '', 10))}</button>`).join('')}
              </div>` : ''}
            </div>

            <div class="codex-section">
              <div class="sec-head" style="margin:0">
                <span class="sec-title">基础数值与雷达图 (${stats.length} 项)</span>
                <button type="button" class="btn btn-sm" id="ws-char-edit-stats">${ICO.plus}配置基础数值</button>
              </div>
              <div class="ws-stats-card" style="padding:14px 0;border:0;background:transparent">
                <div>
                  ${stats.length ? `<div class="ws-stat-bars">
                    ${stats.map(s => {
                      const isNum = Number.isFinite(Number(s.value)) && Number(s.max) > 0;
                      const pct = isNum ? Math.max(0, Math.min(100, Math.round(Number(s.value) / Number(s.max) * 100))) : 50;
                      return `<div class="ws-stat-row" data-i18n-skip>
                        <div class="ws-stat-meta"><b>${esc(s.label)}</b><span class="tnum">${esc(String(s.value))}${isNum ? ` / ${esc(String(s.max))}` : ''}${s.unit ? ` ${esc(s.unit)}` : ''}</span></div>
                        <div class="ws-stat-track"><div class="ws-stat-fill" style="width:${pct}%"></div></div>
                      </div>`;
                    }).join('')}
                  </div>` : `<p class="small muted">添加生命、灵力、战力、资产、精神力等基础数值，生成章节时 AI 将严格按数值区间书写。</p>`}
                </div>
                <div class="ws-radar-wrap">${renderRadarSvg(stats)}</div>
              </div>
            </div>

            <div class="codex-section">
              <div class="sec-head" style="margin:0">
                <div>
                  <span class="sec-title">分时间段状态、能力与物品持有台账</span>
                  <p class="small muted" style="margin-top:3px">精确记录第 X–Y 章做了什么、拥有哪件器物、战力如何演化。</p>
                </div>
                <button type="button" class="btn btn-primary btn-sm" id="ws-ledger-add">${ICO.plus}新增时间段记录</button>
              </div>
              ${ledger.length ? ledger.map(row => {
                const active = _worldScrubChapter != null && row.fromChapter <= _worldScrubChapter && (row.toChapter == null || _worldScrubChapter <= row.toChapter);
                const spanTxt = row.toChapter == null ? `第 ${row.fromChapter} 章起` : `第 ${row.fromChapter}–${row.toChapter} 章`;
                const locName = (row.locationId && locs.find(l => l.id === row.locationId)?.name) || row.locationName || '';
                return `<article class="ws-ledger-row ${active ? 'active-span' : ''}">
                  <div class="ws-ledger-head">
                    <div class="row-wrap" data-i18n-skip>
                      <span class="tag tag-jade">${esc(spanTxt)}${row.timeLabel ? ` · ${esc(row.timeLabel)}` : ''}</span>
                      ${locName ? `<span class="tag tag-line">${ICO.pin} ${esc(locName)}</span>` : ''}
                      ${row.powerRank ? `<span class="tag tag-gild">${esc(row.powerRank)}</span>` : ''}
                      ${row.unitChange ? `<span class="tag tag-ok">${esc(row.unitChange)}</span>` : ''}
                    </div>
                    <div class="row-wrap">
                      <button type="button" class="btn btn-sm btn-ghost" data-lg-edit="${esc(row.id)}">编辑</button>
                      <button type="button" class="btn btn-sm btn-ghost" data-lg-del="${esc(row.id)}">删除</button>
                    </div>
                  </div>
                  <div class="ws-ledger-chips" data-i18n-skip>
                    ${row.status ? `<span class="small"><b>状态：</b>${esc(row.status)}</span>` : ''}
                    ${row.abilities.length ? `<span class="small"><b>能力：</b>${esc(row.abilities.join('、'))}</span>` : ''}
                    ${row.items.length ? `<span class="small"><b>物品变动：</b>${row.items.map(it => `[${esc(it.action)}] ${esc(it.name)}`).join('，')}</span>` : ''}
                  </div>
                  ${row.note ? `<p class="small muted ws-user-text" data-i18n-skip>${esc(row.note)}</p>` : ''}
                </article>`;
              }).join('') : `<p class="small muted">尚未记录分章时间段演化。</p>`}
            </div>
          </section>
        </div>

        <nav class="codex-filmstrip" aria-label="切换角色">
          ${chars.map(c => `<button type="button" class="codex-film-card ${c.id === sel.id ? 'on' : ''}" data-ws-char="${c.id}">
            <div class="codex-film-art" data-i18n-skip>${c.portrait ? `<img src="${esc(c.portrait)}" alt="${esc(c.name)}">` : `<span class="ws-mono" style="font-size:28px">${esc((c.name || '?')[0])}</span>`}</div>
            <b data-i18n-skip>${esc(c.name)}</b>
            <span data-i18n-skip>${esc(c.powerRank || c.role || '')}</span>
          </button>`).join('')}
          <button type="button" class="codex-film-card" id="ws-char-add" style="justify-content:center;align-items:center;padding:12px">
            ${ICO.plus}<b>新增角色</b>
          </button>
          <button type="button" class="codex-film-card" id="ws-char-ai" style="justify-content:center;align-items:center;padding:12px">
            ${ICO.spark}<b>AI 定制</b>
          </button>
        </nav>
      </div>`;

    $$('[data-ws-char]', box).forEach(b => b.onclick = () => {
      _worldSelectedCharId = +b.dataset.wsChar;
      _worldCharRefUrl = null;
      renderCharacters(box);
    });
    $$('[data-char-ref]', box).forEach(b => b.onclick = () => {
      _worldCharRefUrl = b.dataset.charRef;
      renderCharacters(box);
    });
    $$('[data-char-jump-fac]', box).forEach(b => b.onclick = () => go('world', { tab: 'factions', factionId: +b.dataset.charJumpFac }));
    $$('[data-char-jump-loc]', box).forEach(b => b.onclick = () => go('world', { tab: 'map', locationId: +b.dataset.charJumpLoc }));
    $$('[data-char-jump-item]', box).forEach(b => b.onclick = () => go('world', { tab: 'items', itemId: +b.dataset.charJumpItem }));
    $$('[data-char-jump-chap]', box).forEach(b => b.onclick = () => {
      const ch = S.chapters.find(c => c.id === +b.dataset.charJumpChap);
      if (ch) { S.chapter = ch; go('write'); }
    });
    $('#ws-char-add', box).onclick = () => openQuickCharModal(box);
    $('#ws-char-ai', box).onclick = () => genKind('character');

    const scrubSel = $('#ws-char-scrub-sel', box);
    const scrubRange = $('#ws-char-scrub-range', box);
    if (scrubSel) scrubSel.onchange = () => {
      _worldScrubChapter = scrubSel.value === 'latest' ? null : Number(scrubSel.value);
      renderCharacters(box);
    };
    if (scrubRange) scrubRange.oninput = () => {
      _worldScrubChapter = Number(scrubRange.value);
      renderCharacters(box);
    };

    $('#ws-char-gen-img', box).onclick = () => {
      const prompt = typeof composeCharacterPortraitPrompt === 'function'
        ? composeCharacterPortraitPrompt(sel, S.novel, _worldScrubChapter, S.entities)
        : `角色立绘：${sel.name}`;
      openImageGenDialog({
        title: `角色立绘生成 · ${sel.name}`,
        defaultPrompt: prompt,
        defaultSize: '768x1024',
        currentImage: activePoster || '',
        referenceImages: galleryList,
        onSave: async img => {
          const saved = await _saveEntityPatch(sel.id, cur => {
            const g = Array.isArray(cur.gallery) ? [...cur.gallery] : [];
            if (cur.portrait && !g.some(x => (x?.url || x) === cur.portrait)) {
              g.unshift({ label: '旧版定妆', url: cur.portrait });
            }
            if (!g.some(x => (x?.url || x) === img.dataUrl)) {
              g.unshift({ label: 'AI 创作立绘', url: img.dataUrl });
            }
            return { ...cur, portrait: img.dataUrl, gallery: g.slice(0, 8) };
          });
          if (saved) { _worldCharRefUrl = img.dataUrl; Object.assign(sel, saved); renderCharacters(box); toast('角色立绘已保存', 'ok'); }
        }
      });
    };

    const upImg = $('#ws-char-up-img', box);
    const fileEl = $('#ws-char-file', box);
    upImg.onclick = () => fileEl.click();
    fileEl.onchange = async () => {
      const f = fileEl.files?.[0];
      if (!f || typeof readLocalImageFile !== 'function') return;
      try {
        const dataUrl = await readLocalImageFile(f);
        const saved = await _saveEntityPatch(sel.id, cur => ({ ...cur, portrait: dataUrl }));
        if (saved) { Object.assign(sel, saved); renderCharacters(box); toast('肖像已上传保存', 'ok'); }
      } catch (e) { toast(e.message, 'err'); }
      fileEl.value = '';
    };

    $('#ws-char-edit-base', box).onclick = () => openCharBaseDialog(sel, box);
    const expHtmlBtn = $('#ws-char-export-html', box);
    if (expHtmlBtn) expHtmlBtn.onclick = () => exportCharacterSheetFile(sel, S.novel, S.entities);
    const expStBtn = $('#ws-char-export-st', box);
    if (expStBtn) expStBtn.onclick = () => exportSillyTavernCardV2PNG(sel, S.novel, S.entities);
    $('#ws-char-edit-stats', box).onclick = () => openCharStatsDialog(sel, box);
    $('#ws-ledger-add', box).onclick = () => openLedgerEntryDialog(sel, null, box);
    $$('[data-lg-edit]', box).forEach(b => b.onclick = () => {
      const row = ledger.find(x => x.id === b.dataset.lgEdit);
      if (row) openLedgerEntryDialog(sel, row, box);
    });
    $$('[data-lg-del]', box).forEach(b => b.onclick = async () => {
      const next = ledger.filter(x => x.id !== b.dataset.lgDel);
      const saved = await _saveEntityPatch(sel.id, cur => ({ ...cur, timelineLedger: next }));
      if (saved) { Object.assign(sel, saved); renderCharacters(box); toast('已删除时间段记录', 'ok'); }
    });
  }

  function openQuickCharModal(box) {
    openDialog({
      title: '新建角色档案',
      okText: '创建角色',
      body: `
        <div class="field"><label class="label">角色姓名 <span class="req">*</span></label><input class="input" id="qc-name" placeholder="例：沈砚舟"></div>
        <div class="field"><label class="label">身份定位</label><input class="input" id="qc-role" placeholder="例：重生军医 / 隐世剑修"></div>
        <div class="field"><label class="label">外貌与标志特征（生图与正文依据）</label><textarea class="textarea" id="qc-app" rows="2" placeholder="例：黑衣高马尾，左眉尾有一道浅疤，佩青铜罗盘"></textarea></div>
        <div class="field"><label class="label">性格与经历简介</label><textarea class="textarea" id="qc-desc" rows="3" placeholder="人物动机、说话口吻与核心秘密"></textarea></div>`,
      onOk: async () => {
        const name = dv('#qc-name');
        if (!name) { toast('请填写角色姓名', 'err'); return false; }
        const id = await dbAdd('entities', {
          novelId: S.novel.id, kind: 'character', name, role: dv('#qc-role'),
          appearance: dv('#qc-app'), description: dv('#qc-desc'),
          origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed',
          baseStats: [{ label: '体魄', value: 60, max: 100, unit: '点' }, { label: '精神', value: 70, max: 100, unit: '点' }, { label: '战力', value: 50, max: 100, unit: '点' }],
          timelineLedger: [], createdAt: now(), updatedAt: now()
        });
        await touchNovel();
        await loadNovelData();
        _worldSelectedCharId = id;
        renderCharacters(box);
        toast('已创建角色档案', 'ok');
      }
    });
  }

  function openCharBaseDialog(sel, box) {
    const locs = _confirmed('location');
    const factions = _confirmed('faction');
    const tiers = normalizeWorldSystem(S.novel?.worldSystem).tiers;
    openDialog({
      title: `编辑基础档案 · ${sel.name}`,
      wide: true,
      okText: '保存档案',
      body: `
        <div class="row" style="gap:12px">
          <div class="field" style="flex:1"><label class="label">角色姓名</label><input class="input" id="cb-name" value="${esc(sel.name || '')}"></div>
          <div class="field" style="flex:1"><label class="label">身份定位</label><input class="input" id="cb-role" value="${esc(sel.role || '')}" placeholder="主角 / 关键反派 / 师尊"></div>
          <div class="field" style="flex:1"><label class="label">所属势力</label><select class="select" id="cb-faction"><option value="">独立 / 暂不属任何势力</option>${factions.map(f => `<option value="${f.id}" ${Number(sel.factionId) === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></div>
        </div>
        <div class="row" style="gap:12px">
          <div class="field" style="flex:1"><label class="label">初始 / 当前状态</label><input class="input" id="cb-status" value="${esc(sel.currentStatus || '')}" placeholder="例：潜伏闭关 / 重伤逃亡"></div>
          <div class="field" style="flex:1"><label class="label">初始 / 当前力量阶位</label><input class="input" id="cb-rank" list="cb-tier-list" value="${esc(sel.powerRank || '')}" placeholder="例：炼气三层 / 二阶念力师"><datalist id="cb-tier-list">${tiers.map(t => `<option value="${esc(t.name)}">`).join('')}</datalist></div>
          <div class="field" style="flex:1"><label class="label">常驻地图地点</label><select class="select" id="cb-loc"><option value="">未绑定地点</option>${locs.map(l => `<option value="${l.id}" ${Number(sel.locationId) === l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></div>
        </div>
        <div class="field"><label class="label">外貌与形象特征（AI 生图 & 防OOC核心描述）</label><textarea class="textarea" id="cb-app" rows="3" placeholder="发色眸色、身高体型、服装佩饰、气质神态">${esc(sel.appearance || '')}</textarea></div>
        <div class="field"><label class="label">初始能力列表（逗号或顿号分隔）</label><input class="input" id="cb-ab" value="${esc((Array.isArray(sel.abilities) ? sel.abilities : []).join('、'))}" placeholder="例：消费十倍返现、基础鉴定眼、御剑术"></div>
        <div class="field"><label class="label">性格与人物小传</label><textarea class="textarea" id="cb-desc" rows="4">${esc(sel.description || '')}</textarea></div>`,
      onOk: async () => {
        const name = dv('#cb-name');
        if (!name) { toast('姓名不能为空', 'err'); return false; }
        const saved = await _saveEntityPatch(sel.id, cur => ({
          ...cur,
          name,
          role: dv('#cb-role'),
          factionId: dv('#cb-faction') ? Number(dv('#cb-faction')) : null,
          currentStatus: dv('#cb-status'),
          powerRank: dv('#cb-rank'),
          locationId: dv('#cb-loc') ? Number(dv('#cb-loc')) : null,
          appearance: dv('#cb-app'),
          abilities: dv('#cb-ab').split(/[、,，]+/).map(s => s.trim()).filter(Boolean),
          description: dv('#cb-desc')
        }));
        if (saved) { Object.assign(sel, saved); renderCharacters(box); toast('角色基础档案已更新', 'ok'); }
      }
    });
  }

  function openCharStatsDialog(sel, box) {
    const existing = normalizeStatsList(sel.baseStats);
    const seedRows = existing.length ? existing : [
      { label: '战力', value: 60, max: 100, unit: '点' },
      { label: '精神', value: 75, max: 100, unit: '点' },
      { label: '体魄', value: 55, max: 100, unit: '点' },
      { label: '资源', value: 30, max: 100, unit: '万' }
    ];
    openDialog({
      title: `配置基础数值 · ${sel.name}`,
      wide: true,
      okText: '保存数值',
      body: `
        <p class="small muted" style="margin-bottom:10px">支持自定义任意属性名、当前值、上限值与单位（例如：灵力 320 / 500 点、资产 1200 / 5000 万）。至少 3 项自动绘出雷达图。</p>
        <div id="cs-rows" style="display:grid;gap:8px">
          ${seedRows.map(s => `<div class="row cs-row" style="gap:8px">
            <input class="input" data-cs-label value="${esc(s.label)}" placeholder="属性名" style="flex:1.2">
            <input class="input" data-cs-val type="number" value="${esc(s.value)}" placeholder="当前值" style="flex:.8">
            <input class="input" data-cs-max type="number" value="${esc(s.max)}" placeholder="上限" style="flex:.8">
            <input class="input" data-cs-unit value="${esc(s.unit)}" placeholder="单位" style="flex:.7">
            <button type="button" class="btn btn-sm btn-ghost" data-cs-rm>×</button>
          </div>`).join('')}
        </div>
        <button type="button" class="btn btn-sm" id="cs-add" style="margin-top:10px">${ICO.plus}添加一行数值</button>`,
      onOk: async () => {
        const rows = $$('.cs-row', $('#dialog')).map(r => ({
          label: $('[data-cs-label]', r).value.trim(),
          value: Number($('[data-cs-val]', r).value) || 0,
          max: Math.max(1, Number($('[data-cs-max]', r).value) || 100),
          unit: $('[data-cs-unit]', r).value.trim()
        })).filter(r => r.label);
        const saved = await _saveEntityPatch(sel.id, cur => ({ ...cur, baseStats: rows }));
        if (saved) { Object.assign(sel, saved); renderCharacters(box); toast('角色数值已保存', 'ok'); }
      }
    });
    const dlg = $('#dialog');
    const bindRm = () => $$('[data-cs-rm]', dlg).forEach(b => b.onclick = () => b.closest('.cs-row')?.remove());
    bindRm();
    $('#cs-add', dlg).onclick = () => {
      const div = document.createElement('div');
      div.className = 'row cs-row';
      div.style.gap = '8px';
      div.innerHTML = `<input class="input" data-cs-label placeholder="属性名" style="flex:1.2"><input class="input" data-cs-val type="number" value="50" style="flex:.8"><input class="input" data-cs-max type="number" value="100" style="flex:.8"><input class="input" data-cs-unit placeholder="单位" style="flex:.7"><button type="button" class="btn btn-sm btn-ghost" data-cs-rm>×</button>`;
      $('#cs-rows', dlg).appendChild(div);
      bindRm();
    };
  }

  function openLedgerEntryDialog(sel, existingRow, box) {
    const locs = _confirmed('location');
    const items = _confirmed('item');
    const tiers = normalizeWorldSystem(S.novel?.worldSystem).tiers;
    const itemStr = existingRow?.items?.length
      ? existingRow.items.map(it => `${it.action}:${it.name}`).join('，')
      : '';
    openDialog({
      title: existingRow ? `编辑时间段记录 · ${sel.name}` : `新增时间段记录 · ${sel.name}`,
      wide: true,
      okText: '保存记录',
      body: `
        <div class="row" style="gap:10px">
          <div class="field" style="flex:1"><label class="label">起始章节 <span class="req">*</span></label><input class="input" id="lg-from" type="number" min="1" value="${existingRow?.fromChapter || 1}"></div>
          <div class="field" style="flex:1"><label class="label">结束章节（留空=持续至今）</label><input class="input" id="lg-to" type="number" min="1" value="${existingRow?.toChapter ?? ''}" placeholder="留空表示持续"></div>
          <div class="field" style="flex:1.3"><label class="label">故事时间标识</label><input class="input" id="lg-time" value="${esc(existingRow?.timeLabel || '')}" placeholder="例：灾变第 7 天 / 半年后"></div>
        </div>
        <div class="row" style="gap:10px">
          <div class="field" style="flex:1"><label class="label">期间所在地图地点</label><select class="select" id="lg-loc"><option value="">沿用上阶段地点</option>${locs.map(l => `<option value="${l.id}" ${existingRow?.locationId === l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></div>
          <div class="field" style="flex:1"><label class="label">此时状态/正在做什么</label><input class="input" id="lg-status" value="${esc(existingRow?.status || '')}" placeholder="例：疯狂囤货筹建安全屋"></div>
        </div>
        <div class="row" style="gap:10px">
          <div class="field" style="flex:1"><label class="label">所处力量阶位</label><input class="input" id="lg-rank" list="lg-tier-dl" value="${esc(existingRow?.powerRank || '')}" placeholder="例：二阶念力师"><datalist id="lg-tier-dl">${tiers.map(t => `<option value="${esc(t.name)}">`).join('')}</datalist></div>
          <div class="field" style="flex:1"><label class="label">单位 / 量级变化</label><input class="input" id="lg-unit" value="${esc(existingRow?.unitChange || '')}" placeholder="例：储物空间 50m³ → 500m³"></div>
        </div>
        <div class="field"><label class="label">本阶段新掌握或激活的能力（逗号分隔）</label><input class="input" id="lg-ab" value="${esc((existingRow?.abilities || []).join('、'))}" placeholder="例：精神探测、十倍暴击"></div>
        <div class="field">
          <label class="label">本阶段持有 / 获得 / 转出 / 消耗物品</label>
          <div class="chips" style="margin-bottom:6px">
            ${items.slice(0, 8).map(it => `<button type="button" class="chip" data-lg-pick-item="${esc(it.name)}">+ 获得:${esc(it.name)}</button>`).join('')}
          </div>
          <input class="input" id="lg-items" value="${esc(itemStr)}" placeholder="格式如：获得:青铜残剑，转出:旧怀表（也可直接写物品名）">
        </div>
        <div class="field"><label class="label">阶段事件与行为备忘</label><textarea class="textarea" id="lg-note" rows="2" placeholder="这段时间做了什么核心决定或伏笔…">${esc(existingRow?.note || '')}</textarea></div>`,
      onOk: async () => {
        const fromChapter = Math.max(1, parseInt(dv('#lg-from'), 10) || 1);
        const toRaw = dv('#lg-to');
        const toChapter = toRaw ? Math.max(1, parseInt(toRaw, 10)) : null;
        if (toChapter != null && toChapter < fromChapter) { toast('结束章节不能早于起始章节', 'err'); return false; }
        const parsedItems = dv('#lg-items').split(/[、,，]+/).map(s => s.trim()).filter(Boolean).map(tok => {
          const m = tok.match(/^(获得|持有|转出|消耗|损毁)[:：](.+)$/);
          const action = m ? m[1] : '持有';
          const name = (m ? m[2] : tok).trim();
          const matched = items.find(i => i.name === name);
          return { itemEntityId: matched?.id || null, name, action };
        });
        const locId = dv('#lg-loc') ? Number(dv('#lg-loc')) : null;
        const entry = {
          id: existingRow?.id || uid(),
          fromChapter,
          toChapter,
          timeLabel: dv('#lg-time'),
          locationId: locId,
          locationName: locId ? (locs.find(l => l.id === locId)?.name || '') : '',
          status: dv('#lg-status'),
          powerRank: dv('#lg-rank'),
          unitChange: dv('#lg-unit'),
          abilities: dv('#lg-ab').split(/[、,，]+/).map(s => s.trim()).filter(Boolean),
          items: parsedItems,
          note: dv('#lg-note')
        };
        const list = normalizeTimelineLedger(sel.timelineLedger);
        const next = existingRow ? list.map(x => x.id === existingRow.id ? entry : x) : [...list, entry];
        const saved = await _saveEntityPatch(sel.id, cur => ({ ...cur, timelineLedger: next }));
        if (saved) { Object.assign(sel, saved); renderCharacters(box); toast('时间段状态记录已保存', 'ok'); }
      }
    });
    const dlg = $('#dialog');
    $$('[data-lg-pick-item]', dlg).forEach(b => b.onclick = () => {
      const inp = $('#lg-items', dlg);
      const val = `获得:${b.dataset.lgPickItem}`;
      inp.value = inp.value.trim() ? `${inp.value.trim()}，${val}` : val;
    });
  }

  /* ============================================================
     2. 能力体系与特殊设定图（能力表 + SVG关系图）
     ============================================================ */
  function renderAbilities(box) {
    const sys = normalizeWorldSystem(S.novel.worldSystem);
    const chars = _confirmed('character');
    const rules = _confirmed('rule');

    const w = 860, h = Math.max(320, 120 + sys.tiers.length * 52);
    let svg = `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto" aria-label="能力体系与特殊设定关系图">
      <rect width="${w}" height="${h}" fill="var(--paper-hi2)" rx="12"/>`;
    const tierNodes = sys.tiers.map((t, i) => ({
      name: t.name,
      sub: t.unitScale || `第 ${t.rank} 阶`,
      x: 110 + ((i % 4) * 205),
      y: 80 + Math.floor(i / 4) * 120,
      color: 'var(--jade)'
    }));
    const ruleNodes = rules.slice(0, 4).map((r, i) => ({
      name: r.name,
      sub: '世界法则',
      x: 140 + i * 195,
      y: h - 75,
      color: 'var(--gild)'
    }));
    const allNodes = [...tierNodes, ...ruleNodes];
    // 连线：顺序进阶线 + 用户定义特殊设定关系线
    for (let i = 0; i < tierNodes.length - 1; i++) {
      const a = tierNodes[i], b = tierNodes[i + 1];
      svg += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="var(--jade)" stroke-width="2" stroke-dasharray="5 4" opacity="0.55"/>`;
    }
    sys.relations.forEach(rel => {
      const a = allNodes.find(n => n.name === rel.fromLabel);
      const b = allNodes.find(n => n.name === rel.toLabel);
      if (a && b) {
        const col = rel.kind === 'counter' || rel.kind === 'cost' ? 'var(--clay)' : 'var(--gild)';
        svg += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${col}" stroke-width="2"/>`;
        svg += `<text x="${((a.x + b.x) / 2).toFixed(1)}" y="${((a.y + b.y) / 2 - 6).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="600" fill="${col}">${esc(rel.label)}</text>`;
      }
    });
    allNodes.forEach(n => {
      svg += `<g transform="translate(${n.x},${n.y})">
        <rect x="-76" y="-26" width="152" height="52" rx="10" fill="var(--paper-raised)" stroke="${n.color}" stroke-width="1.8"/>
        <text y="-2" text-anchor="middle" font-size="13" font-weight="600" fill="var(--ink)">${esc(n.name.slice(0, 12))}</text>
        <text y="16" text-anchor="middle" font-size="11" fill="var(--ink-mute)">${esc(n.sub.slice(0, 16))}</text>
      </g>`;
    });
    svg += `</svg>`;

    box.innerHTML = `
      <div style="display:grid;gap:18px">
        <div class="ws-panel-card">
          <div class="ws-ledger-head">
            <div>
              <h2 style="font-family:var(--font-serif);font-size:21px;font-weight:500" data-i18n-skip>${esc(sys.name || '能力体系与数值对照表')}</h2>
              <p class="small muted" data-i18n-skip>${esc(sys.summary || '定义力量阶位、数值单位换算、核心异能规则与彼此克制/代价关系，让战力永远不崩。')}</p>
            </div>
            <div class="row-wrap">
              <button type="button" class="btn btn-sm" id="ws-sys-meta">编辑体系名称</button>
              <button type="button" class="btn btn-sm btn-primary" id="ws-tier-add">${ICO.plus}新增能力阶位</button>
              <button type="button" class="btn btn-sm" id="ws-rel-add">${ICO.flow}添加设定关系</button>
              <button type="button" class="btn btn-sm btn-ai" id="ws-sys-gen">${ICO.spark}AI / 模板定制能力表</button>
            </div>
          </div>

          ${sys.tiers.length ? `<div class="ws-monolith-grid">
            ${sys.tiers.map(t => {
              const holders = chars.filter(c => c.powerRank === t.name);
              const pct = Math.min(100, Math.round((t.rank / Math.max(1, sys.tiers.length)) * 100));
              return `<article class="ws-monolith-card">
                <div class="ws-monolith-head">
                  <div class="ws-tier-rank tnum">${t.rank}</div>
                  <div style="min-width:0;flex:1" data-i18n-skip>
                    <b>${esc(t.name)}</b>
                    <div class="small muted">${esc(t.unitScale || '未设单位量级')}</div>
                  </div>
                  <div class="row-wrap">
                    <button type="button" class="btn btn-sm btn-ghost" data-tier-edit="${esc(t.id)}">编辑</button>
                    <button type="button" class="btn btn-sm btn-ghost" data-tier-del="${esc(t.id)}">删</button>
                  </div>
                </div>
                <div class="ws-monolith-bar"><span style="width:${pct}%"></span></div>
                <div class="ws-monolith-body" data-i18n-skip>
                  <div><span class="small muted">核心能力</span><p>${esc(t.abilities || '暂无核心能力描述')}</p></div>
                  <div><span class="small muted">制约与代价</span><p class="muted">${esc(t.limit || '无特殊限制/代价')}</p></div>
                </div>
                <div class="ws-monolith-foot" data-i18n-skip>
                  ${holders.length ? holders.map(h => `<button type="button" class="fac-member-chip" data-jump-char="${h.id}">
                    ${h.portrait ? `<img src="${esc(h.portrait)}" alt="${esc(h.name)}">` : `<span>${esc((h.name || '?')[0])}</span>`}
                    <span>${esc(h.name)}</span>
                  </button>`).join('') : '<span class="small muted">暂未有角色处于此阶位</span>'}
                </div>
              </article>`;
            }).join('')}
          </div>` : emptyBox(ICO.scale, '还没有能力阶位表', '点击「新增能力阶位」或让 AI 按题材定制一套严谨的力量体系与单位换算表。',
            `<button type="button" class="btn btn-primary" id="ws-sys-gen2">${ICO.spark}定制生成能力体系</button>`)}
        </div>

        ${rules.length ? `<div class="ws-panel-card">
          <div class="sec-head" style="margin:0 0 12px">
            <span class="sec-title">世界运转铁律与代价铭牌 (${rules.length})</span>
            <button type="button" class="btn btn-sm" id="ws-rule-add">${ICO.plus}新增规则</button>
          </div>
          <div class="ws-rule-grid">
            ${rules.map(r => `<article class="ws-rule-tablet" data-i18n-skip>
              <div class="row-between">
                <b>${esc(r.name)}</b>
                <button type="button" class="btn btn-sm btn-ghost" data-rule-edit="${r.id}">编辑</button>
              </div>
              <p class="small muted ws-user-text">${esc(r.description || '暂无规则说明')}</p>
            </article>`).join('')}
          </div>
        </div>` : ''}

        <div class="ws-panel-card">
          <div class="sec-head" style="margin:0">
            <span class="sec-title">特殊设定关系图（进阶 · 克制 · 代价）</span>
            <button type="button" class="btn btn-sm" id="ws-sys-svg">${ICO.dl}导出 SVG</button>
          </div>
          <div id="ws-ability-svg">${sys.tiers.length || rules.length ? svg : '<p class="small muted">添加能力阶位或「规则」设定后，自动绘制关系图谱。</p>'}</div>
        </div>
      </div>`;

    $('#ws-sys-meta', box).onclick = () => {
      openDialog({
        title: '编辑能力体系概览',
        okText: '保存',
        body: `
          <div class="field"><label class="label">体系名称</label><input class="input" id="sm-name" value="${esc(sys.name)}" placeholder="例：九阶觉醒者战力体系 / 修真九境"></div>
          <div class="field"><label class="label">核心运转法则说明</label><textarea class="textarea" id="sm-sum" rows="3" placeholder="例：每高一阶精神力翻倍，越阶动用高阶异能会折损寿命">${esc(sys.summary)}</textarea></div>`,
        onOk: async () => {
          await _saveNovelWorld(S.novel.id, 'worldSystem', { ...sys, name: dv('#sm-name'), summary: dv('#sm-sum') });
          renderAbilities(box);
          toast('已保存体系说明', 'ok');
        }
      });
    };

    $('#ws-tier-add', box).onclick = () => openTierDialog(sys, null, box);
    $('#ws-rel-add', box).onclick = () => openSysRelDialog(sys, allNodes.map(n => n.name), box);
    const openGen = () => openSystemGenDialog(sys, box);
    $('#ws-sys-gen', box).onclick = openGen;
    const g2 = $('#ws-sys-gen2', box);
    if (g2) g2.onclick = openGen;
    $('#ws-sys-svg', box).onclick = () => exportSVG($('#ws-ability-svg', box), `${S.novel.title}-能力体系图.svg`);
    $$('[data-tier-edit]', box).forEach(b => b.onclick = () => openTierDialog(sys, sys.tiers.find(t => t.id === b.dataset.tierEdit), box));
    $$('[data-tier-del]', box).forEach(b => b.onclick = async () => {
      await _saveNovelWorld(S.novel.id, 'worldSystem', { ...sys, tiers: sys.tiers.filter(t => t.id !== b.dataset.tierDel) });
      renderAbilities(box);
    });
    $$('[data-jump-char]', box).forEach(b => b.onclick = () => {
      _worldSelectedCharId = +b.dataset.jumpChar;
      _worldCharRefUrl = null;
      _worldTab = 'characters';
      renderView('world');
    });
    const ruleAdd = $('#ws-rule-add', box);
    if (ruleAdd) ruleAdd.onclick = () => entityDialog({ kind: 'rule' });
    $$('[data-rule-edit]', box).forEach(b => b.onclick = () => {
      const r = rules.find(x => x.id === +b.dataset.ruleEdit);
      if (r) entityDialog(r);
    });
  }

  function openTierDialog(sys, existing, box) {
    openDialog({
      title: existing ? '编辑能力阶位' : '新增能力阶位',
      okText: '保存',
      body: `
        <div class="row" style="gap:10px">
          <div class="field" style="width:110px"><label class="label">阶位序号</label><input class="input" id="tr-rank" type="number" min="1" value="${existing?.rank || sys.tiers.length + 1}"></div>
          <div class="field" style="flex:1"><label class="label">阶位 / 境界名称 <span class="req">*</span></label><input class="input" id="tr-name" value="${esc(existing?.name || '')}" placeholder="例：二阶 · 唤灵境"></div>
          <div class="field" style="flex:1"><label class="label">单位 / 量级换算</label><input class="input" id="tr-unit" value="${esc(existing?.unitScale || '')}" placeholder="例：灵力 500 点 · 可御剑短途飞行"></div>
        </div>
        <div class="field"><label class="label">核心能力与标志表现</label><textarea class="textarea" id="tr-ab" rows="2">${esc(existing?.abilities || '')}</textarea></div>
        <div class="field"><label class="label">限制、瓶颈与代价</label><input class="input" id="tr-lim" value="${esc(existing?.limit || '')}" placeholder="例：需筑基丹破境，强行出手耗寿三年"></div>`,
      onOk: async () => {
        const name = dv('#tr-name');
        if (!name) { toast('请填写阶位名称', 'err'); return false; }
        const tier = {
          id: existing?.id || uid(),
          rank: Math.max(1, parseInt(dv('#tr-rank'), 10) || 1),
          name, unitScale: dv('#tr-unit'), abilities: dv('#tr-ab'), limit: dv('#tr-lim')
        };
        const nextTiers = existing ? sys.tiers.map(t => t.id === existing.id ? tier : t) : [...sys.tiers, tier];
        await _saveNovelWorld(S.novel.id, 'worldSystem', normalizeWorldSystem({ ...sys, tiers: nextTiers }));
        renderAbilities(box);
        toast('能力阶位已保存', 'ok');
      }
    });
  }

  function openSysRelDialog(sys, nodeNames, box) {
    openDialog({
      title: '添加特殊设定关系',
      okText: '添加连线',
      body: `
        <div class="field"><label class="label">起点概念（阶位或规则名）</label><input class="input" id="sr-from" list="sr-nodes" placeholder="输入或选择已有节点"><datalist id="sr-nodes">${nodeNames.map(n => `<option value="${esc(n)}">`).join('')}</datalist></div>
        <div class="field"><label class="label">关系类型与说明</label><div class="row" style="gap:8px"><select class="select" id="sr-kind" style="width:130px"><option value="upgrade">进阶</option><option value="counter">克制</option><option value="cost">代价</option><option value="derive">衍生</option></select><input class="input" id="sr-label" placeholder="例：克制 / 爆发代价" style="flex:1"></div></div>
        <div class="field"><label class="label">终点概念</label><input class="input" id="sr-to" list="sr-nodes" placeholder="输入或选择已有节点"></div>`,
      onOk: async () => {
        const fromLabel = dv('#sr-from'), toLabel = dv('#sr-to');
        if (!fromLabel || !toLabel) { toast('请填写起点与终点', 'err'); return false; }
        const rel = { id: uid(), fromLabel, toLabel, kind: dv('#sr-kind'), label: dv('#sr-label') || '关联' };
        await _saveNovelWorld(S.novel.id, 'worldSystem', { ...sys, relations: [...sys.relations, rel] });
        renderAbilities(box);
        toast('已添加设定关系', 'ok');
      }
    });
  }

  function openSystemGenDialog(sys, box) {
    const online = typeof worldOnline === 'function' && worldOnline();
    const novelId = S.novel.id;
    const starterTiers = [
      { rank: 1, name: '一阶 · 初醒', unitScale: '灵能 100 点 · 凡人三倍体魄', abilities: '感官强化、基础异能觉醒', limit: '持续十分钟后脱力' },
      { rank: 2, name: '二阶 · 凝核', unitScale: '灵能 500 点 · 抗轻武器', abilities: '元素外放或局部规则干预', limit: '需晶核稳固精神海' },
      { rank: 3, name: '三阶 · 域主', unitScale: '灵能 2500 点 · 覆灭小队级', abilities: '展开三十米领域压制', limit: '领域破碎会反噬神魂' },
      { rank: 4, name: '四阶 · 半神', unitScale: '灵能 10000+ · 战略威慑级', abilities: '改写局部物理与法则规则', limit: '不可长时间在现世停留' }
    ];
    openDialog({
      title: '定制生成能力与力量体系',
      okText: online ? '由 AI 生成并覆盖预览' : '应用四阶基础示例',
      body: `
        <div class="ai-hint" style="margin-bottom:12px">
          ${online ? ICO.spark : ICO.info}
          <span>${online ? `将结合《${esc(S.novel.title)}》设定由 ${esc(AI.cfg.model)} 规划专属能力阶位表，确认后保存。` : '未连接大模型时，可点击下方按钮填入可自由编辑的通用四阶能力表草稿。'}</span>
        </div>
        <div class="field"><label class="label">体系要求（如：修仙境界 / 末世异能晶核 / 神豪等级返现）</label><textarea class="textarea" id="sg-req" rows="3" placeholder="写明等级数量、能力风格、核心代价或换算单位…">${esc(S.novel.genre || '')}</textarea></div>`,
      onOk: async () => {
        if (!online) {
          await _saveNovelWorld(novelId, 'worldSystem', normalizeWorldSystem({
            name: `${S.novel.genre || '异能'}力量与数值体系`,
            summary: '低阶靠数值累积，高阶靠规则与代价突破。',
            tiers: starterTiers,
            relations: [{ fromLabel: '一阶 · 初醒', toLabel: '二阶 · 凝核', label: '觉醒进阶', kind: 'upgrade' }]
          }));
          renderAbilities(box);
          toast('已填入可编辑能力阶位表草稿', 'ok');
          return;
        }
        const reqText = dv('#sg-req');
        closeDialog();
        toast(`正在用 ${AI.cfg.model} 生成能力体系表…`);
        try {
          const raw = await aiGenerate({
            novelId, purpose: 'world-system', jsonObject: true, maxTokens: 3200,
            system: '为小说设计严谨的能力与特殊设定体系表。只输出 JSON：{"name":"体系名","summary":"核心法则","tiers":[{"rank":1,"name":"阶位名","unitScale":"单位换算","abilities":"能力","limit":"代价限制"}],"relations":[{"fromLabel":"A","toLabel":"B","label":"关系","kind":"upgrade"}]}',
            user: `作品《${S.novel.title}》（${S.novel.genre || ''}）\n简介：${S.novel.description || ''}\n作者需求：${reqText}`
          });
          const parsed = JSON.parse(String(raw || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
          if (S.novel?.id === novelId && parsed?.tiers?.length) {
            await _saveNovelWorld(novelId, 'worldSystem', normalizeWorldSystem(parsed));
            renderAbilities(box);
            toast('能力体系表已生成并保存', 'ok');
          }
        } catch (e) { toast('生成失败：' + (e.message || e), 'err'); }
        return false;
      }
    });
  }

  /* ============================================================
     3. 世界舆图工作室（多风格切换 + 拖拽定位 + 势力版图 + 角色行动轨迹）
     ============================================================ */
  function renderMapStudio(box) {
    const locs = _confirmed('location');
    const chars = _confirmed('character');
    const factions = _confirmed('faction');
    const wmap = normalizeWorldMap(S.novel.worldMap);
    const activeStyle = _worldMapStyle || wmap.style || 'parchment';
    const selLoc = locs.find(l => l.id === _worldSelectedLocId) || locs[0] || null;
    if (selLoc) _worldSelectedLocId = selLoc.id;
    const trajChar = _worldTrajectoryCharId ? chars.find(c => c.id === Number(_worldTrajectoryCharId)) : null;

    const styles = [
      { id: 'parchment', label: '素宣古图' },
      { id: 'tactical',  label: '战术沙盘' },
      { id: 'starlight', label: '暗夜星图' },
      { id: 'illustrated', label: 'AI 绘卷' }
    ];

    const W = 900, H = 580, pad = 74;
    const nodes = locs.map((loc, i) => {
      const savedPos = loc.mapPos && Number.isFinite(loc.mapPos.x) && Number.isFinite(loc.mapPos.y) ? loc.mapPos : null;
      const ga = Math.PI * (3 - Math.sqrt(5)), a = i * ga;
      const r = Math.min(W, H) * 0.34 * Math.sqrt((i + 0.6) / Math.max(1, locs.length));
      const faction = loc.factionId ? factions.find(f => f.id === Number(loc.factionId)) : null;
      return {
        loc,
        id: loc.id,
        name: loc.name,
        faction,
        type: typeof terrainOf === 'function' ? terrainOf(loc.name, loc.description || '') : 'site',
        x: savedPos ? savedPos.x : Math.max(pad, Math.min(W - pad, W / 2 + Math.cos(a) * r)),
        y: savedPos ? savedPos.y : Math.max(pad, Math.min(H - pad, H / 2 + Math.sin(a) * r)),
        chCount: S.chapters.filter(c => Number(c.locationId) === loc.id).length,
        charsHere: chars.filter(c => Number(c.locationId) === loc.id)
      };
    });

    const isStar = activeStyle === 'starlight';
    const hasBg = activeStyle === 'illustrated' && !!wmap.backdropImage;
    const bgA = activeStyle === 'tactical' ? 'var(--map-tactical-a)' : isStar ? 'var(--map-star-a)' : 'var(--map-parchment-a)';
    const bgB = activeStyle === 'tactical' ? 'var(--map-tactical-b)' : isStar ? 'var(--map-star-b)' : 'var(--map-parchment-b)';
    const gridCol = activeStyle === 'tactical' ? 'var(--map-tactical-grid)' : isStar ? 'var(--map-star-grid)' : 'var(--map-parchment-grid)';
    const inkCol = hasBg ? '#f4f7fb' : (isStar ? 'var(--map-star-ink)' : 'var(--ink)');
    const labelHalo = hasBg ? ' style="paint-order:stroke;stroke:rgba(12,16,24,0.84);stroke-width:4px"' : '';
    const subCol = hasBg ? '#b7d4f4' : 'var(--jade)';
    const borderCol = isStar ? 'var(--jade)' : 'var(--map-parchment-border)';
    const factionColors = ['#3f7d72', '#b5792f', '#8b4c42', '#4a6b8c', '#6e5a8c'];

    let svg = `<svg id="ws-map-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
      <defs><radialGradient id="wsMapBg" cx="50%" cy="45%" r="72%"><stop offset="0%" stop-color="${bgA}"/><stop offset="100%" stop-color="${bgB}"/></radialGradient></defs>
      <rect width="${W}" height="${H}" fill="url(#wsMapBg)"/>`;
    if (activeStyle === 'illustrated' && wmap.backdropImage) {
      svg += `<image href="${esc(wmap.backdropImage)}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice" opacity="0.65"/>`;
    }
    svg += `<g opacity="0.55">`;
    for (let x = 0; x <= W; x += 60) svg += `<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="${gridCol}" stroke-width="0.9"/>`;
    for (let y = 0; y <= H; y += 60) svg += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="${gridCol}" stroke-width="0.9"/>`;
    svg += `</g>`;
    svg += `<rect x="16" y="16" width="${W - 32}" height="${H - 32}" fill="none" stroke="${borderCol}" stroke-width="1.5" opacity="0.55" rx="6"/>`;

    // 势力版图投影光晕
    if (_worldShowTerritories && factions.length) {
      factions.forEach((fac, idx) => {
        const col = factionColors[idx % factionColors.length];
        const fNodes = nodes.filter(n => n.faction?.id === fac.id);
        if (!fNodes.length) return;
        fNodes.forEach(fn => {
          svg += `<circle cx="${fn.x.toFixed(1)}" cy="${fn.y.toFixed(1)}" r="62" fill="${col}" fill-opacity="0.14" stroke="${col}" stroke-opacity="0.48" stroke-width="1.4" stroke-dasharray="4 3"/>`;
        });
        const cx = fNodes.reduce((s, n) => s + n.x, 0) / fNodes.length;
        const cy = fNodes.reduce((s, n) => s + n.y, 0) / fNodes.length - 44;
        svg += `<text x="${cx.toFixed(1)}" y="${Math.max(30, cy).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${col}" opacity="0.9">[${esc(fac.name)}]</text>`;
      });
    }

    wmap.routes.forEach(rt => {
      const a = nodes.find(n => n.id === rt.fromLocationId), b = nodes.find(n => n.id === rt.toLocationId);
      if (!a || !b) return;
      svg += `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${borderCol}" stroke-width="2" stroke-dasharray="6 4" opacity="0.8"/>`;
      if (rt.label || rt.travelTime) {
        svg += `<text x="${((a.x + b.x) / 2).toFixed(1)}" y="${((a.y + b.y) / 2 - 6).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="600" fill="${inkCol}"${labelHalo}>${esc([rt.label, rt.travelTime].filter(Boolean).join(' · '))}</text>`;
      }
    });

    // 角色行动轨迹叠加层
    let trajStops = [];
    if (trajChar && typeof resolveCharacterTrajectory === 'function') {
      trajStops = resolveCharacterTrajectory(trajChar, S.entities)
        .map(s => ({ ...s, node: nodes.find(n => n.id === Number(s.locationId) || n.name === s.locationName) }))
        .filter(s => s.node);
      for (let i = 0; i < trajStops.length - 1; i++) {
        const a = trajStops[i].node, b = trajStops[i + 1].node;
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - 22;
        svg += `<path d="M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}" fill="none" stroke="var(--gild)" stroke-width="2.6" stroke-dasharray="7 4" opacity="0.92"/>`;
      }
    }

    nodes.forEach(n => {
      const st = (typeof TERRAIN_STYLE !== 'undefined' && TERRAIN_STYLE[n.type]) || { label: '境', fill: '#a9b7b2', ring: '#3f7d72' };
      const isSel = selLoc && selLoc.id === n.id;
      const r = isSel ? 17 : 14;
      svg += `<g class="ws-map-pin" data-map-pin="${n.id}" transform="translate(${n.x.toFixed(1)},${n.y.toFixed(1)})" style="cursor:grab">
        ${isSel ? `<circle r="${r + 9}" fill="none" stroke="var(--jade)" stroke-width="2.2"/>` : ''}
        <circle r="${r}" fill="${st.fill}" stroke="${st.ring}" stroke-width="2"/>
        <text y="4.5" text-anchor="middle" font-size="11.5" font-weight="700" fill="#fff">${st.label}</text>
        <text y="${r + 17}" text-anchor="middle" font-size="13" font-weight="650" fill="${inkCol}"${labelHalo}>${esc(n.name)}</text>
        ${n.chCount || n.charsHere.length ? `<text y="${r + 31}" text-anchor="middle" font-size="10.5" font-weight="600" fill="${subCol}"${labelHalo}>${n.chCount ? `${n.chCount}章` : ''}${n.chCount && n.charsHere.length ? ' · ' : ''}${n.charsHere.length ? `${n.charsHere.length}人` : ''}</text>` : ''}
      </g>`;
    });

    if (trajStops.length) {
      trajStops.forEach((s, idx) => {
        const bx = s.node.x + 18, by = s.node.y - 18;
        svg += `<g transform="translate(${bx.toFixed(1)},${by.toFixed(1)})">
          <circle r="10" fill="var(--gild)" stroke="var(--paper)" stroke-width="1.5"/>
          <text y="3.5" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">${idx + 1}</text>
        </g>`;
      });
    }
    svg += `</svg>`;

    const boundChs = selLoc ? S.chapters.filter(c => Number(c.locationId) === selLoc.id) : [];
    const boundOutlines = selLoc ? S.outline.filter(o => Number(o.locationId) === selLoc.id) : [];
    const charsAtLoc = selLoc ? chars.filter(c => Number(c.locationId) === selLoc.id) : [];

    box.innerHTML = `
      <div class="atlas-stage" id="ws-map-canvas">
        <div class="atlas-hud">
          <div class="atlas-hud-pill">
            <div class="seg" role="group" aria-label="地图样式">
              ${styles.map(s => `<button type="button" class="${activeStyle === s.id ? 'on' : ''}" data-map-style="${s.id}">${s.label}</button>`).join('')}
            </div>
            <button type="button" class="chip ${_worldShowTerritories ? 'on' : ''}" id="ws-map-terr">${ICO.shield}势力版图</button>
            <select class="select" id="ws-map-traj" style="width:auto;min-width:152px;height:32px;min-height:32px;padding:0 28px 0 10px;line-height:30px;font-size:13px" aria-label="角色行动轨迹">
              <option value="">角色轨迹：关闭</option>
              ${chars.map(c => `<option value="${c.id}" ${Number(_worldTrajectoryCharId) === c.id ? 'selected' : ''} data-i18n-skip>轨迹：${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="atlas-hud-pill">
            <button type="button" class="btn btn-sm" id="ws-loc-add">${ICO.plus}地点</button>
            <button type="button" class="btn btn-sm" id="ws-route-add">${ICO.flow}路线</button>
            <button type="button" class="btn btn-sm btn-ai" id="ws-map-art">${ICO.spark}AI 绘卷</button>
            <button type="button" class="btn btn-sm" id="ws-map-exp">${ICO.dl}SVG</button>
            <button type="button" class="btn btn-sm btn-ghost" id="ws-map-insp-toggle">${_worldMapInspectorOpen ? '收起详情' : '展开详情'}</button>
          </div>
        </div>

        <div id="ws-map-svg-wrap">${locs.length ? svg : `<div style="padding:110px 24px 60px">${emptyBox(ICO.pin, '还没有地点设定', '先添加城市、秘境、基地等地点，拖拽排好版图再写大纲与章节。', `<button class="btn btn-primary" id="ws-loc-add2">${ICO.plus}创建第一个地点</button>`)}</div>`}</div>

        <aside class="atlas-inspector" id="ws-atlas-inspector" ${_worldMapInspectorOpen && locs.length ? '' : 'hidden'}>
          ${selLoc ? `
            <div>
              <span class="tag tag-jade">可拖拽画布地点调整坐标</span>
              <h3 style="font-family:var(--font-serif);font-size:20px;margin-top:8px" data-i18n-skip>${esc(selLoc.name)}</h3>
              <p class="small muted ws-user-text" style="margin-top:6px;line-height:1.7" data-i18n-skip>${esc(selLoc.description || '暂无地点描述。')}</p>
            </div>
            <div class="field" style="margin:0">
              <label class="label" for="ws-loc-faction">控制 / 所属势力</label>
              <select class="select" id="ws-loc-faction">
                <option value="">中立 / 无归属势力</option>
                ${factions.map(f => `<option value="${f.id}" ${Number(selLoc.factionId) === f.id ? 'selected' : ''} data-i18n-skip>${esc(f.name)}</option>`).join('')}
              </select>
            </div>
            ${trajStops.length ? `<div>
              <div class="sec-title" style="margin-bottom:6px">${esc(trajChar.name)} 行动轨迹 (${trajStops.length} 站)</div>
              <div style="display:grid;gap:4px">
                ${trajStops.map((s, i) => `<div class="small" data-i18n-skip><b>${i + 1}.</b> ${esc(s.locationName)} <span class="muted">(${esc(s.spanLabel)})</span></div>`).join('')}
              </div>
            </div>` : ''}
            <div>
              <div class="sec-title" style="margin-bottom:6px">停留角色 (${charsAtLoc.length})</div>
              ${charsAtLoc.length ? `<div class="row-wrap">${charsAtLoc.map(c => `<button type="button" class="tag tag-gild" data-map-char="${c.id}" data-i18n-skip>${esc(c.name)}</button>`).join('')}</div>` : '<span class="small muted">暂无绑定角色</span>'}
            </div>
            <div>
              <div class="sec-title" style="margin-bottom:6px">发生于此的章节 (${boundChs.length}) & 大纲 (${boundOutlines.length})</div>
              <div style="display:grid;gap:6px">
                ${boundChs.map(c => `<button type="button" class="btn btn-sm" style="justify-content:flex-start" data-map-open-ch="${c.id}" data-i18n-skip>${ICO.edit}${esc(c.title)}</button>`).join('')}
                ${S.chapter ? `<button type="button" class="btn btn-sm btn-primary" id="ws-bind-cur-ch">把当前章《${esc(S.chapter.title)}》绑定到此地</button>` : ''}
              </div>
            </div>
            <button type="button" class="btn btn-sm" id="ws-loc-edit">编辑地点详情</button>
          ` : '<p class="small muted">选择或添加一个地图地点后，可查看绑定章节与角色。</p>'}
        </aside>
      </div>`;

    $$('[data-map-style]', box).forEach(b => b.onclick = async () => {
      _worldMapStyle = b.dataset.mapStyle;
      await _saveNovelWorld(S.novel.id, 'worldMap', { ...wmap, style: _worldMapStyle });
      renderMapStudio(box);
    });
    const inspToggle = $('#ws-map-insp-toggle', box);
    if (inspToggle) inspToggle.onclick = () => { _worldMapInspectorOpen = !_worldMapInspectorOpen; renderMapStudio(box); };
    const terrBtn = $('#ws-map-terr', box);
    if (terrBtn) terrBtn.onclick = () => { _worldShowTerritories = !_worldShowTerritories; renderMapStudio(box); };
    const trajSel = $('#ws-map-traj', box);
    if (trajSel) trajSel.onchange = () => { _worldTrajectoryCharId = trajSel.value; renderMapStudio(box); };
    const locFacSel = $('#ws-loc-faction', box);
    if (locFacSel && selLoc) locFacSel.onchange = async () => {
      const nextFacId = locFacSel.value ? Number(locFacSel.value) : null;
      const saved = await _saveEntityPatch(selLoc.id, cur => ({ ...cur, factionId: nextFacId }));
      if (saved) { Object.assign(selLoc, saved); await loadNovelData(); renderMapStudio(box); toast('已更新地点所属势力', 'ok'); }
    };
    const addLoc = () => entityDialog();
    $('#ws-loc-add', box).onclick = addLoc;
    const a2 = $('#ws-loc-add2', box); if (a2) a2.onclick = addLoc;
    $('#ws-map-exp', box).onclick = () => exportSVG($('#ws-map-svg-wrap', box), `${S.novel.title}-世界舆图.svg`);

    $('#ws-route-add', box).onclick = () => {
      if (locs.length < 2) { toast('至少需要 2 个地点才能添加路线', 'warn'); return; }
      openDialog({
        title: '添加地点连通路线',
        okText: '添加路线',
        body: `
          <div class="row" style="gap:10px">
            <div class="field" style="flex:1"><label class="label">起点</label><select class="select" id="rt-a">${locs.map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('')}</select></div>
            <div class="field" style="flex:1"><label class="label">终点</label><select class="select" id="rt-b">${locs.map((l, i) => `<option value="${l.id}" ${i === 1 ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></div>
          </div>
          <div class="row" style="gap:10px">
            <div class="field" style="flex:1"><label class="label">路线名称</label><input class="input" id="rt-lbl" placeholder="例：古驿道 / 传送阵"></div>
            <div class="field" style="flex:1"><label class="label">耗时 / 距离</label><input class="input" id="rt-time" placeholder="例：快马三日 / 半小时车程"></div>
          </div>`,
        onOk: async () => {
          const fromLocationId = Number(dv('#rt-a')), toLocationId = Number(dv('#rt-b'));
          if (fromLocationId === toLocationId) { toast('起点与终点不能相同', 'err'); return false; }
          const nextRoutes = [...wmap.routes, { id: uid(), fromLocationId, toLocationId, label: dv('#rt-lbl'), travelTime: dv('#rt-time') }];
          await _saveNovelWorld(S.novel.id, 'worldMap', { ...wmap, routes: nextRoutes });
          renderMapStudio(box);
          toast('路线已保存', 'ok');
        }
      });
    };

    $('#ws-map-art', box).onclick = () => {
      const prompt = typeof composeMapIllustrationPrompt === 'function' ? composeMapIllustrationPrompt(S.novel, locs) : '幻想世界舆图';
      openImageGenDialog({
        title: '生成世界舆图绘卷底图',
        defaultPrompt: prompt,
        defaultSize: '1280x720',
        currentImage: wmap.backdropImage || '',
        onSave: async img => {
          _worldMapStyle = 'illustrated';
          await _saveNovelWorld(S.novel.id, 'worldMap', { ...wmap, style: 'illustrated', backdropImage: img.dataUrl });
          renderMapStudio(box);
          toast('舆图绘卷底图已保存', 'ok');
        }
      });
    };

    const bindChBtn = $('#ws-bind-cur-ch', box);
    if (bindChBtn && S.chapter && selLoc) {
      bindChBtn.onclick = async () => {
        const ch = S.chapter;
        const saved = await dbUpdateExisting('chapters', ch.id, c => ({ ...c, locationId: selLoc.id, updatedAt: now() }));
        if (saved) Object.assign(ch, saved);
        renderMapStudio(box);
        toast(`已将《${ch.title}》发生地点绑定至「${selLoc.name}」`, 'ok');
      };
    }

    const editLocBtn = $('#ws-loc-edit', box);
    if (editLocBtn && selLoc) editLocBtn.onclick = () => entityDialog(selLoc);
    $$('[data-map-char]', box).forEach(b => b.onclick = () => {
      _worldSelectedCharId = +b.dataset.mapChar;
      _worldTab = 'characters';
      renderView('world');
    });
    $$('[data-map-open-ch]', box).forEach(b => b.onclick = () => {
      const ch = S.chapters.find(c => c.id === +b.dataset.mapOpenCh);
      if (ch) { S.chapter = ch; go('write'); }
    });

    // Pin selection + Drag-to-move
    const svgEl = $('#ws-map-svg', box);
    if (svgEl) {
      let dragging = null;
      $$('[data-map-pin]', svgEl).forEach(pin => {
        pin.addEventListener('pointerdown', ev => {
          ev.preventDefault();
          const id = Number(pin.dataset.mapPin);
          const node = nodes.find(n => n.id === id);
          if (!node) return;
          dragging = { id, pin, startX: node.x, startY: node.y, moved: false };
          pin.setPointerCapture?.(ev.pointerId);
        });
      });
      svgEl.addEventListener('pointermove', ev => {
        if (!dragging) return;
        const rect = svgEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = Math.max(pad, Math.min(W - pad, (ev.clientX - rect.left) / rect.width * W));
        const y = Math.max(pad, Math.min(H - pad, (ev.clientY - rect.top) / rect.height * H));
        dragging.moved = true;
        dragging.x = x; dragging.y = y;
        dragging.pin.setAttribute('transform', `translate(${x.toFixed(1)},${y.toFixed(1)})`);
      });
      const finishDrag = async () => {
        if (!dragging) return;
        const d = dragging; dragging = null;
        _worldSelectedLocId = d.id;
        if (d.moved && Number.isFinite(d.x)) {
          await _saveEntityPatch(d.id, cur => ({ ...cur, mapPos: { x: Math.round(d.x), y: Math.round(d.y) } }));
          await loadNovelData();
        }
        renderMapStudio(box);
      };
      svgEl.addEventListener('pointerup', finishDrag);
      svgEl.addEventListener('pointercancel', () => { dragging = null; });
    }
  }

  /* ============================================================
     4. 物品所属与流转台账（分章所属图 + 流转时间轴）
     ============================================================ */
  function renderItemsStudio(box) {
    const items = _confirmed('item');
    const chars = _confirmed('character');
    const maxCh = _maxChap();
    const curCh = _worldScrubChapter || 1;
    const issues = typeof auditWorldLedgerConsistency === 'function'
      ? auditWorldLedgerConsistency(S.novel, S.entities, S.chapters).filter(i => i.category === 'item')
      : [];

    if (!items.length) {
      box.innerHTML = emptyBox(ICO.box, '还没有物品/宝物设定', '添加关键法宝、契约凭证、装备道具后，可追踪它们在每章的归属与流转关系。',
        `<button class="btn btn-primary" id="ws-item-add">${ICO.plus}新增物品</button>`);
      $('#ws-item-add', box).onclick = () => entityDialog();
      return;
    }

    // 物品↔持有者关系图 SVG
    const W = 820, rowH = 54;
    const activeLinks = items.map(it => {
      const tl = resolveItemOwnershipTimeline(it, S.entities);
      return { item: it, tl, holder: tl?.currentHolder(curCh) };
    });
    const usedHolders = [];
    activeLinks.forEach(l => {
      const hName = l.holder?.holderName || '无主 / 待定';
      if (!usedHolders.includes(hName)) usedHolders.push(hName);
    });
    const H = Math.max(220, 64 + Math.max(items.length, usedHolders.length) * rowH);
    let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" aria-label="物品所属关系图">
      <rect width="${W}" height="${H}" fill="var(--paper-hi2)" rx="12"/>`;
    activeLinks.forEach((l, idx) => {
      const iy = 54 + idx * rowH;
      const hName = l.holder?.holderName || '无主 / 待定';
      const hy = 54 + usedHolders.indexOf(hName) * rowH;
      const conflict = l.tl?.conflicts?.length > 0;
      svg += `<line x1="250" y1="${iy}" x2="570" y2="${hy}" stroke="${conflict ? 'var(--clay)' : 'var(--jade)'}" stroke-width="2" ${l.holder ? '' : 'stroke-dasharray="4 4" opacity="0.4"'}/>`;
      svg += `<rect x="40" y="${iy - 18}" width="210" height="36" rx="8" fill="var(--paper-raised)" stroke="${conflict ? 'var(--clay)' : 'var(--line-strong)'}"/>`;
      svg += `<text x="145" y="${iy + 5}" text-anchor="middle" font-size="13" font-weight="600" fill="var(--ink)">${esc(l.item.name.slice(0, 14))}</text>`;
    });
    usedHolders.forEach((hName, idx) => {
      const hy = 54 + idx * rowH;
      svg += `<rect x="570" y="${hy - 18}" width="210" height="36" rx="18" fill="var(--jade-pale)" stroke="var(--jade)"/>`;
      svg += `<text x="675" y="${hy + 5}" text-anchor="middle" font-size="13" font-weight="600" fill="var(--jade-ink)">${esc(hName.slice(0, 14))}</text>`;
    });
    svg += `</svg>`;

    box.innerHTML = `
      <div style="display:grid;gap:16px">
        <div class="ws-scrubber">
          <span class="sec-title">第 ${curCh} 章物品归属分布</span>
          <input type="range" id="ws-item-scrub" min="1" max="${maxCh}" value="${curCh}">
          <span class="small muted">拖动查看不同章节时每件核心物品在谁手里</span>
        </div>

        ${issues.length ? `<div class="ai-hint" style="border-color:var(--clay-line);background:var(--clay-pale);color:var(--clay)">
          ${ICO.warn}<span>${esc(issues.map(i => i.desc).join('；'))}</span>
        </div>` : ''}

        <div class="ws-panel-card">
          <div class="sec-head" style="margin:0"><span class="sec-title">物品 ↔ 角色所属关系图（第 ${curCh} 章快照）</span></div>
          ${svg}
        </div>

        <div class="ws-item-grid">
          ${activeLinks.map(({ item, tl, holder }) => {
            const holderChar = holder?.holderName ? chars.find(c => c.name === holder.holderName) : null;
            return `<article class="ws-item-card ${_worldHighlightItemId === item.id ? 'is-highlighted' : ''}">
              <div class="ws-ledger-head">
                <div class="row-wrap" data-i18n-skip>
                  ${item.portrait ? `<div class="ent-avatar"><img src="${esc(item.portrait)}" alt="${esc(item.name)}"></div>` : `<div class="ent-ico item">${ICO.box}</div>`}
                  <div>
                    <b style="font-size:16px">${esc(item.name)}</b>
                    <div class="small muted">${holder ? (holderChar
                      ? `当前归属：<button type="button" class="codex-link-chip" data-item-holder="${holderChar.id}">${esc(holder.holderName)}</button>`
                      : `当前归属：${esc(holder.holderName)}`) : '当前无固定归属'}</div>
                  </div>
                </div>
                <button type="button" class="btn btn-sm btn-primary" data-item-flow="${item.id}">${ICO.plus}记录流转</button>
              </div>
              <p class="small muted ws-user-text" data-i18n-skip>${esc(item.description || '暂无物品描述。')}</p>
              <div class="ws-flow-strip" data-i18n-skip>
                ${tl.spans.length ? tl.spans.map((sp, i) => `
                  ${i > 0 ? '<span class="muted">→</span>' : ''}
                  <div class="ws-flow-node ${tl.conflicts.length ? 'warn' : ''}">
                    <b>${esc(sp.holderName)} · ${esc(sp.action)}</b>
                    <span class="small muted">第 ${sp.fromChapter}${sp.toChapter ? '–' + sp.toChapter : '+'} 章</span>
                  </div>`).join('') : '<span class="small muted">尚未记录持有者流转区间</span>'}
              </div>
              <div class="row-wrap">
                <button type="button" class="btn btn-sm btn-ai" data-item-img="${item.id}">${ICO.spark}生图</button>
                <button type="button" class="btn btn-sm" data-item-edit="${item.id}">详情</button>
              </div>
            </article>`;
          }).join('')}
        </div>
      </div>`;

    $('#ws-item-scrub', box).oninput = e => {
      _worldScrubChapter = Number(e.target.value);
      renderItemsStudio(box);
    };
    $$('[data-item-holder]', box).forEach(b => b.onclick = () => {
      _worldSelectedCharId = +b.dataset.itemHolder;
      _worldCharRefUrl = null;
      _worldTab = 'characters';
      renderView('world');
    });
    $$('[data-item-edit]', box).forEach(b => b.onclick = () => {
      const it = items.find(x => x.id === +b.dataset.itemEdit);
      if (it) entityDialog(it);
    });
    $$('[data-item-img]', box).forEach(b => b.onclick = () => {
      const it = items.find(x => x.id === +b.dataset.itemImg);
      if (!it) return;
      openImageGenDialog({
        title: `物品器物生图 · ${it.name}`,
        defaultPrompt: `${S.novel.genre || ''}小说关键器物特写，道具「${it.name}」：${it.description || ''}。极精细材质纹理，暗色调展台聚光，无文字水印`,
        defaultSize: '1024x1024',
        currentImage: it.portrait || '',
        onSave: async img => {
          const saved = await _saveEntityPatch(it.id, cur => ({ ...cur, portrait: img.dataUrl }));
          if (saved) { Object.assign(it, saved); renderItemsStudio(box); toast('物品图片已保存', 'ok'); }
        }
      });
    });
    $$('[data-item-flow]', box).forEach(b => b.onclick = () => {
      const it = items.find(x => x.id === +b.dataset.itemFlow);
      if (!it) return;
      openDialog({
        title: `记录物品流转 · ${it.name}`,
        okText: '添加流转记录',
        body: `
          <div class="row" style="gap:10px">
            <div class="field" style="flex:1"><label class="label">起始章</label><input class="input" id="if-from" type="number" min="1" value="${curCh}"></div>
            <div class="field" style="flex:1"><label class="label">结束章（留空=长期持有）</label><input class="input" id="if-to" type="number" min="1" placeholder="留空"></div>
          </div>
          <div class="row" style="gap:10px">
            <div class="field" style="flex:1.2"><label class="label">归属角色</label><select class="select" id="if-holder">${chars.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}<option value="">其他（手填）</option></select></div>
            <div class="field" style="flex:.8"><label class="label">状态动作</label><select class="select" id="if-act"><option value="获得">获得</option><option value="持有">持有</option><option value="转交">转交</option><option value="消耗">消耗</option><option value="损毁">损毁</option></select></div>
          </div>
          <div class="field"><label class="label">手填归属方（当上方选“其他”时）</label><input class="input" id="if-hname" placeholder="例：拍卖行 / 未知秘境"></div>`,
        onOk: async () => {
          const hid = dv('#if-holder') ? Number(dv('#if-holder')) : null;
          const hname = hid ? (chars.find(c => c.id === hid)?.name || '') : dv('#if-hname');
          if (!hname) { toast('请选择或填写归属方', 'err'); return false; }
          const next = [...normalizeOwnershipHistory(it.ownershipHistory), {
            id: uid(),
            fromChapter: Math.max(1, parseInt(dv('#if-from'), 10) || 1),
            toChapter: dv('#if-to') ? Math.max(1, parseInt(dv('#if-to'), 10)) : null,
            holderEntityId: hid,
            holderName: hname,
            action: dv('#if-act')
          }];
          const saved = await _saveEntityPatch(it.id, cur => ({ ...cur, ownershipHistory: next }));
          if (saved) { Object.assign(it, saved); renderItemsStudio(box); toast('已保存物品流转记录', 'ok'); }
        }
      });
    });
  }

  /* ============================================================
     5. 人物关系图谱（作者定义关系 + 正文关系网）
     ============================================================ */
  function renderGraphStudio(box) {
    const chars = _confirmed('character');
    if (chars.length < 2) {
      box.innerHTML = emptyBox(ICO.flow, '至少需要 2 位角色才可绘制关系图谱', '先创建角色并设定彼此关系，即可看到可点击的关系网。',
        `<button class="btn btn-primary" id="ws-gr-addc">${ICO.plus}去角色档案添加角色</button>`);
      $('#ws-gr-addc', box).onclick = () => { _worldTab = 'characters'; renderView('world'); };
      return;
    }

    const W = 860, H = 560, cx = W / 2, cy = H / 2, R = Math.min(210, 80 + chars.length * 14);
    const nodes = chars.map((c, i) => {
      const a = (i / chars.length) * Math.PI * 2 - Math.PI / 2;
      return { c, x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R };
    });

    const edges = [];
    chars.forEach(c => {
      (Array.isArray(c.relationships) ? c.relationships : []).forEach(rel => {
        const targetId = Number(rel.entityId ?? rel.targetEntityId);
        const fromN = nodes.find(n => n.c.id === c.id);
        const toN = nodes.find(n => n.c.id === targetId);
        if (fromN && toN && fromN !== toN) {
          edges.push({ fromN, toN, label: rel.relation || '关系', color: _relColors[rel.relation] || 'var(--jade)' });
        }
      });
    });

    const focusChar = _worldGraphFocusId ? chars.find(c => c.id === _worldGraphFocusId) : null;
    const isConnected = id => !focusChar || id === focusChar.id || edges.some(e =>
      (e.fromN.c.id === focusChar.id && e.toN.c.id === id) || (e.toN.c.id === focusChar.id && e.fromN.c.id === id));

    let svg = `<svg id="ws-graph-svg" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" aria-label="人物关系图谱">
      <defs>
        ${nodes.map(n => `<clipPath id="clipChar${n.c.id}"><circle cx="0" cy="0" r="24"/></clipPath>`).join('')}
      </defs>
      <rect width="${W}" height="${H}" fill="var(--paper-hi2)" rx="12"/>`;
    edges.forEach((e, idx) => {
      const dx = e.toN.x - e.fromN.x, dy = e.toN.y - e.fromN.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      // 微弯弧线防止双向边重合
      const hasReverse = edges.some((o, j) => j !== idx && o.fromN.c.id === e.toN.c.id && o.toN.c.id === e.fromN.c.id);
      const curveOffset = hasReverse ? 28 : 14;
      const cxp = (e.fromN.x + e.toN.x) / 2 - (dy / len) * curveOffset;
      const cyp = (e.fromN.y + e.toN.y) / 2 + (dx / len) * curveOffset;
      const active = !focusChar || e.fromN.c.id === focusChar.id || e.toN.c.id === focusChar.id;
      svg += `<path d="M ${e.fromN.x.toFixed(1)} ${e.fromN.y.toFixed(1)} Q ${cxp.toFixed(1)} ${cyp.toFixed(1)} ${e.toN.x.toFixed(1)} ${e.toN.y.toFixed(1)}" fill="none" stroke="${e.color}" stroke-width="${active ? 2.4 : 1.3}" opacity="${active ? 0.85 : 0.16}"/>`;
      const lx = (0.25 * e.fromN.x + 0.5 * cxp + 0.25 * e.toN.x);
      const ly = (0.25 * e.fromN.y + 0.5 * cyp + 0.25 * e.toN.y);
      const pw = Math.max(66, e.label.length * 11 + 18);
      svg += `<g opacity="${active ? 1 : 0.22}">
        <rect x="${(lx - pw / 2).toFixed(1)}" y="${(ly - 11).toFixed(1)}" width="${pw}" height="19" rx="9" fill="var(--paper-raised)" stroke="${e.color}" stroke-width="1"/>
        <text x="${lx.toFixed(1)}" y="${(ly + 2.5).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="600" fill="${e.color}">${esc(e.label)}</text>
      </g>`;
    });
    nodes.forEach(n => {
      const dim = !isConnected(n.c.id);
      const focused = focusChar && focusChar.id === n.c.id;
      svg += `<g data-gr-char="${n.c.id}" transform="translate(${n.x.toFixed(1)},${n.y.toFixed(1)})" style="cursor:pointer" opacity="${dim ? 0.28 : 1}">
        ${focused ? `<circle r="35" fill="none" stroke="var(--jade)" stroke-width="2" stroke-dasharray="4 3"/>` : ''}
        <circle r="28" fill="var(--paper-raised)" stroke="${focused ? 'var(--gild)' : 'var(--jade)'}" stroke-width="${focused ? 3 : 2}"/>
        ${n.c.portrait
          ? `<image href="${esc(n.c.portrait)}" x="-24" y="-24" width="48" height="48" clip-path="url(#clipChar${n.c.id})" preserveAspectRatio="xMidYMid slice"/>`
          : `<text y="5" text-anchor="middle" font-size="16" font-weight="600" fill="var(--ink)">${esc((n.c.name || '?')[0])}</text>`}
        <text y="45" text-anchor="middle" font-size="13" font-weight="650" fill="var(--ink)">${esc(n.c.name)}</text>
      </g>`;
    });
    svg += `</svg>`;

    const focusEdges = focusChar
      ? edges.filter(e => e.fromN.c.id === focusChar.id || e.toN.c.id === focusChar.id)
      : [];

    box.innerHTML = `
      <div class="ws-panel-card">
        <div class="ws-ledger-head">
          <div>
            <span class="sec-title">人物与势力关系图谱 · 点击节点聚焦关系网</span>
            <p class="small muted" style="margin-top:3px">弧线按阵营与情感色彩分流展示，聚焦单人后可一键进入其专属图鉴。</p>
          </div>
          <div class="row-wrap">
            ${focusChar ? `<button type="button" class="btn btn-sm" id="ws-gr-clear">显示全图</button>` : ''}
            <button type="button" class="btn btn-primary btn-sm" id="ws-gr-add">${ICO.plus}添加人物关系</button>
            <button type="button" class="btn btn-sm" id="ws-gr-exp">${ICO.dl}导出 SVG</button>
          </div>
        </div>
        ${focusChar ? `<div class="ws-graph-focus" data-i18n-skip>
          <div class="row-wrap">
            <b>${esc(focusChar.name)}</b>
            <span class="small muted">${esc(focusChar.role || '角色节点')} · ${focusEdges.length} 条关系连线</span>
            ${focusEdges.map(e => {
              const peer = e.fromN.c.id === focusChar.id ? e.toN.c.name : e.fromN.c.name;
              return `<span class="tag tag-line">${esc(peer)} · ${esc(e.label)}</span>`;
            }).join('')}
          </div>
          <button type="button" class="btn btn-sm btn-primary" id="ws-gr-open-char">进入专属档案</button>
        </div>` : ''}
        <div id="ws-gr-canvas">${svg}</div>
      </div>`;

    $('#ws-gr-exp', box).onclick = () => exportSVG($('#ws-gr-canvas', box), `${S.novel.title}-人物关系图谱.svg`);
    const clr = $('#ws-gr-clear', box);
    if (clr) clr.onclick = () => { _worldGraphFocusId = null; renderGraphStudio(box); };
    const openCharBtn = $('#ws-gr-open-char', box);
    if (openCharBtn && focusChar) openCharBtn.onclick = () => {
      _worldSelectedCharId = focusChar.id;
      _worldCharRefUrl = null;
      _worldTab = 'characters';
      renderView('world');
    };
    $$('[data-gr-char]', box).forEach(el => el.onclick = () => {
      const id = +el.dataset.grChar;
      _worldGraphFocusId = (_worldGraphFocusId === id) ? null : id;
      renderGraphStudio(box);
    });
    $('#ws-gr-add', box).onclick = () => {
      openDialog({
        title: '添加人物关系连线',
        okText: '保存关系',
        body: `
          <div class="row" style="gap:10px">
            <div class="field" style="flex:1"><label class="label">角色 A</label><select class="select" id="gr-a">${chars.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>
            <div class="field" style="flex:1"><label class="label">关系</label><input class="input" id="gr-rel" placeholder="例：师徒 / 同盟 / 敌对 / 兄妹" list="gr-rel-dl"><datalist id="gr-rel-dl"><option value="同盟"><option value="师徒"><option value="亲情"><option value="敌对"><option value="爱恋"></datalist></div>
            <div class="field" style="flex:1"><label class="label">角色 B</label><select class="select" id="gr-b">${chars.map((c, i) => `<option value="${c.id}" ${i === 1 ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
          </div>`,
        onOk: async () => {
          const aid = Number(dv('#gr-a')), bid = Number(dv('#gr-b')), rel = dv('#gr-rel');
          if (!aid || !bid || aid === bid || !rel) { toast('请选择两位不同角色并填写关系', 'err'); return false; }
          await _saveEntityPatch(aid, cur => {
            const list = Array.isArray(cur.relationships) ? [...cur.relationships] : [];
            const idx = list.findIndex(r => Number(r.entityId ?? r.targetEntityId) === bid);
            const rec = { entityId: bid, relation: rel, status: 'active', note: '' };
            if (idx >= 0) list[idx] = rec; else list.push(rec);
            return { ...cur, relationships: list };
          });
          await loadNovelData();
          renderGraphStudio(box);
          toast('人物关系已保存', 'ok');
        }
      });
    };
  }

  /* ============================================================
     2B. 势力格局工作室（成员归属 / 领地版图 / 外交关系网）
     ============================================================ */
  function renderFactionsStudio(box) {
    const factions = _confirmed('faction');
    if (!factions.length) {
      box.innerHTML = emptyBox(ICO.shield, '还没有确立势力或阵营', '添加皇朝、宗门、财团或地下组织后，可在这里统筹旗下角色、控制领地与外交冲突图。',
        `<div class="row-center">
          <button type="button" class="btn btn-primary" id="ws-fac-add">${ICO.plus}新建势力</button>
          <button type="button" class="btn btn-ai" id="ws-fac-ai">${ICO.spark}AI 定制势力</button>
        </div>`);
      $('#ws-fac-add', box).onclick = () => openQuickFactionModal(box);
      $('#ws-fac-ai', box).onclick = () => genKind('faction');
      return;
    }

    const dist = typeof resolveFactionDistribution === 'function'
      ? resolveFactionDistribution(S.entities, S.chapters)
      : { groups: [], diplomacy: [] };
    const totalWeight = Math.max(1, dist.groups.reduce((s, g) => s + g.members.length + g.locations.length + 1, 0));

    // 外交网络 SVG
    const W = 840, H = 300;
    const fNodes = factions.map((f, i) => {
      const a = (i / factions.length) * Math.PI * 2 - Math.PI / 2;
      const rx = Math.min(300, W * 0.34), ry = Math.min(100, H * 0.33);
      return { id: f.id, name: f.name, x: W / 2 + Math.cos(a) * rx, y: H / 2 + Math.sin(a) * ry };
    });
    let dipSvg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" aria-label="势力外交关系网"><rect width="${W}" height="${H}" fill="var(--paper-hi2)" rx="12"/>`;
    dist.diplomacy.forEach(d => {
      const a = fNodes.find(n => n.id === Number(d.fromId || d.from?.id));
      const b = fNodes.find(n => n.id === Number(d.toId || d.to?.id));
      if (!a || !b) return;
      const col = /敌|战|仇/.test(d.stance) ? 'var(--clay)' : /盟|友|合/.test(d.stance) ? 'var(--jade)' : 'var(--gild)';
      dipSvg += `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${col}" stroke-width="2.2"/>`;
      dipSvg += `<text x="${((a.x + b.x) / 2).toFixed(1)}" y="${((a.y + b.y) / 2 - 6).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="600" fill="${col}">${esc(d.stance)}</text>`;
    });
    fNodes.forEach(n => {
      dipSvg += `<g transform="translate(${n.x.toFixed(1)},${n.y.toFixed(1)})">
        <rect x="-66" y="-20" width="132" height="40" rx="10" fill="var(--paper-raised)" stroke="var(--line-strong)"/>
        <text y="5" text-anchor="middle" font-size="12.5" font-weight="650" fill="var(--ink)">${esc(n.name.slice(0, 10))}</text>
      </g>`;
    });
    dipSvg += `</svg>`;

    box.innerHTML = `
      <div style="display:grid;gap:18px">
        <div class="ws-ledger-head">
          <div>
            <span class="sec-title">势力格局与版图分布 · ${factions.length} 支势力</span>
            <p class="small muted" style="margin-top:3px">汇总各势力的核心成员、掌控地图领地与相互外交关系（在舆图中可开启势力版图投影）。</p>
          </div>
          <div class="row-wrap">
            <button type="button" class="btn btn-primary btn-sm" id="ws-fac-add">${ICO.plus}新建势力</button>
            <button type="button" class="btn btn-ai btn-sm" id="ws-fac-ai">${ICO.spark}AI 定制势力</button>
            <button type="button" class="btn btn-sm" id="ws-fac-dip">${ICO.flow}添加势力外交</button>
          </div>
        </div>

        <div class="ws-panel-card">
          <div class="sec-title" style="margin-bottom:8px">势力影响力配比</div>
          <div style="display:flex;height:12px;border-radius:99px;overflow:hidden;background:var(--paper-sunk);gap:2px">
            ${dist.groups.map((g, i) => {
              const w = Math.round(((g.members.length + g.locations.length + 1) / totalWeight) * 100);
              const cols = ['var(--jade)', 'var(--gild)', 'var(--clay)', 'var(--accent)', 'var(--ink-soft)'];
              return `<div title="${esc(g.faction.name)}：${g.members.length}人 · ${g.locations.length}地" style="width:${Math.max(8, w)}%;background:${cols[i % cols.length]}"></div>`;
            }).join('')}
          </div>
          <div class="row-wrap" style="margin-top:10px" data-i18n-skip>
            ${dist.groups.map(g => `<span class="tag tag-line">${esc(g.faction.name)} · ${g.members.length}人 / ${g.locations.length}据点</span>`).join('')}
          </div>
        </div>

        ${factions.length >= 2 ? `<div class="ws-panel-card">
          <div class="sec-title" style="margin-bottom:8px">势力外交图谱</div>
          ${dipSvg}
        </div>` : ''}

        <div class="fac-banner-grid">
          ${dist.groups.map(g => {
            const f = g.faction;
            const hl = _worldHighlightFactionId === f.id;
            return `<article class="fac-banner-card ${hl ? 'is-highlighted' : ''}">
              <div class="fac-banner-hero" data-i18n-skip>
                ${f.portrait ? `<img src="${esc(f.portrait)}" alt="${esc(f.name)}">` : `<div class="fac-banner-mono">${esc((f.name || '?')[0])}</div>`}
                <div class="fac-banner-scrim">
                  <div class="row-wrap">
                    ${f.role ? `<span class="tag tag-jade">${esc(f.role)}</span>` : ''}
                    <span class="tag tag-line">${g.members.length} 人 · ${g.locations.length} 据点</span>
                  </div>
                  <h4>${esc(f.name)}</h4>
                </div>
              </div>
              <div class="fac-banner-body">
                <p class="ws-user-text" data-i18n-skip>${esc(f.description || '暂无势力描述。')}</p>
                <div data-i18n-skip>
                  <div class="small muted" style="margin-bottom:6px">核心成员 (${g.members.length})</div>
                  <div class="row-wrap">${g.members.length ? g.members.map(m => `<button type="button" class="fac-member-chip" data-fac-char="${m.id}">
                    ${m.portrait ? `<img src="${esc(m.portrait)}" alt="${esc(m.name)}">` : `<span>${esc((m.name || '?')[0])}</span>`}
                    <span>${esc(m.name)}</span>
                  </button>`).join('') : '<span class="small muted">暂未绑定角色</span>'}</div>
                </div>
                <div data-i18n-skip>
                  <div class="small muted" style="margin-bottom:6px">掌控据点 (${g.locations.length})</div>
                  <div class="row-wrap">${g.locations.length ? g.locations.map(l => `<button type="button" class="tag tag-line" data-fac-loc="${l.id}">${ICO.pin} ${esc(l.name)}</button>`).join('') : '<span class="small muted">暂未绑定地点</span>'}</div>
                </div>
                <div class="ent-foot">
                  <button type="button" class="btn btn-sm btn-ai" data-fac-img="${f.id}">${ICO.spark}纹章/主城图</button>
                  <button type="button" class="btn btn-sm" data-fac-edit="${f.id}">编辑</button>
                </div>
              </div>
            </article>`;
          }).join('')}
        </div>
      </div>`;

    $('#ws-fac-add', box).onclick = () => openQuickFactionModal(box);
    $('#ws-fac-ai', box).onclick = () => genKind('faction');
    $$('[data-fac-char]', box).forEach(b => b.onclick = () => {
      _worldSelectedCharId = +b.dataset.facChar;
      _worldTab = 'characters';
      renderView('world');
    });
    $$('[data-fac-loc]', box).forEach(b => b.onclick = () => {
      _worldSelectedLocId = +b.dataset.facLoc;
      _worldTab = 'map';
      renderView('world');
    });
    $$('[data-fac-edit]', box).forEach(b => b.onclick = () => {
      const ent = S.entities.find(x => x.id === +b.dataset.facEdit);
      if (ent) entityDialog(ent);
    });
    $$('[data-fac-img]', box).forEach(b => b.onclick = () => {
      const f = S.entities.find(x => x.id === +b.dataset.facImg);
      if (!f) return;
      const prefix = typeof visualStylePromptPrefix === 'function' ? visualStylePromptPrefix(S.novel) : '';
      openImageGenDialog({
        title: `势力纹章与主坛意象 · ${f.name}`,
        defaultSize: '1024x1024',
        defaultPrompt: [prefix, `Fictional faction emblem and stronghold banner for "${f.name}"`, f.description].filter(Boolean).join('. '),
        currentImage: f.portrait || '',
        onSave: async img => {
          const saved = await _saveEntityPatch(f.id, cur => ({ ...cur, portrait: img.dataUrl }));
          if (saved) { Object.assign(f, saved); renderFactionsStudio(box); toast('势力视觉形象已保存', 'ok'); }
        }
      });
    });

    const dipBtn = $('#ws-fac-dip', box);
    if (dipBtn) dipBtn.onclick = () => {
      if (factions.length < 2) { toast('至少需要 2 支势力才能建立外交关系', 'warn'); return; }
      openDialog({
        title: '添加势力外交关系',
        okText: '保存外交关系',
        body: `
          <div class="row" style="gap:10px">
            <div class="field" style="flex:1"><label class="label">势力 A</label><select class="select" id="fd-a">${factions.map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select></div>
            <div class="field" style="flex:1"><label class="label">关系立场</label><input class="input" id="fd-rel" list="fd-dl" placeholder="同盟 / 敌对 / 贸易 / 附庸"><datalist id="fd-dl"><option value="同盟"><option value="敌对"><option value="贸易协定"><option value="秘密附庸"><option value="冷战对峙"></datalist></div>
            <div class="field" style="flex:1"><label class="label">势力 B</label><select class="select" id="fd-b">${factions.map((f, i) => `<option value="${f.id}" ${i === 1 ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></div>
          </div>`,
        onOk: async () => {
          const aid = Number(dv('#fd-a')), bid = Number(dv('#fd-b')), rel = dv('#fd-rel');
          if (!aid || !bid || aid === bid || !rel) { toast('请选择两支不同势力并填写关系', 'err'); return false; }
          await _saveEntityPatch(aid, cur => {
            const list = Array.isArray(cur.relationships) ? [...cur.relationships] : [];
            const idx = list.findIndex(r => Number(r.entityId ?? r.targetEntityId) === bid);
            const rec = { entityId: bid, relation: rel, status: 'active' };
            if (idx >= 0) list[idx] = rec; else list.push(rec);
            return { ...cur, relationships: list };
          });
          await loadNovelData();
          renderFactionsStudio(box);
          toast('势力外交关系已更新', 'ok');
        }
      });
    };
  }

  function openQuickFactionModal(box) {
    openDialog({
      title: '新建势力档案',
      okText: '创建势力',
      body: `
        <div class="field"><label class="label">势力名称 <span class="req">*</span></label><input class="input" id="qf-name" placeholder="例：缄默钟楼议会 / 苍穹重工"></div>
        <div class="field"><label class="label">定位标签</label><input class="input" id="qf-role" placeholder="例：地下情报网 / 顶级财阀"></div>
        <div class="field"><label class="label">宗旨、架构与利益诉求</label><textarea class="textarea" id="qf-desc" rows="3" placeholder="势力背景、核心理念与掌握的资源"></textarea></div>`,
      onOk: async () => {
        const name = dv('#qf-name');
        if (!name) { toast('请填写势力名称', 'err'); return false; }
        await dbAdd('entities', {
          novelId: S.novel.id, kind: 'faction', name, role: dv('#qf-role'), description: dv('#qf-desc'),
          origin: 'user_edit', authority: 'user_confirmed', status: 'confirmed', createdAt: now(), updatedAt: now()
        });
        await touchNovel();
        await loadNovelData();
        renderFactionsStudio(box);
        toast('已创建势力档案', 'ok');
      }
    });
  }

  return {
    renderTab(box, tab) {
      if (tab === 'characters') return renderCharacters(box);
      if (tab === 'factions')   return renderFactionsStudio(box);
      if (tab === 'abilities')  return renderAbilities(box);
      if (tab === 'map')        return renderMapStudio(box);
      if (tab === 'items')      return renderItemsStudio(box);
      if (tab === 'graph')      return renderGraphStudio(box);
    }
  };
})();
