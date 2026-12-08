const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../../app/js/02-ai.js'), 'utf8');
const enc = new TextEncoder();
const event = (content, finish = null) => 'data: ' + JSON.stringify({
  choices: [{ delta: { content }, finish_reason: finish }]
}) + '\r\n\r\n';
const success = (text = '完成') => new Response(event(text, 'stop') + 'data: [DONE]\n\n', {
  headers: { 'Content-Type': 'text/event-stream' }
});

function harness(fetchImpl, config = {}) {
  const pendingTimers = new Set();
  const scheduledDelays = [];
  const context = vm.createContext({
    AbortController, TextDecoder, URL, fetch: fetchImpl,
    setTimeout(fn, ms) {
      scheduledDelays.push(ms);
      const timer = setTimeout(() => { pendingTimers.delete(timer); fn(); }, ms);
      pendingTimers.add(timer);
      return timer;
    },
    clearTimeout(timer) { pendingTimers.delete(timer); clearTimeout(timer); }
  });
  vm.runInContext(source, context);
  const ai = vm.runInContext('AI', context);
  Object.assign(ai.cfg, { provider: 'openai-compatible', endpoint: 'https://example.test/v1',
    model: 'test-model', apiKey: 'test-key-only', ...config });
  return { ai, generate: vm.runInContext('aiGenerate', context), pendingTimers, scheduledDelays };
}

function streamResponse(chunks, opts = {}) {
  let cancelled = false;
  let index = 0;
  const body = new ReadableStream({
    pull(controller) {
      if (index < chunks.length) controller.enqueue(chunks[index++]);
      else if (!opts.keepOpen) controller.close();
    },
    cancel() { cancelled = true; }
  });
  const response = new Response(body, { headers: { 'Content-Type': opts.contentType || 'text/event-stream' } });
  return { response, body, cancelled: () => cancelled };
}

function eventuallyClosedResponse(text = '开篇') {
  let controller;
  let timer;
  let cancelled = false;
  const body = new ReadableStream({
    start(c) {
      controller = c;
      c.enqueue(enc.encode(event(text)));
      timer = setTimeout(() => c.close(), 100);
    },
    cancel() { cancelled = true; clearTimeout(timer); }
  });
  return { response: new Response(body, { headers: { 'Content-Type': 'text/event-stream' } }),
    body, cancelled: () => cancelled, controller };
}

test('passes maxTokens to max_tokens and retains existing messages', async () => {
  let sent;
  const h = harness(async (url, options) => { sent = { url, ...options }; return success(); });
  assert.equal(await h.generate({ system: '系统', user: '请求', maxTokens: 7000 }), '完成');
  const body = JSON.parse(sent.body);
  assert.equal(body.max_tokens, 7000);
  assert.deepEqual(body.messages, [{ role: 'system', content: '系统' }, { role: 'user', content: '请求' }]);
  assert.equal(sent.url, 'https://example.test/v1/chat/completions');
  assert.equal(body.stream, true);
  assert.equal(h.ai.abort, null);
  assert.equal(h.pendingTimers.size, 0);
});

test('official current DeepSeek models disable thinking without affecting compatible endpoints', async () => {
  for (const model of ['deepseek-flash', 'deepseek-v4-pro']) {
    let sent;
    const h = harness(async (_, options) => { sent = JSON.parse(options.body); return success(); },
      { endpoint: 'https://api.deepseek.com/v1', model });
    await h.generate({ user: '请求' });
    assert.deepEqual(sent.thinking, { type: 'disabled' });
  }
  for (const endpoint of ['https://api.deepseek.com.evil.test/v1', 'https://proxy.test/v1']) {
    let sent;
    const h = harness(async (_, options) => { sent = JSON.parse(options.body); return success(); },
      { endpoint, model: 'deepseek-flash' });
    await h.generate({ user: '请求' });
    assert.equal(sent.thinking, undefined);
  }
});

test('root and full-completions endpoint URLs normalize without a duplicate slash or path', async () => {
  for (const endpoint of ['https://api.deepseek.com', 'https://api.deepseek.com/', 'https://api.deepseek.com/chat/completions']) {
    let sent;
    const h = harness(async (url) => { sent = url; return success(); }, { endpoint, model: 'deepseek-flash' });
    await h.generate({ user: '请求' });
    assert.equal(sent, 'https://api.deepseek.com/chat/completions');
  }
});

