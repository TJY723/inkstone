/* 创作流程：复用现有数据与 AI 引擎，把逐个生成动作连成可编辑的长篇流程。 */
let _flowTab = 'setting';
let _flowSaveTimer = null;
let _flowSaveQueue = Promise.resolve();
let _flowNovelId = null;
const FLOW_STEPS = [['setting','创意与设定'],['outline','全书大纲'],['chapters','分章细纲'],['body','章节正文']];

VIEWS.generation = {
  title: '专业精调',
  render() {
    const box = $('#view-generation');
    if (!S.novel) {
      box.innerHTML = `<div class="wrap">${emptyBox(ICO.book,'先准备一部作品','新建作品后，输入一句想法就能开始。','<button class="btn btn-primary" onclick="novelDialog()">新建作品</button>')}</div>`;
      return;
    }
    if (_flowNovelId !== S.novel.id) { _flowNovelId = S.novel.id; _flowTab = 'setting'; }
    const novelId = S.novel.id;
    const g = GEN.state(S.novel);
    const profile = typeof WRITING_PRESETS !== 'undefined' ? WRITING_PRESETS : [];
    const done = g.chapters.filter(c => c.status === 'done').length;
    const connected = AI.cfg.provider === 'openai-compatible';
    const firstIdea = _flowTab==='setting' && !g.setting && !g.outline && !g.chapters.length;
    box.innerHTML = `<div class="flow-wrap">
      <div class="flow-head">
        <div><h1>专业精调</h1></div>
        <div class="flow-actions">
          <div class="qk-mode-switch" role="group" aria-label="创作模式切换">
            <button type="button" class="qk-mode-btn" id="flow-to-quick" aria-pressed="false">快捷开书</button>
            <button type="button" class="qk-mode-btn on" aria-pressed="true">专业精调</button>
          </div>
          <button class="btn" id="flow-existing">使用已有构思</button>
          <button class="btn" id="flow-config" aria-label="切换模型" title="切换模型">${ICO.spark}<span ${connected&&AI.cfg.model?'data-i18n-skip':''}>${connected ? esc(AI.cfg.model || '切换模型') : '选择模型'}</span>${ICO.chevron}</button>
        </div>
      </div>
      ${firstIdea?`<section class="flow-launch flow-first card">
        <div><h2>从一句想法开始</h2><p>先选故事要往哪里走，再做整本书的方案。选定的方向可以随时补充。</p></div>
        <label class="flow-first-input"><span class="label">故事点子</span><textarea class="textarea" id="flow-seed" rows="3" placeholder="例如：一座城会在雨夜记住人的声音。">${esc(g.seed)}</textarea></label>
        ${flowScaleHtml(g)}
        ${g.instructions?'<button class="link flow-brief-link" type="button" data-flow-reveal-brief>查看已保存的创作要求</button>':''}
        <div class="flow-actions">${g.instructions
          ?'<button class="btn btn-primary" id="flow-plan">生成整套方案</button><button class="btn" id="flow-ideas">再聊一个方向</button>'
          :`<button class="btn btn-primary" id="flow-ideas">${ICO.spark}让助手给我方向</button><button class="btn" id="flow-plan">先生成整套方案</button>`}</div>
      </section>`:`<div class="flow-launch card">
        <div><b>按顺序创作：设定 → 大纲 → 分章细纲 → 最后生成章节</b><p>推荐先生成并修改好前 3 步方案，确认大纲与细纲无误后再进入第 4 步生成正文。每步都可随时微调，已有章节会完整保留。</p></div>
        <div class="flow-actions"><button class="btn btn-primary" id="flow-plan">${ICO.spark}先生成方案（设定→大纲→细纲）</button><button class="btn" id="flow-all" title="依次自动执行全部 4 步直至生成正文">一键依次生成到正文</button></div>
      </div>`}
      <nav class="flow-steps" aria-label="创作步骤">${FLOW_STEPS.map(([key,label],i) => {
        const complete = key === 'body' ? done > 0 && done === g.chapters.length : key === 'chapters' ? g.chapters.length > 0 : !!g[key];
        return `<button class="flow-step ${key === _flowTab ? 'on' : ''}" data-flow-tab="${key}" aria-current="${key === _flowTab ? 'step' : 'false'}"><span>${complete ? '✓' : String(i+1).padStart(2,'0')}</span><b>${label}</b></button>`;
      }).join('')}</nav>
      <div id="flow-progress" class="flow-progress" role="status" aria-live="polite"></div>
      <div id="flow-error" class="flow-error" role="alert">${esc(g.error || '')}</div>
      ${g.partial?.text ? `<details class="flow-notice"><summary>查看上次未完成步骤的草稿（已保留）</summary><pre class="flow-partial">${esc(g.partial.text)}</pre><button class="btn btn-sm" id="flow-use-partial">把这份草稿用于当前步骤</button></details>` : ''}
      ${g.stale ? `<div class="flow-notice">上游方案已经调整。原章纲和正文仍保留；可以重新拆分细纲，或确认继续沿用。<button class="btn btn-sm" id="flow-accept">确认沿用现有章纲</button></div>` : ''}
      ${_flowTab === 'setting' ? (firstIdea?`<details class="flow-more" id="flow-more"><summary>创作要求与设置</summary>${flowBriefHtml(g,false)}${flowTagsHtml(g)}<button class="btn" id="flow-all">${ICO.spark}一键生成初稿</button></details>`:flowTagsHtml(g)+flowBriefHtml(g)) : `<div class="flow-context"><span>${esc(profile.find(p=>p.id===g.styleId)?.label||'保留原风格')} · ${esc((typeof tagGenre==='function'&&tagGenre(g)?.label)||'未选题材')} · ${esc((g.seed || (g.tags&&[...(g.tags.subs||[]),g.tags.romance,...(g.tags.tropes||[])].filter(Boolean).join('、')) || '尚未填写').slice(0,95))}</span><button class="btn btn-ghost btn-sm" id="flow-brief-back">修改创作要求</button></div>`}
      <section class="flow-output card">${flowOutputHtml(g)}</section>
      ${typeof WRITING_SKILLS!=='undefined'?flowSkillsHtml(g):''}
      ${flowTaskParametersHtml(g)}
      <div class="flow-preview-wrap" id="flow-preview-wrap" hidden><div class="sec-head"><span class="sec-title">生成预览</span></div><pre id="flow-preview"></pre></div>
      <div class="flow-foot"><span id="flow-save-state">方案随修改自动保存在本机 · 正文保存到写作区</span><span id="flow-completed-count">${done} / ${g.chapters.length} 章初稿已完成</span></div>
    </div>`;
    $('#flow-config').onclick = () => aiSwitchDialog();
    const toQuick = $('#flow-to-quick'); if (toQuick) toQuick.onclick = () => go('quick');
    $('#flow-existing').onclick = () => flowExistingIdea(novelId).catch(flowShowError);
    $('#flow-plan').onclick = () => flowRun('plan');
    const all=$('#flow-all');
    if(all)all.onclick = () => flowRun('all');
    const reveal=$('[data-flow-reveal-brief]',box);
    if(reveal)reveal.onclick=()=>flowRevealBrief().catch(flowShowError);
    const ideas=$('#flow-ideas');
    if(ideas)ideas.onclick=async()=>{
      const seed=$('#flow-seed')?.value.trim();
      if(!seed){$('#flow-seed')?.focus();toast('先写一句你想写的故事。','warn');return;}
      try{await flowSaveForm();if(S.novel?.id===novelId)agentAsk((agentEnglish()?'Explore this idea: ':'帮我把这句想法展开：')+seed,true);}
      catch(error){flowShowError(error);}
    };
    $$('[data-flow-tab]',box).forEach(b => b.onclick = async () => {
      await flowSaveForm(); _flowTab = b.dataset.flowTab; VIEWS.generation.render();
    });
    $$('[data-flow-jump]',box).forEach(b => b.onclick = async () => {
      await flowSaveForm(); _flowTab = b.dataset.flowJump; VIEWS.generation.render();
    });
    const back = $('#flow-brief-back'); if (back) back.onclick = async () => { await flowSaveForm(); _flowTab='setting'; VIEWS.generation.render(); };
    const accept = $('#flow-accept'); if (accept) accept.onclick = () => flowAcceptDependencies(novelId);
    $$('[data-row-accept]',box).forEach(button => button.onclick = () => flowAcceptDependencies(novelId,button.dataset.rowAccept));
    const usePartial = $('#flow-use-partial'); if(usePartial) usePartial.onclick = async () => {
      if(!['setting','outline'].includes(g.partial.stage)) {toast('分章细纲需要完整结构，请重新生成这一步。','warn');return;}
      await flowSaveForm();await flowPersist(novelId,{[g.partial.stage]:g.partial.text,partial:null});if(S.novel?.id===novelId&&S.view==='generation'){_flowTab=g.partial.stage;VIEWS.generation.render();}
    };
    const style=$('#flow-style'); if(style) style.addEventListener('change',()=>{
      const p=WRITING_PRESETS.find(p=>p.id===style.value);$('#flow-style-desc').textContent=p?.description||'';
    });
    const generate = $('#flow-stage-run'); if (generate) generate.onclick = () => {
      const g = GEN.state(S.novel);
      if ((g[_flowTab] && (_flowTab !== 'chapters' || g.chapters.length)) && !window.confirm('重新生成会替换这一步的方案。其他步骤及已有正文保留。继续吗？')) return;
      flowRun(_flowTab);
    };
    const body = $('#flow-body-run'); if (body) body.onclick = async () => { await flowSaveForm(); await flowPersist(novelId,{planningAuthority:'user_confirmed'}); flowRun('body',null,novelId); };
    $$('[data-flow-generate]',box).forEach(b => b.onclick = () => flowRun('body',b.dataset.flowGenerate));
    $$('[data-flow-new-attempt]',box).forEach(b=>b.onclick=()=>flowRun('body',b.dataset.flowNewAttempt,novelId,true));
    $$('[data-flow-write]',box).forEach(b => b.onclick = async () => {
      await flowSaveForm(); await loadNovelData();
      const ch = S.chapters.find(c => c.id === Number(b.dataset.flowWrite));
      if (ch) { S.chapter=ch; go('write'); } else toast('章节已被删除，可以重新生成', 'warn');
    });
    const queueSave = () => {
      clearTimeout(_flowSaveTimer);
      const id = S.novel.id, changes = flowReadForm();
      $('#flow-save-state').textContent = '正在保存修改…';
      _flowSaveTimer = setTimeout(() => { _flowSaveTimer=null; flowPersist(id,changes).catch(flowShowError); },300);
    };
    $$('input,textarea,select',box).forEach(el => el.addEventListener('input', queueSave));
    flowBindTags(queueSave);
    const skillFile=$('#flow-skill-file');if(skillFile)skillFile.onchange=()=>flowImportSkills(novelId,skillFile.files?.[0]);
    $$('[data-len-preset]',box).forEach(b => b.onclick = () => { const p = LENGTH_PRESETS[Number(b.dataset.lenPreset)]; $('#flow-count').value = p.count; $('#flow-words').value = p.words; queueSave(); });
    flowUpdateProgress();
  }
};

