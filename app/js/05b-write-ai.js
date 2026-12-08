/* ============================================================
   05b — 写作区的 AI 交互
   选区浮条 / AI 动作分发 / 候选落笔 / 版本历史
   ============================================================ */

/* ---------- 选区浮条 ---------- */
let _selCtx = null;

function onSelectForAI(body) {
  const menu = $('#selmenu');

  const hide = () => menu.classList.remove('show');

  body.addEventListener('mouseup', () => {
    setTimeout(() => {
      const s = body.selectionStart, e = body.selectionEnd;
      if (e - s < 2) { hide(); return; }
      _selCtx = { start: s, end: e, text: body.value.slice(s, e), original: body.value,
        novelId: S.novel?.id, chapterId: S.chapter?.id };
      const r = rangeRect(body, s, e);
      menu.style.left = Math.min(r.left, window.innerWidth - 330) + 'px';
      menu.style.top  = Math.max(10, r.top - 46) + 'px';
      menu.classList.add('show');
    }, 10);
  });

  body.addEventListener('keyup', () => {
    const s = body.selectionStart, e = body.selectionEnd;
    if (e - s >= 2) return;
    hide();
  });
  body.addEventListener('blur', () => setTimeout(hide, 180));
  body.addEventListener('scroll', hide);

  $$('#selmenu [data-sel]').forEach(b => b.onclick = () => {
    hide();
    if (!_selCtx) return;
    if (b.dataset.sel === 'agent') {
      if (typeof agentFocusWithSelection === 'function') {
        agentFocusWithSelection(_selCtx);
      } else if (typeof agentToggle === 'function') {
        agentToggle(true);
      }
      return;
    }
    if (b.dataset.sel === 'visualize') {
      if (typeof openSceneVisualizerDialog === 'function') {
        openSceneVisualizerDialog(S.chapter, _selCtx.text);
      }
      return;
    }
    applySelectionAI(b.dataset.sel, _selCtx);
  });
}

/* 计算选区的屏幕位置（用镜像元素，textarea 没有 range rect） */
function rangeRect(ta, start, end) {
  const div = document.createElement('div');
  const cs = getComputedStyle(ta);
  ['fontFamily','fontSize','fontWeight','lineHeight','letterSpacing','padding','border','width','boxSizing','whiteSpace','wordWrap']
    .forEach(k => div.style[k] = cs[k]);
  div.style.position = 'absolute';
  div.style.visibility = 'hidden';
  div.style.whiteSpace = 'pre-wrap';
  div.style.wordWrap = 'break-word';
  div.style.height = 'auto';
  div.style.top = '0'; div.style.left = '-9999px';

  const before = ta.value.slice(0, start);
  const sel = ta.value.slice(start, end);
  div.textContent = before;
  const span = document.createElement('span');
  span.textContent = sel;
  div.appendChild(span);
  document.body.appendChild(div);

  const taRect = ta.getBoundingClientRect();
  const spRect = span.getBoundingClientRect();
  const dRect = div.getBoundingClientRect();
  const lineH = parseFloat(cs.lineHeight) || 26;
  const out = {
    left: taRect.left + (spRect.left - dRect.left),
    top: taRect.top + (spRect.top - dRect.top) + (spRect.height > lineH * 1.6 ? lineH * 1.5 : 0)
  };
  document.body.removeChild(div);
  return out;
}

