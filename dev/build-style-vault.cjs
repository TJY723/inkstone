// 把 D:\NovelStudio\prompts\novel-style-distillation 编译为 app/js/02e-style-vault.js
// 用法：node dev/build-style-vault.cjs [文风库目录]
const fs = require('fs');
const path = require('path');
const SRC = process.argv[2] || 'D:/NovelStudio/prompts/novel-style-distillation';
const OUT = path.join(__dirname, '../app/js/02e-style-vault.js');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8').replace(/\r\n/g, '\n');
const codeBlocks = t => [...t.matchAll(/```(?:markdown)?\n([\s\S]*?)```/g)].map(m => m[1].trim());
const clean = s => s.replace(/\*\*/g, '').replace(/`/g, '').replace(/\n{3,}/g, '\n\n').trim();
// 去掉投喂模板末尾的 [Task Input]，便于作为系统约束注入
const stripTask = s => s.split(/\n\[Task Input\]|\n\[输入草稿\]/)[0].trim();

const genres = [];
for (const f of fs.readdirSync(SRC).filter(f => /^\d{2}-.*\.md$/.test(f)).sort()) {
  const t = read(f);
  const title = t.split('\n')[0].replace(/^#\s*/, '').trim();
  const sub = (t.match(/^> 适用子类：(.*)$/m) || [, ''])[1].trim();
  const rules = (t.match(/## 一、[^\n]*\n([\s\S]*?)\n---/) || [, ''])[1];
  const authors = (t.match(/## 二、[^\n]*\n([\s\S]*?)\n---/) || [, ''])[1];
  const block = codeBlocks(t)[0] || '';
  genres.push({ id: f.slice(0, 2), file: f, title, sub,
    rules: clean(rules), authors: clean(authors), prompt: stripTask(block) });
}

const authorsAdv = [];
{
  const t = read('author-styles-advanced.md');
  for (const part of t.split(/\n## \d+\. /).slice(1)) {
    const name = part.split('\n')[0].trim();
    const block = codeBlocks(part)[0] || '';
    const finger = clean((part.match(/### 风格指纹与精神内核\n([\s\S]*?)- \*\*专属 System Prompt/) || [, ''])[1]);
    authorsAdv.push({ name, finger, prompt: stripTask(block) });
  }
}
{
  const t = read('platform-styles-fanqie-feilu.md');
  const names = ['番茄流（短剧化强情绪反转）', '飞卢流（超频脑洞数据化碾压）'];
  codeBlocks(t).forEach((b, i) => authorsAdv.push({ name: names[i] || '平台流派' + i, finger: '', prompt: stripTask(b), platform: true }));
}

const tropes = JSON.parse(read('100-shuangwen-tropes.json'));
const vertical = JSON.parse(read('100-vertical-genres.json'));
const purifier = codeBlocks(read('anti-ai-slang-purifier.md'))[0] || '';
const distiller = codeBlocks(read('meta-distiller-engine.md'))[0] || '';

const vault = { genres, authors: authorsAdv, tropes, vertical, purifier, distiller };
const js = `/* 自动生成：dev/build-style-vault.cjs，来源 ${SRC.replace(/\\/g, '/')}
   请勿手改；更新文风库后重新运行脚本。 */
const STYLE_VAULT = ${JSON.stringify(vault, null, 1)};
`;
fs.writeFileSync(OUT, js);
console.log(`genres ${genres.length}, authors ${authorsAdv.length}, tropes ${tropes.length}, vertical ${vertical.length}, bytes ${js.length}`);
for (const g of genres) if (!g.prompt || !g.rules) console.log('WARN missing part', g.file);
for (const a of authorsAdv) if (!a.prompt) console.log('WARN missing prompt', a.name);
