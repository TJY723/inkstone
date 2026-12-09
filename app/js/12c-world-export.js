/* ============================================================
   12c — 跨平台生态导出与展示站生成器
   1. 独立单文件 HTML 世界观展示站 (buildWorldShowcaseHTML)
   2. 独立单文件 HTML 角色图鉴页 (buildCharacterSheetHTML)
   3. 结构化设定集 Markdown (buildLorebookMarkdown) & 世界数据包 (JSON)
   4. SillyTavern 世界书 (buildWorldInfoLorebook)
   5. SillyTavern 角色卡 V2 JSON & 内嵌 tEXt 'chara' PNG (buildSillyTavernCardV2 / injectPngTextChunk)
   ============================================================ */

function _weCrc32(bytes) {
  if (typeof crc32 === 'function') return crc32(bytes);
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) {
    c ^= bytes[i];
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function _weUtf8Bytes(str) {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(String(str ?? ''));
  const s = unescape(encodeURIComponent(String(str ?? '')));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function _weUtf8ToBase64(str) {
  const bytes = _weUtf8Bytes(str);
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

const _WE_PNG_SIG = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];

/**
 * 向有效 PNG 二进制流（IEND 前）注入合规的 tEXt 元数据块（用于 SillyTavern V2 `chara` 卡）。
 */
function injectPngTextChunk(pngBytes, keyword, text) {
  const src = pngBytes instanceof Uint8Array ? pngBytes : new Uint8Array(pngBytes);
  if (src.length < 24 || _WE_PNG_SIG.some((b, i) => src[i] !== b)) {
    throw new Error('无效的 PNG 图像数据。');
  }

  let offset = 8;
  let iendOffset = -1;
  while (offset + 12 <= src.length) {
    const view = new DataView(src.buffer, src.byteOffset + offset, 8);
    const len = view.getUint32(0, false);
    const type = String.fromCharCode(src[offset + 4], src[offset + 5], src[offset + 6], src[offset + 7]);
    if (type === 'IEND') { iendOffset = offset; break; }
    offset += 12 + len;
  }
  if (iendOffset < 0) throw new Error('PNG 缺少 IEND 结束块。');

  const keyStr = String(keyword || 'chara').slice(0, 79);
  const valStr = String(text || '');
  const chunkData = new Uint8Array(keyStr.length + 1 + valStr.length);
  for (let i = 0; i < keyStr.length; i++) chunkData[i] = keyStr.charCodeAt(i) & 0x7F;
  chunkData[keyStr.length] = 0;
  for (let i = 0; i < valStr.length; i++) chunkData[keyStr.length + 1 + i] = valStr.charCodeAt(i) & 0xFF;

  const fullChunk = new Uint8Array(12 + chunkData.length);
  const cv = new DataView(fullChunk.buffer);
  cv.setUint32(0, chunkData.length, false);
  fullChunk[4] = 0x74; fullChunk[5] = 0x45; fullChunk[6] = 0x58; fullChunk[7] = 0x74; // 'tEXt'
  fullChunk.set(chunkData, 8);
  const crc = _weCrc32(fullChunk.subarray(4, 8 + chunkData.length));
  cv.setUint32(8 + chunkData.length, crc, false);

  const out = new Uint8Array(src.length + fullChunk.length);
  out.set(src.subarray(0, iendOffset), 0);
  out.set(fullChunk, iendOffset);
  out.set(src.subarray(iendOffset), iendOffset + fullChunk.length);
  return out;
}

/* 1x1 米白色 PNG 兜底（无头单测环境或无立绘时保证永远产出合规 PNG） */
const _MINIMAL_PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function _base64ToBytes(b64) {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}

async function _characterCardPngBytes(characterEntity, novel) {
  const portrait = String(characterEntity?.portrait || '');
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    if (portrait.startsWith('data:image/png;base64,')) return _base64ToBytes(portrait.slice('data:image/png;base64,'.length));
    return _base64ToBytes(_MINIMAL_PNG_B64);
  }
  const w = 600, h = 900;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return _base64ToBytes(_MINIMAL_PNG_B64);

  ctx.fillStyle = '#f5f2eb';
  ctx.fillRect(0, 0, w, h);

  if (portrait) {
    try {
      const img = await new Promise((res, rej) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => res(el);
        el.onerror = rej;
        el.src = portrait;
      });
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const dw = img.naturalWidth * scale, dh = img.naturalHeight * scale;
      ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
    } catch (_) {}
  } else {
    ctx.fillStyle = '#e8e2d6';
    ctx.fillRect(36, 36, w - 72, h - 72);
    ctx.fillStyle = '#2c2a27';
    ctx.font = 'bold 120px serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(characterEntity?.name || '砚')[0], w / 2, h / 2 - 20);
  }
  // 底部质感名签条
  ctx.fillStyle = 'rgba(24, 23, 21, 0.78)';
  ctx.fillRect(0, h - 140, w, 140);
  ctx.fillStyle = '#f7f4ee';
  ctx.font = 'bold 34px serif';
  ctx.textAlign = 'left';
  ctx.fillText(String(characterEntity?.name || ''), 36, h - 78);
  ctx.fillStyle = '#cfa357';
  ctx.font = '20px sans-serif';
  ctx.fillText([characterEntity?.role || characterEntity?.powerRank || '', novel?.title || 'Inkstone'].filter(Boolean).join(' · '), 36, h - 38);

  const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
  if (!blob) return _base64ToBytes(_MINIMAL_PNG_B64);
  return new Uint8Array(await blob.arrayBuffer());
}

/* ---------- 1. SillyTavern 通用世界书 (World Info / Lorebook JSON) ---------- */

function buildWorldInfoLorebook(novel = {}, allEntities = []) {
  const confirmed = (Array.isArray(allEntities) ? allEntities : [])
    .filter(e => typeof isUnconfirmedEntity !== 'function' || !isUnconfirmedEntity(e));
  const sys = typeof normalizeWorldSystem === 'function' ? normalizeWorldSystem(novel?.worldSystem) : null;
  const entries = {};
  let uidCounter = 0;

  if (sys && (sys.name || sys.tiers.length)) {
    const tierLines = sys.tiers.map(t => `- 第${t.rank}阶 ${t.name}${t.unitScale ? `（${t.unitScale}）` : ''}：${t.abilities || ''} ${t.limit ? `[代价：${t.limit}]` : ''}`).join('\n');
    entries[String(uidCounter)] = {
      uid: uidCounter++,
      key: ['能力体系', '境界', '力量', sys.name, ...sys.tiers.map(t => t.name)].filter(Boolean),
      keysecondary: [],
      comment: `能力与力量体系：${sys.name || '核心体系'}`,
      content: `${sys.name ? sys.name + '：' : ''}${sys.summary || ''}\n${tierLines}`.trim(),
      constant: true,
      selective: false,
      order: 10,
      position: 0,
      disable: false,
      exclude_recursion: false,
      probability: 100,
      use_regex: false,
      extensions: {}
    };
  }

  for (const e of confirmed) {
    const extra = [];
    if (e.role) extra.push(`定位：${e.role}`);
    if (e.appearance) extra.push(`外貌：${e.appearance}`);
    if (e.powerRank) extra.push(`阶位：${e.powerRank}`);
    if (e.abilities?.length) extra.push(`能力：${e.abilities.join('、')}`);
    const content = [`【${e.kind || 'setting'}】${e.name}`, ...extra, e.description || ''].filter(Boolean).join('\n');
    entries[String(uidCounter)] = {
      uid: uidCounter++,
      key: [e.name, ...(Array.isArray(e.tags) ? e.tags : [])].filter(Boolean),
      keysecondary: [],
      comment: `${e.name}（${e.kind || 'entry'}）`,
      content,
      constant: e.kind === 'rule',
      selective: true,
      order: 50 + uidCounter,
      position: 0,
      disable: false,
      exclude_recursion: false,
      probability: 100,
      use_regex: false,
      extensions: {}
    };
  }

  return {
    name: `${novel?.title || 'Inkstone'} 世界书`,
    description: novel?.description || '',
    entries
  };
}

