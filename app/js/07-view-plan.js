/* ============================================================
   07 — 视图：大纲规划
   故事结构节点 / AI 生成与重排 / 章节拆解
   ============================================================ */

let _outlineViewMode = 'list'; // 'list' | 'tree'

VIEWS.outline = {
  title: '大纲',

  render(opt = {}) {
    if (opt.mode && ['list', 'tree'].includes(opt.mode)) _outlineViewMode = opt.mode;
    const box = $('#view-outline');

    if (!S.novel) {
      box.innerHTML = `<div class="wrap wrap-narrow">
        ${emptyBox(ICO.layers, '先选择一部作品', '大纲规划围绕具体作品展开。',
          `<button class="btn btn-primary" id="ol-new">${ICO.plus}新建作品</button>`)}
      </div>`;
      $('#ol-new').onclick = () => novelDialog();
      return;
    }

    const done = S.outline.filter(o => o.status === 'done').length;
    const pct = S.outline.length ? done / S.outline.length : 0;
    const showAside = false;

    box.innerHTML = `
    <div class="split${showAside ? ' with-aside' : ''}">
      <div style="overflow-y:auto;min-height:0">
        <div class="wrap${showAside ? '' : ' ws-studio-wrap'}">
          <div class="vhead" style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap">
            <div>
              <span class="stage-eyebrow">第 02 步 · 先定故事大纲，也支持探索平行剧情线</span>
              <h1>故事结构、剧情树与平行分支</h1>
              <p>用清晰节点规划主线脉络，绑定世界舆图地点；也可以随时开启平行 What-If 分支推演不同剧情走向。</p>
            </div>
            <div class="seg" role="group" aria-label="大纲视图模式">
              <button type="button" class="${_outlineViewMode === 'list' ? 'on' : ''}" data-ol-mode="list">${ICO.layers} 结构列表</button>
              <button type="button" class="${_outlineViewMode === 'tree' ? 'on' : ''}" data-ol-mode="tree">${ICO.branch} 剧情树与平行分支</button>
            </div>
          </div>

          <div class="ai-block" style="margin-bottom:22px">
            <div class="ai-block-head">
              ${ICO.spark}
              <span>AI 规划大纲</span>
              <span class="spacer"></span>
              <span style="font-size:12px;color:var(--ink-mute)">先确认节数与方向再生成 · 已有章节始终保留</span>
            </div>
            <div class="chips">
              <button class="chip" data-ol-gen="8">${ICO.spark}生成 8 节大纲</button>
              <button class="chip" data-ol-gen="12">${ICO.spark}生成 12 节大纲</button>
              <button class="chip" data-ol-new-node>手动添加节点</button>
              <button class="chip" id="ol-new-branch">${ICO.branch}探索平行分支</button>
              ${S.outline.length ? `<button class="chip" data-ol-chapters>${ICO.spark}按大纲建章节</button>` : ''}
              ${S.outline.length ? `<button class="chip" data-ol-clear style="border-color:#e8d3c9;color:var(--clay)">清空结构</button>` : ''}
            </div>
          </div>

          ${_outlineViewMode === 'tree' ? `<div id="ol-tree-board"></div>` : (S.outline.length ? `
            <div class="sec-head">
              <span class="sec-title">结构节点 · ${S.outline.length}</span>
              <span style="font-size:12px;color:var(--ink-mute)" class="tnum">${done} / ${S.outline.length} 已落笔</span>
            </div>
            <div class="outline" id="ol-list">
              ${S.outline.map((o, i) => {
                const loc = o.locationId ? S.entities.find(e => e.id === Number(o.locationId)) : null;
                const txt = `${o.title || ''} ${o.summary || ''}`;
                const cast = S.entities.filter(e => e.kind === 'character' && e.name && txt.includes(e.name)).slice(0, 4);
                return `
                <div class="node ${o.status === 'done' ? 'done' : ''}">
                  <div class="node-num">${i + 1}</div>
                  <div class="node-body">
                    <h4 data-i18n-skip>${esc(o.title)}${loc ? ` <button type="button" class="tag tag-jade" data-ol-loc="${loc.id}" style="font-size:11.5px;margin-left:6px">${ICO.pin} ${esc(loc.name)}</button>` : ''}</h4>
                    <p data-i18n-skip>${esc(o.summary || '')}</p>
                    ${cast.length ? `<div class="row-wrap" style="margin-top:6px" data-i18n-skip>${cast.map(c => `<button type="button" class="tag tag-line" data-ol-char="${c.id}">${esc(c.name)}</button>`).join('')}</div>` : ''}
                  </div>
                  <div class="node-status" style="display:flex;gap:6px;align-items:flex-start">
                    <button class="btn btn-sm" data-ol-edit="${o.id}">编辑 / AI 修改</button>
                    <button class="btn btn-sm ${o.status === 'done' ? '' : 'btn-primary'}" data-ol-toggle="${o.id}">
                      ${o.status === 'done' ? '撤销' : '标记完成'}
                    </button>
                    <button class="btn btn-sm btn-ai" data-ol-ch="${o.id}">${ICO.spark}写这章</button>
                    <button class="btn btn-sm btn-ghost" data-ol-del="${o.id}">删</button>
                  </div>
                </div>`;
              }).join('')}
            </div>
            <div class="outline-next-bar">
              <div><b>大纲已就绪 · 第 03 步生成章节</b><p>确认或微调完每一节的情节后，可以按大纲批量建立章节，或前往创作流程逐章生成正文。</p></div>
              <div class="row-wrap">
                <button class="btn btn-primary" id="ol-next-chapters">${ICO.spark}按大纲建章节</button>
                <button class="btn" id="ol-next-flow">前往创作流程 ${ICO.arrow}</button>
              </div>
            </div>` : emptyBox(ICO.layers, '还没有故事大纲',
              '先规划好故事结构与节拍，再按大纲生成章节。可以让 AI 按你的想法生成，也可以手动逐节添加。',
              `<div class="row-center">
                <button class="btn btn-primary" id="ol-ai-gen">${ICO.spark}定制生成故事大纲</button>
                <button class="btn" id="ol-manual-first">${ICO.plus}手动添加第一节</button>
              </div>`))}
        </div>
      </div>

      ${showAside ? aiPanel({
        title: '结构参谋',
        actions: [
          { label: '生成故事结构', act: 'outline' },
          { label: '为某节写细纲', act: 'chapterplan' },
          { label: '诊断节奏问题', act: 'review' }
        ],
        footer: `<div class="sec-head"><span class="sec-title">推进度</span></div>
          <div class="card" style="padding:15px">
            <div style="display:flex;align-items:center;gap:12px">
              ${ring(pct, 44)}
              <div style="flex:1;min-width:0">
                <div style="font-size:13px;font-weight:600">结构落地</div>
                <div style="font-size:12px;color:var(--ink-mute)">${done} / ${S.outline.length} 节已成章</div>
              </div>
            </div>
            <div class="hr" style="margin:13px 0"></div>
            <div style="font-size:12.5px;line-height:2;color:var(--ink-mute)">
              <div>章节 · <span style="color:var(--ink)">${S.chapters.length}</span></div>
              <div>设定 · <span style="color:var(--ink)">${S.entities.length}</span></div>
            </div>
          </div>
          <div class="hr"></div>
          <div class="sec-head"><span class="sec-title">结构提示</span></div>
          <div class="ai-hint">${ICO.info}<span>${outlineAdvice()}</span></div>`
      }) : ''}
    </div>`;

    bindOutline();
    if (_outlineViewMode === 'tree') renderPlotTreeBoard($('#ol-tree-board', box));
  }
};

