/* ============================================================
   02j — 世界状态台账、能力体系与一致性核验引擎（纯逻辑，零 DOM 依赖）
   1. 特殊设定与能力体系表（worldSystem：阶位、数值单位换算、能力关系图）
   2. 世界地图连接与主题（worldMap：路线、风格、插画底图）
   3. 角色按时间段/章节区间的状态、数值、能力与持有物解析（resolveCharacterSnapshotAtChapter）
   4. 物品所属关系与流转时间轴（resolveItemOwnershipTimeline）
   5. 生成第 N 章时的世界/人物精准背景注入（buildChapterStateSnapshotText）
   6. 审校一致性检查（auditWorldLedgerConsistency）
   ============================================================ */

const WORLD_LEDGER_DEFAULT_DIMS = ['战力', '精神', '敏捷', '体魄', '资源'];

function normalizeWorldSystem(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const tiers = (Array.isArray(src.tiers) ? src.tiers : [])
    .filter(t => t && typeof t === 'object' && String(t.name || '').trim())
    .map((t, idx) => ({
      id: String(t.id || ('tier_' + (idx + 1))),
      rank: Number.isFinite(Number(t.rank)) ? Number(t.rank) : (idx + 1),
      name: String(t.name || '').trim(),
      unitScale: String(t.unitScale || '').trim(),
      abilities: String(t.abilities || '').trim(),
      limit: String(t.limit || '').trim(),
      color: String(t.color || 'jade').trim()
    }))
    .sort((a, b) => a.rank - b.rank);
  const relations = (Array.isArray(src.relations) ? src.relations : [])
    .filter(r => r && typeof r === 'object' && String(r.fromLabel || '').trim() && String(r.toLabel || '').trim())
    .map((r, idx) => ({
      id: String(r.id || ('rel_' + (idx + 1))),
      fromLabel: String(r.fromLabel || '').trim(),
      toLabel: String(r.toLabel || '').trim(),
      label: String(r.label || '关联').trim(),
      kind: ['upgrade', 'counter', 'cost', 'derive', 'link'].includes(r.kind) ? r.kind : 'link'
    }));
  return {
    name: String(src.name || '').trim(),
    summary: String(src.summary || '').trim(),
    statDimensions: Array.isArray(src.statDimensions) && src.statDimensions.length
      ? src.statDimensions.map(s => String(s || '').trim()).filter(Boolean).slice(0, 8)
      : [...WORLD_LEDGER_DEFAULT_DIMS],
    tiers,
    relations
  };
}

function normalizeWorldMap(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const style = ['parchment', 'tactical', 'starlight', 'illustrated'].includes(src.style) ? src.style : 'parchment';
  const routes = (Array.isArray(src.routes) ? src.routes : [])
    .filter(r => r && typeof r === 'object' && r.fromLocationId && r.toLocationId && Number(r.fromLocationId) !== Number(r.toLocationId))
    .map((r, idx) => ({
      id: String(r.id || ('rt_' + (idx + 1))),
      fromLocationId: Number(r.fromLocationId),
      toLocationId: Number(r.toLocationId),
      label: String(r.label || '').trim(),
      travelTime: String(r.travelTime || '').trim()
    }));
  return {
    style,
    routes,
    backdropImage: String(src.backdropImage || '')
  };
}

function normalizeStatsList(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(s => s && typeof s === 'object' && String(s.label || '').trim())
    .map(s => ({
      label: String(s.label || '').trim().slice(0, 40),
      value: s.value === '' || s.value == null ? 0 : (Number.isFinite(Number(s.value)) ? Number(s.value) : String(s.value).trim()),
      max: Number.isFinite(Number(s.max)) && Number(s.max) > 0 ? Number(s.max) : 100,
      unit: String(s.unit || '').trim().slice(0, 24)
    }));
}

function normalizeLedgerItems(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(x => x && (typeof x === 'string' ? x.trim() : String(x.name || x.itemName || '').trim()))
    .map(x => {
      if (typeof x === 'string') return { itemEntityId: null, name: x.trim(), action: '持有' };
      return {
        itemEntityId: x.itemEntityId != null && Number.isFinite(Number(x.itemEntityId)) ? Number(x.itemEntityId) : null,
        name: String(x.name || x.itemName || '').trim(),
        action: ['获得', '持有', '转出', '消耗', '损毁'].includes(x.action) ? x.action : '持有'
      };
    });
}