test('parses UTF-8 bytes split at every byte and CRLF events', async () => {
  const wire = enc.encode(': heartbeat\r\n\r\n' + event('你好，🌙') + event('第二句', 'stop') + 'data: [DONE]\r\n\r\n');
  const s = streamResponse(Array.from(wire, byte => new Uint8Array([byte])));
  const h = harness(async () => s.response);
  const chunks = [];
  assert.equal(await h.generate({ user: '请求' }, (part, full) => chunks.push([part, full])), '你好，🌙第二句');
  assert.deepEqual(chunks, [['你好，🌙', '你好，🌙'], ['第二句', '你好，🌙第二句']]);
  assert.equal(s.body.locked, false);
});

test('flushes a final SSE data event without a trailing newline', async () => {
  const tail = 'data: ' + JSON.stringify({ choices: [{ delta: { content: '尾句' }, finish_reason: 'stop' }] });
  const h = harness(async () => streamResponse([enc.encode(event('前句') + tail)]).response);
  assert.equal(await h.generate({ user: '请求' }), '前句尾句');
});

test('accepts a final DONE line without a trailing newline', async () => {
  const h = harness(async () => streamResponse([enc.encode(event('正文') + 'data: [DONE]')]).response);
  assert.equal(await h.generate({ user: '请求' }), '正文');
});

test('DONE stops an otherwise open stream and releases the reader', async () => {
  const s = streamResponse([enc.encode(event('正文') + 'data: [DONE]\n\n')], { keepOpen: true });
  const h = harness(async () => s.response);
  const result = await Promise.race([h.generate({ user: '请求', timeoutMs: 25 }),
    new Promise(resolve => setTimeout(() => resolve('did-not-stop'), 60))]);
  assert.equal(result, '正文');
  assert.equal(s.cancelled(), true);
  assert.equal(s.body.locked, false);
  assert.equal(h.pendingTimers.size, 0);
});

test('supports non-streaming JSON even if the server omits the JSON content type', async () => {
  for (const headers of [{ 'Content-Type': 'application/json' }, {}]) {
    const h = harness(async () => new Response(JSON.stringify({ choices: [{ message: { content: '完整正文' }, finish_reason: 'stop' }] }), { headers }));
    const chunks = [];
    assert.equal(await h.generate({ user: '请求' }, (part, full) => chunks.push([part, full])), '完整正文');
    assert.deepEqual(chunks, [['完整正文', '完整正文']]);
    assert.equal(h.ai.abort, null);
  }
});

test('HTTP 401 produces a readable error without server-echoed credentials', async () => {
  const h = harness(async () => new Response(JSON.stringify({ error: { message: 'Bad key test-key-only' } }), { status: 401 }));
  await assert.rejects(h.generate({ user: '请求' }), error => {
    assert.match(error.message, /401/);
    assert.match(error.message, /鉴权|密钥|Key/);
    assert.doesNotMatch(error.message, /test-key-only/);
    assert.equal(error.partial, '');
    return true;
  });
  assert.equal(h.ai.abort, null);
  assert.equal(h.pendingTimers.size, 0);
});

test('SSE error is surfaced and preserves previous content without leaking the key', async () => {
  const wire = event('已有正文') + 'data: ' + JSON.stringify({ error: { message: '拒绝 test-key-only' } }) + '\n\n';
  const h = harness(async () => streamResponse([enc.encode(wire)]).response);
  await assert.rejects(h.generate({ user: '请求' }), error => {
    assert.match(error.message, /接口|拒绝/);
    assert.doesNotMatch(error.message, /test-key-only/);
    assert.equal(error.partial, '已有正文');
    return true;
  });
});

test('rejects empty remote output instead of reporting success', async () => {
  for (const response of [success(''), new Response(JSON.stringify({ choices: [{ message: { content: '   ' }, finish_reason: 'stop' }] }),
    { headers: { 'Content-Type': 'application/json' } })]) {
    const h = harness(async () => response);
    await assert.rejects(h.generate({ user: '请求' }), error => /正文|内容|空/.test(error.message) && error.partial.trim() === '');
  }
});

