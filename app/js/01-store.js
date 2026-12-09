/* ============================================================
   01 — 数据层
   IndexedDB 持久化，完全本地，无服务器依赖
   ============================================================ */

const DB_NAME = 'YanStudio';
const DB_VER  = 3;

const STORES = {
  novels:    { keyPath: 'id', autoIncrement: true, idx: [['updatedAt','updatedAt']] },
  chapters:  { keyPath: 'id', autoIncrement: true, idx: [['novelId','novelId'],['orderNum','orderNum']] },
  entities:  { keyPath: 'id', autoIncrement: true, idx: [['novelId','novelId'],['kind','kind']] },
  notes:     { keyPath: 'id', autoIncrement: true, idx: [['novelId','novelId']] },
  outline:   { keyPath: 'id', autoIncrement: true, idx: [['novelId','novelId'],['orderNum','orderNum']] },
  prompts:   { keyPath: 'id', autoIncrement: true, idx: [['category','category']] },
  revisions: { keyPath: 'id', autoIncrement: true, idx: [['chapterId','chapterId']] },
  settings:  { keyPath: 'k' },
  drafts:    { keyPath: 'id', autoIncrement: true, idx: [['novelId','novelId'],['createdAt','createdAt']] },
  ideas:     { keyPath: 'id', autoIncrement: true, idx: [['novelId','novelId'],['createdAt','createdAt']] },
  timeline:  { keyPath: 'id', autoIncrement: true, idx: [['novelId','novelId'],['timestamp','timestamp']] }
};

let _db = null;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => { _db = req.result; resolve(_db); };
    req.onupgradeneeded = (e) => {
      const d = e.target.result;
      for (const [name, cfg] of Object.entries(STORES)) {
        let s;
        if (!d.objectStoreNames.contains(name)) {
          s = d.createObjectStore(name, { keyPath: cfg.keyPath, autoIncrement: cfg.autoIncrement });
        } else {
          s = e.target.transaction.objectStore(name);
        }
        (cfg.idx || []).forEach(([iname, path]) => {
          if (!s.indexNames.contains(iname)) s.createIndex(iname, path, { unique: false });
        });
      }
    };
  });
}

function _tx(store, mode) {
  return _db.transaction([store], mode).objectStore(store);
}

function dbAll(store) {
  return new Promise((res, rej) => {
    const r = _tx(store, 'readonly').getAll();
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
  });
}