async function flowExistingIdea(novelId) {
  if(GEN.runtime.running){toast('请等当前任务完成或停止后再使用已有构思。','warn');return;}
  await flowSaveForm();
  if(S.novel?.id!==novelId||S.view!=='generation')return;
  const original=GEN.state(S.novel);
  openDialog({
    title:'使用已有构思',okText:'保存构思',wide:true,
    body:`<p class="small muted">把已想好的内容放进来。填过的设定和大纲会直接用于规划，生成整套方案时会补齐空缺的步骤。</p>
      ${[['seed','故事点子'],['setting','人物与世界设定'],['outline','全书大纲'],['instructions','必须保留的内容或写作要求']].map(([key,label])=>`<div class="field"><label class="label" for="flow-existing-${key}">${label}</label><textarea class="textarea" id="flow-existing-${key}" rows="${key==='setting'||key==='outline'?5:2}">${esc(original[key]||'')}</textarea></div>`).join('')}`,
    onOk:async()=>{
      if(S.novel?.id!==novelId||GEN.runtime.running)throw new Error('作品或任务已变化，请重新打开构思。');
      const fields=['seed','setting','outline','instructions'];
      const proposed=Object.fromEntries(fields.map(key=>[key,$('#flow-existing-'+key).value]));
      if(!['seed','setting','outline'].some(key=>proposed[key].trim()))throw new Error('请至少填写故事点子、设定或大纲。');
      const patch=Object.fromEntries(fields.filter(key=>proposed[key]!==original[key]).map(key=>[key,proposed[key]]));
      for(const stage of ['setting','outline']){
        if(Object.hasOwn(patch,stage))patch[stage+'Authority']=proposed[stage].trim()?'user_confirmed':'';
      }
      const saved=await flowPersist(novelId,patch);
      if(S.novel?.id===novelId&&S.view==='generation'){
        _flowTab=saved.setting.trim()&&saved.outline.trim()?'chapters':saved.setting.trim()?'outline':'setting';
        renderView('generation');
      }
      toast('构思已保存','ok');
    }
  });
}