test('length and content_filter failures preserve partial output', async () => {
  for (const [finish, message] of [['length', /截断|上限/], ['content_filter', /过滤|安全|审核/],
    ['insufficient_system_resource', /资源|中断/], ['aborted', /中断|取消/]]) {
    const h = harness(async () => streamResponse([enc.encode(event('半章', finish))]).response);
    await assert.rejects(h.generate({ user: '请求' }), error => {
      assert.match(error.message, message);
      assert.equal(error.partial, '半章');
      return true;
    });
  }
});

test('non-streaming length errors also preserve output', async () => {
  const h = harness(async () => new Response(JSON.stringify({ choices: [{ message: { content: '半章' }, finish_reason: 'length' }] }),
    { headers: { 'Content-Type': 'application/json' } }));
  await assert.rejects(h.generate({ user: '请求' }), error => /截断|上限/.test(error.message) && error.partial === '半章');
});

test('malformed SSE data cannot be silently swallowed', async () => {
  const h = harness(async () => streamResponse([enc.encode(event('已有') + 'data: {broken-json}\n\n')]).response);
  await assert.rejects(h.generate({ user: '请求' }), error => /格式|解析|数据/.test(error.message) && error.partial === '已有');
});

test('EOF without a completion marker is an interrupted response', async () => {
  const h = harness(async () => streamResponse([enc.encode(event('半章'))]).response);
  await assert.rejects(h.generate({ user: '请求' }), error => /中断|断开/.test(error.message) && error.partial === '半章');
});

test('req.signal cancels active reading and releases request resources', async () => {
  const s = eventuallyClosedResponse();
  const h = harness(async () => s.response);
  const ctrl = new AbortController();
  const promise = h.generate({ user: '请求', signal: ctrl.signal });
  setTimeout(() => ctrl.abort(), 10);
  await assert.rejects(promise, error => error.name === 'AbortError' && /取消/.test(error.message) && error.partial === '开篇');
  assert.equal(s.cancelled(), true);
  assert.equal(s.body.locked, false);
  assert.equal(h.ai.abort, null);
  assert.equal(h.pendingTimers.size, 0);
});

test('cancellation from a chunk callback prevents later buffered chunks from being emitted', async () => {
  const h = harness(async () => streamResponse([enc.encode(event('首段') + event('后段', 'stop') + 'data: [DONE]\n\n')]).response);
  const ctrl = new AbortController();
  const parts = [];
  await assert.rejects(h.generate({ user: '请求', signal: ctrl.signal }, part => {
    parts.push(part);
    ctrl.abort();
  }), error => error.name === 'AbortError' && error.partial === '首段');
  assert.deepEqual(parts, ['首段']);
});

test('pre-aborted signals do not start a remote request', async () => {
  let requested = false;
  const h = harness(async () => { requested = true; return success(); });
  const ctrl = new AbortController();
  ctrl.abort();
  await assert.rejects(h.generate({ user: '请求', signal: ctrl.signal }), error => error.name === 'AbortError');
  assert.equal(requested, false);
  assert.equal(h.ai.abort, null);
});

test('AI.abort retains its callable interface and clears on cancellation', async () => {
  const s = eventuallyClosedResponse();
  const h = harness(async () => s.response);
  const promise = h.generate({ user: '请求' });
  setTimeout(() => h.ai.abort(), 10);
  await assert.rejects(promise, error => error.name === 'AbortError' && error.partial === '开篇');
  assert.equal(h.ai.abort, null);
  assert.equal(s.body.locked, false);
});

test('idle timeout rejects with partial output and clears its timer', async () => {
  const s = eventuallyClosedResponse();
  const h = harness(async () => s.response);
  await assert.rejects(h.generate({ user: '请求', timeoutMs: 15 }), error => /超时/.test(error.message) && error.partial === '开篇');
  assert.equal(s.cancelled(), true);
  assert.equal(s.body.locked, false);
  assert.equal(h.ai.abort, null);
  assert.equal(h.pendingTimers.size, 0);
});

test('default idle timeout is 180 seconds and is removed on success', async () => {
  const h = harness(async () => success());
  await h.generate({ user: '请求' });
  assert.ok(h.scheduledDelays.length > 0);
  assert.ok(h.scheduledDelays.every(ms => ms === 180000));
  assert.equal(h.pendingTimers.size, 0);
});

