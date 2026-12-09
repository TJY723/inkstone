/* ============================================================
   08 — 视图：资料 / 提示词库 / AI 审校 / 设置
   每个视图都挂载 AI 面板，AI 贯穿全部功能
   ============================================================ */

/* ============================================================
   资料库
   ============================================================ */

let _noteQuery = '';

VIEWS.notes = {
  title: '资料',

  render() {
    const box = $('#view-notes');

    if (!S.novel) {
      box.innerHTML = `<div class="wrap wrap-narrow">
        ${emptyBox(ICO.layers, '先选择一部作品', '资料库用于存放灵感、考据与未成形的片段。',
          `<button class="btn btn-primary" id="nt-new">${ICO.plus}新建作品</button>`)}
      </div>`;
      $('#nt-new').onclick = () => novelDialog();
      return;
    }

    const q = _noteQuery.trim().toLowerCase();
    let list = S.notes.slice();
    if (q) list = list.filter(n =>
      (n.title || '').toLowerCase().includes(q) ||
      (n.body || '').toLowerCase().includes(q));

    box.innerHTML = `
    <div class="split with-aside">
      <div style="overflow-y:auto;min-height:0">
        <div class="wrap">
          <div class="vhead">
            <h1>${ICO.layers}资料库</h1>
            <p>灵感、考据、废弃片段都放这里。AI 可以把零散记录整理成可用的设定或情节。</p>
          </div>

          <div class="ai-block" style="margin-bottom:22px">
            <div class="ai-block-head">
              ${ICO.spark}
              <span>AI 整理</span>
              <span class="spacer"></span>
              <span style="font-size:12px;color:var(--ink-mute)">把随手记变成结构化设定</span>
            </div>
            <div class="chips">
              <button class="chip" data-nt-ai="tidy">${ICO.spark}整理成条目</button>
              <button class="chip" data-nt-ai="outline">${ICO.spark}提炼成结构</button>
              <button class="chip" data-nt-ai="entities">${ICO.spark}提取设定</button>
            </div>
          </div>

          <div class="filters">
            <div class="search">
              ${ICO.search}
              <input class="input" id="nt-q" placeholder="搜索资料" value="${esc(_noteQuery)}">
            </div>
            <span class="spacer" style="flex:1"></span>
            <span style="font-size:12.5px;color:var(--ink-faint)" class="tnum">${S.notes.length} 条</span>
            <button class="btn" id="nt-add">${ICO.plus}新建资料</button>
          </div>

          ${list.length ? `<div style="display:grid;gap:9px">
            ${list.map(n => `
              <div class="card card-hover" style="cursor:pointer" data-nt="${n.id}">
                <div style="display:flex;align-items:flex-start;gap:10px">
                  <div style="flex:1;min-width:0">
                    <div style="display:flex;align-items:center;gap:8px;margin-bottom:5px">
                      <b style="font-size:14px">${esc(n.title || '未命名')}</b>
                      ${n.aiMade ? '<span class="tag tag-gild">AI</span>' : ''}
                    </div>
                    <p style="font-size:12.5px;color:var(--ink-mute);line-height:1.65;
                              display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">
                      ${esc(n.body || '（空白）')}</p>
                    <div style="font-size:11.5px;color:var(--ink-faint);margin-top:7px">
                      ${wordCount(n.body || '')} 字 · ${fmtDate(n.updatedAt)}</div>
                  </div>
                  <div style="display:flex;flex-direction:column;gap:5px">
                    <button class="btn btn-sm btn-ai" data-nt-ai-one="${n.id}">${ICO.spark}展开</button>
                    <button class="btn btn-sm btn-ghost" data-nt-del="${n.id}">删除</button>
                  </div>
                </div>
              </div>`).join('')}
          </div>` : emptyBox(ICO.layers,
              S.notes.length ? '没有匹配的资料' : '还没有资料',
              S.notes.length ? '换个关键词试试。' : '把一闪而过的念头记下来，之后再让 AI 整理。',
              S.notes.length ? '' : `<button class="btn btn-ai" id="nt-ai-first">${ICO.spark}让 AI 起草一批</button>`)}
        </div>
      </div>

      ${aiPanel({
        title: '资料参谋',
        actions: [
          { label: '整理现有资料', act: 'notes-tidy' },
          { label: '提炼故事结构', act: 'outline' },
          { label: '从资料建设定', act: 'entities-from-notes' }
        ],
        footer: `<div class="sec-head"><span class="sec-title">资料概况</span></div>
          <div class="card" style="padding:14px;font-size:12.5px;line-height:2;color:var(--ink-mute)">
            <div>条目 · <span style="color:var(--ink)">${S.notes.length}</span></div>
            <div>总字数 · <span style="color:var(--ink)">${fmtNum(S.notes.reduce((a, n) => a + wordCount(n.body || ''), 0))}</span></div>
            <div>最近更新 · <span style="color:var(--ink)">${S.notes[0] ? fmtDate(S.notes[0].updatedAt) : '—'}</span></div>
          </div>
          <div class="hr"></div>
          <div class="ai-hint">${ICO.info}<span>资料不会进入正文，但会作为上下文提供给 AI，帮助它理解你的意图。</span></div>`
      })}
    </div>`;

    bindNotes();
  }
};

function bindNotes() {
  const q = $('#nt-q');
  if (q) q.oninput = debounce(() => { _noteQuery = q.value; renderView('notes'); }, 220);

  const add = $('#nt-add');
  if (add) add.onclick = () => noteDialog();

  const first = $('#nt-ai-first');
  if (first) first.onclick = () => aiDraftNotes();

  $$('[data-nt]').forEach(el => el.onclick = (ev) => {
    if (ev.target.closest('button')) return;
    const n = S.notes.find(x => x.id === +el.dataset.nt);
    if (n) noteDialog(n);
  });

  $$('[data-nt-del]').forEach(b => b.onclick = (ev) => {
    ev.stopPropagation();
    const n = S.notes.find(x => x.id === +b.dataset.ntDel);
    if (!n) return;
    confirmDialog('删除资料', `确定删除「${esc(n.title)}」？`, async () => {
      await dbDel('notes', n.id);
      await loadNovelData();
      renderView('notes');
      toast('已删除', 'ok');
    });
  });

  $$('[data-nt-ai-one]').forEach(b => b.onclick = (ev) => {
    ev.stopPropagation();
    const n = S.notes.find(x => x.id === +b.dataset.ntAiOne);
    if (n) aiExpandNote(n);
  });

  $$('[data-nt-ai]').forEach(b => b.onclick = () => runNotesAI(b.dataset.ntAi));
}

/* ---------- 新建 / 编辑资料 ---------- */
async function noteDialog(note) {
  if (!S.novel) {
    await quickStartNovel();
    await refreshNovelSwitch();
  }
  const isEdit = !!note;

  openDialog({
    title: isEdit ? '编辑资料' : '新建资料',
    okText: isEdit ? '保存' : '添加',
    body: `
      <div class="field">
        <label class="label">标题 <span class="req">*</span></label>
        <input class="input" id="nt-title" value="${esc(note?.title || '')}" placeholder="例：关于「回声」的三条规则">
      </div>
      <div class="field">
        <label class="label">内容</label>
        <textarea class="textarea" id="nt-body" rows="7"
          placeholder="随手写。不完整也没关系，AI 会帮你补完。">${esc(note?.body || '')}</textarea>
        <button class="btn btn-ai btn-sm" data-ai-edit="nt-body" style="margin-top:8px">按要求修改 / 补充资料</button>
      </div>
      ${isEdit ? '' : `<button class="btn btn-ai" id="nt-ai-draft" style="margin-top:4px">${ICO.spark}让 AI 基于作品起草</button>`}`,
    onOk: async () => {
      const title = dv('#nt-title');
      if (!title) { toast('请填写标题', 'err'); return false; }
      const body = dv('#nt-body');

      if (isEdit) {
        note.title = title;
        note.body = body;
        note.updatedAt = now();
        await dbPut('notes', note);
        toast('已保存', 'ok');
      } else {
        await dbAdd('notes', {
          novelId: S.novel.id, title, body,
          aiMade: false, createdAt: now(), updatedAt: now()
        });
        await touchNovel();
        toast('已添加', 'ok');
      }
      await loadNovelData();
      renderView('notes');
    }
  });

  const d = $('#nt-ai-draft');
  if (d) d.onclick = () => {
    const t = dv('#nt-title') || S.novel.title;
    if(AI.cfg.provider==='openai-compatible')return draftIntoField($('#nt-body'),`围绕「${t}」起草一份可以直接用于本作品的创作资料，具体展开，遵循已有设定与作者要求。`);
    const s = hashStr(t + Date.now());
    $('#nt-body').value = genNoteBody(t, s);
  };
}

/* ---------- AI 起草一批资料 ---------- */
async function aiDraftNotes() {
  if (!S.novel) return;
  if(!S.ai.on){toast('AI 功能已关闭，请在设置中开启。','warn');return;}
  if(AI.cfg.provider==='openai-compatible')return launchCreativeTask('结合本作品的设定和大纲，起草一份能用于后续写作的资料：补足历史、人物习惯或未解释的异常。保留已确认事实，写具体条目。','note');
  const seeds = ['世界的历史断层', '主角的日常与习惯', '尚未解释的异常现象', '三段被删掉的开场'];
  let n = 0;
  for (const s of seeds) {
    await dbAdd('notes', {
      novelId: S.novel.id,
      title: S.novel.title + ' · ' + s,
      body: genNoteBody(s, hashStr(s + S.novel.title)),
      aiMade: true, createdAt: now(), updatedAt: now()
    });
    n++;
  }
  await touchNovel();
  await loadNovelData();
  renderView('notes');
  toast(`AI 起草了 ${n} 条资料`, 'ok');
}

/* ---------- AI 展开单条资料 ---------- */
async function aiExpandNote(note) {
  const panel = aiPanelBody('notes');
  if (!panel) return;
  const novelId = note.novelId, original = note.body || '';
  const sec = document.createElement('div');
  sec.innerHTML = `<div class="sec-head"><span class="sec-title">展开 · ${esc(note.title)}</span>
    <button class="btn btn-sm btn-ghost" data-clr>清除</button></div><div id="ntn-out"></div>`;
  panel.prepend(sec);
  sec.querySelector('[data-clr]').onclick = () => sec.remove();
  panel.scrollTop = 0;

  const out = $('#ntn-out', sec);
  await runAI({
    container: out,
    intent: 'note-expand',
    ctx: { selection: note.body || '', noteTitle: note.title },
    label: '正在展开',
    onDone: (text) => {
      out.innerHTML = candsHtml([{ text, label: '展开后' }], { idPrefix: 'ntn' });
      bindCand(out, async (t) => {
        const current = await dbGet('notes', note.id);
        if (!miscCandidateMatches(novelId)) return false;
        if (!current || current.novelId !== novelId || (current.body || '') !== original) {
          toast('资料已修改或删除，请复制候选手动合并。', 'warn'); return false;
        }
        await dbPut('notes', {...current, body: t, updatedAt: now()});
        await loadNovelData();
        renderView('notes');
        toast('资料已更新', 'ok');
      });
    }
  });
}

function miscCandidateMatches(novelId, chapterId) {
  if (S.novel?.id !== novelId || (chapterId != null && S.chapter?.id !== chapterId)) {
    toast('当前作品或章节已切换，请回到原位置采纳，或复制候选。', 'warn');
    return false;
  }
  return true;
}

/* 资料 AI 动作分发 */
async function runNotesAI(act) {
  const panel = aiPanelBody('notes');
  if (!panel || !S.novel) return;
  const novelId = S.novel.id;

  if (act === 'entities') {
    return aiEntitiesFromNotes();
  }

  if (act === 'outline') {
    go('outline');
    toast('已切换到结构页，可使用 AI 生成');
    return;
  }

  // tidy：把资料整理成条目
  const sec = document.createElement('div');
  sec.innerHTML = `<div class="sec-head"><span class="sec-title">资料整理</span>
    <button class="btn btn-sm btn-ghost" data-clr>清除</button></div><div id="ntt-out"></div>`;
  panel.prepend(sec);
  sec.querySelector('[data-clr]').onclick = () => sec.remove();
  panel.scrollTop = 0;

  const out = $('#ntt-out', sec);
  await runAI({
    container: out,
    intent: 'notes-tidy',
    ctx: { selection: S.notes.map(n => n.title + '\n' + (n.body || '')).join('\n\n') },
    label: '正在整理资料',
    onDone: (text) => {
      out.innerHTML = candsHtml([{ text, label: '整理结果' }], { idPrefix: 'ntt' });
      bindCand(out, async (t) => {
        if (!miscCandidateMatches(novelId)) return false;
        await dbAdd('notes', {
          novelId, title: 'AI 整理 · ' + todayStr(),
          body: t, aiMade: true, createdAt: now(), updatedAt: now()
        });
        await loadNovelData();
        renderView('notes');
        toast('整理结果已存为资料', 'ok');
      });
    }
  });
}