/* ---------- 选区 AI：润色 / 扩写 / 精简 / 续写 ---------- */
async function applySelectionAI(kind, ctx) {
  const ch = S.chapter;
  if (!ch) return;
  const body = $('#w-body');
  const panel = aiPanelBody('write');
  if (!panel) return;
  const original = ctx.original ?? body.value;
  if ((ctx.novelId != null && ctx.novelId !== ch.novelId) ||
      (ctx.chapterId != null && ctx.chapterId !== ch.id) ||
      original !== body.value || original.slice(ctx.start, ctx.end) !== ctx.text) {
    toast('原选区已经变化，请重新选择。', 'err'); return;
  }
  const target = { novelId: ch.novelId, chapterId: ch.id, original, body };

  const labelMap = { rewrite:'润色', expand:'扩写', condense:'精简', continue:'续写' };
  const intentMap = { rewrite:'polish', expand:'expand', condense:'condense', continue:'continue' };

  const sec = document.createElement('div');
  sec.innerHTML = `<div class="sec-head"><span class="sec-title">${labelMap[kind]}结果</span>
      <button class="btn btn-sm btn-ghost" id="sel-clear">清除</button></div>
    <div class="card" style="padding:12px;margin-bottom:10px;font-size:12.5px;line-height:1.7;color:var(--ink-mute);max-height:110px;overflow:auto">
      ${esc(ctx.text).replace(/\n/g,'<br>')}
    </div>
    <div id="sel-out"></div>`;
  panel.prepend(sec);
  $('#sel-clear', sec).onclick = () => sec.remove();
  panel.scrollTop = 0;

  const out = $('#sel-out', sec);
  await runAI({
    container: out,
    intent: intentMap[kind],
    ctx: {
      selection: ctx.text,
      content: original,
      targetWords: kind === 'expand' ? Math.max(200, Math.round(ctx.text.length * 1.8)) : 400
    },
    label: '正在' + labelMap[kind],
    onDone: (text) => {
      out.innerHTML = candsHtml([{ text, label: labelMap[kind] + '候选' }], { idPrefix: 'sel' });
      bindCand(out, t => applyWriteCandidate(target, {
        original, start: kind === 'continue' ? ctx.end : ctx.start, end: ctx.end,
        text: kind === 'continue' ? (original[ctx.end - 1] === '\n' ? '' : '\n\n') + t : t
      }));
      sec.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });
}

async function applyWriteCandidate(target, candidate) {
  const current = () => {
    const ch = S.chapter;
    if (S.novel?.id !== target.novelId || ch?.id !== target.chapterId ||
        ch.novelId !== target.novelId || !target.body.isConnected || $('#w-body') !== target.body) {
      throw new Error('原章节或编辑位置已经变化，请回到原章节后重新生成，或复制候选手动合并。');
    }
    COLLAB.applyText(candidate, ch.content || '');
    return { ch, content: COLLAB.applyText(candidate, target.body.value) };
  };
  const initial = current();
  const saved = await dbGet('chapters', target.chapterId);
  if (!saved || saved.novelId !== target.novelId) throw new Error('原章节已删除，候选未写入。');
  current();
  await snapshot({ ...initial.ch, content: target.original });
  // Snapshot persistence yields; check the live buffer again before replacing anything.
  const { ch, content } = current();
  target.body.value = content;
  ch.content = content;
  ch.aiTouched = true;
  if (ch.status === 'draft') ch.status = 'writing';
  const count = $('#w-count'), status = $('#w-status');
  if (count) count.textContent = wordCount(content) + ' 字';
  if (status) status.textContent = statusText(ch.status);
  markDirty();
  scheduleSave(ch,'content','status','aiTouched');
  toast('已写入正文', 'ok');
}

/* ---------- 候选按钮绑定 ---------- */
function bindCand(scope, onApply) {
  $$('[data-cand-apply]', scope).forEach(b => b.onclick = async () => {
    const card = $('#' + b.dataset.candApply, scope) || $('#' + b.dataset.candApply);
    if (!card || b.disabled || card.classList.contains('applied')) return;
    const t = $('.cand-text', card).textContent;
    b.disabled = true;
    try {
      if (onApply && await onApply(t) === false) return;
      card.classList.add('applied');
    } catch (e) {
      toast(e.message || '采用失败，候选已保留。', 'err');
    } finally {
      if (!card.classList.contains('applied')) b.disabled = false;
    }
  });

  $$('[data-cand-copy]', scope).forEach(b => b.onclick = () => {
    const card = $('#' + b.dataset.candCopy, scope) || $('#' + b.dataset.candCopy);
    if (card) copyText($('.cand-text', card).textContent);
  });

  $$('[data-cand-drop]', scope).forEach(b => b.onclick = () => {
    const card = $('#' + b.dataset.candDrop, scope) || $('#' + b.dataset.candDrop);
    if (card) card.classList.add('rejected');
  });
}

/* ---------- 写作区 AI 动作分发 ---------- */
async function runWriteAI(act) {
  const panel = aiPanelBody('write');
  if (!panel) { toast('请先进入写作区', 'err'); return; }
  const ch = S.chapter;
  if (!ch) { toast('请先选择章节', 'err'); return; }
  const body = $('#w-body');
  const original = body?.value ?? ch.content;
  const target = { novelId: ch.novelId, chapterId: ch.id, original, body };

  const titles = {
    continue: '续写本章', chapterplan: '本章细纲',
    review: '一致性检查', naming: '章节命名'
  };

  const sec = document.createElement('div');
  sec.innerHTML = `<div class="sec-head"><span class="sec-title">${titles[act] || act}</span>
      <button class="btn btn-sm btn-ghost" data-clr>清除</button></div>
    <div id="wai-out-${uid()}"></div>`;
  panel.prepend(sec);
  sec.querySelector('[data-clr]').onclick = () => sec.remove();
  const out = sec.querySelector('div[id^="wai-out"]');
  panel.scrollTop = 0;

  if (act === 'naming') {
    const originalTitle = ch.title;
    const list = genNames(S.novel.genre, '章节标题', 6, ch.content || ch.title)
      .split('\n').map(l => l.replace(/^\d+\.\s*/, '')).filter(Boolean);
    out.innerHTML = `<div class="chips" style="margin-bottom:4px">
      ${list.map(n => `<button class="chip" data-name="${esc(n)}">${ICO.spark}${esc(n)}</button>`).join('')}
    </div>`;
    $$('[data-name]', out).forEach(b => b.onclick = async () => {
      if (b.disabled) return;
      b.disabled = true;
      try {
        const saved = await dbGet('chapters', ch.id);
        const live = S.chapter;
        if (!saved || saved.novelId !== target.novelId || S.novel?.id !== target.novelId || live?.id !== ch.id) {
          throw new Error('原章节或编辑位置已经变化，请回到原章节后重新选择名称。');
        }
        if (live.title !== originalTitle && live.title !== b.dataset.name) throw new Error('章节标题已经变化，请重新生成名称。');
        live.title = b.dataset.name;
        $('#w-title').value = live.title;
        markDirty(); scheduleSave(live,'title');
        if (await saveChapter(live, true, new Set(['title'])) === false) {
          if (typeof cancelEditorSave === 'function') cancelEditorSave(live.id);
          throw new Error('原章节已删除。');
        }
        await flushEditor(live);
        toast('已改为「' + live.title + '」', 'ok');
        sec.remove();
      } catch (e) {
        toast(e.message || '名称保存失败。', 'err'); b.disabled = false;
      }
    });
    return;
  }

  if (act === 'chapterplan') {
    out.innerHTML = genChapterPlan({ chapterTitle: ch.title, beats: 4 })
      .split('\n').filter(Boolean)
      .map((l, i) => `<div class="node" style="padding:9px 0">
          <div class="node-num">${i + 1}</div>
          <div class="node-body"><p style="font-size:12.5px;line-height:1.7">${esc(l.replace(/^[-·•]\s*/, ''))}</p></div>
        </div>`).join('');
    return;
  }

  if (act === 'review') {
    const issues = genReview({ content: ch.content, entities: S.entities });
    if (!issues.length) {
      out.innerHTML = `<div class="ai-hint">${ICO.check}<span>未发现明显矛盾。继续积累内容后再检查会更准确。</span></div>`;
      return;
    }
    out.innerHTML = issues.map(i => `
      <div class="issue ${i.level === 'warn' ? 'warn' : 'info'}">
        <div class="issue-ico">${i.level === 'warn' ? ICO.warn : ICO.info}</div>
        <div class="issue-body">
          <b>${esc(i.title)}</b>
          <p>${esc(i.desc)}</p>
        </div>
      </div>`).join('');
    return;
  }

  // continue —— 生成正文候选
  await runAI({
    container: out,
    intent: 'continue',
    ctx: { content: original, targetWords: 450 },
    label: '正在续写',
    onDone: (text) => {
      out.innerHTML = candsHtml([{ text, label: '续写候选' }], { idPrefix: 'wcand' });
      bindCand(out, t => applyWriteCandidate(target, {
        original, start: original.length, end: original.length,
        text: (original && !original.endsWith('\n') ? '\n\n' : '') + t
      }));
    }
  });
}

/* ---------- 版本历史 ---------- */
async function historyDialog(ch) {
  const revs = (await dbBy('revisions', 'chapterId', ch.id))
    .sort((a, b) => (b.at || 0) - (a.at || 0));

  openDialog({
    title: '历史版本 · ' + (ch.title || ''),
    wide: true,
    okText: '关闭',
    body: revs.length ? `
      <div style="display:grid;gap:8px">
        ${revs.map(r => `
          <div class="card" style="padding:12px;display:flex;align-items:center;gap:12px">
            <div style="flex:1;min-width:0">
              <div style="font-size:13px;font-weight:600">${fmtDate(r.at)}</div>
              <div style="font-size:12px;color:var(--ink-mute)">${fmtNum(r.wordCount || wordCount(r.content))} 字</div>
            </div>
            <button class="btn btn-sm" data-prev="${r.id}">预览</button>
            <button class="btn btn-sm btn-primary" data-restore="${r.id}">恢复</button>
          </div>`).join('')}
      </div>` : emptyBox(ICO.hist, '暂无历史版本', '章节保存时会自动留存快照。'),
    onOk: () => {}
  });
  const dialogVersion = typeof _dialogVersion === 'number' ? _dialogVersion : null;

  $$('[data-prev]').forEach(b => b.onclick = () => {
    const r = revs.find(x => x.id === +b.dataset.prev);
    if (r) previewText('版本预览 · ' + fmtDate(r.at), r.content);
  });

  $$('[data-restore]').forEach(b => b.onclick = async () => {
    const r = revs.find(x => x.id === +b.dataset.restore);
    if (!r || b.disabled) return;
    b.disabled = true;
    const current = S.chapter, body = $('#w-body'), original = current?.content;
    const check = () => {
      if (S.novel?.id !== ch.novelId || S.chapter !== current || current?.id !== ch.id ||
          !body?.isConnected || $('#w-body') !== body) throw new Error('原章节或编辑位置已变化，请重新打开历史版本。');
      if (current.content !== original || body.value !== original) throw new Error('原文已经变化，未恢复历史版本，请重新选择。');
    };
    try {
      check();
      await flushEditor(current);
      check();
      const saved = await dbGet('chapters', ch.id);
      if (!saved || saved.novelId !== ch.novelId) throw new Error('原章节已删除，无法恢复。');
      await snapshot({ ...current, content: original });
      check();
      current.content = r.content;
      current.wordCount = wordCount(r.content);
      body.value = r.content;
      markDirty();
      scheduleSave(current,'content');
      if (await saveChapter(current, false, new Set(['content'])) === false) {
        if (current.content === r.content) { current.content = original; current.wordCount = wordCount(original); }
        if (body.value === r.content) body.value = original;
        if (typeof cancelEditorSave === 'function') cancelEditorSave(current.id);
        throw new Error('原章节已删除，无法恢复。');
      }
      await flushEditor(current);
      if (dialogVersion === null || dialogVersion === _dialogVersion) closeDialog();
      if (S.novel?.id === ch.novelId && S.chapter === current && S.view === 'write') renderView('write');
      toast('已恢复到 ' + fmtDate(r.at) + ' 的版本', 'ok');
    } catch (e) {
      toast(e.message || '恢复失败，当前内容已保留。', 'err');
    } finally { b.disabled = false; }
  });
}

function previewText(title, text) {
  openDialog({
    title, wide: true, okText: '关闭',
    body: `<div class="card" style="white-space:pre-wrap;font-size:13.5px;line-height:1.9;font-family:'Songti SC',serif;max-height:52vh;overflow:auto">${esc(text)}</div>`,
    onOk: () => {}
  });
}
