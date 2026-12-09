/* ============================================================
   03b — AI 面板 / 候选 / 控制台
   ============================================================ */

/* ---------- AI 面板容器：每个视图都可挂载 ---------- */
const _aiActivity = { active:new Map(), last:null, timer:null, marker:null, target:null };
const AI_ACTIVITY_LABELS = {
  agent:['结合当前作品和对话组织回复','[data-agent-current-reply], #agent-body'],
  setting:['生成故事设定','[data-flow-tab="setting"]'], outline:['整理全书大纲','[data-flow-tab="outline"]'],
  chapters:['拆分每章情节','[data-flow-tab="chapters"]'], body:['撰写章节正文','[data-flow-tab="body"]'],
  'memory-summary':['提取已写正文里的情节','#flow-progress'],
  'quality-review':['逐段核对正文和设定','#rv-run, #w-body'], revision:['生成指定段落的修订','#ar-result, #w-body, #agent-body'],
  continue:['接着当前章节写','#w-body'], chapterplan:['整理当前章细纲','#w-title'],
  naming:['拟定标题','#w-title'], 'connection-test':['测试模型连接','#ai-test'],
  'import-analysis':['从导入的正文提取设定','#view-import'],
  'timeline-refinement':['核对时间线证据','#view-timeline'],
  'relation-refinement':['核对人物关系证据','#view-world'],
  entities:['整理创作候选','#view-assistant .assistant-stream, #agent-body']
};

function aiActivityRender() {
  const marker=_aiActivity.marker;
  if(!marker)return;
  const current=[..._aiActivity.active.values()].at(-1)||_aiActivity.last;
  const show=current&&(current.owner==null||S.novel?.id===current.owner);
  const wasVisible=!marker.hidden&&Boolean(_aiActivity.target);
  marker.hidden=!show;
  _aiActivity.target?.classList.remove('ai-action-target');
  _aiActivity.target=null;
  if(!show)return;
  const [cursor,caption]=marker.children;
  if(caption.textContent!==current.label)caption.textContent=current.label;
  const selector=current.selector||'';
  const target=selector&&selector.split(',').flatMap(part=>[...document.querySelectorAll(part.trim())]).find(node=>{
    const r=node.getBoundingClientRect();
    return node.checkVisibility?.()!==false&&r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;
  });
  const visible=Boolean(target);
  cursor.hidden=!visible;
  if(visible){
    const rect=target.getBoundingClientRect();
    _aiActivity.target=target;
    target.classList.add('ai-action-target');
    cursor.classList.toggle('ai-action-moving',wasVisible);
    cursor.style.transform=`translate3d(${Math.max(4,Math.min(rect.left-7,innerWidth-28))}px,${Math.max(6,Math.min(rect.top+8,innerHeight-35))}px,0)`;
  }
}

function aiActivityBegin(req) {
  if(typeof document==='undefined'||typeof S==='undefined'||typeof window==='undefined'||typeof window.addEventListener!=='function'||typeof document.body?.append!=='function')return ()=>{};
  if(!_aiActivity.marker){
    const marker=document.createElement('div');
    marker.id='ai-action-marker';marker.hidden=true;
    marker.innerHTML='<span class="ai-action-cursor" aria-hidden="true"></span><span class="ai-action-caption" role="status"></span>';
    document.body.append(marker);_aiActivity.marker=marker;
    document.addEventListener('novel-view-change',aiActivityRender);
    window.addEventListener('resize',aiActivityRender);
    window.addEventListener('scroll',aiActivityRender,{capture:true,passive:true});
  }
  const key=Symbol(), [label,selector]=AI_ACTIVITY_LABELS[req.activity||req.purpose||req.intent]||['正在生成内容','#stream-text'];
  const task={label:req.activityLabel||label,selector:req.activityTarget||selector,owner:req.novelId??S.novel?.id};
  _aiActivity.active.set(key,task);
  aiActivityRender();
  return outcome=>{
    _aiActivity.active.delete(key);
    aiActivityNote(task.owner,outcome,task.selector);
  };
}

function aiActivityNote(owner,label,selector) {
  if(!_aiActivity.marker)return;
  clearTimeout(_aiActivity.timer);
  _aiActivity.last={owner,label,selector};
  aiActivityRender();
  _aiActivity.timer=setTimeout(()=>{_aiActivity.last=null;aiActivityRender();},2100);
}

