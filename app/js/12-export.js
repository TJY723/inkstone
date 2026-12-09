/* ============================================================
   12 — 导出模块
   TXT / EPUB（真 ZIP）/ DOCX（真 ZIP）
   依赖：12b-zip.js 的 makeZip / downloadBlob / xmlEsc
   ============================================================ */

/* ---------- 公共小工具 ---------- */

/* 导出文件跟随作品的写作语言：英文作品用英文标签、章节名与语言标记 */
function expEn() { return typeof aiContentLang === 'function' && aiContentLang(undefined,{forExport:true}) === 'en'; }
function XL(zh, en) { return expEn() ? en : zh; }
/* 统计行：中文「共 N 章 · M 字」，英文区分单复数 */
function expCount(n, words) {
  return XL(`共 ${n} 章 · ${words} 字`, `${n} chapter${n === 1 ? '' : 's'} · ${words} words`);
}
/* 题材在数据里存的是中文选项；英文作品导出时尽量给出英文名 */
function expGenre(g) {
  return expEn() && typeof I18N_EN !== 'undefined' && I18N_EN[g] ? I18N_EN[g] : g;
}

/* 文件名安全化：去掉路径分隔符与非法字符 */
function safeName(s) {
  return String(s || XL('未命名', 'Untitled'))
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60) || XL('未命名', 'Untitled');
}

/* 章节标题：标题本身已含「第X章」就不再叠加序号 */
function chHeading(ch, i) {
  const t = (ch.title || '').trim();
  if (expEn()) {
    if (!t) return `Chapter ${i + 1}`;
    if (/^(chapter|prologue|epilogue|part|interlude|afterword|book)\b/i.test(t)) return t;
    return `Chapter ${i + 1}: ${t}`;
  }
  if (!t) return `第 ${i + 1} 章`;
  if (/^(第[〇零一二三四五六七八九十百千万两0-9]{1,14}[章节回卷篇部幕]|序章|序言|序幕|楔子|引子|尾声|结局|终章|后记|番外)/.test(t)) return t;
  return `第 ${i + 1} 章　${t}`;
}

/* 正文切段：按空行优先，否则按行 */
function toParas(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .split(/\n+/)
    .map(s => s.trim())
    .filter(Boolean);
}

