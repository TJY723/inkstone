const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const js = f => fs.readFileSync(path.join(__dirname, '../../app/js', f), 'utf8');
const ctx = vm.createContext({ console, URL });
vm.runInContext(js('20-agent-tools.js'), ctx);
vm.runInContext(js('22-ai-import.js'), ctx);
const run = expr => vm.runInContext(expr, ctx);
const plan = (text, env = {}) => JSON.parse(JSON.stringify(ctx.agentLocalPlan(text, { online: false, aiOn: true, hasChapter: true, ...env })));
const tools = p => p.steps.map(s => s.tool);

/* ---------- 离线规划 ---------- */
test('offline planner turns a multi-part request into ordered steps', () => {
  const p = plan('设计两个反派，然后生成 12 节大纲，再检查一致性');
  assert.deepEqual(tools(p), ['create_content', 'generate_outline', 'review_consistency']);
  assert.equal(p.steps[0].args.kind, 'character');
  assert.equal(p.steps[0].args.count, 2);
  assert.equal(p.steps[1].args.count, 12);
});

test('offline planner extracts word counts for continuation', () => {
  const p = plan('续写 800 字，节奏紧一点');
  assert.deepEqual(tools(p), ['continue_chapter']);
  assert.equal(p.steps[0].args.targetWords, 800);
});

test('offline planner recognizes several entity kinds in one sentence', () => {
  const p = plan('补一个宗门地点和一件信物');
  assert.deepEqual(p.steps.map(s => s.args.kind).sort(), ['item', 'location']);
});

test('navigation, settings and ideas map to their tools', () => {
  assert.deepEqual(tools(plan('打开时间线')), ['open_page']);
  assert.equal(plan('打开时间线').steps[0].args.view, 'timeline');
  assert.deepEqual(tools(plan('帮我配置 DeepSeek 的 API Key')), ['open_settings']);
  const idea = plan('记一下灵感：路灯在最后一章再亮一次');
  assert.deepEqual(tools(idea), ['add_idea']);
  assert.match(idea.steps[0].args.text, /路灯/);
});

test('questions get a help reply without steps', () => {
  const p = plan('你能做什么？');
  assert.equal(p.steps.length, 0);
  assert.match(p.reply, /创作智能体/);
});

test('unrecognized requests fall back to compose online, settings offline', () => {
  assert.deepEqual(tools(plan('让故事更有宿命感', { online: true })), ['create_content']);
  assert.equal(plan('让故事更有宿命感', { online: true }).steps[0].args.kind, 'auto');
  assert.deepEqual(tools(plan('让故事更有宿命感')), ['open_settings']);
});

/* ---------- 可用性 ---------- */
test('availability blocks online-only tools offline and chapter tools without a chapter', () => {
  const avail = (tool, args, env) => JSON.parse(JSON.stringify(ctx.agentStepAvailability({ tool, args }, { online: false, aiOn: true, hasChapter: true, ...env })));
  assert.equal(avail('create_content', { kind: 'note' }).runnable, false);
  assert.equal(avail('create_content', { kind: 'note' }, { online: true }).runnable, true);
  assert.equal(avail('create_content', { kind: 'character' }).level, 'basic');
  assert.equal(avail('continue_chapter', {}, { hasChapter: false }).runnable, false);
  assert.equal(avail('generate_map', {}).level, 'full');
  assert.equal(avail('create_content', { kind: 'character' }, { aiOn: false }).runnable, false);
  assert.equal(avail('open_page', { view: 'world' }, { aiOn: false }).runnable, true);
});

/* ---------- 模型输出校验 ---------- */
test('model plans are parsed, unknown tools dropped and args clamped', () => {
  const p = JSON.parse(JSON.stringify(ctx.agentParsePlan('```json\n{"reply":"好的","questions":["主角叫什么？"],"steps":[{"tool":"create_content","args":{"kind":"character","count":99,"instruction":"反派"}},{"tool":"rm_rf","args":{}},{"tool":"generate_outline","args":{"count":3}}]}\n```')));
  assert.equal(p.reply, '好的');
  assert.deepEqual(p.questions, ['主角叫什么？']);
  assert.deepEqual(tools(p), ['create_content', 'generate_outline']);
  assert.equal(p.steps[0].args.count, 3);
  assert.equal(p.steps[1].args.count, 8);
});