function normalizeTimelineLedger(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(row => row && typeof row === 'object')
    .map((row, idx) => {
      const fromChapter = Math.max(1, parseInt(row.fromChapter, 10) || 1);
      const toRaw = row.toChapter === '' || row.toChapter == null ? null : parseInt(row.toChapter, 10);
      const toChapter = toRaw != null && Number.isFinite(toRaw) ? toRaw : null;
      return {
        id: String(row.id || ('lg_' + (idx + 1))),
        fromChapter,
        toChapter,
        timeLabel: String(row.timeLabel || '').trim(),
        locationId: row.locationId != null && Number.isFinite(Number(row.locationId)) ? Number(row.locationId) : null,
        locationName: String(row.locationName || '').trim(),
        status: String(row.status || '').trim(),
        powerRank: String(row.powerRank || '').trim(),
        unitChange: String(row.unitChange || '').trim(),
        stats: normalizeStatsList(row.stats),
        abilities: (Array.isArray(row.abilities) ? row.abilities : String(row.abilities || '').split(/[、,，\n]+/))
          .map(s => String(s || '').trim()).filter(Boolean),
        items: normalizeLedgerItems(row.items),
        note: String(row.note || '').trim()
      };
    })
    .sort((a, b) => a.fromChapter - b.fromChapter || ((a.toChapter ?? 999999) - (b.toChapter ?? 999999)));
}

function normalizeOwnershipHistory(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(row => row && typeof row === 'object')
    .map((row, idx) => {
      const fromChapter = Math.max(1, parseInt(row.fromChapter, 10) || 1);
      const toRaw = row.toChapter === '' || row.toChapter == null ? null : parseInt(row.toChapter, 10);
      return {
        id: String(row.id || ('own_' + (idx + 1))),
        fromChapter,
        toChapter: toRaw != null && Number.isFinite(toRaw) ? toRaw : null,
        timeLabel: String(row.timeLabel || '').trim(),
        holderEntityId: row.holderEntityId != null && Number.isFinite(Number(row.holderEntityId)) ? Number(row.holderEntityId) : null,
        holderName: String(row.holderName || '').trim(),
        action: ['获得', '持有', '转交', '消耗', '损毁'].includes(row.action) ? row.action : '持有',
        note: String(row.note || '').trim()
      };
    })
    .sort((a, b) => a.fromChapter - b.fromChapter);
}

function _spanMatchesChapter(fromChapter, toChapter, chNum) {
  if (chNum == null || !Number.isFinite(Number(chNum))) return true;
  const n = Number(chNum);
  return fromChapter <= n && (toChapter == null || n <= toChapter);
}

function _formatSpanLabel(fromCh, toCh, timeLabel) {
  const range = toCh == null ? `第 ${fromCh} 章起` : (fromCh === toCh ? `第 ${fromCh} 章` : `第 ${fromCh}–${toCh} 章`);
  return timeLabel ? `${range}（${timeLabel}）` : range;
}

/**
 * 解析某角色在指定章节时的精确状态（外貌、位置、状态、数值、境界与单位变化、能力、持有物）
 * chapterNum 为 null/undefined 时返回最新综合状态。
 */
