// 验收用模拟模型：按场景给出接近真实模型的回答（OpenAI 兼容，流式）。
// 刻意模仿真实模型的习惯：修订只给原文片段、不给字符偏移；有时会先查资料。
const http = require('http');
const log = [];
const P = (reply, body) => reply + '\n<plan>' + JSON.stringify(body) + '</plan>';
const now = user => user.split('【作者现在说】').pop().split('【本轮已自动查阅')[0];
const looked = user => /本轮已自动查阅的作品资料/.test(user);
const id = (user, re) => Number((user.match(re) || [])[1]) || undefined;

function agent(sys, user) {
  const t = now(user);
  const chapterId = id(sys + user, /chapterId=(\d+)/);
  if (/第几章|出场|在哪|提到/.test(t)) {
    if (!looked(user)) return P('我先在作品里查一下。', { steps: [{ tool: 'search_novel_text', title: '搜索「林昭」', args: { query: '林昭', limit: 6 } }] });
    return P('林昭在**第一章《雨夜来客》**第一段就出场了：他站在窗边看路灯。设定里写他是前刑警、现私家侦探。', { steps: [], suggestions: ['给林昭补点过去', '续写当前章'] });
  }
  if (/补|背景|经历/.test(t)) {
    if (!looked(user)) return P('先看看林昭现有的设定。', { steps: [{ tool: 'search_novel_text', title: '查找林昭的设定', args: { query: '林昭', limit: 6 } }] });
    const eid = id(user, /设定·林昭（entityId=(\d+)）/);
    return P('建议补一条：十年前因南街大火一案离开警队。这能解释他对案子的沉默。', { steps: eid ? [{ tool: 'upsert_entity_fact', title: '补充林昭的过去', args: { entityId: eid, description: '前刑警，现私家侦探。习惯把话说一半。十年前因南街大火一案离开警队。' } }] : [] });
  }
  if (/续写/.test(t)) return P('好，接着当前章往下写。', { steps: [{ tool: 'continue_chapter', title: '续写约 300 字', args: { targetWords: 300, instruction: '让苏黎拿出验尸报告' } }] });
  if (/改得|改紧张|这段|改一下/.test(t)) {
    const sel = (sys.match(/选中了一段文字[\s\S]*?「([\s\S]*?)」/) || [])[1];
    const snippet = sel ? sel.trim() : '雨下了整夜。';
    return P('把这句改得更有压迫感，只动这一处，其他不变。', { steps: [{ tool: 'propose_revision_batch', title: '修改开头一句', args: { instruction: '更紧张', items: [{ chapterId, originalSnippet: snippet, text: '雨砸了一整夜，像有人在屋顶上不停地敲门。', reason: '开头更有压迫感' }] } }] });
  }
  if (/一致性|审校|检查/.test(t)) return P('我对当前章做一次一致性检查。', { steps: [{ tool: 'review_consistency', title: '检查当前章', args: { scope: 'chapter' } }] });
  if (/开一本|就按/.test(t)) return P('好，建书并先生成整套方案。', { steps: [
    { tool: 'create_novel', title: '新建《雾港》', args: { title: '雾港', genre: '悬疑', description: '港口小城里，一把钥匙牵出十年前的火。', premise: '退役刑警林昭回到雾港，追查十年前的大火。' } },
    { tool: 'start_generation_flow', title: '生成整套方案', args: { stage: 'plan', chapterCount: 2, chapterWords: 800, seed: '退役刑警林昭回到雾港，追查十年前的大火。' } }] });
  return P('可以从人物、情节或世界观入手。你想先聊哪一块？', { steps: [], suggestions: ['林昭第几章出场？', '续写当前章'] });
}

function answer(sys, user) {
  if (sys.includes('共创助手')) return JSON.stringify({ reply: '先定一个核心取舍。', steps: [], decision: { question: '读者最先被什么吸引？', options: [
    { title: '一桩没有尸体的案子', summary: '开篇就是失踪案，悬念直接拉满。', tradeoff: '节奏快，人物要后补。', instruction: '以一桩没有尸体的失踪案开篇。', recommended: true },
    { title: '主角的旧伤', summary: '从林昭的过去切入，慢慢带出案子。', tradeoff: '代入感强，开头偏慢。', instruction: '从林昭十年前离开警队的旧事切入。' }] } });
  if (sys.includes('合著者') || sys.includes('创作智能体')) return agent(sys, user);
  if (sys.includes('长篇小说策划')) {
    if (/JSON 数组/.test(user)) return JSON.stringify([{ title: '第一章 回港', summary: '林昭回到雾港，发现旧宅门锁被换。' }, { title: '第二章 钥匙', summary: '一把蓝铜钥匙把他引向十年前的火场。' }]);
    return /大纲/.test(user) ? '一、回港：林昭回到雾港。\n二、钥匙：旧案重启。\n三、火场：真相浮出。' : '核心看点：失踪与旧火。主角：林昭，退役刑警。世界：终年起雾的港口小城。';
  }
  if (sys.includes('创作编辑')) return '雨砸了一整夜，像有人在屋顶上不停地敲门。';
  if (sys.includes('审校') || /矛盾/.test(user)) return '【注意】苏黎的年龄\n设定写二十七岁，正文未提及，暂无矛盾。';
  return '苏黎把一份折得很旧的验尸报告推到桌上。"你自己看，"她说，"死亡时间对不上。"林昭没有伸手。';
}

http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  if (req.url === '/log') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(log)); }
  if (req.url === '/fail401') { failNext = 401; res.writeHead(200); return res.end('ok'); }
  if (req.url.endsWith('/models')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{"data":[{"id":"mock"}]}'); }
  let body = '';
  req.on('data', c => body += c);
  req.on('end', () => {
    if (failNext) { const code = failNext; failNext = 0; res.writeHead(code, { 'Content-Type': 'application/json' }); return res.end('{"error":{"message":"invalid key"}}'); }
    const j = JSON.parse(body || '{}');
    const sys = j.messages?.find(m => m.role === 'system')?.content || '';
    const user = j.messages?.filter(m => m.role === 'user').map(m => m.content).join('\n') || '';
    const text = answer(sys, user);
    log.push({ sel: /作者在正文里选中了一段文字/.test(sys), sys: sys.slice(0, 24), now: now(user).slice(0, 60), out: text.slice(0, 100), sysTail: sys.slice(-200), userLen: user.length });
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    let i = 0;
    const tick = () => {
      if (i >= text.length) { res.write('data: ' + JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] }) + '\n\n'); return res.end('data: [DONE]\n\n'); }
      res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: text.slice(i, i + 20) } }] }) + '\n\n'); i += 20; setTimeout(tick, 8);
    };
    tick();
  });
}).listen(Number(process.env.MOCK_PORT || 5179), () => console.log("mock ready"));
let failNext = 0;