/* 从资料提取设定 */
async function aiEntitiesFromNotes() {
  const panel = aiPanelBody('notes');
  if (!panel || !S.novel) return;
  const novelId = S.novel.id;
  const sec = document.createElement('div');
  sec.innerHTML = `<div class="sec-head"><span class="sec-title">从资料提取设定</span>
    <button class="btn btn-sm btn-ghost" data-clr>清除</button></div><div id="nte-out"></div>`;
  panel.prepend(sec);
  sec.querySelector('[data-clr]').onclick = () => sec.remove();
  panel.scrollTop = 0;

  const out = $('#nte-out', sec);
  const seed = S.notes.map(n => n.title).join('、') || S.novel.title;
  const kinds = ['character', 'location', 'rule'];
  const rows = [];
  kinds.forEach(k => genEntities({ novelTitle: S.novel.title, premise: seed }, k, 2).forEach(e => rows.push(e)));
  const fresh = rows.filter(e => !S.entities.some(x => x.name === e.name));
  if (!fresh.length) {
    out.innerHTML = `<div class="ai-hint">${ICO.check}<span>资料中可提取的设定都已存在。</span></div>`;
    return;
  }

  out.innerHTML = `<div style="display:grid;gap:8px">
    ${fresh.map((e, i) => `
      <label class="card" style="padding:11px;display:flex;gap:10px;align-items:flex-start;cursor:pointer">
        <input type="checkbox" checked data-pe="${i}" style="margin-top:3px">
        <span style="flex:1;min-width:0">
          <b style="font-size:13px">${esc(e.name)}</b>
          <span class="tag tag-line" style="margin-left:6px">${kindLabel(e.kind)}</span>
          <p style="font-size:12px;color:var(--ink-mute);line-height:1.6;margin-top:4px">${esc(e.description)}</p>
        </span>
      </label>`).join('')}
  </div>
  <button class="btn btn-primary btn-sm" id="nte-add" style="margin-top:10px;width:100%">
    ${ICO.plus}加入世界观</button>`;

  $('#nte-add', sec).onclick = async () => {
    if (!miscCandidateMatches(novelId)) return false;
    const picked = $$('[data-pe]', sec).filter(c => c.checked).map(c => +c.dataset.pe);
    for (const i of picked) {
      const e = fresh[i];
      await dbAdd('entities', {
        novelId, kind: e.kind, name: e.name,
        description: e.description, aiMade: true, createdAt: now()
      });
    }
    await touchNovel(novelId);
    await loadNovelData();
    sec.remove();
    toast(`已加入 ${picked.length} 条设定`, 'ok');
  };
}

/* ============================================================
   提示词库
   变量：{选区} {正文} {上下文} {字数} {数量} {题材} {设定} {作品名}
   ============================================================ */

const PROMPT_VARS = [
  ['{选区}', '当前选中的文字'],
  ['{正文}', '当前章节全文'],
  ['{上下文}', '当前章节末尾约 1200 字'],
  ['{设定}', '世界观设定摘要'],
  ['{作品名}', '当前作品名'],
  ['{题材}', '作品题材'],
  ['{字数}', '目标字数'],
  ['{数量}', '生成条目数']
];

const PROMPT_CATS = ['全部', '写作', '文风', '题材', '设定', '结构', '审查', '其他'];

let _promptCat = '全部';
let _promptQuery = '';

VIEWS.prompts = {
  title: '提示词',

  render() {
    const box = $('#view-prompts');

    const q = _promptQuery.trim().toLowerCase();
    let list = S.prompts.slice();
    if (_promptCat !== '全部') list = list.filter(p => (p.category || '其他') === _promptCat);
    if (q) list = list.filter(p =>
      (p.name || '').toLowerCase().includes(q) ||
      (p.body || '').toLowerCase().includes(q));
    list.sort((a, b) => (a.builtin === b.builtin ? (a.name || '').localeCompare(b.name || '', 'zh') : (a.builtin ? -1 : 1)));

    box.innerHTML = `
    <div class="split with-aside">
      <div style="overflow-y:auto;min-height:0">
        <div class="wrap">
          <div class="vhead">
            <h1>${ICO.text}提示词库</h1>
            <p>把反复要用的指令沉淀下来。模板中的 <code style="font-family:ui-monospace,monospace;font-size:12px;background:var(--paper-sunk);padding:1px 5px;border-radius:4px">{变量}</code> 会在使用时自动填入当前作品的信息。</p>
          </div>

          <div class="ai-block" style="margin-bottom:22px">
            <div class="ai-block-head">
              ${ICO.spark}
              <span>AI 写提示词</span>
              <span class="spacer"></span>
              <span style="font-size:12px;color:var(--ink-mute)">描述你的需求，AI 生成规范模板</span>
            </div>
            <div class="chips">
              <button class="chip" data-pm-gen="写作">${ICO.spark}生成写作类模板</button>
              <button class="chip" data-pm-gen="设定">${ICO.spark}生成设定类模板</button>
              <button class="chip" data-pm-gen="审查">${ICO.spark}生成审查类模板</button>
            </div>
          </div>

          <div class="filters">
            <div class="search">
              ${ICO.search}
              <input class="input" id="pm-q" placeholder="搜索提示词" value="${esc(_promptQuery)}">
            </div>
            <div class="seg" id="pm-cats">
              ${PROMPT_CATS.map(c => `<button class="${_promptCat === c ? 'on' : ''}" data-c="${c}">${c}</button>`).join('')}
            </div>
            <span class="spacer" style="flex:1"></span>
            <button class="btn" id="pm-add">${ICO.plus}新建模板</button>
          </div>

          ${list.length ? `<div class="tpl-list">
            ${list.map(p => `
              <div class="card tpl-card">
                <div class="tpl-head">
                  <div class="tpl-name">
                    <b>${esc(p.name)}</b>
                    <span class="tpl-tags">
                      <span class="tag tag-line">${esc(p.category || '其他')}</span>
                      ${p.builtin ? '<span class="tag tag-jade">内置</span>' : ''}
                    </span>
                  </div>
                  <div class="tpl-acts">
                    <button class="btn btn-sm btn-ai" data-pm-run="${p.id}">${ICO.spark}运行</button>
                    <button class="btn btn-sm" data-pm-edit="${p.id}">编辑</button>
                    <button class="btn btn-sm btn-ghost" data-pm-del="${p.id}">删</button>
                  </div>
                </div>
                <pre class="tpl-body">${hlVars(p.body)}</pre>
              </div>`).join('')}
          </div>` : emptyBox(ICO.text,
              S.prompts.length ? '没有匹配的模板' : '还没有提示词',
              S.prompts.length ? '换个分类或关键词。' : '可以让 AI 先写几版，再按自己的习惯修改。',
              `<button class="btn btn-ai" id="pm-seed">${ICO.spark}让 AI 起草一批</button>`)}
        </div>
      </div>

      ${aiPanel({
        title: '提示词参谋',
        actions: [
          { label: '优化现有模板', act: 'prompt-improve' },
          { label: '生成人物模板', act: 'prompt-character' },
          { label: '生成审查模板', act: 'prompt-review' }
        ],
        footer: `<div class="sec-head"><span class="sec-title">可用变量</span></div>
          <div class="card" style="padding:13px">
            ${PROMPT_VARS.map(([v, d]) => `
              <div style="display:flex;gap:9px;align-items:baseline;padding:5px 0;font-size:12.5px">
                <code style="font-family:ui-monospace,monospace;color:var(--gild);flex:0 0 auto">${v}</code>
                <span style="color:var(--ink-mute);line-height:1.5">${d}</span>
              </div>`).join('')}
          </div>
          <div class="hr"></div>
          <div class="sec-head"><span class="sec-title">模板统计</span></div>
          <div class="card" style="padding:13px;font-size:12.5px;line-height:2;color:var(--ink-mute)">
            <div>总数 · <span style="color:var(--ink)">${S.prompts.length}</span></div>
            <div>自定义 · <span style="color:var(--ink)">${S.prompts.filter(p => !p.builtin).length}</span></div>
          </div>`
      })}
    </div>`;

    bindPrompts();
  }
};

function bindPrompts() {
  const q = $('#pm-q');
  if (q) q.oninput = debounce(() => { _promptQuery = q.value; renderView('prompts'); }, 220);

  $$('#pm-cats button').forEach(b => b.onclick = () => {
    _promptCat = b.dataset.c;
    renderView('prompts');
  });

  $('#pm-add').onclick = () => promptDialog();

  const seed = $('#pm-seed');
  if (seed) seed.onclick = () => aiDraftPrompts('写作');

  $$('[data-pm-gen]').forEach(b => b.onclick = () => aiDraftPrompts(b.dataset.pmGen));

  $$('[data-pm-run]').forEach(b => b.onclick = () => {
    const p = S.prompts.find(x => x.id === +b.dataset.pmRun);
    if (p) runPrompt(p);
  });

  $$('[data-pm-edit]').forEach(b => b.onclick = () => {
    const p = S.prompts.find(x => x.id === +b.dataset.pmEdit);
    if (p) promptDialog(p);
  });

  $$('[data-pm-del]').forEach(b => b.onclick = () => {
    const p = S.prompts.find(x => x.id === +b.dataset.pmDel);
    if (!p) return;
    confirmDialog('删除模板', `确定删除「${esc(p.name)}」？`, async () => {
      await dbDel('prompts', p.id);
      await loadPrompts();
      renderView('prompts');
      toast('已删除', 'ok');
    });
  });
}

/* ---------- 变量填充 ---------- */
function fillPrompt(body) {
  const ch = S.chapter;
  const content = ch ? (ch.content || '') : '';
  const sel = typeof _selCtx !== 'undefined' && _selCtx ? _selCtx.text : '';
  const formalEntities = typeof confirmedEntities === 'function'
    ? confirmedEntities(S.entities)
    : (Array.isArray(S.entities) ? S.entities.filter(e => e && e.status !== 'candidate' && e.status !== 'rejected' && e.authority !== 'candidate_reference' && e.authority !== 'ai_unverified' && !(e.origin === 'ai_extracted' && e.authority !== 'user_confirmed' && e.status !== 'confirmed')) : []);
  return body
    .replace(/\{选区\}/g, sel)
    .replace(/\{正文\}/g, content)
    .replace(/\{上下文\}/g, content.slice(-1200))
    .replace(/\{设定\}/g, formalEntities.slice(0, 12).map(e => `${e.name}（${kindLabel(e.kind)}）：${e.description || ''}`).join('\n') || '（暂无）')
    .replace(/\{作品名\}/g, S.novel ? S.novel.title : '')
    .replace(/\{题材\}/g, S.novel ? (S.novel.genre || '') : '')
    .replace(/\{字数\}/g, '500')
    .replace(/\{数量\}/g, '4');
}