function resolveCharacterSnapshotAtChapter(entity, chapterNum = null, allEntities = []) {
  if (!entity || typeof entity !== 'object') return null;
  const confirmedList = Array.isArray(allEntities) ? allEntities : [];
  const entityById = new Map(confirmedList.map(e => [e.id, e]));
  const ledger = normalizeTimelineLedger(entity.timelineLedger);

  const statsMap = new Map();
  for (const s of normalizeStatsList(entity.baseStats)) statsMap.set(s.label, { ...s });
  const abilitiesSet = new Set(
    (Array.isArray(entity.abilities) ? entity.abilities : String(entity.abilities || '').split(/[、,，\n]+/))
      .map(s => String(s || '').trim()).filter(Boolean)
  );

  let status = String(entity.currentStatus || '').trim();
  let locationId = entity.locationId != null ? Number(entity.locationId) : null;
  let locationName = (locationId && entityById.get(locationId)?.name) || '';
  let powerRank = String(entity.powerRank || entity.attributes?.realm || '').trim();
  let unitChange = '';
  const notes = [];
  const itemLedger = new Map(); // key -> { itemEntityId, name, action, spanLabel }

  const activeSpans = [];
  for (const row of ledger) {
    const ch = chapterNum == null ? null : Number(chapterNum);
    const started = ch == null || row.fromChapter <= ch;
    const inRange = _spanMatchesChapter(row.fromChapter, row.toChapter, ch);

    if (started) {
      // 物品获得/消耗从起始章起累计生效，除非明确限定了结束章且已过结束章且未永久持有
      for (const it of row.items) {
        const key = it.itemEntityId != null ? `id:${it.itemEntityId}` : `name:${it.name}`;
        const resolvedName = (it.itemEntityId && entityById.get(it.itemEntityId)?.name) || it.name;
        if (it.action === '转出' || it.action === '消耗' || it.action === '损毁') {
          itemLedger.delete(key);
        } else if (inRange || row.toChapter == null) {
          itemLedger.set(key, { itemEntityId: it.itemEntityId, name: resolvedName, action: it.action, spanLabel: _formatSpanLabel(row.fromChapter, row.toChapter, row.timeLabel) });
        } else if (row.toChapter != null && ch > row.toChapter) {
          itemLedger.delete(key);
        }
      }
    }

    if (inRange) {
      activeSpans.push(row);
      if (row.status) status = row.status;
      if (row.locationId != null) {
        locationId = row.locationId;
        locationName = entityById.get(row.locationId)?.name || row.locationName || locationName;
      } else if (row.locationName) {
        locationName = row.locationName;
      }
      if (row.powerRank) powerRank = row.powerRank;
      if (row.unitChange) unitChange = row.unitChange;
      for (const s of row.stats) statsMap.set(s.label, { ...s });
      for (const ab of row.abilities) abilitiesSet.add(ab);
      if (row.note) notes.push(`${_formatSpanLabel(row.fromChapter, row.toChapter, row.timeLabel)}：${row.note}`);
    }
  }

  // 双向合并：检查物品实体的 ownershipHistory 是否在本章指向该角色
  for (const item of confirmedList) {
    if (item.kind !== 'item') continue;
    const own = normalizeOwnershipHistory(item.ownershipHistory);
    let heldSpan = null;
    for (const span of own) {
      const matchHolder = (span.holderEntityId != null && span.holderEntityId === entity.id) || (span.holderName && span.holderName === entity.name);
      if (!matchHolder) continue;
      if (_spanMatchesChapter(span.fromChapter, span.toChapter, chapterNum) && !['转交', '消耗', '损毁'].includes(span.action)) {
        heldSpan = span;
      } else if (chapterNum != null && span.fromChapter <= Number(chapterNum) && ['转交', '消耗', '损毁'].includes(span.action)) {
        heldSpan = null;
      }
    }
    if (heldSpan) {
      const key = `id:${item.id}`;
      if (!itemLedger.has(key)) {
        itemLedger.set(key, {
          itemEntityId: item.id,
          name: item.name,
          action: heldSpan.action,
          spanLabel: _formatSpanLabel(heldSpan.fromChapter, heldSpan.toChapter, heldSpan.timeLabel)
        });
      }
    }
  }

  return {
    entityId: entity.id,
    chapterNum: chapterNum == null ? null : Number(chapterNum),
    name: entity.name || '',
    role: String(entity.role || '').trim(),
    appearance: String(entity.appearance || '').trim(),
    description: String(entity.description || '').trim(),
    portrait: String(entity.portrait || ''),
    status,
    locationId,
    locationName,
    powerRank,
    unitChange,
    stats: [...statsMap.values()],
    abilities: [...abilitiesSet],
    itemsHeld: [...itemLedger.values()],
    activeSpans,
    notes
  };
}

/**
 * 解析某物品在不同章节区间的归属与流转链，并检测唯一物品冲突。
 */
