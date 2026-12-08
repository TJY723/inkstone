/* 导入解析层冒烟测试：用真实形状的中文小说文本验证分章 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '../app/js/10-import.js'), 'utf8');

// 最小运行环境
const ctx = {
  console,
  wordCount: (t) => {
    const s = String(t || '').replace(/\s+/g, '');
    return s.length;
  },
  fmtNum: (n) => String(n),
  esc: (s) => String(s == null ? '' : s),
  kindLabel: (k) => ({ character: '人物', location: '地点' })[k] || k,
  sleep: () => Promise.resolve(),
  S: { ai: { on: true } },
  AI: { cfg: { provider: 'local', endpoint: '' } },
  genStatusHtml: () => '',
  streamingCandHtml: () => '',
  toast: () => {},
  openDialog: () => {},
  closeDialog: () => {},
  $: () => null, $$: () => [],
  ICO: {},
  renderView: () => {},
  loadNovels: async () => {},
  selectNovel: async () => {},
  refreshNovelSwitch: async () => {},
  dbAdd: async () => 1,
  now: Date.now,
  loadPrompts: async () => {},
  aiGenerate: async () => ''
};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(src, ctx);

const { parseNovelText, guessGenre, splitByLength, parseNovelMeta, mineEntities, parseEntityLines } = ctx;

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  → ' + extra : '')); }
}

/* ---------- 用例 1：标准「第X章」 ---------- */
console.log('\n[1] 标准章节标记');
const t1 = `《寒山纪》
作者：林某
类型：仙侠

第一章 初入寒山
少年背着破旧的行囊，踏上了青石台阶。
他抬头看向山门，雾气很重。

第二章 拜师
执事长老打量了他很久。
"你叫什么名字？"

第三章 试剑
剑鸣声在山谷里回荡了很久。
`;
const r1 = parseNovelText(t1);
ok('识别章节数 = 3', r1.chapters.length === 3, '实际 ' + r1.chapters.length);
ok('章节标题正确', r1.chapters[0] && r1.chapters[0].title === '第一章 初入寒山', r1.chapters[0] && r1.chapters[0].title);
ok('正文不含标题行', r1.chapters[0] && !r1.chapters[0].content.startsWith('第一章'), JSON.stringify(r1.chapters[0] && r1.chapters[0].content.slice(0, 20)));
ok('识别书名', r1.title === '寒山纪', r1.title);
ok('识别作者', r1.author === '林某', r1.author);
ok('题材来自元信息', r1.genre === '仙侠', r1.genre);
ok('hasMarks = true', r1.hasMarks === true);
ok('字数 > 0', r1.totalWords > 0, r1.totalWords);

/* ---------- 用例 2：中文数字 + 卷 ---------- */
console.log('\n[2] 中文数字与卷结构');
const t2 = `第一卷 风起
第一章 雨夜
雨下了整夜。

第二章 破晓
天亮时雨停了。

第二卷 云涌
第三章 旧敌
他看见了那个身影。
`;
const r2 = parseNovelText(t2);
ok('章节数 = 3（卷不计入）', r2.chapters.length === 3, '实际 ' + r2.chapters.length);
ok('卷归属正确（第3章属于第二卷）',
   r2.chapters[2] && r2.chapters[2].volume === '第二卷 云涌',
   r2.chapters[2] && r2.chapters[2].volume);

/* ---------- 用例 3：楔子 / 尾声 / 番外 ---------- */
console.log('\n[3] 特殊章节名');
const t3 = `楔子
很久以前，这里是一座城。

第一章 归来
他回来了。

尾声
后来没有人再见过他。

番外·雪
那一年的雪很大。
`;
const r3 = parseNovelText(t3);
ok('识别 4 个部分', r3.chapters.length === 4, '实际 ' + r3.chapters.length);
ok('楔子在首位', r3.chapters[0] && r3.chapters[0].title === '楔子', r3.chapters[0] && r3.chapters[0].title);
ok('识别番外', r3.chapters.some(c => c.title.includes('番外')));

