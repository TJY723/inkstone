/* ============================================================
   02i — AI 视觉生图引擎（Image 2.6 / Seedream / OpenAI 兼容接口）
   - 独立凭据存放在本地 IndexedDB settings['imageAi']，永不随作品备份导出
   - 离线或未配置时绝不伪造假 AI 图；始终提供真实本地图片上传作为补充
   - 提供纯函数提示词合成器（人物立绘 / 章节这一幕剧照 / 世界舆图绘卷）
   ============================================================ */

const IMAGE_AI = {
  cfg: {
    provider: 'none', // none | openai-compatible
    preset: 'seedream',
    endpoint: 'https://ark.cn-beijing.volces.com/api/v3/images/generations',
    apiKey: '',
    model: 'doubao-seedream-3-0-t2i-250415',
    size: '1024x1024',
    stylePrefix: '电影级概念原画，细腻光影，高质感细节'
  },
  busy: false
};

const IMAGE_AI_PRESETS = [
  {
    k: 'seedream',
    label: '火山方舟 · Image 2.6 / Seedream',
    endpoint: 'https://ark.cn-beijing.volces.com/api/v3/images/generations',
    model: 'doubao-seedream-3-0-t2i-250415',
    note: '支持填 Image 2.6 / Seedream 模型 ID 或方舟推理接入点 ep-...'
  },
  {
    k: 'openai',
    label: 'OpenAI 兼容生图',
    endpoint: 'https://api.openai.com/v1/images/generations',
    model: 'gpt-image-1',
    note: '标准 OpenAI /images/generations 接口与兼容中转服务'
  },
  {
    k: 'siliconflow',
    label: '硅基流动 · Flux / Kolors',
    endpoint: 'https://api.siliconflow.cn/v1/images/generations',
    model: 'black-forest-labs/FLUX.1-schnell',
    note: '支持 Kolors、FLUX 等开源模型'
  },
  {
    k: 'custom',
    label: '自定义 / 本机生图',
    endpoint: 'http://127.0.0.1:7860/v1/images/generations',
    model: 'sdxl',
    note: '本机 ComfyUI / WebUI 兼容网关或自建服务'
  }
];

const IMAGE_STYLE_PRESETS = [
  { id: 'cinematic', label: '电影剧照', prefix: '电影级剧照质感，胶片光影，真实材质纹理，景深分明' },
  { id: 'guofeng',   label: '国风厚涂', prefix: '东方国风概念原画，厚涂质感，宣纸墨韵融合精致服饰' },
  { id: 'anime',     label: '轻小说立绘', prefix: '精致日系轻小说插画，细腻线稿与通透赛璐璐光影' },
  { id: 'dark',      label: '暗黑奇幻', prefix: '暗黑奇幻概念插画，高对比戏剧光影，神秘宏大氛围' },
  { id: 'realistic', label: '都市写实', prefix: '现代都市电影摄影，35mm 人文纪实光线，自然肤色质感' },
  { id: 'inkmap',    label: '古籍丹青', prefix: '古典山河舆图水墨丹青设色，精细山形水脉，无现代文字' }
];

async function imageAiLoadCfg() {
  if (typeof dbGet !== 'function') return IMAGE_AI.cfg;
  try {
    const row = await dbGet('settings', 'imageAi');
    if (row && row.v && typeof row.v === 'object') Object.assign(IMAGE_AI.cfg, row.v);
  } catch (_) {}
  return IMAGE_AI.cfg;
}

async function imageAiSaveCfg(patch = {}) {
  const next = { ...IMAGE_AI.cfg, ...(patch || {}) };
  if (next.provider === 'openai-compatible') {
    const ep = String(next.endpoint || '').trim();
    const md = String(next.model || '').trim();
    if (!ep) throw new Error('请填写生图接口地址。');
    let u;
    try { u = new URL(ep); } catch (_) { throw new Error('生图接口地址格式无效。'); }
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) {
      throw new Error('请填写合法的 HTTP 或 HTTPS 生图接口地址。');
    }
    if (!md) throw new Error('请填写生图模型名（例如 Image 2.6 / Seedream 模型 ID）。');
  }
  IMAGE_AI.cfg = next;
  if (typeof dbPut === 'function') await dbPut('settings', { k: 'imageAi', v: next });
  return next;
}

function imageAiIsConfigured(cfg = IMAGE_AI.cfg) {
  return cfg?.provider === 'openai-compatible' &&
    !!String(cfg.endpoint || '').trim() &&
    !!String(cfg.model || '').trim();
}