function resolveItemOwnershipTimeline(itemEntity, allEntities = []) {
  if (!itemEntity || typeof itemEntity !== 'object') return null;
  const list = Array.isArray(allEntities) ? allEntities : [];
  const entityById = new Map(list.map(e => [e.id, e]));
  const rawSpans = [];

  for (const row of normalizeOwnershipHistory(itemEntity.ownershipHistory)) {
    const holder = row.holderEntityId ? entityById.get(row.holderEntityId) : null;
    rawSpans.push({
      ...row,
      holderEntityId: holder?.id ?? row.holderEntityId ?? null,
      holderName: holder?.name || row.holderName || '未知归属',
      source: 'item'
    });
  }

  for (const ch of list) {
    if (ch.kind !== 'character') continue;
    for (const row of normalizeTimelineLedger(ch.timelineLedger)) {
      for (const it of row.items) {
        const matches = (it.itemEntityId != null && it.itemEntityId === itemEntity.id) || (it.name && it.name === itemEntity.name);
        if (!matches) continue;
        const alreadyCovered = rawSpans.some(s =>
          (s.holderEntityId === ch.id || s.holderName === ch.name) &&
          s.fromChapter === row.fromChapter &&
          s.toChapter === row.toChapter &&
          s.action === it.action
        );
        if (!alreadyCovered) {
          rawSpans.push({
            id: `char_${ch.id}_${row.id}`,
            fromChapter: row.fromChapter,
            toChapter: row.toChapter,
            timeLabel: row.timeLabel,
            holderEntityId: ch.id,
            holderName: ch.name,
            action: it.action,
            note: row.note,
            source: 'character'
          });
        }
      }
    }
  }

  rawSpans.sort((a, b) => a.fromChapter - b.fromChapter || ((a.toChapter ?? 999999) - (b.toChapter ?? 999999)));

  const isUnique = itemEntity.itemMeta?.unique !== false;
  const conflicts = [];
  if (isUnique) {
    const holdingSpans = rawSpans.filter(s => !['转出', '转交', '消耗', '损毁'].includes(s.action));
    for (let i = 0; i < holdingSpans.length; i++) {
      for (let j = i + 1; j < holdingSpans.length; j++) {
        const a = holdingSpans[i], b = holdingSpans[j];
        const sameHolder = (a.holderEntityId && b.holderEntityId && a.holderEntityId === b.holderEntityId) || a.holderName === b.holderName;
        if (sameHolder) continue;
        const aEnd = a.toChapter == null ? Number.POSITIVE_INFINITY : a.toChapter;
        const bEnd = b.toChapter == null ? Number.POSITIVE_INFINITY : b.toChapter;
        if (Math.max(a.fromChapter, b.fromChapter) <= Math.min(aEnd, bEnd)) {
          conflicts.push({
            a, b,
            message: `唯一物品「${itemEntity.name}」在第 ${Math.max(a.fromChapter, b.fromChapter)} 章附近同时归属于「${a.holderName}」与「${b.holderName}」。`
          });
        }
      }
    }
  }

  const currentHolder = chNum => {
    const active = rawSpans.filter(s => _spanMatchesChapter(s.fromChapter, s.toChapter, chNum) && !['转出', '转交', '消耗', '损毁'].includes(s.action));
    return active.length ? active[active.length - 1] : null;
  };

  return { item: itemEntity, spans: rawSpans, conflicts, currentHolder };
}

/**
 * 构建第 N 章的精确世界观与人物台账快照，用于 AI 生成与审校校验。
 */