async function flowRevealBrief() {
  const owner=S.novel?.id;
  if(S.view==='generation')await flowSaveForm();
  else await navigateAfterEditorSave('generation');
  if(S.novel?.id!==owner||S.view!=='generation')return;
  if(_flowTab!=='setting'){_flowTab='setting';VIEWS.generation.render();}
  const details=$('#flow-more');
  if(details)details.open=true;
  const instructions=$('#flow-instructions');
  instructions?.scrollIntoView({block:'center'});
  instructions?.focus({preventScroll:true});
}

function flowScaleHtml(g) {
  return `<div class="flow-options-pair flow-scale"><div><label class="label" for="flow-count">计划章数</label><input class="input" type="number" id="flow-count" min="1" max="${typeof MAX_CHAPTERS!=='undefined'?MAX_CHAPTERS:2000}" value="${g.chapterCount}"></div><div><label class="label" for="flow-words">每章目标字数</label><input class="input" type="number" id="flow-words" min="500" max="10000" step="100" list="flow-word-options" value="${g.chapterWords}"><datalist id="flow-word-options">${[800,1500,2000,2500,3000,5000,8000,10000].map(n=>`<option value="${n}">`).join('')}</datalist></div></div>`;
}

function flowBriefHtml(g, showSeed=true) {
  const presets=typeof WRITING_PRESETS !== 'undefined' ? WRITING_PRESETS : [];
  const current=presets.find(p=>p.id===g.styleId)||presets[0];
  return `<section class="flow-brief card">
    <div class="flow-seed">${showSeed?`<label class="label" for="flow-seed">你的想法，或想继续拓展的内容 <span>· 可选</span></label><textarea class="textarea" id="flow-seed" placeholder="可以不写：只选标签也能开书。写了会更贴合你的想法。例如：一名修复古籍的少女，发现每修好一页，现实中的一段历史就会改变……也可以粘贴已有设定，让 AI 沿着你的方向拓展。">${esc(g.seed)}</textarea>`:''}
    <label class="label" for="flow-instructions">补充要求 <span>· 可选</span></label><textarea class="textarea" id="flow-instructions" placeholder="例如：群像、慢热；保留主角性格；少用旁白；先展开人物关系，再推进主线。">${esc(g.instructions)}</textarea></div>
    <div class="flow-options"><label class="label" for="flow-title">作品名</label><input class="input" id="flow-title" value="${esc(S.novel.title)}">
    ${showSeed?flowScaleHtml(g):''}
    <label class="label" for="flow-context-budget">上下文预算 · 估算 Token</label><input class="input" type="number" id="flow-context-budget" min="512" max="48000" step="512" value="${g.contextBudget || 10000}">
    <label class="label" for="flow-style">文风预设</label><select class="select" id="flow-style">${presets.map(p=>`<option value="${p.id}" ${p.id===(g.styleId||'author')?'selected':''}>${esc(p.label)}</option>`).join('')}</select>
    <p id="flow-style-desc" class="flow-style-desc">${esc(current?.description||'优先沿用你已有的表达习惯与文风。')}</p>
    <div class="flow-options-pair"><div><label class="label" for="flow-perspective">叙事视角</label><select class="select" id="flow-perspective">${[['auto','沿用原文'],['third-limited','第三人称限知'],['first','第一人称'],['ensemble','群像多视角']].map(([v,t])=>`<option value="${v}" ${v===(g.perspective||'auto')?'selected':''}>${t}</option>`).join('')}</select></div><div><label class="label" for="flow-pace">叙事节奏</label><select class="select" id="flow-pace">${[['balanced','张弛均衡'],['slow','细腻慢热'],['fast','紧凑推进']].map(([v,t])=>`<option value="${v}" ${v===(g.pace||'balanced')?'selected':''}>${t}</option>`).join('')}</select></div></div>

    <div class="len-presets">${(typeof LENGTH_PRESETS!=='undefined'?LENGTH_PRESETS:[]).map((p,i)=>`<button type="button" class="tag-chip" data-len-preset="${i}">${p.label} · ${p.count} 章</button>`).join('')}</div><p>支持 1–${typeof MAX_CHAPTERS!=='undefined'?MAX_CHAPTERS:2000} 章，每章 500–10000 字。超过 60 章会自动分卷规划，细纲每批 12 章，正文逐章保存，可随时停止、下次继续。</p><p>本次计划会作为新章节加入作品，已有内容保留。</p></div>
    ${flowStoryHtml(g)}
  </section>`;
}

function flowTaskParametersHtml(g) {
  let official=false;try{official=new URL(AI.cfg.endpoint).hostname==='api.deepseek.com';}catch(_){}
  const params=aiGenerationTaskParams(g);
  const flash=official&&(params.model||AI.cfg.model)==='deepseek-flash';
  const fields=[['temperature','Temperature',0,2,0.1,false],['topP','Top P',official?0.01:0,1,0.05,flash],
    ['frequencyPenalty','Frequency penalty',-2,2,0.1,official],['presencePenalty','Presence penalty',-2,2,0.1,official],
    ['maxTokens','Max tokens',1,official?393216:1000000,1,false]];
  const latest=Object.entries(g.lastAttempts||{});
  return `<details class="flow-notice" id="flow-task-parameters"><summary>本次任务参数 · 留空继承全局配置</summary>
    <p>全局模型：${esc(AI.cfg.model||'离线')} · Temperature ${esc(String(AI.cfg.temperature))}。暂停和重试沿用原快照；下列设置用于新任务。Token 上限不等于正文目标字数。</p>
    ${official?`<p class="small muted">${flash?'DeepSeek Flash 非思考模式的 Top P 固定为 1。':''}DeepSeek 当前接口不支持频率和存在惩罚。</p>`:''}
    <label class="label">本任务模型（同一接口）<input class="input" id="flow-task-model" maxlength="200" placeholder="继承全局" value="${esc(String(params.model||''))}"></label>
    <div class="flow-options-pair">${fields.map(([key,label,min,max,step,disabled])=>`<label class="label">${label}<input class="input" type="number" data-flow-task-param="${key}" ${disabled?'data-flow-unsupported="1" disabled':''} min="${min}" max="${max}" step="${step}" placeholder="${disabled?(key==='topP'?'固定为 1':'接口不支持'):'继承全局'}" value="${esc(String(params[key]??''))}"></label>`).join('')}</div>
    ${latest.length?`<p>最近请求：${latest.map(([stage,m])=>`${esc(stage)} · ${esc(m.parameters?.model||'')} · T=${esc(String(m.parameters?.temperature??''))} · ${esc(m.status||'')} · ${Number(m.elapsedMs||0)} ms · ${Number.isFinite(m.usage?.totalTokens)?m.usage.totalTokens+' tokens':'未返回用量'}`).join('；')}</p>`:''}</details>`;
}