test('model plans tolerate prose around the JSON and reject garbage', () => {
  const p = ctx.agentParsePlan('当然，计划如下：{"reply":"x","steps":[{"tool":"open_page","args":{"view":"nowhere"}}]} 希望有帮助');
  assert.equal(p.steps[0].args.view, 'dash');
  assert.throws(() => ctx.agentParsePlan('我不知道'), /计划/);
});

test('system prompt lists every tool and reflects offline state and extra rules', () => {
  const offline = ctx.agentSystemPrompt({ online: false, novelTitle: '长夜行' }, '人名用两字');
  for (const name of Object.keys(run('AGENT_TOOLS'))) assert.ok(offline.includes(name), name);
  assert.match(offline, /离线模式/);
  assert.match(offline, /长夜行/);
  assert.match(offline, /人名用两字/);
  assert.match(ctx.agentSystemPrompt({ online: true, model: 'deepseek-chat' }), /已连接模型接口（deepseek-chat）/);
});

/* ---------- 兼容 OpenAI 的配置导入 ---------- */
const cfg = t => JSON.parse(JSON.stringify(ctx.aiParseConfig(t)));

test('imports JSON configs, including nested ones', () => {
  assert.deepEqual(cfg('{"base_url":"https://api.deepseek.com/v1/","api_key":"sk-abc123456789xyz","model":"deepseek-chat","temperature":0.7}'),
    { endpoint: 'https://api.deepseek.com/v1', apiKey: 'sk-abc123456789xyz', model: 'deepseek-chat', temperature: 0.7, format: 'JSON' });
  const nested = cfg('{"providers":[{"name":"kimi","baseURL":"https://api.moonshot.cn/v1/chat/completions","apiKey":"sk-kimi0000000000","models":[{"id":"moonshot-v1-8k"}]}]}');
  assert.equal(nested.endpoint, 'https://api.moonshot.cn/v1');
  assert.equal(nested.apiKey, 'sk-kimi0000000000');
  assert.equal(nested.model, 'moonshot-v1-8k');
});

test('imports .env files', () => {
  const r = cfg('# 注释\nOPENAI_BASE_URL="https://dashscope.aliyuncs.com/compatible-mode/v1"\nOPENAI_API_KEY=sk-qwen1234567890\nOPENAI_MODEL=qwen-plus');
  assert.equal(r.endpoint, 'https://dashscope.aliyuncs.com/compatible-mode/v1');
  assert.equal(r.apiKey, 'sk-qwen1234567890');
  assert.equal(r.model, 'qwen-plus');
});

test('imports cURL commands', () => {
  const r = cfg(`curl https://api.deepseek.com/chat/completions \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer sk-curl1234567890" \\
  -d '{"model": "deepseek-chat", "messages": []}'`);
  assert.equal(r.format, 'cURL');
  assert.equal(r.endpoint, 'https://api.deepseek.com');
  assert.equal(r.apiKey, 'sk-curl1234567890');
  assert.equal(r.model, 'deepseek-chat');
});

test('imports Python and JS SDK snippets', () => {
  const py = cfg('client = OpenAI(api_key="sk-py1234567890ab", base_url="http://127.0.0.1:11434/v1")\nclient.chat.completions.create(model="qwen2.5:14b", temperature=0.9)');
  assert.equal(py.endpoint, 'http://127.0.0.1:11434/v1');
  assert.equal(py.apiKey, 'sk-py1234567890ab');
  assert.equal(py.model, 'qwen2.5:14b');
  assert.equal(py.temperature, 0.9);
  const jsr = cfg("new OpenAI({ baseURL: 'https://openrouter.ai/api/v1', apiKey: 'sk-or-1234567890' })");
  assert.equal(jsr.endpoint, 'https://openrouter.ai/api/v1');
  assert.equal(jsr.apiKey, 'sk-or-1234567890');
});

test('rejects non-http endpoints and returns empty fields for unrelated text', () => {
  assert.equal(cfg('{"base_url":"file:///etc/passwd"}').endpoint, '');
  assert.deepEqual(cfg('今天天气不错'), { endpoint: '', apiKey: '', model: '', temperature: null, format: '' });
});

