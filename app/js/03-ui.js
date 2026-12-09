/* ============================================================
   03 — UI 工具
   ============================================================ */

/* ---------- 图标 ---------- */
const ICO = {
  spark: '<svg width="16" height="16" class="spark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/></svg>',
  plus:  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  check: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>',
  x:     '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>',
  book:  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg>',
  layers:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5M2 12l10 5 10-5"/></svg>',
  text:  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
  world: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 010 18 15 15 0 010-18z"/></svg>',
  user:  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  pin:   '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></svg>',
  box:   '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/></svg>',
  scale: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M8 7h8M3 12l4 8 4-8M13 12l4 8 4-8"/></svg>',
  clock: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  search:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>',
  trash: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>',
  save:  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/></svg>',
  dl:    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><path d="M7 10l5 5 5-5M12 15V3"/></svg>',
  up:    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><path d="M17 8l-5-5-5 5M12 3v12"/></svg>',
  refresh:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.5 9a9 9 0 0114.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0020.5 15"/></svg>',
  hist:  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v5h5"/><path d="M3.05 13A9 9 0 106 5.3L3 8"/><path d="M12 7v5l4 2"/></svg>',
  flag:  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/></svg>',
  flow:  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="6" rx="1.5"/><rect x="14" y="15" width="7" height="6" rx="1.5"/><path d="M6.5 9v5a2 2 0 002 2h5.5"/></svg>',
  target:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/></svg>',
  wand:  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4V2M15 10V8M12.5 6.5H10.5M19.5 6.5h-2M4 20l9-9M17.8 8.2l2 2"/></svg>',
  warn:  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>',
  info:  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/></svg>',
  expand:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
  chevron:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
  arrow: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  edit:  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
  zen:   '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 00-2 2v3M21 8V5a2 2 0 00-2-2h-3M16 21h3a2 2 0 002-2v-3M3 16v3a2 2 0 002 2h3"/></svg>',
  image: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5L5 20"/></svg>',
  shield:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z"/></svg>',
  branch:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="9" r="2.5"/><path d="M6 8.5v7M6 12c0-2.5 2-3 10-3h-.5"/></svg>',
  globe: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 20V9"/></svg>',
  card:  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="10" r="2.5"/><path d="M8.5 16.5c.8-1.5 2-2.2 3.5-2.2s2.7.7 3.5 2.2"/></svg>',
  compass:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="16 8 14 14 8 16 10 10 16 8"/></svg>',
  palette:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 100 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.2 0-1.1.9-2 2-2h2.2A4.8 4.8 0 0021 11.7C21 6.9 17 3 12 3z"/><circle cx="7.5" cy="10.5" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="15" cy="8" r="1"/></svg>'
};

/* ---------- Toast ----------
   toast(msg, type, action)
   action = { label, run } —— 显示一个按钮，让「误操作」可以一键撤回，
   这样就不必在每个删除前都弹窗打断用户。                */
let _toastT = null;
function toast(msg, type, action) {
  const el = $('#toast');
  const ico = type === 'err' ? ICO.warn : type === 'ok' ? ICO.check : ICO.info;
  el.className = 'toast on' + (type ? ' ' + type : '') + (action ? ' with-act' : '');
  el.innerHTML = ico + '<span>' + esc(msg) + '</span>'
    + (action ? `<button class="toast-act" id="toast-act">${esc(action.label)}</button>` : '');
  clearTimeout(_toastT);

  if (action) {
    const b = $('#toast-act');
    if (b) {
      // 带撤销按钮时停留更久，给用户反应时间
      b.onclick = (e) => {
        e.stopPropagation();
        clearTimeout(_toastT);
        el.className = 'toast' + (type ? ' ' + type : '');
        action.run();
      };
      _toastT = setTimeout(() => { el.className = 'toast' + (type ? ' ' + type : ''); }, 6000);
    }
  } else {
    _toastT = setTimeout(() => { el.className = 'toast' + (type ? ' ' + type : ''); }, 2600);
  }
}

/* 删除 + 可撤销：先把整条记录留一份，撤销时原样写回（保留原 id）
   仅用于资料、模板、灵感、草稿、时间线这类可重建的数据；
   章节正文与「清空全部」仍然走二次确认，不在此列。 */
async function deleteWithUndo(store, id, label, view) {
  const rec = await dbGet(store, id);
  if (!rec) return;
  await dbDel(store, id);
  await loadNovelData();

  // 只在当前正停在该视图时才重绘，避免打断用户正在做的事
  const v = view || S.view;
  if (S.view === v) renderView(v);

  toast(`已删除${label ? '「' + label + '」' : ''}`, 'ok', {
    label: '撤销',
    run: async () => {
      await dbPut(store, rec);
      await loadNovelData();
      if (S.view === v) renderView(v);
      toast('已恢复', 'ok');
    }
  });
}

/* ---------- 弹窗 ---------- */
let _dlgOnOk = null;
let _dlgOnClose = null;
let _dialogVersion = 0;