function aiPanel(opts) {
  const { title = 'AI 助手', actions = [], footer = '' } = opts;
  return `<aside class="aside">
    <div class="aside-head">
      <span style="color:var(--gild)">${ICO.spark}</span>
      <span>${esc(title)}</span>
      <button class="btn btn-sm btn-ghost aside-toggle" type="button" aria-label="展开或收起 AI 面板" aria-expanded="false" onclick="toggleAISidebar(this)">展开</button>
    </div>
    <div class="aside-body" id="ai-panel-body">${actions.length ? chipsHtml(actions) + footer : footer}</div>
  </aside>`;
}

// Views remain mounted while hidden; never resolve a panel through the whole document.
function aiPanelBody(view = S.view) {
  const scope = typeof view === 'string' ? $('#view-' + view) : view;
  return scope ? $('#ai-panel-body', scope) : null;
}

function chipsHtml(chips) {
  return `<div class="sec-head"><span class="sec-title">快捷生成</span></div>
    <div class="chips" style="margin-bottom:18px">
      ${chips.map(c => `<button class="chip" data-aichip="${esc(c.act)}">
        ${ICO.spark}${esc(c.label)}</button>`).join('')}
    </div>`;
}

/* ---------- 候选区渲染 ---------- */
function candsHtml(cands, opts = {}) {
  if (!cands || !cands.length) return '';
  const { idPrefix = 'cand' } = opts;
  return cands.map((c, i) => `
    <div class="cand ${c.state === 'applied' ? 'applied' : c.state === 'rejected' ? 'rejected' : ''}"
         data-cand="${idPrefix}-${i}" id="${idPrefix}-${i}">
      <div class="cand-label">
        <span class="n">${i + 1}</span>
        <span>${esc(c.label || '候选 ' + (i + 1))}</span>
      </div>
      <div class="cand-text">${esc(c.text)}</div>
      <div class="cand-acts">
        <button class="btn btn-primary btn-sm" data-cand-apply="${idPrefix}-${i}">${ICO.check}采用</button>
        <button class="btn btn-sm" data-cand-copy="${idPrefix}-${i}">复制</button>
        <button class="btn btn-ghost btn-sm" data-cand-drop="${idPrefix}-${i}">弃用</button>
      </div>
    </div>`).join('');
}

/* ---------- 生成态 ---------- */
function genStatusHtml(label) {
  return `<div class="gen-status">
    <span class="pulse-dots"><i></i><i></i><i></i></span>
    <span>${esc(label || '正在生成')}</span>
  </div>
  <div class="gen-bar"><i style="width:15%"></i></div>`;
}

function streamingCandHtml() {
  return `<div class="cand streaming" id="stream-cand">
    <div class="cand-label"><span class="n">1</span><span>生成中</span></div>
    <div class="cand-text" id="stream-text"></div>
  </div>`;
}

/* ---------- 核心：执行一次 AI 生成并流式渲染 ---------- */
/**
 * @param {object} cfg
 *   container  — 渲染目标元素（.cand-text 或整块）
 *   intent     — continue|polish|expand|condense|outline|review|character|...
 *   ctx        — 上下文对象
 *   onDone     — (text) => void
 *   label      — 状态文案
 */
async function runAI(cfg) {
  if (AI.busy) { toast('正在生成中，请稍候', 'err'); return; }
  if (!S.ai.on) { toast('AI 功能已关闭，请在设置中开启', 'err'); return; }
  AI.busy = true;
  AI.abort = null;
  if (typeof aiNotifyState === 'function') aiNotifyState();
  const { container, intent, ctx = {}, label, onChunk, onDone } = cfg;
  let textEl = null;
  const statusEl = cfg.statusEl ? $(cfg.statusEl) : null;
  let acc = '';
  try {
    // 准备、输出和采纳收尾共享同一把锁，任一步失败都能恢复。
    const req = await buildRequest(intent, ctx);
    if (!req) return;
    if (container) {
      container.innerHTML = streamingCandHtml();
      textEl = $('#stream-text', container);
    }
    if (statusEl) statusEl.innerHTML = genStatusHtml(label || req.label);
    const full = await aiGenerate(req, (chunk, all) => {
      acc = all;
      if (textEl) {
        textEl.textContent = all;
        const sc = textEl.closest('.editor-scroll') || textEl.parentElement;
        if (sc && cfg.autoscroll !== false) sc.scrollTop = sc.scrollHeight;
      }
      onChunk && onChunk(chunk, all);
    });
    acc = full || acc;
    if (statusEl) statusEl.innerHTML = '';
    if (container) container.innerHTML = '';
    if (acc && onDone) await onDone(acc);
    return acc;
  } catch (err) {
    if (container) container.innerHTML = '';
    if (statusEl) statusEl.innerHTML = '';
    toast('生成失败：' + (err.message || '未知错误'), 'err');
    return;
  } finally {
    AI.busy = false;
    if (typeof aiNotifyState === 'function') aiNotifyState();
  }
}