function dbGet(store, id) {
  return new Promise((res, rej) => {
    const r = _tx(store, 'readonly').get(id);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

function dbBy(store, index, value) {
  return new Promise((res, rej) => {
    const r = _tx(store, 'readonly').index(index).getAll(value);
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
  });
}

function dbAdd(store, obj) {
  return dbWrite(store, 'add', obj);
}

function dbPut(store, obj, options) {
  return dbWrite(store, 'put', obj, options);
}

// Read and merge an existing record in one IndexedDB transaction.
async function dbUpdateExisting(store,id,update) {
  return await _agentTransaction([store],async tx=>{
    const table=tx.objectStore(store),before=await _agentRequest(table.get(id));
    if(!before)return null;
    const after=update(before);
    if(!after)return before;
    if(after.id!==id)throw new Error('不能更改记录标识。');
    await _agentRequest(table.put(after));return after;
  });
}

// A request can succeed and its transaction still abort (for example, quota).
function dbWrite(store, method, value, options = {}) {
  return new Promise((res, rej) => {
    const tx = _db.transaction([store], 'readwrite');
    const table = tx.objectStore(store);
    let result;
    let r;
    let failure;
    const write = (record = value) => {
      r = table[method](record);
      r.onsuccess = () => { result = r.result; };
    };
    if (options.existingOnly) {
      r = table.get(value.id);
      r.onsuccess = () => {
        if (!r.result || r.result.novelId !== value.novelId) { result = false; return; }
        if (options.verify && !options.verify(r.result)) {
          failure = chapterSaveConflict();
          tx.abort();
          return;
        }
        write(options.merge ? { ...r.result, ...value } : value);
      };
    } else write();
    tx.oncomplete = () => res(result);
    tx.onabort = () => rej(failure || tx.error || r.error || new Error('保存被中断，请重试。'));
    tx.onerror = () => rej(tx.error || r.error || new Error('无法保存内容。'));
  });
}

/* Read and insert in one transaction so two browser tabs cannot adopt twice. */
function commitGeneratedChapter(novelId, generationKey, data) {
  return new Promise((resolve,reject) => {
    const tx = _db.transaction(['novels','chapters'],'readwrite');
    const chapters = tx.objectStore('chapters');
    let result, failure;
    tx.onabort = () => reject(failure || tx.error || new Error('生成正文保存失败，草稿已保留。'));
    tx.oncomplete = () => resolve(result);
    const owner = tx.objectStore('novels').get(novelId);
    owner.onsuccess = () => {
      if (!owner.result) {failure=new Error('原作品已删除，生成结果仅保留为候选。');tx.abort();return;}
      const plan = owner.result.generation?.chapters?.find(row => row.key === generationKey);
      if (plan && plan.status !== 'done' && ['blocked','uncertain'].includes(plan.dependencyState)) {
        failure = new Error('生成期间上游依赖改变，正文已保留为候选，请核对后继续。'); failure.code='DEPENDENCY_BLOCKED'; tx.abort(); return;
      }
      const read = chapters.index('novelId').getAll(novelId);
      read.onsuccess = () => {
        const existing = (read.result || []).find(chapter => chapter.generationKey === generationKey || (data.id && chapter.id === data.id));
        if (existing && String(existing.content || '').trim()) { result=existing; return; }
        if (existing && existing.origin === 'imported_original') {failure=new Error('导入原文受保护，生成结果已留在草稿箱。');tx.abort();return;}
        const row = {...data,novelId,generationKey,...(existing ? {id:existing.id} : {})};
        if (!existing) delete row.id;
        const write = existing ? chapters.put(row) : chapters.add(row);
        write.onsuccess = () => {result={...row,id:write.result};};
      };
    };
  });
}

function dbAddUnique(store, obj, field) {
  return new Promise((resolve,reject)=>{
    const tx=_db.transaction([store],'readwrite'), table=tx.objectStore(store);
    let result;
    const request=table.index('novelId').getAll(obj.novelId);
    request.onsuccess=()=>{
      const rows=request.result||[],exists=rows.find(r=>r[field]===obj[field]);
      if(exists){result=exists.id;return;}
      const copy={...obj};
      if(store==='chapters'||store==='outline')copy.orderNum=Math.max(0,...rows.map(r=>Number(r.orderNum)||0))+1;
      const add=table.add(copy);add.onsuccess=()=>{result=add.result;};
    };
    tx.oncomplete=()=>resolve(result);
    tx.onabort=()=>reject(tx.error||new Error('保存被中断，请重试。'));
    tx.onerror=()=>reject(tx.error||new Error('无法保存内容。'));
  });
}

function dbDel(store, id) {
  return dbWrite(store, 'delete', id);
}

/* ---------- 全局状态 ---------- */
const S = {
  novels: [],
  novel: null,        // 当前作品
  chapters: [],
  chapter: null,      // 当前章节
  entities: [],
  notes: [],
  outline: [],
  prompts: [],
  drafts: [],         // 草稿箱
  ideas: [],          // 灵感速记
  timeline: [],       // 时间线事件
  view: 'dash',
  counts: {},         // 缓存：novelId -> 章节数
  stats: {},          // 缓存：novelId -> 统计数据
  ai: { on: true, busy: false, lastCands: [] }
};

/* ---------- 工具 ---------- */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function now() { return Date.now(); }

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}

/* 转义后把 {变量} 占位符标记出来，便于在提示词预览里一眼看到可替换的槽位 */
function hlVars(s) {
  return esc(s).replace(/\{([^{}\n]{1,20})\}/g, '<span class="var">{$1}</span>');
}

function wordCount(t) {
  if (!t) return 0;
  const cn = (t.match(/[\u4e00-\u9fa5]/g) || []).length;
  const en = (t.replace(/[\u4e00-\u9fa5]/g, ' ').match(/[a-zA-Z0-9]+/g) || []).length;
  return cn + en;
}

function fmtNum(n) {
  if (typeof I18N !== 'undefined' && I18N.lang === 'en') return Number(n).toLocaleString('en-US');
  if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + '万';
  return String(n);
}

function fmtDate(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  const diff = Date.now() - ts;
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前';
  if (diff < 86400000) return Math.floor(diff / 3600000) + ' 小时前';
  if (diff < 604800000) return Math.floor(diff / 86400000) + ' 天前';
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

/* ---------- 指纹与设定权威性 / 状态演进辅助 ---------- */

function chapterContentPatch(previous, content, extra = {}) {
  const old = previous || {}, text = String(content || '');
  const changed = String(old.content || '') !== text;
  const linked = extra.generationKey || old.generationKey || extra.planSummary || old.planSummary;
  return {...old,...extra,content:text,wordCount:wordCount(text),
    contentVersion:old.id != null ? (Number(old.contentVersion) || 1) + (changed ? 1 : 0) : 1,
    contentHash:contentFingerprint(text),summaryStale:changed || Boolean(old.summaryStale),
    planDrift:Boolean(old.planDrift) || Boolean(changed && linked),updatedAt:now()};
}

function contentFingerprint(text) {
  const s = String(text ?? '');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `fnv1a:${h.toString(16).padStart(8, '0')}:${s.length}`;
}

function isUnconfirmedEntity(e) {
  if (!e || typeof e !== 'object') return true;
  if (e.status === 'candidate' || e.status === 'rejected') return true;
  if (e.authority === 'candidate_reference' || e.authority === 'ai_unverified') return true;
  if ((e.origin === 'ai_extracted' || (e.imported && e.aiMade)) && e.authority !== 'user_confirmed' && e.status !== 'confirmed') return true;
  return false;
}

function isConfirmedEntity(e) {
  return Boolean(e && typeof e === 'object' && !isUnconfirmedEntity(e));
}

function confirmedEntities(list) {
  return (Array.isArray(list) ? list : []).filter(isConfirmedEntity);
}

function partitionEntitiesByAuthority(list) {
  const confirmed = [];
  const candidates = [];
  for (const item of (Array.isArray(list) ? list : [])) {
    if (!item || typeof item !== 'object') continue;
    if (isUnconfirmedEntity(item)) candidates.push(item);
    else confirmed.push(item);
  }
  return { confirmed, candidates };
}

function classifyOutlineNode(row) {
  if (!row || typeof row !== 'object') return 'unknown';
  if (row.level === 'beat' || row.level === 'volume') return row.level;
  if (row.level === 'chapter' || Boolean(row.generationKey)) return 'chapter';
  return 'legacy_unclassified';
}

function inspectOutlineNodes(rows) {
  const beats = [];
  const chapters = [];
  const legacyUnclassified = [];
  for (const row of (Array.isArray(rows) ? rows : [])) {
    const kind = classifyOutlineNode(row);
    if (kind === 'beat' || kind === 'volume') beats.push(row);
    else if (kind === 'chapter') chapters.push(row);
    else if (kind === 'legacy_unclassified') legacyUnclassified.push(row);
  }
  return { beats, chapters, legacyUnclassified };
}

function normalizeEntity(row) {
  if (!row || typeof row !== 'object') return row;
  const origin = row.origin || (row.imported && row.aiMade ? 'ai_extracted' : (row.aiMade ? 'ai_generated' : 'user_edit'));
  const authority = row.authority || (origin === 'ai_extracted' ? 'candidate_reference' : 'user_confirmed');
  const status = row.status || (authority === 'candidate_reference' || authority === 'ai_unverified' ? 'candidate' : 'confirmed');
  return {
    ...row,
    origin,
    authority,
    status,
    stateHistory: Array.isArray(row.stateHistory) ? row.stateHistory : []
  };
}

function normalizeChapter(row) {
  if (!row || typeof row !== 'object') return row;
  const content = String(row.content ?? '');
  const origin = row.origin || (row.imported ? 'imported_original' : (row.aiTouched ? 'ai_generated' : 'user_edit'));
  const authority = row.authority || (origin === 'imported_original' ? 'author_original' : (origin === 'ai_generated' ? 'ai_draft' : 'user_confirmed'));
  return {
    ...row,
    origin,
    authority,
    planSummary: row.planSummary ?? row.summary ?? '',
    actualSummary: row.actualSummary ?? '',
    contentVersion: Number(row.contentVersion) || 1,
    contentHash: row.contentHash || contentFingerprint(content),
    summaryStale: Boolean(row.summaryStale),
    planDrift: Boolean(row.planDrift)
  };
}

function normalizeOutline(row) {
  if (!row || typeof row !== 'object') return row;
  const classification = classifyOutlineNode(row);
  return {
    ...row,
    classification,
    origin: row.origin || 'user_edit',
    authority: row.authority || 'user_confirmed'
  };
}

function normalizeRecord(store, row) {
  if (!row || typeof row !== 'object') return row;
  if (store === 'entities') return normalizeEntity(row);
  if (store === 'chapters') return normalizeChapter(row);
  if (store === 'outline') return normalizeOutline(row);
  return row;
}

async function confirmEntity(entityId, patch = {}) {
  const updated = await _agentTransaction(['entities','chapters'], async tx => {
    const entities = tx.objectStore('entities');
    const existing = await _agentRequest(entities.get(entityId));
    if (!existing) return null;
    if (isUnconfirmedEntity(existing)) {
      for (const evidence of existing.evidence || []) {
        const chapter = evidence.sourceChapterId == null ? null : await _agentRequest(tx.objectStore('chapters').get(evidence.sourceChapterId));
        if (!chapter || chapter.novelId !== existing.novelId || !evidence.sourceQuote ||
            chapter.content?.slice(evidence.sourceStart,evidence.sourceEnd) !== evidence.sourceQuote ||
            (evidence.sourceContentHash && evidence.sourceContentHash !== contentFingerprint(chapter.content))) {
          throw new Error('原文证据已变化或删除，请重新提炼后再确认。');
        }
      }
    }
    const row = {...existing,...patch,id:existing.id,novelId:existing.novelId,authority:'user_confirmed',status:'confirmed',confirmedAt:now(),updatedAt:now()};
    await _agentRequest(entities.put(row));
    return row;
  });
  if (!updated) return null;
  if (S.novel?.id === updated.novelId && Array.isArray(S.entities)) {
    const idx = S.entities.findIndex(e => e.id === entityId);
    if (idx >= 0) Object.assign(S.entities[idx], updated);
    else S.entities.push(updated);
  }
  await touchNovel(updated.novelId);
  return updated;
}

async function recordEntityStateChange(entityId, entry = {}) {
  const existing = await dbGet('entities', entityId);
  if (!existing) throw new Error('未找到对应设定条目。');
  const cid = Number(entry?.chapterId);
  if (!entry || !Number.isInteger(cid) || cid <= 0) throw new Error('状态演进记录必须绑定有效的 chapterId。');
  const targetChapter = await dbGet('chapters', cid);
  if (!targetChapter || targetChapter.novelId !== existing.novelId) {
    throw new Error('状态演进绑定的章节不存在或不属于当前作品。');
  }
  const fbCid = entry.flashbackTargetChapterId != null ? Number(entry.flashbackTargetChapterId) : null;
  if (fbCid != null) {
    if (!Number.isInteger(fbCid) || fbCid <= 0) throw new Error('倒叙锚点章节 ID 无效。');
    const fbChapter = await dbGet('chapters', fbCid);
    if (!fbChapter || fbChapter.novelId !== existing.novelId) {
      throw new Error('倒叙锚点章节不存在或不属于当前作品。');
    }
  }
  const relPatches = [];
  if (Array.isArray(entry.relationshipPatches)) {
    for (const r of entry.relationshipPatches) {
      const relEid = Number(r.entityId ?? r.targetEntityId);
      if (!Number.isInteger(relEid) || relEid <= 0) throw new Error('关系演进记录必须包含有效的目标设定 entityId。');
      if (relEid !== existing.id) {
        const relTarget = await dbGet('entities', relEid);
        if (!relTarget || relTarget.novelId !== existing.novelId) {
          throw new Error('关系演进目标设定不存在或属于另一部作品。');
        }
      }
      relPatches.push({
        entityId: relEid,
        relation: String(r.relation || ''),
        status: String(r.status || 'active'),
        note: String(r.note || '')
      });
    }
  }
  const phase = ['start', 'mid', 'end'].includes(entry.phase) ? entry.phase : 'end';
  const origin = entry.origin || 'user_edit';
  const authority = entry.authority || (origin === 'ai_extracted' ? 'candidate_reference' : 'user_confirmed');
  const status = entry.status || (authority === 'candidate_reference' || authority === 'ai_unverified' ? 'candidate' : 'confirmed');
  const normalizedEntry = {
    id: entry.id || uid(),
    chapterId: cid,
    flashbackTargetChapterId: fbCid,
    phase,
    summary: String(entry.summary || '').trim(),
    attributePatch: entry.attributePatch && typeof entry.attributePatch === 'object' ? { ...entry.attributePatch } : {},
    worldFactPatch: entry.worldFactPatch && typeof entry.worldFactPatch === 'object' ? { ...entry.worldFactPatch } : {},
    cognitivePatch: entry.cognitivePatch && typeof entry.cognitivePatch === 'object' ? { ...entry.cognitivePatch } : {},
    relationshipPatches: relPatches,
    origin,
    authority,
    status,
    createdAt: entry.createdAt || now()
  };
  // Read-modify-write the latest entity in one transaction. Separate dbGet/dbPut
  // calls lose one of two concurrent state changes and can overwrite author edits.
  const updated = await new Promise((resolve, reject) => {
    const tx = _db.transaction(['entities', 'chapters'], 'readwrite');
    const entities = tx.objectStore('entities');
    let failure, result;
    const fail = message => { failure = new Error(message); tx.abort(); };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure || tx.error || new Error('状态保存事务中断。'));
    const read = entities.get(entityId);
    read.onsuccess = () => {
      const current = read.result;
      if (!current || current.novelId !== existing.novelId) return fail('原设定已删除或改变所属作品。');
      const refs = [['chapters', cid], ...(fbCid == null ? [] : [['chapters', fbCid]]), ...relPatches.map(r => ['entities', r.entityId])];
      let remaining = refs.length;
      for (const [store, id] of refs) {
        const check = tx.objectStore(store).get(id);
        check.onsuccess = () => {
          if (!check.result || check.result.novelId !== current.novelId) return fail('状态关联目标不存在或不属于当前作品。');
          if (--remaining) return;
          const history = Array.isArray(current.stateHistory) ? [...current.stateHistory] : [];
          const index = history.findIndex(item => item.id === normalizedEntry.id);
          if (index >= 0) history[index] = normalizedEntry; else history.push(normalizedEntry);
          result = { ...current, stateHistory: history, updatedAt: now() };
          entities.put(result);
        };
      }
    };
  });
  if (S.novel?.id === existing.novelId && Array.isArray(S.entities)) {
    const idx = S.entities.findIndex(e => e.id === entityId);
    if (idx >= 0) Object.assign(S.entities[idx], updated);
  }
  await touchNovel(existing.novelId);
  return normalizedEntry;
}

function resolveEntityStateAtChapter(entity, targetChapterId, phase = 'start', chapters = S.chapters, options = {}) {
  if (!entity || typeof entity !== 'object') return null;
  const phaseRank = { start: 1, mid: 2, end: 3 };
  const targetPhaseRank = phaseRank[phase] || 1;
  const chapterList = Array.isArray(chapters) ? [...chapters] : [];
  chapterList.sort((a, b) => (Number(a.orderNum) || 0) - (Number(b.orderNum) || 0) || (Number(a.id) || 0) - (Number(b.id) || 0));
  const chapterMap = new Map();
  const orderMap = new Map();
  chapterList.forEach((ch, idx) => {
    if (!ch || ch.id == null) return;
    const cid = Number(ch.id);
    chapterMap.set(cid, ch);
    orderMap.set(cid, Number(ch.orderNum) || (idx + 1));
  });

  const targetCid = targetChapterId != null ? Number(targetChapterId) : null;
  const targetChapter = targetCid != null ? chapterMap.get(targetCid) : null;
  const effectiveTargetCid = (targetChapter && targetChapter.isFlashback && targetChapter.flashbackTargetChapterId != null && orderMap.has(Number(targetChapter.flashbackTargetChapterId)))
    ? Number(targetChapter.flashbackTargetChapterId)
    : targetCid;
  const targetOrder = effectiveTargetCid != null && orderMap.has(effectiveTargetCid)
    ? orderMap.get(effectiveTargetCid)
    : Number.POSITIVE_INFINITY;

  const attributes = { ...(entity.attributes && typeof entity.attributes === 'object' ? entity.attributes : {}) };
  if (entity.description !== undefined && attributes.description === undefined) attributes.description = entity.description;
  if (entity.detail !== undefined && attributes.detail === undefined) attributes.detail = entity.detail;
  const worldFacts = { ...(entity.worldFacts && typeof entity.worldFacts === 'object' ? entity.worldFacts : {}) };
  const knownSecrets = new Set(Array.isArray(entity.knownSecrets) ? entity.knownSecrets : []);
  const believedFacts = { ...(entity.believedFacts && typeof entity.believedFacts === 'object' ? entity.believedFacts : {}) };
  const relMap = new Map();
  if (Array.isArray(entity.relationships)) {
    for (const rel of entity.relationships) {
      const eid = Number(rel.entityId ?? rel.targetEntityId);
      if ( eid ) relMap.set(eid, { entityId: eid, relation: String(rel.relation || ''), status: String(rel.status || 'active'), note: String(rel.note || '') });
    }
  }

  const rawHistory = Array.isArray(entity.stateHistory) ? entity.stateHistory : [];
  const validEntries = [];
  const skippedEntries = [];

  for (const entry of rawHistory) {
    if (!entry || typeof entry !== 'object') continue;
    const unconfirmed = entry.status === 'candidate' || entry.status === 'rejected' || entry.authority === 'candidate_reference' || entry.authority === 'ai_unverified';
    if (unconfirmed && !options.includeUnconfirmed) {
      skippedEntries.push({ entry, reason: 'unconfirmed_authority' });
      continue;
    }
    const anchorCid = entry.flashbackTargetChapterId != null ? Number(entry.flashbackTargetChapterId) : Number(entry.chapterId);
    if (!orderMap.has(anchorCid)) {
      skippedEntries.push({ entry, reason: 'missing_chapter' });
      continue;
    }
    validEntries.push({
      entry,
      anchorCid,
      order: orderMap.get(anchorCid),
      pRank: phaseRank[entry.phase] || 3
    });
  }

  validEntries.sort((a, b) => a.order - b.order || a.pRank - b.pRank || (Number(a.entry.createdAt) || 0) - (Number(b.entry.createdAt) || 0));

  const appliedEntries = [];
  const inChapterTransitions = [];

  const applyEntryPatch = (entry) => {
    if (entry.attributePatch && typeof entry.attributePatch === 'object') {
      Object.assign(attributes, entry.attributePatch);
    }
    if (entry.worldFactPatch && typeof entry.worldFactPatch === 'object') {
      Object.assign(worldFacts, entry.worldFactPatch);
    }
    if (entry.cognitivePatch && typeof entry.cognitivePatch === 'object') {
      const cp = entry.cognitivePatch;
      if (Array.isArray(cp.knownSecrets)) cp.knownSecrets.forEach(s => knownSecrets.add(s));
      if (Array.isArray(cp.addSecrets)) cp.addSecrets.forEach(s => knownSecrets.add(s));
      if (Array.isArray(cp.forgetSecrets)) cp.forgetSecrets.forEach(s => knownSecrets.delete(s));
      if (cp.believedFacts && typeof cp.believedFacts === 'object') Object.assign(believedFacts, cp.believedFacts);
      if (Array.isArray(cp.clearBeliefs)) cp.clearBeliefs.forEach(k => delete believedFacts[k]);
    }
    if (Array.isArray(entry.relationshipPatches)) {
      for (const rel of entry.relationshipPatches) {
        const eid = Number(rel.entityId ?? rel.targetEntityId);
        if (!eid) continue;
        const prev = relMap.get(eid) || { entityId: eid, relation: '', status: 'active', note: '' };
        relMap.set(eid, {
          entityId: eid,
          relation: rel.relation !== undefined ? String(rel.relation) : prev.relation,
          status: rel.status !== undefined ? String(rel.status) : prev.status,
          note: rel.note !== undefined ? String(rel.note) : prev.note
        });
      }
    }
  };

  for (const item of validEntries) {
    if (item.order < targetOrder) {
      applyEntryPatch(item.entry);
      appliedEntries.push(item.entry);
    } else if (item.order === targetOrder) {
      if (item.pRank <= targetPhaseRank) {
        applyEntryPatch(item.entry);
        appliedEntries.push(item.entry);
      } else {
        inChapterTransitions.push(item.entry);
      }
    }
  }

  return {
    entityId: entity.id,
    name: entity.name,
    kind: entity.kind,
    targetChapterId: targetCid,
    effectiveChapterId: effectiveTargetCid,
    phase,
    attributes,
    worldFacts,
    cognition: {
      knownSecrets: [...knownSecrets],
      believedFacts
    },
    relationships: [...relMap.values()],
    appliedEntries,
    inChapterTransitions,
    skippedEntries
  };
}

/* ---------- 数据操作 ---------- */

async function loadNovels() {
  S.novels = (await dbAll('novels')).filter(n => !n.archived).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  // 统计章节数
  const chs = await dbAll('chapters');
  const cnt = {}, wc = {};
  chs.forEach(c => {
    cnt[c.novelId] = (cnt[c.novelId] || 0) + 1;
    wc[c.novelId] = (wc[c.novelId] || 0) + (c.wordCount || 0);
  });
  S.counts = {};
  S.novels.forEach(n => { S.counts[n.id] = { ch: cnt[n.id] || 0, wc: wc[n.id] || 0 }; });
}

let _novelSelection = 0;
let _novelRefresh = 0;
const _chapterVersions = new Map();

function chapterChanged(ch) {
  _chapterVersions.set(ch.id, (_chapterVersions.get(ch.id) || 0) + 1);
}

function clearNovelData() {
  for (const key of ['chapters', 'entities', 'notes', 'outline', 'drafts', 'ideas', 'timeline']) S[key] = [];
  S.chapter = null;
}

// Selection and background refresh must read exactly the same collection set.
async function readNovelData(id) {
  const versions = new Map(_chapterVersions);
  const keys = ['chapters', 'entities', 'notes', 'outline', 'drafts', 'ideas', 'timeline'];
  const rows = await Promise.all(keys.map(key => dbBy(key, 'novelId', id)));
  return { id, versions, records: Object.fromEntries(keys.map((key, i) => [key, rows[i].map(row => normalizeRecord(key, row))])) };
}

function applyNovelData(data, preserve = true) {
  const old = preserve ? new Map(S.chapters.map(ch => [ch.id, ch])) : new Map();
  const selectedId = preserve ? S.chapter?.id : null;
  S.chapters = data.records.chapters.map(row => {
    const existing = old.get(row.id);
    if (!existing) return row;
    const edited = (_chapterVersions.get(row.id) || 0) !== (data.versions.get(row.id) || 0);
    const dirty = typeof isEditorDirty === 'function' && isEditorDirty(row.id);
    // Preserve identity for the input listeners, and never merge a stale read over a new edit.
    if (!edited && !dirty) Object.assign(existing, row);
    return existing;
  }).sort((a, b) => (a.orderNum || 0) - (b.orderNum || 0));
  S.entities = data.records.entities.map(row => normalizeEntity(row));
  S.notes = data.records.notes.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  S.outline = data.records.outline.sort((a, b) => (a.orderNum || 0) - (b.orderNum || 0));
  S.drafts = data.records.drafts.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  S.ideas = data.records.ideas.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  S.timeline = data.records.timeline;
  S.chapter = S.chapters.find(ch => ch.id === selectedId) || S.chapters[0] || null;
  S.counts[data.id] = { ch: S.chapters.length, wc: S.chapters.reduce((n, ch) => n + wordCount(ch.content), 0) };
}

async function selectNovel(id) {
  const selection = ++_novelSelection;
  if (S.view === 'generation' && typeof flowSaveForm === 'function') await flowSaveForm();
  if (typeof flushEditor === 'function') await flushEditor();
  const selected = id==null?null:await dbGet('novels', id) || null;
  if (selection !== _novelSelection) return;
  if (!selected || selected.archived) {
    S.novel = null;
    clearNovelData();
    try { localStorage.removeItem('yan.activeNovel'); } catch (_) {}
    if(typeof agentSwitchNovel==='function')await agentSwitchNovel(null);
    return;
  }
  const data = await readNovelData(id);
  if (selection !== _novelSelection) return;
  // Commit the novel and all of its collections together, after every read succeeds.
  const sameNovel = S.novel?.id === id;
  S.novel = selected;
  applyNovelData(data, sameNovel);
  try {
    localStorage.setItem('yan.activeNovel', String(id));
    const remembered = Number(localStorage.getItem('yan.chapter.' + id));
    S.chapter = S.chapters.find(c => c.id === remembered) || S.chapter;
  } catch (_) {}
  if (!sameNovel && selection === _novelSelection && typeof agentSwitchNovel === 'function') await agentSwitchNovel(id);
}

async function setNovelTrashed(id, trashed) {
  return dbUpdateExisting('novels',id,novel=>{
    if (trashed ? novel.archived : !novel.trashedAt) throw new Error('作品状态已变化，请重新打开列表。');
    return {...novel,archived:trashed,trashedAt:trashed?now():null,updatedAt:now()};
  });
}

async function createNovel(data) {
  const id = await dbAdd('novels', {
    title: data.title,
    description: data.description || '',
    genre: data.genre || '玄幻',
    premise: data.premise || '',
    ...(data.seed ? {generation:{seed:data.seed}} : {}),
    ...(data.worldSystem ? {worldSystem:data.worldSystem} : {}),
    ...(data.worldMap ? {worldMap:data.worldMap} : {}),
    ...(data.visualStyle ? {visualStyle:data.visualStyle} : {}),
    ...(data.coverImage ? {coverImage:data.coverImage} : {}),
    ...(data.plotBranches ? {plotBranches:data.plotBranches} : {}),
    createdAt: now(), updatedAt: now()
  });
  await loadNovels();
  await selectNovel(id);
  return id;
}

async function touchNovel(id) {
  id = id || (S.novel && S.novel.id);
  if (!id) return;
  // Merge the timestamp into the latest row under the same write transaction.
  // A background generation save must not be replaced by an older novel object.
  await dbPut('novels', { id, updatedAt: now() }, { existingOnly: true, merge: true });
}

async function createChapter(data) {
  if (!S.novel) return null;
  const novelId = data.novelId ?? S.novel.id;
  if (typeof flushEditor === 'function') await flushEditor();
  const existing = await dbBy('chapters', 'novelId', novelId);
  const content = data.content || '';
  const record = {
    novelId,
    title: data.title,
    orderNum: data.orderNum ?? (Math.max(0, ...existing.map(ch => Number(ch.orderNum) || 0)) + 1),
    content,
    summary: data.summary || '',
    status: data.status || 'draft',
    wordCount: wordCount(content),
    aiTouched: Boolean(data.aiTouched),
    createdAt: now(), updatedAt: now()
  };
  for (const extraKey of [
    'origin', 'authority', 'generationKey', 'planSummary', 'actualSummary',
    'volume', 'imported', 'isFlashback', 'flashbackTargetChapterId', 'locationId',
    'contentVersion', 'contentHash', 'planSyncedVersion', 'planSyncedHash',
    'summarySyncedVersion', 'summarySyncedHash', 'summaryStale', 'planDrift'
  ]) {
    if (data[extraKey] !== undefined) record[extraKey] = data[extraKey];
  }
  const id = await dbAdd('chapters', record);
  await touchNovel(novelId);
  if (S.novel?.id === novelId) {
    const loaded = await readNovelData(novelId);
    if (S.novel?.id === novelId) {
      applyNovelData(loaded);
      S.chapter = S.chapters.find(c => c.id === id) || S.chapter;
    }
  }
  await loadNovels();
  return id;
}

const _chapterWrites = new Map();
const _deletingChapters = new Set();

function queueChapterWrite(id, operation) {
  const queued = (_chapterWrites.get(id) || Promise.resolve()).catch(() => {}).then(operation);
  _chapterWrites.set(id, queued);
  const cleanup = () => { if (_chapterWrites.get(id) === queued) _chapterWrites.delete(id); };
  queued.then(cleanup, cleanup);
  return queued;
}

function queueMultiChapterWrite(chapterIds, operation) {
  const uniqueIds = [...new Set((Array.isArray(chapterIds) ? chapterIds : [chapterIds]).map(Number).filter(Boolean))].sort((a, b) => a - b);
  if (!uniqueIds.length) return Promise.resolve().then(operation);
  const priorPromises = uniqueIds.map(id => (_chapterWrites.get(id) || Promise.resolve()).catch(() => {}));
  const queued = Promise.all(priorPromises).then(operation);
  for (const id of uniqueIds) {
    _chapterWrites.set(id, queued);
    const cleanup = () => { if (_chapterWrites.get(id) === queued) _chapterWrites.delete(id); };
    queued.then(cleanup, cleanup);
  }
  return queued;
}

const CHAPTER_META_KEYS = [
  'title', 'content', 'summary', 'status', 'orderNum', 'aiTouched',
  'origin', 'authority', 'generationKey', 'planSummary', 'actualSummary',
  'volume', 'imported', 'isFlashback', 'flashbackTargetChapterId', 'locationId', 'sceneImages',
  'contentVersion', 'contentHash', 'planSyncedVersion', 'planSyncedHash',
  'summarySyncedVersion', 'summarySyncedHash', 'summaryStale', 'planDrift'
];

function markGenerationDependencies(previous = {}, next = {}, change = {}) {
  const oldRows = Array.isArray(previous.chapters) ? previous.chapters : [];
  const rows = Array.isArray(next.chapters) ? next.chapters : [];
  if (!oldRows.length || !rows.length) { delete next.dependencyChange; return next; }
  const changedKeys = oldRows.filter(old => {
    const row = rows.find(r => r.key === old.key);
    return row && (row.summary !== old.summary || row.title !== old.title);
  }).map(row => row.key);
  const global = ['seed','instructions','setting','outline'].some(key => previous[key] !== next[key]);
  const entityChange = change.dependencyChange || next.dependencyChange;
  const reviewChanged = rows.some(row => row.dependencyReviewed !== oldRows.find(r => r.key === row.key)?.dependencyReviewed);
  if (!changedKeys.length && !global && !entityChange && !reviewChanged) return next;
  const affected = new Set(changedKeys), uncertain = new Set();
  const first = global || entityChange ? -1 : Math.min(...changedKeys.map(key => rows.findIndex(row => row.key === key)));
  const scopeKeys = changedKeys.length ? changedKeys : previous.dependencyImpact?.changedKeys || [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row.status === 'done') continue;
    const deps = Array.isArray(row.dependsOn) ? row.dependsOn : null;
    const authorReviewedNow = row.dependencyReviewed === true && oldRows.find(r => r.key === row.key)?.dependencyReviewed !== true;
    const entityMention = (entityChange?.names || [entityChange?.name]).find(name=>name&&(row.title+' '+row.summary).includes(name));
    let state = row.dependencyState || 'ready', reason = row.dependencyReason || '';
    if (authorReviewedNow) { state = 'ready'; reason = ''; }
    else if (row.dependencyReviewed === false && oldRows.find(r => r.key === row.key)?.dependencyReviewed === true) {
      state = 'uncertain'; reason = '作者已撤回依赖核对，请重新检查后继续。';
    }
    else if (entityMention || (deps && deps.some(key => affected.has(key)))) {
      state = 'blocked'; reason = entityMention ? `涉及已修改的设定「${entityMention}」，请核对细纲后继续。` : '依赖章节的细纲已改变，请核对后继续。';
    } else if (global || entityChange || (i > first && Number.isFinite(first))) {
      if (!global && !entityMention && row.dependencyReviewed === true && deps && !deps.some(key => uncertain.has(key))) { state = 'ready'; reason = ''; }
      else { state = 'uncertain'; reason = '上游修改后的依赖尚未核对，暂不自动生成本章。'; }
    }
    row.dependencyState = state; row.dependencyReason = reason;
    if (state === 'blocked') affected.add(row.key);
    if (state === 'uncertain') uncertain.add(row.key);
  }
  next.dependencyImpact = {changedKeys:scopeKeys, blockedKeys:rows.filter(r => r.dependencyState === 'blocked').map(r => r.key), uncertainKeys:[...uncertain],
    independentKeys:rows.filter(r => r.dependencyState === 'ready').map(r => r.key), at:Date.now()};
  next.stale = next.dependencyImpact.blockedKeys.length > 0 || uncertain.size > 0;
  delete next.dependencyChange;
  return next;
}

async function invalidateEntityDependencies(entity) {
  if (!entity?.novelId || typeof GEN === 'undefined' || !GEN.save) return;
  const state = await GEN.save(entity.novelId, {dependencyChange:{entityId:entity.id,name:entity.name}});
  if (S.novel?.id === entity.novelId) S.novel.generation = state;
}

const _editorChapterBaselines = new WeakMap();
const EDITOR_CHAPTER_FIELDS = ['title','content','status','aiTouched'];

function trackEditorChapter(ch, refresh = false) {
  if (refresh || !_editorChapterBaselines.has(ch)) {
    _editorChapterBaselines.set(ch, Object.fromEntries(EDITOR_CHAPTER_FIELDS.map(field => [field, ch[field]])));
  }
}

function chapterSaveConflict() {
  const error = new Error('本章已在其他页面更新。请先复制或导出本页草稿，再刷新核对。');
  error.code = 'CHAPTER_SAVE_CONFLICT';
  return error;
}

async function saveChapter(ch, silent, editorFields) {
  if (!ch || _deletingChapters.has(ch.id)) return false;
  const captured={...ch};
  let saved = { ...captured, wordCount: wordCount(ch.content), updatedAt: now() };
  chapterChanged(ch);
  return queueChapterWrite(ch.id, async () => {
    const previous = await dbGet('chapters', saved.id);
    // A stale editor or AI callback must never create a deleted chapter via put().
    if (!previous || previous.novelId !== saved.novelId) return false;
    const baseline = editorFields && _editorChapterBaselines.get(ch);
    if(editorFields) {
      saved={...previous,updatedAt:saved.updatedAt};
      for (const field of editorFields) {
        if (!EDITOR_CHAPTER_FIELDS.includes(field)) continue;
        if (baseline && previous[field] !== baseline[field] && previous[field] !== captured[field]) throw chapterSaveConflict();
        saved[field]=captured[field];
      }
      saved.wordCount=wordCount(saved.content);
    }
    if (previous.origin === 'imported_original' && saved.origin === undefined) {
      saved.origin = 'imported_original';
      if (saved.authority === undefined) saved.authority = previous.authority || 'author_original';
    }
    const contentChanged = previous.content !== saved.content;
    if (contentChanged) {
      saved.contentVersion = (Number(previous.contentVersion) || 1) + 1;
      saved.contentHash = contentFingerprint(saved.content);
      saved.summaryStale = true;
      if (Boolean(saved.planDrift) === Boolean(previous.planDrift)) {
        if (saved.planSyncedHash && saved.contentHash !== saved.planSyncedHash) {
          saved.planDrift = true;
        } else if ((saved.planSummary || previous.planSummary || saved.generationKey || previous.generationKey) && !saved.planSyncedHash) {
          saved.planDrift = true;
        }
      }
    }
    const changed = CHAPTER_META_KEYS.some(key => previous[key] !== saved[key]);
    if (changed) {
      if (contentChanged) await snapshot(previous);
      const verify = baseline ? current => CHAPTER_META_KEYS.every(key => current[key] === previous[key]) : undefined;
      if (await dbPut('chapters', saved, { existingOnly: true, verify }) === false) return false;
      if (baseline) for (const field of editorFields) baseline[field] = saved[field];
      await snapshot(saved);
      if (saved.generationKey && previous.title !== saved.title) {
        const novel = await dbGet('novels', saved.novelId);
        if (novel && novel.generation && Array.isArray(novel.generation.chapters)) {
          const genChs = novel.generation.chapters.map(r => r.key === saved.generationKey ? { ...r, title: saved.title } : r);
          await dbPut('novels', { ...novel, generation: { ...novel.generation, chapters: genChs }, updatedAt: now() }, { existingOnly: true });
          if (S.novel?.id === saved.novelId && S.novel.generation) S.novel.generation.chapters = genChs;
        }
        const outlines = await dbBy('outline', 'novelId', saved.novelId);
        for (const item of outlines) {
          if (item.generationKey === saved.generationKey && item.title !== saved.title) {
            const nextOut = { ...item, title: saved.title, updatedAt: now() };
            await dbPut('outline', nextOut, { existingOnly: true });
            if (S.novel?.id === saved.novelId && Array.isArray(S.outline)) {
              const memOut = S.outline.find(o => o.id === item.id);
              if (memOut) Object.assign(memOut, nextOut);
            }
          }
        }
      }
      await touchNovel(saved.novelId);
    }
    if (!changed && baseline) for (const field of editorFields) baseline[field] = saved[field];
    if (ch.content === saved.content) {
      ch.wordCount = saved.wordCount;
      ch.updatedAt = changed ? saved.updatedAt : previous.updatedAt;
      if (saved.contentVersion !== undefined) ch.contentVersion = saved.contentVersion;
      if (saved.contentHash !== undefined) ch.contentHash = saved.contentHash;
      if (saved.summaryStale !== undefined) ch.summaryStale = saved.summaryStale;
      if (saved.planDrift !== undefined) ch.planDrift = saved.planDrift;
    }
    if(editorFields)for(const field of CHAPTER_META_KEYS)if(!editorFields.has(field)&&ch[field]===captured[field]&&saved[field]!==undefined)ch[field]=saved[field];
    const chapters = await dbBy('chapters', 'novelId', saved.novelId);
    S.counts[saved.novelId] = { ch: chapters.length, wc: chapters.reduce((n, c) => n + wordCount(c.content), 0) };
    if (S.novel?.id === saved.novelId && typeof computeStats === 'function') computeStats(saved.novelId);
    return true;
  });
}

async function syncChapterPlan(novelId, generationKey, patch = {}, opts = {}) {
  const nid = Number(novelId || S.novel?.id);
  const gKey = String(generationKey || '').trim();
  if (!nid || !gKey) throw new Error('同步章节细纲需要有效的 novelId 与 generationKey。');
  const validateReferences = (chapters, outlines) => {
    for (const [field, rows] of [['chapterId',chapters],['outlineId',outlines]]) {
      if (patch[field] != null && !rows.some(row => row.id === Number(patch[field]) && row.novelId === nid)) throw new Error('细纲关联目标不存在或不属于当前作品。');
    }
  };
  patch = {...patch,...(patch.chapterId == null ? {} : {chapterId:Number(patch.chapterId)}),...(patch.outlineId == null ? {} : {outlineId:Number(patch.outlineId)})};

  const ts = now();
  const runFallback = async () => {
    const novel = await dbGet('novels', nid);
    if (!novel) throw new Error('未找到目标作品。');
    const outlines = await dbBy('outline', 'novelId', nid);
    const chapters = await dbBy('chapters', 'novelId', nid);
    validateReferences(chapters,outlines);
    const { legacyUnclassified } = inspectOutlineNodes(outlines);

    const gen = novel.generation && typeof novel.generation === 'object'
      ? { ...novel.generation, chapters: Array.isArray(novel.generation.chapters) ? novel.generation.chapters.map(x => ({ ...x })) : [] }
      : { chapters: [] };
    let genRow = gen.chapters.find(x => x.key === gKey);
    if (!genRow) {
      genRow = {
        key: gKey,
        title: String(patch.title || '').trim(),
        summary: String(patch.summary || '').trim(),
        status: patch.status || 'pending',
        content: '',
        chapterId: patch.chapterId ?? null
      };
      gen.chapters.push(genRow);
    } else {
      if (patch.title !== undefined) genRow.title = String(patch.title).trim();
      if (patch.summary !== undefined) genRow.summary = String(patch.summary).trim();
      if (patch.status !== undefined) genRow.status = patch.status;
      if (patch.chapterId !== undefined) genRow.chapterId = patch.chapterId;
    }
    markGenerationDependencies(novel.generation || {}, gen);
    await dbPut('novels', { ...novel, generation: gen, updatedAt: ts });

    const chapterNode = outlines.find(o => o.generationKey === gKey);
    const orderNum = Number(patch.orderNum) || Number(chapterNode?.orderNum) || (gen.chapters.findIndex(x => x.key === gKey) + 1) || (outlines.length + 1);
    const outlinePayload = {
      ...(chapterNode || {}),
      novelId: nid,
      generationKey: gKey,
      level: 'chapter',
      chapterId: patch.chapterId ?? genRow.chapterId ?? chapterNode?.chapterId ?? null,
      outlineId: patch.outlineId !== undefined ? patch.outlineId : (chapterNode?.outlineId ?? null),
      title: patch.title !== undefined ? String(patch.title).trim() : (chapterNode?.title || genRow.title || ''),
      summary: patch.summary !== undefined ? String(patch.summary).trim() : (chapterNode?.summary || genRow.summary || ''),
      volume: patch.volume !== undefined ? String(patch.volume).trim() : (chapterNode?.volume || ''),
      orderNum,
      status: patch.outlineStatus || chapterNode?.status || (genRow.status === 'done' ? 'done' : 'planned'),
      origin: chapterNode?.origin || patch.origin || 'user_edit',
      authority: chapterNode?.authority || patch.authority || 'user_confirmed',
      createdAt: chapterNode?.createdAt || ts,
      updatedAt: ts
    };
    const outlineId = chapterNode?.id
      ? await dbPut('outline', { ...outlinePayload, id: chapterNode.id })
      : await dbAdd('outline', outlinePayload);

    const linkedChapter = chapters.find(c => c.generationKey === gKey || (genRow.chapterId && c.id === genRow.chapterId));
    let updatedChapter = null;
    if (linkedChapter && opts.syncChapter !== false) {
      updatedChapter = {
        ...linkedChapter,
        generationKey: gKey,
        planSummary: patch.summary !== undefined ? String(patch.summary).trim() : (linkedChapter.planSummary ?? linkedChapter.summary ?? ''),
        updatedAt: ts
      };
      if (opts.syncChapterTitle && patch.title !== undefined) {
        updatedChapter.title = String(patch.title).trim();
      }
      if (patch.volume !== undefined) updatedChapter.volume = String(patch.volume).trim();
      if (patch.summary !== undefined && (!linkedChapter.summary || linkedChapter.summary === linkedChapter.planSummary)) {
        updatedChapter.summary = String(patch.summary).trim();
      }
      await dbPut('chapters', updatedChapter, { existingOnly: true });
    }
    return { ok: true, generationKey: gKey, outlineId, chapterId: updatedChapter?.id || genRow.chapterId || null, preservedLegacyCount: legacyUnclassified.length, unclassifiedIds: legacyUnclassified.map(x => x.id) };
  };

  let res;
  if (!_db) {
    res = await runFallback();
  } else {
    res = await new Promise((resolve, reject) => {
      const tx = _db.transaction(['novels', 'outline', 'chapters'], 'readwrite');
      const novelStore = tx.objectStore('novels');
      const outlineStore = tx.objectStore('outline');
      const chapterStore = tx.objectStore('chapters');
      let resultPayload = null, referenceFailure;

      const novelReq = novelStore.get(nid);
      novelReq.onsuccess = () => {
        const novel = novelReq.result;
        if (!novel) { tx.abort(); return; }
        const outReq = outlineStore.index('novelId').getAll(nid);
        outReq.onsuccess = () => {
          const outlines = outReq.result || [];
          const chReq = chapterStore.index('novelId').getAll(nid);
          chReq.onsuccess = () => {
            const chapters = chReq.result || [];
            try { validateReferences(chapters,outlines); } catch (error) {referenceFailure=error;tx.abort();return;}
            const { legacyUnclassified } = inspectOutlineNodes(outlines);

            const gen = novel.generation && typeof novel.generation === 'object'
              ? { ...novel.generation, chapters: Array.isArray(novel.generation.chapters) ? novel.generation.chapters.map(x => ({ ...x })) : [] }
              : { chapters: [] };
            let genRow = gen.chapters.find(x => x.key === gKey);
            if (!genRow) {
              genRow = {
                key: gKey,
                title: String(patch.title || '').trim(),
                summary: String(patch.summary || '').trim(),
                status: patch.status || 'pending',
                content: '',
                chapterId: patch.chapterId ?? null
              };
              gen.chapters.push(genRow);
            } else {
              if (patch.title !== undefined) genRow.title = String(patch.title).trim();
              if (patch.summary !== undefined) genRow.summary = String(patch.summary).trim();
              if (patch.status !== undefined) genRow.status = patch.status;
              if (patch.chapterId !== undefined) genRow.chapterId = patch.chapterId;
            }
            markGenerationDependencies(novel.generation || {}, gen);
            novelStore.put({ ...novel, generation: gen, updatedAt: ts });

            const chapterNode = outlines.find(o => o.generationKey === gKey);
            const orderNum = Number(patch.orderNum) || Number(chapterNode?.orderNum) || (gen.chapters.findIndex(x => x.key === gKey) + 1) || (outlines.length + 1);
            const outlinePayload = {
              ...(chapterNode || {}),
              novelId: nid,
              generationKey: gKey,
              level: 'chapter',
              chapterId: patch.chapterId ?? genRow.chapterId ?? chapterNode?.chapterId ?? null,
              outlineId: patch.outlineId !== undefined ? patch.outlineId : (chapterNode?.outlineId ?? null),
              title: patch.title !== undefined ? String(patch.title).trim() : (chapterNode?.title || genRow.title || ''),
              summary: patch.summary !== undefined ? String(patch.summary).trim() : (chapterNode?.summary || genRow.summary || ''),
              volume: patch.volume !== undefined ? String(patch.volume).trim() : (chapterNode?.volume || ''),
              orderNum,
              status: patch.outlineStatus || chapterNode?.status || (genRow.status === 'done' ? 'done' : 'planned'),
              origin: chapterNode?.origin || patch.origin || 'user_edit',
              authority: chapterNode?.authority || patch.authority || 'user_confirmed',
              createdAt: chapterNode?.createdAt || ts,
              updatedAt: ts
            };
            let outWriteReq;
            if (chapterNode?.id) {
              outWriteReq = outlineStore.put({ ...outlinePayload, id: chapterNode.id });
            } else {
              outWriteReq = outlineStore.add(outlinePayload);
            }

            const linkedChapter = chapters.find(c => c.generationKey === gKey || (genRow.chapterId && c.id === genRow.chapterId));
            if (linkedChapter && opts.syncChapter !== false) {
              const updatedChapter = {
                ...linkedChapter,
                generationKey: gKey,
                planSummary: patch.summary !== undefined ? String(patch.summary).trim() : (linkedChapter.planSummary ?? linkedChapter.summary ?? ''),
                updatedAt: ts
              };
              if (opts.syncChapterTitle && patch.title !== undefined) {
                updatedChapter.title = String(patch.title).trim();
              }
              if (patch.volume !== undefined) updatedChapter.volume = String(patch.volume).trim();
              if (patch.summary !== undefined && (!linkedChapter.summary || linkedChapter.summary === linkedChapter.planSummary)) {
                updatedChapter.summary = String(patch.summary).trim();
              }
              chapterStore.put(updatedChapter);
            }

            outWriteReq.onsuccess = () => {
              resultPayload = {
                ok: true,
                generationKey: gKey,
                outlineId: outWriteReq.result,
                chapterId: linkedChapter?.id || genRow.chapterId || null,
                preservedLegacyCount: legacyUnclassified.length,
                unclassifiedIds: legacyUnclassified.map(x => x.id)
              };
            };
          };
        };
      };
      tx.oncomplete = () => resolve(resultPayload);
      tx.onabort = () => reject(referenceFailure || tx.error || new Error('同步章节细纲事务被中断。'));
      tx.onerror = () => reject(tx.error || new Error('同步章节细纲失败。'));
    });
  }

  if (S.novel?.id === nid) {
    S.novel = await dbGet('novels', nid) || S.novel;
    const loaded = await readNovelData(nid);
    if (S.novel?.id === nid) applyNovelData(loaded, true);
  }
  return res;
}

async function reorderChapters(novelId, orderedChapterIds) {
  const nid = Number(novelId || S.novel?.id);
  if (!nid || !Array.isArray(orderedChapterIds)) throw new Error('重排章节需要有效的 novelId 和章节 ID 列表。');
  if (typeof flushEditor === 'function') await flushEditor();

  const existingChapters = await dbBy('chapters', 'novelId', nid);
  const allIds = existingChapters.map(c => c.id);
  return queueMultiChapterWrite(allIds, async () => {
    const ts = now();
    const orderRank = new Map();
    orderedChapterIds.map(Number).forEach((id, idx) => orderRank.set(id, idx + 1));

    const applyReorder = (novel, chapters, outlines) => {
      const sorted = [...chapters].sort((a, b) => {
        const ra = orderRank.has(a.id) ? orderRank.get(a.id) : (Number(a.orderNum) || 999999) + 10000;
        const rb = orderRank.has(b.id) ? orderRank.get(b.id) : (Number(b.orderNum) || 999999) + 10000;
        return ra - rb || a.id - b.id;
      });
      const updatedChapters = sorted.map((ch, idx) => ({
        ...ch,
        orderNum: idx + 1,
        updatedAt: ts
      }));

      const chByKey = new Map();
      const chById = new Map();
      updatedChapters.forEach(ch => {
        chById.set(ch.id, ch);
        if (ch.generationKey) chByKey.set(ch.generationKey, ch);
      });

      let updatedNovel = null;
      if (novel && novel.generation && Array.isArray(novel.generation.chapters)) {
        const genChapters = [...novel.generation.chapters].map(row => ({ ...row }));
        genChapters.sort((a, b) => {
          const ca = (a.key && chByKey.get(a.key)) || (a.chapterId && chById.get(a.chapterId));
          const cb = (b.key && chByKey.get(b.key)) || (b.chapterId && chById.get(b.chapterId));
          const oa = ca ? ca.orderNum : 999999;
          const ob = cb ? cb.orderNum : 999999;
          return oa - ob;
        });
        updatedNovel = { ...novel, generation: { ...novel.generation, chapters: genChapters }, updatedAt: ts };
      } else if (novel) {
        updatedNovel = { ...novel, updatedAt: ts };
      }

      const updatedOutlines = [];
      for (const node of outlines) {
        if (classifyOutlineNode(node) !== 'chapter') continue;
        const matched = (node.generationKey && chByKey.get(node.generationKey)) || (node.chapterId && chById.get(node.chapterId));
        if (matched && node.orderNum !== matched.orderNum) {
          updatedOutlines.push({ ...node, orderNum: matched.orderNum, updatedAt: ts });
        }
      }
      return { updatedNovel, updatedChapters, updatedOutlines };
    };

    if (!_db) {
      const novel = await dbGet('novels', nid);
      const chapters = await dbBy('chapters', 'novelId', nid);
      const outlines = await dbBy('outline', 'novelId', nid);
      const { updatedNovel, updatedChapters, updatedOutlines } = applyReorder(novel, chapters, outlines);
      if (updatedNovel) await dbPut('novels', updatedNovel);
      for (const ch of updatedChapters) await dbPut('chapters', ch);
      for (const o of updatedOutlines) await dbPut('outline', o);
    } else {
      await new Promise((resolve, reject) => {
        const tx = _db.transaction(['novels', 'chapters', 'outline'], 'readwrite');
        const novelStore = tx.objectStore('novels');
        const chapterStore = tx.objectStore('chapters');
        const outlineStore = tx.objectStore('outline');
        const nReq = novelStore.get(nid);
        nReq.onsuccess = () => {
          const cReq = chapterStore.index('novelId').getAll(nid);
          cReq.onsuccess = () => {
            const oReq = outlineStore.index('novelId').getAll(nid);
            oReq.onsuccess = () => {
              const { updatedNovel, updatedChapters, updatedOutlines } = applyReorder(nReq.result, cReq.result || [], oReq.result || []);
              if (updatedNovel) novelStore.put(updatedNovel);
              for (const ch of updatedChapters) chapterStore.put(ch);
              for (const o of updatedOutlines) outlineStore.put(o);
            };
          };
        };
        tx.oncomplete = () => resolve(true);
        tx.onabort = () => reject(tx.error || new Error('章节重排事务被中断。'));
        tx.onerror = () => reject(tx.error || new Error('章节重排失败。'));
      });
    }

    if (S.novel?.id === nid) {
      S.novel = await dbGet('novels', nid) || S.novel;
      const loaded = await readNovelData(nid);
      if (S.novel?.id === nid) applyNovelData(loaded, true);
    }
    return true;
  });
}

function _batchProvenance(d) {
  const evidence=(Array.isArray(d.evidence)?d.evidence:[]).map(e=>{
    const row={};
    for (const field of ['sourceChapterIndex','sourceChapterId','sourceQuote','sourceStart','sourceEnd']) {
      if (e[field]===undefined) continue;
      if (field==='sourceQuote') {if(typeof e[field]==='string')row[field]=e[field];}
      else if (Number.isInteger(e[field])&&e[field]>=0) row[field]=e[field];
    }
    return row;
  });
  return {...(Array.isArray(d.evidence)?{evidence}:{}),...(d.sourceChapterId==null?{}:{sourceChapterId:Number(d.sourceChapterId)})};
}

function _evaluateAndApplyBatchInMemory(state, nid, batchId, selectedIds, atomicMode, ts, dirtyChapterIds, review={}) {
  const conflicts = [];
  const appliedIds = [];
  const rebasedIds = [];
  const appliedRanges = [];
  const updatedChapters = new Map();
  const updatedEntities = new Map();
  const addedEntities = [];
  const updatedOutlines = new Map();
  const addedOutlines = [];
  const updatedNotes = new Map(), addedNotes = [], updatedTimeline = new Map(), addedTimeline = [];
  const updatedDrafts = new Map();
  const newRevisions = [];

  const draftsById = new Map(state.drafts.map(d => [d.id, d]));
  const selectedDrafts = [];
  for (const id of new Set(selectedIds)) {
    const d = draftsById.get(id);
    if (!d || d.novelId !== nid) {
      conflicts.push({ draftId: id, reason: 'missing_draft', message: '未找到待采纳草稿或所属作品不匹配。' });
      continue;
    }
    if (batchId && d.batchId && d.batchId !== batchId) {
      conflicts.push({ draftId: id, reason: 'batch_mismatch', message: '草稿批次标识不匹配。' });
      continue;
    }
    if (d.status === 'adopted' || d.adoptedAt || d.payload?.applied) continue;
    if (d.status === 'discarded' || d.status === 'rejected') {
      conflicts.push({ draftId: id, reason: 'inactive_draft', message: '草稿已丢弃，不能采纳。' });
      continue;
    }
    const textChanged=review.expectedDraftTexts&&Object.hasOwn(review.expectedDraftTexts,id)&&String(d.text??'')!==String(review.expectedDraftTexts[id]??'');
    const draftChanged=review.expectedDrafts&&Object.hasOwn(review.expectedDrafts,id)&&!_agentEqual(d,review.expectedDrafts[id]);
    if(textChanged||draftChanged){conflicts.push({draftId:id,chapterId:Number(d.chapterId??(d.targetStore==='chapters'?d.targetId:0))||undefined,reason:'draft_cas_mismatch',message:'候选内容已变化，请重新审核。'});continue;}
    if (['title','text','chapterTitle','entityKind','kind','level','volume','origin','expectedBody','expectedDescription','expectedSummary'].some(k=>d[k]!=null&&typeof d[k]!=='string')) {
      conflicts.push({draftId:d.id,reason:'invalid_field',message:'候选文字字段格式无效。'}); continue;
    }
    if (!state.novel || state.novel.archived) {
      conflicts.push({draftId:d.id,reason:'missing_novel',message:'原作品不存在或已撤销。'}); continue;
    }
    const sources = [d.sourceChapterId, ...(Array.isArray(d.evidence) ? d.evidence.map(e => e.sourceChapterId) : [])].filter(x => x != null);
    if (sources.some(cid => !state.chapters.some(ch => ch.id === Number(cid) && ch.novelId === nid))) {
      conflicts.push({draftId:d.id,reason:'source_mismatch',message:'来源章节不存在或属于另一作品。'}); continue;
    }
    const staleEvidence = (Array.isArray(d.evidence)?d.evidence:[]).some(e => {
      const chapter=state.chapters.find(ch=>ch.id===Number(e.sourceChapterId ?? d.sourceChapterId));
      if (!chapter) return true;
      const text=String(chapter.content || '');
      if (e.sourceStart!=null || e.sourceEnd!=null) return !Number.isInteger(e.sourceStart)||!Number.isInteger(e.sourceEnd)||e.sourceStart<0||e.sourceEnd<e.sourceStart||e.sourceEnd>text.length||
        (e.sourceQuote!=null && text.slice(e.sourceStart,e.sourceEnd)!==e.sourceQuote);
      return e.sourceQuote!=null && (typeof e.sourceQuote!=='string'||!text.includes(e.sourceQuote));
    });
    if (staleEvidence) {conflicts.push({draftId:d.id,reason:'stale_evidence',message:'来源原文已改变，候选证据已过期。'});continue;}
    selectedDrafts.push(d);
  }

  const chapterDraftsMap = new Map();
  const otherDrafts = [];
  for (const d of selectedDrafts) {
    const targetStore = d.targetStore || (d.chapterId != null || d.intent === 'revision' || d.kind === 'chapter_edit' ? 'chapters' : (d.kind === 'outline' ? 'outline' : 'entities'));
    if (!['chapters','entities','outline','notes','timeline'].includes(targetStore)) {
      conflicts.push({draftId:d.id,reason:'invalid_store',message:'不支持的采纳目标。'}); continue;
    }
    if (targetStore === 'chapters') {
      const cid = Number(d.chapterId ?? d.targetId);
      if (!chapterDraftsMap.has(cid)) chapterDraftsMap.set(cid, []);
      chapterDraftsMap.get(cid).push(d);
    } else {
      otherDrafts.push({ draft: d, targetStore });
    }
  }

  const chaptersById = new Map(state.chapters.map(c => [c.id, { ...c }]));
  for (const [cid, draftsForCh] of chapterDraftsMap.entries()) {
    const ch = chaptersById.get(cid);
    if (!ch || ch.novelId !== nid || _deletingChapters.has(cid)) {
      for (const d of draftsForCh) {
        conflicts.push({ draftId: d.id, chapterId: cid, reason: 'missing_chapter', message: '目标章节不存在或已删除。' });
      }
      continue;
    }
    if (dirtyChapterIds && dirtyChapterIds.has(cid)) {
      for (const d of draftsForCh) {
        conflicts.push({ draftId: d.id, chapterId: cid, reason: 'editor_dirty_conflict', message: '编辑器中存在未保存的并发修改。' });
      }
      continue;
    }

    const baseContent = String(ch.content ?? '');
    const baseVersion = Number(ch.contentVersion) || 1;
    const validRangeEdits = [];
    let fullReplaceDraft = null;

    const findAllOccurrences = (haystack, needle) => {
      if (!needle) return [];
      const hits = [];
      for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, at + 1)) {
        hits.push(at);
        if (hits.length > 2) break;
      }
      return hits;
    };

    // Safe Rebase: only when review.allowSafeRebase === true and author edited elsewhere in the same chapter,
    // relocate the untouched snippet strictly via unique context anchors.
    const trySafeRebaseRange = (draft) => {
      if (review.allowSafeRebase !== true) return null;
      const snippet = draft.originalSnippet !== undefined ? String(draft.originalSnippet) : '';
      if (!snippet || !Number.isInteger(draft.start) || !Number.isInteger(draft.end) || draft.end <= draft.start) return null;
      const before = String(draft.contextBefore || '');
      const after = String(draft.contextAfter || '');
      if (before || after) {
        const anchored = before + snippet + after;
        const hits = findAllOccurrences(baseContent, anchored);
        if (hits.length === 1) {
          const start = hits[0] + before.length;
          return { start, end: start + snippet.length };
        }
        if (before.length >= 6 && snippet.length >= 8) {
          const leftHits = findAllOccurrences(baseContent, before + snippet);
          if (leftHits.length === 1) {
            const start = leftHits[0] + before.length;
            return { start, end: start + snippet.length };
          }
        }
        if (after.length >= 6 && snippet.length >= 8) {
          const rightHits = findAllOccurrences(baseContent, snippet + after);
          if (rightHits.length === 1) {
            const start = rightHits[0];
            return { start, end: start + snippet.length };
          }
        }
      }
      if (snippet.length >= 16) {
        const hits = findAllOccurrences(baseContent, snippet);
        const origHits = draft.expectedContent != null ? findAllOccurrences(String(draft.expectedContent), snippet) : hits;
        if (hits.length === 1 && origHits.length === 1) {
          return { start: hits[0], end: hits[0] + snippet.length };
        }
      }
      return null;
    };

    for (const d of draftsForCh) {
      let effectiveDraft = d;
      const hashMismatch = !!(d.baseRevisionHash && contentFingerprint(baseContent) !== d.baseRevisionHash);
      const versionMismatch = !!(d.expectedVersion != null && Number(d.expectedVersion) !== baseVersion);
      const contentMismatch = !!(d.expectedContent != null && baseContent !== String(d.expectedContent));

      if (hashMismatch || versionMismatch || contentMismatch) {
        const rebased = trySafeRebaseRange(d);
        if (rebased) {
          effectiveDraft = { ...d, start: rebased.start, end: rebased.end, _rebased: true };
        } else {
          if (hashMismatch) {
            conflicts.push({ draftId: d.id, chapterId: cid, reason: 'cas_hash_mismatch', message: '章节正文版本已发生变化（哈希不匹配）。' });
          } else if (versionMismatch) {
            conflicts.push({ draftId: d.id, chapterId: cid, reason: 'cas_version_mismatch', message: '章节版本号已发生变化。' });
          } else {
            conflicts.push({ draftId: d.id, chapterId: cid, reason: 'cas_content_mismatch', message: '章节原文已发生变化，请重新生成或刷新。' });
          }
          continue;
        }
      }

      const hasRange = Number.isInteger(effectiveDraft.start) && Number.isInteger(effectiveDraft.end);
      if ((effectiveDraft.start !== undefined || effectiveDraft.end !== undefined) && !hasRange) {
        conflicts.push({ draftId: d.id, chapterId: cid, reason: 'invalid_range', message: '选区起止位置必须同时为有效整数，原文未修改。' });
        continue;
      }
      if (hasRange) {
        if (effectiveDraft.start < 0 || effectiveDraft.end < effectiveDraft.start || effectiveDraft.end > baseContent.length) {
          conflicts.push({ draftId: d.id, chapterId: cid, reason: 'range_out_of_bounds', message: '选区范围超出当前章节长度。' });
          continue;
        }
        const expectedSlice = effectiveDraft.originalSnippet !== undefined
          ? String(effectiveDraft.originalSnippet)
          : (effectiveDraft.original !== undefined ? String(effectiveDraft.original).slice(effectiveDraft.start, effectiveDraft.end) : null);
        if (expectedSlice !== null && baseContent.slice(effectiveDraft.start, effectiveDraft.end) !== expectedSlice) {
          const rebased = !effectiveDraft._rebased ? trySafeRebaseRange(d) : null;
          if (rebased) {
            effectiveDraft = { ...d, start: rebased.start, end: rebased.end, _rebased: true };
          } else {
            conflicts.push({ draftId: d.id, chapterId: cid, reason: 'snippet_mismatch', message: '目标选区原文已被修改。' });
            continue;
          }
        }
        if (!effectiveDraft._rebased) {
          if (effectiveDraft.contextBefore && baseContent.slice(Math.max(0, effectiveDraft.start - effectiveDraft.contextBefore.length), effectiveDraft.start) !== effectiveDraft.contextBefore) {
            conflicts.push({ draftId: d.id, chapterId: cid, reason: 'context_before_mismatch', message: '选区前文锚点不匹配。' });
            continue;
          }
          if (effectiveDraft.contextAfter && baseContent.slice(effectiveDraft.end, effectiveDraft.end + effectiveDraft.contextAfter.length) !== effectiveDraft.contextAfter) {
            conflicts.push({ draftId: d.id, chapterId: cid, reason: 'context_after_mismatch', message: '选区后文锚点不匹配。' });
            continue;
          }
        }
        validRangeEdits.push(effectiveDraft);
      } else {
        if (fullReplaceDraft || validRangeEdits.length > 0) {
          conflicts.push({ draftId: d.id, chapterId: cid, reason: 'overlapping_full_replace', message: '同一章节不能同时应用多个全章替换或混用选区替换。' });
          continue;
        }
        fullReplaceDraft = effectiveDraft;
      }
    }

    if (fullReplaceDraft && validRangeEdits.length > 0) {
      for (const r of validRangeEdits) {
        conflicts.push({ draftId: r.id, chapterId: cid, reason: 'overlapping_full_replace', message: '同一章节存在全章替换冲突。' });
      }
      validRangeEdits.length = 0;
    }

    if (validRangeEdits.length > 1) {
      validRangeEdits.sort((a, b) => a.start - b.start || a.end - b.end);
      const nonOverlapping = [];
      for (const item of validRangeEdits) {
        const prev = nonOverlapping[nonOverlapping.length - 1];
        if (prev && item.start < prev.end) {
          conflicts.push({ draftId: item.id, chapterId: cid, reason: 'range_overlap', message: '同一章节内的多处修改选区发生重叠。' });
          if (atomicMode === 'all_or_nothing') break;
          continue;
        }
        nonOverlapping.push(item);
      }
      validRangeEdits.length = 0;
      validRangeEdits.push(...nonOverlapping);
    }

    // A chapter is the smallest atomic unit, even when other chapters may proceed.
    if (conflicts.some(c => c.chapterId === cid)) {
      if (atomicMode === 'all_or_nothing') break;
      continue;
    }
    if (atomicMode === 'all_or_nothing' && conflicts.length > 0) break;

    if (fullReplaceDraft) {
      const nextContent = String(fullReplaceDraft.text ?? fullReplaceDraft.replacement ?? '');
      if (nextContent !== baseContent) {
        newRevisions.push({ chapterId: cid, novelId: nid, content: baseContent, wordCount: wordCount(baseContent), at: ts - 1 });
        newRevisions.push({ chapterId: cid, novelId: nid, content: nextContent, wordCount: wordCount(nextContent), at: ts });
      }
      const nextHash = contentFingerprint(nextContent);
      const nextCh = {
        ...ch,
        title: fullReplaceDraft.chapterTitle || ch.title,
        content: nextContent,
        wordCount: wordCount(nextContent),
        aiTouched: true,
        contentVersion: baseVersion + 1,
        contentHash: nextHash,
        summaryStale: nextContent !== baseContent ? true : Boolean(ch.summaryStale),
        planDrift: (ch.planSyncedHash && nextHash !== ch.planSyncedHash) ? true : Boolean(ch.planDrift),
        updatedAt: ts
      };
      updatedChapters.set(cid, nextCh);
      updatedDrafts.set(fullReplaceDraft.id, { ...fullReplaceDraft, status: 'adopted', adoptedAt: ts, batchId: batchId || fullReplaceDraft.batchId || null });
      appliedIds.push(fullReplaceDraft.id);
    } else if (validRangeEdits.length > 0) {
      const ascending = [...validRangeEdits].sort((a, b) => a.start - b.start || a.end - b.end);
      let delta = 0;
      for (const edit of ascending) {
        const rep = String(edit.text ?? edit.replacement ?? '');
        const newStart = edit.start + delta;
        const newEnd = newStart + rep.length;
        appliedRanges.push({ chapterId: cid, draftId: edit.id, start: newStart, end: newEnd, oldStart: edit.start, oldEnd: edit.end, rebased: Boolean(edit._rebased) });
        delta += rep.length - (edit.end - edit.start);
      }
      const descending = [...validRangeEdits].sort((a, b) => b.start - a.start || b.end - a.end);
      let nextContent = baseContent;
      for (const edit of descending) {
        const rep = String(edit.text ?? edit.replacement ?? '');
        nextContent = nextContent.slice(0, edit.start) + rep + nextContent.slice(edit.end);
      }
      if (nextContent !== baseContent) {
        newRevisions.push({ chapterId: cid, novelId: nid, content: baseContent, wordCount: wordCount(baseContent), at: ts - 1 });
        newRevisions.push({ chapterId: cid, novelId: nid, content: nextContent, wordCount: wordCount(nextContent), at: ts });
      }
      const nextHash = contentFingerprint(nextContent);
      const nextCh = {
        ...ch,
        content: nextContent,
        wordCount: wordCount(nextContent),
        aiTouched: true,
        contentVersion: baseVersion + 1,
        contentHash: nextHash,
        summaryStale: nextContent !== baseContent ? true : Boolean(ch.summaryStale),
        planDrift: (ch.planSyncedHash && nextHash !== ch.planSyncedHash) ? true : Boolean(ch.planDrift),
        updatedAt: ts
      };
      updatedChapters.set(cid, nextCh);
      for (const edit of validRangeEdits) {
        const cleanEdit = { ...edit };
        const wasRebased = Boolean(cleanEdit._rebased);
        delete cleanEdit._rebased;
        updatedDrafts.set(edit.id, { ...cleanEdit, status: 'adopted', adoptedAt: ts, batchId: batchId || edit.batchId || null, ...(wasRebased ? { rebased: true } : {}) });
        appliedIds.push(edit.id);
        if (wasRebased) rebasedIds.push(edit.id);
      }
    }
  }

  if (atomicMode !== 'all_or_nothing' || conflicts.length === 0) {
    const entitiesById = new Map(state.entities.map(e => [e.id, { ...e }]));
    const outlinesById = new Map(state.outline.map(o => [o.id, { ...o }]));

    for (const { draft: d, targetStore } of otherDrafts) {
      if (targetStore === 'entities') {
        const targetId = d.entityId ?? d.targetId;
        if (targetId != null) {
          const existing = entitiesById.get(Number(targetId));
          if (!existing || existing.novelId !== nid) {
            conflicts.push({ draftId: d.id, entityId: targetId, reason: 'missing_entity', message: '目标设定条目不存在。' });
            continue;
          }
          if (d.expectedDescription !== undefined && String(existing.description || '') !== String(d.expectedDescription)) {
            conflicts.push({ draftId: d.id, entityId: targetId, reason: 'entity_cas_mismatch', message: '目标设定条目已被并发修改。' });
            continue;
          }
          const updated = {
            ...existing,
            ..._batchProvenance(d),
            name: d.title || existing.name,
            description: d.text !== undefined ? d.text : existing.description,
            authority: 'user_confirmed',
            status: 'confirmed',
            confirmedAt: ts,
            updatedAt: ts
          };
          entitiesById.set(existing.id, updated);
          updatedEntities.set(existing.id, updated);
        } else {
          addedEntities.push({
            novelId: nid,
            ..._batchProvenance(d),
            kind: d.entityKind || d.kind || 'character',
            name: String(d.title || '').trim(),
            role: '',
            description: String(d.text || '').trim(),
            detail: '',
            tags: [],
            aiMade: true,
            origin: d.origin || 'ai_generated',
            authority: 'user_confirmed',
            status: 'confirmed',
            confirmedAt: ts,
            compositionKey: d.id,
            createdAt: ts,
            updatedAt: ts
          });
        }
        updatedDrafts.set(d.id, { ...d, status: 'adopted', adoptedAt: ts, batchId: batchId || d.batchId || null });
        appliedIds.push(d.id);
      } else if (targetStore === 'notes' || targetStore === 'timeline') {
        const isNote = targetStore === 'notes', field = isNote ? 'body' : 'description';
        const map = isNote ? updatedNotes : updatedTimeline, added = isNote ? addedNotes : addedTimeline;
        const targetId = (isNote ? d.noteId : d.timelineId) ?? d.targetId;
        const existing = targetId == null ? null : (map.get(Number(targetId)) || (state[targetStore] || []).find(r => r.id === Number(targetId)));
        if (targetId != null && (!existing || existing.novelId !== nid)) {
          conflicts.push({draftId:d.id,reason:'missing_target',message:'目标资料不存在或作品不匹配。'}); continue;
        }
        if (!isNote && d.sourceChapterId==null && existing?.chapterId!=null && !state.chapters.some(ch=>ch.id===existing.chapterId&&ch.novelId===nid)) {
          conflicts.push({draftId:d.id,reason:'missing_source',message:'时间线来源章节不存在或不属于当前作品。'});continue;
        }
        const baseline = isNote ? d.expectedBody : d.expectedDescription;
        if (existing && baseline !== undefined && String(existing[field] || '') !== String(baseline)) {
          conflicts.push({draftId:d.id,reason:'target_cas_mismatch',message:'目标资料已被并发修改。'}); continue;
        }
        const row = {...(existing || {}),novelId:nid,title:String(d.title || existing?.title || ''),[field]:String(d.text ?? ''),
          origin:d.origin || existing?.origin || 'ai_extracted',authority:'user_confirmed',status:'confirmed',
          ..._batchProvenance(d),compositionKey:d.id,confirmedAt:ts,updatedAt:ts};
        if (d.sourceChapterId != null) row.sourceChapterId = Number(d.sourceChapterId);
        if (!isNote) {
          row.chapterId=d.sourceChapterId==null?(existing?.chapterId??null):Number(d.sourceChapterId);
          if(typeof d.patch?.time==='string')row.time=d.patch.time.slice(0,200);
          if(d.patch?.timestamp===null||Number.isFinite(d.patch?.timestamp))row.timestamp=d.patch.timestamp;
          if(row.chapterId!=null)row.chapter=state.chapters.find(ch=>ch.id===row.chapterId)?.title||existing?.chapter||'';
        }
        if (existing) map.set(existing.id,row); else added.push({...row,createdAt:ts});
        updatedDrafts.set(d.id,{...d,status:'adopted',adoptedAt:ts,batchId:batchId || d.batchId || null}); appliedIds.push(d.id);
      } else if (targetStore === 'outline') {
        const targetId = d.outlineId ?? d.targetId;
        if (targetId != null) {
          const existing = outlinesById.get(Number(targetId));
          if (!existing || existing.novelId !== nid) {
            conflicts.push({ draftId: d.id, outlineId: targetId, reason: 'missing_outline', message: '目标大纲节点不存在。' });
            continue;
          }
          if (d.expectedSummary !== undefined && String(existing.summary || '') !== String(d.expectedSummary)) {
            conflicts.push({ draftId: d.id, outlineId: targetId, reason: 'outline_cas_mismatch', message: '目标大纲节点已被并发修改。' });
            continue;
          }
          const updated = {
            ...existing,
            ..._batchProvenance(d),
            title: d.title || existing.title,
            summary: d.text !== undefined ? d.text : existing.summary,
            authority: 'user_confirmed',
            updatedAt: ts
          };
          outlinesById.set(existing.id, updated);
          updatedOutlines.set(existing.id, updated);
        } else {
          const nextOrder = Math.max(0, ...[...outlinesById.values()].map(o => Number(o.orderNum) || 0)) + addedOutlines.length + 1;
          addedOutlines.push({
            novelId: nid,
            ..._batchProvenance(d),
            title: String(d.title || '').trim(),
            summary: String(d.text || '').trim(),
            volume: d.volume || '',
            level: d.level || 'beat',
            orderNum: nextOrder,
            status: 'planned',
            origin: d.origin || 'ai_generated',
            authority: 'user_confirmed',
            compositionKey: d.id,
            createdAt: ts,
            updatedAt: ts
          });
        }
        updatedDrafts.set(d.id, { ...d, status: 'adopted', adoptedAt: ts, batchId: batchId || d.batchId || null });
        appliedIds.push(d.id);
      }
    }
  }

  return {
    conflicts,
    appliedIds,
    rebasedIds,
    appliedRanges,
    updatedChapters,
    updatedEntities,
    addedEntities,
    updatedOutlines,
    addedOutlines,
    updatedNotes, addedNotes, updatedTimeline, addedTimeline,
    updatedDrafts,
    newRevisions
  };
}