/* ---------- 运行模板 ---------- */
async function runPrompt(p) {
  if (!S.novel) {
    await quickStartNovel();
    await refreshNovelSwitch();
  }
  const panel = aiPanelBody('prompts');
  const novelId = S.novel.id, chapterId = S.chapter?.id;
  const filled = fillPrompt(p.body);

  const sec = document.createElement('div');
  sec.innerHTML = `<div class="sec-head"><span class="sec-title">${esc(p.name)}</span>
    <button class="btn btn-sm btn-ghost" data-clr>清除</button></div>
    <div class="card" style="padding:11px;margin-bottom:10px;font-size:12px;line-height:1.7;
                             color:var(--ink-mute);max-height:130px;overflow:auto;white-space:pre-wrap">${esc(filled)}</div>
    <div id="pmr-out"></div>`;
  if (panel) { panel.prepend(sec); panel.scrollTop = 0; }
  else { $('#view-prompts .wrap').prepend(sec); }
  sec.querySelector('[data-clr]').onclick = () => sec.remove();

  const out = $('#pmr-out', sec);
  await runAI({
    container: out,
    intent: 'prompt-run',
    ctx: { prompt: filled, content: S.chapter ? S.chapter.content : '', selection: filled },
    label: '正在运行「' + p.name + '」',
    onDone: (text) => {
      out.innerHTML = candsHtml([{ text, label: '输出' }], { idPrefix: 'pmr' });
      bindCand(out, (t) => {
        if (!miscCandidateMatches(novelId, chapterId)) return false;
        if (chapterId != null && S.chapter && $('#w-body')) {
          const body = $('#w-body');
          body.value = (S.chapter.content || '') + (S.chapter.content ? '\n\n' : '') + t;
          S.chapter.content = body.value;
          S.chapter.aiTouched = true;
          $('#w-count').textContent = wordCount(S.chapter.content) + ' 字';
          markDirty();
          scheduleSave(S.chapter,'content','aiTouched');
          toast('已写入正文', 'ok');
        } else {
          copyText(t);
        }
      });
    }
  });
}