function _normalizeImageEndpoint(endpoint) {
  const u = new URL(String(endpoint || '').trim());
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('无效的生图协议');
  const p = u.pathname.replace(/\/+$/, '');
  u.pathname = p.endsWith('/images/generations') ? p : (p.endsWith('/v1') || p.endsWith('/v3') ? p + '/images/generations' : p + '/images/generations');
  return u.toString();
}

function _safeImageErrorText(msg, apiKey) {
  let out = String(msg || '未知错误');
  if (apiKey) {
    for (const s of [String(apiKey), encodeURIComponent(String(apiKey))]) {
      if (s) out = out.split(s).join('[已隐藏密钥]');
    }
  }
  return out;
}

/**
 * 浏览器端把生图结果压缩到合理体积，避免 IndexedDB 膨胀
 */
async function compressImageDataUrl(src, maxDim = 960, quality = 0.84) {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return src;
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width || maxDim;
        const h = img.naturalHeight || img.height || maxDim;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const cw = Math.max(1, Math.round(w * scale));
        const ch = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(src); return; }
        ctx.drawImage(img, 0, 0, cw, ch);
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch (_) {
        resolve(src);
      }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });
}

async function readLocalImageFile(file) {
  if (!file) throw new Error('请选择图片文件。');
  if (file.size > 12 * 1024 * 1024) throw new Error('单张图片请勿超过 12MB。');
  const raw = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('无法读取本地图片文件。'));
    reader.readAsDataURL(file);
  });
  return compressImageDataUrl(raw, 1024, 0.85);
}

/**
 * 调用配置好的真实生图接口（Image 2.6 / Seedream / OpenAI-compatible）
 */
async function aiGenerateImage({ prompt, size, stylePrefix, referenceImage, signal } = {}, cfg = IMAGE_AI.cfg) {
  const cleanPrompt = String(prompt || '').trim();
  if (!cleanPrompt) throw new Error('生图描述词不能为空。');
  if (!imageAiIsConfigured(cfg)) {
    const err = new Error('尚未配置视觉生图接口。请先在「设置 → 视觉生图引擎」填入 Image 2.6 / Seedream 或 OpenAI 兼容生图配置，或改用本地图片上传。');
    err.code = 'IMAGE_NOT_CONFIGURED';
    throw err;
  }
  const url = _normalizeImageEndpoint(cfg.endpoint);
  const fullPrompt = stylePrefix ? `${String(stylePrefix).trim()}，${cleanPrompt}` : cleanPrompt;
  const headers = { 'Content-Type': 'application/json' };
  if (String(cfg.apiKey || '').trim()) headers.Authorization = `Bearer ${String(cfg.apiKey).trim()}`;
  const refUrl = String(referenceImage || '').trim();

  const doPost = async (includeRespFmt, includeRef) => {
    const body = {
      model: String(cfg.model).trim(),
      prompt: fullPrompt,
      size: size || cfg.size || '1024x1024',
      n: 1
    };
    if (includeRespFmt) body.response_format = 'b64_json';
    if (includeRef && refUrl) body.image = refUrl;
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      const err = new Error(`生图请求失败（HTTP ${res.status}）：${_safeImageErrorText(txt.slice(0, 220), cfg.apiKey)}`);
      err.status = res.status;
      throw err;
    }
    return res.json();
  };

  let data;
  try {
    data = await doPost(true, !!refUrl);
  } catch (e) {
    if (e?.status === 400) {
      try {
        data = await doPost(false, !!refUrl);
      } catch (e2) {
        if (e2?.status === 400 && refUrl) data = await doPost(false, false);
        else throw new Error(_safeImageErrorText(e2?.message || e2, cfg.apiKey));
      }
    } else {
      throw new Error(_safeImageErrorText(e?.message || e, cfg.apiKey));
    }
  }

  const item = Array.isArray(data?.data) ? data.data[0] : (data?.data || data);
  let src = '';
  if (item?.b64_json) {
    src = `data:image/png;base64,${item.b64_json}`;
  } else if (item?.url) {
    src = item.url;
  } else {
    throw new Error('生图接口未返回有效图片数据（缺少 b64_json 或 url）。');
  }

  const finalUrl = await compressImageDataUrl(src, 960, 0.84);
  return {
    dataUrl: finalUrl,
    prompt: fullPrompt,
    model: cfg.model,
    size: size || cfg.size || '1024x1024',
    createdAt: Date.now()
  };
}

/* ---------- 纯函数：画面总结提示词合成器 ---------- */