function outlineAdvice() {
  const n = S.outline.length;
  if (!n) return '还没有结构。先让 AI 出一版，再按自己的想法调整。';
  if (n < 6) return '节点偏少，长篇容易在中段失去方向。建议扩到 8 节以上。';
  if (S.chapters.length && S.chapters.length < n / 2) return '结构已成型，但成章比例偏低，可以挑一节开始写。';
  return '结构密度合理。保持每节一个明确任务即可。';
}

function bindOutline() {
  $$('[data-ol-mode]').forEach(b => b.onclick = () => {
    _outlineViewMode = b.dataset.olMode;
    renderView('outline');
  });
  const nb = $('#ol-new-branch');
  if (nb) nb.onclick = () => openNewPlotBranchDialog();
  const add=$('[data-ol-new-node]');if(add)add.onclick=()=>editOutlineNode();
  $$('[data-ol-edit]').forEach(b=>b.onclick=()=>editOutlineNode(S.outline.find(o=>o.id===Number(b.dataset.olEdit))));
  $$('[data-ol-gen]').forEach(b => b.onclick = () => openOutlineGenDialog(+b.dataset.olGen));
  const g = $('#ol-ai-gen');
  if (g) g.onclick = () => openOutlineGenDialog(8);
  const mf = $('#ol-manual-first');
  if (mf) mf.onclick = () => editOutlineNode();
  const nextCh = $('#ol-next-chapters');
  if (nextCh) nextCh.onclick = () => outlineToChapters();
  const nextFlow = $('#ol-next-flow');
  if (nextFlow) nextFlow.onclick = () => go('generation');
  $$('[data-ol-loc]').forEach(b => b.onclick = () => go('world', { tab: 'map', locationId: +b.dataset.olLoc }));
  $$('[data-ol-char]').forEach(b => b.onclick = () => go('world', { tab: 'characters', entityId: +b.dataset.olChar }));

  const cc = $('[data-ol-chapters]');
  if (cc) cc.onclick = () => outlineToChapters();

  const cl = $('[data-ol-clear]');
  if (cl) cl.onclick = () => confirmDialog('清空结构',
    '将删除全部结构节点，已写的章节不受影响。确定继续？', async () => {
      for (const o of S.outline) await dbDel('outline', o.id);
      await loadNovelData();
      renderView('outline');
      toast('结构已清空', 'ok');
    });

  $$('[data-ol-toggle]').forEach(b => b.onclick = async () => {
    const o = S.outline.find(x => x.id === +b.dataset.olToggle);
    o.status = o.status === 'done' ? 'pending' : 'done';
    await dbPut('outline', o);
    renderView('outline');
  });

  $$('[data-ol-ch]').forEach(b => b.onclick = () => {
    const o = S.outline.find(x => x.id === +b.dataset.olCh);
    if (o) writeFromNode(o);
  });

  $$('[data-ol-del]').forEach(b => b.onclick = async () => {
    await dbDel('outline', +b.dataset.olDel);
    await loadNovelData();
    renderView('outline');
  });
}