async function commitBatchAdoption(novelId, batchId, selectedDraftIds, opts = {}) {
  const nid = Number(novelId || S.novel?.id);
  const selectedIds = [...new Set((Array.isArray(selectedDraftIds) ? selectedDraftIds : []).map(Number).filter(Boolean))];
  const atomicMode = opts.atomicMode === 'per_item' ? 'per_item' : 'all_or_nothing';
  if (!nid || !selectedIds.length) {
    return { ok: true, aborted: false, appliedIds: [], conflicts: [], receiptId:null };
  }

  // Coordinate with active editor before locking chapters:
  // If opts.flushActiveEditor is explicitly false, we check dirty state as a conflict;
  // otherwise we flush the editor so any user edit is persisted and participates in CAS verification.
  const dirtyChapterIds = new Set();
  if (opts.flushActiveEditor === false) {
    if (S.chapter && typeof isEditorDirty === 'function' && isEditorDirty(S.chapter.id)) {
      dirtyChapterIds.add(S.chapter.id);
    }
  } else if (typeof flushEditor === 'function') {
    await flushEditor();
  }

  const allDraftsPre = await dbBy('drafts', 'novelId', nid);
  const targetChapterIds = [];
  for (const id of selectedIds) {
    const d = allDraftsPre.find(item => item.id === id);
    if (d && (d.chapterId != null || d.targetStore === 'chapters' || d.intent === 'revision')) {
      const cid = Number(d.chapterId ?? d.targetId);
      if (cid) targetChapterIds.push(cid);
    }
  }

  return queueMultiChapterWrite(targetChapterIds, async () => {
    // Re-check dirty editor state inside the chapter write lock
    if (S.chapter && typeof isEditorDirty === 'function' && isEditorDirty(S.chapter.id)) {
      dirtyChapterIds.add(S.chapter.id);
    }
    const ts = now();
    let planResult = null;
    let receiptId = null;
    let aborted = false;
    let evaluatedVersions = new Map();
    const evaluate = state => {
      // Input can arrive during the asynchronous IDB reads, after entering the lock.
      for (const cid of targetChapterIds) {
        if (typeof isEditorDirty === 'function' && isEditorDirty(cid)) dirtyChapterIds.add(cid);
      }
      evaluatedVersions = new Map(_chapterVersions);
      return _evaluateAndApplyBatchInMemory(state, nid, batchId, selectedIds, atomicMode, ts, dirtyChapterIds, opts);
    };

    await _agentTransaction(['novels','chapters','entities','notes','timeline','outline','revisions','drafts'], async tx => {
      const state = {novel:await _agentRequest(tx.objectStore('novels').get(nid))};
      for (const table of ['chapters','entities','notes','timeline','outline','drafts']) state[table] = await _agentRequest(tx.objectStore(table).index('novelId').getAll(nid));
      planResult = evaluate(state);
      if (atomicMode === 'all_or_nothing' && planResult.conflicts.length) { aborted = true; return; }
      const changes = [];
      for (const [store,updated,added] of [
        ['chapters',planResult.updatedChapters,[]],['entities',planResult.updatedEntities,planResult.addedEntities],
        ['outline',planResult.updatedOutlines,planResult.addedOutlines],['notes',planResult.updatedNotes,planResult.addedNotes],
        ['timeline',planResult.updatedTimeline,planResult.addedTimeline],['drafts',planResult.updatedDrafts,[]]]) {
        for (const row of updated.values()) {
          const before = state[store].find(r => r.id === row.id);
          await _agentRequest(tx.objectStore(store).put(row));
          changes.push(_agentChange(store,before,row));
        }
        for (const row of added) {
          const id = await _agentRequest(tx.objectStore(store).add(row));
          changes.push(_agentChange(store,null,{...row,id}));
        }
      }
      for (const revision of planResult.newRevisions) await _agentRequest(tx.objectStore('revisions').add(revision));
      for (const cid of planResult.updatedChapters.keys()) {
        const revisions = await _agentRequest(tx.objectStore('revisions').index('chapterId').getAll(cid));
        revisions.sort((a,b)=>(b.at||0)-(a.at||0)||(b.id||0)-(a.id||0));
        for (const old of revisions.slice(40)) tx.objectStore('revisions').delete(old.id);
      }
      if (planResult.appliedIds.length) {
        const owner=_agentEntityImpact(state.novel,changes,ts);
        if(owner.generation!==state.novel.generation)changes.push(_agentChange('novels',state.novel,owner));
        receiptId = await _agentSaveReceipt(tx,nid,null,changes,'batch-receipt',{batchId:batchId || null});
        await _agentRequest(tx.objectStore('novels').put(owner));
      }
    });

    if (aborted) {
      return {
        ok: false,
        aborted: true,
        appliedIds: [],
        receiptId: null,
        conflicts: planResult ? planResult.conflicts : []
      };
    }

    // Post-commit synchronization with in-memory S and active editor (#w-body)
    for (const [cid, updatedCh] of planResult.updatedChapters.entries()) {
      // A later input event may run after put succeeds but before tx.oncomplete.
      // Leave that buffer and its queued save intact; the refresh also preserves it.
      if ((_chapterVersions.get(cid) || 0) !== (evaluatedVersions.get(cid) || 0) ||
          (typeof isEditorDirty === 'function' && isEditorDirty(cid))) continue;
      if (typeof cancelEditorSave === 'function') cancelEditorSave(cid);
      if (S.novel?.id === nid && Array.isArray(S.chapters)) {
        const inMem = S.chapters.find(c => c.id === cid);
        if (inMem) {
          Object.assign(inMem, updatedCh);
          chapterChanged(inMem);
        } else {
          chapterChanged(updatedCh);
        }
      } else {
        chapterChanged(updatedCh);
      }
      if (S.novel?.id === nid && S.chapter?.id === cid) {
        Object.assign(S.chapter, updatedCh);
        if (S.view === 'write' && typeof document !== 'undefined') {
          const bodyEl = $('#w-body');
          if (bodyEl) {
            const prevTop = bodyEl.scrollTop;
            bodyEl.value = updatedCh.content;
            bodyEl.scrollTop = prevTop;
          }
          const titleEl = $('#w-title');
          if (titleEl) titleEl.value = updatedCh.title;
          const sumEl = $('#w-summary');
          if (sumEl) sumEl.value = updatedCh.summary || '';
          trackEditorChapter(S.chapter, true);
        }
        if (typeof updateEditorSaved === 'function') updateEditorSaved(S.chapter);
        if (typeof refreshChapterUI === 'function') refreshChapterUI(S.chapter);
      }
    }

    if (S.novel?.id === nid) {
      const loaded = await readNovelData(nid);
      if (S.novel?.id === nid) applyNovelData(loaded, true);
      if (typeof computeStats === 'function') computeStats(nid);
    } else {
      const chapters = await dbBy('chapters', 'novelId', nid);
      S.counts[nid] = { ch: chapters.length, wc: chapters.reduce((n, c) => n + wordCount(c.content), 0) };
    }

    return {
      ok: planResult.conflicts.length === 0,
      aborted: false,
      appliedIds: planResult.appliedIds,
      rebasedIds: planResult.rebasedIds || [],
      appliedRanges: planResult.appliedRanges || [],
      receiptId,
      conflicts: planResult.conflicts
    };
  });
}