function openDialog(opts) {
  const previousClose = _dlgOnClose;
  _dlgOnClose = null;
  if (previousClose) previousClose();
  const version = ++_dialogVersion;
  const {
    title, body, okText = '确定', cancelText = '取消',
    onOk, wide = false, okClass = 'btn-primary', hideOk = false
  } = opts;
  const d = $('#dialog');
  d.className = 'dialog' + (wide ? ' wide' : '');
  d.innerHTML = `
    <div class="dialog-head">
      <h2>${esc(title)}</h2>
      <button class="x" data-dlg-x>×</button>
    </div>
    <div class="dialog-body">${body}</div>
    ${hideOk ? '' : `<div class="dialog-foot">
      <button class="btn" data-dlg-cancel>${esc(cancelText)}</button>
      <button class="btn ${okClass}" data-dlg-ok>${esc(okText)}</button>
    </div>`}`;
  $('#mask').classList.add('on');
  _dlgOnOk = onOk || null;
  _dlgOnClose = opts.onClose || null;
  $$('[data-dlg-x],[data-dlg-cancel]', d).forEach(b =>
    b.onclick = () => closeDialog());
  const okBtn = $('[data-dlg-ok]', d);
  if (okBtn) okBtn.onclick = async () => {
    if (okBtn.disabled || version !== _dialogVersion) return;
    okBtn.disabled = true;
    try {
      const keep = onOk ? await onOk() : undefined;
      if (version !== _dialogVersion || keep === false) return;
      closeDialog();
    } catch (error) {
      toast(error.message || '保存失败，请重试。', 'err');
    } finally {
      okBtn.disabled = false;
    }
  };
  const first = $('input,textarea,select', d);
  if (first) setTimeout(() => first.focus(), 60);
}

function closeDialog() {
  ++_dialogVersion;
  $('#mask').classList.remove('on');
  _dlgOnOk = null;
  const onClose = _dlgOnClose;
  _dlgOnClose = null;
  if (onClose) onClose();
}

function toggleAISidebar(button) {
  const aside = button.closest('.aside');
  const open = aside.classList.toggle('mobile-open');
  button.setAttribute('aria-expanded', String(open));
  button.textContent = open ? '收起' : '展开';
}

function prepareResponsivePanels(scope) {
  $$('.aside-head', scope).forEach(head => {
    if ($('.aside-toggle', head)) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-sm btn-ghost aside-toggle';
    button.textContent = '展开';
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-label', '展开或收起辅助面板');
    button.onclick = () => toggleAISidebar(button);
    head.appendChild(button);
  });
}

function confirmDialog(title, text, onOk, okText = '删除', delayMs = 0) {
  const readyAt=Date.now()+delayMs;
  let timer;
  openDialog({
    title, okText, okClass: 'btn-danger',
    body: `<p class="dialog-text">${text}</p>`,
    onClose:delayMs?()=>clearInterval(timer):undefined,
    onOk:delayMs?()=>Date.now()>=readyAt?onOk():false:onOk
  });
  if(!delayMs)return;
  const button=$('#dialog [data-dlg-ok]');
  const update=()=>{
    const remaining=Math.max(0,Math.ceil((readyAt-Date.now())/1000));
    button.disabled=remaining>0;
    button.textContent=remaining?`${okText}（${remaining} 秒）`:okText;
    if(!remaining)clearInterval(timer);
  };
  timer=setInterval(update,200);
  update();
}

/* ---------- 弹窗内表单取值 ---------- */
const dv = (sel) => { const e = $(sel); return e ? e.value.trim() : ''; };

/* ---------- 渲染框架 ---------- */
const VIEWS = {};

function render(view) {
  const box = $('#views');
  let el = $('#view-' + view);
  if (!el) {
    el = document.createElement('div');
    el.id = 'view-' + view;
    el.className = 'view';
    box.appendChild(el);
  }
  $$('.view', box).forEach(v => v.classList.remove('on'));
  el.classList.add('on');
  S.view = view;
}

/* ---------- 顶栏面包屑 ---------- */
function setCrumb(parts) {
  $('#crumb').innerHTML = parts.map((p, i) =>
    i === parts.length - 1
      ? `<b>${esc(p)}</b>`
      : `<span class="hide-sm">${esc(p)}</span><span class="sep hide-sm">/</span>`
  ).join('');
}

/* ---------- 空状态 ---------- */
function emptyBox(icon, title, desc, action) {
  return `<div class="empty">
    <div class="empty-ico">${icon}</div>
    <h3>${esc(title)}</h3>
    <p>${desc}</p>
    ${action || ''}
  </div>`;
}

/* ---------- 进度环 ---------- */
function ring(pct, size = 34) {
  const r = (size - 3) / 2;
  const c = 2 * Math.PI * r;
  const off = c * (1 - Math.min(1, Math.max(0, pct)));
  return `<div class="ring" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}">
      <circle class="bg" cx="${size/2}" cy="${size/2}" r="${r}"/>
      <circle class="fg" cx="${size/2}" cy="${size/2}" r="${r}"
        stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/>
    </svg>
    <div class="ring-txt">${Math.round(pct * 100)}%</div>
  </div>`;
}

/* ---------- 键盘 ---------- */
function onKey(combo, fn) {
  document.addEventListener('keydown', (e) => {
    const parts = combo.toLowerCase().split('+');
    const key = parts[parts.length - 1];
    const needMod = parts.includes('mod') || parts.includes('ctrl') || parts.includes('cmd');
    const needShift = parts.includes('shift');
    if (needMod && !(e.ctrlKey || e.metaKey)) return;
    if (needShift && !e.shiftKey) return;
    if (e.key.toLowerCase() !== key) return;
    e.preventDefault();
    fn(e);
  });
}

/* ---------- 防抖 ---------- */
function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
