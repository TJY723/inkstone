/* ============================================================
   15 — 创作流程引擎
   任务固定作品 ID；真实接口、逐章保存、停止可续。
   ============================================================ */

const GEN = (() => {
  const defaults = { seed: '', instructions: '', chapterCount: 12, chapterWords: 1800,
    setting: '', outline: '', chapters: [], error: '', status: 'idle' };
  const runtime = { running: false, novelId: null, stage: '', chapterKey: '', preview: '' };
  const saves = new Map();
  const MAXC = typeof MAX_CHAPTERS !== 'undefined' ? MAX_CHAPTERS : 2000;
  let controller = null;

  function state(novel) {
    const g = { ...defaults, ...(novel && novel.generation || {}) };
    const live = runtime.running && novel && runtime.novelId === novel.id;
    g.chapters = Array.isArray(g.chapters) ? g.chapters.map(row => ({ ...row,
      status: !live && row.status === 'running' ? 'paused' : row.status || 'pending' })) : [];
    if (!live && g.status === 'running') g.status = 'paused';
    return g;
  }

  async function getNovel(id) {
    const novel = await dbGet('novels', id);
    if (!novel) throw new Error('作品不存在，请重新选择作品。');
    return novel;
  }

  // Serialize updates and re-read the record inside the queue: streamed saves must
  // not replace a title or a plan edited while the request was running.
  function save(id, patch) {
    const previous = saves.get(id) || Promise.resolve();
    const work = previous.catch(() => {}).then(async () => {
      let old,changes,next;
      const merge=novel=>{
      old = state(novel);
      changes = typeof patch === 'function' ? patch(old) : patch;
      next = { ...old, ...(changes || {}) };
      if (old.chapters.length && changes && !Object.prototype.hasOwnProperty.call(changes, 'stale')) {
        if (['seed', 'instructions', 'chapterCount', 'setting', 'outline', 'styleId', 'perspective', 'pace', 'styleStrength', 'heroineCount', 'supportingCount', 'plotPace', 'villainType', 'villainDescription', 'ending', 'tags', 'traitMix'].some(k =>
          Object.prototype.hasOwnProperty.call(changes, k) && JSON.stringify(changes[k]) !== JSON.stringify(old[k]))) next.stale = true;
      }
      if (typeof markGenerationDependencies === 'function') markGenerationDependencies(old, next, changes || {});
      return {...novel,generation:next,updatedAt:now()};
      };
      if(typeof dbUpdateExisting==='function'&&typeof _db!=='undefined'&&_db){
        if(!await dbUpdateExisting('novels',id,merge))throw new Error('作品不存在，请重新选择作品。');
      }else await dbPut('novels',merge(await getNovel(id)));
      if (runtime.novelId === id) runtime.planRows = next.chapters.map(row => ({key:row.key,title:row.title,status:row.status,chapterId:row.chapterId}));
      if (changes && Object.prototype.hasOwnProperty.call(changes, 'chapters')) {
        const before=new Map(old.chapters.map(row=>[row.key,row]));
        const edited=new Map(next.chapters.filter(row=>{const p=before.get(row.key);return !p||p.title!==row.title||p.summary!==row.summary;}).map(row=>[row.key,row]));
        if(!edited.size)return next;
        const outlines = await dbBy('outline', 'novelId', id);
        for (const item of outlines) {
          if (!item.generationKey) continue;
          const row = edited.get(item.generationKey);
          if (row && (item.title !== row.title || item.summary !== row.summary)) {
            if(typeof dbUpdateExisting==='function'&&typeof _db!=='undefined'&&_db)await dbUpdateExisting('outline',item.id,current=>current.novelId===id&&current.generationKey===row.key?{...current,title:row.title,summary:row.summary,updatedAt:now()}:null);
            else await dbPut('outline', { ...item, title: row.title, summary: row.summary, updatedAt: now() });
          }
        }
        const chapters = await dbBy('chapters', 'novelId', id);
        for (const listed of chapters) {
          const row=edited.get(listed.generationKey);
          if (!row) continue;
          const update=async()=>{
            let metadata;
            const mergeChapter=ch=>{
              if(!ch||ch.novelId!==id||ch.generationKey!==row.key)return null;
              const oldRow=before.get(row.key);
              const title=(!ch.title||ch.title===oldRow?.title)?row.title:ch.title;
              const summary=(!ch.summary||ch.summary===ch.planSummary||ch.summary===oldRow?.summary)?row.summary:ch.summary;
              if(ch.title===title&&ch.planSummary===row.summary&&ch.summary===summary)return null;
              metadata={title,planSummary:row.summary,summary,updatedAt:now()};return {...ch,...metadata};
            };
            if(typeof dbUpdateExisting==='function'&&typeof _db!=='undefined'&&_db)await dbUpdateExisting('chapters',listed.id,mergeChapter);
            else{const updated=mergeChapter(await dbGet('chapters',listed.id));if(updated)await dbPut('chapters',updated,{existingOnly:true});}
            if(metadata&&typeof S!=='undefined'&&S.novel?.id===id&&!(typeof isEditorDirty==='function'&&isEditorDirty(listed.id))){const mem=S.chapters?.find(c=>c.id===listed.id);if(mem)Object.assign(mem,metadata);if(S.chapter?.id===listed.id){Object.assign(S.chapter,metadata);if(S.view==='write'&&typeof $==='function'){const title=$('#w-title');if(title&&title.value!==metadata.title)title.value=metadata.title;}}}
          };
          if(typeof queueChapterWrite==='function')await queueChapterWrite(listed.id,update);else await update();
        }
      }
      return next;
    });
    saves.set(id, work);
    work.then(() => { if (saves.get(id) === work) saves.delete(id); }, () => { if (saves.get(id) === work) saves.delete(id); });
    return work;
  }

  function configCheck() {
    if (typeof S !== 'undefined' && S.ai && S.ai.on === false) throw new Error('AI 功能已关闭，请先在设置中开启。');
    const cfg = AI.cfg || {};
    if (cfg.provider !== 'openai-compatible') throw new Error('请先在设置中配置真实 AI 接口；离线示例不能生成创作方案。');
    if (!String(cfg.endpoint || '').trim()) throw new Error('请先配置 AI 接口地址。');
    if (!String(cfg.model || '').trim()) throw new Error('请先配置 AI 模型名称。');
    let url;
    try { url = new URL(cfg.endpoint); } catch (_) { throw new Error('AI 接口地址无效，请检查配置。'); }
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('AI 接口必须使用 http 或 https 地址。');
    const official = ['deepseek.com', 'openai.com', 'aliyuncs.com', 'siliconflow.cn', 'bigmodel.cn', 'moonshot.cn'];
    if (official.some(host => url.hostname === host || url.hostname.endsWith('.' + host)) && !String(cfg.apiKey || '').trim()) {
      throw new Error('此官方 AI 接口需要密钥，请先在设置中配置。');
    }
  }

  function validate(g) {
    const hasMix = typeof traitMixerSummaryChips === 'function' && traitMixerSummaryChips(g.traitMix, g.tags).length > 0;
    if (![g.seed,g.setting,g.outline].some(value=>String(value||'').trim()) && !(g.tags && g.tags.genre) && !hasMix) throw new Error('请先填写故事想法、设定或大纲，或选择题材标签。');
    if (!Number.isInteger(Number(g.chapterCount)) || Number(g.chapterCount) < 1 || Number(g.chapterCount) > MAXC) {
      throw new Error(`计划章数须为 1 到 ${MAXC} 的整数。`);
    }
    if (!Number.isInteger(Number(g.chapterWords)) || Number(g.chapterWords) < 500 || Number(g.chapterWords) > 10000) {
      throw new Error('每章目标字数须为 500 到 10000 的整数。');
    }
    for(const [key,max,label] of [['heroineCount',20,'女主'],['supportingCount',100,'核心配角']]){
      if(g[key]!==null&&g[key]!==undefined&&g[key]!==''&&(!Number.isInteger(Number(g[key]))||Number(g[key])<0||Number(g[key])>max))throw new Error(`${label}数量可留空，或填 0 到 ${max} 的整数。`);
    }
  }

  function validatePlan(g) {
    if (!g.chapters.length || g.chapters.length > MAXC) throw new Error(`分章细纲应包含 1 到 ${MAXC} 章。`);
    const keys = new Set();
    for (const row of g.chapters) {
      if (typeof row.key !== 'string' || !row.key.trim() || keys.has(row.key)) throw new Error('分章细纲的章节标识缺失或重复，请重新生成细纲。');
      keys.add(row.key);
      if (!String(row.title || '').trim() || !String(row.summary || '').trim()) throw new Error('请先填写每章的标题和细纲。');
    }
  }
  function validateAuthorizedRange(g,opts,body=false){
    if(opts.authorizedChapterCount!==undefined&&(Number(g.chapterCount)!==opts.authorizedChapterCount||
      (body&&g.chapters.length!==opts.authorizedChapterCount)))throw new Error('当前章数已不符本次授权范围，未继续生成。');
  }

  function notify(opts) {
    try { if (typeof opts.onUpdate === 'function') opts.onUpdate({ ...runtime }); } catch (_) { /* A view change cannot lose saved writing. */ }
    if (typeof aiNotifyState === 'function') aiNotifyState();
  }

  function checkStop() {
    if (controller && controller.signal.aborted) {
      const error = new Error('生成已停止，可继续未完成的章节。');
      error.name = 'AbortError'; error.partial = runtime.preview;
      throw error;
    }
  }

  function rowPatch(id, key, fields) {
    return save(id, g => ({ chapters: g.chapters.map(r => r.key === key ? { ...r, ...fields } : r) }));
  }

  const cap = (value, size) => String(value || '').slice(0, size);
  const guide = (g, purpose) => (typeof writingGuide === 'function' ? '\n\n' + writingGuide(g, purpose) : '') +
    (typeof tagGuide === 'function' ? '\n\n' + tagGuide({...g,taskSkillOverride:runtime.skillOverride}, purpose === 'chapters' ? 'plan' : purpose) : '') +
    (typeof traitMixerBrief === 'function' && traitMixerBrief(g) ? '\n\n' + traitMixerBrief(g) : '');
  // 长篇只取附近章节，避免上下文被前几百章挤满
  const planWindow = (rows, from, to) => rows.slice(Math.max(0, from), Math.max(0, to)).map((r, i) => `${Math.max(0, from) + i + 1}. ${r.title}：${cap(r.summary, 400)}`).join('\n');
  const _isCandidateEntity = e => typeof isUnconfirmedEntity === 'function'
    ? isUnconfirmedEntity(e)
    : Boolean(!e || e.status === 'candidate' || e.status === 'rejected' || e.authority === 'candidate_reference' || e.authority === 'ai_unverified' || (e.origin === 'ai_extracted' && e.authority !== 'user_confirmed' && e.status !== 'confirmed'));
  async function context(novel, g, taskSpec = {}) {
    if (typeof buildNovelContext === 'function') {
      const shared = await buildNovelContext(novel.id, {purpose:'generation', ...taskSpec});
      return shared.text + `\n计划共 ${Number(g.chapterCount)} 章，每章约 ${Number(g.chapterWords)} 字。\n${typeof volumePlan==='function' ? volumePlan(g.chapterCount) : ''}\n${typeof storyRequirements==='function' ? storyRequirements(g) : ''}`;
    }
    const entities = (await dbBy('entities', 'novelId', novel.id)).filter(e => !_isCandidateEntity(e));
    const entityText = entities.map(e => `${cap(e.kind, 100)} ${cap(e.name, 200)}\n${cap(e.description, 5000)}\n${cap(e.detail, 5000)}\n${cap(e.content, 5000)}`).join('\n\n');
    return `作品：${cap(novel.title, 200)}\n题材：${cap(novel.genre, 100)}\n故事想法：\n${String(g.seed || '') || '（作者未填写，按开书标签自拟一个有新意的核心创意）'}\n补充要求与文风：\n${String(g.instructions || '')}\n已有作品设定：\n${String(novel.description || '')}\n已有设定库（人物、地点、规则等）：\n${cap(entityText, 24000)}\n计划共 ${Number(g.chapterCount)} 章，每章约 ${Number(g.chapterWords)} 字。\n${typeof volumePlan==='function' ? volumePlan(g.chapterCount) : ''}\n${typeof storyRequirements==='function' ? storyRequirements(g) : ''}\n\n当前创意设定（作者已微调的内容优先）：\n${String(g.setting || '')}\n\n当前全书大纲（作者已微调的内容优先）：\n${String(g.outline || '')}`;
  }

  function parsePlan(text, count) {
    let raw = String(text || '').trim();
    if (/^```/.test(raw)) raw = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
    let rows;
    try { rows = JSON.parse(raw); } catch (_) { throw new Error('分章细纲不是有效 JSON，请重试；原细纲已保留。'); }
    if (!Array.isArray(rows) || rows.length !== Number(count)) throw new Error(`分章细纲应包含 ${count} 章，请重试；原细纲已保留。`);
    if (rows.some(r => !r || typeof r.title !== 'string' || !r.title.trim() || typeof r.summary !== 'string' || !r.summary.trim())) {
      throw new Error('每章必须包含非空的标题和摘要，请重试；原细纲已保留。');
    }
    return rows.map(r => ({ key: uid(), title: r.title.trim(), summary: r.summary.trim(), status: 'pending', content: '', chapterId: null }));
  }

  async function request(id, stage, req, opts, key) {
    const prefix = req.checkpointPrefix || '';
    Object.assign(runtime, { stage, chapterKey: key || '', preview: prefix });
    checkStop();
    configCheck();
    const current=state(await getNovel(id));
    const currentRow=key&&current.chapters.find(row=>row.key===key);
    const previousSnapshot=currentRow?.parameterSnapshot || (!key&&current.partial?.stage===stage?current.partial.parameterSnapshot:null);
    const runParameters=runtime.taskParameters;
    const nextSnapshot=runParameters?{...runParameters,...(runParameters.maxTokens===undefined&&req.maxTokens!==undefined?{maxTokens:req.maxTokens}:{})}:null;
    const parameterSnapshot=typeof aiTaskParameters==='function'?aiTaskParameters({...req,taskParams:aiGenerationTaskParams(current),parameterSnapshot:previousSnapshot||nextSnapshot||undefined}):undefined;
    if(parameterSnapshot) {
      if(key)await rowPatch(id,key,{parameterSnapshot:{...parameterSnapshot}});
      else await save(id,{partial:{stage,text:current.partial?.stage===stage?current.partial.text||'':'',parameterSnapshot:{...parameterSnapshot}}});
    }
    notify(opts);
    // Persist a checkpoint while streaming so reloading the page can recover the
    // partial text. Queue writes and throttle their frequency, then flush on exit.
    let checkpoints = Promise.resolve();
    let lastCheckpoint = 0;
    const checkpoint = (text, completed = false) => {
      checkpoints = checkpoints.then(async () => {
        if (key) {
          await rowPatch(id, key, { content: text, status: 'running', ...(Number.isInteger(req.partIndex) ? {
            partialPart: completed ? null : req.partIndex,
            ...(completed ? {completedParts:req.partIndex + 1,bodyComplete:Boolean(req.finalPart)} : {})
          } : {}) });
          runtime.savedDraftWords = wordCount(text);
          notify(opts);
        } else {
          await save(id, { partial: { stage, text, ...(parameterSnapshot?{parameterSnapshot:{...parameterSnapshot}}:{}) } });
        }
      });
      checkpoints.catch(() => {});
    };
    try {
      const text = await aiGenerate({ ...req, parameterSnapshot,skillOverride:runtime.skillOverride, novelId:id, purpose:stage, signal: controller.signal, timeoutMs: 180000,
        onMetadata:async metadata=>{
          runtime.lastAttempt=metadata;
          if(key)await rowPatch(id,key,{lastAttempt:metadata});
          else await save(id,g=>({lastAttempts:{...(g.lastAttempts||{}),[stage]:metadata}}));
        } }, (chunk, full) => {
        runtime.preview = typeof full === 'string' ? prefix + full : runtime.preview + String(chunk || '');
        if (now() - lastCheckpoint >= 800) { lastCheckpoint = now(); checkpoint(runtime.preview); }
        notify(opts);
      });
      if (!String(text || '').trim()) throw new Error('AI 返回了空内容，请检查模型配置后重试。');
      runtime.preview = prefix + text;
      checkpoint(runtime.preview, true);
      await checkpoints;
      checkStop();
      return text;
    } catch (error) {
      try { await checkpoints; } catch (storageError) { if (!error.message) error = storageError; }
      if (error.partial && prefix && !error.partial.startsWith(prefix)) error.partial = prefix + error.partial;
      if (!error.partial) error.partial = runtime.preview;
      throw error;
    }
  }

  async function saveDraft(id, row, text) {
    if (!String(text || '').trim()) return;
    const drafts = await dbBy('drafts', 'novelId', id);
    if (drafts.some(d => d.intent === 'generation' && d.key === row.key && d.text === text)) return;
    await dbAdd('drafts', { novelId: id, intent: 'generation', key: row.key,
      title: row.title, text, createdAt: now() });
  }

  async function ensureOutline(id, row, chapter) {
    const all = await dbBy('outline', 'novelId', id);
    const existing = all.find(o => o.generationKey === row.key);
    const data = { ...(existing || {}), novelId: id, generationKey: row.key,
      level: existing?.level || 'chapter',
      origin: existing?.origin || 'ai_generated',
      authority: existing?.authority || 'user_confirmed',
      title: row.title, summary: row.summary, chapterId: chapter.id,
      orderNum: existing ? existing.orderNum : chapter.orderNum,
      status: 'done', updatedAt: now() };
    if (existing) await dbPut('outline', data); else if(typeof dbAddUnique==='function')await dbAddUnique('outline',{...data,createdAt:now()},'generationKey');else await dbAdd('outline', { ...data, createdAt: now() });
  }

  async function formalChapter(id, row) {
    const chapters = await dbBy('chapters', 'novelId', id);
    return chapters.find(c => c.generationKey === row.key) || chapters.find(c => row.chapterId && c.id === row.chapterId);
  }

  async function protectPlan(id, g) {
    const existing = await dbBy('chapters', 'novelId', id);
    if (g.chapters.some(row => row.status === 'done' || String(row.content || '').trim() ||
      existing.some(ch => (ch.generationKey === row.key || ch.id === row.chapterId) && String(ch.content || '').trim()))) {
      throw new Error('这份细纲已经生成正文，不能直接替换。请微调现有细纲，或另建作品后生成新方案。');
    }
  }

  async function generateStage(id, stage, opts) {
    const novel = await getNovel(id), g = state(novel);
    validate(g);
    validateAuthorizedRange(g,opts);
    if (stage === 'outline' && !g.setting.trim()) throw new Error('请先生成或填写创意设定。');
    if (stage === 'chapters' && (!g.setting.trim() || !g.outline.trim())) throw new Error('请先生成或填写创意设定和全书大纲。');
    if (stage === 'chapters') await protectPlan(id, g);
    const baseContext = await context(novel, g,{purpose:stage});
    if (stage === 'chapters') {
      await generatePlanBatches(id, g, baseContext, opts);
      return;
    }
    const tasks = {
      setting: '根据故事想法生成完整的创意设定：核心看点、人物及动机、世界规则、主要冲突、主题、叙述视角和文风。保留作者要求与已有设定中的重要事实。输出中文 Markdown，不要输出正文。',
      outline: '根据作者微调后的创意设定生成完整的全书大纲，包含故事起因、推进、关键转折、高潮、结局和人物成长线。给出清晰因果与伏笔回收，匹配计划篇幅。输出中文 Markdown，不要输出正文。'
    };
    const text = await request(id, stage, { system: '你是专业中文长篇小说策划。作者输入是最高优先级的创作约束，禁止随意改动作者微调的事实与主要文风。' + guide(g, stage),
      user: baseContext + '\n\n本次任务：' + tasks[stage],contextMetadata:{fingerprint:typeof aiRequestFingerprint==='function'?aiRequestFingerprint(baseContext):null},
      maxTokens: Number(g.chapterCount) > 60 ? 8192 : 6000 }, opts);
    await save(id, { [stage]: text.trim(), [stage+'Authority']:'ai_draft', planningAuthority:'ai_draft', partial: null, error: '' });
    if(typeof aiActivityNote==='function')aiActivityNote(id,stage==='setting'?'故事设定已保存':'全书大纲已保存',`[data-flow-tab="${stage}"]`);
    notify(opts);
  }

  async function generatePlanBatches(id, g, baseContext, opts) {
    const total = Number(g.chapterCount);
    const existingPlan = cap(JSON.stringify(g.chapters.map(r => ({ title: r.title, summary: r.summary }))), 22000);
    const signature = baseContext + '\n' + existingPlan + '\n' + JSON.stringify([g.styleId, g.perspective, g.pace, g.styleStrength]);
    const progress = g.chapterProgress;
    let rows = progress && progress.signature === signature && progress.total === total && Array.isArray(progress.rows)
      ? progress.rows.map(r => ({ ...r })) : [];
    if (rows.length > total || rows.some(r => !r.key || !r.title || !r.summary) || new Set(rows.map(r => r.key)).size !== rows.length) rows = [];
    await save(id, { chapterProgress: { signature, total, rows } });
    while (rows.length < total) {
      checkStop();
      const start = rows.length + 1, end = Math.min(total, rows.length + 12), count = end - start + 1;
      Object.assign(runtime, { batchStart: start, batchEnd: end, batchTotal: total });
      const text = await request(id, 'chapters', {
        contextMetadata:{fingerprint:typeof aiRequestFingerprint==='function'?aiRequestFingerprint(baseContext):null},
        system: '你是专业中文长篇小说策划。作者微调过的事实和主要文风优先；连续分批规划同一本书，保持章节之间的因果关系。' + guide(g, 'chapters'),
        user: baseContext + `\n\n本次规划范围：第 ${start}-${end} 章，全书共 ${total} 章。本批只输出恰好 ${count} 章。\n` +
          '严格遵循全书大纲，只为本批章节分配相应的故事进展，不要在非末批提前结局。每章摘要须有具体事件、抉择、冲突和下一章衔接。\n' +
          `现有作者分章细纲（重新规划时参考）：\n${existingPlan}\n此前已规划的章节共 ${rows.length} 章，最近的章节：\n${planWindow(rows, rows.length - 40, rows.length)}\n${rows.length > 40 ? '更早章节标题：' + cap(rows.slice(0, rows.length - 40).map((r, i) => (i + 1) + '.' + r.title).join(' '), 6000) + '\n' : ''}` +
          '只输出 JSON 数组，每项格式为 {"title":"章名","summary":"详细章纲"}，不要附加解释。', maxTokens: 8192
      }, opts);
      rows = rows.concat(parsePlan(text, count));
      await save(id, { chapterProgress: { signature, total, rows }, partial: null });
      notify(opts);
    }
    await save(id, { chapters: rows, stale: false, chapterProgress: null, partial: null, error: '' });
    const existingOutlines = await dbBy('outline', 'novelId', id);
    const newKeys = new Set(rows.map(r => r.key));
    for (const oldOut of existingOutlines) {
      if (oldOut.generationKey && !newKeys.has(oldOut.generationKey) && !oldOut.chapterId) {
        await dbDel('outline', oldOut.id);
      }
    }
    const freshOutlines = await dbBy('outline', 'novelId', id);
    for (let idx = 0; idx < rows.length; idx++) {
      const r = rows[idx];
      const found = freshOutlines.find(o => o.generationKey === r.key);
      const payload = {
        ...(found || {}),
        novelId: id,
        generationKey: r.key,
        level: found?.level || 'chapter',
        origin: found?.origin || 'ai_generated',
        authority: found?.authority || 'ai_draft',
        title: r.title,
        summary: r.summary,
        chapterId: r.chapterId ?? found?.chapterId ?? null,
        orderNum: found?.orderNum || (idx + 1),
        status: r.status === 'done' ? 'done' : 'pending',
        updatedAt: now()
      };
      if (found) await dbPut('outline', payload);
      else if (typeof dbAddUnique === 'function') await dbAddUnique('outline', { ...payload, createdAt: now() }, 'generationKey');
      else await dbAdd('outline', { ...payload, createdAt: now() });
    }
    Object.assign(runtime, { batchStart: 0, batchEnd: 0, batchTotal: 0 });
    if(typeof aiActivityNote==='function')aiActivityNote(id,'分章细纲已保存','[data-flow-tab="chapters"]');
    notify(opts);
  }

  async function chapter(id, key, opts) {
    checkStop();
    const novel = await getNovel(id), g = state(novel);
    validate(g);
    if (rowDependencyBlocked(g, key)) { const error=new Error('上游设定或细纲已修改，请在分章细纲中核对本章依赖后继续。');error.code='DEPENDENCY_BLOCKED';throw error; }
    validatePlan(g);
    const index = g.chapters.findIndex(r => r.key === key), row = g.chapters[index];
    if (!row) throw new Error('章节计划不存在，请重新打开创作流程。');
    if (!String(row.title || '').trim() || !String(row.summary || '').trim()) throw new Error('请先填写章节标题和细纲。');
    let existing = await formalChapter(id, row);
    if (existing && String(existing.content || '').trim()) {
      await saveDraft(id, row, existing.content);
      await ensureOutline(id, row, existing);
      await rowPatch(id, key, { status: 'done', chapterId: existing.id, content: existing.content, error: '' });
      notify(opts); return;
    }
    // A deleted formal chapter can be restored from its saved completed draft.
    if (row.status === 'done' && String(row.content || '').trim() && !existing) {
      await persistChapter(id, row, row.content); notify(opts); return;
    }
    if (row.bodyComplete && String(row.content || '').trim() && !existing) {
      await persistChapter(id, row, row.content); notify(opts); return;
    }
    await saveDraft(id, row, row.content);
    const bodyTarget=Number(row.generationTargetWords)||Number(g.chapterWords);
    await rowPatch(id, key, { status: 'running', error: '',generationTargetWords:bodyTarget });
    Object.assign(runtime,{stage:'body',chapterKey:key,preview:'',savedDraftWords:wordCount(row.content || '')});
    const previous = g.chapters[index - 1];
    let previousFormal = previous ? await formalChapter(id, previous) : null;
    if (previousFormal?.content && typeof refreshChapterActualSummary === 'function') {
      try { previousFormal = await refreshChapterActualSummary(id, previousFormal.id, {signal:controller.signal,parameterSnapshot:runtime.taskParameters||undefined}); }
      catch (error) { await rowPatch(id, key, {status:error.name === 'AbortError' ? 'paused' : 'error',error:error.message}); throw error; }
    }
    const tail = previousFormal && previousFormal.content || previous && previous.content || '';
    const narrativeStage=index===g.chapters.length-1?'ending':index===0?'opening':'development';
    const baseContext=await context(novel,{...g,chapterWords:bodyTarget},{purpose:'body',chapterId:existing?.id,chapterIndex:index,planIndex:index,query:row.title+' '+row.summary});
    const req = { system: '你是专业中文长篇小说作者。只输出本章正文。忠实遵循作者微调的设定、章纲、人物动机与文风；保持连续性，避免概述、创作说明和重复上一章。' + guide({...g,narrativeStage}, 'body'),
      skillContext:{stage:narrativeStage},chapterId:existing?.id,contextMetadata:{fingerprint:typeof aiRequestFingerprint==='function'?aiRequestFingerprint(baseContext):null},user: baseContext +
        '\n开场接住前章最后一次行动及物证去向；人物只能引用已经获知的证据。区分钟面读数、实际时刻、登记时刻和推测；任何时间推算先核对日期与加减，证据不足就保留未知。用调查行动、受阻和判断改变展开篇幅，避免复述章纲。只输出正文，不加标题。' +
        `\n前后章节细纲（仅规划，不是已发生事件；后章目标不得提前完成）：\n${cap(planWindow(g.chapters,index-2,index+3),2200)}` +
        (typeof buildNovelContext === 'function' ? '' : `\n前章正文证据：\n${String(tail).slice(-7000)}`) +
        `\n\n本次仅处理第 ${index + 1} 章《${row.title}》\n作者微调后的本章细纲（规划不是已经发生的事件）：\n${cap(row.summary, 12000)}`,
      maxTokens: Math.min(8192, Math.max(3000, Math.ceil(bodyTarget * 1.8))) };
    try {
      const pieces = Math.ceil(bodyTarget / 3500);
      let text = String(row.content || '');
      const completed=Math.max(0,Number(row.completedParts)||0);
      if(!Number.isInteger(completed)||completed>=pieces)throw new Error('分段断点与原任务不一致，旧草稿已保留，可另起尝试。');
      for (let part=completed; part<pieces; part++) {
        checkStop();
        const used = wordCount(text);
        const target = Math.min(3500, Math.max(80, Math.ceil((bodyTarget-used)/(pieces-part))));
        const resumedPartial = part===completed && (completed===0 || row.partialPart===part);
        const incomplete = Boolean(resumedPartial && text && !/[。！？.!?…][”’」』）"')]*\s*$/u.test(text));
        const prefix = text ? text + (incomplete ? '' : '\n\n') : '';
        const lengthGuide = `本次新增正文目标 ${target} 字（${Math.floor(target*90/100)}–${Math.ceil(target*110/100)} 字），以此为准，旧设定中的字数仅作历史记录。把字数留给未完成的情节动作，接近上限就自然收束，省去回顾和解释。`;
        const segment = await request(id, 'body', { ...req, checkpointPrefix:prefix, partIndex:part, finalPart:part===pieces-1,
          user: req.user + `\n\n${lengthGuide}` + (pieces>1 ? `\n本次写第 ${part+1} 段，共 ${pieces} 段。` : '') +
            (part===pieces-1?'完成本章尚未完成的情节目标。':'推进本章但不要提前收尾。') +
            (text ? `\n已有 ${used} 字会原样保留。${incomplete?'末句可能被中途切断，回复的开头会直接接在原文最后一个字后面。先补完断句，再继续情节。':'从最后一个动作继续下一段。'}不重写、不复述、不输出分段标签。\n已写正文尾部：\n${text.slice(-12000)}` : ''),
          maxTokens:Math.min(8192,Math.max(2000,Math.ceil(target*1.8))) }, opts, key);
        text = prefix + segment;
      }
      await persistChapter(id, row, text);
      notify(opts);
    } catch (error) {
      const paused = error.name === 'AbortError' || controller.signal.aborted || error.code === 'DEPENDENCY_BLOCKED';
      let partial = error.partial || runtime.preview || row.content || '';
      if (partial === String(row.content || '') + '\n\n') partial = row.content || '';
      await rowPatch(id, key, { status: paused ? 'paused' : 'error', content: partial, error: error.message || '生成失败' });
      await saveDraft(id, row, partial);
      throw error;
    }
  }

  async function persistChapter(id, row, text) {
    await saveDraft(id, row, text);
    let ch = await formalChapter(id, row);
    if (!ch || !String(ch.content || '').trim()) {
      const all = await dbBy('chapters', 'novelId', id);
      const stamp = now();
      const hash = typeof contentFingerprint === 'function' ? contentFingerprint(text) : (`len:${String(text || '').length}`);
      const ver = (Number(ch?.contentVersion) || 0) + 1;
      const data = { ...(ch || {}), novelId: id, generationKey: row.key, title: row.title,
        summary: row.summary, planSummary: row.summary, content: text, wordCount: wordCount(text), status: 'draft', aiTouched: true,
        origin: ch?.origin || 'ai_generated', authority: ch?.authority || 'ai_draft',
        contentVersion: ver, contentHash: hash, planSyncedVersion: ver, planSyncedHash: hash,
        summaryStale: false, planDrift: false,
        orderNum: ch ? ch.orderNum : Math.max(0, ...all.map(c => Number(c.orderNum) || 0)) + 1,
        createdAt: ch && ch.createdAt || stamp, updatedAt: stamp };
      if (typeof commitGeneratedChapter === 'function' && typeof _db !== 'undefined' && _db) ch = await commitGeneratedChapter(id,row.key,data);
      else {
        const chapterId = ch ? await dbPut('chapters', data) : typeof dbAddUnique==='function'?await dbAddUnique('chapters',data,'generationKey'):await dbAdd('chapters', data);
        ch = await dbGet('chapters',chapterId) || { ...data, id: chapterId };
      }
    }
    await saveDraft(id, row, text);
    await ensureOutline(id, row, ch);
    const generation=state(await getNovel(id));
    const quality=typeof qualityPreflight==='function'?qualityPreflight(ch,{targetWords:generation.chapters.find(r=>r.key===row.key)?.generationTargetWords||generation.chapterWords}):null;
    await rowPatch(id, row.key, { status: 'done', content: ch.content, chapterId: ch.id, error: '',...(quality?{qualityPreflight:quality}:{}) });
    if(typeof aiActivityNote==='function')aiActivityNote(id,'章节初稿已保存到写作区','[data-flow-tab="body"]');
  }

  async function execute(id, stage, opts, singleKey) {
    if (runtime.running || AI.busy) throw new Error('已有 AI 任务正在运行，请等待完成后再试。');
    if (!['setting', 'outline', 'chapters', 'plan', 'all', 'body'].includes(stage)) throw new Error('未知创作步骤。');
    AI.busy = true; controller = new AbortController();
    Object.assign(runtime, { running: true, novelId: id, stage, chapterKey: '', preview: '', savedDraftWords:0, planRows:[], batchStart: 0, batchEnd: 0, batchTotal: 0,taskParameters:null });
    try {
      configCheck();
      const initial=state(await getNovel(id));validate(initial);validateAuthorizedRange(initial,opts,stage==='body');
      const prior=initial.taskRunSnapshot;
      const resume=!opts.newAttempt&&['paused','running','error'].includes(initial.status)&&prior&&
        (prior.stage===stage||(prior.stage==='all'&&stage==='body'))&&(!singleKey||!prior.key||prior.key===singleKey);
      runtime.skillOverride=resume?prior.skillOverride||'':(['off','slow-burn','fast-hook'].includes(opts.skillOverride)?opts.skillOverride:'');
      if(typeof aiTaskParameters==='function')runtime.taskParameters=aiTaskParameters({taskParams:aiGenerationTaskParams(initial),parameterSnapshot:resume?prior.parameters:undefined});
      if(opts.newAttempt&&singleKey){
        const row=initial.chapters.find(r=>r.key===singleKey);
        if(!row||row.status==='done'||await formalChapter(id,row))throw new Error('已有正式章节，请保留原文并从审校页生成修订候选。');
        await saveDraft(id,row,row.content);
        await rowPatch(id,singleKey,{content:'',completedParts:0,bodyComplete:false,parameterSnapshot:null,generationTargetWords:null,lastAttempt:null,status:'pending'});
      }
      await save(id, { status: 'running', error: '',...(runtime.taskParameters?{taskRunSnapshot:{stage,key:singleKey||null,parameters:{...runtime.taskParameters},skillOverride:runtime.skillOverride}}:{}) }); notify(opts);
      if (singleKey) await chapter(id, singleKey, opts);
      else if (['setting', 'outline', 'chapters'].includes(stage)) await generateStage(id, stage, opts);
      else {
        if (stage !== 'body') for (const step of ['setting', 'outline', 'chapters']) {
          checkStop(); const g = state(await getNovel(id));
          if (step === 'chapters' ? !g.chapters.length : !String(g[step] || '').trim()) await generateStage(id, step, opts);
        }
        if (stage === 'body' || stage === 'all') {
          const g = state(await getNovel(id));
          validateAuthorizedRange(g,opts,true);
          if (g.stale && !g.dependencyImpact) throw new Error('上游方案已经变化，请先确认继续使用现有细纲。');
          if (!g.chapters.length) throw new Error('请先生成分章细纲。');
          for (const queued of g.chapters) {
            checkStop();
            const current = state(await getNovel(id)), row = current.chapters.find(item => item.key === queued.key);
            validateAuthorizedRange(current,opts,true);
            if (!row) continue;
            if (rowDependencyBlocked(current, row.key) && row.status !== 'done') {
              await rowPatch(id,row.key,{status:'paused',error:row.dependencyReason || '上游方案改变，请核对本章依赖。'}); continue;
            }
            try { await chapter(id, row.key, opts); }
            catch (error) {
              if (error.code !== 'DEPENDENCY_BLOCKED') throw error;
              await rowPatch(id,row.key,{status:'paused',error:error.message});
            }
          }
        }
      }
      checkStop();
      const ending = state(await getNovel(id));
      const blocked = ending.chapters.some(row => row.status !== 'done' && rowDependencyBlocked(ending,row.key));
      return await save(id, { status: blocked ? 'paused' : 'idle', error: blocked ? '部分章节等待核对依赖；独立章节已继续。' : '', partial: null });
    } catch (error) {
      const paused = error.name === 'AbortError' || controller.signal.aborted;
      try {
        await save(id, g=>({ status: paused ? 'paused' : 'error', error: error.message || '生成失败',
          ...(runtime.preview && !runtime.chapterKey ? { partial: { ...(g.partial||{}),stage: runtime.stage, text: error.partial || runtime.preview } } : {}) }));
      } catch (_) { /* Preserve the original API/storage error. */ }
      throw error;
    } finally {
      AI.busy = false; controller = null; runtime.running = false;runtime.taskParameters=null;runtime.skillOverride='';
      notify(opts);
    }
  }

  function run(id, stage, opts = {}) { return execute(id, stage, opts); }
  function rowDependencyBlocked(g, key) {
    const row = g.chapters.find(r => r.key === key);
    return Boolean(row && row.status !== 'done' && (['blocked','uncertain'].includes(row.dependencyState) || (g.stale && !g.dependencyImpact)));
  }
  function generateChapter(id, key, opts = {}) {
    if (typeof key !== 'string' || !key.trim()) return Promise.reject(new Error('请提供有效的章节标识。'));
    return execute(id, 'body', opts, key);
  }
  function stop() { if (runtime.running && controller) controller.abort(); }
  return { state, save, run, generateChapter, stop, runtime };
})();