async function deleteChapter(ch) {
  const wasDirty = typeof isEditorDirty === 'function' && isEditorDirty(ch.id);
  _deletingChapters.add(ch.id);
  if (typeof cancelEditorSave === 'function') cancelEditorSave(ch.id);
  chapterChanged(ch);
  try {
    await queueChapterWrite(ch.id, async () => {
      await dbDel('chapters', ch.id);
      for (const rev of await dbBy('revisions', 'chapterId', ch.id)) await dbDel('revisions', rev.id);
      await touchNovel(ch.novelId);
    });
  } catch (error) {
    if (wasDirty && typeof scheduleSave === 'function') scheduleSave(ch);
    throw error;
  } finally {
    _deletingChapters.delete(ch.id);
  }
}

async function snapshot(ch) {
  if (!ch || !ch.content) return;
  const revs = await dbBy('revisions', 'chapterId', ch.id);
  if (revs.length) {
    revs.sort((a, b) => (b.at || 0) - (a.at || 0) || b.id - a.id);
    if (revs[0].content === ch.content) return;
  }
  await dbAdd('revisions', {
    chapterId: ch.id, novelId: ch.novelId,
    content: ch.content, wordCount: ch.wordCount, at: now()
  });
  // 每章保留最近 40 个快照
  const all = (await dbBy('revisions', 'chapterId', ch.id)).sort((a, b) => (b.at || 0) - (a.at || 0) || b.id - a.id);
  for (const old of all.slice(40)) await dbDel('revisions', old.id);
}