function buildChapterStateSnapshotText(novel, chapterNum, chapter, allEntities = [], allChapters = []) {
  if (!novel || !Array.isArray(allEntities)) return '';
  const confirmed = allEntities.filter(e => typeof isUnconfirmedEntity !== 'function' || !isUnconfirmedEntity(e));
  const entityById = new Map(confirmed.map(e => [e.id, e]));
  const sys = normalizeWorldSystem(novel.worldSystem);
  const wmap = normalizeWorldMap(novel.worldMap);
  const chNum = Number(chapterNum) || Number(chapter?.orderNum) || Math.max(1, (allChapters?.length || 0));

  const lines = [];

  if (chapter?.locationId && entityById.has(Number(chapter.locationId))) {
    const loc = entityById.get(Number(chapter.locationId));
    const faction = loc.factionId && entityById.has(Number(loc.factionId)) ? entityById.get(Number(loc.factionId)) : null;
    const routes = wmap.routes
      .filter(r => r.fromLocationId === loc.id || r.toLocationId === loc.id)
      .map(r => {
        const peerId = r.fromLocationId === loc.id ? r.toLocationId : r.fromLocationId;
        const peer = entityById.get(peerId);
        return peer ? `${peer.name}${r.travelTime ? `(${r.travelTime})` : ''}` : '';
      })
      .filter(Boolean);
    lines.push(`- 本章发生地点：${loc.name}${faction ? `（所属势力：${faction.name}）` : ''}${loc.description ? ` — ${loc.description.slice(0, 120)}` : ''}${routes.length ? `（连通：${routes.join('、')}）` : ''}`);
  }

  if (sys.tiers.length) {
    const tierStr = sys.tiers.slice(0, 12).map(t => `${t.rank}.${t.name}${t.unitScale ? `[${t.unitScale}]` : ''}`).join(' → ');
    lines.push(`- 力量与能力体系${sys.name ? `（${sys.name}）` : ''}：${tierStr}`);
  }

  const chars = confirmed.filter(e => e.kind === 'character');
  const charLines = [];
  for (const ch of chars.slice(0, 14)) {
    const snap = resolveCharacterSnapshotAtChapter(ch, chNum, confirmed);
    if (!snap) continue;
    const hasRich = snap.appearance || snap.status || snap.locationName || snap.powerRank || snap.unitChange || snap.stats.length || snap.abilities.length || snap.itemsHeld.length;
    if (!hasRich) continue;
    const bits = [];
    if (snap.role) bits.push(`定位:${snap.role}`);
    if (snap.appearance) bits.push(`形象:${snap.appearance.slice(0, 80)}`);
    if (snap.locationName) bits.push(`位置:${snap.locationName}`);
    if (snap.status) bits.push(`状态:${snap.status}`);
    if (snap.powerRank) bits.push(`阶位:${snap.powerRank}${snap.unitChange ? `(${snap.unitChange})` : ''}`);
    if (snap.stats.length) bits.push(`数值:${snap.stats.slice(0, 5).map(s => `${s.label}=${s.value}${s.unit || ''}`).join('/')}`);
    if (snap.abilities.length) bits.push(`能力:${snap.abilities.slice(0, 5).join('、')}`);
    if (snap.itemsHeld.length) bits.push(`持有物:${snap.itemsHeld.slice(0, 5).map(it => it.name).join('、')}`);
    charLines.push(`  · ${snap.name}：${bits.join('；')}`);
  }
  if (charLines.length) lines.push(`- 人物在第 ${chNum} 章状态：\n${charLines.join('\n')}`);

  const itemLines = [];
  for (const item of confirmed.filter(e => e.kind === 'item').slice(0, 10)) {
    const tl = resolveItemOwnershipTimeline(item, confirmed);
    const holder = tl?.currentHolder(chNum);
    if (holder) itemLines.push(`  · ${item.name} → 当前归属：${holder.holderName}（${_formatSpanLabel(holder.fromChapter, holder.toChapter, holder.timeLabel)}）`);
  }
  if (itemLines.length) lines.push(`- 关键物品第 ${chNum} 章归属：\n${itemLines.join('\n')}`);

  if (!lines.length) return '';
  return `【第 ${chNum} 章 · 世界地图与人物台账校验快照（严禁违背以下设定、外貌、持有物与位置）】\n${lines.join('\n')}`.slice(0, 3400);
}

/**
 * 一致性核验：检查唯一物品冲突、章节区间非法、地图悬空地点引用、未绑定地点的章节等
 */