/* ---------- 2. SillyTavern Character Card V2 (chara_card_v2) ---------- */

function buildSillyTavernCardV2(characterEntity, novel = {}, allEntities = []) {
  if (!characterEntity) throw new Error('请选择要导出的角色。');
  const confirmed = (Array.isArray(allEntities) ? allEntities : [])
    .filter(e => typeof isUnconfirmedEntity !== 'function' || !isUnconfirmedEntity(e));
  const snap = typeof resolveCharacterSnapshotAtChapter === 'function'
    ? resolveCharacterSnapshotAtChapter(characterEntity, null, confirmed)
    : null;
  const faction = characterEntity.factionId ? confirmed.find(e => e.id === Number(characterEntity.factionId)) : null;
  const lorebook = buildWorldInfoLorebook(novel, confirmed.filter(e => e.id !== characterEntity.id));

  const descParts = [];
  if (snap?.role || characterEntity.role) descParts.push(`定位：${snap?.role || characterEntity.role}`);
  if (faction) descParts.push(`所属势力：${faction.name}`);
  if (snap?.appearance || characterEntity.appearance) descParts.push(`外貌特征：${snap?.appearance || characterEntity.appearance}`);
  if (snap?.powerRank) descParts.push(`境界/能力阶位：${snap.powerRank}`);
  if (snap?.stats?.length) descParts.push(`基础数值：${snap.stats.map(s => `${s.label}=${s.value}/${s.max}${s.unit || ''}`).join('，')}`);
  if (snap?.abilities?.length) descParts.push(`掌握能力：${snap.abilities.join('、')}`);
  if (snap?.itemsHeld?.length) descParts.push(`关键持有物：${snap.itemsHeld.map(it => it.name).join('、')}`);
  if (characterEntity.description) descParts.push(`\n角色背景与性格：\n${characterEntity.description}`);

  const relLines = (Array.isArray(characterEntity.relationships) ? characterEntity.relationships : []).map(r => {
    const peer = confirmed.find(x => x.id === Number(r.entityId ?? r.targetEntityId));
    return peer ? `- ${peer.name}（${r.relation || '关系'}）` : '';
  }).filter(Boolean);
  if (relLines.length) descParts.push(`\n重要关系：\n${relLines.join('\n')}`);

  return {
    spec: 'chara_card_v2',
    spec_version: '2.0',
    data: {
      name: characterEntity.name || '未命名角色',
      description: descParts.join('\n'),
      personality: [characterEntity.role, snap?.status].filter(Boolean).join(' · '),
      scenario: `出自作品《${novel?.title || '未命名'}》（${novel?.genre || ''}）：${novel?.description || ''}${snap?.locationName ? `\n当前所在：${snap.locationName}` : ''}`,
      first_mes: `（${snap?.locationName ? `身处${snap.locationName}，` : ''}${snap?.appearance ? snap.appearance.slice(0, 60) + '，' : ''}${characterEntity.name}抬眼望向你。）“既然来了，就先说说你的来意吧。”`,
      mes_example: `<START>\n{{user}}: 你现在打算怎么做？\n{{char}}: ${characterEntity.name}神色不改：“${characterEntity.currentStatus || '先按兵不动，看清局势再落子'}。”`,
      creator_notes: `由 Inkstone · 砚（https://github.com/TJY723/inkstone）导出`,
      system_prompt: novel?.visualStyle ? (typeof visualStylePromptPrefix === 'function' ? visualStylePromptPrefix(novel) : '') : '',
      post_history_instructions: '',
      alternate_greetings: [],
      character_book: {
        name: lorebook.name,
        description: lorebook.description,
        scan_depth: 5,
        token_budget: 1500,
        recursive_scanning: false,
        entries: Object.values(lorebook.entries)
      },
      tags: [novel?.genre, faction?.name, characterEntity.role, characterEntity.powerRank].filter(Boolean),
      creator: novel?.author || 'Inkstone Author',
      character_version: '1.0',
      extensions: {
        inkstone: {
          version: '3.0',
          novelTitle: novel?.title || '',
          timelineLedger: Array.isArray(characterEntity.timelineLedger) ? characterEntity.timelineLedger : []
        }
      }
    }
  };
}

function exportSillyTavernCardV2JSON(characterEntity, novel, allEntities) {
  const card = buildSillyTavernCardV2(characterEntity, novel, allEntities);
  downloadJSON(card, `${safeName(characterEntity.name)}.chara_v2.json`);
  toast(`已导出「${characterEntity.name}」酒馆 V2 角色卡 (JSON)`, 'ok');
  return card;
}

async function exportSillyTavernCardV2PNG(characterEntity, novel, allEntities) {
  const card = buildSillyTavernCardV2(characterEntity, novel, allEntities);
  const basePng = await _characterCardPngBytes(characterEntity, novel);
  const b64 = _weUtf8ToBase64(JSON.stringify(card));
  const packed = injectPngTextChunk(basePng, 'chara', b64);
  if (typeof downloadBlob === 'function' && typeof document !== 'undefined' && typeof document.createElement === 'function') {
    downloadBlob(new Blob([packed], { type: 'image/png' }), `${safeName(characterEntity.name)}.card.png`);
  }
  toast(`已导出「${characterEntity.name}」酒馆 V2 PNG 角色卡`, 'ok');
  return packed;
}

function exportWorldInfoJSON(novel, allEntities) {
  const book = buildWorldInfoLorebook(novel, allEntities);
  downloadJSON(book, `${safeName(novel?.title)}-世界书-lorebook.json`);
  toast('已导出通用世界书 (Lorebook JSON)', 'ok');
  return book;
}

/* ---------- 3. 结构化设定集 Markdown & 便携世界数据包 JSON ---------- */