function composeCharacterPortraitPrompt(entity, novel = {}, chapterNum = null, allEntities = []) {
  if (!entity) return '';
  const snap = typeof resolveCharacterSnapshotAtChapter === 'function'
    ? resolveCharacterSnapshotAtChapter(entity, chapterNum, allEntities)
    : null;
  const vsPrefix = typeof visualStylePromptPrefix === 'function' ? visualStylePromptPrefix(novel) : '';
  const genre = novel?.genre || '小说';
  const bits = [];
  if (vsPrefix) bits.push(vsPrefix);
  bits.push(`${genre}小说角色单人立绘肖像`, `角色「${entity.name}」`);
  if (snap?.role || entity.role) bits.push(`身份定位：${snap?.role || entity.role}`);
  if (snap?.appearance || entity.appearance) bits.push(`外貌衣着特征：${snap?.appearance || entity.appearance}`);
  else if (entity.description) bits.push(`气质与背景：${String(entity.description).slice(0, 140)}`);
  if (snap?.powerRank) bits.push(`当前境界状态：${snap.powerRank}`);
  if (snap?.itemsHeld?.length) bits.push(`随身携带器物：${snap.itemsHeld.slice(0, 3).map(i => i.name).join('、')}`);
  if (snap?.status) bits.push(`当前神态境况：${snap.status}`);
  bits.push('半身或全身构图，面部刻画清晰，服饰质感真实，背景干净且富有氛围感，画面中不出现任何文字水印');
  return bits.join('；');
}

function composeSceneImagePrompt({ novel = {}, chapter = null, excerpt = '', entities = [], chapterNum = null } = {}) {
  const confirmed = (Array.isArray(entities) ? entities : []).filter(e => typeof isUnconfirmedEntity !== 'function' || !isUnconfirmedEntity(e));
  const byId = new Map(confirmed.map(e => [e.id, e]));
  const rawText = String(excerpt || chapter?.content || chapter?.planSummary || chapter?.summary || '').trim();
  const focusText = rawText.slice(-1600);
  const chNum = chapterNum || Number(chapter?.orderNum) || null;
  const vsPrefix = typeof visualStylePromptPrefix === 'function' ? visualStylePromptPrefix(novel) : '';

  const bits = [];
  if (vsPrefix) bits.push(vsPrefix);
  bits.push(`${novel?.genre || '小说'}影视级分镜剧照`);
  if (chapter?.locationId && byId.has(Number(chapter.locationId))) {
    const loc = byId.get(Number(chapter.locationId));
    bits.push(`场景地点：${loc.name}${loc.description ? `（${String(loc.description).slice(0, 100)}）` : ''}`);
  }

  const chars = confirmed.filter(e => e.kind === 'character' && e.name && focusText.includes(e.name));
  const pickedChars = (chars.length ? chars : confirmed.filter(e => e.kind === 'character')).slice(0, 3);
  if (pickedChars.length) {
    const charDescs = pickedChars.map(ch => {
      const snap = typeof resolveCharacterSnapshotAtChapter === 'function' ? resolveCharacterSnapshotAtChapter(ch, chNum, confirmed) : null;
      const app = snap?.appearance || ch.appearance || String(ch.description || '').slice(0, 80);
      const gear = snap?.itemsHeld?.length ? `，手持${snap.itemsHeld[0].name}` : '';
      return `${ch.name}${app ? `（${app}${gear}）` : ''}`;
    });
    bits.push(`登场人物外貌：${charDescs.join('；')}`);
  }

  if (focusText) {
    bits.push(`当前画面剧情：${focusText.replace(/\s+/g, ' ').slice(0, 260)}`);
  }
  bits.push('电影级构图，真实光影张力与人物微表情细节，无对白气泡与文字');
  return bits.join('。');
}

function composeMapIllustrationPrompt(novel = {}, locations = []) {
  const vsPrefix = typeof visualStylePromptPrefix === 'function' ? visualStylePromptPrefix(novel) : '';
  const names = (Array.isArray(locations) ? locations : []).slice(0, 10).map(l => `${l.name}${l.description ? `（${String(l.description).slice(0, 30)}）` : ''}`);
  return `${vsPrefix ? vsPrefix + '。' : ''}${novel?.genre || '架空'}世界观俯瞰手绘风高清世界大地图，山川河流城邦错落，展现核心区域：${names.join('、') || '主城与险境'}。温暖羊皮纸或高精度幻想舆图质感，画面纯净无杂乱汉字标注。`;
}