function editOutlineNode(node){
 if(!S.novel)return;
 const novelId=S.novel.id;
 const locs=S.entities.filter(e=>e.kind==='location'&&(typeof isUnconfirmedEntity!=='function'||!isUnconfirmedEntity(e)));
 openDialog({title:node?'编辑结构节点':'添加结构节点',okText:'保存',body:`<label class="label" for="ol-edit-title">标题</label><input class="input" id="ol-edit-title" value="${esc(node?.title||'')}"><label class="label flow-label-gap" for="ol-edit-loc">发生地点（绑定世界舆图）</label><select class="select" id="ol-edit-loc"><option value="">未绑定地点</option>${locs.map(l=>`<option value="${l.id}" ${Number(node?.locationId)===l.id?'selected':''} data-i18n-skip>${esc(l.name)}</option>`).join('')}</select><label class="label flow-label-gap" for="ol-edit-summary">情节、人物选择与发展方向</label><textarea class="textarea" id="ol-edit-summary" rows="8">${esc(node?.summary||'')}</textarea><div class="assistant-actions"><button class="btn btn-ai" data-ai-edit="ol-edit-summary">${ICO.spark}按要求修改 / 加入方向</button></div>`,onOk:async()=>{
  const title=dv('#ol-edit-title'),summary=dv('#ol-edit-summary'),locationId=dv('#ol-edit-loc')?Number(dv('#ol-edit-loc')):null;
  if(!title||!summary){toast('请填写标题和情节内容。','err');return false;}
  try{
   const current=node?await dbGet('outline',node.id):null;
   if(node&&!current)throw new Error('该节点已被删除，请关闭后重新选择。');
   if(current?.generationKey&&typeof syncChapterPlan==='function'){
    await syncChapterPlan(novelId,current.generationKey,{title,summary,locationId},{syncChapterTitle:true});
    if(current.id)await dbUpdateExisting('outline',current.id,o=>({...o,locationId}));
   }else{
    const rows=await dbBy('outline','novelId',novelId);
    const data={...(current||{}),novelId,title,summary,locationId,level:current?.level||(node?undefined:'beat'),orderNum:current?.orderNum||Math.max(0,...rows.map(o=>o.orderNum||0))+1,status:current?.status||'pending',updatedAt:now()};
    if(current)await dbPut('outline',data);else await dbAdd('outline',{...data,createdAt:now()});
    if(current?.generationKey&&typeof GEN!=='undefined')await GEN.save(novelId,g=>({chapters:g.chapters.map(c=>c.key===current.generationKey?{...c,title,summary,locationId}:c)}));
   }
   if(S.novel?.id===novelId){const n=await dbGet('novels',novelId);S.novel=n;await loadNovelData();renderView('outline');}
   toast('结构节点已保存。','ok');
  }catch(e){toast(e.message,'err');return false;}
 }});
}

