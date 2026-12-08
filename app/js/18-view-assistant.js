/* 可采纳的创作助手与全文/选区编辑。所有生成候选先进入本作品草稿箱。 */
let _assistantDraft=null;
let _assistantRender=0;
let _assistantPendingId=null;
VIEWS.assistant={title:'创作助手',render(){
 const box=$('#view-assistant'),n=S.novel;
 if(!n){box.innerHTML=`<div class="wrap">${emptyBox(ICO.book,'先选择一部作品','创作助手会结合这部作品的设定与大纲理解你的要求。','<button class="btn btn-primary" onclick="novelDialog()">新建作品</button>')}</div>`;return;}
 const input=n.generation?.assistantInput||{};const epoch=++_assistantRender;_assistantDraft=null;
 box.innerHTML=`<div class="flow-wrap assistant-wrap">
 <div class="flow-head"><div><div class="flow-eyebrow">你的想法，变成可用的内容</div><h1>创作助手</h1><p>描述你要什么，AI 先做出候选。你可以微调，再放进作品。</p></div><button class="btn btn-sm" onclick="go('settings')">AI 设置</button></div>
 <div class="assistant-grid"><section class="card assistant-input">
 <label class="label" for="as-instruction">想生成、补充或拓展什么？</label><textarea class="textarea" id="as-instruction" placeholder="例如：给夏岚设计一件能读取雨声的物品，代价要与记忆有关。\n或者：按我下面的三个方向，补出一个有动机的反派，不改已有规则。">${esc(input.instruction||'')}</textarea>
 <div class="assistant-examples">${[['人物','为主角设计一位有独立目标的女性同伴，写清动机、弱点和关系张力。'],['物品','设计一件与现有世界规则相关的物品，写清用途、代价、限制和情节作用。'],['情节','根据已有大纲补一个因人物选择而发生的转折，保持因果与人物性格。']].map(([label,text])=>`<button class="chip" data-as-example="${esc(text)}">${label}方向</button>`).join('')}</div>
 <div class="flow-options-pair"><div><label class="label" for="as-type">生成类型</label><select class="select" id="as-type"><option value="auto">自动理解要求</option>${COLLAB.kinds.map(k=>`<option value="${k}" ${k===input.type?'selected':''}>${COLLAB.labels[k]}</option>`).join('')}</select></div><div><label class="label" for="as-length">展开程度</label><select class="select" id="as-length">${[['auto','按输入与要求决定'],['brief','简短精炼'],['full','充分展开']].map(([v,t])=>`<option value="${v}" ${v===(input.length||'auto')?'selected':''}>${t}</option>`).join('')}</select></div></div>
 <label class="label" for="as-words">目标字数 <span>· 可选，留空自动</span></label><input class="input" id="as-words" type="number" min="100" max="8000" value="${input.targetWords||''}" placeholder="例如 500 / 1500 / 3000">
 <div class="assistant-actions"><button class="btn btn-primary" id="as-generate">${ICO.spark}理解要求并生成</button><button class="btn" id="as-stop" hidden>停止生成</button></div><div id="as-activity" class="assistant-help" role="status"></div>
 <p class="assistant-help">使用本作品选定的文风、视角、人物与故事要求。想改已有段落，可在大纲、正文或设定编辑框里框选文字，再点“AI 修改”。</p>
 <div id="as-error" class="flow-error" role="alert"></div><div class="sec-head"><span class="sec-title">本作品的最近候选</span></div><div id="as-history" class="assistant-history">正在读取…</div>
 </section><section class="card assistant-result"><div class="flow-output-head"><h2>候选内容</h2><span class="tag tag-gild" id="as-kind">等待你的要求</span></div><div id="as-result">${emptyBox(ICO.spark,'先让想法落地','内容生成后可以直接修改。采纳人物、物品等会进入世界观，章节会进入写作，大纲会进入规划。')}</div></section></div></div>`;
 const collect=()=>({instruction:$('#as-instruction').value,type:$('#as-type').value,length:$('#as-length').value,targetWords:Number($('#as-words').value)||null});
 $$('input,textarea,select',box).forEach(el=>el.oninput=()=>{GEN.save(n.id,{assistantInput:collect()}).then(g=>{if(S.novel?.id===n.id)S.novel.generation=g;}).catch(assistantError);});
 $$('[data-as-example]',box).forEach(b=>b.onclick=()=>{$('#as-instruction').value=b.dataset.asExample;$('#as-instruction').dispatchEvent(new Event('input'));});
 $('#as-generate').onclick=async()=>{
  if(AI.busy||_assistantPendingId!==null){assistantError(new Error('已有 AI 任务正在进行，请稍候。'));return;}
  _assistantPendingId=n.id;
  const task=collect();const generate=$('#as-generate'),stop=$('#as-stop'),output=$('#as-result');generate.disabled=true;stop.hidden=false;$('#as-error').textContent='';
  $('#as-kind').textContent='正在生成新候选';output.innerHTML='<pre class="assistant-stream">正在理解要求、准备本次创作…</pre>';
  try{
   await GEN.save(n.id,{assistantInput:task});
   const result=await COLLAB.compose(n.id,task,{onUpdate:all=>{if(S.view==='assistant'&&S.novel?.id===n.id){const live=$('#as-result');live.innerHTML='<pre class="assistant-stream"></pre>';live.querySelector('pre').textContent=COLLAB.composePreview(all);}}});
   if(S.view==='assistant'&&S.novel?.id===n.id){assistantShow(result);await assistantHistory(n.id,epoch);}else toast('候选已保存到原作品的草稿箱。','ok');
  }catch(e){if(S.view==='assistant'&&S.novel?.id===n.id)assistantError(e);}
  finally{if(_assistantPendingId===n.id)_assistantPendingId=null;generate.disabled=false;stop.hidden=true;refreshAssistantActivity();}
 };
 $('#as-stop').onclick=()=>{if(COLLAB.runtime.running)COLLAB.stop();else if(GEN.runtime.running)GEN.stop();};
 refreshAssistantActivity();
 if(COLLAB.runtime.running&&COLLAB.runtime.novelId===n.id){$('#as-result').innerHTML='<pre class="assistant-stream"></pre>';const preview=$('#as-result pre');if(preview)preview.textContent=COLLAB.composePreview(COLLAB.runtime.preview);}
 assistantHistory(n.id,epoch,!COLLAB.runtime.running).catch(assistantError);
}};