function composeBookCoverPrompt(novel = {}, entities = []) {
  const vsPrefix = typeof visualStylePromptPrefix === 'function' ? visualStylePromptPrefix(novel) : '';
  const leads = (Array.isArray(entities) ? entities : []).filter(e => e.kind === 'character' && (typeof isUnconfirmedEntity !== 'function' || !isUnconfirmedEntity(e))).slice(0, 2);
  const leadTxt = leads.map(c => `${c.name}${c.appearance ? `（${String(c.appearance).slice(0, 70)}）` : ''}`).join('、');
  return [
    vsPrefix,
    `${novel?.genre || '幻想'}长篇小说出版级艺术封面，意象取材自《${novel?.title || '未命名'}》`,
    novel?.description ? `故事基调：${String(novel.description).slice(0, 160)}` : '',
    leadTxt ? `核心人物气质：${leadTxt}` : '',
    '竖幅出版封面构图，留出顶部视觉呼吸空间，高质感插画美学，画面中绝对不要生成任何书名文字或水印'
  ].filter(Boolean).join('；');
}

function openVisualStyleBibleDialog(novel, onSaved) {
  if (!novel) return;
  const cur = typeof normalizeVisualStyle === 'function' ? normalizeVisualStyle(novel.visualStyle) : (novel.visualStyle || {});
  const styles = ['电影写实厚涂', '东方水墨丹青', '日系轻小说赛璐璐', '暗黑哥特概念原画', '赛博霓虹胶片', '宫崎骏温润手绘'];
  openDialog({
    title: `视觉风格圣经 · ${novel.title || ''}`,
    wide: true,
    okText: '保存视觉规范',
    body: `
      <div class="ai-hint" style="margin-bottom:14px">
        ${ICO.palette}
        <span>一次定好全书的画风、色调与光线基调；此后生成的封面、角色立绘、世界舆图与剧情插画都会自动遵循这套视觉圣经，确保画风统一。</span>
      </div>
      <div class="field">
        <label class="label">画风主基调（点击快选或自由输入）</label>
        <div class="chips" style="margin-bottom:8px">${styles.map(s => `<button type="button" class="chip ${cur.artStyle === s ? 'on' : ''}" data-vs-art="${esc(s)}">${esc(s)}</button>`).join('')}</div>
        <input class="input" id="vs-art" value="${esc(cur.artStyle || '')}" placeholder="例：电影级概念原画，精致织物纹理与宋代器物美学">
      </div>
      <div class="row" style="gap:10px">
        <div class="field" style="flex:1"><label class="label">主色彩与情绪</label><input class="input" id="vs-color" value="${esc(cur.colorMood || '')}" placeholder="例：暖青瓷灰配琥珀金，克制低饱和"></div>
        <div class="field" style="flex:1"><label class="label">光影质感</label><input class="input" id="vs-light" value="${esc(cur.lighting || '')}" placeholder="例：雨夜湿润反光、柔焦侧逆光"></div>
      </div>
      <div class="row" style="gap:10px">
        <div class="field" style="flex:1"><label class="label">时代与建筑服饰符号</label><input class="input" id="vs-era" value="${esc(cur.eraMotif || '')}" placeholder="例：近未来废土钢铁安全屋、机能防寒服"></div>
        <div class="field" style="flex:1"><label class="label">视觉避忌（Negative）</label><input class="input" id="vs-neg" value="${esc(cur.negativeRules || '')}" placeholder="例：不要高饱和糖水色、不要水印文字"></div>
      </div>`,
    onOk: async () => {
      const next = {
        artStyle: dv('#vs-art'),
        colorMood: dv('#vs-color'),
        lighting: dv('#vs-light'),
        eraMotif: dv('#vs-era'),
        negativeRules: dv('#vs-neg')
      };
      const saved = await dbUpdateExisting('novels', novel.id, n => ({ ...n, visualStyle: next, updatedAt: now() }));
      if (saved && S.novel?.id === novel.id) S.novel.visualStyle = saved.visualStyle;
      if (typeof onSaved === 'function') await onSaved(next);
      toast('全书视觉风格圣经已保存，后续生图将自动对齐风格', 'ok');
    }
  });
  const dlg = $('#dialog');
  $$('[data-vs-art]', dlg).forEach(b => b.onclick = () => {
    $('#vs-art', dlg).value = b.dataset.vsArt;
    $$('[data-vs-art]', dlg).forEach(x => x.classList.toggle('on', x === b));
  });
}

/* ---------- 全书视觉资产聚合 + 通用生图工作台弹窗 ---------- */