async function flowImportSkills(novelId,file){
 if(!file)return;
 try{
   if(file.size>128000)throw new Error('Skill 文件不能超过 128 KB。');
   const imported=parseWritingSkillImport(await file.text());
   if(S.novel?.id!==novelId)return;
   await flowSaveForm();
   const saved=await dbGet('novels',novelId),merged=new Map((saved?.generation?.customSkills||[]).map(s=>[s.id,s]));
   for(const skill of imported){if(merged.has(skill.id)&&merged.get(skill.id).source!=='imported')throw new Error('Skill 标识与作者规则冲突：'+skill.id);merged.set(skill.id,skill);}
   await flowPersist(novelId,{customSkills:[...merged.values()]});
   if(S.novel?.id===novelId&&S.view==='generation'){VIEWS.generation.render();$('#flow-skills').open=true;}
   toast(`已导入 ${imported.length} 条，查看后可启用。`,'ok');
 }catch(e){toast('导入 Skills 失败：'+e.message,'err');}
}

function flowSkillsHtml(g) {
  const selection=selectWritingSkills(g,_flowTab==='chapters'?'plan':_flowTab);
  return `<details class="flow-notice" id="flow-skills"><summary>写作 Skills · ${selection.skills.length} 项适用</summary><p>只补充写作方法，不改变模型参数或作品事实。作者要求优先；互斥且无法判断的规则会停用并列出。</p>${WRITING_SKILLS.filter(s=>!s.group).map(s=>`<label class="small" style="display:block;margin:8px 0"><input type="checkbox" data-flow-skill="${esc(s.id)}" ${!(g.disabledSkillIds||[]).includes(s.id)?'checked':''}> ${esc(s.id)} · 内置 v${s.version}<span class="muted"> ${esc(s.text)}</span></label>`).join('')}<label class="label" for="flow-skill-pace">节奏方法</label><select class="select" id="flow-skill-pace">${[['auto','按题材和场景选择'],['slow-burn','慢热铺陈'],['fast-hook','紧凑推进'],['off','停用节奏方法']].map(([id,label])=>`<option value="${id}" ${id===((g.skillIds||[]).find(id=>['slow-burn','fast-hook'].includes(id))||((g.disabledSkillIds||[]).includes('slow-burn')&&(g.disabledSkillIds||[]).includes('fast-hook')?'off':'auto'))?'selected':''}>${label}</option>`).join('')}</select><label class="label" for="flow-custom-skill">作者自定义写作方法</label><textarea class="textarea" id="flow-custom-skill" placeholder="例如：本章是日常过渡，不强制制造悬念；对话保留人物语气。">${esc((g.customSkills||[]).find(s=>s.id==='author-custom')?.text||'')}</textarea><label class="label" for="flow-skill-file">导入写作方法（JSON）</label><input class="input" id="flow-skill-file" type="file" accept=".json,application/json"><p class="small muted">导入后先查看规则，再启用；文件不会执行任何操作。</p>${(g.customSkills||[]).filter(s=>s.source==='imported').map(s=>`<details><summary>${esc(s.id)} · v${esc(String(s.version))}${s.required?' · 必需':''}</summary><p>${esc(s.text)}</p><label class="small"><input type="checkbox" data-flow-custom-enable="${esc(s.id)}" ${s.enabled!==false?'checked':''}> 本作品启用</label></details>`).join('')}
    <label class="label" for="flow-skill-task">仅本次生成使用</label><select class="select" id="flow-skill-task"><option value="">沿用作品设置</option><option value="off">暂时停用可选 Skills</option><option value="slow-burn">慢热铺陈</option><option value="fast-hook">紧凑推进</option></select>${selection.conflicts.length?`<p class="flow-row-error">${selection.conflicts.map(c=>`${esc(c.group)}：${c.resolution==='author_override'?'已按作者要求覆盖':c.resolution==='required_conflict'?'必需规则互斥，请调整后运行':'规则互斥，已停用'} ${esc((c.skills||c.suppressed||[]).join('、'))}`).join('；')}</p>`:''}<p class="small muted">本步骤实际使用：${selection.skills.map(s=>esc(s.id)).join('、')||'无适用规则'}</p></details>`;
}

