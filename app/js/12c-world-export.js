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

/* ---------- 4. 独立单文件 HTML 角色图鉴页 (buildCharacterSheetHTML) ---------- */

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

/* ---------- 5. 独立单文件交互式 HTML 世界展示站 (buildWorldShowcaseHTML) ---------- */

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
  const writtenChs = (Array.isArray(chapters) ? chapters : []).filter(c => String(c.content || '').trim());

  // 生成可交互内置 SVG 舆图
  const mw = 860, mh = 500;
  const mapNodes = locs.map((l, i) => {
    const a = i * Math.PI * (3 - Math.sqrt(5)), r = Math.min(mw, mh) * 0.34 * Math.sqrt((i + 0.6) / Math.max(1, locs.length));
    return { l, x: l.mapPos?.x || (mw / 2 + Math.cos(a) * r), y: l.mapPos?.y || (mh / 2 + Math.sin(a) * r) };
  });
  let mapSvg = `<svg viewBox="0 0 ${mw} ${mh}" style="width:100%;height:auto;border-radius:12px;border:1px solid var(--line);background:var(--mapbg)">`;
  (wmap.routes || []).forEach(rt => {
    const a = mapNodes.find(n => n.l.id === rt.fromLocationId), b = mapNodes.find(n => n.l.id === rt.toLocationId);
    if (a && b) {
      mapSvg += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="var(--gold)" stroke-width="2" stroke-dasharray="6 4"/>`;
      if (rt.label || rt.travelTime) {
        mapSvg += `<text x="${((a.x + b.x) / 2).toFixed(0)}" y="${((a.y + b.y) / 2 - 6).toFixed(0)}" text-anchor="middle" font-size="11" fill="var(--ink)">${e([rt.label, rt.travelTime].filter(Boolean).join(' · '))}</text>`;
      }
    }
  });
  mapNodes.forEach(n => {
    mapSvg += `<g transform="translate(${n.x.toFixed(0)},${n.y.toFixed(0)})"><circle r="13" fill="var(--accent)"/><text y="28" text-anchor="middle" font-size="13" font-weight="600" fill="var(--ink)">${e(n.l.name)}</text></g>`;
  });
  mapSvg += `</svg>`;

  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(novel?.title || 'Inkstone')} · 交互式世界观设定集</title>
<style>
:root{--bg:#f6f3ec;--card:#fff;--ink:#1f1e1c;--mute:#6e6961;--line:#e4dfd5;--accent:#345b87;--gold:#9a7432;--mapbg:#faf7f0}
:root.dark{--bg:#151413;--card:#1e1d1a;--ink:#e4dfd6;--mute:#989186;--line:#2e2c28;--accent:#7ca4d4;--gold:#cfa357;--mapbg:#23201b}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:"PingFang SC","Microsoft YaHei UI",sans-serif;background:var(--bg);color:var(--ink);line-height:1.75}
header{border-bottom:1px solid var(--line);background:var(--card);padding:34px 24px}
.wrap{max-width:1120px;margin:0 auto}
.hero{display:grid;grid-template-columns:${(typeof novel?.coverImage === 'string' ? novel.coverImage : novel?.coverImage?.dataUrl) ? '180px ' : ''}minmax(0,1fr);gap:28px;align-items:end}
.cover{width:180px;aspect-ratio:2/3;border-radius:12px;overflow:hidden;border:1px solid var(--line)}.cover img{width:100%;height:100%;object-fit:cover}
h1{font-family:serif;font-size:38px;font-weight:500;margin:8px 0}
.nav{display:flex;gap:10px;flex-wrap:wrap;margin-top:24px;align-items:center}
.tab,.btn{padding:8px 16px;border-radius:999px;border:1px solid var(--line);background:var(--bg);color:var(--ink);cursor:pointer;font-size:14px}
.tab.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.search{margin-left:auto;padding:8px 14px;border-radius:999px;border:1px solid var(--line);background:var(--bg);color:var(--ink);min-width:220px}
main{padding:32px 24px 80px}.panel{display:none;gap:20px}.panel.on{display:grid}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:18px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px;display:grid;gap:10px}
.avatar{width:64px;height:64px;border-radius:50%;overflow:hidden;border:1px solid var(--line);background:var(--bg);display:grid;place-items:center;font-family:serif;font-size:24px}
.avatar img{width:100%;height:100%;object-fit:cover}
.tag{display:inline-block;padding:2px 9px;border-radius:999px;font-size:12px;border:1px solid var(--line);color:var(--accent)}
.ch{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:26px}.ch h3{font-family:serif;font-size:22px;margin-bottom:12px}
.ch p{text-indent:2em;margin:10px 0;font-size:16.5px;line-height:1.95}
@media(max-width:700px){.hero{grid-template-columns:1fr}.search{margin-left:0;width:100%}}
</style></head><body>
<header><div class="wrap">
  <div class="hero">
    ${(typeof novel?.coverImage === 'string' ? novel.coverImage : novel?.coverImage?.dataUrl) ? `<div class="cover"><img src="${e(typeof novel.coverImage === 'string' ? novel.coverImage : novel.coverImage.dataUrl)}" alt="${e(novel.title)}"></div>` : ''}
    <div>
      <span class="tag">${e(novel?.genre || '原创世界观')}</span>
      <h1>${e(novel?.title || '未命名世界')}</h1>
      <p style="color:var(--mute);max-width:720px">${e(novel?.description || '')}</p>
    </div>
  </div>
  <div class="nav">
    <button class="tab on" data-t="chars">角色图鉴 (${chars.length})</button>
    <button class="tab" data-t="factions">势力与能力 (${factions.length + (sys?.tiers?.length || 0)})</button>
    <button class="tab" data-t="map">世界舆图 (${locs.length})</button>
    <button class="tab" data-t="lore">器物法则 (${items.length + rules.length})</button>
    ${writtenChs.length ? `<button class="tab" data-t="read">正文试读 (${writtenChs.length})</button>` : ''}
    <input class="search" id="q" placeholder="搜索角色、地点、势力、道具…">
    <button class="btn" id="themeBtn">日 / 夜</button>
  </div>
</div></header>
<main class="wrap">
  <section class="panel on" id="p-chars"><div class="grid">
    ${chars.map(c => `<article class="card item" data-k="${e((c.name + ' ' + (c.role || '') + ' ' + (c.description || '')).toLowerCase())}">
      <div style="display:flex;gap:12px;align-items:center">
        <div class="avatar">${c.portrait ? `<img src="${e(c.portrait)}" alt="${e(c.name)}">` : e(String(c.name || '?')[0])}</div>
        <div><b style="font-size:18px;font-family:serif">${e(c.name)}</b><div style="font-size:13px;color:var(--mute)">${e([c.role, c.powerRank].filter(Boolean).join(' · '))}</div></div>
      </div>
      ${c.appearance ? `<div style="font-size:13.5px;color:var(--gold)">形象：${e(c.appearance)}</div>` : ''}
      <p style="font-size:14.5px;color:var(--mute)">${e(c.description || '')}</p>
    </article>`).join('') || '<p>暂无角色。</p>'}
  </div></section>
  <section class="panel" id="p-factions">
    ${sys?.tiers?.length ? `<div class="card"><h2 style="font-family:serif">${e(sys.name || '能力与力量体系')}</h2><p style="color:var(--mute)">${e(sys.summary || '')}</p>${sys.tiers.map(t => `<div style="padding:8px 0;border-top:1px solid var(--line)"><b>第 ${t.rank} 阶 · ${e(t.name)}</b> <span class="tag">${e(t.unitScale || '')}</span><div style="color:var(--mute);font-size:14px">${e(t.abilities || '')}</div></div>`).join('')}</div>` : ''}
    <div class="grid">${factions.map(f => `<article class="card item" data-k="${e((f.name + ' ' + (f.description || '')).toLowerCase())}"><b style="font-size:18px;font-family:serif">${e(f.name)}</b><p style="color:var(--mute)">${e(f.description || '')}</p></article>`).join('')}</div>
  </section>
  <section class="panel" id="p-map">
    <div class="card"><h2 style="font-family:serif">世界舆图</h2>${locs.length ? mapSvg : '<p>暂无地点。</p>'}</div>
    <div class="grid">${locs.map(l => `<article class="card item" data-k="${e((l.name + ' ' + (l.description || '')).toLowerCase())}"><b style="font-size:17px">${e(l.name)}</b><p style="color:var(--mute)">${e(l.description || '')}</p></article>`).join('')}</div>
  </section>
  <section class="panel" id="p-lore"><div class="grid">
    ${[...items, ...rules].map(x => `<article class="card item" data-k="${e((x.name + ' ' + (x.description || '')).toLowerCase())}"><span class="tag">${e(x.kind)}</span><b style="font-size:17px">${e(x.name)}</b><p style="color:var(--mute)">${e(x.description || '')}</p></article>`).join('') || '<p>暂无条目。</p>'}
  </div></section>
  ${writtenChs.length ? `<section class="panel" id="p-read">${writtenChs.slice(0, 10).map(c => `<article class="ch"><h3>${e(c.title)}</h3>${String(c.content || '').split(/\n+/).filter(Boolean).map(p => `<p>${e(p)}</p>`).join('')}</article>`).join('')}</section>` : ''}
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
</script></body></html>`;
}

function exportWorldShowcaseSite(novel = S.novel, entities = S.entities, chapters = S.chapters, outline = S.outline, timeline = S.timeline) {
  const html = buildWorldShowcaseHTML(novel, entities, chapters, outline, timeline);
  downloadText(html, `${safeName(novel?.title)}-世界展示站.html`, 'text/html');
  toast('已导出独立交互式世界观展示站 (HTML)', 'ok');
  return html;
}

function exportCharacterSheetFile(characterEntity, novel = S.novel, entities = S.entities) {
  const html = buildCharacterSheetHTML(characterEntity, novel, entities);
  downloadText(html, `${safeName(characterEntity?.name)}-角色图鉴.html`, 'text/html');
  toast(`已导出「${characterEntity.name}」独立角色图鉴页 (HTML)`, 'ok');
  return html;
}