const IMAGE_REFINE_CHIPS = [
  { id: 'recompose', label: '保持面部与发饰 · 换电影构图', add: '保持角色原有发色、五官与标志饰品完全一致，切换为电影级戏剧角度构图' },
  { id: 'rainnight', label: '保持人设 · 雨夜冷光影',     add: '保持角色外貌服饰细节不变，处于细雨微冷的霓虹银蓝夜景氛围中，高对比湿润反光' },
  { id: 'closeup',   label: '半身特写 · 强化神态眼神',   add: '上半身特写镜头，浅景深背景虚化，重点刻画眼眸神态与衣领细节' },
  { id: 'fullbody',  label: '全身定妆 · 展现场景环境',   add: '完整全身定妆构图，清晰展示鞋靴搭配与身周环境建筑层次' }
];

function collectNovelVisualAssets(novel, entities = [], chapters = []) {
  const seen = new Set();
  const list = [];
  const push = (label, category, url) => {
    const u = String(url || '').trim();
    if (!u || seen.has(u)) return;
    seen.add(u);
    list.push({ label: String(label || '视觉素材'), category, url: u });
  };
  const coverUrl = typeof novel?.coverImage === 'string' ? novel.coverImage : (novel?.coverImage?.dataUrl || '');
  if (coverUrl) push(`${novel?.title || '作品'} · 封面`, 'cover', coverUrl);
  if (novel?.worldMap?.backdropImage) push('世界舆图底图', 'map', novel.worldMap.backdropImage);
  (Array.isArray(entities) ? entities : []).forEach(e => {
    if (typeof isUnconfirmedEntity === 'function' && isUnconfirmedEntity(e)) return;
    if (e.portrait) push(e.name || '设定立绘', e.kind || 'entity', e.portrait);
    (Array.isArray(e.gallery) ? e.gallery : []).forEach((g, idx) => {
      const url = typeof g === 'string' ? g : (g?.url || '');
      const lbl = (typeof g === 'object' && g?.label) || `切面 ${idx + 1}`;
      if (url) push(`${e.name || '角色'} · ${lbl}`, e.kind || 'entity', url);
    });
  });
  (Array.isArray(chapters) ? chapters : []).forEach(ch => {
    (Array.isArray(ch.sceneImages) ? ch.sceneImages : []).forEach((img, idx) => {
      if (img?.dataUrl) push(`${ch.title || '章节'} · 剧照 ${idx + 1}`, 'scene', img.dataUrl);
    });
  });
  return list;
}

