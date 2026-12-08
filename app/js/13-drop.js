/* ============================================================
   13 — 全局拖拽导入
   把 .txt/.md 拖到窗口任意位置即可导入，无需先找入口按钮。
   拖进来直接进「分章预览」，跳过粘贴那一步。
   ============================================================ */

let _dropDepth = 0;      // dragenter/dragleave 计数，避免子元素抖动
let _dropBusy = false;   // 弹窗打开或正在读取时不再响应

function dropLayer() {
  let el = $('#droplayer');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'droplayer';
  el.className = 'droplayer';
  el.innerHTML = `
    <div class="drop-card">
      <div class="drop-ico">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
             stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/>
          <path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>
        </svg>
      </div>
      <div class="drop-t">松手即可导入</div>
      <div class="drop-s" id="drop-sub">支持 .txt / .md，会自动识别章节</div>
    </div>`;
  document.body.appendChild(el);
  return el;
}

function showDropLayer(name) {
  const el = dropLayer();
  const sub = $('#drop-sub', el);
  if (sub) {
    sub.textContent = name
      ? `${name} · 松开立即开始`
      : '支持 .txt / .md，会自动识别章节';
  }
  el.classList.add('on');
}

function hideDropLayer() {
  const el = $('#droplayer');
  if (el) el.classList.remove('on');
  _dropDepth = 0;
}

/* 是否是我们关心的文本文件 */
function isTextFile(f) {
  if (!f) return false;
  if (/\.(txt|md|markdown|text|log)$/i.test(f.name)) return true;
  return /^text\//.test(f.type || '') || /markdown/.test(f.type || '');
}

function bindGlobalDrop() {
  const hasFiles = (e) =>
    e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');

  window.addEventListener('dragenter', (e) => {
    if (!hasFiles(e) || _dropBusy) return;
    e.preventDefault();
    _dropDepth++;
    const f = e.dataTransfer.items && e.dataTransfer.items[0];
    showDropLayer(f && f.kind === 'file' ? f.getAsFile()?.name : '');
  });

  window.addEventListener('dragover', (e) => {
    if (!hasFiles(e) || _dropBusy) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });

  window.addEventListener('dragleave', (e) => {
    if (!hasFiles(e) || _dropBusy) return;
    _dropDepth--;
    if (_dropDepth <= 0) hideDropLayer();
  });

  window.addEventListener('drop', async (e) => {
    if (!hasFiles(e) || _dropBusy) return;
    e.preventDefault();
    hideDropLayer();

    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f) return;

    if (!isTextFile(f)) {
      toast('请拖入 .txt 或 .md 文本文件', 'err');
      return;
    }

    // 只在没有弹窗遮挡时直接走导入；否则先把弹窗让开
    if ($('#mask').classList.contains('on')) closeDialog();

    _dropBusy = true;
    try {
      await dropImport(f);
    } finally {
      _dropBusy = false;
    }
  });
}

/* 拖入文件 → 直接进分章预览 */
async function dropImport(file) {
  if (file.size > 40 * 1024 * 1024) {
    toast('文件超过 40MB，请拆分后再导入', 'err');
    return;
  }

  toast('正在读取 ' + file.name + ' …', 'info');

  let raw;
  try {
    raw = await file.text();
  } catch (err) {
    toast('读取失败：' + (err.message || err), 'err');
    return;
  }

  if (!raw.trim()) {
    toast('文件是空的', 'err');
    return;
  }

  // 打开向导并直接跳到第 2 步（分章预览）
  openImportDialog();

  // 用文件名兜底书名，正文里若有《书名》会覆盖它
  const meta = parseNovelMeta(raw);
  const guess = meta.title || file.name
    .replace(/\.(txt|md|markdown|text|log)$/i, '')
    .replace(/[（(【\[].*?[）)】\]]/g, '')
    .replace(/[-_—]+/g, ' ')
    .trim();

  goImportStep2(raw, guess, meta.genre || '');
}