/* ---------- 定制生成故事大纲（确认节数、方向与覆盖提示） ---------- */
function openOutlineGenDialog(defaultCount = 8) {
  if (!S.novel) return;
  if (!S.ai.on) { toast('AI 功能已关闭，请在设置中开启。', 'warn'); return; }
  const novelId = S.novel.id;
  const online = AI.cfg.provider === 'openai-compatible' && !!String(AI.cfg.endpoint || '').trim() && !!String(AI.cfg.model || '').trim();
  const counts = [6, 8, 12, 16];
  const initCount = counts.includes(defaultCount) ? defaultCount : 8;
  openDialog({
    title: '定制生成故事大纲',
    okText: online ? '开始生成大纲' : '生成本地示例大纲',
    okClass: online ? 'btn-primary' : 'btn',
    body: `
      <div class="ai-hint" style="margin-bottom:14px">
        ${online ? ICO.spark : ICO.info}
        <span>${online
          ? `将使用当前模型（${esc(AI.cfg.model)}）结合《${esc(S.novel.title)}》的已有设定规划故事结构；已写章节不受影响。`
          : '尚未连接 AI 模型。连接模型后可按你的构思生成完整原创大纲；现在继续将先生成本地示例结构供修改。'}</span>
        ${online ? '' : '<button type="button" class="btn btn-primary btn-sm" id="og-go-settings" style="margin-left:auto;flex-shrink:0">连接模型</button>'}
      </div>
      ${S.outline.length ? `<div class="ai-hint" style="margin-bottom:12px;border-color:var(--clay-line);background:var(--clay-pale);color:var(--clay)">${ICO.warn}<span>当前已有 ${S.outline.length} 节大纲，重新生成会替换现有节拍节点（已写章节完整保留）。</span></div>` : ''}
      <div class="field">
        <label class="label" for="og-count">大纲节数</label>
        <select class="select" id="og-count">
          ${counts.map(n => `<option value="${n}" ${n === initCount ? 'selected' : ''}>${n} 节结构${n === 8 ? '（标准节奏）' : n === 12 ? '（长篇推荐）' : ''}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label class="label" for="og-focus">主线方向与关键转折（选填）</label>
        <textarea class="textarea" id="og-focus" rows="3" placeholder="例：前三节铺垫主角被迫卷入悬案，中段揭示师父隐藏的真相，终局在雨夜决裂…">${esc(S.novel.description || S.novel.generation?.seed || '')}</textarea>
      </div>`,
    onOk: async () => {
      if (S.novel?.id !== novelId) return;
      const count = Math.max(1, Math.min(30, parseInt(dv('#og-count'), 10) || initCount));
      const focus = dv('#og-focus');
      closeDialog();
      await genOutline(count, { premise: focus, confirmed: true });
      return false;
    }
  });
  const goSet = $('#og-go-settings');
  if (goSet) goSet.onclick = () => { closeDialog(); navigateAfterEditorSave('settings'); };
}

/* ---------- 生成结构 ---------- */
async function genOutline(count, opts = {}) {
  if (!S.novel) return;
  const target = { novelId: S.novel.id, title: S.novel.title, outline: structuredClone(S.outline) };
  count = Number.isInteger(count) ? count : 8;
  if (!opts.confirmed && S.outline.length && !window.confirm('生成新结构会替换现有大纲节点，已写章节保留。继续吗？')) return;
  const premise = String(opts.premise || S.novel.description || '').trim();

  const sec = document.createElement('div');
  sec.style.cssText = 'position:fixed;inset:0;background:rgba(22,24,29,.4);backdrop-filter:blur(3px);z-index:420;display:grid;place-items:center;padding:20px';
  sec.innerHTML = `<div class="dialog" style="max-width:560px">
    <div class="dialog-head"><span style="color:var(--gild);display:flex">${ICO.spark}</span>
      <h2>AI 正在构思结构</h2></div>
    <div class="dialog-body" id="ol-stream"><div id="ol-stream-text" style="white-space:pre-wrap;font-size:13px;line-height:1.9;color:var(--ink-soft)"></div></div>
  </div>`;
  document.body.appendChild(sec);

  const text = genLocalOutline({
    theme: S.novel.title, genre: S.novel.genre, count,
    premise
  });

  await runAI({
    container: null,
    intent: 'outline',
    ctx: { count, premise },
    label: '正在构思结构',
    onChunk: (c, all) => { $('#ol-stream-text', sec).textContent = all; },
    onDone: async (full) => {
      sec.remove();
      await applyOutline(full || text, count, target);
    }
  });
  if (document.body.contains(sec)) sec.remove();
}

async function applyOutline(text, count, target = { novelId: S.novel?.id, title: S.novel?.title, outline: structuredClone(S.outline) }) {
  if (!String(text || '').trim()) throw new Error('大纲为空，原大纲已保留');
  if (!target.novelId) throw new Error('请先选择作品');
  if (!Number.isInteger(count) || count < 1) throw new Error('大纲节点数量无效，原大纲已保留');
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  let order = 0;
  const rows = [];

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const m = l.match(/^(\d+)[.、]\s*(.+)$/) || l.match(/^第\s*(\d+)\s*[章节]\s*[·.、：:]?\s*(.+)$/)
      || l.match(/^(?:Part|Chapter|Section|Act|Beat)\s*(\d+)\s*[·.:：\-—]?\s*(.+)$/i);
    if (!m) continue;
    const body = m[2];
    // 形如「标题 —— 描述」或「标题：描述」
    const parts = body.split(/[—\-]{1,2}|：|:/).map(s => s.trim()).filter(Boolean);
    rows.push({
      title: parts[0] || body,
      summary: parts.slice(1).join('；') || (lines[i + 1] && !/^(?:\d+[.、]|第\s*\d+\s*[章节]|(?:Part|Chapter|Section|Act|Beat)\s*\d+)/i.test(lines[i + 1]) ? lines[++i] : body)
    });
  }

  if (!rows.length) {
    rows.push({ title: target.title + aiL(' · 结构草案', ' · Draft structure'), summary: text.slice(0, 200) });
  }
  const hasTieredNodes = Array.isArray(target.outline) && target.outline.some(o => o && (o.level || o.generationKey));
  const replacement = rows.slice(0, count).map(r => ({
      novelId: target.novelId,
      title: r.title, summary: r.summary,
      ...(hasTieredNodes ? { level: 'beat' } : {}),
      orderNum: ++order, status: 'pending', createdAt: now()
    }));
  const repResult = await replaceOutlineRecords(target.novelId, target.outline, replacement,{operationKey:target.operationKey});

  if (S.novel?.id === target.novelId) {
    await loadNovelData();
    if (S.novel?.id === target.novelId && S.view === 'outline') renderView('outline');
  }
  const legacyNote = repResult && repResult.preservedLegacyCount > 0 ? `（已保留 ${repResult.preservedLegacyCount} 条未分类旧版节点）` : '';
  toast(`AI 已为「${target.title}」保存 ${replacement.length} 节结构${legacyNote}`, 'ok');
  return repResult;
}

function outlineVersion(rows) {
  return JSON.stringify(rows.slice().sort((a, b) => a.id - b.id).map(row => typeof normalizeOutline === 'function' ? normalizeOutline(row) : row).map(row =>
    Object.fromEntries(Object.keys(row).sort().map(key => [key, row[key]]))));
}

function replaceOutlineRecords(novelId, expected, rows, opts = {}) {
  return new Promise((resolve, reject) => {
    const op=opts.operationKey;
    const tx = _db.transaction(op?['novels','outline','drafts']:['novels', 'outline'], 'readwrite');
    const outlines = tx.objectStore('outline'), novels = tx.objectStore('novels');
    let failure = null;
    let summary = { replacedCount: rows.length, preservedChapterIds: [], preservedLegacyCount: 0, unclassifiedIds: [] };
    const read = novels.get(novelId);
    read.onsuccess = () => {
      if (!read.result) { failure = new Error('原作品已被删除，大纲未写入。'); tx.abort(); return; }
      const replace=()=>{
      const existing = outlines.index('novelId').getAll(novelId);
      existing.onsuccess = () => {
        const currentList = existing.result || [];
        if (outlineVersion(currentList) !== outlineVersion(expected)) {
          failure = new Error('大纲已经变化，本次生成不能覆盖。原大纲已保留。'); tx.abort(); return;
        }
        const changes=[];
        const hasTieredContext = Boolean(opts.preserveUnclassified) || currentList.some(o => o && (o.level || o.generationKey));
        for (const old of currentList) {
          const isChapterNode = old.level === 'chapter' || Boolean(old.generationKey);
          if (isChapterNode && opts.preserveChapterNodes !== false) {
            summary.preservedChapterIds.push(old.id);
            continue;
          }
          const isLegacyUnclassified = !old.level && !old.generationKey;
          if (isLegacyUnclassified && hasTieredContext && opts.replaceLegacy !== true) {
            summary.preservedLegacyCount++;
            summary.unclassifiedIds.push(old.id);
            continue;
          }
          if(op)changes.push(_agentChange('outline',old,null));
          outlines.delete(old.id);
        }
        let waiting=rows.length;
        const receipt=()=>{
          if(!op||!changes.length)return;
          _agentSaveReceipt(tx,novelId,op,changes).then(id=>{summary.receiptId=id;},error=>{failure=error;tx.abort();});
        };
        for (const row of rows) {
          const add=outlines.add(row);
          if(op)add.onsuccess=()=>{changes.push(_agentChange('outline',null,{...row,id:add.result}));if(--waiting===0)receipt();};
        }
        if(!waiting)receipt();
        novels.put({ ...read.result, updatedAt: now() });
      };
      };
      if(!op){replace();return;}
      const receipts=tx.objectStore('drafts').index('novelId').getAll(novelId);
      receipts.onsuccess=()=>{
        const prior=receipts.result.find(r=>r.intent==='agent-receipt'&&r.operationKey===op);
        if(!prior){replace();return;}
        if(prior.status==='undone'){failure=new Error('该大纲替换已撤销，请从操作历史恢复。');tx.abort();return;}
        summary={...summary,receiptId:prior.id,replayed:true};
      };
    };
    tx.oncomplete = () => resolve(summary);
    tx.onabort = () => reject(failure || tx.error || new Error('保存中断，原大纲已保留。'));
    tx.onerror = () => { failure = failure || tx.error; };
  });
}

/* ---------- 由结构节点直接写章 ---------- */
async function writeFromNode(o) {
  o = structuredClone(o);
  const novelId = o.novelId;
  const panel = aiPanelBody('outline');
  const sec = document.createElement('div');
  sec.innerHTML = `<div class="sec-head"><span class="sec-title">细纲 · ${esc(o.title)}</span>
    <button class="btn btn-sm btn-ghost" data-clr>清除</button></div>
    <div id="on-out"></div>`;
  if (panel) { panel.prepend(sec); panel.scrollTop = 0; }
  else { $('#view-outline').querySelector('.wrap').prepend(sec); }
  sec.querySelector('[data-clr]').onclick = () => sec.remove();

  const out = $('#on-out', sec);

  out.innerHTML = `<div class="card" style="padding:12px;margin-bottom:10px;font-size:12.5px;line-height:1.8">
      <b style="font-size:13px">${esc(o.title)}</b>
      <p style="color:var(--ink-mute);margin-top:5px">${esc(o.summary || '')}</p>
    </div>`;

  await runAI({
    container: out.appendChild(document.createElement('div')),
    intent: 'continue',
    ctx: { content: '', chapterTitle: o.title, targetWords: 500, nodeSummary: o.summary },
    label: '正在起草',
    onDone: async (text) => {
      const holder = out.lastElementChild;
      holder.innerHTML = candsHtml([{ text, label: '开篇候选' }], { idPrefix: 'olc' });
      let adoptedChapterId = null;
      bindCand(holder, async (t) => {
        if (S.novel?.id !== novelId) throw new Error('已切换作品，请回到原作品后采用候选。');
        await flushEditor();
        if (S.novel?.id !== novelId) throw new Error('已切换作品，请回到原作品后采用候选。');
        if (adoptedChapterId === null) {
          const existing = S.chapters.find(c => c.title === o.title);
          adoptedChapterId = await commitOutlineChapter(o, t, existing ? { ...existing } : null);
        }
        if (S.novel?.id === novelId) {
          await loadNovelData();
          await refreshNovelSwitch();
        }
        toast('已写入章节', 'ok');
        if (S.novel?.id === novelId && S.view === 'outline') {
          S.chapter = S.chapters.find(c => c.id === adoptedChapterId) || S.chapter;
          go('write');
        }
      });
    }
  });
}

// A candidate's text, node receipt and history commit together, so retries never append twice.
function commitOutlineChapter(node, text, expectedChapter) {
  const operation = () => new Promise((resolve, reject) => {
    const novelId = node.novelId;
    const tx = _db.transaction(['novels', 'outline', 'chapters', 'revisions'], 'readwrite');
    const novels = tx.objectStore('novels'), outlines = tx.objectStore('outline');
    const chapters = tx.objectStore('chapters'), revisions = tx.objectStore('revisions');
    let chapterId, failure;
    const fail = message => { failure = new Error(message); tx.abort(); };
    const parent = novels.get(novelId);
    parent.onsuccess = () => {
      if (!parent.result) return fail('原作品已删除，候选未写入。');
      const source = outlines.get(node.id);
      source.onsuccess = () => {
        if (!source.result || outlineVersion([source.result]) !== outlineVersion([node])) return fail('原大纲节点已经变化或删除，候选未写入。');
        const list = chapters.index('novelId').getAll(novelId);
        list.onsuccess = () => {
          const ch = expectedChapter ? list.result.find(c => c.id === expectedChapter.id) : null;
          if (expectedChapter && (!ch || ch.content !== expectedChapter.content || ch.title !== expectedChapter.title)) return fail('原章节已经变化或删除，候选未写入。');
          if (!expectedChapter && list.result.some(c => c.title === node.title)) return fail('同名章节已经创建，请刷新后重新采用。');
          const content = ch ? (ch.content || '') + (ch.content ? '\n\n' : '') + text : text;
          const finish = id => {
            chapterId = id;
            outlines.put({ ...source.result, status: 'done', chapterId: id });
            const novel = parent.result;
            const generation = novel.generation && source.result.generationKey ? {...novel.generation,chapters:(novel.generation.chapters || []).map(row => row.key === source.result.generationKey ? {...row,chapterId:id,status:'done'} : row)} : novel.generation;
            novels.put({ ...novel,...(generation ? {generation} : {}), updatedAt: now() });
          };
          if (!ch) {
            const add = chapters.add(chapterContentPatch(null,content,{ novelId, title: node.title, summary: '',generationKey:node.generationKey,planSummary:node.summary || '',locationId:node.locationId ?? null,origin:'ai_generated',authority:'ai_draft',
              orderNum: Math.max(0, ...list.result.map(c => Number(c.orderNum) || 0)) + 1, status: 'writing', aiTouched: true, createdAt: now() }));
            add.onsuccess = () => { revisions.add({ novelId, chapterId: add.result, content, wordCount: wordCount(content), at: now() }); finish(add.result); };
          } else {
            const history = revisions.index('chapterId').getAll(ch.id);
            history.onsuccess = () => {
              const old = history.result.sort((a, b) => (b.at || 0) - (a.at || 0) || b.id - a.id);
              const addBefore = ch.content && old[0]?.content !== ch.content;
              if (addBefore) revisions.add({ novelId, chapterId: ch.id, content: ch.content, wordCount: wordCount(ch.content), at: now() });
              revisions.add({ novelId, chapterId: ch.id, content, wordCount: wordCount(content), at: now() });
              for (const row of old.slice(40 - (addBefore ? 2 : 1))) revisions.delete(row.id);
              chapters.put(chapterContentPatch(ch,content,{aiTouched:true,generationKey:ch.generationKey || node.generationKey,planSummary:ch.planSummary || node.summary || ''}));
              finish(ch.id);
            };
          }
        };
      };
    };
    tx.oncomplete = () => {if(typeof chapterChanged==='function')chapterChanged({id:chapterId});resolve(chapterId);};
    tx.onabort = () => reject(failure || tx.error || new Error('采用失败，正文与大纲均已保留。'));
    tx.onerror = () => {};
  });
  return expectedChapter && typeof queueChapterWrite === 'function' ? queueChapterWrite(expectedChapter.id,operation) : operation();
}

/* ---------- 按结构批量建章节 ---------- */
function outlineToChapters() {
  if (!S.outline.length) { toast('先生成结构', 'err'); return; }
  const novelId = S.novel.id;
  const typed = S.outline.some(o => o.level === 'chapter' || o.generationKey);
  const missing = S.outline.filter(o => (typed ? o.level === 'chapter' || o.generationKey : !o.level) && !S.chapters.some(c => (o.generationKey && c.generationKey === o.generationKey) || c.id === o.chapterId || (!o.generationKey && c.title === o.title)));
  if (!missing.length) { toast('所有结构节点都已有对应章节', 'ok'); return; }

  confirmDialog('按结构建章节',
    `将新建 ${missing.length} 个空章节，标题取自结构节点。确定继续？`,
    async () => {
      for (const o of missing) {
        const chapterId = await createChapter({ novelId, title: o.title,generationKey:o.generationKey,planSummary:o.summary || '',locationId:o.locationId ?? null });
        if (o.generationKey) await syncChapterPlan(novelId,o.generationKey,{chapterId});
        else await dbPut('outline',{...o,chapterId},{existingOnly:true});
      }
      if (S.novel?.id === novelId) {
        await loadNovelData();
        await refreshNovelSwitch();
        if (S.novel?.id === novelId && S.view === 'outline') renderView('outline');
      }
      toast(`已新建 ${missing.length} 章`, 'ok');
    }, '新建');
}

/* ---------- 交互式剧情树与平行分支（Plot Tree & Parallel What-If Branches） ---------- */
function renderPlotTreeBoard(container) {
  if (!container || !S.novel) return;
  const branches = typeof normalizePlotBranches === 'function' ? normalizePlotBranches(S.novel.plotBranches) : [];
  const locs = S.entities.filter(e => e.kind === 'location' && (typeof isUnconfirmedEntity !== 'function' || !isUnconfirmedEntity(e)));

  container.innerHTML = `
    <div class="pt-board">
      <div class="sec-head" style="margin-bottom:14px;flex-wrap:wrap;gap:8px">
        <div>
          <span class="sec-title">剧情树与平行分支推演</span>
          <p class="small muted" style="margin-top:3px">左侧为主线骨干，右侧为分岔出的平行 What-If 支线；推演满意后可一键将某条分支合并为主线结构。</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="pt-add-branch">${ICO.branch}开启平行分支</button>
      </div>
      <div class="pt-lanes">
        <div class="pt-lane pt-lane-main">
          <div class="pt-lane-head">
            <span class="tag tag-jade">主线剧情脉络</span>
            <span class="small muted tnum">${S.outline.length} 节</span>
          </div>
          ${S.outline.length ? S.outline.map((o, i) => {
            const loc = o.locationId ? locs.find(l => l.id === Number(o.locationId)) : null;
            const forksHere = branches.filter(b => Number(b.forkChapterOrder) === (i + 1));
            const txt = `${o.title || ''} ${o.summary || ''}`;
            const cast = S.entities.filter(e => e.kind === 'character' && e.name && txt.includes(e.name)).slice(0, 3);
            return `<div class="pt-node-card ${o.status === 'done' ? 'done' : ''}" data-i18n-skip>
              <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:4px">
                <b style="font-size:13.5px">第 ${i + 1} 节 · ${esc(o.title)}</b>
                ${loc ? `<button type="button" class="tag tag-jade" data-pt-loc="${loc.id}">${ICO.pin} ${esc(loc.name)}</button>` : ''}
              </div>
              <p class="small muted" style="margin:0 0 8px;line-height:1.55">${esc((o.summary || '').slice(0, 120))}</p>
              <div class="row-wrap">
                ${cast.map(c => `<button type="button" class="tag tag-line" data-pt-char="${c.id}">${esc(c.name)}</button>`).join('')}
                <button type="button" class="btn btn-sm btn-ghost" data-pt-fork="${i + 1}">${ICO.branch}从此分岔</button>
                <button type="button" class="btn btn-sm" data-ol-edit="${o.id}">编辑</button>
                ${forksHere.length ? `<span class="tag tag-gild">${forksHere.length} 条分支</span>` : ''}
              </div>
            </div>`;
          }).join('') : `<div class="small muted" style="padding:14px">主线尚无大纲节点，点击上方「生成 8 节大纲」或「手动添加节点」起步。</div>`}
        </div>

        ${branches.length ? branches.map(br => `
          <div class="pt-lane pt-lane-branch" data-br-id="${esc(br.id)}">
            <div class="pt-lane-head">
              <div>
                <span class="tag tag-gild">第 ${br.forkChapterOrder} 节起 · 平行分支</span>
                <h4 style="margin:6px 0 2px;font-family:var(--font-serif)" data-i18n-skip>${esc(br.name)}</h4>
                ${br.premise ? `<p class="small muted" style="margin:0" data-i18n-skip>${esc(br.premise)}</p>` : ''}
              </div>
            </div>
            <div style="display:grid;gap:8px;margin:10px 0">
              ${(br.nodes || []).map((bn, idx) => `
                <div class="pt-node-card" data-i18n-skip>
                  <b style="font-size:13px">分支 ${idx + 1} · ${esc(bn.title)}</b>
                  <p class="small muted" style="margin:4px 0 0;line-height:1.55">${esc(bn.summary || '')}</p>
                </div>`).join('') || `<div class="small muted">尚未添加分支节点，可点击下方手动加节或 AI 推演走向。</div>`}
            </div>
            <div class="row-wrap">
              <button type="button" class="btn btn-sm" data-br-add-node="${esc(br.id)}">${ICO.plus}加节点</button>
              <button type="button" class="btn btn-sm btn-ai" data-br-ai="${esc(br.id)}">${ICO.spark}AI 推演分支走向</button>
              <button type="button" class="btn btn-sm btn-primary" data-br-adopt="${esc(br.id)}">采纳为主线后续</button>
              <button type="button" class="btn btn-sm btn-ghost" data-br-del="${esc(br.id)}">删除</button>
            </div>
          </div>`).join('') : `
          <div class="pt-lane pt-lane-empty">
            <div class="empty" style="padding:26px 16px">
              <div class="empty-ico">${ICO.branch}</div>
              <h3>探索另一种故事可能</h3>
              <p>随时从主线任意一节分岔出平行路线（What-If），AI 会按分支前提推演后续发展，而不影响已有主线。</p>
              <button type="button" class="btn btn-primary btn-sm" id="pt-add-branch2">${ICO.branch}创建第一条平行分支</button>
            </div>
          </div>`}
      </div>
    </div>`;

  const openBranch = forkOrder => openNewPlotBranchDialog(forkOrder);
  $('#pt-add-branch', container)?.addEventListener('click', () => openBranch(Math.max(1, S.outline.length)));
  $('#pt-add-branch2', container)?.addEventListener('click', () => openBranch(Math.max(1, S.outline.length)));
  $$('[data-pt-fork]', container).forEach(b => b.onclick = () => openBranch(Number(b.dataset.ptFork) || 1));
  $$('[data-pt-loc]', container).forEach(b => b.onclick = () => go('world', { tab: 'map', locationId: +b.dataset.ptLoc }));
  $$('[data-pt-char]', container).forEach(b => b.onclick = () => go('world', { tab: 'characters', entityId: +b.dataset.ptChar }));
  $$('[data-ol-edit]', container).forEach(b => b.onclick = () => editOutlineNode(S.outline.find(o => o.id === Number(b.dataset.olEdit))));

  $$('[data-br-add-node]', container).forEach(b => b.onclick = () => {
    const br = branches.find(x => x.id === b.dataset.brAddNode);
    if (!br) return;
    openDialog({
      title: `为「${br.name}」添加分支节拍`,
      okText: '添加',
      body: `
        <div class="field"><label class="label">分支节标题</label><input class="input" id="bn-title" placeholder="例：雨夜倒戈"></div>
        <div class="field"><label class="label">情节走向摘要</label><textarea class="textarea" id="bn-sum" rows="3" placeholder="在这个分支假设下接下来发生了什么"></textarea></div>`,
      onOk: async () => {
        const title = dv('#bn-title'), summary = dv('#bn-sum');
        if (!title) { toast('请填写节点标题', 'err'); return false; }
        const next = branches.map(x => x.id === br.id ? { ...x, nodes: [...(x.nodes || []), { id: uid(), title, summary }] } : x);
        await dbUpdateExisting('novels', S.novel.id, n => ({ ...n, plotBranches: next, updatedAt: now() }));
        S.novel.plotBranches = next;
        renderPlotTreeBoard(container);
        toast('已添加分支节拍', 'ok');
      }
    });
  });

  $$('[data-br-ai]', container).forEach(b => b.onclick = async () => {
    const br = branches.find(x => x.id === b.dataset.brAi);
    if (!br) return;
    const connected = AI.cfg.provider === 'openai-compatible' && !!String(AI.cfg.endpoint || '').trim() && !!String(AI.cfg.model || '').trim();
    if (!connected) { toast('请先在设置中配置 AI 模型接口后再推演', 'warn'); return; }
    b.disabled = true;
    const prevTxt = b.textContent;
    b.textContent = '推演中…';
    try {
      const anchor = S.outline.slice(0, br.forkChapterOrder).map((o, i) => `第${i + 1}节 ${o.title}：${o.summary}`).join('\n');
      const raw = await aiGenerate({
        novelId: S.novel.id,
        intent: 'plot-branch',
        purpose: 'outline',
        system: '你是擅长剧情分支推演的故事结构师。必须输出纯 JSON 数组。',
        user: [
          `作品：《${S.novel.title}》（${S.novel.genre || ''}）`,
          anchor ? `主线前序节点：\n${anchor}` : '',
          `平行分支名称：${br.name}`,
          `分支分岔假设：${br.premise || '主角做出了截然不同的选择'}`,
          '请从该分岔点起，推演接下来 3 节分支剧情节点，严格输出纯 JSON 数组：[{"title":"节标题","summary":"80字内冲突与因果发展"}]'
        ].filter(Boolean).join('\n\n'),
        maxTokens: 1000,
        temperature: 0.78
      });
      const clean = String(raw || '').replace(/```json\s*/gi, '').replace(/```/g, '').trim();
      const arr = JSON.parse(clean.slice(clean.indexOf('['), clean.lastIndexOf(']') + 1));
      const drafted = (Array.isArray(arr) ? arr : []).filter(x => x && x.title).map(x => ({ id: uid(), title: String(x.title), summary: String(x.summary || '') }));
      if (!drafted.length) throw new Error('模型未返回有效分支节拍');
      const next = branches.map(x => x.id === br.id ? { ...x, nodes: [...(x.nodes || []), ...drafted] } : x);
      await dbUpdateExisting('novels', S.novel.id, n => ({ ...n, plotBranches: next, updatedAt: now() }));
      S.novel.plotBranches = next;
      renderPlotTreeBoard(container);
      toast(`已为分支推演 ${drafted.length} 个节拍`, 'ok');
    } catch (e) {
      toast('分支推演失败：' + (e.message || e), 'err');
      b.disabled = false;
      b.textContent = prevTxt;
    }
  });

  $$('[data-br-adopt]', container).forEach(b => b.onclick = () => {
    const br = branches.find(x => x.id === b.dataset.brAdopt);
    if (!br || !(br.nodes || []).length) { toast('该分支还没有具体节拍，请先添加或 AI 推演', 'warn'); return; }
    confirmDialog('将分支采纳为主线后续', `将「${br.name}」中的 ${br.nodes.length} 个分支节拍追加并入当前主线大纲（原有章节始终保留）。确定继续？`, async () => {
      const novelId = S.novel.id;
      let order = Math.max(0, ...S.outline.map(o => Number(o.orderNum) || 0));
      for (const bn of br.nodes) {
        order += 1;
        await dbAdd('outline', {
          novelId,
          title: bn.title,
          summary: bn.summary || '',
          orderNum: order,
          status: 'pending',
          createdAt: now(),
          updatedAt: now()
        });
      }
      const next = branches.map(x => x.id === br.id ? { ...x, status: 'merged' } : x);
      await dbUpdateExisting('novels', novelId, n => ({ ...n, plotBranches: next, updatedAt: now() }));
      S.novel.plotBranches = next;
      await loadNovelData();
      _outlineViewMode = 'list';
      renderView('outline');
      toast(`已将 ${br.nodes.length} 个分支节拍并入主线大纲`, 'ok');
    }, '确认并入');
  });

  $$('[data-br-del]', container).forEach(b => b.onclick = () => {
    const br = branches.find(x => x.id === b.dataset.brDel);
    if (!br) return;
    confirmDialog('删除平行分支', `确定删除分支「${esc(br.name)}」？`, async () => {
      const next = branches.filter(x => x.id !== br.id);
      await dbUpdateExisting('novels', S.novel.id, n => ({ ...n, plotBranches: next, updatedAt: now() }));
      S.novel.plotBranches = next;
      renderPlotTreeBoard(container);
      toast('已删除分支', 'ok');
    });
  });
}

function openNewPlotBranchDialog(defaultForkOrder = 1) {
  if (!S.novel) return;
  const maxBeat = Math.max(1, S.outline.length);
  openDialog({
    title: '开启平行分支 (What-If)',
    okText: '创建分支',
    body: `
      <div class="field"><label class="label">分支名称 <span class="req">*</span></label><input class="input" id="pb-name" placeholder="例：如果主角在第 3 节没有交出信物"></div>
      <div class="field"><label class="label">从主线第几节分岔</label><input class="input" id="pb-fork" type="number" min="1" max="${maxBeat}" value="${Math.min(maxBeat, Math.max(1, defaultForkOrder))}"></div>
      <div class="field"><label class="label">分岔假设与变数前提</label><textarea class="textarea" id="pb-prem" rows="3" placeholder="这个决定会如何颠覆原本的人物命运或势力关系？"></textarea></div>`,
    onOk: async () => {
      const name = dv('#pb-name');
      if (!name) { toast('请填写分支名称', 'err'); return false; }
      const existing = typeof normalizePlotBranches === 'function' ? normalizePlotBranches(S.novel.plotBranches) : [];
      const next = [...existing, {
        id: uid(),
        name,
        forkChapterOrder: Math.max(1, parseInt(dv('#pb-fork'), 10) || 1),
        premise: dv('#pb-prem'),
        status: 'exploring',
        nodes: [],
        createdAt: now()
      }];
      await dbUpdateExisting('novels', S.novel.id, n => ({ ...n, plotBranches: next, updatedAt: now() }));
      S.novel.plotBranches = next;
      _outlineViewMode = 'tree';
      renderView('outline');
      toast('平行分支已创建', 'ok');
    }
  });
}