function openImageGenDialog({ title = 'AI 视觉生图', defaultPrompt = '', defaultSize = IMAGE_AI.cfg.size || '1024x1024', currentImage = '', referenceImages = [], onSave } = {}) {
  let configured = imageAiIsConfigured();
  let curImage = currentImage || '';
  let curStyle = IMAGE_AI.cfg.stylePrefix || IMAGE_STYLE_PRESETS[0].prefix;
  const refs = [];
  const pushRef = (label, url) => {
    const u = String(url || '').trim();
    if (!u || refs.some(r => r.url === u)) return;
    refs.push({ label: label || '参考图', url: u });
  };
  if (currentImage) pushRef('当前定妆', currentImage);
  (Array.isArray(referenceImages) ? referenceImages : []).forEach((r, i) => {
    if (typeof r === 'string') pushRef(`参考图 ${i + 1}`, r);
    else if (r?.url) pushRef(r.label || `参考图 ${i + 1}`, r.url);
  });
  let activeRefUrl = refs[0]?.url || '';
  const novelAssets = typeof S !== 'undefined' ? collectNovelVisualAssets(S.novel, S.entities, S.chapters) : [];
  const vs = typeof normalizeVisualStyle === 'function' && typeof S !== 'undefined' && S.novel ? normalizeVisualStyle(S.novel.visualStyle) : null;

  openDialog({
    title,
    wide: true,
    okText: '保存到作品',
    body: `
      <div class="ws-img-studio">
        <div class="ws-img-cfg-bar">
          <div class="row-wrap" data-i18n-skip>
            <span class="tag ${configured ? 'tag-jade' : 'tag-gild'}" id="img-cfg-badge">${configured ? `已连接 · ${esc(IMAGE_AI.cfg.model)}` : '未连接生图接口'}</span>
            ${vs?.artStyle ? `<span class="tag tag-line">${ICO.palette} ${esc(vs.artStyle)}${vs.palette ? ` · ${esc(vs.palette)}` : ''}</span>` : ''}
          </div>
          <button type="button" class="btn btn-sm btn-ghost" id="img-cfg-toggle">${configured ? '切换模型 / 端点' : '立即配置 Image 2.6'}</button>
        </div>

        <div class="ws-img-cfg-panel" id="img-cfg-panel" ${configured ? 'hidden' : ''}>
          <div class="chips" style="margin-bottom:8px">
            ${IMAGE_AI_PRESETS.map(p => `<button type="button" class="chip ${IMAGE_AI.cfg.preset === p.k ? 'on' : ''}" data-img-preset="${esc(p.k)}">${esc(p.label)}</button>`).join('')}
          </div>
          <div class="row" style="gap:10px;flex-wrap:wrap">
            <div class="field" style="flex:1.3;min-width:190px;margin:0"><label class="label">接口地址</label><input class="input" id="img-cfg-ep" value="${esc(IMAGE_AI.cfg.endpoint || '')}"></div>
            <div class="field" style="flex:1;min-width:160px;margin:0"><label class="label">模型 ID</label><input class="input" id="img-cfg-model" value="${esc(IMAGE_AI.cfg.model || '')}"></div>
            <div class="field" style="flex:1;min-width:160px;margin:0"><label class="label">API Key</label><input class="input" type="password" id="img-cfg-key" value="${esc(IMAGE_AI.cfg.apiKey || '')}" placeholder="sk-..."></div>
            <button type="button" class="btn btn-primary btn-sm" id="img-cfg-save" style="align-self:flex-end">保存连接</button>
          </div>
        </div>

        <div class="ws-img-modal">
          <div class="ws-img-stage">
            <div class="ws-img-preview" id="img-gen-preview">
              ${curImage
                ? `<img src="${esc(curImage)}" alt="预览">`
                : `<div class="ws-img-empty">${ICO.spark}<span>尚未生成或上传图片</span></div>`}
            </div>
            <div class="row-wrap" style="margin-top:10px">
              <button type="button" class="btn btn-primary" id="img-gen-go" ${IMAGE_AI.busy ? 'disabled' : ''}>${ICO.spark}${configured ? `使用 ${esc(IMAGE_AI.cfg.model)} 生图` : '使用生图模型生成'}</button>
              <button type="button" class="btn" id="img-gen-upload">${ICO.up}上传本地图片</button>
              <input type="file" id="img-gen-file" accept="image/*" style="display:none">
            </div>

            <div class="ws-ref-box">
              <div class="row-between">
                <span class="small muted">参考图一致性锚点（${refs.length}）</span>
                <span class="small muted" id="img-ref-status">${activeRefUrl ? '已锁定参考图' : '未锁定参考图'}</span>
              </div>
              <div class="ws-ref-strip" id="img-ref-strip" data-i18n-skip>
                ${refs.map(r => `<button type="button" class="ws-ref-thumb ${r.url === activeRefUrl ? 'on' : ''}" data-ref-url="${esc(r.url)}" title="${esc(r.label)}">
                  <img src="${esc(r.url)}" alt="${esc(r.label)}">
                  <span>${esc(r.label)}</span>
                </button>`).join('')}
                ${refs.length ? `<button type="button" class="ws-ref-clear" id="img-ref-clear">不锁参考</button>` : '<span class="small muted">上传或复用已有素材可锁定形象一致性</span>'}
              </div>
            </div>
          </div>

          <div class="ws-img-form">
            <div class="field">
              <label class="label">画风预设（自动拼接到生图词前）</label>
              <div class="chips" id="img-style-chips">
                ${IMAGE_STYLE_PRESETS.map(s => `<button type="button" class="chip ${curStyle === s.prefix ? 'on' : ''}" data-img-style="${esc(s.prefix)}">${esc(s.label)}</button>`).join('')}
              </div>
            </div>
            <div class="field">
              <label class="label">局部重绘 / 一致性变体指令</label>
              <div class="chips">
                ${IMAGE_REFINE_CHIPS.map(c => `<button type="button" class="chip" data-img-refine="${esc(c.add)}">${esc(c.label)}</button>`).join('')}
              </div>
            </div>
            <div class="field">
              <label class="label" for="img-gen-size">画幅比例</label>
              <select class="select" id="img-gen-size">
                <option value="1024x1024" ${defaultSize === '1024x1024' ? 'selected' : ''}>1:1 方形（1024×1024）</option>
                <option value="768x1024" ${defaultSize === '768x1024' ? 'selected' : ''}>3:4 角色立绘（768×1024）</option>
                <option value="800x1200" ${defaultSize === '800x1200' ? 'selected' : ''}>2:3 作品封面（800×1200）</option>
                <option value="1280x720" ${defaultSize === '1280x720' ? 'selected' : ''}>16:9 场景剧照 / 地图（1280×720）</option>
              </select>
            </div>
            <div class="field">
              <label class="label" for="img-gen-prompt">画面描述词（已按视觉圣经、角色档案与地图自动汇总）</label>
              <textarea class="textarea ws-prompt-preview" id="img-gen-prompt" rows="5" data-i18n-skip>${esc(defaultPrompt)}</textarea>
            </div>
            ${novelAssets.length ? `<div class="field">
              <label class="label">复用本书视觉资产库 (${novelAssets.length}) · 点击设为当前画面或参考</label>
              <div class="ws-asset-reuse" data-i18n-skip>
                ${novelAssets.slice(0, 12).map(a => `<button type="button" class="ws-reuse-tile" data-reuse-url="${esc(a.url)}" title="${esc(a.label)}">
                  <img src="${esc(a.url)}" alt="${esc(a.label)}">
                  <span>${esc(a.label)}</span>
                </button>`).join('')}
              </div>
            </div>` : ''}
            <div class="small muted" id="img-gen-status"></div>
          </div>
        </div>
      </div>`,
    onOk: async () => {
      if (!curImage) { toast('请先生成图片或上传一张本地图片', 'warn'); return false; }
      if (typeof onSave === 'function') {
        await onSave({ dataUrl: curImage, prompt: dv('#img-gen-prompt'), stylePrefix: curStyle, referenceImage: activeRefUrl, createdAt: Date.now() });
      }
    }
  });

  const dlg = $('#dialog');
  const setPreview = url => {
    curImage = url;
    const prev = $('#img-gen-preview', dlg);
    if (prev) prev.innerHTML = `<img src="${esc(url)}" alt="预览">`;
  };
  const syncRefUI = () => {
    $$('[data-ref-url]', dlg).forEach(x => x.classList.toggle('on', x.dataset.refUrl === activeRefUrl));
    const st = $('#img-ref-status', dlg);
    if (st) st.textContent = activeRefUrl ? '已锁定参考图' : '未锁定参考图';
  };

  const cfgPanel = $('#img-cfg-panel', dlg);
  const cfgToggle = $('#img-cfg-toggle', dlg);
  if (cfgToggle && cfgPanel) {
    cfgToggle.onclick = () => { cfgPanel.hidden = !cfgPanel.hidden; };
  }
  $$('[data-img-preset]', dlg).forEach(b => b.onclick = () => {
    const p = IMAGE_AI_PRESETS.find(x => x.k === b.dataset.imgPreset);
    if (!p) return;
    $('#img-cfg-ep', dlg).value = p.endpoint;
    $('#img-cfg-model', dlg).value = p.model;
    $$('[data-img-preset]', dlg).forEach(x => x.classList.toggle('on', x === b));
  });
  const cfgSave = $('#img-cfg-save', dlg);
  if (cfgSave) {
    cfgSave.onclick = async () => {
      try {
        const ep = dv('#img-cfg-ep'), model = dv('#img-cfg-model'), key = dv('#img-cfg-key');
        const activePreset = $$('[data-img-preset].on', dlg)[0]?.dataset?.imgPreset || IMAGE_AI.cfg.preset || 'seedream';
        await imageAiSaveCfg({ provider: 'openai-compatible', preset: activePreset, endpoint: ep, model, apiKey: key });
        configured = imageAiIsConfigured();
        if (cfgPanel) cfgPanel.hidden = true;
        const badge = $('#img-cfg-badge', dlg);
        if (badge) { badge.className = 'tag tag-jade'; badge.textContent = `已连接 · ${IMAGE_AI.cfg.model}`; }
        const goB = $('#img-gen-go', dlg);
        if (goB) goB.innerHTML = `${ICO.spark}使用 ${esc(IMAGE_AI.cfg.model)} 生图`;
        toast('生图引擎配置已保存', 'ok');
      } catch (e) { toast(e.message || '配置无效', 'err'); }
    };
  }

  $$('[data-ref-url]', dlg).forEach(b => b.onclick = () => {
    activeRefUrl = b.dataset.refUrl;
    syncRefUI();
  });
  const refClear = $('#img-ref-clear', dlg);
  if (refClear) refClear.onclick = () => { activeRefUrl = ''; syncRefUI(); };

  $$('[data-reuse-url]', dlg).forEach(b => b.onclick = () => {
    const url = b.dataset.reuseUrl;
    setPreview(url);
    activeRefUrl = url;
    syncRefUI();
    const st = $('#img-gen-status', dlg);
    if (st) st.textContent = '已复用现有作品素材并锁定为参考锚点，可直接微调提示词或点击「保存到作品」。';
  });

  $$('[data-img-refine]', dlg).forEach(b => b.onclick = () => {
    const pEl = $('#img-gen-prompt', dlg);
    if (!pEl) return;
    const add = b.dataset.imgRefine;
    if (!pEl.value.includes(add)) pEl.value = (pEl.value.trim() ? pEl.value.trim() + '；' : '') + add;
    b.classList.add('on');
  });

  $$('[data-img-style]', dlg).forEach(b => b.onclick = () => {
    curStyle = b.dataset.imgStyle;
    $$('[data-img-style]', dlg).forEach(x => x.classList.toggle('on', x === b));
  });

  const upBtn = $('#img-gen-upload', dlg);
  const fileEl = $('#img-gen-file', dlg);
  if (upBtn && fileEl) {
    upBtn.onclick = () => fileEl.click();
    fileEl.onchange = async () => {
      const f = fileEl.files?.[0];
      if (!f) return;
      try {
        const compressed = await readLocalImageFile(f);
        setPreview(compressed);
        activeRefUrl = compressed;
        syncRefUI();
        const st = $('#img-gen-status', dlg);
        if (st) st.textContent = '已载入并压缩本地图片，点击「保存到作品」生效。';
      } catch (e) { toast(e.message, 'err'); }
      fileEl.value = '';
    };
  }

  const goBtn = $('#img-gen-go', dlg);
  if (goBtn) {
    goBtn.onclick = async () => {
      if (!imageAiIsConfigured()) {
        if (cfgPanel) cfgPanel.hidden = false;
        toast('请先在上方填写并保存 Image 2.6 / Seedream 或兼容生图接口配置', 'info');
        return;
      }
      const prompt = dv('#img-gen-prompt');
      const size = dv('#img-gen-size');
      const st = $('#img-gen-status', dlg);
      IMAGE_AI.busy = true;
      goBtn.disabled = true;
      if (st) st.textContent = `正在调用 ${IMAGE_AI.cfg.model} 生成画面，请稍候…`;
      try {
        const res = await aiGenerateImage({ prompt, size, stylePrefix: curStyle, referenceImage: activeRefUrl });
        setPreview(res.dataUrl);
        if (st) st.textContent = '生图完成！点击「保存到作品」即可嵌入档案或剧照画廊。';
      } catch (e) {
        if (st) st.textContent = '生图失败：' + (e.message || e);
        toast(e.message || '生图失败', 'err');
      } finally {
        IMAGE_AI.busy = false;
        goBtn.disabled = false;
      }
    };
  }
}

