// 按验收标准核对每个场景的实际结果
const fs = require('fs');
const report = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const r = Object.fromEntries(report.map(x => [x.name.split('-')[0], x.value || {}]));
const en = process.argv[3] === 'en';
const checks = [
  ['A1', '离线欢迎页有示例与离线说明', v => v.examples?.length >= 3 && v.offlineNote],
  ['A2', '离线自由提问：说明需要模型，不贴帮助长文', v => /离线模式下我没法|Offline, I can/.test(v.text) && v.text.length < (en ? 260 : 160)],
  ['A3', '离线指令能执行并出候选', v => v.state === 'done' && /candidate/.test(v.results?.[0] || '')],
  ['C1', '问作品里的事：自动查阅、回答带出处、无需确认', v => v.lookups?.length >= 1 && /第一章/.test(v.text) && !v.plan],
  ['D1', '修改设定：先查再提计划，确认前可见对照', v => v.lookups?.length >= 1 && v.steps?.[0] === 'upsert_entity_fact' && v.preview],
  ['D2', '确认后设定真的改了，并有撤销回执', v => v.state === 'done' && v.after !== v.before && /十年前/.test(v.after) && /receipt/.test(v.result?.[0])],
  ['D3', '操作历史能撤销，设定恢复原样', v => v.undoButton && !/十年前/.test(v.after || '')],
  ['E1', '续写当前章生成追加候选', v => v.state === 'done' && v.result === 'append' && v.preview],
  ['E2', '追加到章末后正文与编辑器都变长', v => v.clicked && v.len1 > v.len0 && v.editor === v.len1],
  ['F1', '无选区改写：不需字符位置，生成待审核修改', v => v.steps?.[0] === 'propose_revision_batch' && /^review/.test(v.status?.[0])],
  ['F2', '选区改写：有提示、有引用、模型收到选区、生成修改', v => v.chipShown && v.chipHiddenAfterSend && v.quote && v.sawSelection && /^review/.test(v.status?.[0])],
  ['F3', '对话里直接采纳：只替换选中那句，跳到写作页', v => v.inline?.length === 1 && v.applied && v.after !== v.before && v.view === 'write' && v.editorHas],
  ['F4', '集中审核列表显示每批改了什么', v => v.rows?.length >= 1 && /→/.test(v.rows[0]) && /·/.test(v.rows[0])],
  ['G1', '要求审校当前章时自动执行并打开审校页', v => v.auto && v.view === 'review' && v.state === 'done'],
  ['B1', '新想法给出方向选择卡', v => v.decision && v.options?.length >= 2],
  ['B2', '开新书并生成方案，切到新作品', v => v.state === 'done' && v.novels === 1 && v.gen?.length === 2],
  ['H1', '接口报错：说明原因，不生成无关计划', v => /没能拿到模型的回答|couldn’t get an answer/i.test(v.text) && !v.note],
  ['H2', '中途停止能停下，界面恢复可用', v => /已停止/.test(v.text) && !v.busy && !v.sendDisabled],
  ['I1', '切换作品对话互不串，切回恢复', v => v.nA === v.back && v.nB !== v.nA && v.sessionId],
  ['I2', '新对话会归档旧对话，可在列表找到', v => v.after === 0 && /对话历史|Conversation history/.test(v.chats || '')],
  ['H3', '出错后重试：替换失败那轮，得到回答', v => v.retryButton && v.after && !v.failedKept && v.count === 2],
  ['A4', '离线提问带"连接模型"按钮和可做的事', v => v.connect && v.suggestions?.length >= 2]
];
// 英文界面：每个场景结束时，智能体面板和对话框里不应还有中文界面文字
if (en) {
  const left = report.flatMap(x => (x.leftover || []).map(t => x.name.split('-')[0] + ' ' + t));
  r.Z1 = { left };
  checks.push(['Z1', '英文界面下智能体面板和对话框没有残留中文', v => v.left.length === 0]);
}
let pass = 0, ran = 0;
for (const [k, desc, fn] of checks) {
  if (!(k in r)) continue;
  ran++;
  let ok = false; try { ok = !!fn(r[k]); } catch (_) {}
  if (ok) pass++;
  console.log(`${ok ? '通过' : '未通过'}  ${k}  ${desc}${ok ? '' : '\n        实际：' + JSON.stringify(r[k]).slice(0, k === 'Z1' ? 3000 : 300)}`);
}
console.log(`\n${pass} / ${ran} 通过`);
