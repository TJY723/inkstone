/* 小范围修改与自然语言创作：候选先保存，采纳时校验原文和作品归属。 */
const COLLAB = (() => {
 const kinds=['character','location','item','rule','event','note','chapter','outline'];
 const runtime={running:false,novelId:null,preview:''};let controller=null;
 const labels={character:'人物',location:'地点',item:'物品',rule:'规则',event:'事件',note:'资料',chapter:'章节',outline:'大纲节点'};
 async function novel(id){const n=await dbGet('novels',id);if(!n)throw new Error('作品不存在，请重新选择。');return n;}
 function check(){
  if(typeof S!=='undefined'&&S.ai?.on===false)throw new Error('AI 功能已关闭，请到设置中开启。');
  if(AI.cfg.provider!=='openai-compatible'||!AI.cfg.endpoint||!AI.cfg.model)throw new Error('先到设置中连接 DeepSeek 或兼容 API。');
  const u=new URL(AI.cfg.endpoint);if(!['http:','https:'].includes(u.protocol))throw new Error('接口地址需要 http 或 https。');
  if(u.hostname==='api.deepseek.com'&&!AI.cfg.apiKey)throw new Error('请先在设置中填写 DeepSeek 密钥。');
 }
 async function withTask(id,work){
  if(AI.busy||runtime.running)throw new Error('已有 AI 任务正在进行，请稍候。');
  check();AI.busy=true;controller=new AbortController();Object.assign(runtime,{running:true,novelId:id,preview:''});
  if(typeof aiNotifyState==='function')aiNotifyState();
  try{return await work(controller.signal);}finally{runtime.running=false;controller=null;AI.busy=false;if(typeof aiNotifyState==='function')aiNotifyState();}
 }
 function stop(){controller?.abort();}
 const _isCandidateEntity = e => typeof isUnconfirmedEntity === 'function'
  ? isUnconfirmedEntity(e)
  : Boolean(!e || e.status === 'candidate' || e.status === 'rejected' || e.authority === 'candidate_reference' || e.authority === 'ai_unverified' || (e.origin === 'ai_extracted' && e.authority !== 'user_confirmed' && e.status !== 'confirmed'));
 async function context(n,query='',chapterId){
  if(typeof buildNovelContext==='function')return (await buildNovelContext(n.id,{purpose:'collaboration',query,chapterId})).text;
  const g=n.generation||{},entities=(await dbBy('entities','novelId',n.id)).filter(e=>!_isCandidateEntity(e));
  return `作品：${n.title}\n题材：${n.genre||''}\n简介：${n.description||''}\n创作想法：${g.seed||''}\n作者要求：${g.instructions||''}\n已确认设定：${g.setting||''}\n全书大纲：${g.outline||''}\n设定库：\n${entities.map(e=>e.name+'：'+(e.description||'')).join('\n')}\n${typeof storyRequirements==='function'?storyRequirements(g):''}`;
 }
 async function draft(id,payload,status='ready'){
  const record={novelId:id,intent:payload.intent,title:payload.title||'AI 修改候选',text:payload.text||'',payload:{...payload,novelId:id,status},createdAt:now()};
  if(payload.operationKey && status==='ready') record.operationKey=payload.operationKey;
  const draftId=record.operationKey && typeof dbAddUnique==='function'
   ? await dbAddUnique('drafts',record,'operationKey') : await dbAdd('drafts',record);
  const saved=record.operationKey ? await dbGet('drafts',draftId) : record;
  return {...saved.payload,draftId};
 }
 function bounds(input){
  const text=String(input.original??'');const start=Number(input.start),end=Number(input.end);
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<start||end>text.length)throw new Error('选区无效，请重新选择。');
  if(!String(input.instruction||'').trim())throw new Error('先写下希望 AI 怎样修改。');
  return {text,start,end};
 }
 function budget(input,length){
  const match=String(input.instruction||'').match(/(\d+)\s*(万)?\s*字/);
  const explicit=Number(input.targetWords)||(match?Number(match[1])*(match[2]?10000:1):0);
  const target=explicit||Math.max(300,Math.min(5000,Math.round(length*(input.mode==='expand'?2:input.mode==='shorten'?.65:1))));
  return {target,tokens:Math.min(16384,Math.max(2000,Math.ceil(target*1.8)))};
 }
 async function revise(id,input,opts={}){
  const {text,start,end}=bounds(input);const size=budget(input,end-start);
  const chapterId=input.chapterId??(['w-body','w-summary'].includes(input.source)&&S.novel?.id===id?S.chapter?.id:undefined);
  return withTask(id,async signal=>{
   const n=await novel(id),purpose=input.purpose||'body';let partial='';
   const payload={intent:'revision',title:'选区修改候选',original:text,start,end,instruction:input.instruction,source:input.source||'',text:''};
   try{
    const result=await aiGenerate({novelId:id,activity:'revision',system:'你是作者的中文创作编辑。只修改指定范围，尊重作者已确认的事实与具体要求；只返回要放回选区的文本，不附解释、前后原文或思考过程。\n'+writingGuide(n.generation||{},purpose),
     user:await context(n,input.instruction,chapterId)+`\n\n完整当前内容（用于理解上下文）：\n${text}\n\n指定范围：\n${text.slice(start,end)||'（在光标处插入新内容）'}\n\n作者本次要求：\n${input.instruction}\n修改方式：${input.mode||'rewrite'}。${input.targetWords||/\d+\s*(万)?\s*字/.test(input.instruction)?'目标约 '+size.target+' 字。':'篇幅服从作者要求：要求长则充分展开，要求短则精炼；未要求扩写时保持与选区相近的信息量。'}只返回替换或插入文本，选区之外内容不改。`,
     maxTokens:size.tokens,signal},(c,all)=>{partial=all;runtime.preview=all;opts.onUpdate?.(all);});
    if(!String(result||'').trim())throw new Error('没有生成可用内容，请重试。');
    return await draft(id,{...payload,text:result});
   }catch(e){if(e.partial||partial)await draft(id,{...payload,text:e.partial||partial},'partial');throw e;}
  });
 }
 function applyText(candidate,current){
  if(String(current)!==candidate.original)throw new Error('原文已经变化，候选不能直接覆盖。请重新选择，或复制候选后手动合并。');
  if(candidate.start<0||candidate.end<candidate.start||candidate.end>current.length)throw new Error('候选选区无效。');
  return current.slice(0,candidate.start)+candidate.text+current.slice(candidate.end);
 }
 function parse(text,type){
  let raw=String(text||'').trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');let value;
  try{value=JSON.parse(raw);}catch(_){throw new Error('AI 没有返回完整的结构化候选，请重试；已输出内容保留在草稿箱。');}
  if(!value||!kinds.includes(value.kind))throw new Error('候选类型无效，请重新生成。');
  if(type&&type!=='auto'&&value.kind!==type)throw new Error('返回类型与指定类型不一致，请重试。');
  if(typeof value.title!=='string'||!value.title.trim()||typeof value.text!=='string'||!value.text.trim())throw new Error('候选缺少名称或内容，请重试。');
  return {kind:value.kind,title:value.title.trim(),text:value.text.trim(),assumptions:Array.isArray(value.assumptions)?value.assumptions.map(String).slice(0,6):[]};
 }
 function composePreview(raw){
  const read=key=>{
   const match=String(raw||'').match(new RegExp('"'+key+'"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)'));
   if(!match)return '';
   let value=match[1].replace(/\\$/,'');
   try{return JSON.parse('"'+value+'"');}catch(_){return value.replace(/\\n/g,'\n').replace(/\\"/g,'"');}
  };
  const title=read('title'),text=read('text');
  return [title,text].filter(Boolean).join('\n\n')||'正在理解要求、整理创作内容…';
 }
 const compositions=new Map();
 async function compose(id,input,opts={}){
  const taskKey=typeof input.taskKey==='string'&&input.taskKey.trim()?input.taskKey:null;
  if(!taskKey)return composeOnce(id,input,opts);
  const key=id+':'+taskKey;
  if(compositions.has(key))return compositions.get(key);
  const pending=(async()=>{
   await novel(id);
   const existing=(await dbBy('drafts','novelId',id)).find(row=>row.intent==='compose'&&row.operationKey===taskKey&&row.payload?.status!=='partial');
   if(existing)return {...existing.payload,draftId:existing.id};
   return composeOnce(id,input,opts);
  })();
  compositions.set(key,pending);
  try{return await pending;}finally{if(compositions.get(key)===pending)compositions.delete(key);}
 }
 async function composeOnce(id,input,opts={}){
  if(!String(input.instruction||'').trim())throw new Error('说说你希望生成或补充什么。');
  if(input.type&&input.type!=='auto'&&!kinds.includes(input.type))throw new Error('生成类型无效。');
  const size=budget(input,String(input.instruction).length*3);
  return withTask(id,async signal=>{
   const n=await novel(id);let partial='';
   try{
    const text=await aiGenerate({novelId:id,activity:'entities',system:'你是中文小说创作助手。理解作者的自然语言要求，将其落实成具体可采纳的创作内容。忠实保留已有事实；不确定的新假设写在 assumptions 供作者确认，不杜撰已确定的事实。只输出 JSON 对象，不附代码或推理过程。\n'+writingGuide(n.generation||{},'entities'),
     user:await context(n)+`\n\n作者的本次要求：\n${input.instruction}\n\n内容类型：${input.type&&input.type!=='auto'?input.type:'根据要求选择最贴切的一类'}。允许类型：${kinds.join(', ')}。\n篇幅：${input.length==='brief'?'简短，直达要点':input.length==='full'?'充分展开，有具体细节与可用内容':'根据输入复杂度与明确要求决定，长要求不要压成短摘要'}。${input.targetWords?'目标约 '+size.target+' 字。':''}\n返回格式：{"kind":"类型","title":"名称或标题","text":"完整内容，人物/物品等写具体设定，章节写正文，大纲写具体情节节点","assumptions":["如有待作者确认的新增假设"]}。只产生本次要求的候选，不修改现有数据。`,
     maxTokens:input.length==='full'?Math.max(6000,size.tokens):size.tokens,signal},(c,all)=>{partial=all;runtime.preview=all;opts.onUpdate?.(all);});
    const candidate=parse(text,input.type||'auto');return await draft(id,{...candidate,intent:'compose',instruction:input.instruction,...(input.taskKey?{operationKey:input.taskKey}:{})});
   }catch(e){if(e.partial||partial)await draft(id,{intent:'compose',title:'未完成创作候选',text:composePreview(e.partial||partial),raw:e.partial||partial},'partial');throw e;}
  });
 }
 async function adoptRecord(candidate,changes={}){
  const id=Number(candidate.draftId),nid=Number(candidate.novelId),op='compose:'+id;
  const inspected=await dbGet('drafts',id);
  if(!inspected||inspected.novelId!==nid||inspected.intent!=='compose')throw new Error('找不到这份候选，请重新打开创作助手。');
  const kind=changes.kind??inspected.payload?.kind;
  if(!kinds.includes(kind))throw new Error('候选类型无效。');
  const entity=['character','location','item','rule','event'].includes(kind),store=entity?'entities':kind==='note'?'notes':kind==='chapter'?'chapters':'outline';
  return _agentTransaction(['novels','drafts',store],async tx=>{
   const drafts=tx.objectStore('drafts'),table=tx.objectStore(store),novels=tx.objectStore('novels');
   const saved=await _agentRequest(drafts.get(id)),n=await _agentRequest(novels.get(nid));
   if(!n||n.archived||!saved||saved.novelId!==nid||saved.intent!=='compose'||saved.status==='discarded'||saved.payload?.status==='partial')throw new Error('候选或作品已变化，未保存。');
   const existingReceipts=await _agentRequest(drafts.index('novelId').getAll(nid));
   const prior=existingReceipts.find(r=>r.intent==='agent-receipt'&&(r.operationKey===op||r.payload?.changes?.some(c=>c.store==='drafts'&&c.id===id&&c.after?.payload?.applied)));
   if(prior){
    if(prior.status==='undone')throw new Error('此操作已撤销，请在操作历史中恢复。');
    const record=prior.records[0];if(record.store!==store)throw new Error('候选已采纳到其他类型。');
    const current=await _agentRequest(table.get(record.id));if(!current||current.novelId!==nid)throw new Error('此前采纳的内容已删除。');
    return {...record,novelId:nid,kind,receiptId:prior.id,replayed:true};
   }
   if(saved.payload?.applied){
    const old=saved.payload.applied;
    if(old.store!==store)throw new Error('候选已经采纳，不能更改目标类型。');
    const record=await _agentRequest(table.get(old.id));if(!record||record.novelId!==nid)throw new Error('此前采纳的内容已删除。');
    return {store,id:old.id,novelId:nid,kind,replayed:true};
   }
   if(kind!==(changes.kind??saved.payload?.kind))throw new Error('候选类型已变化，请重新打开。');
   const title=String(changes.title??saved.payload?.title??'').trim(),text=String(changes.text??saved.payload?.text??'').trim();
   if(!title||!text)throw new Error('名称和内容都不能为空。');
   const records=await _agentRequest(table.index('novelId').getAll(nid));
   const old=records.find(r=>r.compositionKey===id);
   if(old)return {store,id:old.id,novelId:nid,kind,replayed:true};
   const ts=now(),base={novelId:nid,compositionKey:id,aiMade:true,origin:'ai_generated',authority:'user_confirmed',createdAt:ts,updatedAt:ts};
   const orderNum=Math.max(0,...records.map(r=>Number(r.orderNum)||0))+1;
   const row=entity?{...base,kind,name:title,description:text,status:'confirmed'}:store==='notes'?{...base,title,body:text,status:'confirmed'}:store==='chapters'?{...base,title,content:text,wordCount:wordCount(text),contentVersion:1,contentHash:contentFingerprint(text),summary:'',planSummary:'',orderNum,status:'draft',aiTouched:true}:{...base,title,summary:text,orderNum,status:'pending'};
   row.id=await _agentRequest(table.add(row));
   const candidateBefore={...saved,title,text,payload:{...saved.payload,kind,title,text}};
   const next={...candidateBefore,status:'adopted',payload:{...candidateBefore.payload,applied:{store,id:row.id}},updatedAt:ts};
   await _agentRequest(drafts.put(next));
   await _agentRequest(novels.put({...n,updatedAt:ts}));
   const receiptId=await _agentSaveReceipt(tx,nid,op,[_agentChange(store,null,row),_agentChange('drafts',candidateBefore,next)]);
   return {store,id:row.id,novelId:nid,kind,receiptId};
  });
 }
 const adoptions=new Map();
 function adopt(candidate,changes={}){
  const key=candidate.draftId,previous=adoptions.get(key)||Promise.resolve();
  const next=previous.catch(()=>{}).then(()=>adoptRecord(candidate,changes));adoptions.set(key,next);
  next.then(()=>{if(adoptions.get(key)===next)adoptions.delete(key);},()=>{if(adoptions.get(key)===next)adoptions.delete(key);});
  return next;
 }
 function editDraft(candidate,changes){
  const key=candidate.draftId,previous=adoptions.get(key)||Promise.resolve();
  const next=previous.catch(()=>{}).then(()=>_agentTransaction(['drafts'],async tx=>{
   const table=tx.objectStore('drafts'),row=await _agentRequest(table.get(key));
   if(!row||row.novelId!==candidate.novelId||row.intent!=='compose')throw new Error('候选不存在。');
   if(row.payload?.applied||['adopted','discarded'].includes(row.status))throw new Error('候选已处理，请重新打开草稿。');
   const patch={};for(const field of ['title','text'])if(typeof changes[field]==='string')patch[field]=changes[field];
   await _agentRequest(table.put({...row,...patch,payload:{...row.payload,...patch},updatedAt:now()}));
  }));adoptions.set(key,next);next.then(()=>{if(adoptions.get(key)===next)adoptions.delete(key);},()=>{if(adoptions.get(key)===next)adoptions.delete(key);});return next;
 }
 async function createBatchDrafts(id,items=[],batchId,opts={}){
  const bid=batchId||(`batch_${now()}_${Math.random().toString(36).slice(2,8)}`);
  const records=items.map(item=>({
    novelId:id,
    batchId:bid,
    intent:item.intent||'batch_item',
    targetStore:item.targetStore||(item.chapterId!=null?'chapters':item.outlineId!=null?'outline':'entities'),
    chapterId:item.chapterId??null,
    entityId:item.entityId??null,
    outlineId:item.outlineId??null,
    kind:item.kind||(item.chapterId!=null?'chapter_edit':item.outlineId!=null?'outline':'character'),
    title:item.title??'',
    entityKind:item.entityKind,
    chapterTitle:item.chapterTitle,
    expectedDescription:item.expectedDescription,
    expectedSummary:item.expectedSummary,
    targetId:item.targetId,
    noteId:item.noteId,
    timelineId:item.timelineId,
    sourceChapterId:item.sourceChapterId,
    expectedBody:item.expectedBody,
    patch:item.patch,
    expected:item.expected,
    authority:item.authority,
    ...Object.fromEntries(['qualityIssueId','reason','category','severity','confidence','baseContentHash','contentVersion','reportId'].filter(k=>['string','number','boolean'].includes(typeof item[k])).map(k=>[k,item[k]])),
    evidence:Array.isArray(item.evidence)?item.evidence.map(e=>Object.fromEntries(['sourceChapterIndex','sourceChapterId','sourceQuote','sourceStart','sourceEnd'].filter(k=>e[k]!==undefined).map(k=>[k,e[k]]))):undefined,
    level:item.level,
    volume:item.volume,
    origin:item.origin,
    reason:item.reason,
    qualityIssueId:item.qualityIssueId,
    reportId:item.reportId,
    category:item.category,
    severity:item.severity,
    confidence:item.confidence,
    baseContentHash:item.baseContentHash,
    contentVersion:item.contentVersion,
    text:item.text??item.replacement??'',
    start:item.start,
    end:item.end,
    original:item.original,
    originalSnippet:item.originalSnippet,
    expectedContent:item.expectedContent,
    baseRevisionHash:item.baseRevisionHash,
    expectedVersion:item.expectedVersion,
    contextBefore:item.contextBefore,
    contextAfter:item.contextAfter,
    status:'ready',
    createdAt:now()
   }));
  return _agentTransaction(['novels','drafts'],async tx=>{
   const table=tx.objectStore('drafts'),owner=await _agentRequest(tx.objectStore('novels').get(id));
   if(!owner||owner.archived)throw new Error('作品已删除或撤销，候选未保存。');
   if(opts.replay===true){const existing=(await _agentRequest(table.index('novelId').getAll(id))).filter(r=>r.batchId===bid&&!['agent-receipt','batch-receipt'].includes(r.intent));if(existing.length)return {batchId:bid,items:existing.map(r=>({...r,draftId:r.id})),replayed:true};}
   const created=[];for(const rec of records){const draftId=await _agentRequest(table.add(rec));created.push({...rec,id:draftId,draftId});}
   return {batchId:bid,items:created};
  });
 }
 async function adoptBatch(id,batchId,selectedDraftIds,opts={}){
  if(typeof commitBatchAdoption==='function')return await commitBatchAdoption(id,batchId,selectedDraftIds,opts);
  throw new Error('当前环境未加载批量采纳事务管理器。');
 }
 return {runtime,labels,kinds,revise,applyText,compose,composePreview,adopt,editDraft,createBatchDrafts,adoptBatch,stop};
})();