async function openSceneVisualizerDialog(chapter, selectionExcerpt = '') {
  if (!S.novel || !chapter) {
    toast('请先打开一个章节再生成这一幕的画面', 'warn');
    return;
  }
  const novelId = S.novel.id;
  const chapterId = chapter.id;
  const prompt = composeSceneImagePrompt({
    novel: S.novel,
    chapter,
    excerpt: selectionExcerpt || chapter.content || chapter.planSummary,
    entities: S.entities,
    chapterNum: chapter.orderNum
  });
  openImageGenDialog({
    title: `生成这一幕的画面 · ${chapter.title || '当前章'}`,
    defaultPrompt: prompt,
    defaultSize: '1280x720',
    onSave: async img => {
      if (S.novel?.id !== novelId) return;
      const saved = await dbUpdateExisting('chapters', chapterId, ch => {
        if (!ch || ch.novelId !== novelId) return null;
        const gallery = Array.isArray(ch.sceneImages) ? [...ch.sceneImages] : [];
        gallery.unshift({
          id: typeof uid === 'function' ? uid() : String(Date.now()),
          dataUrl: img.dataUrl,
          prompt: img.prompt,
          caption: (selectionExcerpt || '').slice(0, 60) || ch.title,
          createdAt: img.createdAt || Date.now()
        });
        return { ...ch, sceneImages: gallery.slice(0, 8), updatedAt: now() };
      });
      if (saved) {
        if (S.chapter?.id === chapterId) Object.assign(S.chapter, saved);
        const mem = S.chapters.find(c => c.id === chapterId);
        if (mem) Object.assign(mem, saved);
        if (S.view === 'write') renderView('write');
        toast('场景画面已保存到本章剧照画廊', 'ok');
      }
    }
  });
}