function auditWorldLedgerConsistency(novel, allEntities = [], allChapters = []) {
  const issues = [];
  const list = Array.isArray(allEntities) ? allEntities : [];
  const confirmed = list.filter(e => typeof isUnconfirmedEntity !== 'function' || !isUnconfirmedEntity(e));
  const byId = new Map(confirmed.map(e => [e.id, e]));
  const locs = confirmed.filter(e => e.kind === 'location');
  const sys = normalizeWorldSystem(novel?.worldSystem);
  const tierNames = new Set(sys.tiers.map(t => t.name));

  for (const item of confirmed.filter(e => e.kind === 'item')) {
    const tl = resolveItemOwnershipTimeline(item, confirmed);
    if (tl?.conflicts?.length) {
      for (const c of tl.conflicts) {
        issues.push({ level: 'err', category: 'item', entityId: item.id, title: `物品归属冲突 · ${item.name}`, desc: c.message });
      }
    }
  }

  for (const ch of confirmed.filter(e => e.kind === 'character')) {
    if (ch.locationId && !byId.has(Number(ch.locationId))) {
      issues.push({ level: 'warn', category: 'map', entityId: ch.id, title: `角色位置指向已删除地点 · ${ch.name}`, desc: '该角色默认所在地图地点已不存在，请重新绑定。' });
    }
    for (const row of normalizeTimelineLedger(ch.timelineLedger)) {
      if (row.toChapter != null && row.fromChapter > row.toChapter) {
        issues.push({ level: 'err', category: 'character', entityId: ch.id, title: `角色时间段顺序异常 · ${ch.name}`, desc: `起始章（第 ${row.fromChapter} 章）大于结束章（第 ${row.toChapter} 章）。` });
      }
      if (row.powerRank && tierNames.size && !tierNames.has(row.powerRank)) {
        issues.push({ level: 'info', category: 'system', entityId: ch.id, title: `阶位名称未收录于能力表 · ${ch.name}`, desc: `「${row.powerRank}」尚未列入能力体系对照表，建议核对名称或补充进能力表。` });
      }
    }
  }

  if (locs.length && Array.isArray(allChapters) && allChapters.length) {
    const unbound = allChapters.filter(c => !c.locationId || !byId.has(Number(c.locationId)));
    if (unbound.length) {
      issues.push({
        level: 'info',
        category: 'map',
        title: `${unbound.length} 个章节尚未绑定发生地点`,
        desc: `地图已有 ${locs.length} 处地点；为章节绑定地点可提升生成与审校的地理空间准确性。`
      });
    }
  }

  return issues;
}

/* ============================================================
   7. 视觉风格圣经、平行剧情分支、人物轨迹、势力分布与双向关联解析
   ============================================================ */

function normalizeVisualStyle(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    artStyle: String(s.artStyle || '').trim(),
    colorMood: String(s.colorMood || '').trim(),
    lighting: String(s.lighting || '').trim(),
    eraMotif: String(s.eraMotif || '').trim(),
    negativeRules: String(s.negativeRules || '').trim()
  };
}

function visualStylePromptPrefix(novel) {
  const vs = normalizeVisualStyle(novel?.visualStyle);
  const parts = [vs.artStyle, vs.colorMood, vs.lighting, vs.eraMotif].filter(Boolean);
  const neg = vs.negativeRules ? `（避开：${vs.negativeRules}）` : '';
  return parts.length ? `全书统一视觉风格：${parts.join('，')}${neg}` : '';
}

function normalizePlotBranches(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(b => b && typeof b === 'object' && String(b.name || '').trim())
    .map((b, idx) => ({
      id: String(b.id || ('br_' + (idx + 1))),
      name: String(b.name || '').trim(),
      parentNodeId: b.parentNodeId != null ? Number(b.parentNodeId) : null,
      forkChapterOrder: Math.max(1, parseInt(b.forkChapterOrder, 10) || 1),
      premise: String(b.premise || '').trim(),
      status: ['exploring', 'merged', 'archived'].includes(b.status) ? b.status : 'exploring',
      nodes: (Array.isArray(b.nodes) ? b.nodes : [])
        .filter(n => n && typeof n === 'object' && String(n.title || '').trim())
        .map((n, ni) => ({
          id: String(n.id || ('bn_' + (ni + 1))),
          title: String(n.title || '').trim(),
          summary: String(n.summary || '').trim(),
          locationId: n.locationId != null && Number.isFinite(Number(n.locationId)) ? Number(n.locationId) : null
        })),
      createdAt: Number(b.createdAt) || Date.now()
    }));
}

/**
 * 从角色默认地点 + timelineLedger 计算地图上的有序行动轨迹点
 */