/* ---------- 对话式回答 ---------- */
test('a discussion reply without a plan block has no steps', () => {
  const r = JSON.parse(JSON.stringify(ctx.agentParseReply('我觉得反派可以有三个方向：\n1. 旧友\n2. 师父\n3. 另一个自己')));
  assert.match(r.reply, /三个方向/);
  assert.deepEqual(r.steps, []);
});

test('reply text and the trailing <plan> block are separated and validated', () => {
  const r = JSON.parse(JSON.stringify(ctx.agentParseReply('好，就按方案二来。\n<plan>{"steps":[{"tool":"create_novel","args":{"title":"雾城","genre":"悬疑","premise":"侦探回到雾城查旧火"}},{"tool":"save_note","args":{"title":"雾城设定","text":"起雾的夜里火点不着。"}},{"tool":"nope","args":{}}],"suggestions":["先写第一章","再补两个配角"]}</plan>')));
  assert.equal(r.reply, '好，就按方案二来。');
  assert.deepEqual(tools(r), ['create_novel', 'save_note']);
  assert.equal(r.steps[0].args.premise, '侦探回到雾城查旧火');
  assert.deepEqual(r.suggestions, ['先写第一章', '再补两个配角']);
});

test('a broken plan block still keeps the reply', () => {
  const r = ctx.agentParseReply('这是回答。<plan>{"steps":[ 坏掉了');
  assert.equal(r.reply, '这是回答。');
  assert.equal(r.steps.length, 0);
});

test('legacy pure-JSON replies remain supported', () => {
  const r = ctx.agentParseReply('{"reply":"旧格式","steps":[{"tool":"open_settings","args":{}}]}');
  assert.equal(r.reply, '旧格式');
  assert.equal(r.steps[0].tool, 'open_settings');
});

test('streaming preview hides a plan block while it is being written', () => {
  assert.equal(ctx.agentReplyPreview('回答正文\n<pla'), '回答正文');
  assert.equal(ctx.agentReplyPreview('回答正文\n<plan>{"steps":[{"tool":"cre'), '回答正文');
  assert.equal(ctx.agentReplyPreview('{"reply":"旧格式里\n的回答'), '旧格式里\n的回答');
});

test('offline planner starts a new novel from a natural sentence', () => {
  const p = plan('我想写一本《雾城》，民国悬疑，侦探回乡查旧火');
  assert.deepEqual(tools(p), ['create_novel']);
  assert.equal(p.steps[0].args.title, '雾城');
  assert.match(p.steps[0].args.premise, /侦探回乡/);
});

test('system prompt asks for natural replies with an optional plan block', () => {
  const s = ctx.agentSystemPrompt({ online: true, brief: '设定库：\n- 林昭（人物）：前刑警' });
  assert.match(s, /合著者/);
  assert.match(s, /<plan>/);
  assert.match(s, /作品资料/);
  assert.match(s, /林昭/);
});

test('reply formatter escapes HTML and renders lists, headings and bold', () => {
  const fctx = vm.createContext({ console, esc: s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]) });
  vm.runInContext(js('20-agent-tools.js') + '\n' + js('21-agent.js'), fctx);
  const html = fctx.agentFormat('### 方案\n- **旧友**：背叛\n- 师父\n\n1. 第一步\n<script>alert(1)</script>');
  assert.match(html, /<h4>方案<\/h4>/);
  assert.match(html, /<ul><li><b>旧友<\/b>：背叛<\/li><li>师父<\/li><\/ul>/);
  assert.match(html, /<ol><li>第一步<\/li><\/ol>/);
  assert.ok(!html.includes('<script>'));
});

test('offline plans are written in English when the interface is English', () => {
  const ectx = vm.createContext({ console, I18N: { lang: 'en', t: s => ({ '时间线': 'Timeline', '生成故事大纲': 'Generate story outline' })[s] || s } });
  vm.runInContext(js('20-agent-tools.js'), ectx);
  const p = JSON.parse(JSON.stringify(ectx.agentLocalPlan('设计两个反派，然后生成 12 节大纲，再打开时间线', { online: false, aiOn: true, hasChapter: true })));
  assert.deepEqual(p.steps.map(s => s.title), ['Generate 2 characters', 'Generate a 12-part outline', 'Open “Timeline”']);
  assert.match(p.reply, /^Here’s what I understood: generate 2 characters, generate a 12-part outline, open “Timeline”\./);
  assert.ok(!/[一-鿿]/.test(p.reply));
});