/* ---------- 请求构建：意图 → prompt + 本地文本 ---------- */
async function buildRequest(intent, ctx = {}) {
  const ownerId = ctx.novelId ?? S.novel?.id;
  const chapterId = ctx.chapterId ?? (S.chapter && S.chapter.novelId === ownerId ? S.chapter.id : undefined);
  const genre = (S.novel && S.novel.genre) || '玄幻';
  const novelTitle = (S.novel && S.novel.title) || '未命名作品';
  const profile = S.novel && S.novel.generation || {};
  const sys = `你是一位严谨的中文小说协作作者，正在协助创作《${novelTitle}》（${genre}题材）。要求：文风统一，重视叙事节奏与画面感，避免陈词滥调，不擅自变更既有设定。\n${typeof writingGuide === 'function' ? writingGuide(profile, intent) : ''}`;

  const formalEntities = typeof confirmedEntities === 'function'
    ? confirmedEntities(S.entities)
    : (Array.isArray(S.entities) ? S.entities.filter(e => e && e.status !== 'candidate' && e.status !== 'rejected' && e.authority !== 'candidate_reference' && e.authority !== 'ai_unverified' && !(e.origin === 'ai_extracted' && e.authority !== 'user_confirmed' && e.status !== 'confirmed')) : []);
  const worldBrief = formalEntities.slice(0, 8)
    .map(e => `${e.name}（${kindLabel(e.kind)}）`).join('、') || '（暂无）';

  const shared = ownerId && typeof buildNovelContext === 'function' ? await buildNovelContext(ownerId, {purpose:intent, chapterId, query:ctx.prompt || ctx.selection || ctx.chapterTitle || '', phase:intent === 'review' ? 'end' : 'start'}) : null;
  const base = { ...ctx, purpose:ctx.purpose||intent, system: sys + (shared ? '\n\n' + shared.text : ''), genre, novelTitle, novelId:ownerId,chapterId,
    contextMetadata:shared ? {sources:shared.sources, budget:shared.budget} : null };

  if (AI.cfg.provider !== 'openai-compatible') {
    if (intent === 'notes-tidy') {
      const paragraphs = String(ctx.selection || ctx.content || '').replace(/\r\n?/g, '\n')
        .split(/\n\s*\n/).map(block => block.split('\n').map(line => line.trim()).join('\n').trim()).filter(Boolean);
      if (!paragraphs.length) { toast('没有可整理的资料，请先添加内容。', 'warn'); return null; }
      return { ...base, label: '正在整理已有资料', localText: [...new Set(paragraphs)].join('\n\n'), step: 4, delay: 8 };
    }
    if (['note-expand', 'entity-expand', 'prompt-run'].includes(intent)) {
      toast('此操作需要连接 AI 模型，请到设置中配置兼容 API 接口后再试。', 'warn');
      return null;
    }
  }

  // 旧入口也必须提交对应任务及原文，不能落入“生成设定”的默认分支。
  if (AI.cfg.provider === 'openai-compatible') {
    const source = ctx.selection || ctx.content || '';
    const extra = ctx.prompt ? `\n\n作者要求：\n${ctx.prompt}` : '';
    if (intent === 'entity-expand' || intent === 'note-expand') {
      base.user = `扩展${intent === 'entity-expand' ? kindLabel(ctx.kind) + '「' + (ctx.entityName || '') + '」的设定' : '资料「' + (ctx.noteTitle || '') + '」'}，保留既有事实，补充具体信息、限制和情节用途，只输出修改后的完整内容。\n\n原始内容：\n${source}${extra}`;
      return base;
    }
    if (intent === 'notes-tidy') {
      base.user = `整理下列已有资料，归并重复信息，保留冲突或待确认之处，不编造新事实。输出有层次、可直接保存的资料。\n\n已有资料：\n${source}${extra}`;
      return base;
    }
    if (intent === 'prompt-run') {
      base.user = `按作者给出的写作任务执行，遵守已确认的作品事实。\n\n作者任务：\n${ctx.prompt || ctx.selection || ''}\n\n当前正文：\n${ctx.content || '（暂无）'}`;
      return base;
    }
  }

  switch (intent) {
    case 'continue': {
      const content = ctx.content || '';
      const tail = content.slice(-1200);
      const target = ctx.targetWords || 400;
      base.label = '正在续写';
      base.user = `请基于以下已写内容，续写约 ${target} 字。不要总结、不要收尾，直接进入正文。\n\n已知设定：${worldBrief}\n\n已写内容：\n${tail || '（本章尚未开始）'}`;
      base.localText = genContinue({ ...base, content, targetWords: target });
      base.step = 2; base.delay = 18;
      break;
    }
    case 'polish':
      base.label = '正在润色';
      base.user = `润色以下文字，保留原意，提升画面感与节奏：\n\n${ctx.selection || ''}`;
      base.localText = genPolish(base);
      base.step = 2; base.delay = 16;
      break;
    case 'expand':
      base.label = '正在扩写';
      base.user = `将以下片段扩写至约 ${ctx.targetWords || 300} 字，补充细节，不改变情节：\n\n${ctx.selection || ''}`;
      base.localText = genExpand(base);
      base.step = 2; base.delay = 16;
      break;
    case 'condense':
      base.label = '正在精简';
      base.user = `精简以下文字，保留关键信息与张力：\n\n${ctx.selection || ''}`;
      base.localText = genCondense(base);
      base.step = 2; base.delay = 16;
      break;
    case 'outline':
      base.label = '正在构思大纲';
      base.user = `为《${novelTitle}》（${genre}）设计一个 ${ctx.count || 8} 节的故事大纲。每节包含标题与一句核心内容。\n\n主题：${ctx.premise || '（未填写）'}`;
      base.localText = genLocalOutline({ ...base, theme: novelTitle, count: ctx.count || 8 });
      base.step = 3; base.delay = 14;
      break;
    case 'chapterplan':
      base.label = '正在拆解章节';
      base.user = `为「${ctx.chapterTitle || '本章'}」设计写作细纲。`;
      base.localText = genChapterPlan(base);
      base.step = 3; base.delay = 14;
      break;
    case 'review': {
      base.label = '正在审校';
      const rules = formalEntities.map(e => `${e.name}（${kindLabel(e.kind)}）：${e.description || '暂无描述'}`).join('\n');
      base.user = `请检查下列正文与已知设定之间的矛盾，以及正文自身的时间、人物动机和因果问题。引用相关原文，说明理由并给出最小修改建议。信息不足时明确标记“无法确认”，不要编造额外设定。${ctx.focus ? '\n本次重点：' + ctx.focus : ''}\n\n已知设定：\n${rules || '（暂无）'}\n\n待检查正文：\n${ctx.content || '（暂无正文）'}`;
      const issues = genReview({
        content: ctx.content || '',
        entities: formalEntities
      });
      base.localText = issues.map(i => `【${i.level === 'warn' ? '注意' : '提示'}】${i.title}\n${i.desc}`).join('\n\n');
      base.step = 4; base.delay = 12;
      base.issues = issues;
      break;
    }
    case 'naming':
      base.label = '正在构思名称';
      base.user = `为${genre}小说构思 ${ctx.count || 6} 个${ctx.what || '章节标题'}。`;
      base.localText = genNames(genre, ctx.what || '章节标题', ctx.count || 6, ctx.seed);
      base.step = 3; base.delay = 22;
      break;
    default: {
      // 生成世界实体
      const kind = intent;
      const count = ctx.count || 4;
      base.label = '正在生成设定';
      base.user = `为《${novelTitle}》设计 ${count} 个${kindLabel(kind)}条目，包含描写与叙事作用。`;
      const ents = genEntities({ novelTitle, premise: ctx.premise }, kind, count);
      base.localText = ents.map(e => `${e.name}\n${e.description}`).join('\n\n———\n\n');
      base.step = 3; base.delay = 14;
      base.entities = ents;
      break;
    }
  }
  return base;
}