function resolveCharacterTrajectory(characterEntity, allEntities = []) {
  if (!characterEntity || typeof characterEntity !== 'object') return [];
  const confirmed = Array.isArray(allEntities) ? allEntities : [];
  const locById = new Map(confirmed.filter(e => e.kind === 'location').map(l => [l.id, l]));
  const points = [];
  const pushPoint = (locId, spanLabel, fromChapter, toChapter, status) => {
    const loc = locId ? locById.get(Number(locId)) : null;
    if (!loc) return;
    const prev = points[points.length - 1];
    if (prev && prev.locationId === loc.id && prev.fromChapter === fromChapter) return;
    points.push({
      step: points.length + 1,
      locationId: loc.id,
      locationName: loc.name,
      spanLabel,
      fromChapter: fromChapter || 1,
      toChapter: toChapter ?? null,
      status: String(status || '').trim(),
      mapPos: loc.mapPos && Number.isFinite(loc.mapPos.x) ? { ...loc.mapPos } : null
    });
  };
  if (characterEntity.locationId) {
    pushPoint(characterEntity.locationId, '初始所在', 1, null, characterEntity.currentStatus || '');
  }
  for (const row of normalizeTimelineLedger(characterEntity.timelineLedger)) {
    if (row.locationId) {
      const lbl = row.toChapter == null ? `第 ${row.fromChapter} 章起` : `第 ${row.fromChapter}–${row.toChapter} 章`;
      pushPoint(row.locationId, lbl, row.fromChapter, row.toChapter, row.status);
    }
  }
  return points;
}

/**
 * 解析作品势力分布：每支势力下辖角色、控制地点、关联章节与外交连线
 */
function resolveFactionDistribution(allEntities = [], allChapters = []) {
  const list = Array.isArray(allEntities) ? allEntities : [];
  const confirmed = list.filter(e => typeof isUnconfirmedEntity !== 'function' || !isUnconfirmedEntity(e));
  const factions = confirmed.filter(e => e.kind === 'faction');
  const byId = new Map(confirmed.map(e => [e.id, e]));
  const chs = Array.isArray(allChapters) ? allChapters : [];

  const groups = factions.map(f => {
    const members = confirmed.filter(e => e.kind === 'character' && Number(e.factionId) === f.id);
    const locations = confirmed.filter(e => e.kind === 'location' && Number(e.factionId) === f.id);
    const items = confirmed.filter(e => e.kind === 'item' && Number(e.factionId) === f.id);
    const locIds = new Set(locations.map(l => l.id));
    const chapters = chs.filter(c => c.locationId && locIds.has(Number(c.locationId)));
    return { faction: f, members, locations, items, chapters };
  });

  const diplomacy = [];
  for (const f of factions) {
    const rawRels = [
      ...(Array.isArray(f.diplomacy) ? f.diplomacy : []),
      ...(Array.isArray(f.relationships) ? f.relationships : [])
    ];
    for (const rel of rawRels) {
      const target = byId.get(Number(rel.targetEntityId ?? rel.entityId));
      if (!target || target.id === f.id || target.kind !== 'faction') continue;
      diplomacy.push({
        from: f,
        to: target,
        stance: String(rel.stance || rel.relation || '中立').trim(),
        note: String(rel.note || '').trim()
      });
    }
  }
  return { groups, diplomacy };
}

/**
 * 计算任意世界观对象的双向关联（关联角色、地点、势力、物品与登场章节）
 */
function resolveEntityBacklinks(entity, allEntities = [], allChapters = [], allOutline = []) {
  if (!entity) return { linkedEntities: [], chapters: [], outlineBeats: [] };
  const list = Array.isArray(allEntities) ? allEntities : [];
  const name = String(entity.name || '').trim();
  const linkedEntities = [];
  for (const other of list) {
    if (!other || other.id === entity.id) continue;
    const hitByFk = Number(other.factionId) === entity.id || Number(other.locationId) === entity.id ||
      Number(entity.factionId) === other.id || Number(entity.locationId) === other.id ||
      (Array.isArray(other.relationships) && other.relationships.some(r => Number(r.entityId ?? r.targetEntityId) === entity.id)) ||
      (Array.isArray(entity.relationships) && entity.relationships.some(r => Number(r.entityId ?? r.targetEntityId) === other.id));
    const hitByText = name && `${other.description || ''} ${other.appearance || ''}`.includes(name);
    if (hitByFk || hitByText) linkedEntities.push(other);
  }
  const chapters = (Array.isArray(allChapters) ? allChapters : []).filter(c =>
    Number(c.locationId) === entity.id || (name && String(c.content || '').includes(name))
  );
  const outlineBeats = (Array.isArray(allOutline) ? allOutline : []).filter(o =>
    Number(o.locationId) === entity.id || (name && `${o.title || ''} ${o.summary || ''}`.includes(name))
  );
  return { linkedEntities, chapters, outlineBeats };
}