/* ---------- 用例 4：无标记自动切分 ---------- */
console.log('\n[4] 无章节标记');
const para = '这是一段没有任何章节标记的正文内容，用来测试自动切分是否工作。\n';
const t4 = para.repeat(400);
const r4 = parseNovelText(t4);
ok('hasMarks = false', r4.hasMarks === false);
ok('自动切成多节', r4.chapters.length > 1, '实际 ' + r4.chapters.length);
const avg = r4.totalWords / r4.chapters.length;
ok('每节长度接近 3200', avg > 2000 && avg < 4200, Math.round(avg));
ok('切分不丢内容', Math.abs(r4.totalWords - t4.replace(/\s+/g, '').length) < t4.length * 0.02,
   r4.totalWords + ' vs ' + t4.replace(/\s+/g, '').length);

/* ---------- 用例 5：Chapter N ---------- */
console.log('\n[5] 英文 Chapter');
const t5 = `Chapter 1 The Beginning
It was a dark night.

Chapter 2 The Return
He came back.
`;
const r5 = parseNovelText(t5);
ok('识别 2 章', r5.chapters.length === 2, '实际 ' + r5.chapters.length);

/* ---------- 用例 6：题材推断 ---------- */
console.log('\n[6] 题材推断');
ok('玄幻', guessGenre('灵气 修炼 宗门 境界 丹药 真元 '.repeat(5)) === '玄幻');
ok('科幻', guessGenre('飞船 星舰 殖民 人工智能 基因 量子 '.repeat(5)) === '科幻');
ok('悬疑', guessGenre('凶手 尸体 线索 侦探 案发 嫌疑 '.repeat(5)) === '悬疑');
ok('无关文本 → 未分类', guessGenre('今天天气不错，我去买了菜。') === '未分类');

/* ---------- 用例 7：脏数据健壮性 ---------- */
console.log('\n[7] 异常输入');
ok('空字符串不抛错', (() => { try { parseNovelText(''); return true; } catch (e) { return false; } })());
ok('null 不抛错', (() => { try { parseNovelText(null); return true; } catch (e) { return false; } })());
ok('只有空白', (() => { const r = parseNovelText('   \n\n  \n'); return r.chapters.length === 1; })());
ok('CRLF 换行', parseNovelText('第一章 甲\r\n内容甲\r\n\r\n第二章 乙\r\n内容乙').chapters.length === 2);
ok('超长单行不误判为标题', parseNovelText('第一章 甲\n' + '啊'.repeat(300)).chapters.length === 1);

/* ---------- 用例 8：实体挖掘 ---------- */
console.log('\n[8] 本地实体挖掘');
const t8 = Array(6).fill('林昭说道：“走吧。”苏黎说道：“好。”').join('\n')
  + '\n' + Array(6).fill('他望向寒山城，又看了看云梦谷。').join('\n');
const r8 = parseNovelText(t8);
const ents = mineEntities(r8.chapters, 18);
ok('挖掘出实体', ents.length > 0, ents.length);
ok('包含人物', ents.some(e => e.kind === 'character'), JSON.stringify(ents.map(e => e.name)));
ok('包含地点', ents.some(e => e.kind === 'location'));

/* ---------- 用例 9：AI 输出解析 ---------- */
console.log('\n[9] AI 设定行解析');
const lines = parseEntityLines(`1. 人物|林昭|主角，剑修
- 地点|寒山城|故事起点
人物｜苏黎｜女主角
这不是合法行
物品|断剑|信物`);
ok('解析出 3 条', lines.length === 3, lines.length);
ok('物品被过滤', !lines.some(l => l.name === '断剑'));
ok('兼容全角竖线', lines.some(l => l.name === '苏黎'));

console.log('\n' + '='.repeat(44));
console.log(`通过 ${pass} · 失败 ${fail}`);
process.exit(fail ? 1 : 0);