/* 名称生成器 */
function genNames(genre, what, count, seed) {
  if (typeof genEnglish === 'function' && genEnglish()) return genNamesEn(count, what + genre + (seed || ''));
  const heads = ['沉','碎','旧','无','断','长','白','青','寒','归'];
  const tails = ['钟','渡','巷','帖','律','照','尘','引','辞','序'];
  const out = [];
  const s = hashStr(what + genre + (seed || ''));
  for (let i = 0; i < count; i++) {
    const k = Math.abs(s + i * 53);
    out.push(heads[k % heads.length] + tails[(k + 3) % tails.length]);
  }
  return out.map((n, i) => `${i + 1}. ${n}`).join('\n');
}

function kindLabel(k) {
  return ({ character:'人物', faction:'势力', location:'地点', item:'物品', rule:'规则',
            event:'事件', note:'资料', outline:'大纲' })[k] || k;
}

/* ---------- 解析本地生成结果 → 结构化 ---------- */
function parseEntityBlocks(text) {
  return text.split(/\n—{3,}\n/).map(blk => {
    const lines = blk.trim().split('\n');
    const name = lines[0].trim();
    const description = lines.slice(1).join('\n').trim();
    return { name, description };
  }).filter(x => x.name);
}

/* ---------- 全局 AI 控制台 ---------- */
function openAIConsole() {
  const d = $('#dialog-ai');
  const novelName = S.novel ? S.novel.title : '（未选择作品）';
  d.innerHTML = `
    <div class="dialog-head">
      <span style="color:var(--gild);display:flex">${ICO.spark}</span>
      <h2>AI 控制台 · ${esc(novelName)}</h2>
      <button class="x" id="ai-x">×</button>
    </div>
    <div class="dialog-body">
      <div class="ai-hint" style="margin-bottom:16px">
        ${ICO.spark}
        <span>用日常语言描述你的需求，AI 会判断该生成什么。例如「帮我构思三个反派」「把第二章扩写到 2000 字」。</span>
      </div>

      <div class="field">
        <label class="label">你想让 AI 做什么</label>
        <textarea class="textarea" id="ai-console-input" rows="3"
          placeholder="例如：为这部剧设计三条支线，并说明各自在第几节收束"></textarea>
      </div>

      <div class="chips" style="margin-bottom:18px">
        ${[['设计三个有分量的反派','character'],
           ['为下一章写细纲','chapterplan'],
           ['续写当前章节 600 字','continue'],
           ['检查全书的设定矛盾','review'],
           ['给这个章节取个标题','naming']]
          .map(([t]) => `<button class="chip" data-aiq="${esc(t)}">${ICO.spark}${esc(t)}</button>`).join('')}
      </div>

      <div id="ai-console-out"></div>
    </div>
    <div class="dialog-foot">
      <button class="btn" id="ai-close">关闭</button>
      <button class="btn btn-ai" id="ai-run">${ICO.spark}生成</button>
    </div>`;

  $('#mask-ai').classList.add('on');
  $('#ai-x').onclick = $('#ai-close').onclick = () => $('#mask-ai').classList.remove('on');

  $$('[data-aiq]', d).forEach(b => b.onclick = () => {
    $('#ai-console-input').value = b.dataset.aiq;
    $('#ai-console-input').focus();
  });

  $('#ai-run').onclick = async () => {
    const q = dv('#ai-console-input');
    if (!q) { toast('请先描述你的需求', 'err'); return; }
    const intent = parseIntent(q);
    const out = $('#ai-console-out');
    await runAI({
      container: out,
      intent,
      ctx: {
        content: S.chapter ? S.chapter.content : '',
        selection: S.chapter ? S.chapter.content : '',
        chapterTitle: S.chapter ? S.chapter.title : '',
        targetWords: pick((q.match(/(\d+)\s*字/) || [])[1] ? [+q.match(/(\d+)\s*字/)[1]] : [400], 0),
        count: (q.match(/(\d+)\s*(个|条|节)/) || [])[1] ? +q.match(/(\d+)\s*(个|条|节)/)[1] : 4,
        prompt: q
      },
      label: '正在理解你的需求',
      onDone: (text) => {
        out.innerHTML = `<div class="sec-head"><span class="sec-title">生成结果</span>
          <button class="btn btn-sm" id="ai-copy">复制</button></div>
          <div class="card" style="white-space:pre-wrap;font-size:13.5px;line-height:1.85">${esc(text)}</div>`;
        $('#ai-copy').onclick = () => copyText(text);
      }
    });
  };

  setTimeout(() => $('#ai-console-input').focus(), 80);
}

/* ---------- 复制 ---------- */
function copyText(t) {
  navigator.clipboard.writeText(t)
    .then(() => toast('已复制到剪贴板', 'ok'))
    .catch(() => toast('复制失败，请手动选择', 'err'));
}