function buildLorebookMarkdown(novel = {}, allEntities = [], chapters = [], timeline = []) {
  const confirmed = (Array.isArray(allEntities) ? allEntities : [])
    .filter(e => typeof isUnconfirmedEntity !== 'function' || !isUnconfirmedEntity(e));
  const sys = typeof normalizeWorldSystem === 'function' ? normalizeWorldSystem(novel?.worldSystem) : null;
  const vs = typeof normalizeVisualStyle === 'function' ? normalizeVisualStyle(novel?.visualStyle) : null;
  const lines = [
    `# 《${novel?.title || '未命名作品'}》世界观设定集`,
    novel?.genre ? `> 题材：${novel.genre}` : '',
    novel?.description ? `\n${novel.description}\n` : ''
  ];
  if (vs && (vs.artStyle || vs.colorMood)) {
    lines.push('## 视觉风格圣经', `- 画风基调：${vs.artStyle || '—'}`, `- 色彩与光影：${[vs.colorMood, vs.lighting].filter(Boolean).join(' · ') || '—'}`, '');
  }
  if (sys && sys.tiers.length) {
    lines.push(`## 能力与力量体系：${sys.name || '核心阶位'}`);
    if (sys.summary) lines.push(sys.summary);
    for (const t of sys.tiers) {
      lines.push(`- **第 ${t.rank} 阶 · ${t.name}** ${t.unitScale ? `(${t.unitScale})` : ''}：${t.abilities || ''} ${t.limit ? `[代价：${t.limit}]` : ''}`);
    }
    lines.push('');
  }
  const kindTitles = { character: '人物志', faction: '势力格局', location: '地理疆域', item: '器物图鉴', rule: '世界法则', event: '关键事件' };
  for (const [k, heading] of Object.entries(kindTitles)) {
    const group = confirmed.filter(e => e.kind === k);
    if (!group.length) continue;
    lines.push(`## ${heading}`);
    for (const e of group) {
      lines.push(`### ${e.name}${e.role ? ` · ${e.role}` : ''}`);
      if (e.appearance) lines.push(`- 外貌特征：${e.appearance}`);
      if (e.powerRank) lines.push(`- 当前阶位：${e.powerRank}`);
      if (e.abilities?.length) lines.push(`- 核心能力：${e.abilities.join('、')}`);
      if (e.description) lines.push('', e.description);
      lines.push('');
    }
  }
  if (Array.isArray(timeline) && timeline.length) {
    lines.push('## 编年时间轴');
    for (const t of timeline) lines.push(`- **${t.time || '时间待定'} · ${t.title}**：${t.description || ''}`);
    lines.push('');
  }
  if (Array.isArray(chapters) && chapters.length) {
    lines.push(`## 章节目录（共 ${chapters.length} 章）`);
    chapters.forEach((c, i) => lines.push(`${i + 1}. ${c.title || '未命名'}`));
  }
  return lines.filter(Boolean).join('\n');
}

function buildWorldDataPackage(novel = {}, allEntities = [], outline = [], chapters = [], timeline = []) {
  return {
    format: 'inkstone-world-package',
    version: '3.0',
    exportedAt: new Date().toISOString(),
    novel: {
      title: novel.title || '',
      genre: novel.genre || '',
      description: novel.description || '',
      visualStyle: novel.visualStyle || null,
      worldSystem: novel.worldSystem || null,
      worldMap: novel.worldMap || null,
      plotBranches: novel.plotBranches || []
    },
    entities: (Array.isArray(allEntities) ? allEntities : []).filter(e => typeof isUnconfirmedEntity !== 'function' || !isUnconfirmedEntity(e)),
    outline: Array.isArray(outline) ? outline : [],
    timeline: Array.isArray(timeline) ? timeline : [],
    chapters: (Array.isArray(chapters) ? chapters : []).map(c => ({
      orderNum: c.orderNum, title: c.title, locationId: c.locationId || null,
      wordCount: c.wordCount || 0, summary: c.summary || '', content: c.content || ''
    }))
  };
}

/* ---------- 4. 资源内联打包辅助（离线可独立浏览） + 单文件 HTML 图鉴 ---------- */

async function _inlineAssetUrl(url, cache = new Map()) {
  const s = String(url || '').trim();
  if (!s || s.startsWith('data:') || s.startsWith('blob:') || typeof fetch !== 'function' || typeof FileReader === 'undefined') {
    return s;
  }
  if (cache.has(s)) return cache.get(s);
  const p = (async () => {
    try {
      const res = await fetch(s);
      if (!res.ok) return s;
      const blob = await res.blob();
      return await new Promise(resolve => {
        const fr = new FileReader();
        fr.onload = () => resolve(typeof fr.result === 'string' ? fr.result : s);
        fr.onerror = () => resolve(s);
        fr.readAsDataURL(blob);
      });
    } catch (_) {
      return s;
    }
  })();
  cache.set(s, p);
  return p;
}

async function _inlineExportBundle(novel = {}, allEntities = [], chapters = []) {
  const cache = new Map();
  const nextNovel = novel ? { ...novel } : {};
  const rawCover = typeof nextNovel.coverImage === 'string' ? nextNovel.coverImage : nextNovel.coverImage?.dataUrl;
  if (rawCover) {
    const inlinedCover = await _inlineAssetUrl(rawCover, cache);
    nextNovel.coverImage = typeof nextNovel.coverImage === 'string'
      ? inlinedCover
      : { ...(nextNovel.coverImage || {}), dataUrl: inlinedCover };
  }
  if (nextNovel.worldMap?.backdropImage) {
    nextNovel.worldMap = {
      ...nextNovel.worldMap,
      backdropImage: await _inlineAssetUrl(nextNovel.worldMap.backdropImage, cache)
    };
  }
  const nextEntities = await Promise.all((Array.isArray(allEntities) ? allEntities : []).map(async ent => {
    const out = { ...ent };
    if (out.portrait) out.portrait = await _inlineAssetUrl(out.portrait, cache);
    if (Array.isArray(out.gallery)) {
      out.gallery = await Promise.all(out.gallery.map(async g => {
        if (typeof g === 'string') return _inlineAssetUrl(g, cache);
        if (g && g.url) return { ...g, url: await _inlineAssetUrl(g.url, cache) };
        return g;
      }));
    }
    return out;
  }));
  const nextChapters = await Promise.all((Array.isArray(chapters) ? chapters : []).map(async ch => {
    const out = { ...ch };
    if (Array.isArray(out.sceneImages)) {
      out.sceneImages = await Promise.all(out.sceneImages.map(async img => img?.dataUrl
        ? { ...img, dataUrl: await _inlineAssetUrl(img.dataUrl, cache) }
        : img));
    }
    return out;
  }));
  return { novel: nextNovel, entities: nextEntities, chapters: nextChapters };
}

function buildCharacterSheetHTML(characterEntity, novel = {}, allEntities = []) {
  if (!characterEntity) throw new Error('请选择角色。');
  const confirmed = (Array.isArray(allEntities) ? allEntities : [])
    .filter(e => typeof isUnconfirmedEntity !== 'function' || !isUnconfirmedEntity(e));
  const snap = typeof resolveCharacterSnapshotAtChapter === 'function'
    ? resolveCharacterSnapshotAtChapter(characterEntity, null, confirmed) : null;
  const faction = characterEntity.factionId ? confirmed.find(e => e.id === Number(characterEntity.factionId)) : null;
  const ledger = typeof normalizeTimelineLedger === 'function' ? normalizeTimelineLedger(characterEntity.timelineLedger) : [];
  const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));

  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(characterEntity.name)} · 角色图鉴 · ${e(novel?.title || 'Inkstone')}</title>
