// 创作智能体验收：一条命令启动页面服务和模拟模型，跑完全部场景并按验收标准核对。
// 用法：npm run accept:agent            （中文桌面，全部场景）
//       node dev/agent-acceptance/run.mjs en 1440 900
//       node dev/agent-acceptance/run.mjs zh 390 844
// 需要本机安装 Chrome（或设置环境变量 CHROME 指向 chrome.exe）。不会访问真实模型，也不花钱。
import { spawn, execFileSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname).replace(/^\/([A-Z]:)/, '$1');
const root = path.resolve(here, '../..');
const [lang = 'zh', W = '1440', H = '900'] = process.argv.slice(2);
const APP_PORT = 5198, MOCK_PORT = 5199;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };

// 1. 静态页面服务
const server = http.createServer((q, s) => {
  const file = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (!file.startsWith(root)) { s.writeHead(403); return s.end(); }
  fs.readFile(file, (e, d) => {
    if (e) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
}).listen(APP_PORT);

// 2. 模拟模型（按场景作答，OpenAI 兼容流式接口）
const mock = spawn(process.execPath, [path.join(here, 'mock-accept.cjs')], { env: { ...process.env, MOCK_PORT: String(MOCK_PORT) }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(r => mock.stdout.once('data', r));

// 页面服务和本进程共用事件循环，所以验收脚本必须异步运行，不能用 execFileSync 阻塞
const runNode = (args, opts = {}) => new Promise((ok, fail) => {
  const p = spawn(process.execPath, args, { stdio: ['ignore', 'ignore', 'inherit'], ...opts });
  p.on('exit', code => code === 0 ? ok() : fail(new Error(`${path.basename(args[0])} 退出码 ${code}`)));
});

try {
  // 3. 生成场景、跑验收、核对
  execFileSync(process.execPath, [path.join(here, 'make-scenarios.cjs'), path.join(here, 'scenarios.json')], { stdio: 'ignore' });
  const out = path.join(here, 'out', `${lang}-${W}`);
  await runNode([path.join(here, 'accept.mjs'), out, W, H, lang], {
    env: { ...process.env, APP_URL: `http://localhost:${APP_PORT}/app/index.html`, MOCK_URL: `http://127.0.0.1:${MOCK_PORT}` }
  });
  process.stdout.write(execFileSync(process.execPath, [path.join(here, 'verdict.cjs'), path.join(out, 'report.json'), lang]));
  console.log(`\n截图与原始结果：${out}`);
} finally {
  mock.kill();
  server.close();
}