/* 日期字符串 YYYY-MM-DD */
function ymd(ts) {
  const d = ts ? new Date(ts) : new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/* ---------- 导出对话框 ---------- */
function openExportDialog() {
  if (!S.novel) {
    toast('请先选择一部作品', 'err');
    return;
  }
  const novelId = S.novel.id;
  const chars = S.entities.filter(e => e.kind === 'character' && (typeof isUnconfirmedEntity !== 'function' || !isUnconfirmedEntity(e)));

  const formats = [
    { id: 'txt',  label: 'TXT 纯文本',   desc: '各平台通投，最通用', icon: ICO.text },
    { id: 'epub', label: 'EPUB 电子书', desc: '带目录，阅读器可用', icon: ICO.book },
    { id: 'docx', label: 'Word 文档',   desc: '可继续编辑排版',     icon: ICO.save }
  ];

  openDialog({
    title: '作品发布与世界观跨平台导出',
    wide: true,
    hideOk: true,
    body: `
      <div class="field">
        <label class="label">作品：《${esc(S.novel.title)}》</label>
        <p style="color:var(--ink-mute);font-size:13px;margin-top:4px">
          ${S.chapters.length} 章 · ${fmtNum(S.counts[S.novel.id] && S.counts[S.novel.id].wc || 0)} 字 · ${S.entities.length} 条设定
        </p>
      </div>
      <div class="sec-head" style="margin:6px 0 8px"><span class="sec-title">正文出版格式</span></div>
      <div class="export-formats">
        ${formats.map(f => `
          <button class="export-card" data-fmt="${f.id}">
            <span class="export-ico">${f.icon}</span>
            <span class="export-label">${f.label}</span>
            <span class="export-desc">${f.desc}</span>
          </button>`).join('')}
      </div>
      <div class="field row-wrap" style="gap:18px;margin:10px 0 4px">
        <label class="label" style="margin:0"><input type="checkbox" id="exp-toc" checked> 包含目录</label>
        <label class="label" style="margin:0"><input type="checkbox" id="exp-meta" checked> 包含作品信息（题材、简介）</label>
        <label class="label" style="margin:0"><input type="checkbox" id="exp-only-written" checked> 只导出有正文的章节</label>
      </div>

      <div class="hr" style="margin:14px 0"></div>
      <div class="sec-head" style="margin:6px 0 8px"><span class="sec-title">世界观展示站、设定集与跨平台生态</span></div>
      <div class="export-formats">
        <button type="button" class="export-card" data-eco="html-site">
          <span class="export-ico">${ICO.globe}</span>
          <span class="export-label">独立世界展示站</span>
          <span class="export-desc">单文件交互式 HTML 百科站</span>
        </button>
        <button type="button" class="export-card" data-eco="lorebook-md">
          <span class="export-ico">${ICO.layers}</span>
          <span class="export-label">设定集 Markdown</span>
          <span class="export-desc">完整人物/势力/能力/时间轴</span>
        </button>
        <button type="button" class="export-card" data-eco="world-info">
          <span class="export-ico">${ICO.world}</span>
          <span class="export-label">通用世界书 JSON</span>
          <span class="export-desc">兼容 SillyTavern Lorebook</span>
        </button>
      </div>

      ${chars.length ? `<div class="field" style="margin-top:12px">
        <label class="label" for="exp-char-pick">单角色导出（独立角色图鉴 & 酒馆角色卡 V2）</label>
        <div class="row-wrap" style="gap:8px;align-items:center">
          <select class="select" id="exp-char-pick" style="flex:1;min-width:160px">
            ${chars.map(c => `<option value="${c.id}" data-i18n-skip>${esc(c.name)}</option>`).join('')}
          </select>
          <button type="button" class="btn btn-sm" id="exp-char-html">${ICO.card}角色图鉴 HTML</button>
          <button type="button" class="btn btn-sm btn-primary" id="exp-char-png">${ICO.image}酒馆 V2 PNG 卡</button>
          <button type="button" class="btn btn-sm" id="exp-char-json">酒馆 V2 JSON</button>
        </div>
      </div>` : ''}

      <div class="imp-foot" style="margin-top:14px">
        <button type="button" class="btn btn-ghost" id="exp-world-json">${ICO.dl}世界结构化 JSON</button>
        <span class="spacer" style="flex:1"></span>
        <button class="btn" data-dlg-cancel>取消</button>
      </div>`
  });

  let exporting = false;
  $$('[data-fmt]').forEach(btn => {
    btn.onclick = async () => {
      if (exporting) return;
      exporting = true;
      const fmt = btn.dataset.fmt;
      const opts = {
        toc: $('#exp-toc').checked,
        meta: $('#exp-meta').checked,
        onlyWritten: $('#exp-only-written').checked
      };
      btn.disabled = true;
      try {
        if (await exportNovel(fmt, opts, novelId) && btn.isConnected) closeDialog();
      } finally { exporting = false; btn.disabled = false; }
    };
  });

  $$('[data-eco]').forEach(btn => {
    btn.onclick = () => {
      const k = btn.dataset.eco;
      if (k === 'html-site' && typeof exportWorldShowcaseSite === 'function') exportWorldShowcaseSite(S.novel, S.entities, S.chapters, S.outline, S.timeline);
      else if (k === 'lorebook-md' && typeof buildLorebookMarkdown === 'function') {
        downloadText(buildLorebookMarkdown(S.novel, S.entities, S.chapters, S.timeline), `${safeName(S.novel.title)}-设定集.md`, 'text/markdown');
        toast('已导出结构化设定集 (Markdown)', 'ok');
      } else if (k === 'world-info' && typeof exportWorldInfoJSON === 'function') exportWorldInfoJSON(S.novel, S.entities);
    };
  });

  $$('#exp-world-json').forEach(wj => {
    if (typeof buildWorldDataPackage === 'function') {
      wj.onclick = () => {
        downloadJSON(buildWorldDataPackage(S.novel, S.entities, S.outline, S.chapters, S.timeline), `${safeName(S.novel.title)}-world-v3.json`);
        toast('已导出世界结构化数据包 (JSON)', 'ok');
      };
    }
  });

  const pickChar = () => {
    const id = Number($$('#exp-char-pick')[0]?.value);
    return chars.find(c => c.id === id) || chars[0];
  };
  $$('#exp-char-html').forEach(el => el.addEventListener('click', () => {
    const ch = pickChar();
    if (ch && typeof exportCharacterSheetFile === 'function') exportCharacterSheetFile(ch, S.novel, S.entities);
  }));
  $$('#exp-char-json').forEach(el => el.addEventListener('click', () => {
    const ch = pickChar();
    if (ch && typeof exportSillyTavernCardV2JSON === 'function') exportSillyTavernCardV2JSON(ch, S.novel, S.entities);
  }));
  $$('#exp-char-png').forEach(el => el.addEventListener('click', async () => {
    const ch = pickChar();
    if (ch && typeof exportSillyTavernCardV2PNG === 'function') await exportSillyTavernCardV2PNG(ch, S.novel, S.entities);
  }));
}

/* ---------- 导出核心 ---------- */
async function exportNovel(format, opts, novelId = S.novel?.id) {
  try {
    if (!novelId) { toast('请先选择一部作品', 'err'); return false; }
    if (typeof flushEditor === 'function') await flushEditor();
    if (!novelId || S.novel?.id !== novelId) {
      toast('当前作品已切换，请关闭窗口后重新选择要导出的作品。', 'warn'); return false;
    }
    const n = S.novel;
    let chs = S.chapters.slice();
    if (opts.onlyWritten) chs = chs.filter(c => (c.content || '').trim().length > 0);
    if (!chs.length) { toast('作品还没有正文内容', 'err'); return false; }
    if (format === 'txt') {
      exportTXT(n, chs, opts);
    } else if (format === 'epub') {
      exportEPUB(n, chs, opts);
    } else if (format === 'docx') {
      exportDOCX(n, chs, opts);
    } else throw new Error('不支持的导出格式');
    return true;
  } catch (e) {
    console.error('[export]', e);
    toast('导出失败：' + (e.message || e), 'err');
    return false;
  }
}

/* ---------- TXT ---------- */
function exportTXT(novel, chapters, opts) {
  const { toc, meta } = opts;
  const L = [];
  const rule = '═'.repeat(34);

  if (meta) {
    L.push(XL(`《${novel.title}》`, novel.title));
    if (novel.genre) L.push(XL('题材：', 'Genre: ') + expGenre(novel.genre));
    if (novel.author) L.push(XL('作者：', 'Author: ') + novel.author);
    const total = fmtNum(chapters.reduce((a, c) => a + (c.wordCount || wordCount(c.content || '')), 0));
    L.push(expCount(chapters.length, total));
    if (novel.description) { L.push(''); L.push(novel.description); }
    L.push('', rule, '');
  }

  if (toc) {
    L.push(XL('目 录', 'Contents'), '');
    chapters.forEach((ch, i) => L.push(XL('　', '  ') + chHeading(ch, i)));
    L.push('', rule, '');
  }

  chapters.forEach((ch, i) => {
    L.push(chHeading(ch, i), '');
    // 中文段首空两格；英文段落之间空一行
    toParas(ch.content).forEach(p => (expEn() ? L.push(p, '') : L.push('　　' + p)));
    L.push('');
  });

  downloadText(L.join('\n'), safeName(novel.title) + '.txt');
  toast(`已导出 TXT（${chapters.length} 章）`, 'ok');
}

/* ---------- EPUB（EPUB 2.0，真 ZIP 二进制） ---------- */

/* 阅读器内嵌样式：克制的中文正文排版 */
const EPUB_CSS = `body{font-family:serif;line-height:1.75;margin:0 5%;color:#16181d}
h1{font-size:1.5em;text-align:center;margin:1.4em 0 0.4em;font-weight:600}
h2{font-size:1.15em;text-align:center;margin:1.2em 0 1em;font-weight:600;color:#3f7d72}
p{text-indent:2em;margin:0.55em 0;text-align:justify}
.meta{text-align:center;color:#5a5f68;font-size:0.9em;margin:0.5em 0}
.rule{text-align:center;color:#a8853f;letter-spacing:0.5em;margin:1.6em 0}
.toc a{display:block;padding:0.4em 0;text-decoration:none;color:#16181d;border-bottom:1px solid #e8e3d9}
.toc a .n{color:#a8853f;margin-right:0.5em}`;

function epubHtml(novel, ch, i, opts) {
  const paras = toParas(ch.content).map(p => `<p>${xmlEsc(p)}</p>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="${XL('zh-CN', 'en')}" lang="${XL('zh-CN', 'en')}">
<head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"/>
<title>${xmlEsc(chHeading(ch, i))}</title>
<link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>
<h2>${xmlEsc(chHeading(ch, i))}</h2>
${paras}
</body></html>`;
}

function epubTitleHtml(novel, opts) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="${XL('zh-CN', 'en')}" lang="${XL('zh-CN', 'en')}">
<head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"/>
<title>${xmlEsc(novel.title)}</title>
<link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>
<h1>${xmlEsc(novel.title)}</h1>
${novel.genre ? `<p class="meta">${xmlEsc(expGenre(novel.genre))}</p>` : ''}
${novel.author ? `<p class="meta">${XL(xmlEsc(novel.author) + ' 著', 'by ' + xmlEsc(novel.author))}</p>` : ''}
<div class="rule">◆ ◆ ◆</div>
${novel.description ? `<p>${xmlEsc(novel.description)}</p>` : ''}
<p class="meta">${expCount(opts.count, opts.words)}</p>
</body></html>`;
}

function epubTocHtml(novel, chapters) {
  const items = chapters.map((ch, i) =>
    `<a href="ch${String(i + 1).padStart(4, '0')}.xhtml"><span class="n">${String(i + 1).padStart(2, '0')}</span>${xmlEsc((ch.title || '').trim() || chHeading(ch, i))}</a>`
  ).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="${XL('zh-CN', 'en')}" lang="${XL('zh-CN', 'en')}">
<head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"/>
<title>${XL('目录', 'Contents')}</title>
<link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>
<h1>${XL('目 录', 'Contents')}</h1>
<div class="toc">
${items}
</div>
</body></html>`;
}

function exportEPUB(novel, chapters, opts) {
  const { toc, meta, tocEnabled } = opts;
  const uid = 'urn:uuid:' + 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
  const words = chapters.reduce((a, c) => a + (c.wordCount || wordCount(c.content || '')), 0);

  const files = [];
  /* mimetype 必须是 ZIP 第一个条目且不压缩 —— 本写入器全是 store，符合要求 */
  files.push({ name: 'mimetype', data: 'application/epub+zip' });

  /* container.xml */
  files.push({
    name: 'META-INF/container.xml',
    data: `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`
  });

  files.push({ name: 'OEBPS/style.css', data: EPUB_CSS });

  /* 章节文件 */
  const chFiles = [];
  chapters.forEach((ch, i) => {
    const name = `ch${String(i + 1).padStart(4, '0')}.xhtml`;
    chFiles.push(name);
    files.push({ name: 'OEBPS/' + name, data: epubHtml(novel, ch, i, opts) });
  });

  const hasTitlePage = !!meta;
  if (hasTitlePage) {
    files.push({ name: 'OEBPS/title.xhtml', data: epubTitleHtml(novel, { count: chapters.length, words: fmtNum(words) }) });
  }
  const hasTocPage = toc !== false;
  if (hasTocPage) {
    files.push({ name: 'OEBPS/toc.xhtml', data: epubTocHtml(novel, chapters) });
  }

  /* nav / ncx —— EPUB 2 用 NCX */
  const navPoints = chapters.map((ch, i) => `    <navPoint id="np${i + 1}" playOrder="${i + 1}">
      <navLabel><text>${xmlEsc(chHeading(ch, i))}</text></navLabel>
      <content src="${chFiles[i]}"/>
    </navPoint>`).join('\n');

  files.push({
    name: 'OEBPS/toc.ncx',
    data: `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1" xml:lang="${XL('zh-CN', 'en')}">
  <head>
    <meta name="dtb:uid" content="${uid}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${xmlEsc(novel.title)}</text></docTitle>
  <navMap>
${navPoints}
  </navMap>
</ncx>`
  });

  /* content.opf */
  const manifest = [];
  manifest.push('    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>');
  manifest.push('    <item id="css" href="style.css" media-type="text/css"/>');
  if (hasTitlePage) manifest.push('    <item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>');
  if (hasTocPage) manifest.push('    <item id="toc" href="toc.xhtml" media-type="application/xhtml+xml"/>');
  chFiles.forEach((f, i) => manifest.push(`    <item id="ch${i + 1}" href="${f}" media-type="application/xhtml+xml"/>`));

  const spine = [];
  if (hasTitlePage) spine.push('    <itemref idref="title"/>');
  if (hasTocPage) spine.push('    <itemref idref="toc"/>');
  chFiles.forEach((_, i) => spine.push(`    <itemref idref="ch${i + 1}"/>`));

  files.push({
    name: 'OEBPS/content.opf',
    data: `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="bookid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">
    <dc:title>${xmlEsc(novel.title)}</dc:title>
    <dc:language>${XL('zh-CN', 'en')}</dc:language>
    <dc:identifier id="bookid">${uid}</dc:identifier>
    <dc:creator opf:role="aut">${xmlEsc(novel.author || XL('佚名', 'Anonymous'))}</dc:creator>
    ${novel.description ? `<dc:description>${xmlEsc(novel.description)}</dc:description>` : ''}
    ${novel.genre ? `<dc:subject>${xmlEsc(expGenre(novel.genre))}</dc:subject>` : ''}
    <dc:date>${ymd()}</dc:date>
    <meta name="cover" content=""/>
  </metadata>
  <manifest>
${manifest.join('\n')}
  </manifest>
  <spine toc="ncx">
${spine.join('\n')}
  </spine>
</package>`
  });

  const blob = makeZip(files);
  downloadBlob(blob, safeName(novel.title) + '.epub');
  toast(`已导出 EPUB（${chapters.length} 章，${(blob.size / 1024).toFixed(0)} KB）`, 'ok');
}

/* ---------- DOCX（OOXML，真 ZIP 二进制） ----------
   WordprocessingML 最小可用包：
   [Content_Types].xml + _rels/.rels + word/document.xml + word/styles.xml
   + word/_rels/document.xml.rels（引用 styles）                            */

/* 段落：pStyle 可选，run 支持加粗 */
function docxPara(text, opt) {
  const { style = '', bold = false, indent = true, center = false, size = 0, after = 0 } = opt || {};
  const pPr = [];
  if (style) pPr.push(`<w:pStyle w:val="${style}"/>`);
  if (center) pPr.push('<w:jc w:val="center"/>');
  const ind = indent && !center ? '<w:ind w:firstLineChars="200" w:firstLine="480"/>' : '';
  const sp = after ? `<w:spacing w:after="${after}"/>` : '';
  pPr.push(ind + sp);

  const rPr = [];
  if (bold) rPr.push('<w:b/>');
  if (size) rPr.push(`<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>`);
  const runProps = rPr.length ? `<w:rPr>${rPr.join('')}</w:rPr>` : '';

  return `<w:p><w:pPr>${pPr.join('')}</w:pPr>` +
         `<w:r>${runProps}<w:t xml:space="preserve">${xmlEsc(text)}</w:t></w:r></w:p>`;
}

function docxPageBreak() {
  return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
}

const DOCX_STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault><w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:eastAsia="宋体" w:hAnsi="Times New Roman"/>
      <w:sz w:val="24"/><w:szCs w:val="24"/>
    </w:rPr></w:rPrDefault>
    <w:pPrDefault><w:pPr>
      <w:spacing w:line="360" w:lineRule="auto" w:after="0"/>
    </w:pPr></w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/><w:qFormat/>
  </w:style>
  <w:style w:type="paragraph" w:styleId="BookTitle">
    <w:name w:val="Book Title"/><w:basedOn w:val="Normal"/><w:qFormat/>
    <w:pPr><w:jc w:val="center"/><w:spacing w:before="240" w:after="240"/></w:pPr>
    <w:rPr><w:rFonts w:eastAsia="黑体"/><w:b/><w:sz w:val="44"/><w:szCs w:val="44"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="MetaLine">
    <w:name w:val="Meta"/><w:basedOn w:val="Normal"/><w:qFormat/>
    <w:pPr><w:jc w:val="center"/><w:spacing w:after="60"/></w:pPr>
    <w:rPr><w:color w:val="5A5F68"/><w:sz w:val="21"/><w:szCs w:val="21"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:qFormat/>
    <w:pPr><w:jc w:val="center"/><w:outlineLvl w:val="0"/>
      <w:spacing w:before="360" w:after="240"/></w:pPr>
    <w:rPr><w:rFonts w:eastAsia="黑体"/><w:b/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:qFormat/>
    <w:pPr><w:jc w:val="left"/><w:outlineLvl w:val="1"/>
      <w:spacing w:before="240" w:after="120"/></w:pPr>
    <w:rPr><w:rFonts w:eastAsia="黑体"/><w:b/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Body">
    <w:name w:val="Body Text"/><w:basedOn w:val="Normal"/><w:qFormat/>
    <w:pPr><w:ind w:firstLineChars="200" w:firstLine="480"/></w:pPr>
  </w:style>
</w:styles>`;

const DOCX_CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;

const DOCX_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;

const DOCX_DOC_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

function docxCore(novel) {
  const iso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
  xmlns:dc="http://purl.org/dc/elements/1.1/"
  xmlns:dcterms="http://purl.org/dc/terms/"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>${xmlEsc(novel.title)}</dc:title>
  <dc:creator>${xmlEsc(novel.author || XL('佚名', 'Anonymous'))}</dc:creator>
  <cp:lastModifiedBy>YanStudio</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">${iso}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${iso}</dcterms:modified>
  ${novel.description ? `<dc:description>${xmlEsc(novel.description)}</dc:description>` : ''}
  ${novel.genre ? `<dc:subject>${xmlEsc(expGenre(novel.genre))}</dc:subject>` : ''}
</cp:coreProperties>`;
}