<style>
:root{--bg:#f6f3ec;--card:#ffffff;--ink:#1f1e1c;--mute:#6f6a62;--line:#e4dfd5;--accent:#345b87;--gold:#9a7432}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:"PingFang SC","Microsoft YaHei UI",sans-serif;background:var(--bg);color:var(--ink);line-height:1.7;padding:32px 20px}
.sheet{max-width:980px;margin:0 auto;display:grid;gap:22px}
.hero{display:grid;grid-template-columns:260px minmax(0,1fr);gap:28px;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:28px}
.portrait{aspect-ratio:3/4;border-radius:12px;overflow:hidden;border:1px solid var(--line);background:#ebe6dc;display:grid;place-items:center;font-family:serif;font-size:64px;color:var(--mute)}
.portrait img{width:100%;height:100%;object-fit:cover;display:block}
h1{font-family:serif;font-size:32px;font-weight:500;margin-bottom:8px}
.pills{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px}
.pill{padding:3px 11px;border-radius:999px;font-size:13px;background:#edf2f7;color:var(--accent)}
.pill.g{background:#f7efe0;color:var(--gold)}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:12px}
.kv{padding:12px 14px;background:#faf8f3;border:1px solid var(--line);border-radius:10px}
.kv small{display:block;color:var(--mute);font-size:12px;margin-bottom:3px}
.sec{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:24px;display:grid;gap:14px}
.sec h2{font-family:serif;font-size:20px;font-weight:500;border-bottom:1px solid var(--line);padding-bottom:8px}
.bar{display:grid;gap:5px}.track{height:8px;border-radius:99px;background:#e8e3d9;overflow:hidden}.fill{height:100%;background:var(--accent)}
.span{padding:12px 16px;border-radius:10px;border:1px solid var(--line);background:#fcfbf8}
@media(max-width:740px){.hero,.grid{grid-template-columns:1fr}}
</style></head><body><main class="sheet">
<section class="hero">
  <div class="portrait">${characterEntity.portrait ? `<img src="${e(characterEntity.portrait)}" alt="${e(characterEntity.name)}">` : e(String(characterEntity.name || '?')[0])}</div>
  <div>
    <div style="color:var(--mute);font-size:13px;margin-bottom:4px">《${e(novel?.title || 'Inkstone')}》 · 角色档案</div>
    <h1>${e(characterEntity.name)}</h1>
    <div class="pills">
      ${snap?.role ? `<span class="pill">${e(snap.role)}</span>` : ''}
      ${faction ? `<span class="pill g">${e(faction.name)}</span>` : ''}
      ${snap?.powerRank ? `<span class="pill">${e(snap.powerRank)}</span>` : ''}
    </div>
    <p>${e(characterEntity.description || '暂无简介。')}</p>
    <div class="grid">
      <div class="kv"><small>外貌特征</small>${e(snap?.appearance || '—')}</div>
      <div class="kv"><small>当前状态与地点</small>${e([snap?.locationName, snap?.status].filter(Boolean).join(' · ') || '—')}</div>
      <div class="kv"><small>掌握能力</small>${e(snap?.abilities?.join('、') || '—')}</div>
      <div class="kv"><small>持有关键器物</small>${e(snap?.itemsHeld?.map(i => i.name).join('、') || '—')}</div>
    </div>
  </div>
</section>
${snap?.stats?.length ? `<section class="sec"><h2>基础数值维度</h2><div class="grid">${snap.stats.map(s => `<div class="bar"><div style="display:flex;justify-content:space-between;font-size:13.5px"><b>${e(s.label)}</b><span>${e(s.value)} / ${e(s.max)} ${e(s.unit)}</span></div><div class="track"><div class="fill" style="width:${Math.min(100, Math.round((Number(s.value)||0)/Math.max(1,Number(s.max)||100)*100))}%"></div></div></div>`).join('')}</div></section>` : ''}
${ledger.length ? `<section class="sec"><h2>时间线状态与持有物轨迹</h2>${ledger.map(r => `<div class="span"><b>第 ${r.fromChapter}${r.toChapter ? '–' + r.toChapter : '+'} 章${r.timeLabel ? ' · ' + e(r.timeLabel) : ''}</b><div style="color:var(--mute);font-size:14px;margin-top:4px">${e([r.locationName, r.powerRank, r.unitChange, r.status].filter(Boolean).join(' | '))}</div>${r.items?.length ? `<div style="font-size:13.5px;margin-top:4px">物品：${r.items.map(it => `[${e(it.action)}] ${e(it.name)}`).join('，')}</div>` : ''}${r.note ? `<p style="font-size:13.5px;color:var(--mute);margin-top:4px">${e(r.note)}</p>` : ''}</div>`).join('')}</section>` : ''}
</main></body></html>`;
}

/* ---------- 5. 博物馆级独立交互式 HTML 世界展示站 (buildWorldShowcaseHTML) ---------- */

function buildWorldShowcaseHTML(novel = {}, allEntities = [], chapters = [], outline = [], timeline = []) {
  const confirmed = (Array.isArray(allEntities) ? allEntities : [])
    .filter(e => typeof isUnconfirmedEntity !== 'function' || !isUnconfirmedEntity(e));
  const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  const chars = confirmed.filter(x => x.kind === 'character');
  const factions = confirmed.filter(x => x.kind === 'faction');
  const locs = confirmed.filter(x => x.kind === 'location');
  const items = confirmed.filter(x => x.kind === 'item');
  const rules = confirmed.filter(x => x.kind === 'rule' || x.kind === 'event');
  const sys = typeof normalizeWorldSystem === 'function' ? normalizeWorldSystem(novel?.worldSystem) : null;
  const wmap = typeof normalizeWorldMap === 'function' ? normalizeWorldMap(novel?.worldMap) : { routes: [] };
  const vs = typeof normalizeVisualStyle === 'function' ? normalizeVisualStyle(novel?.visualStyle) : {};
  const branches = Array.isArray(novel?.plotBranches) ? novel.plotBranches : [];
  const writtenChs = (Array.isArray(chapters) ? chapters : []).filter(c => String(c.content || '').trim());
  const coverUrl = typeof novel?.coverImage === 'string' ? novel.coverImage : (novel?.coverImage?.dataUrl || '');
  const isCoolSciFi = /冷银|冰蓝|科幻|霓虹|夜|银白|mono|silver|ice/i.test(`${vs.artStyle || ''} ${vs.palette || ''} ${vs.colorMood || ''} ${novel?.genre || ''}`);
  const totalWc = (Array.isArray(chapters) ? chapters : []).reduce((s, c) => s + (c.wordCount || String(c.content || '').length), 0);

  // 舆图坐标点（匹配 900x580 画幅）
  const mw = 900, mh = 560;
  const mapNodes = locs.map((l, i) => {
    const a = i * Math.PI * (3 - Math.sqrt(5)), r = Math.min(mw, mh) * 0.34 * Math.sqrt((i + 0.6) / Math.max(1, locs.length));
    const fac = l.factionId ? factions.find(f => f.id === Number(l.factionId)) : null;
    return {
      l, facName: fac?.name || '',
      x: Math.max(40, Math.min(mw - 40, l.mapPos?.x || (mw / 2 + Math.cos(a) * r))),
      y: Math.max(40, Math.min(mh - 40, l.mapPos?.y || (mh / 2 + Math.sin(a) * r)))
    };
  });

  let mapSvg = `<svg id="sc-map-svg" viewBox="0 0 ${mw} ${mh}" style="width:100%;height:auto;border-radius:16px;border:1px solid var(--line);background:var(--mapbg)">`;
  if (wmap.backdropImage) {
    mapSvg += `<image href="${e(wmap.backdropImage)}" x="0" y="0" width="${mw}" height="${mh}" preserveAspectRatio="xMidYMid slice" opacity="0.88"/>`;
    mapSvg += `<rect width="${mw}" height="${mh}" fill="rgba(11,15,24,0.22)"/>`;
  }
  // 势力版图光晕层（默认隐藏，点击按钮开启）
  mapSvg += `<g id="sc-ter-layer" style="display:none">`;
  const terColors = ['var(--accent)', 'var(--gold)', '#6fa3d4', '#c96f5b'];
  mapNodes.filter(n => n.l.factionId).forEach(n => {
    const fIdx = Math.max(0, factions.findIndex(f => f.id === Number(n.l.factionId)));
    const col = terColors[fIdx % terColors.length];
    mapSvg += `<circle cx="${n.x.toFixed(0)}" cy="${n.y.toFixed(0)}" r="94" fill="${col}" opacity="0.16" stroke="${col}" stroke-width="1.5" stroke-dasharray="5 4"/>`;
  });
  mapSvg += `</g>`;
  (wmap.routes || []).forEach(rt => {
    const a = mapNodes.find(n => n.l.id === rt.fromLocationId), b = mapNodes.find(n => n.l.id === rt.toLocationId);
    if (a && b) {
      mapSvg += `<line x1="${a.x.toFixed(0)}" y1="${a.y.toFixed(0)}" x2="${b.x.toFixed(0)}" y2="${b.y.toFixed(0)}" stroke="var(--gold)" stroke-width="2.2" stroke-dasharray="6 4" opacity="0.85"/>`;
      if (rt.label || rt.travelTime) {
        mapSvg += `<text x="${((a.x + b.x) / 2).toFixed(0)}" y="${((a.y + b.y) / 2 - 7).toFixed(0)}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#fff" style="paint-order:stroke;stroke:rgba(0,0,0,.65);stroke-width:4px">${e([rt.label, rt.travelTime].filter(Boolean).join(' · '))}</text>`;
      }
    }
  });
  mapSvg += `<g id="sc-traj-layer"></g>`;
  mapNodes.forEach(n => {
    mapSvg += `<g class="sc-pin" data-loc-id="${n.l.id}" data-loc-name="${e(n.l.name)}" data-loc-desc="${e(n.l.description || '')}" data-loc-fac="${e(n.facName)}" transform="translate(${n.x.toFixed(0)},${n.y.toFixed(0)})" style="cursor:pointer">
      <circle r="15" fill="var(--accent)" stroke="#fff" stroke-width="2.2"/>
      <text y="32" text-anchor="middle" font-size="13" font-weight="650" fill="#fff" style="paint-order:stroke;stroke:rgba(0,0,0,.72);stroke-width:4px">${e(n.l.name)}</text>
    </g>`;
  });
  mapSvg += `</svg>`;

  // 人物关系网 SVG
  const gw = 860, gh = 440, gcx = gw / 2, gcy = gh / 2, gR = Math.min(180, 75 + chars.length * 16);
  const gNodes = chars.map((c, i) => {
    const a = (i / Math.max(1, chars.length)) * Math.PI * 2 - Math.PI / 2;
    return { c, x: gcx + Math.cos(a) * gR, y: gcy + Math.sin(a) * gR };
  });
  const gEdges = [];
  chars.forEach(c => {
    (Array.isArray(c.relationships) ? c.relationships : []).forEach(rel => {
      const fromN = gNodes.find(n => n.c.id === c.id);
      const toN = gNodes.find(n => n.c.id === Number(rel.entityId ?? rel.targetEntityId));
      if (fromN && toN && fromN !== toN) gEdges.push({ fromN, toN, label: rel.relation || '关系' });
    });
  });
  let relSvg = `<svg viewBox="0 0 ${gw} ${gh}" style="width:100%;height:auto;border-radius:14px;border:1px solid var(--line);background:var(--bg-2)">
    <defs>${gNodes.map(n => `<clipPath id="scClip${n.c.id}"><circle cx="0" cy="0" r="24"/></clipPath>`).join('')}</defs>`;
  gEdges.forEach((ed, idx) => {
    const dx = ed.toN.x - ed.fromN.x, dy = ed.toN.y - ed.fromN.y, len = Math.max(1, Math.hypot(dx, dy));
    const rev = gEdges.some((o, j) => j !== idx && o.fromN.c.id === ed.toN.c.id && o.toN.c.id === ed.fromN.c.id);
    const off = rev ? 26 : 12;
    const cxp = (ed.fromN.x + ed.toN.x) / 2 - (dy / len) * off, cyp = (ed.fromN.y + ed.toN.y) / 2 + (dx / len) * off;
    const lx = 0.25 * ed.fromN.x + 0.5 * cxp + 0.25 * ed.toN.x, ly = 0.25 * ed.fromN.y + 0.5 * cyp + 0.25 * ed.toN.y;
    const pw = Math.max(66, ed.label.length * 11 + 18);
    relSvg += `<path d="M ${ed.fromN.x.toFixed(1)} ${ed.fromN.y.toFixed(1)} Q ${cxp.toFixed(1)} ${cyp.toFixed(1)} ${ed.toN.x.toFixed(1)} ${ed.toN.y.toFixed(1)}" fill="none" stroke="var(--accent)" stroke-width="2" opacity="0.72"/>`;
    relSvg += `<rect x="${(lx - pw / 2).toFixed(1)}" y="${(ly - 10).toFixed(1)}" width="${pw}" height="18" rx="9" fill="var(--card)" stroke="var(--line)"/>`;
    relSvg += `<text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="600" fill="var(--accent)">${e(ed.label)}</text>`;
  });
  gNodes.forEach(n => {
    relSvg += `<g transform="translate(${n.x.toFixed(1)},${n.y.toFixed(1)})"><circle r="27" fill="var(--card)" stroke="var(--accent)" stroke-width="2"/>${
      n.c.portrait ? `<image href="${e(n.c.portrait)}" x="-24" y="-24" width="48" height="48" clip-path="url(#scClip${n.c.id})" preserveAspectRatio="xMidYMid slice"/>`
        : `<text y="5" text-anchor="middle" font-size="16" font-weight="600" fill="var(--ink)">${e(String(n.c.name || '?')[0])}</text>`
    }<text y="43" text-anchor="middle" font-size="12.5" font-weight="600" fill="var(--ink)">${e(n.c.name)}</text></g>`;
  });
  relSvg += `</svg>`;

  // 序列化轨迹与角色精简数据用于前端交互
  const trajData = chars.map(c => ({
    id: c.id,
    name: c.name,
    pts: (typeof normalizeTimelineLedger === 'function' ? normalizeTimelineLedger(c.timelineLedger) : [])
      .map(row => mapNodes.find(mn => mn.l.id === Number(row.locationId)))
      .filter(Boolean)
      .map(mn => ({ x: Math.round(mn.x), y: Math.round(mn.y), name: mn.l.name }))
  })).filter(x => x.pts.length > 0);

  return `<!DOCTYPE html><html lang="zh-CN" class="${isCoolSciFi ? 'dark' : ''}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(novel?.title || 'Inkstone')} · 数字设定展</title>
<style>
:root{--bg:#f5f3ee;--bg-2:#ede9e0;--card:rgba(252,251,248,.92);--ink:#22201d;--mute:#6b665e;--line:#e0dad0;--accent:#36638c;--accent-bg:rgba(54,99,140,.11);--gold:#9b7333;--mapbg:#e8e2d5}
:root.dark{--bg:#0b0e14;--bg-2:#121722;--card:rgba(19,24,35,.88);--ink:#e7ecf4;--mute:#93a0b4;--line:rgba(166,194,230,.16);--accent:#8ab8e6;--accent-bg:rgba(138,184,230,.14);--gold:#c8d6eb;--mapbg:#0d131f}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:"PingFang SC","Microsoft YaHei UI",system-ui,sans-serif;background:radial-gradient(1200px 600px at 15% -10%,var(--accent-bg),transparent),var(--bg);color:var(--ink);line-height:1.75;min-height:100vh}
header{border-bottom:1px solid var(--line);background:var(--card);backdrop-filter:blur(16px);padding:38px 24px 26px}
.wrap{max-width:1180px;margin:0 auto}
.hero{display:grid;grid-template-columns:${coverUrl ? '210px ' : ''}minmax(0,1fr);gap:34px;align-items:end}
.cover{width:210px;aspect-ratio:2/3;border-radius:14px;overflow:hidden;border:1px solid var(--line);box-shadow:0 24px 48px rgba(0,0,0,.28);transform:perspective(800px) rotateY(-4deg);transition:transform .24s ease-out}
.cover:hover{transform:perspective(800px) rotateY(0deg)}
.cover img{width:100%;height:100%;object-fit:cover;display:block}
h1{font-family:"Source Han Serif SC","Songti SC",serif;font-size:clamp(30px,4vw,44px);font-weight:500;letter-spacing:.02em;margin:10px 0 8px}
.metrics{display:flex;gap:22px;flex-wrap:wrap;margin-top:16px;padding-top:14px;border-top:1px solid var(--line);font-size:13.5px;color:var(--mute)}
.metrics b{color:var(--ink);font-size:17px;margin-right:4px}
.nav{display:flex;gap:10px;flex-wrap:wrap;margin-top:26px;align-items:center}
.tab,.btn{padding:8px 16px;border-radius:999px;border:1px solid var(--line);background:var(--bg-2);color:var(--ink);cursor:pointer;font-size:13.5px;transition:background .16s ease-out,border-color .16s ease-out}
.tab:hover,.btn:hover{border-color:var(--accent)}
.tab.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.search{margin-left:auto;padding:8px 15px;border-radius:999px;border:1px solid var(--line);background:var(--bg-2);color:var(--ink);min-width:220px;font-size:13.5px}
main{padding:34px 24px 90px}.panel{display:none;gap:24px}.panel.on{display:grid}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:22px;display:grid;gap:12px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:18px}
.tag{display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:999px;font-size:12px;border:1px solid var(--line);background:var(--accent-bg);color:var(--accent)}
.tag.gold{background:transparent;color:var(--gold)}
.filmstrip{display:flex;gap:12px;overflow-x:auto;padding-bottom:8px}
.film-btn{flex:0 0 132px;display:grid;gap:6px;padding:8px;border-radius:14px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer;text-align:left}
.film-btn.on{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent-bg)}
.film-art{aspect-ratio:3/4;border-radius:10px;overflow:hidden;background:var(--bg-2);display:grid;place-items:center;font-family:serif;font-size:28px}
.film-art img,.stage-poster img,.ref-btn img{width:100%;height:100%;object-fit:cover;display:block}
.char-stage{display:none;grid-template-columns:300px minmax(0,1fr);gap:26px;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:26px}.char-stage.on{display:grid}
.stage-poster{aspect-ratio:3/4;border-radius:14px;overflow:hidden;border:1px solid var(--line);background:var(--bg-2);display:grid;place-items:center;font-family:serif;font-size:64px}
.ref-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.ref-btn{width:54px;height:68px;border-radius:8px;overflow:hidden;border:2px solid var(--line);cursor:pointer;background:var(--bg-2);padding:0}
.ref-btn.on{border-color:var(--accent)}
.kv-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.kv{padding:12px 14px;border-radius:12px;border:1px solid var(--line);background:var(--bg-2)}.kv small{display:block;color:var(--mute);font-size:12px}
.stat-track{height:7px;border-radius:99px;background:var(--bg-2);overflow:hidden;margin-top:4px}.stat-fill{height:100%;background:var(--accent)}
.ch-wrap{display:grid;grid-template-columns:250px minmax(0,1fr);gap:22px;align-items:start}
.ch-nav{display:grid;gap:8px}.ch-nav-btn{padding:11px 14px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink);text-align:left;cursor:pointer}.ch-nav-btn.on{border-color:var(--accent);background:var(--accent-bg)}
.ch{display:none;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:30px}.ch.on{display:block}
.ch h3{font-family:"Source Han Serif SC",serif;font-size:24px;font-weight:500;margin-bottom:14px}
.ch-gallery{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin-bottom:20px}
.ch-gallery img{width:100%;max-height:300px;object-fit:cover;border-radius:12px;border:1px solid var(--line)}
.ch p{text-indent:2em;margin:12px 0;font-size:var(--rfz,17px);line-height:1.95;font-family:"Source Han Serif SC","Songti SC",serif}
.tl-row{padding:14px 18px;border-left:2px solid var(--accent);background:var(--card);border-radius:0 12px 12px 0;border-top:1px solid var(--line);border-right:1px solid var(--line);border-bottom:1px solid var(--line)}
@media(max-width:860px){.hero,.char-stage,.kv-grid,.ch-wrap{grid-template-columns:1fr}.cover{width:150px}.search{margin-left:0;width:100%}}
</style></head><body>
<header><div class="wrap">
  <div class="hero">
    ${coverUrl ? `<div class="cover"><img src="${e(coverUrl)}" alt="${e(novel?.title)}"></div>` : ''}
    <div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <span class="tag">${e(novel?.genre || '原创世界观')}</span>
        ${vs.artStyle ? `<span class="tag gold">${e(vs.artStyle)}</span>` : ''}
        ${vs.palette ? `<span class="tag gold">${e(vs.palette)}</span>` : ''}
      </div>
      <h1>${e(novel?.title || '未命名世界')}</h1>
      <p style="color:var(--mute);max-width:740px">${e(novel?.description || '')}</p>
      <div class="metrics">
        <span><b>${chars.length}</b> 角色档案</span>
        <span><b>${factions.length}</b> 势力阵营</span>
        <span><b>${locs.length}</b> 城市地标</span>
        <span><b>${writtenChs.length}</b> 试读章节 (${totalWc} 字)</span>
      </div>
    </div>
  </div>
  <div class="nav">
    <button class="tab on" data-t="chars">角色图鉴 (${chars.length})</button>
    <button class="tab" data-t="factions">势力 · 能力 · 关系网 (${factions.length})</button>
    <button class="tab" data-t="map">城市舆图与轨迹 (${locs.length})</button>
    <button class="tab" data-t="lore">器物 · 时间轴 · 分支 (${items.length + rules.length + (timeline?.length || 0)})</button>
    ${writtenChs.length ? `<button class="tab" data-t="read">插画正文试读 (${writtenChs.length})</button>` : ''}
    <input class="search" id="q" placeholder="搜索角色、地点、势力、道具…">
    <button class="btn" id="themeBtn">日 / 夜视觉切换</button>
  </div>
</div></header>
<main class="wrap">
  <section class="panel on" id="p-chars">
    ${chars.length ? `<div class="filmstrip">${chars.map((c, idx) => `<button type="button" class="film-btn item ${idx === 0 ? 'on' : ''}" data-sc-char="${c.id}" data-k="${e((c.name + ' ' + (c.role || '') + ' ' + (c.description || '')).toLowerCase())}">
      <div class="film-art">${c.portrait ? `<img src="${e(c.portrait)}" alt="${e(c.name)}">` : e(String(c.name || '?')[0])}</div>
      <b style="font-size:14px">${e(c.name)}</b>
      <span style="font-size:11.5px;color:var(--mute)">${e(c.powerRank || c.role || '')}</span>
    </button>`).join('')}</div>
    ${chars.map((c, idx) => {
      const snap = typeof resolveCharacterSnapshotAtChapter === 'function' ? resolveCharacterSnapshotAtChapter(c, null, confirmed) : null;
      const fac = c.factionId ? factions.find(f => f.id === Number(c.factionId)) : null;
      const ledger = typeof normalizeTimelineLedger === 'function' ? normalizeTimelineLedger(c.timelineLedger) : [];
      const refs = [];
      if (c.portrait) refs.push({ label: '定妆', url: c.portrait });
      (Array.isArray(c.gallery) ? c.gallery : []).forEach((g, gi) => {
        const u = typeof g === 'string' ? g : (g?.url || '');
        if (u && !refs.some(r => r.url === u)) refs.push({ label: g?.label || `图${gi + 1}`, url: u });
      });
      return `<article class="char-stage ${idx === 0 ? 'on' : ''}" id="sc-stage-${c.id}">
        <div>
          <div class="stage-poster" id="sc-poster-${c.id}">${c.portrait ? `<img src="${e(c.portrait)}" alt="${e(c.name)}">` : e(String(c.name || '?')[0])}</div>
          ${refs.length > 1 ? `<div class="ref-row">${refs.map((r, ri) => `<button type="button" class="ref-btn ${ri === 0 ? 'on' : ''}" data-sc-ref="${c.id}" data-url="${e(r.url)}" title="${e(r.label)}"><img src="${e(r.url)}" alt="${e(r.label)}"></button>`).join('')}</div>` : ''}
        </div>
        <div style="display:grid;gap:14px;align-content:start">
          <div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px">
              ${snap?.role ? `<span class="tag">${e(snap.role)}</span>` : ''}
              ${fac ? `<span class="tag gold">${e(fac.name)}</span>` : ''}
              ${snap?.powerRank ? `<span class="tag">${e(snap.powerRank)}</span>` : ''}
            </div>
            <h2 style="font-family:'Source Han Serif SC',serif;font-size:30px;font-weight:500">${e(c.name)}</h2>
          </div>
          <p style="color:var(--mute)">${e(c.description || '')}</p>
          <div class="kv-grid">
            <div class="kv"><small>外貌特征</small>${e(snap?.appearance || '—')}</div>
            <div class="kv"><small>状态与常驻地点</small>${e([snap?.locationName, snap?.status].filter(Boolean).join(' · ') || '—')}</div>
            <div class="kv"><small>核心能力</small>${e(snap?.abilities?.join('、') || '—')}</div>
            <div class="kv"><small>持有关键器物</small>${e(snap?.itemsHeld?.map(i => i.name).join('、') || '—')}</div>
          </div>
          ${snap?.stats?.length ? `<div class="kv-grid">${snap.stats.map(st => `<div><div style="display:flex;justify-content:space-between;font-size:13px"><b>${e(st.label)}</b><span>${e(st.value)} / ${e(st.max)} ${e(st.unit)}</span></div><div class="stat-track"><div class="stat-fill" style="width:${Math.min(100, Math.round((Number(st.value)||0)/Math.max(1,Number(st.max)||100)*100))}%"></div></div></div>`).join('')}</div>` : ''}
          ${ledger.length ? `<div style="display:grid;gap:8px"><small style="color:var(--mute)">分时间段履历与持有变化</small>${ledger.map(rw => `<div class="kv"><b>第 ${rw.fromChapter}${rw.toChapter ? '–' + rw.toChapter : '+'} 章${rw.timeLabel ? ' · ' + e(rw.timeLabel) : ''}</b><div style="font-size:13px;color:var(--mute)">${e([rw.locationName, rw.powerRank, rw.unitChange, rw.status].filter(Boolean).join(' | '))}</div></div>`).join('')}</div>` : ''}
        </div>
      </article>`;
    }).join('')}` : '<p>暂无角色。</p>'}
  </section>

  <section class="panel" id="p-factions">
    <div class="grid">${factions.map(f => `<article class="card item" data-k="${e((f.name + ' ' + (f.role || '') + ' ' + (f.description || '')).toLowerCase())}">
      ${f.portrait ? `<div style="aspect-ratio:16/9;border-radius:10px;overflow:hidden;border:1px solid var(--line)"><img src="${e(f.portrait)}" alt="${e(f.name)}" style="width:100%;height:100%;object-fit:cover"></div>` : ''}
      <div><span class="tag">${e(f.role || '势力组织')}</span><h3 style="font-family:serif;font-size:20px;margin-top:6px">${e(f.name)}</h3></div>
      <p style="font-size:14px;color:var(--mute)">${e(f.description || '')}</p>
    </article>`).join('')}</div>
    ${sys?.tiers?.length ? `<div class="card"><h2 style="font-family:serif">${e(sys.name || '能力与力量体系')}</h2><p style="color:var(--mute)">${e(sys.summary || '')}</p><div class="grid">${sys.tiers.map(t => `<div class="kv"><b>第 ${t.rank} 阶 · ${e(t.name)}</b> <span class="tag">${e(t.unitScale || '')}</span><div style="font-size:13.5px;margin-top:6px">${e(t.abilities || '')}</div><div style="color:var(--mute);font-size:12.5px;margin-top:4px">${e(t.limit || '')}</div></div>`).join('')}</div></div>` : ''}
    ${chars.length >= 2 ? `<div class="card"><h2 style="font-family:serif">人物关系网络</h2>${relSvg}</div>` : ''}
  </section>

  <section class="panel" id="p-map">
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
        <h2 style="font-family:serif">交互式城市舆图</h2>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <button type="button" class="btn" id="sc-ter-btn">势力版图投影</button>
          ${trajData.length ? `<select class="btn" id="sc-traj-sel"><option value="">显示角色行动轨迹…</option>${trajData.map(t => `<option value="${t.id}">${e(t.name)} (${t.pts.length} 站)</option>`).join('')}</select>` : ''}
        </div>
      </div>
      ${locs.length ? mapSvg : '<p>暂无地点。</p>'}
      <div class="kv" id="sc-loc-info" style="display:none"></div>
    </div>
    <div class="grid">${locs.map(l => `<article class="card item" data-k="${e((l.name + ' ' + (l.description || '')).toLowerCase())}"><b style="font-size:17px">${e(l.name)}</b><p style="font-size:14px;color:var(--mute)">${e(l.description || '')}</p></article>`).join('')}</div>
  </section>

  <section class="panel" id="p-lore">
    <div class="grid">${[...items, ...rules].map(x => `<article class="card item" data-k="${e((x.name + ' ' + (x.description || '')).toLowerCase())}"><span class="tag">${e(x.kind === 'item' ? '关键器物' : (x.kind === 'rule' ? '世界法则' : '历史事件'))}</span><b style="font-size:17px">${e(x.name)}</b><p style="font-size:14px;color:var(--mute)">${e(x.description || '')}</p></article>`).join('')}</div>
    ${Array.isArray(timeline) && timeline.length ? `<div class="card"><h2 style="font-family:serif">编年时间轴</h2>${timeline.map(t => `<div class="tl-row"><span class="tag">${e(t.time || '时间待定')}</span><b style="margin-left:8px">${e(t.title)}</b><p style="font-size:14px;color:var(--mute);margin-top:4px">${e(t.description || '')}</p></div>`).join('')}</div>` : ''}
    ${branches.length ? `<div class="card"><h2 style="font-family:serif">平行剧情分支</h2><div class="grid">${branches.map(b => `<div class="kv"><span class="tag gold">第 ${b.forkChapterOrder || 1} 节分岔</span><b style="display:block;margin:6px 0">${e(b.name)}</b><p style="font-size:13.5px;color:var(--mute)">${e(b.premise || '')}</p></div>`).join('')}</div></div>` : ''}
  </section>

  ${writtenChs.length ? `<section class="panel" id="p-read">
    <div class="ch-wrap">
      <div class="ch-nav">
        <div style="display:flex;gap:6px;margin-bottom:6px">
          <button type="button" class="btn" id="sc-font-dn">A-</button>
          <button type="button" class="btn" id="sc-font-up">A+</button>
        </div>
        ${writtenChs.map((c, idx) => `<button type="button" class="ch-nav-btn ${idx === 0 ? 'on' : ''}" data-sc-ch="${idx}">${e(c.title || `第 ${idx + 1} 章`)}</button>`).join('')}
      </div>
      <div>
        ${writtenChs.map((c, idx) => `<article class="ch ${idx === 0 ? 'on' : ''}" id="sc-ch-${idx}">
          <h3>${e(c.title)}</h3>
          ${Array.isArray(c.sceneImages) && c.sceneImages.length ? `<div class="ch-gallery">${c.sceneImages.map(im => `<img src="${e(im.dataUrl)}" alt="${e(im.caption || c.title)}">`).join('')}</div>` : ''}
          ${String(c.content || '').split(/\n+/).filter(Boolean).map(p => `<p>${e(p)}</p>`).join('')}
        </article>`).join('')}
      </div>
    </div>
  </section>` : ''}
</main>
<script>
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('on',x===b));
  document.querySelectorAll('.panel').forEach(p=>p.classList.toggle('on',p.id==='p-'+b.dataset.t));
});
document.getElementById('themeBtn').onclick=()=>document.documentElement.classList.toggle('dark');
document.getElementById('q').oninput=ev=>{
  const q=ev.target.value.trim().toLowerCase();
  document.querySelectorAll('.item').forEach(el=>el.style.display=!q||el.dataset.k.includes(q)?'':'none');
};
document.querySelectorAll('[data-sc-char]').forEach(b=>b.onclick=()=>{
  const id=b.dataset.scChar;
  document.querySelectorAll('[data-sc-char]').forEach(x=>x.classList.toggle('on',x===b));
  document.querySelectorAll('.char-stage').forEach(s=>s.classList.toggle('on',s.id==='sc-stage-'+id));
});
document.querySelectorAll('[data-sc-ref]').forEach(b=>b.onclick=()=>{
  const id=b.dataset.scRef,url=b.dataset.url;
  const p=document.getElementById('sc-poster-'+id);
  if(p)p.innerHTML='<img src="'+url.replace(/"/g,'&quot;')+'" alt="">';
  document.querySelectorAll('[data-sc-ref="'+id+'"]').forEach(x=>x.classList.toggle('on',x===b));
});
const terBtn=document.getElementById('sc-ter-btn'),terLayer=document.getElementById('sc-ter-layer');
if(terBtn&&terLayer)terBtn.onclick=()=>{
  const show=terLayer.style.display==='none';
  terLayer.style.display=show?'inline':'none';
  terBtn.classList.toggle('on',show);
};
const trajData=${JSON.stringify(trajData).replace(/</g, '\\u003c')};
const trajSel=document.getElementById('sc-traj-sel'),trajLayer=document.getElementById('sc-traj-layer');
if(trajSel&&trajLayer)trajSel.onchange=()=>{
  trajLayer.innerHTML='';
  const t=trajData.find(x=>String(x.id)===trajSel.value);
  if(!t||!t.pts.length)return;
  if(t.pts.length>1){
    const pl=document.createElementNS('http://www.w3.org/2000/svg','polyline');
    pl.setAttribute('points',t.pts.map(p=>p.x+','+p.y).join(' '));
    pl.setAttribute('fill','none');pl.setAttribute('stroke','#8ab8e6');pl.setAttribute('stroke-width','3.5');pl.setAttribute('stroke-dasharray','7 4');
    trajLayer.appendChild(pl);
  }
  t.pts.forEach((p,idx)=>{
    const c=document.createElementNS('http://www.w3.org/2000/svg','circle');
    c.setAttribute('cx',p.x);c.setAttribute('cy',p.y);c.setAttribute('r','7');c.setAttribute('fill','#fff');c.setAttribute('stroke','#8ab8e6');c.setAttribute('stroke-width','2.5');
    trajLayer.appendChild(c);
  });
};
const locInfo=document.getElementById('sc-loc-info');
document.querySelectorAll('.sc-pin').forEach(p=>p.onclick=()=>{
  if(!locInfo)return;
  locInfo.style.display='block';
  locInfo.innerHTML='<b>'+p.dataset.locName+'</b>'+(p.dataset.locFac?' <span class="tag">'+p.dataset.locFac+'</span>':'')+'<div style="color:var(--mute);font-size:13.5px;margin-top:4px">'+(p.dataset.locDesc||'暂无地点详情')+'</div>';
});
document.querySelectorAll('[data-sc-ch]').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('[data-sc-ch]').forEach(x=>x.classList.toggle('on',x===b));
  document.querySelectorAll('.ch').forEach(c=>c.classList.toggle('on',c.id==='sc-ch-'+b.dataset.scCh));
});
let rfz=17;
document.getElementById('sc-font-dn')?.addEventListener('click',()=>{rfz=Math.max(14,rfz-1);document.documentElement.style.setProperty('--rfz',rfz+'px');});
document.getElementById('sc-font-up')?.addEventListener('click',()=>{rfz=Math.min(22,rfz+1);document.documentElement.style.setProperty('--rfz',rfz+'px');});
</script></body></html>`;
}

async function exportWorldShowcaseSite(novel = S.novel, entities = S.entities, chapters = S.chapters, outline = S.outline, timeline = S.timeline) {
  const bundled = await _inlineExportBundle(novel, entities, chapters);
  const html = buildWorldShowcaseHTML(bundled.novel, bundled.entities, bundled.chapters, outline, timeline);
  downloadText(html, `${safeName(novel?.title)}-世界展示站.html`, 'text/html');
  toast('已导出独立交互式世界观展示站 (HTML)', 'ok');
  return html;
}

async function exportCharacterSheetFile(characterEntity, novel = S.novel, entities = S.entities) {
  const bundled = await _inlineExportBundle(novel, [characterEntity, ...(Array.isArray(entities) ? entities : [])], []);
  const target = bundled.entities[0] || characterEntity;
  const html = buildCharacterSheetHTML(target, bundled.novel, bundled.entities.slice(1));
  downloadText(html, `${safeName(characterEntity?.name)}-角色图鉴.html`, 'text/html');
  toast(`已导出「${characterEntity.name}」独立角色图鉴页 (HTML)`, 'ok');
  return html;
}
