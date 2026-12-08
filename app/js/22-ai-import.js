/* ============================================================
   22 — 兼容 OpenAI 的接口：配置导入 / 模型列表
   ------------------------------------------------------------
   支持粘贴或选择文件：
     · JSON（base_url / api_key / model 等常见字段，可嵌套）
     · .env（OPENAI_API_KEY=…、OPENAI_BASE_URL=…、DEEPSEEK_API_KEY=…）
     · cURL 命令（地址、Authorization: Bearer、-d 里的 model）
     · Python / JS SDK 片段（OpenAI(api_key=…, base_url=…)、model=…）
   解析结果只填进设置表单，作者点「保存 AI 设置」后才生效。
   ============================================================ */

const AI_IMPORT_KEYS = {
  endpoint: ['base_url', 'baseurl', 'api_base', 'apibase', 'endpoint', 'api_url', 'apiurl', 'url', 'host', 'openai_base_url', 'openai_api_base', 'baseURL'],
  apiKey: ['api_key', 'apikey', 'key', 'token', 'access_token', 'secret', 'openai_api_key', 'authorization'],
  model: ['model', 'model_name', 'modelname', 'default_model', 'defaultmodel', 'model_id', 'deployment']
};

function aiNormalizeEndpoint(url) {
  let u = String(url || '').trim().replace(/^["'`]|["'`,;]$/g, '');
  if (!/^https?:\/\//i.test(u)) return '';
  u = u.replace(/[?#].*$/, '').replace(/\/+$/, '')
    .replace(/\/(?:chat\/completions|completions|responses|embeddings|models)$/i, '');
  return u.replace(/\/+$/, '');
}

function aiCleanKey(k) {
  return String(k || '').trim().replace(/^["'`]|["'`,;]$/g, '').replace(/^Bearer\s+/i, '').trim();
}

/** 解析配置文本 → { endpoint, apiKey, model, temperature, format } ；未识别的字段为空字符串 */
function aiParseConfig(input) {
  const text = String(input || '').trim();
  const out = { endpoint: '', apiKey: '', model: '', temperature: null, format: '' };
  if (!text) return out;
  const set = (field, value) => { if (!out[field] && value) out[field] = value; };

  // 1) JSON：递归找第一组像配置的字段
  if (/^[\[{]/.test(text)) {
    try {
      const walk = node => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) { node.forEach(walk); return; }
        const lower = Object.fromEntries(Object.entries(node).map(([k, v]) => [k.toLowerCase(), v]));
        for (const k of AI_IMPORT_KEYS.endpoint) if (typeof lower[k.toLowerCase()] === 'string') set('endpoint', aiNormalizeEndpoint(lower[k.toLowerCase()]));
        for (const k of AI_IMPORT_KEYS.apiKey) if (typeof lower[k] === 'string') set('apiKey', aiCleanKey(lower[k]));
        for (const k of AI_IMPORT_KEYS.model) if (typeof lower[k] === 'string') set('model', lower[k].trim());
        if (!out.model && Array.isArray(lower.models) && lower.models.length) {
          const first = lower.models[0];
          set('model', typeof first === 'string' ? first : first?.id || first?.name || '');
        }
        if (out.temperature === null && Number.isFinite(Number(lower.temperature)) && lower.temperature !== '') out.temperature = Number(lower.temperature);
        Object.values(node).forEach(walk);
      };
      walk(JSON.parse(text));
      out.format = 'JSON';
      return out;
    } catch (_) { /* 不是合法 JSON，继续按文本解析 */ }
  }

  // 2) cURL
  if (/^curl\s/i.test(text) || /\bcurl\s+(-\S+\s+)*["']?https?:/i.test(text)) {
    out.format = 'cURL';
    set('endpoint', aiNormalizeEndpoint((text.match(/https?:\/\/[^\s"'\\]+/) || [])[0]));
    set('apiKey', aiCleanKey((text.match(/Authorization:\s*Bearer\s+([^\s"'\\]+)/i) || [])[1]));
    set('apiKey', aiCleanKey((text.match(/(?:api-key|x-api-key):\s*([^\s"'\\]+)/i) || [])[1]));
    set('model', ((text.match(/\\?["']model\\?["']\s*:\s*\\?["']([^"'\\]+)/) || [])[1] || '').trim());
    return out;
  }

  // 3) .env / SDK 片段 / 自由文本
  const val = re => ((text.match(re) || [])[1] || '').trim();
  set('endpoint', aiNormalizeEndpoint(val(/[A-Z_]*(?:BASE_URL|API_BASE|ENDPOINT|API_URL|BASE)\s*[=:]\s*["']?([^"'\s]+)/)));
  set('apiKey', aiCleanKey(val(/[A-Z_]*(?:API_KEY|APIKEY|TOKEN)\s*[=:]\s*["']?([^"'\s]+)/)));
  set('model', val(/[A-Z_]*MODEL(?:_NAME)?\s*[=:]\s*["']?([^"'\s]+)/));
  if (out.endpoint || out.apiKey || out.model) out.format = '.env';
  // SDK：OpenAI(api_key="…", base_url="…")、model="…"、baseURL: '…'
  set('endpoint', aiNormalizeEndpoint(val(/\b(?:base_url|baseURL|api_base|baseUrl)\s*[=:]\s*["'`]([^"'`]+)/)));
  set('apiKey', aiCleanKey(val(/\b(?:api_key|apiKey)\s*[=:]\s*["'`]([^"'`]+)/)));
  set('model', val(/\bmodel\s*[=:]\s*["'`]([^"'`]+)/));
  const t = val(/\btemperature\s*[=:]\s*([0-9.]+)/);
  if (out.temperature === null && t) out.temperature = Number(t);
  // 兜底：单独一行地址或 sk- 开头的密钥
  set('endpoint', aiNormalizeEndpoint((text.match(/https?:\/\/[^\s"'`,;]+/) || [])[0]));
  set('apiKey', aiCleanKey((text.match(/\b(sk-[A-Za-z0-9_\-]{12,})/) || [])[1]));
  if (!out.format && (out.endpoint || out.apiKey || out.model)) out.format = 'SDK / 文本';
  return out;
}

/* ---------- 读取模型列表：GET {endpoint}/models ---------- */
async function aiFetchModels(endpoint, apiKey, timeoutMs = 15000) {
  const base = aiNormalizeEndpoint(endpoint);
  if (!base) throw new Error('请先填写有效的接口地址');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(base + '/models', {
      headers: apiKey ? { Authorization: 'Bearer ' + apiKey } : {},
      signal: ctrl.signal
    });
    if (!res.ok) throw new Error(res.status === 401 ? '密钥无效（401）' : res.status === 404 ? '该接口不提供模型列表（404），请手动填写模型名' : '请求失败（' + res.status + '）');
    const data = await res.json();
    const list = (Array.isArray(data) ? data : data.data || data.models || [])
      .map(m => typeof m === 'string' ? m : m.id || m.name || m.model).filter(Boolean);
    return [...new Set(list)].sort();
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('获取模型列表超时');
    if (e instanceof TypeError) throw new Error('无法连接接口，可能是网络或跨域限制');
    throw e;
  } finally { clearTimeout(timer); }
}

/* ---------- 导入对话框 ---------- */
function aiImportDialog() {
  const mask = (s) => s ? s.slice(0, 5) + '…' + s.slice(-4) : '';
  openDialog({
    title: '导入兼容 OpenAI 的接口配置',
    wide: true,
    okText: '填入设置',
    body: `
      <p class="dialog-text">粘贴配置，或选择文件。支持 JSON、.env、cURL 命令和 Python / JS SDK 代码片段，会自动识别接口地址、API Key 和模型名。</p>
      <div class="field" style="margin-top:14px">
        <textarea class="textarea" id="imp-ai-text" rows="8" spellcheck="false" placeholder='例：
{"base_url": "https://api.deepseek.com/v1", "api_key": "sk-…", "model": "deepseek-chat"}

或：
OPENAI_BASE_URL=https://api.moonshot.cn/v1
OPENAI_API_KEY=sk-…
OPENAI_MODEL=moonshot-v1-8k'></textarea>
      </div>
      <div class="row-wrap">
        <button class="btn btn-sm" id="imp-ai-file-btn" type="button">${ICO.up}选择文件</button>
        <input type="file" id="imp-ai-file" accept=".json,.env,.txt,.sh,.py,.js,.ts,.yaml,.yml,text/plain,application/json" hidden>
        <span class="small muted" id="imp-ai-format"></span>
      </div>
      <div class="card ai-import-preview" id="imp-ai-preview"></div>
      <p class="small faint">密钥只保存在这台设备的浏览器里，不会写进作品备份。</p>`,
    onOk: async () => {
      const cfg = aiParseConfig($('#imp-ai-text').value);
      if (!cfg.endpoint && !cfg.apiKey && !cfg.model) throw new Error('没有识别到接口地址、密钥或模型名');
      if (S.view !== 'settings') await navigateAfterEditorSave('settings');
      aiFillSettingsForm(cfg);
      toast('已填入设置，确认后点「保存 AI 设置」', 'ok');
    }
  });
  const preview = () => {
    const cfg = aiParseConfig($('#imp-ai-text').value);
    $('#imp-ai-format').textContent = cfg.format ? '识别为 ' + cfg.format : '';
    const row = (k, v, empty) => `<div><span>${k}</span><span class="${v ? '' : 'faint'}">${v ? esc(v) : empty}</span></div>`;
    $('#imp-ai-preview').innerHTML = `<div class="kv">
      ${row('接口地址', cfg.endpoint, '未识别')}
      ${row('API Key', mask(cfg.apiKey), '未识别（本机服务可留空）')}
      ${row('模型', cfg.model, '未识别，可在设置里获取模型列表')}
      ${cfg.temperature !== null ? row('温度', String(cfg.temperature), '') : ''}
    </div>`;
  };
  $('#imp-ai-text').oninput = preview;
  $('#imp-ai-file-btn').onclick = () => $('#imp-ai-file').click();
  $('#imp-ai-file').onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 256 * 1024) { toast('文件太大，配置文件一般不超过 256 KB', 'err'); return; }
    $('#imp-ai-text').value = await f.text();
    preview();
  };
  preview();
}

/** 把解析结果填进设置页表单（不保存） */
function aiFillSettingsForm(cfg) {
  const remote = $('input[name="ai-prov"][value="openai-compatible"]');
  if (remote) { remote.checked = true; const f = $('#ai-remote-fields'); if (f) f.style.display = 'block'; }
  if (cfg.endpoint && $('#ai-endpoint')) {
    $('#ai-endpoint').value = cfg.endpoint;
    $('#ai-endpoint').dispatchEvent(new Event('input'));
  }
  if (cfg.apiKey && $('#ai-key')) $('#ai-key').value = cfg.apiKey;
  if (cfg.model && $('#ai-model')) $('#ai-model').value = cfg.model;
  if (cfg.temperature !== null && $('#ai-temp')) { $('#ai-temp').value = cfg.temperature; const v = $('#ai-temp-v'); if (v) v.textContent = cfg.temperature; }
  const save = $('#ai-save');
  if (save) { save.scrollIntoView({ block: 'center', behavior: 'smooth' }); save.classList.add('pulse-once'); setTimeout(() => save.classList.remove('pulse-once'), 1600); }
}

/* 设置页：获取模型列表，填进模型名的下拉建议 */
async function aiLoadModelList(btn) {
  const endpoint = dv('#ai-endpoint'), key = dv('#ai-key');
  btn.disabled = true;
  const old = btn.innerHTML;
  btn.textContent = '正在获取…';
  try {
    const list = await aiFetchModels(endpoint, key);
    if (!btn.isConnected || dv('#ai-endpoint')!==endpoint || dv('#ai-key')!==key) return;
    const dl = $('#ai-model-list');
    if (dl) dl.innerHTML = list.map(m => `<option value="${esc(m)}">`).join('');
    if (list.length && !dv('#ai-model')) $('#ai-model').value = list[0];
    toast(list.length ? `获取到 ${list.length} 个模型，点模型名输入框可选择` : '接口没有返回模型', list.length ? 'ok' : 'warn');
  } catch (e) {
    toast(e.message || '获取失败', 'err');
  } finally {
    btn.disabled = false;
    btn.innerHTML = old;
  }
}