/* ---------- 开书标签 ---------- */
function flowChip(group, val, on, label) {
  return `<button type="button" class="tag-chip ${on ? 'on' : ''}" data-tag-group="${esc(group)}" data-tag-val="${esc(val)}" aria-pressed="${on}">${esc(label || val)}</button>`;
}
function flowSubsHtml(t) {
  const gen = TAG_GENRES.find(x => x.id === t.genre);
  if (!gen) return '<span class="tag-hint">先选一个大类，这里会出现细分流派</span>';
  return gen.subs.map(s => flowChip('subs', s, (t.subs || []).includes(s))).join('');
}
function flowTagsHtml(g) {
  if (typeof TAG_GENRES === 'undefined') return '';
  const t = g.tags || {};
  const craft = Array.isArray(g.craft) ? g.craft : CRAFT_RULES.filter(r => r.on).map(r => r.id);
  const authors = authorStyleOptions();
  const groups = [...new Set(authors.map(a => a.group))];
  const has = (k, v) => Array.isArray(t[k]) ? t[k].includes(v) : t[k] === v;
  const row = (label, body, note) => `<div class="tag-row"><div class="tag-label">${label}${note ? `<span>${note}</span>` : ''}</div><div class="tag-items">${body}</div></div>`;
  return `<section class="flow-tags card" id="flow-tags">
    <div class="flow-tags-head"><div><span class="flow-eyebrow">开书 · 第一步</span><h2>选标签，搭出你的书</h2>
    <p>选好题材和标签就能直接生成，故事想法可以不写。选中的题材会自动带上对应的写作法则、名家文风和爽点套路。</p></div>
    <button type="button" class="btn btn-ghost btn-sm" id="flow-tags-clear">清空标签</button></div>
    ${row('题材大类', TAG_GENRES.map(x => flowChip('genre', x.id, t.genre === x.id, x.label)).join(''), '单选')}
    ${row('细分流派', `<div id="flow-subs" class="tag-items">${flowSubsHtml(t)}</div>`, '可多选')}
    ${TAG_GROUPS.map(grp => row(grp.label, grp.items.map(v => flowChip(grp.key, v, has(grp.key, v))).join(''), grp.multi ? '可多选' : '单选')).join('')}
    ${row('爽点套路', TROPE_TAGS().map(x => flowChip('tropes', x.label, (t.tropes || []).includes(x.label))).join(''), '可多选 · 附带对应爽法要点')}
    <div class="tag-row"><div class="tag-label">名家文风<span>可选</span></div><div class="tag-items"><select class="select" id="flow-author"><option value="">不指定，按题材自然发挥</option>${groups.map(gr => `<optgroup label="${esc(gr)}">${authors.filter(a => a.group === gr).map(a => `<option value="${esc(a.id)}" ${t.author === a.id ? 'selected' : ''}>${esc(a.label)}</option>`).join('')}</optgroup>`).join('')}</select></div></div>
    <div class="tag-row"><div class="tag-label">自定义标签</div><div class="tag-items"><input class="input" id="flow-tag-custom" placeholder="用逗号分隔，例如：师徒、复仇、海上冒险" value="${esc(t.custom || '')}"></div></div>
    <details class="flow-advanced"><summary>写作打磨 <span>· 来自参考预设的写作规则，默认开启前七条</span></summary>
    <div class="tag-items craft-items">${CRAFT_RULES.map(r => `<button type="button" class="tag-chip ${craft.includes(r.id) ? 'on' : ''}" data-tag-group="craft" data-tag-val="${r.id}" aria-pressed="${craft.includes(r.id)}" title="${esc(r.text)}">${esc(r.label)}</button>`).join('')}</div></details>
    <div class="tag-summary" id="flow-tag-summary">${esc(typeof tagBrief === 'function' ? tagBrief(g).replace(/^[^\n]*\n/, '') : '') || '尚未选择标签'}</div>
  </section>`;
}
function flowReadTags() {
  if (typeof TAG_GROUPS === 'undefined') return null;
  const box = $('#flow-tags'); if (!box) return null;
  const pick = k => $$(`[data-tag-group="${k}"].on`, box).map(b => b.dataset.tagVal);
  const tags = { genre: pick('genre')[0] || '', subs: pick('subs'), tropes: pick('tropes'),
    author: $('#flow-author')?.value || '', custom: $('#flow-tag-custom')?.value || '' };
  for (const grp of TAG_GROUPS) tags[grp.key] = grp.multi ? pick(grp.key) : (pick(grp.key)[0] || '');
  return { tags, craft: pick('craft') };
}
function flowBindTags(save) {
  if (typeof TAG_GROUPS === 'undefined') return;
  const box = $('#flow-tags'); if (!box || !box.addEventListener) return;
  const single = new Set(['genre', ...TAG_GROUPS.filter(x => !x.multi).map(x => x.key)]);
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-tag-group]');
    if (b) {
      const grp = b.dataset.tagGroup, turnOn = !b.classList.contains('on');
      if (single.has(grp)) $$(`[data-tag-group="${grp}"]`, box).forEach(x => { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); });
      b.classList.toggle('on', turnOn); b.setAttribute('aria-pressed', String(turnOn));
      if (grp === 'genre') $('#flow-subs').innerHTML = flowSubsHtml({ genre: turnOn ? b.dataset.tagVal : '' });
    } else if (e.target.id === 'flow-tags-clear') {
      $$('[data-tag-group]:not([data-tag-group="craft"])', box).forEach(x => { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); });
      $('#flow-subs').innerHTML = flowSubsHtml({}); $('#flow-author').value = ''; $('#flow-tag-custom').value = '';
    } else return;
    const r = flowReadTags();
    $('#flow-tag-summary').textContent = tagBrief(r).replace(/^[^\n]*\n/, '') || '尚未选择标签';
    save();
  });
}

function flowStoryHtml(g){
 const select=(id,options,value)=>`<select class="select" id="${id}">${options.map(([v,t])=>`<option value="${v}" ${v===(value||'auto')?'selected':''}>${t}</option>`).join('')}</select>`;
 return `<details class="flow-advanced flow-story-parameters" open><summary>人物与故事走向 <span>· 都可以自定义，不填则按故事需要安排</span></summary><div class="flow-story-grid">
 <div><label class="label" for="flow-heroines">女主数量</label><input class="input" id="flow-heroines" type="number" min="0" max="20" placeholder="自动安排" value="${g.heroineCount??''}"></div>
 <div><label class="label" for="flow-supporting">核心配角数量</label><input class="input" id="flow-supporting" type="number" min="0" max="100" placeholder="自动安排" value="${g.supportingCount??''}"></div>
 <div><label class="label" for="flow-plot-pace">情节发展速度</label>${select('flow-plot-pace',[['auto','按故事需要'],['slow','慢热铺陈 · 渐进成长'],['balanced','稳步推进 · 阶段转折'],['fast','快速展开 · 尽早进入冲突']],g.plotPace)}</div>
 <div><label class="label" for="flow-villain">反派类型</label>${select('flow-villain',[['auto','由故事需要决定'],['complex','立场冲突 · 动机复杂'],['oppressive','强势压迫 · 明确威胁'],['hidden','幕后布局 · 逐渐揭晓'],['rival','竞争对手 · 可敌可友'],['system','制度或环境 · 非单一恶人'],['none','不设固定反派']],g.villainType)}</div>
 </div><div class="flow-story-details"><div><label class="label" for="flow-villain-desc">具体反派要求</label><textarea class="textarea" id="flow-villain-desc" placeholder="例如：表面温和的馆长，有保护城市的动机；前十章不暴露身份。">${esc(g.villainDescription||'')}</textarea></div><div><label class="label" for="flow-ending">结局方向</label><input class="input" id="flow-ending" placeholder="自动 / 圆满 / 开放式 / 留下一卷悬念，或自己描述" value="${esc(g.ending||'')}"><p class="assistant-help">女主数量指主要女性角色，不默认等于恋爱对象。你可以在补充要求里指定人物关系与感情线。</p></div></div></details>`;
}