async function loadPrompts() {
  S.prompts = await dbAll('prompts');
  // 内置库定义在 02d-prompt-library.js；缺失的条目按名称补齐，不覆盖用户修改
  if (typeof syncBuiltinPrompts === 'function') await syncBuiltinPrompts();
}

/* ---------- 导出 / 导入 ---------- */
function backupConversationMessages(messages) {
  if (!Array.isArray(messages)) return [];
  return messages.filter(message=>message && ['user','agent'].includes(message.role) &&
    (typeof message.text==='string' && message.text.trim() || typeof message.note==='string' && message.note.trim()))
    .map(message=>({role:message.role,text:typeof message.text==='string'?message.text:'',
      ...(typeof message.note==='string'?{note:message.note}:{}),at:Number.isFinite(message.at)?message.at:0}));
}

async function exportAll() {
  if (typeof flushEditor === 'function') await flushEditor();
  if (S.view === 'generation' && typeof flowSaveForm === 'function') await flowSaveForm();
  if (typeof agentFlushConversations === 'function') await agentFlushConversations();
  const backup = { version: DB_VER, at: now(), data: {} };
  const stores = Object.keys(STORES).filter(key => key !== 'settings');
  return new Promise((resolve, reject) => {
    const tx = _db.transaction([...stores,'settings'], 'readonly');
    const conversations = new Map();
    for (const store of stores) {
      const read = tx.objectStore(store).getAll();
      read.onsuccess = () => { backup.data[store] = read.result || []; };
    }
    const settings=tx.objectStore('settings'), keys=settings.getAllKeys();
    keys.onsuccess=()=>{
      for(const key of keys.result){
        const match=/^agent:chat:(\d+)(:archive)?$/.exec(key);
        if(!match)continue;
        const novelId=Number(match[1]), row=conversations.get(novelId)||{novelId,messages:[],archive:[]};
        conversations.set(novelId,row);
        const read=settings.get(key);
        read.onsuccess=()=>{
          if(match[2])row.archive=(Array.isArray(read.result?.v)?read.result.v:[]).map(thread=>
            ({at:Number.isFinite(thread?.at)?thread.at:0,messages:backupConversationMessages(thread?.messages)})).filter(thread=>thread.messages.length);
          else row.messages=backupConversationMessages(read.result?.v?.messages);
        };
      }
    };
    tx.oncomplete = () => {
      const owners=new Set(backup.data.novels.map(n=>n.id));
      const rows=[...conversations.values()].filter(row=>owners.has(row.novelId) && (row.messages.length||row.archive.length));
      if(rows.length)backup.data.conversations=rows;
      resolve(backup);
    };
    tx.onabort = () => reject(tx.error || new Error('备份读取被中断，请重试。'));
    tx.onerror = () => reject(tx.error || new Error('无法读取完整备份。'));
  });
}

