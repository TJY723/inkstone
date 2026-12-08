/* 真实浏览器端到端验收：启动 / 导入整本 / 续写 / 改写 / 持久化 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = 'file:///D:/NovelStudioPro/app/index.html';

let pass = 0, fail = 0;
const errors = [];

function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  \u2713 ' + name); }
  else { fail++; console.log('  \u2717 ' + name + (extra !== undefined ? '  \u2192 ' + extra : '')); }
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--allow-file-access-from-files', '--disable-web-security', '--no-sandbox']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const consoleErrs = [];
  page.on('console', m => { if (m.type() === 'error') consoleErrs.push(m.text()); });
  page.on('pageerror', e => consoleErrs.push('PAGEERROR: ' + e.message));

  await page.goto(URL, { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 900));

  /* ---------- 1. 启动 ---------- */
  console.log('\n[1] 应用启动');
  ok('无 JS 报错', consoleErrs.length === 0, consoleErrs.slice(0, 3).join(' | '));

  const shell = await page.evaluate(() => ({
    rail: document.querySelectorAll('.rail-btn[data-view]').length,
    hasViews: !!document.getElementById('views'),
    viewCount: document.querySelectorAll('.view').length,
    active: document.querySelector('.view.on') ? document.querySelector('.view.on').id : null,
    dbOpen: typeof _db !== 'undefined' && !!_db,
    stores: typeof STORES !== 'undefined' ? Object.keys(STORES).length : 0,
    viewsRegistered: typeof VIEWS !== 'undefined' ? Object.keys(VIEWS) : []
  }));
  ok('左侧导航 14 个入口', shell.rail === 14, shell.rail);
  ok('视图容器已创建', shell.viewCount > 0, shell.viewCount);
  ok('默认停在总览', shell.active === 'view-dash', shell.active);
  ok('IndexedDB 已打开', shell.dbOpen);
  ok('11 个数据表', shell.stores === 11, shell.stores);
  ok('15 个视图已注册', shell.viewsRegistered.length === 15, shell.viewsRegistered.join(','));

  /* ---------- 2. 全视图遍历 ---------- */
  console.log('\n[2] 全部视图渲染（无作品态）');
  for (const v of ['dash', 'write', 'outline', 'world', 'notes', 'map',
                   'timeline', 'graph', 'ideas', 'drafts', 'prompts', 'review', 'settings']) {
    const before = consoleErrs.length;
    await page.evaluate((vv) => go(vv), v);
    await new Promise(r => setTimeout(r, 220));
    const st = await page.evaluate((vv) => {
      const el = document.getElementById('view-' + vv);
      return {
        on: el && el.classList.contains('on'),
        len: el ? el.innerHTML.length : 0,
        navOn: (document.querySelector('.rail-btn.on') || {}).dataset?.view
      };
    }, v);
    ok(`${v} 渲染`, st.on && st.len > 80 && consoleErrs.length === before,
       `${st.len} chars, nav=${st.navOn}, err=${consoleErrs.slice(before).join('|')}`);
  }

  /* ---------- 3. 导入整本小说 ---------- */
  console.log('\n[3] 导入整本小说');
  const novelText = `《长夜行》
作者：测试
类型：悬疑

第一章 雨夜来客
雨下了整夜。林昭站在窗边，看着街口那盏忽明忽暗的路灯。
"你确定要接这个案子？"苏黎问道，声音压得很低。
林昭没有说话。

第二章 旧案卷宗
档案馆在城西。空气里有纸张腐坏的气味。
"三年前的案子，死者叫周平。"苏黎说道。
林昭翻开卷宗，第一页就是一张模糊的现场照片。

第三章 寒山城
线索指向寒山城。那是一座已经废弃的小城。
"我们要去一趟。"林昭说道。
苏黎皱眉："那里什么都没有了。"

第四章 真相
云梦谷的旧仓库里，他们找到了最后一份证物。
林昭说道："是他。"
雨又下了起来。
`;
  const tmp = path.join(require('os').tmpdir(), 'yan-import-test.txt');
  fs.writeFileSync(tmp, novelText, 'utf8');

  const beforeImport = consoleErrs.length;
  await page.evaluate(() => { go('dash'); openImportDialog(); });
  await new Promise(r => setTimeout(r, 300));
  ok('导入弹窗打开', await page.evaluate(() => document.getElementById('mask').classList.contains('on')));

  // 上传文件
  const fileInput = await page.$('#imp-file');
  await fileInput.uploadFile(tmp);
  await new Promise(r => setTimeout(r, 500));
  const loaded = await page.evaluate(() => document.getElementById('imp-text').value.length);
  ok('文件已读入', loaded === novelText.length, `${loaded} vs ${novelText.length}`);

  // 步骤2
  await page.click('#imp-next');
  await new Promise(r => setTimeout(r, 400));
  const step2 = await page.evaluate(() => ({
    title: (document.getElementById('imp-t2') || {}).value,
    genre: (document.getElementById('imp-g2') || {}).value,
    chaps: document.querySelectorAll('.imp-chap').length
  }));
  ok('书名自动识别', step2.title === '长夜行', step2.title);
  ok('题材自动识别', step2.genre === '悬疑', step2.genre);
  ok('章节自动切分 = 4', step2.chaps === 4, step2.chaps);

  // 步骤3
  await page.click('#imp-next');
  await new Promise(r => setTimeout(r, 1800));
  const step3 = await page.evaluate(() => ({
    ents: document.querySelectorAll('[data-ei]').length,
    hasAI: !!document.querySelector('.ai-block')
  }));
  ok('AI 提炼区块存在', step3.hasAI);
  ok('提炼出设定候选', step3.ents > 0, step3.ents);

  // 确认导入
  await page.click('#imp-next');
  await new Promise(r => setTimeout(r, 900));

  const afterImport = await page.evaluate(() => ({
    novel: S.novel ? S.novel.title : null,
    genre: S.novel ? S.novel.genre : null,
    chapters: S.chapters.length,
    words: S.chapters.reduce((s, c) => s + (c.wordCount || 0), 0),
    entities: S.entities.length,
    view: S.view,
    maskClosed: !document.getElementById('mask').classList.contains('on'),
    firstTitle: S.chapters[0] ? S.chapters[0].title : null,
    firstBody: S.chapters[0] ? S.chapters[0].content.slice(0, 24) : null,
    status: S.chapters[0] ? S.chapters[0].status : null
  }));
  ok('导入后无报错', consoleErrs.length === beforeImport, consoleErrs.slice(beforeImport).join(' | '));
  ok('作品已创建', afterImport.novel === '长夜行', afterImport.novel);
  ok('题材写入', afterImport.genre === '悬疑', afterImport.genre);
  ok('4 章入库', afterImport.chapters === 4, afterImport.chapters);
  ok('字数合理', afterImport.words > 120 && afterImport.words < 400, afterImport.words);
  ok('章节标题保留', afterImport.firstTitle === '第一章 雨夜来客', afterImport.firstTitle);
  ok('正文不含标题行', afterImport.firstBody && !afterImport.firstBody.startsWith('第一章'), afterImport.firstBody);
  ok('已导入章节标为定稿', afterImport.status === 'done', afterImport.status);
  ok('导入后跳到写作区', afterImport.view === 'write', afterImport.view);
  ok('弹窗已关闭', afterImport.maskClosed);

  /* ---------- 4. 写作区 + 续写 ---------- */
  console.log('\n[4] 续写（AI 生成挂载到写作功能）');
  const w = await page.evaluate(() => ({
    list: document.querySelectorAll('[data-ch]').length,
    hasEditor: !!document.getElementById('w-body'),
    hasAI: !!document.getElementById('ai-panel-body'),
    chips: document.querySelectorAll('[data-aichip]').length,
    editorText: (document.getElementById('w-body') || {}).value ? document.getElementById('w-body').value.length : 0
  }));
  ok('章节列表 4 项', w.list === 4, w.list);
  ok('编辑器已挂载', w.hasEditor);
  ok('编辑器载入正文', w.editorText > 50, w.editorText);
  ok('AI 面板存在', w.hasAI);
  ok('AI 快捷动作存在', w.chips > 0, w.chips);

  // 点续写 chip，轮询等待流式生成结束
  const beforeAI = consoleErrs.length;
  await page.evaluate(() => {
    const b = document.querySelector('[data-aichip="continue"]');
    if (b) b.click();
  });

  let ai = { busy: true, cands: 0, applyBtns: 0, candText: '' };
  for (let i = 0; i < 75; i++) {
    await new Promise(r => setTimeout(r, 400));
    ai = await page.evaluate(() => ({
      busy: AI.busy,
      cands: document.querySelectorAll('.cand:not(.streaming)').length,
      applyBtns: document.querySelectorAll('[data-cand-apply]').length,
      candText: (document.querySelector('.cand:not(.streaming) .cand-text') || {}).textContent || ''
    }));
    if (!ai.busy && ai.applyBtns > 0) break;
  }
  ok('AI 生成无报错', consoleErrs.length === beforeAI, consoleErrs.slice(beforeAI).join(' | '));
  ok('产出候选卡', ai.cands > 0, ai.cands);
  ok('候选含采用按钮', ai.applyBtns > 0, ai.applyBtns);
  ok('候选有实质文本', ai.candText.length > 40, ai.candText.length);

  /* ---------- 5. 采用候选 → 写回正文 ---------- */
  console.log('\n[5] 采用候选（改写/续写落盘）');
  const beforeLen = await page.evaluate(() => (document.getElementById('w-body') || {}).value.length);
  const applied = await page.evaluate(async () => {
    const btn = document.querySelector('[data-cand-apply]');
    if (!btn) return { err: 'no apply button' };
    btn.click();
    await new Promise(r => setTimeout(r, 900));
    return {
      len: (document.getElementById('w-body') || {}).value.length,
      applied: document.querySelectorAll('.cand.applied').length
    };
  });
  ok('候选已标记采用', applied.applied > 0, JSON.stringify(applied));
  ok('正文已写入', applied.len > beforeLen, `${beforeLen} → ${applied.len}`);

  /* ---------- 6. 手动改字 + 自动保存 ---------- */
  console.log('\n[6] 编辑与自动保存');
  await page.evaluate(() => {
    const t = document.getElementById('w-body');
    t.value += '\n\n这是手工追加的一段，用于验证自动保存。';
    t.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await new Promise(r => setTimeout(r, 1600));
  const saved = await page.evaluate(() => {
    const ch = S.chapters.find(c => c.id === S.chapter.id);
    return {
      stored: ch ? ch.content.includes('手工追加') : false,
      dot: (document.querySelector('#w-save .dot') || {}).className || ''
    };
  });
  ok('自动保存已落库', saved.stored);
  ok('保存指示器为已保存', saved.dot.includes('saved'), saved.dot);

  /* ---------- 7. 刷新持久化 ---------- */
  console.log('\n[7] 刷新后数据恢复');
  await page.reload({ waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 1200));
  const reloaded = await page.evaluate(() => ({
    novel: S.novel ? S.novel.title : null,
    chapters: S.chapters.length,
    entities: S.entities.length,
    keptEdit: S.chapters.some(c => (c.content || '').includes('手工追加')),
    active: document.querySelector('.view.on') ? document.querySelector('.view.on').id : null,
    switchBtns: document.querySelectorAll('#novel-switch button').length
  }));
  ok('作品仍在', reloaded.novel === '长夜行', reloaded.novel);
  ok('章节未丢', reloaded.chapters === 4, reloaded.chapters);
  ok('设定未丢', reloaded.entities > 0, reloaded.entities);
  ok('手工修改已持久化', reloaded.keptEdit);
  ok('顶栏作品切换已渲染', reloaded.switchBtns >= 2, reloaded.switchBtns);

  /* ---------- 8. UI 质量：溢出与对比度 ---------- */
  console.log('\n[8] 布局体检');
  const layout = await page.evaluate(() => {
    const out = { hOverflow: [], tiny: 0, tinyList: [], contrast: [] };
    const vw = document.documentElement.clientWidth;
    document.querySelectorAll('.view.on *').forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > vw + 2) {
        out.hOverflow.push((el.className || el.tagName) + ' @' + Math.round(r.right));
      }
    });
    // 检查过小字号
    document.querySelectorAll('.view.on *').forEach(el => {
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (el.textContent.trim() && fs < 10) {
        out.tiny++;
        if (out.tinyList.length < 5) {
          out.tinyList.push((el.className || el.tagName) + ' @' + fs + 'px');
        }
      }
    });
    out.hOverflow = out.hOverflow.slice(0, 4);
    return out;
  });
  ok('无横向溢出（1440px）', layout.hOverflow.length === 0, layout.hOverflow.join(' | '));
  ok('无过小字号', layout.tiny === 0, (layout.tinyList || []).join(' | '));

  // 移动端
  await page.setViewport({ width: 390, height: 844 });
  await new Promise(r => setTimeout(r, 400));
  const mobile = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    let overflow = 0;
    document.querySelectorAll('.view.on *').forEach(el => {
      const r = el.getBoundingClientRect();
      if (!(r.width > 0 && r.right > vw + 2)) return;
      // 位于横向滚动容器内的元素（如移动端章节条）属于设计内滑动，不算溢出
      for (let p = el.parentElement; p; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX;
        if ((ox === 'auto' || ox === 'scroll') && p.getBoundingClientRect().right <= vw + 2) return;
      }
      overflow++;
    });
    return { scrollW: document.documentElement.scrollWidth, vw, overflow };
  });
  ok('移动端无横向滚动', mobile.scrollW <= mobile.vw + 2, `${mobile.scrollW} vs ${mobile.vw}`);
  ok('移动端无元素溢出', mobile.overflow === 0, mobile.overflow);

  /* ---------- 9. 截图 ---------- */
  console.log('\n[9] 截图');
  await page.setViewport({ width: 1440, height: 900 });
  const shotDir = 'D:/NovelStudioPro/dev/shots';
  if (!fs.existsSync(shotDir)) fs.mkdirSync(shotDir, { recursive: true });

  await page.evaluate(() => { go('dash'); });
  await new Promise(r => setTimeout(r, 700));
  await page.screenshot({ path: path.join(shotDir, '01-dash.png') });

  await page.evaluate(() => { go('write'); });
  await new Promise(r => setTimeout(r, 700));
  await page.screenshot({ path: path.join(shotDir, '02-write.png') });

  await page.evaluate(() => { go('world'); });
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: path.join(shotDir, '03-world.png') });

  await page.evaluate(() => { go('outline'); });
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: path.join(shotDir, '04-outline.png') });

  await page.evaluate(() => { go('review'); });
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: path.join(shotDir, '05-review.png') });

  await page.evaluate(() => { go('settings'); });
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: path.join(shotDir, '06-settings.png') });

  await page.evaluate(() => { go('dash'); openImportDialog(); });
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: path.join(shotDir, '07-import.png') });

  ok('截图已生成', fs.readdirSync(shotDir).length >= 7, fs.readdirSync(shotDir).length);

  /* ---------- 汇总 ---------- */
  console.log('\n' + '='.repeat(48));
  console.log(`通过 ${pass} · 失败 ${fail}`);
  if (consoleErrs.length) {
    console.log('\n运行期报错汇总：');
    [...new Set(consoleErrs)].slice(0, 10).forEach(e => console.log('  · ' + e.slice(0, 200)));
  }
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => {
  console.error('\n验收脚本异常：', e);
  process.exit(2);
});