function flowOutputHtml(g) {
  const step = FLOW_STEPS.find(s => s[0] === _flowTab);
  let output='';
  if (['setting','outline'].includes(_flowTab)) {
    const title = _flowTab === 'setting' ? '创意与设定草案' : '全书大纲草案';
    const nextTab = _flowTab === 'setting' ? 'outline' : 'chapters';
    const nextLabel = _flowTab === 'setting' ? '下一步：前往全书大纲' : '下一步：前往分章细纲';
    output = `<label class="label" for="flow-text">${title} <span>· 直接修改，下次生成会使用你的版本</span></label><textarea class="textarea flow-text" id="flow-text" data-stage="${_flowTab}" placeholder="点击生成这一步，或把你已经写好的方案粘贴到这里。">${esc(g[_flowTab])}</textarea><div class="assistant-actions"><button class="btn btn-ai" data-ai-edit="flow-text">${ICO.spark}按要求改写 / 补充</button>${String(g[_flowTab]||'').trim()?`<button class="btn btn-primary" type="button" data-flow-jump="${nextTab}">${nextLabel} ${ICO.arrow}</button>`:''}<span class="assistant-help">框选文字可以只改选区；不选文字则调整这一步。</span></div>`;
  } else if (_flowTab === 'chapters') {
    output = g.chapters.length ? `<div class="flow-chapter-list">${g.chapters.map((c,i) => `<article class="flow-chapter" data-flow-row="${esc(c.key)}"><span class="flow-chapter-num">${String(i+1).padStart(2,'0')}</span><div><label class="label" for="fc-title-${i}">章节标题</label><input class="input" id="fc-title-${i}" data-row-title value="${esc(c.title)}"><label class="label" for="fc-summary-${i}">本章情节与目标</label><textarea class="textarea" id="fc-summary-${i}" data-row-summary>${esc(c.summary)}</textarea>${flowDependencyControls(c)}</div></article>`).join('')}</div><button class="btn btn-primary" id="flow-body-run">确认大纲与细纲，开始生成章节正文</button>` : `<div class="flow-empty">先基于全书大纲把故事拆成 ${g.chapterCount} 个章节细纲。每章的标题、冲突和情节都可以单独微调，确认后再生成正文。${!String(g.outline||'').trim()?`<div style="margin-top:12px"><button type="button" class="btn btn-sm" data-flow-jump="outline">先完成第 02 步：全书大纲</button></div>`:''}</div>`;
  } else {
    const missingTab = !String(g.setting||'').trim() ? 'setting' : !String(g.outline||'').trim() ? 'outline' : 'chapters';
    const missingLabel = missingTab === 'setting' ? '前往第 01 步：创意与设定' : missingTab === 'outline' ? '前往第 02 步：全书大纲' : '前往第 03 步：分章细纲';
    output = g.chapters.length ? `<div class="flow-queue">${g.chapters.map((c,i) => {
      const status = ({done:'初稿已保存',running:'生成中',paused:'已暂停',error:'待重试',pending:'待生成'})[c.status] || '待生成';
      return `<article class="flow-queue-row" data-flow-queue-row="${esc(c.key)}"><span class="flow-chapter-num">${String(i+1).padStart(2,'0')}</span><div><b>${esc(c.title)}</b><p>${esc(c.summary).slice(0,180)}</p>${c.error ? `<p class="flow-row-error">${esc(c.error)}</p>` : ''}${c.qualityPreflight ? `<p class="muted small">质量预检：${esc(({pass:'通过',warning:'字数偏差提醒',fail:'未通过，需审校'})[c.qualityPreflight.status||c.qualityPreflight.length?.status]||c.qualityPreflight.status||c.qualityPreflight.length?.status)} · ${Number(c.qualityPreflight.length?.actual||0)} / ${Number(c.qualityPreflight.length?.target||0)} 字；文学质量请到 AI 审校复核。</p>` : ''}${c.content && c.status !== 'done' ? `<details><summary>查看已保留的部分草稿</summary><pre>${esc(c.content)}</pre></details>` : ''}</div><div class="flow-queue-action"><span data-flow-status class="tag ${c.status==='done' ? 'tag-jade':'tag-line'}">${status}</span>${c.chapterId ? `<button class="btn btn-sm" data-flow-write="${c.chapterId}">打开写作</button>` : `<button class="btn btn-sm" data-flow-generate="${esc(c.key)}">${c.status==='error'||c.status==='paused'?'继续本章':'生成本章'}</button>`}${!c.chapterId&&c.parameterSnapshot&&['paused','error'].includes(c.status)?`<button class="btn btn-ghost btn-sm" data-flow-new-attempt="${esc(c.key)}" title="已生成的旧草稿会保留在草稿箱">按当前参数另起草稿</button>`:''}</div></article>`;
    }).join('')}</div><button class="btn btn-primary" id="flow-body-run">继续生成未完成章节</button>` : `<div class="flow-empty">章节正文在最后一步生成。请先依次完成 01 创意与设定 → 02 全书大纲 → 03 分章细纲。<div style="margin-top:12px"><button type="button" class="btn btn-primary btn-sm" data-flow-jump="${missingTab}">${missingLabel}</button></div></div>`;
  }
  return `<div class="flow-output-head"><div><span class="flow-eyebrow">${String(FLOW_STEPS.findIndex(s=>s[0]===_flowTab)+1).padStart(2,'0')} / 04</span><h2>${step[1]}</h2></div>${_flowTab !== 'body' ? `<button class="btn btn-ai" id="flow-stage-run">${ICO.spark}${g[_flowTab] && (_flowTab!=='chapters'||g.chapters.length) ? '重新生成这一步' : '生成这一步'}</button>`:''}</div>${output}`;
}

function flowDependencyControls(row) {
  return `<label class="label" style="margin-top:8px"><input type="checkbox" data-row-reviewed ${row.dependencyReviewed ? 'checked' : ''}> 作者确认：本章为独立支线，无前章依赖</label>${row.dependencyReason ? `<p class="flow-row-error">${esc(row.dependencyReason)}</p><button type="button" class="btn btn-sm" data-row-accept="${esc(row.key)}">已核对，继续本章</button>` : ''}`;
}

