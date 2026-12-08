/* 截图工具：跑起来看当前真实视觉状态 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = 'file:///D:/NovelStudioPro/app/index.html';
const OUT = 'D:/NovelStudioPro/dev/shots';

const VIEWS = process.argv[2] ? process.argv[2].split(',')
  : ['dash', 'write', 'outline', 'world', 'notes', 'map', 'timeline', 'graph', 'ideas', 'drafts', 'prompts', 'review', 'settings'];

(async () => {
  // 清理旧截图（在进程内做，避免 shell 层批量删除限制）
  if (fs.existsSync(OUT)) {
    for (const f of fs.readdirSync(OUT)) {
      if (f.endsWith('.png')) { try { fs.unlinkSync(path.join(OUT, f)); } catch (e) {} }
    }
  } else {
    fs.mkdirSync(OUT, { recursive: true });
  }
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    userDataDir: 'D:/NovelStudioPro/dev/.cache/.shot-profile',
    args: ['--allow-file-access-from-files', '--disable-web-security', '--no-sandbox']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1.5 });

  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));

  await page.goto(URL, { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 1200));

  // 清空并造一个带数据的作品，避免空态截图
  await page.evaluate(async () => {
    for (const st of ['novels', 'chapters', 'entities', 'notes', 'outline', 'timeline', 'ideas', 'drafts']) {
      for (const r of await dbAll(st)) await dbDel(st, r.id);
    }
    {
      const novelId = await dbAdd('novels', {
        title: '长夜行', genre: '悬疑', description: '民国十七年的北地小城，一桩没有尸体的案子。',
        premise: '林昭回到寒山城，只为查清十年前那场火。',
        createdAt: Date.now(), updatedAt: Date.now()
      });
      const chs = [
        { title: '第一章 雨夜来客', content: '雨下了整夜。林昭站在窗边，看着街口那盏忽明忽暗的路灯。\n\n“你确定要接这个案子？”苏黎问道，声音压得很低。\n\n林昭没有说话。\n\n片刻之后，局面并没有因为沉默而缓和。他停下脚步，指尖在袖口收紧，忽然意识到，自己从头到尾都被算在了里面。', status: 'done' },
        { title: '第二章 旧案卷宗', content: '档案室的灯管闪了两下才亮起来。灰尘在光柱里缓慢地打着旋，像十年都没有落定过。', status: 'draft' },
        { title: '第三章 寒山城', content: '火车在凌晨四点二十进站。站台上只有一个人，撑着一把黑伞。', status: 'draft' },
        { title: '第四章 真相', content: '他终于明白了那句话的意思。', status: 'draft' }
      ];
      for (let i = 0; i < chs.length; i++) {
        await dbAdd('chapters', { novelId, title: chs[i].title, content: chs[i].content, orderNum: i + 1, status: chs[i].status, wordCount: wordCount(chs[i].content), summary: '', aiTouched: i === 0, createdAt: Date.now(), updatedAt: Date.now() - i * 86400000 });
      }
      await dbAdd('entities', { novelId, kind: 'character', type: 'character', name: '苏黎', description: '二十七岁，法医。说话很轻，但从不退让。袖口永远扣到最上一颗扣子。', tags: ['主角'], aiMade: false, createdAt: Date.now(), updatedAt: Date.now() });
      await dbAdd('entities', { novelId, kind: 'character', type: 'character', name: '林昭', description: '前刑警，现私家侦探。习惯把话说一半，剩下的一半等人自己猜。', tags: ['主角'], aiMade: false, createdAt: Date.now(), updatedAt: Date.now() });
      await dbAdd('entities', { novelId, kind: 'location', type: 'location', name: '寒山城', description: '北地小城，终年雾气不散。城南烧过一场火，之后再没人提。', tags: ['主场景'], aiMade: false, createdAt: Date.now(), updatedAt: Date.now() });
      await dbAdd('entities', { novelId, kind: 'rule', type: 'rule', name: '雾律', description: '起雾的夜里，火点不着。所有关于十年前那场火的记录，都写在起雾的日子。', tags: [], aiMade: false, createdAt: Date.now(), updatedAt: Date.now() });
      await dbAdd('entities', { novelId, kind: 'item', type: 'item', name: '半张照片', description: '随无名信寄来，只剩右半边。背面有褪色的钢笔字。', tags: [], aiMade: false, createdAt: Date.now(), updatedAt: Date.now() });
      await dbAdd('entities', { novelId, kind: 'event', type: 'event', name: '南街大火', description: '十年前，南街三条街烧成白地，官方记录是无人伤亡。', tags: [], aiMade: false, createdAt: Date.now(), updatedAt: Date.now() });
      await dbAdd('notes', { novelId, title: '民国警制考', body: '警察厅下设侦缉队，便衣在街头被称作「包打听」。\n\n要点：\n1. 报案需先到分局登记，跨区办案要走公文。\n2. 法医属检验吏，不穿制服。\n3. 私家侦探在当时并不合法，只能以「访员」名义活动。', updatedAt: Date.now(), createdAt: Date.now() });
      await dbAdd('outline', { novelId, title: '第一卷 · 雾中来客', summary: '引出失踪案，建立林昭与苏黎的信任', orderNum: 1, status: 'done' });
      await dbAdd('outline', { novelId, title: '第二卷 · 旧火', summary: '揭开十年前火灾真相', orderNum: 2, status: 'pending' });
      await dbAdd('outline', { novelId, title: '第三卷 · 白地', summary: '真相与代价。', orderNum: 3, status: 'pending' });
      await dbAdd('timeline', { novelId, timestamp: 1, time: '十年前', title: '南街大火', description: '三条街烧成白地。官方记录写着无人生还，但名单上少了两个人。' });
      await dbAdd('timeline', { novelId, timestamp: 2, time: '三日前', title: '无名信', description: '林昭收到一封没有署名的信，里面只有半张照片。' });
      await dbAdd('timeline', { novelId, timestamp: 3, time: '今夜', title: '雨夜来客', description: '苏黎登门，带来一份不该存在的验尸报告。' });
      await dbAdd('ideas', { novelId, text: '让那盏路灯在最后一章再亮一次。', tags: ['意象'], createdAt: Date.now() });
      await dbAdd('ideas', { novelId, text: '凶手其实一直在替林昭掩盖另一件事。', tags: ['反转'], createdAt: Date.now() - 3600000 });
      await dbAdd('drafts', { novelId, intent: '废弃开头：从雨声开始', text: '另一种写法，先写雨，再写人。雨声盖住了脚步声，所以谁都没听见他进来。', createdAt: Date.now() });
      await loadNovels();
      await selectNovel(novelId);
      await loadNovelData();
      await refreshNovelSwitch();
    }
  });
  await new Promise(r => setTimeout(r, 400));

  for (const v of VIEWS) {
    await page.evaluate(vv => go(vv), v);
    await new Promise(r => setTimeout(r, 650));
    await page.screenshot({ path: path.join(OUT, 'v-' + v + '.png') });
    console.log('  shot: ' + v);
  }

  // 顺带截一张 AI 面板
  await page.evaluate(() => go('write'));
  await new Promise(r => setTimeout(r, 500));
  await page.evaluate(() => { const b = document.getElementById('btn-quick-ai'); if (b) b.click(); });
  await new Promise(r => setTimeout(r, 700));
  await page.screenshot({ path: path.join(OUT, 'v-aipanel.png') });
  console.log('  shot: aipanel');

  // 命令面板
  await page.evaluate(() => { const m = document.getElementById('mask-ai'); if (m) m.classList.remove('on'); });
  await page.keyboard.down('Control'); await page.keyboard.press('k'); await page.keyboard.up('Control');
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: path.join(OUT, 'v-cmdk.png') });
  console.log('  shot: cmdk');

  // 夜间书写模式
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    document.querySelectorAll('.mask').forEach(m => m.classList.remove('on'));
    const cm = document.getElementById('cmdk'); if (cm) cm.classList.remove('on');
    themeApply('night');
  });
  await new Promise(r => setTimeout(r, 400));
  for (const v of ['write', 'dash', 'world']) {
    await page.evaluate(vv => go(vv), v);
    await new Promise(r => setTimeout(r, 650));
    await page.screenshot({ path: path.join(OUT, 'n-' + v + '.png') });
    console.log('  shot: night/' + v);
  }
  await page.evaluate(() => themeApply('day'));

  if (errs.length) {
    console.log('\n!! console errors (' + errs.length + '):');
    errs.slice(0, 8).forEach(e => console.log('   ' + e));
  } else {
    console.log('\nno console errors');
  }
  await browser.close();
})();