function assistantError(e){const el=$('#as-error');if(el)el.textContent=e.message||String(e);toast(e.message||'生成失败','err');}
async function assistantHistory(id,epoch,showNewest=false){
 const rows=(await dbBy('drafts','novelId',id)).filter(r=>r.intent==='compose').sort((a,b)=>b.createdAt-a.createdAt||b.id-a.id).slice(0,8);
 if(epoch!==_assistantRender||S.view!=='assistant'||S.novel?.id!==id)return;
 const list=$('#as-history');list.innerHTML=rows.length?rows.map(r=>`<button class="assistant-history-row" data-as-draft="${r.id}"><b>${esc(r.title||'候选')}</b><span>${r.payload?.status==='partial'?'未完成 · 可查看':r.payload?.applied?'已采纳':'待采纳'}</span></button>`).join(''):'生成的候选会保留在这里和草稿箱，刷新后仍能找回。';
 $$('[data-as-draft]',list).forEach(b=>b.onclick=()=>{const row=rows.find(r=>r.id===Number(b.dataset.asDraft));assistantShow({...row.payload,text:row.text,novelId:id,draftId:row.id});});
 if(showNewest&&rows[0]&&!COLLAB.runtime.running&&_assistantPendingId!==id){const row=rows[0];assistantShow({...row.payload,text:row.text,novelId:id,draftId:row.id});}
}
function assistantShow(candidate){
 _assistantDraft=candidate;const host=$('#as-result');if(!host)return;
 $('#as-kind').textContent=COLLAB.labels[candidate.kind]||'未完成候选';
 host.innerHTML=`<label class="label" for="as-result-title">名称 / 标题</label><input class="input" id="as-result-title" value="${esc(candidate.title||'未完成候选')}"><label class="label flow-label-gap" for="as-result-body">内容 <span>· 可以直接微调</span></label><textarea class="textarea" id="as-result-body">${esc(candidate.text)}</textarea>${candidate.assumptions?.length?`<div class="flow-notice">新增假设，待你确认：${candidate.assumptions.map(esc).join('；')}</div>`:''}<div class="assistant-actions"><button class="btn btn-primary" id="as-adopt" ${!candidate.kind||candidate.status==='partial'?'disabled':''}>${candidate.applied?'已采纳到作品':'采纳到'+(COLLAB.labels[candidate.kind]||'作品')}</button><button class="btn" id="as-open" hidden>去作品中查看</button></div><p class="assistant-help">候选已经保存在草稿箱。采纳只会添加新内容，保留已有作品内容。</p>`;
 if(candidate.applied){$('#as-adopt').disabled=true;$('#as-result-title').disabled=true;$('#as-result-body').disabled=true;}
 else ['#as-result-title','#as-result-body'].forEach(sel=>$(sel).oninput=()=>{
  const changes={title:$('#as-result-title').value,text:$('#as-result-body').value};
  COLLAB.editDraft(candidate,changes).catch(assistantError);
 });
 $('#as-adopt').onclick=async()=>{
  const button=$('#as-adopt');if(button.disabled)return;button.disabled=true;
  try{
   const receipt=await COLLAB.adopt(candidate,{title:$('#as-result-title').value.trim(),text:$('#as-result-body').value,kind:candidate.kind});
   candidate.applied={store:receipt.store,id:receipt.id};
   if(_assistantDraft===candidate&&S.view==='assistant'&&S.novel?.id===candidate.novelId){
   button.textContent='已采纳到作品';$('#as-result-title').disabled=true;$('#as-result-body').disabled=true;
   const open=$('#as-open');open.hidden=false;open.onclick=async()=>{
    await flushEditor();if(S.novel?.id!==receipt.novelId)await selectNovel(receipt.novelId);
    await loadNovelData();await refreshNovelSwitch();
    if(receipt.store==='chapters')S.chapter=S.chapters.find(c=>c.id===receipt.id)||S.chapter;
    go(({entities:'world',notes:'notes',chapters:'write',outline:'outline'})[receipt.store]);
   };
   }
   if(S.novel?.id===candidate.novelId)await loadNovelData();toast('内容已加入作品。','ok');
  }catch(e){button.disabled=false;if(_assistantDraft===candidate)assistantError(e);else toast(e.message||'采用失败','err');}
 };
}