async function flowAcceptDependencies(novelId, key = null) {
  await flowSaveForm();
  const novel = await dbGet('novels',novelId);
  if (!novel) throw new Error('原作品已删除。');
  const current = GEN.state(novel);
  const chapters = current.chapters.map(row => !key || row.key === key ? {...row,dependencyState:'ready',dependencyReason:'',error:''} : row);
  const blockedKeys = chapters.filter(row => row.dependencyState === 'blocked').map(row => row.key);
  const uncertainKeys = chapters.filter(row => row.dependencyState === 'uncertain').map(row => row.key);
  await flowPersist(novelId,{chapters,stale:Boolean(blockedKeys.length || uncertainKeys.length),dependencyImpact:{...current.dependencyImpact,blockedKeys,uncertainKeys,reviewedAt:now()}});
  if (S.novel?.id === novelId && S.view === 'generation') VIEWS.generation.render();
}

function flowReadForm() {
  const changes={};
  const parameterInputs=$$('[data-flow-task-param]');
  if(parameterInputs.length){
    const taskParams={};
    for(const el of parameterInputs)if(el.dataset.flowUnsupported!=='1'&&el.value.trim()!=='')taskParams[el.dataset.flowTaskParam]=Number(el.value);
    const model=$('#flow-task-model')?.value.trim();
    if(model)taskParams.model=model;
    const fingerprint=aiRequestFingerprint(AI.cfg.endpoint||''),saved=S.novel?.generation?.taskParamsEndpoint;
    if(Object.keys(taskParams).length||!saved||saved===fingerprint){
      changes.taskParams=taskParams;
      changes.taskParamsEndpoint=fingerprint;
    }
  }
  const skillInputs=$$('[data-flow-skill]');
  if(skillInputs.length){const pace=$('#flow-skill-pace')?.value||'auto';changes.skillIds=['slow-burn','fast-hook'].includes(pace)?[pace]:[];changes.disabledSkillIds=skillInputs.filter(el=>!el.checked).map(el=>el.dataset.flowSkill);if(pace==='off')changes.disabledSkillIds.push('slow-burn','fast-hook');}
  const customSkill=$('#flow-custom-skill');
  if(customSkill&&S.novel){const flags=new Map($$('[data-flow-custom-enable]').map(el=>[el.dataset.flowCustomEnable,el.checked]));changes.customSkills=(GEN.state(S.novel).customSkills||[]).filter(s=>s.id!=='author-custom').map(s=>flags.has(s.id)?{...s,enabled:flags.get(s.id)}:s);if(customSkill.value.trim())changes.customSkills.push({id:'author-custom',version:1,source:'author',text:customSkill.value.trim()});}
  const seed=$('#flow-seed');
  if(seed) {
    changes.seed=seed.value; changes.instructions=$('#flow-instructions').value;
    changes.chapterCount=Number($('#flow-count').value);
    changes.chapterWords=Number($('#flow-words').value);
    const contextBudget=$('#flow-context-budget');if(contextBudget)changes.contextBudget=Number(contextBudget.value)||10000;
    changes.styleId=$('#flow-style').value;
    changes.perspective=$('#flow-perspective').value;
    changes.pace=$('#flow-pace').value;
    changes.heroineCount=$('#flow-heroines').value===''?null:Number($('#flow-heroines').value);
    changes.supportingCount=$('#flow-supporting').value===''?null:Number($('#flow-supporting').value);
    changes.plotPace=$('#flow-plot-pace').value;
    changes.villainType=$('#flow-villain').value;
    changes.villainDescription=$('#flow-villain-desc').value;
    changes.ending=$('#flow-ending').value;
  }
  const tg=typeof flowReadTags==='function'?flowReadTags():null; if(tg){changes.tags=tg.tags;changes.craft=tg.craft;}
  const text=$('#flow-text'); if(text) changes[text.dataset.stage]=text.value;
  const rows=$$('[data-flow-row]');
  if(rows.length && S.novel) {
    changes._chapterEdits=rows.map(el=>{
      const reviewed=$('[data-row-reviewed]',el);
      return {key:el.dataset.flowRow,title:$('[data-row-title]',el).value,summary:$('[data-row-summary]',el).value,
        ...(reviewed ? {dependencyReviewed:Boolean(reviewed.checked),...(reviewed.checked ? {dependsOn:[]} : {})} : {})};
    });
  }
  const title=$('#flow-title'); if(title) changes._title=title.value.trim();
  return changes;
}

function flowPersist(id,changes) {
  const patch={...changes}; const title=patch._title,edits=patch._chapterEdits; delete patch._title;delete patch._chapterEdits;
  _flowSaveQueue=_flowSaveQueue.catch(()=>{}).then(async()=>{
    if(title) {
      if(typeof dbUpdateExisting==='function'&&typeof _db!=='undefined'&&_db)await dbUpdateExisting('novels',id,n=>n.title===title?null:{...n,title});
      else{const n=await dbGet('novels',id);if(n&&n.title!==title)await dbPut('novels',{...n,title});}
      if(S.novel?.id===id)S.novel.title=title;
    }
    const state=await GEN.save(id,edits?g=>{const byKey=new Map(edits.map(edit=>[edit.key,edit]));return {...patch,chapters:g.chapters.map(row=>({...row,...byKey.get(row.key)}))};}:patch);
    if(S.novel?.id===id) {
      S.novel.generation=state;
      const saved=$('#flow-save-state'); if(saved) saved.textContent='修改已保存 · 下一步会使用你的版本';
      updateCrumb(S.view);
    }
    return state;
  });
  return _flowSaveQueue;
}

async function flowSaveForm() {
  clearTimeout(_flowSaveTimer); _flowSaveTimer=null;
  if(GEN.runtime.running) return _flowSaveQueue;
  if(S.novel && S.view==='generation' && _flowNovelId === S.novel.id) return flowPersist(S.novel.id,flowReadForm());
  return _flowSaveQueue;
}

function flowShowError(err) {
  const text=err?.message || String(err);
  const el=$('#flow-error'); if(el) el.textContent=text;
  toast(text,'err');
}

