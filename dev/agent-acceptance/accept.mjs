// 智能体验收：无头 Chrome + CDP，按场景操作真实界面，输出结果与截图。
// usage: node accept.mjs <outDir> [width] [height] [lang] [onlyScenario]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [outDir, W = '1440', H = '900', LANG = 'zh', ONLY = ''] = process.argv.slice(2);
const APP = process.env.APP_URL || 'http://localhost:5188/app/index.html';
const MOCK = process.env.MOCK_URL || 'http://127.0.0.1:5179';
const SP = path.dirname(new URL(import.meta.url).pathname).replace(/^\/([A-Z]:)/, '$1');
const profile = path.join(outDir, '.profile');
fs.rmSync(profile, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `--window-size=${W},${H}`, '--hide-scrollbars', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let target;
for (let i = 0; i < 50 && !target; i++) { await sleep(200); try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r));
let id = 0; const pending = new Map(); const errors = [];
ws.addEventListener('message', ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? a.description).join(' '));
});
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evalJs = async expr => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, timeout: 60000 });
  if (r.result?.exceptionDetails) return { __error: r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text };
  return r.result?.result?.value;
};
const shot = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); const f = path.join(outDir, name + '.png'); fs.writeFileSync(f, Buffer.from(s.result.data, 'base64')); return f; };

await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: 1, mobile: +W < 600 });
await send('Page.navigate', { url: APP });
await sleep(2200);
await evalJs(`localStorage.setItem('yan.lang','${LANG}'); localStorage.setItem('yan.agentOpen','1'); 1`);
await evalJs(`(async () => { ${fs.readFileSync(path.join(SP, 'seed.js'), 'utf8')} })()`);
await send('Page.navigate', { url: APP });
await sleep(2400);

// 页面内的通用帮手
await evalJs(`
window.MOCK = '${MOCK}';
window.T = {
  wait: async (fn, ms = 20000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) return false; await new Promise(r => setTimeout(r, 80)); } return true; },
  online: () => { AI.cfg = { ...AI.cfg, provider: 'openai-compatible', endpoint: MOCK + '/v1', apiKey: 'sk-mock', model: 'deepseek-chat', temperature: 0.8 }; aiNotifyState && aiNotifyState(); },
  offline: () => { AI.cfg = { ...AI.cfg, provider: 'local' }; aiNotifyState && aiNotifyState(); },
  say: async text => { const n = AGENT.messages.length; await agentSend(text); await T.wait(() => !AGENT.busy); return AGENT.messages.at(-1); },
  run: async m => { const b = document.querySelector('[data-ag-run="' + m.id + '"]'); if (!b) return 'no run button'; b.click(); await new Promise(r => setTimeout(r, 120)); await T.wait(() => !AGENT.busy, 60000); return m.plan.state; },
  bodyText: () => document.querySelector('#agent-body').innerText,
  last: () => AGENT.messages.at(-1),
  top: () => { const b = document.querySelector('#agent-body'); b.scrollTop = 0; },
  // 英文界面下仍显示的中文界面文字（作品内容、书名号/引号里的名字除外）
  leftover: () => { if (I18N.lang !== 'en') return []; const out = new Set(); for (const root of document.querySelectorAll('#agent, #dialog')) { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const el = n.parentElement; if (!el || el.closest(I18N.skip) || !el.getClientRects().length) continue; const t = n.nodeValue.replace(/《[^》]*》|「[^」]*」|“[^”]*”/g, '').trim(); if (/[一-鿿]/.test(t)) out.add(t.slice(0, 60)); } } return [...out]; },
  bottom: () => { const b = document.querySelector('#agent-body'); b.scrollTop = b.scrollHeight; }
}; 1`);

const scenarios = JSON.parse(fs.readFileSync(path.join(SP, 'scenarios.json'), 'utf8'));
const report = [];
for (const sc of scenarios) {
  if (ONLY && !sc.name.startsWith(ONLY)) continue;
  const before = errors.length;
  const value = await evalJs(`(async () => { ${sc.js} })()`);
  await sleep(300);
  const leftover = await evalJs('T.leftover()');
  const file = sc.shot === false ? null : await shot(sc.name);
  report.push({ name: sc.name, value, leftover, errors: errors.slice(before), file });
  console.log('■ ' + sc.name + '\n  ' + JSON.stringify(value) + (errors.length > before ? '\n  ERRORS: ' + errors.slice(before).join(' | ') : ''));
}
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
ws.close(); chrome.kill();