function refreshAssistantActivity(){
 const generate=$('#as-generate'),stop=$('#as-stop'),status=$('#as-activity');if(!generate)return;
 generate.disabled=AI.busy||COLLAB.runtime.running||!!GEN.runtime?.running||_assistantPendingId!==null;
 if(stop)stop.hidden=!(COLLAB.runtime.running||GEN.runtime?.running);
 if(status)status.textContent=AI.busy?'AI 正在生成，候选和完成进度会保留。可以离开此页，回来继续查看或停止。':'';
}
document.addEventListener('novel-ai-state',refreshAssistantActivity);

let _selectionTarget=null;
async function launchCreativeTask(instruction,type='auto'){
 if(!S.novel){await quickStartNovel();await refreshNovelSwitch();}
 const id=S.novel.id;
 try{
  await GEN.save(id,{assistantInput:{instruction,type,length:'full',targetWords:null}});
  const n=await dbGet('novels',id);if(S.novel?.id!==id)return;S.novel=n;
  await go('assistant');if(S.novel?.id===id&&S.view==='assistant')$('#as-generate').click();
 }catch(e){toast(e.message,'err');}
}
function draftIntoField(target,instruction){
 openTextRevision(target);
 const input=$('#ar-instruction');if(input){input.value=instruction;$('#ar-generate').click();}
}
function isAIEditable(el){return el instanceof HTMLTextAreaElement&&(['flow-text','w-body','nt-body','en-desc','ol-edit-summary'].includes(el.id)||el.hasAttribute('data-row-summary'));}
function openTextRevision(target){
 target=target||_selectionTarget;
 if(!isAIEditable(target)||!S.novel){toast('先在正文、大纲或设定编辑框中选择文字。','warn');return;}
 if($('#ai-revision-mask'))return;
 const novelId=S.novel.id,chapterId=S.chapter?.id,original=target.value;
 let start=target.selectionStart,end=target.selectionEnd;
 const hasSelection=start!==end;
 if(!hasSelection){start=0;end=original.length;}
 let candidate=null,requestActive=false;
 const mask=document.createElement('div');mask.id='ai-revision-mask';mask.className='mask on';mask.setAttribute('role','dialog');mask.setAttribute('aria-modal','true');mask.setAttribute('aria-label','按要求修改内容');
 mask.innerHTML=`<div class="dialog wide ai-revision-dialog"><div class="dialog-head"><h2>按你的要求修改</h2><button class="x" id="ar-close" aria-label="关闭">×</button></div><div class="dialog-body"><div class="ai-revision-grid"><div><div class="tag tag-jade">${hasSelection?'只改选中部分 · '+wordCount(original.slice(start,end))+' 字':'调整当前完整内容'}</div><pre class="ar-original">${esc(original.slice(start,end)||'当前为空，可以描述希望加入的内容。')}</pre><label class="label" for="ar-instruction">希望怎样改，或加入什么？</label><textarea class="textarea" id="ar-instruction" placeholder="例如：保留结局，补上人物为什么拒绝交易；或者把这部分压缩到 300 字，保留红伞这个线索。"></textarea><div class="assistant-examples">${[['充分扩写','补充具体行动、对白和必要细节，充分扩写，保留事实与情节结果。'],['精炼这一段','压缩重复描写与解释，保留核心信息、人物动机和线索。'],['加入新方向','在这部分加入：\n1. \n2. \n3. \n与原文自然衔接，不改其他部分。']].map(([t,v])=>`<button class="chip" data-ar-example="${esc(v)}">${t}</button>`).join('')}</div><div class="flow-options-pair"><div><label class="label" for="ar-mode">应用方式</label><select class="select" id="ar-mode"><option value="rewrite">替换指定范围</option><option value="insert">在指定范围后补充</option><option value="expand">扩写指定范围</option><option value="shorten">精简指定范围</option></select></div><div><label class="label" for="ar-words">目标字数 · 可选</label><input class="input" id="ar-words" type="number" min="50" max="8000" placeholder="遵循你的要求"></div></div><button class="btn btn-primary" id="ar-generate">${ICO.spark}生成修改候选</button><button class="btn" id="ar-stop" hidden>停止</button><div id="ar-error" class="flow-error" role="alert"></div></div><div><label class="label" for="ar-result">修改候选 <span>· 也可以先微调</span></label><textarea class="textarea" id="ar-result" placeholder="生成结果会出现在这里。"></textarea><p class="assistant-help">选区之外保持原样。只有采用后才放回原文；候选会自动保存在草稿箱。</p></div></div></div><div class="dialog-foot"><button class="btn" id="ar-cancel">关闭</button><button class="btn btn-primary" id="ar-adopt" disabled>采用到原文</button></div></div>`;
 document.body.appendChild(mask);$('#ai-selection-tool')?.setAttribute('hidden','');
 const q=s=>$(s,mask);
 const close=()=>{if(requestActive&&COLLAB.runtime.running&&COLLAB.runtime.novelId===novelId)COLLAB.stop();mask.remove();if(target.isConnected&&S.novel?.id===novelId)target.focus();};
 mask.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return;}
  if(e.key==='Tab'){
   const controls=$$('button,input,textarea,select',mask).filter(el=>!el.disabled&&!el.hidden);
   const first=controls[0],last=controls[controls.length-1];
   if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
   else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  }
 });
 q('#ar-close').onclick=close;q('#ar-cancel').onclick=close;
 $$('[data-ar-example]',mask).forEach(b=>b.onclick=()=>{q('#ar-instruction').value=b.dataset.arExample;});
 q('#ar-stop').onclick=()=>COLLAB.stop();
 q('#ar-generate').onclick=async()=>{
  if(AI.busy){q('#ar-error').textContent='已有 AI 任务正在进行，请先完成或停止。';return;}
  requestActive=true;
  const mode=q('#ar-mode').value,input={original,chapterId:['w-body','w-summary'].includes(target.id)?chapterId:undefined,start:mode==='insert'?end:start,end,instruction:q('#ar-instruction').value,mode,targetWords:Number(q('#ar-words').value)||null,purpose:target.id==='flow-text'?'outline-edit':'body',source:target.id||'chapter-summary'};
  const generate=q('#ar-generate'),stop=q('#ar-stop');generate.disabled=true;stop.hidden=false;q('#ar-adopt').disabled=true;q('#ar-error').textContent='';
  try{candidate=await COLLAB.revise(novelId,input,{onUpdate:all=>{q('#ar-result').value=all;}});q('#ar-result').value=candidate.text;q('#ar-adopt').disabled=false;}
  catch(e){q('#ar-error').textContent=e.message||'生成失败';}
  finally{generate.disabled=false;stop.hidden=true;requestActive=false;}
 };
 q('#ar-adopt').onclick=async()=>{
  const adopt=q('#ar-adopt');if(adopt.disabled)return;adopt.disabled=true;
  try{
   const checkTarget=()=>{
    if(!candidate||!target.isConnected||S.novel?.id!==novelId||(target.id==='w-body'&&S.chapter?.id!==chapterId))throw new Error('原编辑位置已变化。候选已保存到草稿箱，请回到原作品再合并。');
   };
   checkTarget();
   const modified={...candidate,text:q('#ar-result').value};COLLAB.applyText(modified,target.value);
   if(target.id==='w-body'&&chapterId){const ch=await dbGet('chapters',chapterId);if(!ch||ch.novelId!==novelId)throw new Error('原章节已删除，候选未写入。');checkTarget();await snapshot({...ch,content:original});}
   checkTarget();const replacement=COLLAB.applyText(modified,target.value);
   target.value=replacement;target.dispatchEvent(new Event('input',{bubbles:true}));
   if(target.id==='w-body')await flushEditor();
   if(S.view==='generation')await flowSaveForm();
   const saved=await dbGet('drafts',candidate.draftId);if(saved)await dbPut('drafts',{...saved,text:modified.text,payload:{...modified,applied:true},updatedAt:now()});
   close();toast('已按你的要求放回原文。','ok');
  }catch(e){q('#ar-error').textContent=e.message||'采用失败';adopt.disabled=false;}
 };
 q('#ar-instruction').focus();
}