async function flowRun(stage,key,novelId = S.novel?.id,newAttempt=false) {
  const skillSelect=$('#flow-skill-task'),skillOverride=skillSelect?.value||'';if(skillSelect)skillSelect.value='';
  const id=novelId;
  const selection=typeof _novelSelection==='number'?_novelSelection:0;
  try {
    if(!id) throw new Error('请先选择作品。');
    await flowSaveForm(); await flushEditor();
    const novel=await dbGet('novels',id);
    if(!novel) throw new Error('原作品已被删除，未开始生成。');
    const g=GEN.state(novel);
    if(!S.ai.on) throw new Error('AI 功能已关闭，请到设置中开启后再生成。');
    if(![g.seed,g.setting,g.outline].some(value=>String(value||'').trim()) && !(g.tags&&g.tags.genre)) { $('#flow-seed')?.focus(); throw new Error('先填写想法、设定或大纲，或选一个题材标签。'); }
    if(AI.cfg.provider!=='openai-compatible'||!AI.cfg.endpoint||!AI.cfg.model) {
      throw new Error('请先用右上角的模型选择器连接一个模型。');
    }
    if(!Number.isInteger(g.chapterCount)||g.chapterCount<1||g.chapterCount>(typeof MAX_CHAPTERS!=='undefined'?MAX_CHAPTERS:2000)||!Number.isInteger(g.chapterWords)||g.chapterWords<500||g.chapterWords>10000) throw new Error(`计划章数须为 1–${typeof MAX_CHAPTERS!=='undefined'?MAX_CHAPTERS:2000}，每章目标字数须为 500–10000。`);
    if(g.heroineCount!==null&&g.heroineCount!==undefined&&(!Number.isInteger(g.heroineCount)||g.heroineCount<0||g.heroineCount>20)) throw new Error('女主数量可留空自动安排，或填 0–20。');
    if(g.supportingCount!==null&&g.supportingCount!==undefined&&(!Number.isInteger(g.supportingCount)||g.supportingCount<0||g.supportingCount>100)) throw new Error('核心配角数量可留空自动安排，或填 0–100。');
    if(stage==='body'&&S.novel?.id===id&&S.view==='generation'&&_flowTab!=='body'){
      _flowTab='body';
      VIEWS.generation.render();
    }
    const pending = key ? GEN.generateChapter(id,key,{onUpdate:flowUpdateProgress,newAttempt,skillOverride}) : GEN.run(id,stage,{onUpdate:flowUpdateProgress,skillOverride});
    flowUpdateProgress();
    try { const result=await pending;if(result?.status==='paused')toast(result.error||'任务已暂停，核对后可继续。','warn');else toast(stage==='plan'?'整套方案已保存，可以逐步微调。':'本次生成已保存。','ok'); }
    finally {
      await loadNovels();
      if(S.novel?.id===id) {
        const n=await dbGet('novels',id);
        if(S.novel?.id!==id||(typeof _novelSelection==='number'&&selection!==_novelSelection))return;
        S.novel=n;
        await loadNovelData(); await refreshNovelSwitch();
        if(S.view==='generation'&&S.novel?.id===id&&(typeof _novelSelection!=='number'||selection===_novelSelection)) { if(stage==='plan') _flowTab='chapters'; VIEWS.generation.render(); }
      }
    }
  } catch(err) { flowShowError(err); }
}

function flowUpdateProgress() {
  const r=GEN.runtime, el=$('#flow-progress'); if(!el) return;
  const active=r.running;
  const mine=active&&r.novelId===S.novel?.id;
  const name=FLOW_STEPS.find(s=>s[0]===r.stage)?.[1]||'方案';
  // Keep the button mounted while chunks arrive, including between mouse down and up.
  const mode=active ? `${r.novelId}:${mine}:${name}` : 'idle';
  if(el.dataset.progressMode!==mode) {
    el.dataset.progressMode=mode;
    el.innerHTML=active ? `<span class="dot saving"></span><span>${mine?'正在生成 '+name:'另一部作品正在生成'} · ${r.stage==='body'?'正文会定期保存，停止后可继续':'完成后自动保存'}</span>${mine&&r.stage==='body'?'<span class="muted small" id="flow-checkpoint"></span>':''}<button class="btn btn-sm" id="flow-stop">停止生成</button>` : '';
    const stop=$('#flow-stop'); if(stop) stop.onclick=()=>{GEN.stop();stop.disabled=true;stop.textContent='正在停止…';};
  }
  $$('#view-generation input,#view-generation textarea,#view-generation select,#flow-ideas,#flow-plan,#flow-all,#flow-stage-run,#flow-body-run,#flow-accept,[data-flow-generate],[data-flow-new-attempt]').forEach(b=>b.disabled=active||b.dataset?.flowUnsupported==='1');
  const wrap=$('#flow-preview-wrap'); if(wrap) {wrap.hidden=!mine;$('#flow-preview').textContent=mine?(r.stage==='chapters'?flowPlanPreview(r.preview):r.preview||'正在等待模型输出…'):'';}
  const checkpoint=$('#flow-checkpoint');
  if (checkpoint) {
    const text = mine && r.stage==='body' && r.chapterKey ? `本章已保存 ${fmtNum(r.savedDraftWords || 0)} 字` : '';
    if (checkpoint.textContent !== text) checkpoint.textContent = text;
  }
  if(mine&&Array.isArray(r.planRows)) {
    const count=$('#flow-completed-count');if(count)count.textContent=`${r.planRows.filter(row=>row.status==='done').length} / ${r.planRows.length} 章初稿已完成`;
    const queue=new Map($$('[data-flow-queue-row]').map(node=>[node.dataset.flowQueueRow,node]));
    for(const row of r.planRows) {
      const node=queue.get(row.key),badge=node&&$('[data-flow-status]',node);if(!badge)continue;
      badge.textContent=({done:'初稿已保存',running:'生成中',paused:'已暂停',error:'待重试',pending:'待生成'})[row.status]||'待生成';
      badge.className='tag '+(row.status==='done'?'tag-jade':'tag-line');
    }
  }
}

function flowPlanPreview(raw){
 try{const rows=JSON.parse(String(raw).replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''));if(Array.isArray(rows))return rows.map((r,i)=>`${i+1}. ${r.title}\n${r.summary}`).join('\n\n');}catch(_){}
 const titles=[...String(raw||'').matchAll(/"title"\s*:\s*"((?:\\.|[^"\\])*)/g)].map(m=>{try{return JSON.parse('"'+m[1].replace(/\\$/,'')+'"');}catch(_){return m[1];}});
 return titles.length?'正在拆分章节：\n'+titles.map((t,i)=>`${i+1}. ${t}`).join('\n'):'正在整理每章的情节、冲突与衔接…';
}

window.addEventListener('beforeunload',e=>{
  if(GEN.runtime.running||_flowSaveTimer) { e.preventDefault();e.returnValue=''; }
});