test('idle timeout also bounds the wait for response headers', async () => {
  const h = harness(() => new Promise(() => {}));
  await assert.rejects(h.generate({ user: '请求', timeoutMs: 15 }), error => /超时/.test(error.message) && error.partial === '');
  assert.equal(h.ai.abort, null);
  assert.equal(h.pendingTimers.size, 0);
});

test('request signals cancel while waiting for headers even if fetch ignores its signal', async () => {
  const h = harness(() => new Promise(() => {}));
  const ctrl = new AbortController();
  const promise = h.generate({ user: '请求', signal: ctrl.signal });
  ctrl.abort();
  await assert.rejects(promise, error => error.name === 'AbortError' && error.partial === '');
  assert.equal(h.ai.abort, null);
  assert.equal(h.pendingTimers.size, 0);
});

test('heartbeat bytes renew the idle deadline instead of imposing a total duration', async () => {
  let pulse;
  let count = 0;
  const body = new ReadableStream({
    start(controller) {
      pulse = setInterval(() => {
        count++;
        if (count < 4) controller.enqueue(enc.encode(': heartbeat\n\n'));
        else {
          controller.enqueue(enc.encode(event('正文', 'stop') + 'data: [DONE]\n\n'));
          clearInterval(pulse);
          controller.close();
        }
      }, 15);
    },
    cancel() { clearInterval(pulse); }
  });
  const h = harness(async () => new Response(body, { headers: { 'Content-Type': 'text/event-stream' } }));
  assert.equal(await h.generate({ user: '请求', timeoutMs: 50 }), '正文');
  assert.equal(h.pendingTimers.size, 0);
});

test('callback failures are not swallowed and leave the received text recoverable', async () => {
  const s = streamResponse([enc.encode(event('已有正文', 'stop'))]);
  const h = harness(async () => s.response);
  await assert.rejects(h.generate({ user: '请求' }, () => { throw new Error('render failed test-key-only'); }), error => {
    assert.match(error.message, /render failed/);
    assert.doesNotMatch(error.message, /test-key-only/);
    assert.equal(error.partial, '已有正文');
    return true;
  });
  assert.equal(s.body.locked, false);
  assert.equal(h.ai.abort, null);
});

test('JSON API errors are also readable and redact credentials', async () => {
  const h = harness(async () => new Response(JSON.stringify({ error: { message: 'model error test-key-only' } }),
    { headers: { 'Content-Type': 'application/json' } }));
  await assert.rejects(h.generate({ user: '请求' }), error => /接口生成失败/.test(error.message) && !error.message.includes('test-key-only') && error.partial === '');
});

test('invalid addresses and token budgets are rejected before sending a request', async () => {
  for (const [config, req] of [[{ endpoint: 'file:///secret' }, {}], [{ endpoint: 'invalid' }, {}], [{}, { maxTokens: 0 }],
    [{}, { maxTokens: 1.5 }], [{}, { maxTokens: -1 }]]) {
    let requested = false;
    const h = harness(async () => { requested = true; return success(); }, config);
    await assert.rejects(h.generate({ user: '请求', ...req }), error => error.code === 'AI_CONFIG_ERROR' && error.partial === '');
    assert.equal(requested, false);
  }
});

test('missing endpoint or model errors never fall back to local generation', async () => {
  for (const config of [{ endpoint: '' }, { endpoint: ' ' }, { model: '' }, { model: ' ' }]) {
    let requested = false;
    const h = harness(async () => { requested = true; return success(); }, config);
    await assert.rejects(h.generate({ user: '请求', localText: '假的正文', delay: 0, step: 100 }), error => /地址|模型/.test(error.message));
    assert.equal(requested, false);
    assert.equal(h.ai.abort, null);
  }
});

test('local channel keeps its existing text and chunk callback behavior', async () => {
  const h = harness(async () => { throw new Error('local called remote'); }, { provider: 'local' });
  const chunks = [];
  assert.equal(await h.generate({ localText: '本地正文', delay: 0, step: 100 }, (part, full) => chunks.push([part, full])), '本地正文');
  assert.deepEqual(chunks, [['本地正文', '本地正文']]);
});