function updateSelectionTool(){
 if($('#ai-revision-mask'))return;
 const el=document.activeElement;
 let tool=$('#ai-selection-tool');
 if(!tool){tool=document.createElement('div');tool.id='ai-selection-tool';tool.className='ai-selection-tool';tool.hidden=true;document.body.appendChild(tool);}
 if(!isAIEditable(el)||el.selectionStart===el.selectionEnd){tool.hidden=true;return;}
 _selectionTarget=el;tool.innerHTML=`<span>选中 ${wordCount(el.value.slice(el.selectionStart,el.selectionEnd))} 字</span><button class="btn btn-ai btn-sm" id="ai-selection-open">${ICO.spark}AI 修改</button>`;tool.hidden=false;
 const b=$('#ai-selection-open');b.onmousedown=e=>e.preventDefault();b.onclick=()=>openTextRevision(el);
}
document.addEventListener('pointerup',()=>setTimeout(updateSelectionTool,0));
document.addEventListener('keyup',()=>setTimeout(updateSelectionTool,0));
document.addEventListener('selectionchange',()=>setTimeout(updateSelectionTool,0));
document.addEventListener('click',e=>{const b=e.target.closest('[data-ai-edit]');if(b){const target=document.getElementById(b.dataset.aiEdit);if(target)openTextRevision(target);}});
window.addEventListener('beforeunload',e=>{if(COLLAB.runtime.running){e.preventDefault();e.returnValue='';}});