const DOCX_APP = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"
  xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>YanStudio</Application>
  <Company></Company>
</Properties>`;

function exportDOCX(novel, chapters, opts) {
  const { toc, meta } = opts;
  const words = chapters.reduce((a, c) => a + (c.wordCount || wordCount(c.content || '')), 0);
  const body = [];

  /* 扉页 */
  if (meta) {
    body.push(docxPara(novel.title, { style: 'BookTitle', indent: false, center: true }));
    if (novel.genre) body.push(docxPara(XL('题材：', 'Genre: ') + expGenre(novel.genre), { style: 'MetaLine', indent: false, center: true }));
    if (novel.author) body.push(docxPara(XL(novel.author + ' 著', 'by ' + novel.author), { style: 'MetaLine', indent: false, center: true }));
    body.push(docxPara(expCount(chapters.length, fmtNum(words)), { style: 'MetaLine', indent: false, center: true }));
    if (novel.description) {
      toParas(novel.description).forEach(p => body.push(docxPara(p, { indent: false })));
    }
    body.push(docxPageBreak());
  }

  /* 目录（Word 域，打开后按 F9 或自动更新） */
  if (toc) {
    body.push(docxPara(XL('目 录', 'Contents'), { style: 'Heading1', indent: false, center: true }));
    body.push(
      '<w:p><w:pPr><w:pStyle w:val="Normal"/></w:pPr><w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
      '<w:r><w:instrText xml:space="preserve"> TOC \\o "1-2" \\h \\z \\u </w:instrText></w:r>' +
      '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' +
      '<w:r><w:t>' + XL('（在 Word 中右键选择「更新域」即可生成页码目录）', '(In Word, right-click and choose “Update Field” to build the page-numbered contents)') + '</w:t></w:r>' +
      '<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>'
    );
    body.push(docxPageBreak());
  }

  /* 正文 */
  chapters.forEach((ch, i) => {
    body.push(docxPara(chHeading(ch, i), { style: 'Heading1', indent: false, center: true }));
    toParas(ch.content).forEach(p => body.push(docxPara(p, { style: 'Body' })));
    if (i < chapters.length - 1) body.push(docxPageBreak());
  });

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
${body.join('\n')}
<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="851" w:footer="992" w:gutter="0"/></w:sectPr>
  </w:body>
</w:document>`;

  const files = [
    { name: '[Content_Types].xml', data: DOCX_CONTENT_TYPES },
    { name: '_rels/.rels', data: DOCX_RELS },
    { name: 'docProps/core.xml', data: docxCore(novel) },
    { name: 'docProps/app.xml', data: DOCX_APP },
    { name: 'word/document.xml', data: documentXml },
    { name: 'word/styles.xml', data: DOCX_STYLES },
    { name: 'word/_rels/document.xml.rels', data: DOCX_DOC_RELS }
  ];

  const blob = makeZip(files);
  downloadBlob(blob, safeName(novel.title) + '.docx');
  toast(`已导出 Word（${chapters.length} 章，${(blob.size / 1024).toFixed(0)} KB）`, 'ok');
}