/* ---------- 新建 / 编辑模板 ---------- */
function promptDialog(p) {
  const isEdit = !!p;
  let cat = p ? (p.category || '写作') : '写作';

  openDialog({
    title: isEdit ? '编辑模板' : '新建模板',
    okText: isEdit ? '保存' : '创建',
    wide: true,
    body: `
      <div class="field">
        <label class="label">名称 <span class="req">*</span></label>
        <input class="input" id="pm-name" value="${esc(p?.name || '')}" placeholder="例：冷开场写法">
      </div>
      <div class="field">
        <label class="label">分类</label>
        <div class="seg" id="pm-dlg-cats" style="width:100%;flex-wrap:wrap">
          ${PROMPT_CATS.filter(c => c !== '全部').map(c =>
            `<button class="${c === cat ? 'on' : ''}" data-c="${c}" style="flex:1">${c}</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <label class="label">模板内容 <span class="req">*</span></label>
        <textarea class="textarea" id="pm-body" rows="8"
          style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px;line-height:1.75"
          placeholder="基于以下上下文，续写约 {字数} 字。&#10;&#10;上下文：&#10;{上下文}">${esc(p?.body || '')}</textarea>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">
        ${PROMPT_VARS.map(([v]) => `<button class="chip" data-ins="${esc(v)}" style="height:24px;font-size:11.5px">${v}</button>`).join('')}
      </div>
      <button class="btn btn-ai" id="pm-ai-draft" style="margin-top:10px">${ICO.spark}让 AI 起草内容</button>`,
    onOk: async () => {
      const name = dv('#pm-name');
      const body = dv('#pm-body');
      if (!name || !body) { toast('名称与内容都要填写', 'err'); return false; }

      if (isEdit) {
        p.name = name; p.body = body; p.category = cat;
        await dbPut('prompts', p);
        toast('已保存', 'ok');
      } else {
        await dbAdd('prompts', {
          name, body, category: cat,
          builtin: false, createdAt: now()
        });
        toast('模板已创建', 'ok');
      }
      await loadPrompts();
      renderView('prompts');
    }
  });

  $$('#pm-dlg-cats button').forEach(b => b.onclick = () => {
    cat = b.dataset.c;
    $$('#pm-dlg-cats button').forEach(x => x.classList.toggle('on', x === b));
  });

  $$('[data-ins]', $('#dialog')).forEach(b => b.onclick = () => {
    const ta = $('#pm-body');
    const s = ta.selectionStart;
    ta.setRangeText(b.dataset.ins, s, ta.selectionEnd, 'end');
    ta.focus();
  });

  $('#pm-ai-draft').onclick = () => {
    const n = dv('#pm-name') || '通用';
    $('#pm-body').value = genPromptBody(cat, n);
  };
}

/* ---------- AI 起草模板 ---------- */
function aiDraftPrompts(cat) {
  const names = {
    写作: ['冷开场写法', '对话节奏控制', '场景切换过渡', '伏笔埋设'],
    设定: ['势力关系梳理', '人物欲望与弱点', '力量体系边界', '地理与气候'],
    审查: ['时间线核对', '人物口吻一致性', '设定越界检查', '节奏体检']
  }[cat] || ['自定义模板'];

  openDialog({
    title: `AI 起草 · ${cat}类模板`,
    okText: '全部加入',
    body: `<p style="font-size:13px;color:var(--ink-soft);line-height:1.75;margin-bottom:14px">
        AI 已为你准备 ${names.length} 个${cat}类模板，可全部加入后再逐个调整。</p>
      <div style="display:grid;gap:9px">
        ${names.map((n, i) => `
          <label class="card" style="padding:12px;display:flex;gap:10px;align-items:flex-start;cursor:pointer">
            <input type="checkbox" checked data-dp="${i}" style="margin-top:3px">
            <span style="flex:1;min-width:0">
              <b style="font-size:13px">${esc(n)}</b>
              <pre style="font-family:ui-monospace,monospace;font-size:11.5px;line-height:1.65;color:var(--ink-mute);
                          white-space:pre-wrap;margin:5px 0 0">${esc(genPromptBody(cat, n))}</pre>
            </span>
          </label>`).join('')}
      </div>`,
    onOk: async () => {
      const picked = $$('[data-dp]').filter(c => c.checked).map(c => +c.dataset.dp);
      for (const i of picked) {
        const n = names[i];
        const dup = S.prompts.some(p => p.name === n);
        await dbAdd('prompts', {
          name: dup ? n + ' 副本' : n,
          body: genPromptBody(cat, n),
          category: cat, builtin: false, createdAt: now()
        });
      }
      await loadPrompts();
      renderView('prompts');
      toast(`已加入 ${picked.length} 个模板`, 'ok');
    }
  });
}

/* ============================================================
   AI 审校
   ============================================================ */

let _reviewIssues = [];
let _reviewScope = 'chapter';
let _reviewDone = false;
const _reviewRemoteReports = new Map();
const _qualityReports = new Map();
function reviewResultHtml() {
  const quality=_qualityReports.get(S.novel?.id);
  if(quality)return qualityReviewHtml(quality);
  const text = _reviewRemoteReports.get(S.novel?.id);
  return text ? `<div class="sec-head"><span class="sec-title">AI 审校报告</span></div><div class="card" style="white-space:pre-wrap;line-height:1.85">${esc(text)}</div>` : renderIssues(_reviewIssues);
}

VIEWS.review = {
  title: 'AI 审校',

  render() {
    const box = $('#view-review');

    if (!S.novel) {
      box.innerHTML = `<div class="wrap wrap-narrow">
        ${emptyBox(ICO.check, '先选择一部作品', '审校需要正文与设定作为比对对象。',
          `<button class="btn btn-primary" id="rv-new">${ICO.plus}新建作品</button>`)}
      </div>`;
      $('#rv-new').onclick = () => novelDialog();
      return;
    }

    const scopeText = _reviewScope === 'chapter'
      ? (S.chapter ? S.chapter.content || '' : '')
      : S.chapters.map(c => c.content || '').join('\n\n');

    box.innerHTML = `
    <div class="split with-aside">
      <div style="overflow-y:auto;min-height:0">
        <div class="wrap">
          <div class="vhead">
            <h1>${ICO.check}AI 审校</h1>
            <p>对照世界观设定检查正文。AI 会逐条列出可疑之处，并给出修改方向。</p>
          </div>

          <div class="ai-block" style="margin-bottom:22px">
            <div class="ai-block-head">
              ${ICO.spark}
              <span>开始审校</span>
              <span class="spacer"></span>
              <div class="seg" id="rv-scope">
                <button class="${_reviewScope === 'chapter' ? 'on' : ''}" data-s="chapter">当前章</button>
                <button class="${_reviewScope === 'book' ? 'on' : ''}" data-s="book">全书</button>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <button class="btn btn-ai" id="rv-run">${ICO.spark}运行审校</button>
              <span style="font-size:12px;color:var(--ink-mute)">
                比对 ${S.entities.length} 条设定 · ${fmtNum(wordCount(scopeText))} 字正文</span>
            </div>
          </div>

          <div id="rv-body">
            ${(_qualityReports.has(S.novel.id) || _reviewDone || _reviewRemoteReports.has(S.novel.id)) ? reviewResultHtml()
              : emptyBox(ICO.search, '尚未审校',
                  '运行一次审校，AI 会检查人名一致性、设定越界、时间线与节奏问题。')}
          </div>
        </div>
      </div>

      ${aiPanel({
        title: '审校参谋',
        actions: [
          { label: '只查人物一致性', act: 'review-char' },
          { label: '只查设定越界', act: 'review-rule' },
          { label: '检查章节节奏', act: 'review-pace' },
          { label: '全书体检', act: 'review' }
        ],
        footer: `<div class="sec-head"><span class="sec-title">审校维度</span></div>
          <div class="card" style="padding:13px;font-size:12.5px;line-height:1.95;color:var(--ink-mute)">
            <div>· 人名与称谓是否统一</div>
            <div>· 是否违反已声明的规则</div>
            <div>· 时间与地点是否自洽</div>
            <div>· 段落节奏与信息密度</div>
            <div>· 与设定条目冲突的情节</div>
          </div>
          <div class="hr"></div>
          <div class="sec-head"><span class="sec-title">最近结果</span></div>
          <div class="ai-hint">${ICO.info}<span>${(_qualityReports.has(S.novel.id)||_reviewRemoteReports.has(S.novel.id)) ? '本作品已有 AI 审校报告，可在左侧查看。' : _reviewDone
            ? `上次审校发现 ${_reviewIssues.filter(i => i.level === 'warn').length} 处需注意、${_reviewIssues.filter(i => i.level !== 'warn').length} 处提示。`
            : '还没有审校记录。'}</span></div>`
      })}
    </div>`;

    bindReview();
  }
};

function bindReview() {
  $$('#rv-scope button').forEach(b => b.onclick = () => {
    _reviewScope = b.dataset.s;
    renderView('review');
  });

  $('#rv-run').onclick = () => runReview().catch(e=>toast(e.message,'err'));
  bindQualityReview();
  // Reports are book-owned drafts; a reload must not erase the visible audit.
  const owner=S.novel?.id;
  if(owner&&!_qualityReports.has(owner)&&typeof dbBy==='function')dbBy('drafts','novelId',owner).then(rows=>{
    if(_qualityReports.has(owner))return;
    const latest=new Map();for(const row of rows.filter(r=>r.intent==='quality-report').sort((a,b)=>(b.createdAt||0)-(a.createdAt||0))){const report=row.payload,key=(report?.scope||'chapter')+':'+report?.chapterId;if(report?.chapterId&&!latest.has(key))latest.set(key,report);}
    if(latest.size){_qualityReports.set(owner,[...latest.values()]);if(S.novel?.id===owner&&S.view==='review'){const b=$('#rv-body');if(b)b.innerHTML=qualityReviewHtml([...latest.values()]);bindQualityReview();}}
  }).catch(()=>{});
}

function renderIssues(issues) {
  if (!issues.length) {
    return `<div class="ai-hint">${ICO.check}<span>未发现明显问题。继续积累内容后再检查会更准确。</span></div>`;
  }
  const warn = issues.filter(i => i.level === 'warn').length;
  return `<div class="sec-head">
      <span class="sec-title">审校结果 · ${issues.length} 条</span>
      <span style="font-size:12px;color:var(--ink-mute)">${warn} 条需注意</span>
    </div>
    <div style="display:grid;gap:10px">
      ${issues.map((i, idx) => `
        <div class="issue ${i.level === 'warn' ? 'warn' : 'info'}">
          <div class="issue-ico">${i.level === 'warn' ? ICO.warn : ICO.info}</div>
          <div class="issue-body">
            <b>${esc(i.title)}</b>
            <p>${esc(i.desc)}</p>
            <div style="margin-top:9px;display:flex;gap:6px">
              <button class="btn btn-sm btn-ai" data-rv-fix="${idx}">${ICO.spark}让 AI 处理</button>
              <button class="btn btn-sm btn-ghost" data-rv-ignore="${idx}">忽略</button>
            </div>
          </div>
        </div>`).join('')}
    </div>`;
}

async function runReview(kind,opts={}) {
  if (!S.novel) return;
  if(typeof reviewChapterQuality==='function')return runQualityReview(kind,opts);
  const novelId = S.novel.id, remote = AI.cfg.provider === 'openai-compatible';
  const entities = S.entities.map(e => ({...e}));
  const content = _reviewScope === 'chapter'
    ? (S.chapter ? S.chapter.content || '' : '')
    : S.chapters.map(c => c.content || '').join('\n\n');

  if (wordCount(content) < 30) {
    toast('正文太短，审校结果参考价值有限', 'err');
  }

  const body = $('#rv-body');
  const panel = $('#view-review #ai-panel-body');
  const host = panel || body;

  const sec = document.createElement('div');
  sec.innerHTML = `<div class="sec-head"><span class="sec-title">审校报告</span>
    <button class="btn btn-sm btn-ghost" data-clr>清除</button></div><div id="rv-stream"></div>`;
  if (panel) { panel.prepend(sec); panel.scrollTop = 0; }
  else body.prepend(sec);
  sec.querySelector('[data-clr]').onclick = () => sec.remove();

  await runAI({
    container: $('#rv-stream', sec),
    intent: 'review',
    ctx: { content, focus: ({'review-char':'人物一致性','review-rule':'设定与规则越界','review-pace':'章节节奏与信息密度'})[kind] || '' },
    label: '正在审校',
    onDone: (text) => {
      sec.remove();
      if (remote) {
        _reviewRemoteReports.set(novelId, text);
        if (S.novel?.id !== novelId || S.view !== 'review') { toast('审校报告已保留，返回原作品审校页可查看。','ok'); return; }
        body.innerHTML = reviewResultHtml();
        toast('AI 审校报告已生成。','ok');
        return;
      }
      if (S.novel?.id !== novelId || S.view !== 'review') return;
      _reviewRemoteReports.delete(novelId);
      _reviewIssues = genReview({ content, entities });
      if (typeof auditWorldLedgerConsistency === 'function') {
        _reviewIssues = [...auditWorldLedgerConsistency(S.novel, S.entities, S.chapters), ..._reviewIssues];
      }
      if (kind === 'review-char') _reviewIssues = _reviewIssues.filter(i => /人物|名字|称谓|口吻|角色/.test(i.title + i.desc));
      if (kind === 'review-rule') _reviewIssues = _reviewIssues.filter(i => /规则|设定|越界|体系|物品|地图/.test(i.title + i.desc));
      if (kind === 'review-pace') _reviewIssues = _reviewIssues.filter(i => /节奏|段落|信息|篇幅/.test(i.title + i.desc));
      _reviewDone = true;
      body.innerHTML = renderIssues(_reviewIssues);
      bindIssueFixes();
      toast(`审校完成，共 ${_reviewIssues.length} 条`, 'ok');
    }
  });
}

function bindIssueFixes() {
  $$('[data-rv-fix]').forEach(b => b.onclick = () => {
    const i = _reviewIssues[+b.dataset.rvFix];
    if (i) aiFixIssue(i);
  });
  $$('[data-rv-ignore]').forEach(b => b.onclick = () => {
    const el = b.closest('.issue');
    if (el) { el.style.opacity = '.4'; b.disabled = true; }
  });
}

/* 让 AI 处理某条问题 */
async function aiFixIssue(issue) {
  if(typeof createQualityRevisionCandidates==='function'&&issue.originalSnippet){
    const novelId=issue.novelId;
    if(S.novel?.id!==novelId){toast('请返回来源作品审核修订。','warn');return;}
    try{const result=await createQualityRevisionCandidates(novelId,[issue]);
      if(!result.items.length){toast('原文已变化或没有可应用的局部建议，请重新审校。','warn');return;}
      if(S.novel?.id===novelId&&typeof openBatchReview==='function')await openBatchReview(novelId,result.batchId);
      else toast('局部修订已存草稿箱，原文未修改。','ok');
    }catch(e){toast(e.message,'err');}return;
  }
  const panel = aiPanelBody('review');
  if (!panel || !S.novel) return;
  const novelId = S.novel.id, chapterId = S.chapter?.id;
  const sec = document.createElement('div');
  sec.innerHTML = `<div class="sec-head"><span class="sec-title">处理 · ${esc(issue.title)}</span>
    <button class="btn btn-sm btn-ghost" data-clr>清除</button></div>
    <div class="card" style="padding:11px;margin-bottom:10px;font-size:12.5px;line-height:1.7;color:var(--ink-mute)">
      ${esc(issue.desc)}</div>
    <div id="rvf-out"></div>`;
  if (panel) { panel.prepend(sec); panel.scrollTop = 0; }
  sec.querySelector('[data-clr]').onclick = () => sec.remove();

  const out = $('#rvf-out', sec);
  await runAI({
    container: out,
    intent: 'polish',
    ctx: {
      selection: (S.chapter ? S.chapter.content : '').slice(-1500),
      content: S.chapter ? S.chapter.content : '',
      issue: issue.title + '：' + issue.desc
    },
    label: '正在给出修改方案',
    onDone: (text) => {
      out.innerHTML = candsHtml([{ text, label: '修改方案' }], { idPrefix: 'rvf' });
      bindCand(out, (t) => {
        if (!miscCandidateMatches(novelId, chapterId)) return false;
        // Legacy unanchored advice is reference text, never a body append.
        copyText(t);
        toast('建议已复制；没有逐字原文定位，不会写入正文。','ok');
      });
    }
  });
}

function qualityReviewHtml(reports){
  const issues=reports.flatMap(r=>r.issues||[]),failures=reports.filter(r=>r.error);
  return `<div class="sec-head"><span class="sec-title">质量审校 · ${issues.length} 条</span><span class="tag tag-line">机器评估</span></div>
    <div class="ai-hint">${ICO.info}<span>机器未报问题不等于文学质量通过。所有修订先进入候选，正式正文不会自动改变。</span></div>
    ${issues.filter(i=>i.originalSnippet&&typeof i.suggestedPatch==='string').length>1?'<button class="btn btn-sm btn-ai" data-quality-batch>集中审核全部修订建议</button>':''}
    ${reports.map(r=>{const current=S.chapters.find(ch=>ch.id===r.chapterId),stale=r.stale||(current&&r.baseContentHash&&contentFingerprint(current.content)!==r.baseContentHash);return `<div class="card" style="padding:12px;margin-bottom:10px"><b>${esc(r.chapterTitle||'章节')}</b> · ${r.scope==='localized'?'局部复检':'全章审校'} · ${r.error?esc(r.error):`${esc(r.preflight?.wordCount??0)} 字 · 篇幅 ${esc(({pass:'通过',warning:'警告',fail:'未达标','not-set':'未设目标'})[r.preflight?.length?.status]||'未检查')} · 语义审校 ${esc(r.modelStatus==='completed'?'完成':r.modelStatus==='not-run'?'未运行':r.modelStatus==='invalid-json'?'模型返回格式无效，已保留本地检查':'有待核实的判断')}${stale?' · 原文已变，报告过期':''}`}</div>`;}).join('')}
    ${issues.map((i,n)=>`<div class="issue ${['blocker','major'].includes(i.severity)?'warn':'info'}"><div class="issue-body"><b>${esc(i.chapterTitle||'')} · ${esc(({semantic:'语义',causality:'因果',canon:'设定',pov:'视角',literary:'文学表现',structure:'结构与节奏',style:'风格'})[i.category]||i.category)} · ${esc(({blocker:'严重',major:'主要',minor:'局部',style:'风格建议'})[i.severity]||i.severity)}</b><p>${esc(i.reason)} · 置信度 ${Math.round((i.confidence||0)*100)}%</p>${i.originalSnippet?`<blockquote style="white-space:pre-wrap">${esc(i.originalSnippet)}</blockquote><span class="muted small">原文位置 [${esc(i.start)}, ${esc(i.end)})</span>`:''}${typeof i.suggestedPatch==='string'?`<p>局部建议：${esc(i.suggestedPatch)}</p><button class="btn btn-sm btn-ai" data-quality-fix="${n}">生成修订候选</button>`:''}</div></div>`).join('')}
    ${failures.length?'<p class="muted">部分章节审校失败，不能认定全书已通过。</p>':''}`;
}
function rememberQualityReports(novelId,reports){
 const key=r=>(r.scope||'chapter')+':'+r.chapterId;
 const combined=new Map((_qualityReports.get(novelId)||[]).map(r=>[key(r),r]));
 for(const r of reports)combined.set(key(r),r);
 _qualityReports.set(novelId,[...combined.values()]);
 return _qualityReports.get(novelId);
}
function bindQualityReview(){
 const reports=_qualityReports.get(S.novel?.id)||[],issues=reports.flatMap(r=>r.issues||[]);
 $$('[data-quality-fix]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await aiFixIssue(issues[Number(b.dataset.qualityFix)]);}finally{b.disabled=false;}});
 const batch=$('[data-quality-batch]');if(batch)batch.onclick=async()=>{const novelId=S.novel?.id;batch.disabled=true;try{const r=await createQualityRevisionCandidates(novelId,issues);if(!r.items.length){toast('没有可采纳候选；原文变动时请重新审校。','warn');return;}if(r.conflicts.length)toast(`${r.conflicts.length} 条原文已变化，已排除过期建议。`,'warn');if(S.novel?.id===novelId&&typeof openBatchReview==='function')await openBatchReview(novelId,r.batchId);}catch(e){toast(e.message,'err');}finally{batch.disabled=false;}};
}
async function runQualityReview(kind,opts={}){
 const novelId=S.novel.id,chapterId=opts.chapterId??S.chapter?.id,scope=opts.scope||_reviewScope;
 if(typeof flushEditor==='function')await flushEditor();
 if(S.novel?.id!==novelId)return;
 const chapters=scope==='chapter'?(chapterId?[{id:chapterId,title:S.chapters.find(ch=>ch.id===chapterId)?.title}]:[]):(await dbBy('chapters','novelId',novelId)).sort((a,b)=>(a.orderNum||0)-(b.orderNum||0));
 if(!chapters.length){toast('请先选择有正文的章节。','warn');return;}
 const button=$('#rv-run'),ctrl=new AbortController(),oldText=button?.textContent;
 const abort=()=>ctrl.abort();opts.signal?.addEventListener('abort',abort,{once:true});if(opts.signal?.aborted)ctrl.abort();
 if(button){button.textContent='停止审校';button.onclick=abort;}
 const reports=[];const focus=[({'review-char':'人物与视角认知边界','review-rule':'正式设定与时序一致性','review-pace':'结构与节奏'})[kind],opts.focus].filter(Boolean).join('；');
 try{for(const ch of chapters){if(ctrl.signal.aborted)break;try{reports.push(await reviewChapterQuality(novelId,ch.id,{...opts,signal:ctrl.signal,focus}));}catch(e){reports.push({novelId,chapterId:ch.id,chapterTitle:ch.title,error:e.message,issues:[]});}if(S.novel?.id!==novelId)break;}
  const combined=rememberQualityReports(novelId,reports);
  if(S.novel?.id===novelId&&S.view==='review'){const body=$('#rv-body');if(body)body.innerHTML=qualityReviewHtml(combined);bindQualityReview();}
 }finally{opts.signal?.removeEventListener('abort',abort);if(button){button.disabled=false;button.textContent=oldText;button.onclick=()=>runReview().catch(e=>toast(e.message,'err'));}}
 return {novelId,reports};
}

/* ============================================================
   设置
   ============================================================ */

const PROVIDERS = [
  { k: 'local', label: '本地生成器', desc: '完全离线运行，无需任何配置。适合先跑通流程、离线写作。' },
  { k: 'openai-compatible', label: '兼容 OpenAI 的接口', desc: '任何提供 /chat/completions 的服务都可以接入，包括本地推理服务。' }
];

/* 常用服务商预设：点一下就把地址和模型名填好，不用手打 */
const AI_PRESETS = [
  { k: 'ollama',   label: 'Ollama（本机）',   endpoint: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:7b',                       key: '', note: '本地跑，免费，需先装好 Ollama' },
  { k: 'lmstudio', label: 'LM Studio',        endpoint: 'http://127.0.0.1:1234/v1',  model: 'local-model',                      key: '', note: '本地跑，图形界面加载模型' },
  { k: 'deepseek', label: 'DeepSeek',         endpoint: 'https://api.deepseek.com', model: 'deepseek-flash',                  key: '', note: '需自备 DeepSeek Key；可改为 deepseek-v4-pro，模型名按官方文档填写' },
  { k: 'deepseek-pro', label: 'DeepSeek Pro', endpoint: 'https://api.deepseek.com', model: 'deepseek-v4-pro',                key: '', note: 'DeepSeek Pro；如使用第三方代理，以代理实际提供的模型名为准' },
  { k: 'qwen',     label: '通义千问',          endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus', key: '', note: '阿里云，长文本处理强' },
  { k: 'silicon',  label: '硅基流动',          endpoint: 'https://api.siliconflow.cn/v1', model: 'Qwen/Qwen2.5-7B-Instruct',    key: '', note: '聚合多家开源模型，有免费额度' },
  { k: 'zhipu',    label: '智谱 GLM',          endpoint: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash',             key: '', note: 'glm-4-flash 有免费档' },
  { k: 'kimi',     label: '月之暗面 Kimi',      endpoint: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k',                 key: '', note: '超长上下文，适合整本导入' },
  { k: 'openai',   label: 'OpenAI',           endpoint: 'https://api.openai.com/v1', model: 'gpt-4o-mini',                      key: '', note: '需能访问其服务' }
];

/* 探测本机是否跑着 Ollama / LM Studio —— 让"本地模型"两步就能用上 */
async function detectLocalAI() {
  const candidates = AI_PRESETS.filter(p => p.k === 'ollama' || p.k === 'lmstudio');
  const hits = [];
  for (const p of candidates) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1600);
      const base = p.endpoint.replace(/\/v1$/, '');
      const r = await fetch(base + '/v1/models', { signal: ctrl.signal });
      clearTimeout(timer);
      if (r.ok) hits.push(p);
    } catch (e) { /* 没装或没启动，正常 */ }
  }
  return hits;
}

function aiSwitchDialog() {
  if (AI.busy || (typeof AGENT!=='undefined'&&AGENT.busy)) { toast('请等当前任务完成或停止后再换模型。','warn'); return; }
  const saved=aiConnectionList();
  openDialog({
    title:'切换模型',okText:'使用这个模型',
    body:`<p class="small muted">用于接下来的对话和新任务。单独指定的任务模型优先，继续暂停的任务时请选回原接口。</p>
      <div class="field"><label class="label" for="mc-connection">模型连接</label><select class="select" id="mc-connection">
        ${saved.map((c,index)=>`<option value="${index}" data-i18n-skip>${esc(c.model)} · ${esc(aiEndpointOrigin(c.endpoint).replace(/^https?:\/\//,''))}</option>`).join('')}
        <option value="new">新增兼容接口</option><option value="local" ${AI.cfg.provider==='local'?'selected':''}>本地生成器</option>
      </select></div>
      <div id="mc-fields">
        <div class="field" id="mc-preset-field"><label class="label" for="mc-preset">从预设填写</label><select class="select" id="mc-preset"><option value="">手动填写</option>${AI_PRESETS.map(p=>`<option value="${p.k}" data-i18n-skip>${esc(p.label)}</option>`).join('')}</select></div>
        <div class="field"><label class="label" for="mc-endpoint">接口地址</label><input class="input" id="mc-endpoint" autocomplete="off" placeholder="https://your-provider.example/v1"></div>
        <div class="field"><label class="label" for="mc-key">API Key</label><input class="input" type="password" id="mc-key" autocomplete="off"></div>
        <div class="field"><label class="label" for="mc-model">模型名</label><div class="row"><input class="input" id="mc-model" list="mc-models" autocomplete="off"><button class="btn" id="mc-fetch" type="button">获取模型</button></div><datalist id="mc-models"></datalist></div>
      </div>`,
    onOk:async()=>{
      if(typeof AGENT!=='undefined'&&AGENT.busy)throw new Error('请等当前任务完成或停止后再换模型。');
      const choice=dv('#mc-connection'), prior=saved[Number(choice)];
      const next=choice==='local'?{provider:'local'}:{provider:'openai-compatible',endpoint:dv('#mc-endpoint'),model:dv('#mc-model'),apiKey:dv('#mc-key'),temperature:prior?.temperature??AI.cfg.temperature};
      if(next.provider!=='local'&&!aiEndpointOrigin(next.endpoint))throw new Error('请填写有效的接口地址。');
      if(S.view==='generation')await flowSaveForm();
      await aiUseConnection(next);
      if(S.view==='generation')renderView('generation');
      toast('已切换模型','ok');
    }
  });
  const select=$('#mc-connection'), endpoint=$('#mc-endpoint'), key=$('#mc-key'), model=$('#mc-model'), list=$('#mc-models');
  let origin='';
  const fill=(cfg={})=>{
    endpoint.value=cfg.endpoint||'';key.value=cfg.apiKey||'';model.value=cfg.model||'';
    origin=aiEndpointOrigin(endpoint.value);list.replaceChildren();
  };
  select.onchange=()=>{
    $('#mc-fields').hidden=select.value==='local';
    $('#mc-preset-field').hidden=select.value!=='new';
    $('#mc-preset').value='';
    fill(saved[Number(select.value)]);
  };
  endpoint.oninput=()=>{
    const next=aiEndpointOrigin(endpoint.value);
    if(next!==origin){key.value='';origin=next;list.replaceChildren();}
  };
  $('#mc-preset').onchange=e=>fill(AI_PRESETS.find(p=>p.k===e.target.value));
  $('#mc-fetch').onclick=async e=>{
    const button=e.currentTarget, url=endpoint.value.trim(), secret=key.value.trim();
    button.disabled=true;
    try{
      const models=await aiFetchModels(url,secret);
      if(endpoint.value.trim()!==url||key.value.trim()!==secret||!button.isConnected)return;
      list.innerHTML=models.map(value=>`<option value="${esc(value)}">`).join('');
      if(models.length&&!model.value)model.value=models[0];
      toast(models.length?`获取到 ${models.length} 个模型，点模型名输入框可选择`:'接口没有返回模型',models.length?'ok':'warn');
    }catch(error){toast(error.message,'err');}
    finally{button.disabled=false;}
  };
  select.onchange();
}

VIEWS.settings = {
  title: '设置',

  render() {
    const box = $('#view-settings');
    const c = AI.cfg;
    const prov = PROVIDERS.find(p => p.k === c.provider) || PROVIDERS[0];

    box.innerHTML = `
    <div class="split with-aside">
      <div style="overflow-y:auto;min-height:0">
        <div class="wrap wrap-narrow">
          <div class="vhead">
            <h1>${ICO.wand}设置</h1>
            <p>所有数据都保存在这台设备的浏览器里，不会上传到任何服务器。</p>
          </div>

          <div class="ai-block" style="margin-bottom:22px">
            <div class="ai-block-head">
              ${ICO.spark}
              <span>AI 状态</span>
              <span class="spacer"></span>
              <span class="tag ${c.provider === 'local' ? 'tag-jade' : 'tag-gild'}">${esc(prov.label)}</span>
              <button class="btn btn-sm" id="ai-import-top" title="粘贴 JSON / .env / cURL / SDK 代码，自动识别">${ICO.up}导入接口配置</button>
            </div>
            <p style="font-size:13px;color:var(--ink-soft);line-height:1.75">${esc(prov.desc)}</p>
          </div>

          <div class="sec-head"><span class="sec-title">外观</span></div>
          <div class="card" style="padding:16px;margin-bottom:22px">
            <label class="set-row" style="cursor:pointer">
              <div class="set-txt">
                <b>夜间书写模式</b>
                <span>把纸面换成靛墨底、正文换成暖白，长时间写字眼睛不那么累。快捷键 Ctrl+J。</span>
              </div>
              <button class="btn btn-sm" id="set-theme">${document.documentElement.dataset.theme === 'night' ? '切到日间' : '切到夜间'}</button>
            </label>
            <div class="set-row">
              <div class="set-txt">
                <b>界面语言</b>
                <span>切换后页面会重新载入，作品数据不受影响。</span>
              </div>
              <div class="seg" data-i18n-skip role="group" aria-label="Language">
                <button data-lang="zh" class="${I18N.lang === 'zh' ? 'on' : ''}">简体中文</button>
                <button data-lang="en" class="${I18N.lang === 'en' ? 'on' : ''}">English</button>
              </div>
            </div>
          </div>

          <div class="sec-head"><span class="sec-title">AI 引擎</span></div>
          <div class="card" style="padding:16px;margin-bottom:22px">
            ${PROVIDERS.map(p => `
              <label class="set-row" style="cursor:pointer">
                <div class="set-txt">
                  <b>${esc(p.label)}</b>
                  <span>${esc(p.desc)}</span>
                </div>
                <input type="radio" name="ai-prov" value="${p.k}" ${p.k === c.provider ? 'checked' : ''}>
              </label>`).join('')}

            <div id="ai-remote-fields" style="display:${c.provider === 'local' ? 'none' : 'block'};padding-top:6px">
              <div class="preset-head">
                <span class="sec-title">常用服务商</span>
                <span class="row">
                  <button class="btn btn-sm btn-ghost" id="ai-import">${ICO.up}导入配置</button>
                  <button class="btn btn-sm btn-ghost" id="ai-detect">${ICO.refresh}检测本机服务</button>
                </span>
              </div>
              <div class="preset-grid">
                ${AI_PRESETS.map(p => `
                  <button class="preset" data-preset="${p.k}" title="${esc(p.note)}">
                    <b>${esc(p.label)}</b>
                    <span>${esc(p.model)}</span>
                  </button>`).join('')}
              </div>
              <p class="preset-tip">
                点一下自动填好地址与模型名，再补上自己的 API Key 即可。
                标「本机」的完全免费、数据不出电脑。
              </p>

              <div class="field">
                <label class="label">接口地址</label>
                <input class="input" id="ai-endpoint" value="${esc(c.endpoint || '')}"
                  placeholder="例：http://127.0.0.1:11434/v1">
              </div>
              <div class="field">
                <label class="label">模型名</label>
                <div class="row">
                  <input class="input" id="ai-model" list="ai-model-list" value="${esc(c.model || '')}" placeholder="例：deepseek-chat / qwen2.5:14b" autocomplete="off">
                  <button class="btn" id="ai-models" type="button" title="从接口读取可用模型（GET /models）">${ICO.refresh}获取模型</button>
                </div>
                <datalist id="ai-model-list"></datalist>
              </div>
              <div class="field">
                <label class="label">API Key <span style="color:var(--ink-faint);font-weight:400">本地服务通常留空</span></label>
                <input class="input" id="ai-key" type="password" value="${esc(c.apiKey || '')}" placeholder="sk-...">
              </div>
              <div class="field">
                <label class="label">温度 · <span id="ai-temp-v" class="tnum">${c.temperature}</span></label>
                <input type="range" id="ai-temp" min="0" max="1.4" step="0.05"
                  value="${c.temperature}" style="width:100%">
                <div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--ink-faint)">
                  <span>严谨</span><span>发散</span>
                </div>
              </div>
              <button class="btn btn-ai" id="ai-test" style="width:100%">${ICO.spark}测试连接</button>
              <div class="ai-test-result" id="ai-test-result" role="status" hidden></div>
            </div>

            <div class="hr" style="margin:14px 0"></div>
            <div class="set-row">
              <div class="set-txt">
                <b>当前作品的写作语言</b>
                <span>AI 生成的正文、设定、大纲等用哪种语言。自动：跟随作品已有的文字，新作品跟随界面语言。当前作品：${aiContentLang() === 'en' ? 'English' : '中文'}</span>
              </div>
              <div class="seg" role="group" aria-label="写作语言">
                ${[['auto', '自动'], ['zh', '中文'], ['en', 'English']].map(([k, label]) =>
                  `<button data-content-lang="${k}" class="${(S.novel?.contentLang || c.contentLang || 'auto') === k ? 'on' : ''}"${k === 'en' ? ' data-i18n-skip' : ''}>${label}</button>`).join('')}
              </div>
            </div>
            <div class="set-row">
              <div class="set-txt">
                <b>启用 AI 功能</b>
                <span>关闭后所有 AI 按钮将不再响应</span>
              </div>
              <div class="sw ${S.ai.on ? 'on' : ''}" id="ai-on-sw"></div>
            </div>
            <button class="btn btn-primary" id="ai-save" style="width:100%;margin-top:14px">${ICO.save}保存 AI 设置</button>
          </div>

          <div class="sec-head"><span class="sec-title">视觉生图引擎（Image 2.6 / Seedream / 兼容接口）</span></div>
          <div class="card" style="padding:16px;margin-bottom:22px" id="img-settings-card">
            <div class="set-row">
              <div class="set-txt">
                <b>启用 AI 场景与角色生图</b>
                <span>用于角色专属立绘、世界舆图绘卷以及「这一幕的画面」剧照生成；仅保存于本机浏览器，不随备份导出。</span>
              </div>
              <div class="sw ${typeof IMAGE_AI !== 'undefined' && IMAGE_AI.cfg.provider === 'openai-compatible' ? 'on' : ''}" id="img-on-sw"></div>
            </div>
            <div id="img-remote-fields" style="display:${typeof IMAGE_AI !== 'undefined' && IMAGE_AI.cfg.provider === 'openai-compatible' ? 'block' : 'none'};padding-top:10px">
              <div class="preset-head">
                <span class="sec-title">生图服务商预设</span>
              </div>
              <div class="preset-grid">
                ${(typeof IMAGE_AI_PRESETS !== 'undefined' ? IMAGE_AI_PRESETS : []).map(p => `
                  <button type="button" class="preset ${(IMAGE_AI.cfg.preset === p.k) ? 'on' : ''}" data-img-preset="${esc(p.k)}" title="${esc(p.note)}">
                    <b>${esc(p.label)}</b>
                    <span>${esc(p.model)}</span>
                  </button>`).join('')}
              </div>
              <div class="field" style="margin-top:10px">
                <label class="label" for="img-endpoint">生图接口地址（/images/generations）</label>
                <input class="input" id="img-endpoint" value="${esc(typeof IMAGE_AI !== 'undefined' ? (IMAGE_AI.cfg.endpoint || '') : '')}" placeholder="https://ark.cn-beijing.volces.com/api/v3/images/generations">
              </div>
              <div class="row" style="gap:10px">
                <div class="field" style="flex:1">
                  <label class="label" for="img-model">生图模型名 / 接入点 ID</label>
                  <input class="input" id="img-model" value="${esc(typeof IMAGE_AI !== 'undefined' ? (IMAGE_AI.cfg.model || '') : '')}" placeholder="例：doubao-seedream-3-0-t2i-250415 / image-2.6 / ep-...">
                </div>
                <div class="field" style="width:180px">
                  <label class="label" for="img-size">默认画幅</label>
                  <select class="select" id="img-size">
                    <option value="1024x1024" ${typeof IMAGE_AI !== 'undefined' && IMAGE_AI.cfg.size === '1024x1024' ? 'selected' : ''}>1:1 方形</option>
                    <option value="768x1024" ${typeof IMAGE_AI !== 'undefined' && IMAGE_AI.cfg.size === '768x1024' ? 'selected' : ''}>3:4 立绘</option>
                    <option value="1280x720" ${typeof IMAGE_AI !== 'undefined' && IMAGE_AI.cfg.size === '1280x720' ? 'selected' : ''}>16:9 剧照</option>
                  </select>
                </div>
              </div>
              <div class="field">
                <label class="label" for="img-key">生图 API Key</label>
                <input class="input" id="img-key" type="password" value="${esc(typeof IMAGE_AI !== 'undefined' ? (IMAGE_AI.cfg.apiKey || '') : '')}" placeholder="sk-... / 方舟 API Key">
              </div>
              <div class="row-wrap">
                <button type="button" class="btn btn-ai" id="img-test">${ICO.spark}测试生图连接</button>
                <span class="small muted" id="img-test-status"></span>
              </div>
            </div>
            <button type="button" class="btn btn-primary" id="img-save" style="width:100%;margin-top:14px">${ICO.save}保存生图设置</button>
          </div>

          <div class="sec-head"><span class="sec-title">创作智能体</span></div>
          <div class="card card-pad-sm card-gap">
            <div class="set-row">
              <div class="set-txt">
                <b>右侧智能体面板</b>
                <span>用一句话描述需求，智能体列出步骤、调用对应功能，结果由你审阅后采纳。顶栏「AI 助手」可随时打开或收起。</span>
              </div>
              <button class="btn btn-sm" id="set-agent">${document.body.classList.contains('agent-open') ? '收起面板' : '打开面板'}</button>
            </div>
            <div class="field agent-extra">
              <label class="label" for="set-agent-extra">长期指令 <span class="hint">每次理解需求时都会附加，例如「人名用两字」「不要现代用语」</span></label>
              <textarea class="textarea" id="set-agent-extra" rows="3" placeholder="可留空">${esc(typeof _agentExtra === 'string' ? _agentExtra : '')}</textarea>
            </div>
            <div class="agent-extra-foot">
              <details class="agent-prompt">
                <summary>查看智能体系统提示词</summary>
                <pre id="set-agent-prompt"></pre>
              </details>
              <button class="btn btn-sm" id="set-agent-save">${ICO.save}保存长期指令</button>
            </div>
          </div>

          <div class="sec-head"><span class="sec-title">数据</span></div>
          <div class="card" style="padding:16px;margin-bottom:22px">
            <div class="set-row">
              <div class="set-txt">
                <b>导出全部数据</b>
                <span>作品、正文、设定、草稿和作品对话一并备份，不含 AI 密钥</span>
              </div>
              <button class="btn" id="st-export">${ICO.dl}导出</button>
            </div>
            <div class="set-row">
              <div class="set-txt">
                <b>导出作品章节</b>
                <span>当前作品的全部章节合并为一个纯文本文件</span>
              </div>
              <button class="btn" id="st-export-txt">${ICO.dl}导出</button>
            </div>
            <div class="set-row">
              <div class="set-txt">
                <b>导入数据</b>
                <span>从 JSON 恢复为独立作品；完全相同的备份整体跳过，不覆盖现有修改</span>
              </div>
              <button class="btn" id="st-import">${ICO.up}导入</button>
            </div>
            <input type="file" id="st-file" accept="application/json" style="display:none">
          </div>

          <div class="sec-head"><span class="sec-title">危险操作</span></div>
          <div class="card" style="padding:16px">
            <div class="set-row">
              <div class="set-txt">
                <b>清空作品数据</b>
                <span>删除本机的作品、正文和对话，无法恢复</span>
              </div>
              <button class="btn btn-danger" id="st-wipe">${ICO.trash}清空</button>
            </div>
          </div>

          <p style="font-size:12px;color:var(--ink-faint);line-height:1.8;margin-top:22px">
            砚 · Novel Studio &nbsp;|&nbsp; 本地优先的小说创作工作台 &nbsp;|&nbsp; 数据存储于浏览器 IndexedDB</p>
        </div>
      </div>

      ${aiPanel({
        title: 'AI 助手',
        actions: [
          { label: '打开 AI 控制台', act: 'cfg-check' },
          { label: '继续写作', act: 'cfg-advice' }
        ],
        footer: `<div class="sec-head"><span class="sec-title">当前配置</span></div>
          <div class="card" style="padding:13px;font-size:12.5px;line-height:2;color:var(--ink-mute)">
            <div>通道 · <span style="color:var(--ink)">${esc(prov.label)}</span></div>
            <div>模型 · <span style="color:var(--ink)">${esc(c.model || '默认')}</span></div>
            <div>温度 · <span style="color:var(--ink)">${c.temperature}</span></div>
          </div>
          <div class="hr"></div>
          <div class="sec-head"><span class="sec-title">数据规模</span></div>
          <div class="card" style="padding:13px;font-size:12.5px;line-height:2;color:var(--ink-mute)">
            <div>作品 · <span style="color:var(--ink)">${S.novels.length}</span></div>
            <div>章节 · <span style="color:var(--ink)">${S.chapters.length}</span></div>
            <div>设定 · <span style="color:var(--ink)">${S.entities.length}</span></div>
            <div>资料 · <span style="color:var(--ink)">${S.notes.length}</span></div>
            <div>模板 · <span style="color:var(--ink)">${S.prompts.length}</span></div>
          </div>`
      })}
    </div>`;

    bindSettings();
  }
};

function bindSettings() {
  // 外观：夜间模式。切完重渲染，让按钮文案跟上
  const th = $('#set-theme');
  if (th) th.onclick = () => { themeToggle(); renderView('settings'); };

  $$('input[name="ai-prov"]').forEach(r => r.onchange = () => {
    $('#ai-remote-fields').style.display = r.value === 'local' ? 'none' : 'block';
  });
  let keyOrigin=aiEndpointOrigin(dv('#ai-endpoint'));
  $('#ai-endpoint').addEventListener('input',()=>{
    const next=aiEndpointOrigin(dv('#ai-endpoint'));
    if(next!==keyOrigin){$('#ai-key').value='';$('#ai-model-list').replaceChildren();keyOrigin=next;}
  });

  /* 点预设：填好地址和模型，并把通道切到远程 */
  $$('[data-preset]').forEach(b => b.onclick = () => {
    const p = AI_PRESETS.find(x => x.k === b.dataset.preset);
    if (!p) return;

    const remote = $('input[name="ai-prov"][value="openai-compatible"]');
    if (remote) { remote.checked = true; $('#ai-remote-fields').style.display = 'block'; }

    $('#ai-endpoint').value = p.endpoint;
    $('#ai-endpoint').dispatchEvent(new Event('input'));
    $('#ai-model').value = p.model;
    const key = $('#ai-key');
    if (key && !key.value) key.placeholder = p.k === 'ollama' || p.k === 'lmstudio'
      ? '本机服务不需要填' : 'sk-...';

    $$('[data-preset]').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    toast(p.label + ' 已填好，记得点「保存 AI 设置」', 'ok');

    // 本机服务免 Key，直接帮他连通
    if (p.k === 'ollama' || p.k === 'lmstudio') {
      const t = $('#ai-test');
      if (t) t.click();
    }
  });

  /* 检测本机在跑什么模型 */
  const det = $('#ai-detect');
  if (det) det.onclick = async () => {
    det.disabled = true;
    det.textContent = '正在检测…';
    const hits = await detectLocalAI();
    det.disabled = false;
    det.innerHTML = ICO.refresh + '检测本机服务';

    if (!hits.length) {
      toast('没检测到本机模型服务。装了 Ollama 或 LM Studio 并启动后再试', 'warn');
      return;
    }
    const el = $(`[data-preset="${hits[0].k}"]`);
    if (el) el.click();
    toast(`发现 ${hits[0].label}，已自动填好`, 'ok');
  };

  /* 界面语言 */
  $$('[data-lang]').forEach(b => b.onclick = () => I18N.set(b.dataset.lang));

  /* 写作语言：立即保存，不必再点「保存 AI 设置」 */
  $$('[data-content-lang]').forEach(b => b.onclick = async () => {
    const id = S.novel?.id;
    if (id) {
      const saved = await dbUpdateExisting('novels',id,novel=>({...novel,contentLang:b.dataset.contentLang}));
      if (saved && S.novel?.id === id) S.novel.contentLang = saved.contentLang;
    } else {
      AI.cfg.contentLang = b.dataset.contentLang;
      await aiSaveCfg();
    }
    if (typeof aiNotifyState === 'function') aiNotifyState();
    toast('写作语言：' + b.textContent, 'ok');
    renderView('settings');
  });

  /* 导入兼容 OpenAI 的接口配置 / 获取模型列表 */
  ['#ai-import', '#ai-import-top'].forEach(sel => { const b = $(sel); if (b) b.onclick = () => aiImportDialog(); });
  const models = $('#ai-models');
  if (models) models.onclick = () => aiLoadModelList(models);

  /* 创作智能体 */
  const agBtn = $('#set-agent');
  if (agBtn) agBtn.onclick = () => { agentToggle(); agBtn.textContent = AGENT.open ? '收起面板' : '打开面板'; };
  const agPrompt = $('#set-agent-prompt');
  if (agPrompt && typeof agentSystemPrompt === 'function') agPrompt.textContent = agentSystemPrompt(agentEnv(), _agentExtra);
  const agSave = $('#set-agent-save');
  if (agSave) agSave.onclick = async () => {
    await agentSaveExtra($('#set-agent-extra').value);
    if (agPrompt) agPrompt.textContent = agentSystemPrompt(agentEnv(), _agentExtra);
    toast('长期指令已保存', 'ok');
  };

  const t = $('#ai-temp');
  if (t) t.oninput = () => { $('#ai-temp-v').textContent = t.value; };

  $('#ai-on-sw').onclick = () => $('#ai-on-sw').classList.toggle('on');

  const readConnection=()=>({provider:$('input[name="ai-prov"]:checked')?.value||'local',
    endpoint:dv('#ai-endpoint'),model:dv('#ai-model'),apiKey:dv('#ai-key'),temperature:Number($('#ai-temp').value)});
  const saveAi = async (connection = readConnection()) => {
    try {
      await aiUseConnection(connection);
      const enabled=$('#ai-on-sw').classList.contains('on');
      await dbPut('settings', { k: 'aiOn', v: enabled });
      S.ai.on=enabled;aiNotifyState();
      toast('AI 设置已保存', 'ok');
      renderView('settings');
    }catch(error){toast(error.message,'err');}
  };
  $('#ai-save').onclick = () => saveAi();

  /* 测试成功不等于已生效：配置和正在用的不同时，就地提示并可一键保存 */
  const testResult = $('#ai-test-result');
  const hideTestResult = () => { if (testResult) { testResult.hidden = true; testResult.innerHTML = ''; } };
  ['#ai-endpoint', '#ai-model', '#ai-key'].forEach(sel => $(sel)?.addEventListener('input', hideTestResult));
  $$('input[name="ai-prov"]').forEach(r => r.addEventListener('change', hideTestResult));
  const test = $('#ai-test');
  if (test) test.onclick = async () => {
    hideTestResult();
    const connection={...readConnection(),provider:'openai-compatible'};
    if (!connection.endpoint || !connection.model) { toast('请先填写接口地址和模型名', 'err'); return; }
    test.disabled = true;
    test.textContent = '正在测试…';
    const req={purpose:'connection-test',system:'你是测试助手。',user:'回答两个字：可用'};
    const end=typeof aiActivityBegin==='function'?aiActivityBegin(req):()=>{};
    try {
      const out = await aiRemote(req, null, connection);
      end('连接测试完成');
      if (aiSameConnection(connection, AI.cfg)) toast('连接成功：' + (out || '').slice(0, 20), 'ok');
      else if (testResult) {
        const current = AI.cfg.provider === 'openai-compatible' && AI.cfg.model ? AI.cfg.model : '本地生成器';
        testResult.innerHTML = `${ICO.check}<span>连接可用，但还没保存，现在仍在使用「${esc(current)}」。</span><button class="btn btn-primary btn-sm" id="ai-test-save">保存并使用</button>`;
        testResult.hidden = false;
        $('#ai-test-save').onclick = () => saveAi({ ...readConnection(), provider: 'openai-compatible' });
      }
    } catch (e) {
      end('连接测试失败');
      toast('连接失败：' + (e.message || '未知错误'), 'err');
    }
    test.disabled = false;
    test.innerHTML = ICO.spark + '测试连接';
  };

  $('#st-export').onclick = async () => {
    try {
      const data = await exportAll();
      downloadJSON(data, `砚-数据备份-${todayStr()}.json`);
      toast('已导出', 'ok');
    } catch (error) { toast('导出失败：' + (error.message || error), 'err'); }
  };

  $('#st-export-txt').onclick = async () => {
    await exportNovel('txt', {toc: false, meta: true, onlyWritten: false});
  };

  $('#st-import').onclick = () => $('#st-file').click();

  $('#st-file').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const json = JSON.parse(await f.text());
      await importData(json);
    } catch (err) {
      toast('导入失败：' + (err.message || '文件格式不正确'), 'err');
    }
    e.target.value = '';
  };

  $('#st-wipe').onclick = () => {
    confirmDialog('清空作品数据',
      '本机保存的作品、章节、设定、模板和对话将永久删除。AI 连接设置会保留。',
      async () => {
        await clearStoredContent();
        await loadNovels();
        await loadPrompts();
        await refreshNovelSwitch();
        go('dash');
        toast('数据已清空', 'ok');
      }, '永久清空', 5000);
  };

  /* 视觉生图引擎设置绑定 */
  const imgSw = $('#img-on-sw');
  const imgFields = $('#img-remote-fields');
  if (imgSw && imgFields) {
    imgSw.onclick = () => {
      imgSw.classList.toggle('on');
      imgFields.style.display = imgSw.classList.contains('on') ? 'block' : 'none';
    };
  }
  $$('[data-img-preset]').forEach(b => b.onclick = () => {
    const p = (typeof IMAGE_AI_PRESETS !== 'undefined' ? IMAGE_AI_PRESETS : []).find(x => x.k === b.dataset.imgPreset);
    if (!p) return;
    if (imgSw && !imgSw.classList.contains('on')) { imgSw.classList.add('on'); if (imgFields) imgFields.style.display = 'block'; }
    $('#img-endpoint').value = p.endpoint;
    $('#img-model').value = p.model;
    $$('[data-img-preset]').forEach(x => x.classList.toggle('on', x === b));
    toast(`已填入 ${p.label}，补充 Key 后点击保存`, 'ok');
  });
  const readImgCfg = () => ({
    provider: imgSw?.classList.contains('on') ? 'openai-compatible' : 'none',
    preset: $('[data-img-preset].on')?.dataset.imgPreset || (typeof IMAGE_AI !== 'undefined' ? IMAGE_AI.cfg.preset : 'seedream'),
    endpoint: dv('#img-endpoint'),
    model: dv('#img-model'),
    apiKey: dv('#img-key'),
    size: dv('#img-size') || '1024x1024',
    stylePrefix: typeof IMAGE_AI !== 'undefined' ? IMAGE_AI.cfg.stylePrefix : ''
  });
  const imgSave = $('#img-save');
  if (imgSave && typeof imageAiSaveCfg === 'function') {
    imgSave.onclick = async () => {
      try {
        await imageAiSaveCfg(readImgCfg());
        toast('生图设置已保存', 'ok');
        renderView('settings');
      } catch (e) { toast(e.message, 'err'); }
    };
  }
  const imgTest = $('#img-test');
  if (imgTest && typeof aiGenerateImage === 'function') {
    imgTest.onclick = async () => {
      const cfg = { ...readImgCfg(), provider: 'openai-compatible' };
      const st = $('#img-test-status');
      imgTest.disabled = true;
      if (st) st.textContent = '正在发送测试生图请求…';
      try {
        const res = await aiGenerateImage({ prompt: '一枚温润古铜色砚台置于素宣纸上，柔和窗光，极简摄影' }, cfg);
        if (st) st.textContent = '生图接口连通成功！';
        if (res?.dataUrl) toast('生图接口测试成功', 'ok');
      } catch (e) {
        if (st) st.textContent = '测试失败：' + (e.message || e);
        toast(e.message || '测试失败', 'err');
      } finally {
        imgTest.disabled = false;
      }
    };
  }
}

/* 导入始终恢复为独立作品；数字 ID 只在原数据库内有意义。 */
const BACKUP_TABLES = ['novels', 'chapters', 'entities', 'notes', 'outline', 'prompts', 'revisions', 'drafts', 'ideas', 'timeline'];
const BACKUP_REFERENCES = { novelId: 'novels', chapterId: 'chapters', sourceChapterId: 'chapters', flashbackTargetChapterId: 'chapters', entityId: 'entities', targetEntityId:'entities', factionId: 'entities', locationId: 'entities', holderEntityId: 'entities', itemEntityId: 'entities', fromLocationId: 'entities', toLocationId: 'entities', noteId: 'notes',
  outlineId: 'outline', draftId: 'drafts', revisionId: 'revisions', timelineId: 'timeline', compositionKey: 'drafts' };

function backupReferenceId(key, value) {
  // Older batch adopters wrote draft-123 rather than the numeric draft foreign key.
  if (key === 'compositionKey' && typeof value === 'string' && /^(?:draft-)?\d+$/.test(value)) {
    return Number(value.replace(/^draft-/, ''));
  }
  return value;
}

async function clearStoredContent() {
  const hasTask = () => (typeof AI !== 'undefined' && AI.busy) || (typeof GEN !== 'undefined' && GEN.runtime.running) ||
    (typeof AGENT !== 'undefined' && AGENT.busy);
  if (hasTask()) throw new Error('请先停止或等待当前 AI 任务结束，再清空数据。');
  if (typeof flushEditor === 'function') await flushEditor();
  if (typeof agentFlushConversations === 'function') await agentFlushConversations();
  if (hasTask()) throw new Error('请先停止或等待当前 AI 任务结束，再清空数据。');
  await new Promise((resolve, reject) => {
    const tx = _db.transaction([...BACKUP_TABLES, 'settings'], 'readwrite');
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || new Error('清空事务中断，原数据未改变。'));
    for (const table of BACKUP_TABLES) tx.objectStore(table).clear();
    const settings = tx.objectStore('settings'), request = settings.getAllKeys();
    request.onsuccess = () => {
      for (const key of request.result) {
        if (/^(?:backup-import:|agent:chat(?::|$)|agent:grant:|agent:effect:)/.test(String(key))) settings.delete(key);
      }
    };
  });
  S.novel = null; S.novels = []; S.chapter = null;
  for (const key of ['chapters', 'entities', 'notes', 'outline', 'prompts', 'drafts', 'ideas', 'timeline']) S[key] = [];
  S.counts = {}; S.stats = {};
  S.ai.lastCands = [];
  if(typeof agentResetWorkspace==='function')agentResetWorkspace();
  await selectNovel(0); // 作废清空前尚未完成的作品选择请求。
}

function validateBackup(json) {
  if (!Number.isInteger(json?.version) || json.version < 1 || json.version > DB_VER)
    throw new Error('备份版本缺失或不受支持，请使用兼容版本导出的备份。');
  if (!json.data || !Array.isArray(json.data.novels)) throw new Error('备份缺少作品列表。');
  const data = {}, indexes = {};
  for (const table of BACKUP_TABLES) {
    const rows = json.data[table] ?? [];
    if (!Array.isArray(rows)) throw new Error('备份数据表格式不正确：' + table);
    indexes[table] = new Map();
    data[table] = rows.map(row => {
      if (!row || typeof row !== 'object' || !Number.isSafeInteger(row.id) || row.id < 1 || indexes[table].has(row.id))
        throw new Error('备份记录 ID 无效或重复：' + table);
      for (const field of ['title', 'content', 'body', 'text', 'name', 'description', 'summary'])
        if (row[field] != null && typeof row[field] !== 'string') throw new Error('备份文字字段格式不正确：' + table + '.' + field);
      if (table === 'novels' && row.generation != null &&
          (typeof row.generation !== 'object' || Array.isArray(row.generation) ||
           (row.generation.chapters != null && !Array.isArray(row.generation.chapters))))
        throw new Error('备份创作流程格式不正确。');
      const copy = JSON.parse(JSON.stringify(row));
      indexes[table].set(copy.id, copy);
      return copy;
    });
  }
  // 旧版删除章节/作品时可能留下历史。恢复成可见草稿，保留原文与原记录，避免整份合法旧备份被拒绝。
  let recoveryNovel;
  data.revisions = data.revisions.filter(row => {
    if (indexes.chapters.has(row.chapterId)) return true;
    let novelId = row.novelId;
    if (!indexes.novels.has(novelId)) {
      if (!recoveryNovel) {
        recoveryNovel = { id: Math.max(0, ...indexes.novels.keys()) + 1, title: '备份恢复 · 已删除作品的历史',
          description: '旧备份中已找不到原作品或章节的历史版本，原文保存在草稿箱。', createdAt: json.at || 0, updatedAt: json.at || 0 };
        data.novels.push(recoveryNovel); indexes.novels.set(recoveryNovel.id, recoveryNovel);
      }
      novelId = recoveryNovel.id;
    }
    const draft = { id: Math.max(0, ...indexes.drafts.keys()) + 1, novelId, intent: 'import-recovery',
      title: '已删除章节的历史版本 · ' + (row.chapterId || row.id), text: row.content || '', createdAt: row.at || json.at || 0,
      recoveredRevision: true, sourceBackupRecord: JSON.stringify(row) };
    data.drafts.push(draft); indexes.drafts.set(draft.id, draft);
    indexes.revisions.delete(row.id);
    return false;
  });
  for (const table of BACKUP_TABLES) for (const row of data[table]) {
    if (table === 'novels' || table === 'prompts') continue;
    // 较早的历史版本只保存 chapterId，可以由其所属章节恢复 novelId。
    if (table === 'revisions' && row.novelId == null) row.novelId = indexes.chapters.get(row.chapterId)?.novelId;
    if (!indexes.novels.has(row.novelId)) throw new Error('备份中存在找不到所属作品的记录：' + table);
  }
  const checkReferences = (value, owner) => {
    if (!value || typeof value !== 'object') return;
    if (value.novelId != null && value.novelId !== owner) throw new Error('备份中的内部引用属于另一部作品。');
    if(Object.hasOwn(indexes,value.targetStore)&&value.targetId!=null) {
      const target=indexes[value.targetStore].get(value.targetId);
      if(target&&(value.targetStore==='novels'?target.id!==owner:target.novelId!==owner))throw new Error('备份中的候选目标属于另一部作品。');
    }
    for (const [key, table] of Object.entries(BACKUP_REFERENCES)) {
      if (table === 'novels') continue;
      const target = indexes[table].get(backupReferenceId(key, value[key]));
      if (target && target.novelId !== owner) throw new Error('备份中的关联记录属于另一部作品。');
    }
    if (Object.hasOwn(indexes, value.store)) {
      const target = indexes[value.store].get(value.id);
      if (target && target.novelId != null && target.novelId !== owner) throw new Error('备份中的采纳记录属于另一部作品。');
    }
    for (const nested of Object.values(value)) checkReferences(nested, owner);
  };
  for (const table of BACKUP_TABLES) if (table !== 'prompts')
    for (const row of data[table]) checkReferences(row, table === 'novels' ? row.id : row.novelId);
  if(json.data.conversations!=null){
    if(!Array.isArray(json.data.conversations))throw new Error('备份对话格式不正确。');
    const seen=new Set();
    const rows=json.data.conversations.map(row=>{
      if(!row||!indexes.novels.has(row.novelId)||seen.has(row.novelId)||!Array.isArray(row.messages)||!Array.isArray(row.archive))
        throw new Error('备份对话缺少所属作品或格式不正确。');
      seen.add(row.novelId);
      const archive=row.archive.map(thread=>({at:Number.isFinite(thread?.at)?thread.at:0,messages:backupConversationMessages(thread?.messages)})).filter(thread=>thread.messages.length);
      return {novelId:row.novelId,messages:backupConversationMessages(row.messages),archive};
    }).filter(row=>row.messages.length||row.archive.length);
    if(rows.length)data.conversations=rows;
  }
  return data;
}

async function backupFingerprint(data) {
  const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])) : value;
  const bytes = new TextEncoder().encode(JSON.stringify(canonical(data)));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return 'backup-import:' + Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

/* 所有新增、关联重写、去重标记共用一个事务；只在 oncomplete 后报告成功。 */
function commitImportedRows(data, fingerprint = null) {
  return new Promise((resolve, reject) => {
    const tx = _db.transaction([...BACKUP_TABLES, 'settings'], 'readwrite');
    const maps = Object.fromEntries(BACKUP_TABLES.map(table => [table, new Map()]));
    const reservedRows = [];
    let failure, result = { count: 0, novelIds: [], skipped: false };
    const fail = error => { failure = error; tx.abort(); };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure || tx.error || new Error('导入事务中断，原数据未改变。'));
    const rewrite = value => {
      if (Array.isArray(value)) return value.map(rewrite);
      if (!value || typeof value !== 'object') return value;
      const out = {};
      for (const [key, child] of Object.entries(value)) {
        if (Object.hasOwn(BACKUP_REFERENCES, key) && child != null) out[key] = maps[BACKUP_REFERENCES[key]].get(backupReferenceId(key, child)) ?? null;
        else out[key] = rewrite(child);
      }
      // 创作助手已采纳候选使用 payload.applied = {store, id}。
      if (Object.hasOwn(maps, value.store) && value.id != null) out.id = maps[value.store].get(value.id) ?? null;
      if (Object.hasOwn(maps, value.targetStore) && value.targetId != null) out.targetId = maps[value.targetStore].get(value.targetId) ?? null;
      return out;
    };
    const finish = () => {
      try {
        for (const table of BACKUP_TABLES) for (const row of data[table] || []) {
          const restored = rewrite(row);
          restored.id = maps[table].get(row.id);
          tx.objectStore(table).put(restored);
        }
        for (const row of reservedRows) tx.objectStore(row.store).delete(row.id);
        const settings=tx.objectStore('settings');
        for(const row of data.conversations||[]){
          const novelId=maps.novels.get(row.novelId),key='agent:chat:'+novelId;
          const identify=(messages,thread)=>messages.map((message,index)=>({...message,id:`backup-${novelId}-${thread}-${index}`}));
          settings.put({k:key,v:{novelId,messages:identify(row.messages,'active')}});
          if(row.archive.length)settings.put({k:key+':archive',v:row.archive.map((thread,i)=>({...thread,messages:identify(thread.messages,i)}))});
        }
        result.novelIds = [...maps.novels.values()];
        if (fingerprint) tx.objectStore('settings').put({k: fingerprint, v: {
          novelIds: result.novelIds, promptIds: [...maps.prompts.values()], at: now()
        }});
      } catch (error) { fail(error); }
    };
    const reserveReceiptIds = () => {
      const missing = new Map();
      const scan = value => {
        if (!value || typeof value !== 'object') return;
        if (Object.hasOwn(maps,value.store) && Number.isInteger(value.id) && !maps[value.store].has(value.id)) missing.set(value.store+':'+value.id,{store:value.store,id:value.id});
        for (const child of Object.values(value)) scan(child);
      };
      for (const row of data.drafts || []) if (['agent-receipt','batch-receipt'].includes(row.intent)) scan(row.payload || row);
      if (!missing.size) { finish(); return; }
      let pending = missing.size;
      for (const row of missing.values()) {
        const request = tx.objectStore(row.store).add({_receiptReservation:true});
        request.onsuccess = () => {
          maps[row.store].set(row.id,request.result);reservedRows.push({store:row.store,id:request.result});
          if (--pending === 0) finish();
        };
      }
    };
    const insert = () => {
      try {
        let remaining = BACKUP_TABLES.reduce((sum, table) => sum + (data[table] || []).length, 0);
        result.count = remaining;
        if (!remaining) { reserveReceiptIds(); return; }
        for (const table of BACKUP_TABLES) for (const row of data[table] || []) {
          const copy = {...row}; delete copy.id;
          const request = tx.objectStore(table).add(copy);
          request.onsuccess = () => {
            maps[table].set(row.id, request.result);
            if (--remaining === 0) reserveReceiptIds();
          };
        }
      } catch (error) { fail(error); }
    };
    if (!fingerprint) { insert(); return; }
    const previous = tx.objectStore('settings').get(fingerprint);
    previous.onsuccess = () => {
      const marker = previous.result?.v;
      if (!marker) { insert(); return; }
      const targets = [...(marker.novelIds || []).map(id => ['novels', id]), ...(marker.promptIds || []).map(id => ['prompts', id])];
      if (!targets.length) { result.skipped = true; return; }
      let remaining = targets.length, intact = true;
      for (const [table, id] of targets) {
        const request = tx.objectStore(table).get(id);
        request.onsuccess = () => {
          intact = intact && !!request.result;
          if (--remaining === 0) { if (intact) result.skipped = true; else insert(); }
        };
      }
    };
  });
}

async function importData(json) {
  const data = validateBackup(json);
  const fingerprint = await backupFingerprint(data);
  if (typeof flushEditor === 'function') await flushEditor();
  const restored = await commitImportedRows(data, fingerprint);
  if (restored.skipped) { toast('这份备份已导入过，已整体跳过，现有修改保持不变。', 'ok'); return restored; }
  await loadNovels();
  await loadPrompts();
  if (!S.novel && restored.novelIds.length) await selectNovel(restored.novelIds[0]);
  await refreshNovelSwitch();
  renderView('settings');
  const recovered = data.drafts.filter(row => row.recoveredRevision).length;
  toast(`已恢复 ${restored.novelIds.length} 部独立作品，共 ${restored.count} 条记录` +
    (recovered ? `；${recovered} 条已删除章节的历史原文已保留在草稿箱` : ''), 'ok');
  return restored;
}

/* ============================================================
   本地内容生成辅助（供资料 / 提示词使用）
   ============================================================ */

function genNoteBody(topic, seed) {
  const s = Math.abs(seed || hashStr(topic));
  const angles = [
    '从感官切入：先写声音与气味，再落到具体的物理细节。',
    '从制度切入：这条设定的边界在哪里，越界的人会付出什么代价。',
    '从人物切入：谁会因为这件事改变日常，谁又会因此失去什么。',
    '从历史切入：上一个这样做的时代发生了什么，留下了什么痕迹。'
  ];
  const hooks = [
    '值得注意的例外', '被反复提及却无人解释的细节', '与主线看似无关的伏笔', '一个尚未被回答的问题'
  ];
  const a = pick(angles, s);
  const b = pick(hooks, s + 17);
  const c = pick(angles, s + 41);

  return `${topic}

${a}

${b}：
${c}
这一点暂时不必给出答案，先让它在场景里自然出现两三次，读者的注意力会自己聚拢过来。

相关线索
· 与「${pick(['主角的来历', '那件旧物', '第一次共鸣', '沉默的旁观者', '一场未完成的仪式'], s + 7)}」存在弱关联
· 时间上早于故事开端，但不早于主要角色的出生
· 至少有两方对它持有互相冲突的解释`;
}

function genPromptBody(cat, name) {
  const map = {
    '写作': `你是一位中文小说作者。请依据以下要求完成写作任务。

作品：《{作品名}》（{题材}）
已知设定：
{设定}

任务：${name}
参考上下文：
{上下文}

要求：
1. 直接进入正文，不要总结、不要解释你的做法
2. 保持与上文一致的叙述人称与节奏
3. 场景中至少包含一个具体的物理动作与一处感官细节
4. 篇幅约 {字数} 字

若涉及改写，只输出改写后的文字。`,

    '设定': `你是一位世界观架构师。请为以下作品补充设定。

作品：《{作品名}》（{题材}）
已有设定：
{设定}

任务：${name}
请生成 {数量} 条，每条包含：名称、一句话定义、三条边界条件、以及它在故事中可能引发的冲突。

要求：
1. 避免与已有设定重复或冲突
2. 边界条件要具体到可以被违反，否则不构成张力
3. 用简体中文，条目之间用空行分隔`,

    '结构': `你是一位故事结构编辑。请为《{作品名}》规划结构。

题材：{题材}
主题线索：
{上下文}

现有设定：{设定}

任务：${name}
请给出 {数量} 个结构节点，每节格式为：
序号. 节点标题 —— 该节承担的叙事任务，以及它如何推动主角偏离原有的平衡

要求：
1. 前四分之一建立常态与裂痕，中段制造不可逆的代价
2. 每个节点都要能对应到具体场景，而非抽象概括
3. 因果链要完整，避免靠巧合推进`,

    '审查': `你是一位严谨的文稿审校。请对照设定检查正文。

设定：
{设定}

待审正文：
{正文}

任务：${name}
请逐条列出问题，每条包含：问题位置（引用原文片段）、问题类型、为什么是问题、建议的修改方向。

重点检查：
1. 人名、称谓、身份是否前后一致
2. 是否违反了已声明的规则
3. 时间与空间是否自洽
4. 是否存在情绪跳跃或动机缺失

若无问题，直接说明未发现矛盾。`
  };
  return map[cat] || map['写作'];
}