function downloadJSON(obj, filename) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function downloadText(text, filename, mime = 'text/plain') {
  const blob = new Blob(['\ufeff' + text], { type: mime + ';charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
/* Agent writes share the same database transaction with their durable receipt. */
function _agentRequest(request) {
  return new Promise((resolve,reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('事务读取失败。'));
  });
}
function _agentTransaction(stores, work) {
  return new Promise((resolve,reject) => {
    const tx = _db.transaction([...new Set(stores)],'readwrite');
    let result, failure;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure || tx.error || new Error('事务中断，原数据未改变。'));
    Promise.resolve().then(() => work(tx)).then(value => { result=value; }, error => {
      failure=error; try { tx.abort(); } catch (_) { reject(error); }
    });
  });
}
function _agentSnapshot(store,row) { return row == null ? null : {...structuredClone(row),store}; }
function _agentChange(store,before,after) { return {store,id:(after || before).id,before:_agentSnapshot(store,before),after:_agentSnapshot(store,after)}; }
function _agentRow(snapshot) { if (!snapshot) return null; const row=structuredClone(snapshot); delete row.store; return row; }
function _agentComparable(value) {
  if (Array.isArray(value)) return value.map(_agentComparable);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).filter(k=>k!=='updatedAt'&&k!=='store'&&value[k]!==undefined).sort().map(k=>[k,_agentComparable(value[k])]));
}
function _agentEqual(a,b) { return JSON.stringify(_agentComparable(a))===JSON.stringify(_agentComparable(b)); }
function _agentEntityImpact(owner,changes,stamp=now()) {
  const names=[...new Set(changes.filter(c=>c.store==='entities'&&!_agentEqual(c.before,c.after)).flatMap(c=>[c.before?.name,c.after?.name]).filter(Boolean))];
  if(!names.length||!owner.generation?.chapters?.length)return {...owner,updatedAt:stamp};
  const generation=structuredClone(owner.generation);
  markGenerationDependencies(owner.generation,generation,{dependencyChange:{names}});
  return {...owner,generation,updatedAt:stamp};
}
async function _agentSaveReceipt(tx,novelId,operationKey,changes,intent='agent-receipt',extra={}) {
  const unique=new Map();
  for (const change of changes) {
    const key=change.store+':'+change.id,first=unique.get(key);
    unique.set(key,first?{...first,after:change.after}:change);
  }
  changes=[...unique.values()];
  return await _agentRequest(tx.objectStore('drafts').add({novelId,intent,operationKey,status:'applied',
    title:intent==='batch-receipt'?'批量采纳回执':'创作助手操作回执',payload:{changes},records:changes.filter(c=>c.store!=='drafts').map(c=>({store:c.store,id:c.id})),
    createdAt:now(),updatedAt:now(),...extra}));
}
const AGENT_MUTATION_FIELDS = {
  novels:['title','genre','description','premise','generation'],
  entities:['kind','name','role','description','detail','tags','attributes','worldFacts','stateHistory'],
  notes:['title','body','tags','color','pinned'],
  ideas:['title','text','content','tags','status'],
  outline:['title','summary','volume','level','orderNum','status'],
  chapters:['title','summary','planSummary','status','volume','orderNum']
};
const AGENT_GENERATION_FIELDS = ['seed','instructions','chapterCount','chapterWords','setting','outline','styleId','perspective','pace','styleStrength','heroineCount','supportingCount','plotPace','villainType','villainDescription','ending','tags'];
function _agentSafeValue(value,depth=0) {
  if (depth>12) throw new Error('字段嵌套过深。');
  if (value===null || ['string','boolean'].includes(typeof value)) return value;
  if (typeof value==='number' && Number.isFinite(value)) return value;
  if (Array.isArray(value)) return value.map(v=>_agentSafeValue(v,depth+1));
  if (value && typeof value==='object') {
    const out={};
    for (const [key,child] of Object.entries(value)) {
      if (['__proto__','prototype','constructor','novelId','authority','permissions','permission','origin','store'].includes(key)) throw new Error('字段不允许包含权限或对象注入。');
      out[key]=_agentSafeValue(child,depth+1);
    }
    return out;
  }
  throw new Error('字段类型无效。');
}
function _agentValidatePatch(store,patch,previous,expected) {
  if (!AGENT_MUTATION_FIELDS[store] || !patch || typeof patch!=='object' || Array.isArray(patch)) throw new Error('修改的数据表或字段无效。');
  const out={};
  for (const [key,value] of Object.entries(patch)) {
    if (!AGENT_MUTATION_FIELDS[store].includes(key)) throw new Error('不允许修改字段：'+key+'（正文必须通过候选采纳）。');
    if (key==='generation') {
      if (!value || typeof value!=='object' || Array.isArray(value)) throw new Error('generation 字段格式无效。');
      const generation=structuredClone(previous?.generation || {});
      for (const [field,child] of Object.entries(value)) {
        if (field==='chapters') {
          if (!expected || !Object.prototype.hasOwnProperty.call(expected,'generation')) throw new Error('修改章节规划必须提供 generation 基线。');
          const old=previous?.generation?.chapters;
          if (!Array.isArray(child)||!Array.isArray(old)||child.length!==old.length) throw new Error('章节规划身份或数量不匹配。');
          generation.chapters=child.map((row,index)=>{
            const base=old[index];
            if (!row || typeof row!=='object'||Array.isArray(row)||row.key!==base.key||row.chapterId!==base.chapterId) throw new Error('章节规划身份或顺序不匹配。');
            const keys=new Set([...Object.keys(base),...Object.keys(row)]);
            for (const key of keys) {
              if (['title','summary','volume'].includes(key)) {if (row[key]!==undefined && typeof row[key]!=='string') throw new Error('章节规划文字字段无效。');}
              else if (!_agentEqual(row[key],base[key])) throw new Error('不允许修改章节规划字段：'+key);
            }
            return structuredClone(row);
          });
          continue;
        }
        if (!AGENT_GENERATION_FIELDS.includes(field)) throw new Error('不允许修改 generation 字段：'+field);
        if (field==='tags') { if (!Array.isArray(child)||child.some(v=>typeof v!=='string')) throw new Error('tags 字段必须是文字数组。'); }
        else if (['chapterCount','chapterWords','styleStrength','heroineCount','supportingCount'].includes(field)) {
          if (!Number.isFinite(child)||child<0) throw new Error('规划数字字段无效。');
          if (field==='chapterCount' && (!Number.isInteger(child)||child<1||child>2000)) throw new Error('章节数量超出范围。');
        } else if (typeof child!=='string') throw new Error('规划文字字段无效。');
        generation[field]=structuredClone(child);
      }
      markGenerationDependencies(previous?.generation || {},generation);
      out[key]=generation;
    } else if (key==='stateHistory') {
      if (!Array.isArray(value)) throw new Error('stateHistory 必须是数组。');
      out[key]=value.map(entry=>{
        const old=previous?.stateHistory?.find(e=>e.id===entry?.id);
        if (old && _agentEqual(old,entry)) return structuredClone(old);
        const safe=_agentSafeValue(entry);
        const allowed=['id','chapterId','flashbackTargetChapterId','phase','summary','attributePatch','worldFactPatch','cognitivePatch','relationshipPatches','createdAt','status'];
        if (Object.keys(safe).some(k=>!allowed.includes(k)) || !Number.isInteger(safe.chapterId) || safe.chapterId<1) throw new Error('状态演进字段或章节无效。');
        return {...safe,id:safe.id || uid(),origin:'user_edit',authority:'user_confirmed',status:'confirmed',createdAt:safe.createdAt || now()};
      });
    } else if (['attributes','worldFacts'].includes(key)) {
      if (!value || typeof value!=='object' || Array.isArray(value)) throw new Error(key+' 字段必须是对象。');
      out[key]=_agentSafeValue(value);
    } else if (key==='tags') {
      if (!Array.isArray(value)||value.some(v=>typeof v!=='string')) throw new Error('tags 字段必须是文字数组。'); out[key]=[...value];
    } else if (key==='orderNum') {
      if (!Number.isFinite(value)||value<0) throw new Error('排序字段无效。'); out[key]=value;
    } else if (key==='pinned') {
      if (typeof value!=='boolean') throw new Error('pinned 字段必须是布尔值。'); out[key]=value;
    } else {
      if (typeof value!=='string') throw new Error('文字字段类型无效：'+key); out[key]=value;
    }
  }
  return out;
}
async function _agentValidateReferences(tx,value,nid) {
  if (!value || typeof value!=='object') return;
  const refs={chapterId:'chapters',sourceChapterId:'chapters',flashbackTargetChapterId:'chapters',entityId:'entities',targetEntityId:'entities',noteId:'notes',outlineId:'outline',timelineId:'timeline'};
  for (const [key,child] of Object.entries(value)) {
    if (refs[key] && child!=null) {
      if (!Number.isInteger(child)||child<1) throw new Error('关联字段 ID 无效。');
      const target=await _agentRequest(tx.objectStore(refs[key]).get(child));
      if (!target || target.novelId!==nid) throw new Error('关联对象不存在或属于另一作品。');
    } else if (child && typeof child==='object') await _agentValidateReferences(tx,child,nid);
  }
}
async function _agentRefresh(nid,chapterRows=[],versions=new Map(_chapterVersions)) {
  for (const row of chapterRows) {
    if ((_chapterVersions.get(row.id)||0)!==(versions.get(row.id)||0) || (typeof isEditorDirty==='function' && isEditorDirty(row.id))) continue;
    const current=S.chapters.find(c=>c.id===row.id);
    if (current) Object.assign(current,row);
    chapterChanged(row);
    if (S.novel?.id===nid && S.chapter?.id===row.id) {
      Object.assign(S.chapter,row);
      if (S.view==='write') {
        const body=$('#w-body'),title=$('#w-title'),summary=$('#w-summary');
        if(body){const prevTop=body.scrollTop;body.value=row.content || '';body.scrollTop=prevTop;}
        if(title)title.value=row.title || '';
        if(summary)summary.value=row.summary || '';
        trackEditorChapter(S.chapter, true);
      }
      if (typeof updateEditorSaved==='function') updateEditorSaved(S.chapter);
    }
  }
  if (S.novel?.id===nid) {
    const novel=await dbGet('novels',nid),loaded=await readNovelData(nid);
    if (S.novel?.id===nid) {S.novel=novel || S.novel;applyNovelData(loaded,true);}
  }
}
async function commitAgentMutation(novelId,operationKey,changes,opts={}) {
  const nid=Number(novelId);
  if (!Number.isSafeInteger(nid)||nid<1 || typeof operationKey!=='string'||!operationKey.trim()||!Array.isArray(changes)||!changes.length) throw new Error('作品、操作标识或修改列表无效。');
  const input=structuredClone(changes);
  // Validate before touching an editor; the transaction repeats validation against latest rows.
  for (const c of input) {
    if (!AGENT_MUTATION_FIELDS[c.store]||!c.patch||typeof c.patch!=='object'||Array.isArray(c.patch)||Object.keys(c.patch).some(k=>!AGENT_MUTATION_FIELDS[c.store].includes(k))) throw new Error('不允许修改该字段，正文必须通过候选采纳。');
  }
  const chapterIds=input.filter(c=>c.store==='chapters'&&c.id!=null).map(c=>Number(c.id));
  if (typeof flushEditor==='function') await flushEditor();
  return queueMultiChapterWrite(chapterIds,async()=>{
    const versions=new Map(_chapterVersions),updatedChapters=[];
    const result=await _agentTransaction(['novels','entities','notes','ideas','outline','chapters','drafts','timeline'],async tx=>{
      const owner=await _agentRequest(tx.objectStore('novels').get(nid));
      if (!owner || owner.archived) throw new Error('当前作品不存在或已撤销。');
      const receipts=await _agentRequest(tx.objectStore('drafts').index('novelId').getAll(nid));
      const existing=receipts.find(r=>r.intent==='agent-receipt'&&r.operationKey===operationKey);
      if (existing) return {receiptId:existing.id,records:existing.records,status:existing.status,replayed:true};
      const adoption=opts.adoptDraftId==null?null:receipts.find(r=>r.id===Number(opts.adoptDraftId));
      if(opts.adoptDraftId!=null&&(!adoption||adoption.status!=='ready'||adoption.intent!=='agent-mutation'||!_agentEqual(adoption.payload?.changes,input)||
          (opts.expectedDraftText!==undefined&&String(adoption.text??'')!==String(opts.expectedDraftText))))throw new Error('待审核候选已变化或不属于当前作品。');
      const recorded=[];
      for (const c of input) {
        if (c.id!=null && (!Number.isSafeInteger(c.id)||c.id<1)) throw new Error('对象 ID 无效。');
        const id=c.store==='novels' ? (c.id ?? nid) : c.id;
        if (c.store==='novels' && id!==nid) throw new Error('不能修改另一作品。');
        if (c.store==='chapters' && id==null) throw new Error('章节必须通过创建章节入口添加。');
        const table=tx.objectStore(c.store),previous=id==null?null:await _agentRequest(table.get(id));
        if (id!=null && (!previous || (c.store!=='novels'&&previous.novelId!==nid))) throw new Error('目标不存在或属于另一作品。');
        if (c.expected!==undefined) {
          if (!previous || !c.expected || typeof c.expected!=='object'||Array.isArray(c.expected)) throw new Error('基线字段无效。');
          for (const [field,baseline] of Object.entries(c.expected)) {
            const actual=field==='contentVersion' ? (Number(previous.contentVersion)||1) : (field==='contentHash'||field==='hash') ? contentFingerprint(previous.content) : previous[field];
            if (!_agentEqual(actual,baseline)) throw new Error('对象已变化，基线校验失败，请重新读取。');
          }
        }
        if (c.store==='chapters' && ((_chapterVersions.get(id)||0)!==(versions.get(id)||0)||(typeof isEditorDirty==='function'&&isEditorDirty(id)))) throw new Error('作者已输入新内容，修改已取消。');
        const patch=_agentValidatePatch(c.store,c.patch,previous,c.expected);
        await _agentValidateReferences(tx,patch,nid);
        const next={...(previous || {novelId:nid,createdAt:now()}),...patch,updatedAt:now()};
        if (c.store==='entities'&&!previous) Object.assign(next,{origin:'user_edit',authority:'user_confirmed',status:'confirmed'});
        if (c.store==='notes'&&!previous) Object.assign(next,{origin:'user_edit',authority:'user_confirmed',status:'confirmed'});
        if (!previous && c.store==='outline' && next.orderNum==null) {
          const rows=await _agentRequest(table.index('novelId').getAll(nid));
          next.orderNum=Math.max(0,...rows.map(r=>Number(r.orderNum)||0))+1;
        }
        if (previous) await _agentRequest(table.put(next)); else next.id=await _agentRequest(table.add(next));
        recorded.push(_agentChange(c.store,previous,next));
        if (c.store==='chapters') updatedChapters.push(next);
      }
      if(recorded.some(c=>c.store==='entities')&&owner.generation?.chapters?.length){const current=await _agentRequest(tx.objectStore('novels').get(nid)),next=_agentEntityImpact(current,recorded);if(next.generation!==current.generation){await _agentRequest(tx.objectStore('novels').put(next));recorded.push(_agentChange('novels',current,next));}}
      if(adoption){const next={...adoption,status:'adopted',adoptedAt:now(),updatedAt:now()};await _agentRequest(tx.objectStore('drafts').put(next));recorded.push(_agentChange('drafts',adoption,next));}
      const receiptId=await _agentSaveReceipt(tx,nid,operationKey,recorded);
      return {receiptId,records:[...new Map(recorded.filter(c=>c.store!=='drafts').map(c=>[c.store+':'+c.id,{store:c.store,id:c.id}])).values()],status:'applied',replayed:false};
    });
    await _agentRefresh(nid,updatedChapters,versions);return result;
  });
}
async function commitAgentCreateNovel(operationKey,info) {
  if (typeof operationKey!=='string'||!operationKey.trim()||!info||typeof info!=='object') throw new Error('创建作品参数无效。');
  for (const key of Object.keys(info)) if (!['title','genre','description','premise','firstChapterTitle'].includes(key)||typeof info[key]!=='string') throw new Error('创建作品字段无效。');
  if (!String(info.title||'').trim()) throw new Error('作品标题不能为空。');
  return await _agentTransaction(['novels','chapters','drafts'],async tx=>{
    const novels=tx.objectStore('novels'),all=await _agentRequest(novels.getAll());
    const existing=all.find(n=>n.agentOperationKey===operationKey);
    if (existing) {
      const receipts=await _agentRequest(tx.objectStore('drafts').index('novelId').getAll(existing.id));
      const receipt=receipts.find(r=>r.intent==='agent-receipt'&&r.operationKey===operationKey&&r.creation);
      if (!receipt) throw new Error('创建作品回执缺失，请检查数据。');
      return {novelId:existing.id,chapterId:receipt.payload.changes.find(c=>c.store==='chapters').id,receiptId:receipt.id,replayed:true};
    }
    const ts=now(),novel={title:info.title.trim(),genre:info.genre||'',description:info.description||'',premise:info.premise||'',generation:{seed:info.premise||''},agentOperationKey:operationKey,createdAt:ts,updatedAt:ts};
    novel.id=await _agentRequest(novels.add(novel));
    const chapter={novelId:novel.id,title:info.firstChapterTitle||'第一章',content:'',summary:'',planSummary:'',orderNum:1,status:'draft',wordCount:0,contentVersion:1,contentHash:contentFingerprint(''),origin:'user_edit',authority:'user_confirmed',createdAt:ts,updatedAt:ts};
    chapter.id=await _agentRequest(tx.objectStore('chapters').add(chapter));
    const receiptId=await _agentSaveReceipt(tx,novel.id,operationKey,[_agentChange('novels',null,novel),_agentChange('chapters',null,chapter)],'agent-receipt',{creation:true});
    return {novelId:novel.id,chapterId:chapter.id,receiptId,replayed:false};
  });
}
async function _agentRestore(novelId,receiptId,redo) {
  const nid=Number(novelId),rid=Number(receiptId);
  if (!Number.isSafeInteger(nid)||!Number.isSafeInteger(rid)||nid<1||rid<1) throw new Error('回执参数无效。');
  if (typeof flushEditor==='function') await flushEditor();
  const preliminary=await dbGet('drafts',rid);
  if (!preliminary || preliminary.novelId!==nid) throw new Error('回执不存在或属于另一作品。');
  const chapterIds=(preliminary.payload?.changes||[]).filter(c=>c.store==='chapters').map(c=>c.id);
  return queueMultiChapterWrite(chapterIds,async()=>{
    const versions=new Map(_chapterVersions),updatedChapters=[];
    const result=await _agentTransaction(['novels','chapters','entities','notes','ideas','outline','timeline','drafts','revisions'],async tx=>{
      const receipt=await _agentRequest(tx.objectStore('drafts').get(rid));
      if (!receipt || receipt.novelId!==nid || !['agent-receipt','batch-receipt'].includes(receipt.intent)||!Array.isArray(receipt.payload?.changes)) throw new Error('回执无效。');
      const status=redo?'applied':'undone';
      if (receipt.status===status) return {receiptId:rid,records:receipt.records,replayed:true};
      if (receipt.status!==(redo?'undone':'applied')) throw new Error('回执状态无效。');
      if (receipt.creation && !redo) {
        for (const store of ['chapters','entities','notes','ideas','outline','timeline','drafts']) {
          const rows=await _agentRequest(tx.objectStore(store).index('novelId').getAll(nid));
          if (rows.some(row=>!(store==='drafts'&&row.id===rid)&&!receipt.payload.changes.some(c=>c.store===store&&c.id===row.id))) throw new Error('作品已有后续内容，不能撤销创建。');
        }
      }
      const pending=[];
      for (const change of receipt.payload.changes) {
        if (!['novels','chapters','entities','notes','ideas','outline','timeline','drafts'].includes(change.store)||!Number.isSafeInteger(change.id)) throw new Error('回执对象无效。');
        const current=await _agentRequest(tx.objectStore(change.store).get(change.id));
        const baseline=redo ? change.undoSnapshot || change.before : change.redoSnapshot || change.after;
        if ((current && (change.store==='novels'?current.id!==nid:current.novelId!==nid)) || !_agentEqual(current ? normalizeRecord(change.store,current) : null,baseline ? normalizeRecord(change.store,_agentRow(baseline)) : null)) throw new Error('对象已被后续修改，撤销或恢复存在冲突。');
        if (change.store==='chapters' && ((_chapterVersions.get(change.id)||0)!==(versions.get(change.id)||0)||(typeof isEditorDirty==='function'&&isEditorDirty(change.id)))) throw new Error('作者已输入新内容，操作已取消。');
        const desired=_agentRow(redo?change.after:change.before);
        if (desired && (desired.id!==change.id||(change.store==='novels'?desired.id!==nid:desired.novelId!==nid))) throw new Error('回执快照属于另一作品。');
        pending.push({change,current,desired});
      }
      for (const {change,current,desired} of pending) {
        let row=desired;
        if (receipt.creation && change.store==='novels' && !redo) row={...current,archived:true,updatedAt:now()};
        if (row && change.store==='chapters' && current && String(current.content||'')!==String(row.content||'')) {
          await _agentRequest(tx.objectStore('revisions').add({chapterId:current.id,novelId:nid,content:current.content||'',wordCount:wordCount(current.content),at:now()}));
          row={...row,wordCount:wordCount(row.content),contentVersion:(Number(current.contentVersion)||1)+1,contentHash:contentFingerprint(row.content),summaryStale:true,planDrift:true};
        }
        if (row) {row.updatedAt=now();await _agentRequest(tx.objectStore(change.store).put(row));}
        else await _agentRequest(tx.objectStore(change.store).delete(change.id));
        change[redo?'redoSnapshot':'undoSnapshot']=_agentSnapshot(change.store,row);
        if (row && change.store==='chapters') {
          updatedChapters.push(row);
          const revisions=await _agentRequest(tx.objectStore('revisions').index('chapterId').getAll(row.id));
          revisions.sort((a,b)=>(b.at||0)-(a.at||0)||(b.id||0)-(a.id||0));
          for (const revision of revisions.slice(40)) tx.objectStore('revisions').delete(revision.id);
        }
      }
      for (const item of pending) if (item.desired) await _agentValidateReferences(tx,item.desired,nid);
      const protectDeletedChapterInput=()=>{
        for (const item of pending) if (item.change.store==='chapters'&&!item.desired&&
          ((_chapterVersions.get(item.change.id)||0)!==(versions.get(item.change.id)||0)||(typeof isEditorDirty==='function'&&isEditorDirty(item.change.id)))) throw new Error('作者已输入新内容，删除章节已取消。');
      };
      protectDeletedChapterInput();
      receipt.status=status;receipt.updatedAt=now();await _agentRequest(tx.objectStore('drafts').put(receipt));
      protectDeletedChapterInput();
      return {receiptId:rid,records:receipt.records,replayed:false};
    });
    await _agentRefresh(nid,updatedChapters,versions);await loadNovels();return result;
  });
}
async function undoAgentMutation(novelId,receiptId) { return await _agentRestore(novelId,receiptId,false); }
async function redoAgentMutation(novelId,receiptId) { return await _agentRestore(novelId,receiptId,true); }
