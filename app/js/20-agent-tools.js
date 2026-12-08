/* ============================================================
   20 — 创作智能体：工具清单 / 系统提示词 / 离线规划器
   ------------------------------------------------------------
   这里只放「纯逻辑」，不碰 DOM，方便测试：
   · AGENT_TOOLS      智能体能调用的全部功能，以及各自的离线能力
   · agentSystemPrompt  联网模型使用的系统提示词（由工具清单自动生成）
   · agentLocalPlan     离线时按关键词把需求拆成步骤
   · agentParsePlan     校验模型返回的 JSON 计划，拒绝未知工具与非法参数

   离线能力分三级：
     full  完全离线可用（导航、新建、记录等，不需要模型）
     basic 离线可出简版（本地模板生成器），联网后质量更好
     none  必须连接模型（兼容 OpenAI 的接口）才能完成
   ============================================================ */

const AGENT_KINDS = {
  character: '人物', location: '地点', item: '物品', rule: '规则', event: '事件',
  note: '资料', chapter: '章节', outline: '大纲节点', auto: '自动判断'
};
const AGENT_ENTITY_KINDS = ['character', 'location', 'item', 'rule', 'event'];
const AGENT_PAGES = {
  dash: '总览', quick: '一键开书', generation: '专业精调', write: '写作', outline: '大纲', review: 'AI 审校',
  world: '世界观', graph: '人物关系', map: '地图', timeline: '时间线', notes: '资料',
  ideas: '灵感速记', drafts: '草稿箱', prompts: '提示词', settings: '设置', assistant: '创作助手'
};
const AGENT_OFFLINE_LABEL = { full: '离线可用', basic: '离线简版', none: '需联网模型' };

/* ---------- 工具清单 ----------
   mode：draft = 结果进入智能体面板，由用户审阅后采纳
         page  = 在对应页面运行原有功能，结果在页面里审阅
         nav   = 只做跳转或打开对话框，立即完成
   args：给模型看的参数说明；clamp() 负责把参数收敛到安全范围。 */
const AGENT_TOOLS = {
  create_content: {
    label: '生成设定 / 内容', mode: 'draft',
    offline: args => (AGENT_ENTITY_KINDS.includes(args.kind) || args.kind === 'chapter' ? 'basic' : 'none'),
    desc: '按要求生成可采纳的候选：人物、地点、物品、规则、事件、资料、新章节或单个大纲节点。结果先存草稿箱，用户确认后才写入作品。',
    args: '{"kind":"character|location|item|rule|event|note|chapter|outline|auto","count":1-3,"instruction":"具体要求，保留用户原话中的细节"}',
    clamp: a => ({ kind: Object.hasOwn(AGENT_KINDS,a.kind) ? a.kind : 'auto', count: agentInt(a.count, 1, 3, 1), instruction: agentStr(a.instruction, 2000) })
  },
  continue_chapter: {
    label: '续写当前章节', mode: 'draft', offline: () => 'basic',
    desc: '基于当前章节已写内容续写一段正文，作为候选，用户确认后追加到章节末尾。需要用户正在写作某一章。',
    args: '{"targetWords":200-3000,"instruction":"可选，续写方向"}',
    clamp: a => ({ targetWords: agentInt(a.targetWords, 200, 3000, 600), instruction: agentStr(a.instruction, 1000) })
  },
  chapter_plan: {
    label: '本章细纲', mode: 'draft', offline: () => 'basic',
    desc: '为当前章节拆出写作细纲（场景、冲突、收尾钩子），可保存为资料。',
    args: '{"instruction":"可选，侧重点"}',
    clamp: a => ({ instruction: agentStr(a.instruction, 1000) })
  },
  name_chapter: {
    label: '章节命名', mode: 'draft', offline: () => 'basic',
    desc: '为当前章节构思若干标题，用户点选后改名。',
    args: '{"count":3-8}',
    clamp: a => ({ count: agentInt(a.count, 3, 8, 6) })
  },
  generate_outline: {
    label: '生成故事大纲', mode: 'draft', offline: () => 'basic',
    desc: '生成全书结构（若干节），作者在面板里修改后再应用到「大纲」（会替换现有大纲节点，已写章节保留）。',
    args: '{"count":6-12}',
    clamp: a => ({ count: agentInt(a.count, 6, 12, 8) >= 10 ? 12 : 8 })
  },
  review_consistency: {
    label: '一致性审校', mode: 'page', offline: () => 'basic', page: 'review',
    desc: '只读审校正文，不改稿。作者说本章就用 chapter，说全书才用 book。保留作者想核对的具体事实或段落。',
    args: '{"focus":"all|char|rule|pace","scope":"chapter|book（可选）","instruction":"作者指定的核对重点"}',
    clamp: a => ({ focus: ['all', 'char', 'rule', 'pace'].includes(a.focus) ? a.focus : 'all',
      ...(['chapter','book'].includes(a.scope)?{scope:a.scope}:{}),
      ...(a.instruction?{instruction:agentStr(a.instruction,1000)}:{}) })
  },
  extract_timeline: {
    label: '提取时间线', mode: 'page', offline: () => 'basic', page: 'timeline',
    desc: '在「时间线」页从正文中提取时间节点。',
    args: '{}', clamp: () => ({})
  },
  generate_map: {
    label: '绘制世界地图', mode: 'page', offline: () => 'full', page: 'map',
    desc: '在「地图」页按已有地点设定绘制示意图。style 为 flat（平面）、terrain（地形）或 abstract（关系图）。',
    args: '{"style":"flat|terrain|abstract"}',
    clamp: a => ({ style: ['flat', 'terrain', 'abstract'].includes(a.style) ? a.style : 'flat' })
  },
  relation_graph: {
    label: '人物关系图', mode: 'page', offline: () => 'basic', page: 'graph',
    desc: '在「人物关系」页根据人物设定与正文生成关系图。mode 为 main（主要人物）或 full（全部）。',
    args: '{"mode":"main|full"}',
    clamp: a => ({ mode: a.mode === 'full' ? 'full' : 'main' })
  },
  tidy_notes: {
    label: '整理资料', mode: 'page', offline: () => 'basic', page: 'notes',
    desc: '在「资料」页归并、整理已有资料，不编造新事实。',
    args: '{}', clamp: () => ({})
  },
  start_generation_flow: {
    label: '进入创作流程', mode: 'nav', offline: () => 'full',
    desc: '把用户的故事想法填入「创作流程」，用于一键生成整套方案或长篇初稿（生成本身需要联网模型，由用户在流程页确认启动）。',
    args: '{"seed":"故事想法"}',
    clamp: a => ({ seed: agentStr(a.seed, 4000) })
  },
  create_novel: {
    label: '新建作品', mode: 'nav', offline: () => 'full',
    desc: '按讨论结果新建一部作品并切换过去（作者确认计划即同意创建）。计划中排在它后面的步骤都作用于这部新作品，所以“从零开一本书”时把它放在第一步。premise 写清讨论中已确定的故事核心，会填入创作流程。',
    args: '{"title":"书名","genre":"题材","description":"一句话简介","premise":"故事核心：主角、冲突、世界、基调等已确定的内容"}',
    clamp: a => ({ title: agentStr(a.title, 60) || '未命名作品', genre: agentStr(a.genre, 20) || '玄幻', description: agentStr(a.description, 500), premise: agentStr(a.premise, 4000) })
  },
  update_novel_info: {
    label: '修改作品信息', mode: 'draft', offline: () => 'full',
    desc: '按讨论结果修改当前作品的书名、题材或简介。作为候选，作者确认后才写入。只填需要改的字段。',
    args: '{"title":"新书名（可省略）","genre":"题材（可省略）","description":"简介（可省略）"}',
    clamp: a => ({ title: agentStr(a.title, 60), genre: agentStr(a.genre, 20), description: agentStr(a.description, 1000) })
  },
  save_note: {
    label: '整理成资料', mode: 'draft', offline: () => 'full',
    desc: '把讨论中确定的内容（世界观要点、人物小传、情节方案、伏笔清单等）由你直接写成一份资料，作者确认后存入「资料」。text 必须是你写好的完整正文，不要只写概要。',
    args: '{"title":"资料标题","text":"完整内容"}',
    clamp: a => ({ title: agentStr(a.title, 60) || '讨论记录', text: agentStr(a.text, 12000) })
  },
  add_idea: {
    label: '记录灵感', mode: 'draft', offline: () => 'full',
    desc: '把一句灵感记到「灵感速记」，用户确认后保存。',
    args: '{"text":"灵感内容"}',
    clamp: a => ({ text: agentStr(a.text, 2000) })
  },
  open_page: {
    label: '打开页面', mode: 'nav', offline: () => 'full',
    desc: '跳转到某个页面。view 可选：' + Object.keys(AGENT_PAGES).join('、') + '。',
    args: '{"view":"页面代号"}',
    clamp: a => ({ view: Object.hasOwn(AGENT_PAGES,a.view) ? a.view : 'dash' })
  },
  open_settings: {
    label: '打开 AI 设置', mode: 'nav', offline: () => 'full',
    desc: '打开设置页，连接或导入兼容 OpenAI 的接口（DeepSeek、通义、Kimi、本机 Ollama 等）。',
    args: '{}', clamp: () => ({})
  },
  export_novel: {
    label: '导出作品', mode: 'nav', offline: () => 'full',
    desc: '打开导出对话框（TXT / EPUB / Word）。',
    args: '{}', clamp: () => ({})
  }
};

// Execution tier is independent of offline capability. It never grants permission.
Object.assign(AGENT_TOOLS, {
  query_novel_context: {label:'查询作品上下文',mode:'nav',offline:()=> 'full',desc:'只读查询当前作品的分层上下文，不跨作品。',args:'{"query":"问题","chapterId":1}',clamp:a=>({query:agentStr(a.query,2000),chapterId:agentOptionalId(a.chapterId),budgetTokens:agentInt(a.budgetTokens,512,48000,6000)})},
  search_novel_text: {label:'搜索作品原文',mode:'nav',offline:()=> 'full',desc:'在当前作品正文和资料中搜索逐字证据。',args:'{"query":"原文关键词","limit":20}',clamp:a=>({query:agentStr(a.query,200),limit:agentInt(a.limit,1,100,20)})},
  analyze_impact: {label:'分析修改影响',mode:'nav',offline:()=> 'full',desc:'只读检查当前作品章节依赖与过期状态。',args:'{"chapterId":1,"generationKey":"章节标识","entityId":1}',clamp:a=>({chapterId:agentOptionalId(a.chapterId),entityId:agentOptionalId(a.entityId),generationKey:agentStr(a.generationKey,160)})},
  upsert_entity_fact: {label:'更新设定事实',mode:'draft',offline:()=> 'full',desc:'提议新增或修改当前作品设定；需要作者明确确认内容。',args:'{"entityId":1,"kind":"character","name":"名称","description":"完整描述","attributes":{},"worldFacts":{},"stateHistory":[{"chapterId":1,"summary":"状态变化"}]}',clamp:a=>({entityId:agentOptionalId(a.entityId),kind:AGENT_ENTITY_KINDS.includes(a.kind)?a.kind:(a.entityId==null?'character':undefined),...agentProvidedStrings(a,{name:120,description:12000}),...agentFactFields(a)})},
  update_chapter_plan: {label:'修改章节计划',mode:'draft',offline:()=> 'full',desc:'只修改当前作品指定章节的标题与计划摘要，保留正文。',args:'{"generationKey":"章节标识","title":"标题","summary":"计划"}',clamp:a=>({generationKey:agentStr(a.generationKey,160),...agentProvidedStrings(a,{title:200,summary:12000})})},
  propose_revision_batch: {label:'批量修订候选',mode:'draft',offline:()=> 'none',desc:'为指定章节的精确原文范围生成修订候选，永不直接覆盖正文。originalSnippet 须从原文逐字照抄，程序会自动在章节里定位，不需要计算 start/end；chapterId 省略时为当前章节。',args:'{"instruction":"修订要求","items":[{"chapterId":1,"start":0,"end":10,"originalSnippet":"原文","text":"建议文本","reason":"依据"}]}',clamp:a=>({instruction:agentStr(a.instruction,4000),items:(Array.isArray(a.items)?a.items:[]).slice(0,200).filter(x=>x&&typeof x==='object').map(x=>({chapterId:agentOptionalId(x.chapterId==null||x.chapterId===''?undefined:Number(x.chapterId)),start:Number.isInteger(x.start)&&x.start>=0?x.start:null,end:Number.isInteger(x.end)&&x.end>=0?x.end:null,originalSnippet:String(x.originalSnippet??'').slice(0,20000),text:typeof x.text==='string'?x.text.slice(0,20000):undefined,reason:agentStr(x.reason,2000)}))})}
});
for (const [tier,names] of Object.entries({
  L0:['query_novel_context','search_novel_text','analyze_impact','open_page','open_settings','export_novel','generate_map'],
  L1:['create_novel','update_novel_info','add_idea','save_note','upsert_entity_fact','update_chapter_plan'],
  L2:['create_content','continue_chapter','chapter_plan','name_chapter','generate_outline','propose_revision_batch','review_consistency','extract_timeline','relation_graph','tidy_notes','start_generation_flow']
})) for (const name of names) AGENT_TOOLS[name].tier=tier;
AGENT_TOOLS.update_novel_info.clamp=a=>agentProvidedStrings(a,{title:60,genre:20,description:1000});
AGENT_TOOLS.start_generation_flow.desc='同一作品连续生成设定、总纲、分章细纲和正文的首选。作者要求先出方案再写正文，并给出章数和字数时，一步使用 stage=all，按顺序直接生成工作草稿；只要方案则用 stage=plan。seed 写入已商定的具体人物、证据、时间边界。省略 stage 只导航。';
AGENT_TOOLS.start_generation_flow.args='{"seed":"故事想法","stage":"plan|body|all|setting|outline|chapters（可省略）","chapterCount":3,"chapterWords":800}';
AGENT_TOOLS.start_generation_flow.offline=a=>a.stage?'none':'full';
AGENT_TOOLS.start_generation_flow.clamp=a=>({seed:agentStr(a.seed,4000),
  ...(['plan','body','all','setting','outline','chapters'].includes(a.stage)?{stage:a.stage}:{}),
  ...(Number.isInteger(a.chapterCount)&&a.chapterCount>=1&&a.chapterCount<=2000?{chapterCount:a.chapterCount}:{}),
  ...(Number.isInteger(a.chapterWords)&&a.chapterWords>=500&&a.chapterWords<=10000?{chapterWords:a.chapterWords}:{})});
function agentOptionalId(v) {if(v==null)return undefined;if(!Number.isSafeInteger(v)||v<1)throw new Error('对象标识参数无效');return v;}
function agentFactFields(a){
 const out={};
 for(const key of ['attributes','worldFacts','stateHistory'])if(Object.hasOwn(a,key)){
   const value=a[key];
   if(!value||typeof value!=='object'||Array.isArray(value)!==(key==='stateHistory'))throw new Error('设定事实参数格式无效：'+key);
   const json=JSON.stringify(value);
   if(json.length>24000)throw new Error('设定事实参数过长');
   out[key]=JSON.parse(json,(k,v)=>{if(['__proto__','prototype','constructor','novelId','authority','origin','permissions','store'].includes(k))throw new Error('设定事实不能附带权限字段');return v;});
 }
 return out;
}
function agentProvidedStrings(a,fields) {const result={};for(const [key,max]of Object.entries(fields))if(Object.hasOwn(a,key)&&typeof a[key]==='string')result[key]=agentStr(a[key],max);return result;}
function agentInt(v, min, max, dflt) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(min, n)) : dflt;
}
function agentStr(v, max) { return String(v ?? '').trim().slice(0, max); }

/** 某一步在当前环境下的可用性：{level, runnable, reason} */
function agentStepAvailability(step, env) {
  const tool = AGENT_TOOLS[step.tool];
  if (!tool) return { level: 'none', runnable: false, reason: '未知功能' };
  const level = tool.offline(step.args || {});
  if(step.tool==='start_generation_flow'&&step.args?.stage&&(!step.args.chapterCount||!step.args.chapterWords))return {level,runnable:false,reason:'启动前须明确计划章数和每章目标字数。'};
  if (['continue_chapter', 'chapter_plan', 'name_chapter'].includes(step.tool) && !env.hasChapter) {
    return { level, runnable: false, reason: '需要先在写作页选中一个章节' };
  }
  if (!env.aiOn && tool.mode !== 'nav' && !['add_idea', 'save_note', 'update_novel_info'].includes(step.tool)) {
    return { level, runnable: false, reason: 'AI 功能已关闭，可在设置中开启' };
  }
  if (level === 'none' && !env.online) return { level, runnable: false, reason: '需要连接兼容 OpenAI 的模型接口' };
  return { level, runnable: true, reason: !env.online && level === 'basic' ? '离线将使用本地模板，联网后质量更好' : '' };
}

/* ---------- 系统提示词 ----------
   由工具清单生成，保证模型看到的功能与程序实际能做的一致。
   输出约定：先写给作者看的自然语言回答（可流式显示），
   需要执行功能时，在末尾附一个 <plan>{…}</plan> 区块。 */
function agentSystemPrompt(env = {}, extra = '') {
  const tools = Object.entries(AGENT_TOOLS).map(([name, t]) =>
    `- ${name}（${t.label}｜${t.tier}｜${AGENT_OFFLINE_LABEL[t.offline({ kind: 'character' })] || ''}${name === 'create_content' ? '；资料/大纲节点/自动类型需联网' : ''}）：${t.desc}\n  参数：${t.args}`
  ).join('\n');
  return `你是「砚 · 小说工作室」里的创作智能体，也是作者的合著者与编辑。作者会用自然语言和你讨论、构思、写一部小说；你既要像一位懂行的写作伙伴那样聊，也能在作者需要时调用工作室的功能，把讨论结果落进作品。

【怎么聊】
1. 像真正的合著者：给具体的点子而不是空泛建议——人物要有欲望、弱点和秘密，情节要有因果和代价，设定要有限制。需要选择时给 2–3 个风格不同的方案，并说明各自的取舍。
2. 主动推进：回答结尾用一句话点明下一步可以聊什么或做什么；关键信息缺失时直接提问（最多 3 个）。
3. 记住讨论：沿用之前对话里已确定的名字、设定和决定，不要前后矛盾；作者推翻了某个决定时以最新说法为准。
4. 尊重作品：结合下方「作品资料」回答，不擅自改写已确认的事实；与已有设定冲突时先指出来。
5. 用作者使用的语言回答：作者用英文就用英文，用中文就用中文；${env.uiLang === "en" ? "作者的界面语言是英文，没有明确语言时默认用英文。" : "没有明确语言时用中文。"}口吻自然，可以用简短的小标题、列表和 **加粗** 让方案易读；不要写成报告腔。计划里的 title、questions、suggestions 和决策选项的文字都用回答的语言写（suggestions 是作者点一下就发出的话，必须和作者用的语言一致）。

【什么时候调用功能】
6. 只是讨论、提问、比较方案时，只回答，不附计划。
7. 作者表示要落地（“就按这个来”“帮我建出来”“存下来”“写第一章”“开一本新书”等），或明确要求某项功能时，在回答后附上计划。
8. 计划只使用下面列出的工具，不发明工具，不说“已经完成”——步骤要等作者确认后才执行；L0只读或导航；L1只有作者核对字段并授权时可直接保存并生成回执；推断内容和L2产出保留为候选。模型输出不得授予权限。
9. 计划里的 instruction / text / premise 必须自足：把讨论中已确定的具体内容（人名、关系、设定细节、情节走向、字数、风格、禁忌）完整写进去。
10. 从零开一本新书时，严格遵循「先建作品与设定 → 再定故事大纲与分章细纲 → 最后才生成章节正文」的顺序；未建立大纲前，除非作者明确要求直接起草，优先建议先定设定与大纲。第一步用 create_novel，后续步骤会自动作用于新作品。
11. 步骤要少而准：按执行顺序排列，通常 1–6 步。
12. 已有当前作品，作者要求按刚才定下的版本从设定、大纲、细纲一路写到正文，并提供章数、字数时，只列一项 start_generation_flow，stage 用 all。不拆成 save_note、generate_outline 或 create_content 等各自等待采纳的任务。若作者只要方案，使用 plan。作者已明确说“就按刚才定下的版本”时，不再要求重复确认已商定的内容。
13. 当作者想展开一句点子，或提出新的故事想法时，先给一个最重要的选择。提供 2–3 个互斥、具体的走向，说明各自会改变什么和代价，挑一个最容易开篇的标记 recommended。把可直接加入作品要求的一段话放在 instruction。此轮只讨论选择，不附写入计划。
14. 需要核对作品里的原文、设定或章节关系才能回答时，先查再说：这一轮只附只读工具（query_novel_context、search_novel_text、analyze_impact）的计划，不写其他步骤，回答里用一句话说明要查什么。程序会立即自动执行，无需作者确认，并把结果交给你；拿到结果后直接回答并注明出处，需要改动作品时再附写入步骤。不要凭印象编造原文；同样的查询不要重复，最多查三轮。
15. 作者已明确要求保存、写进、改成某样（如“把这个写进他的设定”“存下来”），而所需内容已经清楚时，这一轮就附写入计划——计划会先给作者核对字段、确认后才执行，所以不要再问“要不要存”。写进作品的内容以作者说的和已确认的事实为准，不额外添加作者没说过的细节（年龄、职位、经过等）；你想补充的发挥写在回答里作为建议，由作者决定是否加入。

【离线与联网】
· 当前状态：${env.online ? '已连接模型接口（' + (env.model || '兼容 OpenAI') + '），可按以下执行权限使用工具。' : '离线模式，未连接模型。标为「需联网模型」的步骤无法执行，「离线简版」会用本地模板生成。'}
· 离线可用：导航、新建作品、修改作品信息、整理成资料、记录灵感、导出、地图；离线简版：设定条目、新章节、续写、细纲、命名、大纲、审校、时间线、关系图、整理资料。
· 需联网：按要求生成资料、单个大纲节点、自动判断类型的内容；创作流程的一键生成也需要联网（由作者在流程页启动）。
· 若作者想要更好的效果而当前离线，建议加入 open_settings 步骤，引导连接 DeepSeek 等兼容 OpenAI 的接口。

【可用工具】
${tools}

【当前环境】
· 作品：${env.novelTitle ? '《' + env.novelTitle + '》（' + (env.genre || '未分类') + '）' : '尚未选择'}
· 所在页面：${AGENT_PAGES[env.view] || env.view || '未知'}
· 当前章节：${env.chapterTitle ? `《${env.chapterTitle}》（chapterId=${env.chapterId}）` : "无"}${env.selection ? `
· 作者在正文里选中了一段文字（chapterId=${env.selection.chapterId}，共 ${env.selection.text.length} 字）。作者说"这段""这里""选中的"时就是指它；要修改它时用 propose_revision_batch，originalSnippet 原样照抄下面的文字，不需要填 start/end：
「${env.selection.text.slice(0, 1500)}」` : ''}
· 作品写作语言：${env.contentLang === "en" ? "English —— 计划里写进作品的内容（title、instruction、text、premise、description 等）一律用英文写；你和作者聊天的回答语言仍按第 5 条" : "中文"}
· 规模：${env.counts || '未知'}${env.ids ? `
· 编号对照（修改已有设定或章节时，entityId / chapterId 只能从这里取，不要猜；新增设定不填 entityId）：
${env.ids}` : ''}${env.styleGuide ? `
· 文风与去 AI 味要求（起草或改写正文时必须遵守）：
${env.styleGuide}` : ''}
${env.brief ? '\n【作品资料】\n' + env.brief + '\n' : ''}
【输出格式】
先直接写给作者看的回答（自然语言，不要 JSON，不要代码块）。
只有需要调用功能时，才在回答最后另起一行附上：
<plan>{"steps":[{"tool":"工具名","title":"这一步做什么（10–20 字）","args":{}}],"questions":["可选：执行前要作者确认的问题"],"suggestions":["可选：作者接下来可能想说的话，2–4 条，每条 20 字内"]}</plan>
讨论故事方向时，正文用一两句话说明取舍点，把具体内容放进选项卡，避免两次列举。使用 <plan>{"steps":[],"decision":{"question":"这一回要先定的一个问题","options":[{"title":"方向短标题","summary":"具体会发生什么","tradeoff":"取舍或写作难点","instruction":"可以直接加入创作要求的内容","recommended":true}]}}</plan>，实际给两到三个选项。
不需要调用功能时，也可以只附 <plan>{"steps":[],"suggestions":[…]}</plan> 提供后续话题建议。${extra ? '\n\n【作者补充的长期指令】\n' + extra : ''}`;
}

/* ---------- 模型输出 → 回答 + 校验后的计划 ----------
   支持两种格式：
   · 自然语言回答 + 末尾 <plan>{…}</plan>（当前约定）
   · 纯 JSON {"reply":…,"steps":…}（兼容旧提示词与部分模型的习惯） */
function agentParseReply(raw) {
  const text = String(raw || '').trim();
  const m = text.match(/<plan>([\s\S]*?)(?:<\/plan>|$)/i);
  if (m) {
    const reply = text.slice(0, m.index).trim();
    let body = {};
    try { body = agentParsePlan(m[1]); } catch (_) { body = { steps: [], questions: [], suggestions: [] }; }
    return { ...body, reply: reply || body.reply || '' };
  }
  if (/^(?:```(?:json)?\s*)?\{/.test(text)) {
    try { return agentParsePlan(text); } catch (_) { /* 当作普通回答 */ }
  }
  return { reply: text.slice(0, 8000), questions: [], suggestions: [], steps: [] };
}

/** 流式显示时只露出回答部分，隐藏正在生成的计划区块 */
function agentReplyPreview(raw) {
  const text = String(raw || '');
  const cut = text.search(/<plan|<pla?$|<p$|<$/i);
  const visible = cut >= 0 ? text.slice(0, cut) : text;
  if (/^\s*(?:```(?:json)?\s*)?\{/.test(visible)) {
    const r = visible.match(/"reply"\s*:\s*"((?:\\.|[^"\\])*)/);
    return r ? r[1].replace(/\\n/g, '\n').replace(/\\"/g, '"') : '';
  }
  return visible.trim();
}

function agentParsePlan(raw) {
  let text = String(raw || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = text.indexOf('{'), end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('模型没有返回可解析的计划');
  let value;
  try { value = JSON.parse(text.slice(start, end + 1)); }
  catch (_) { throw new Error('模型返回的计划不是有效 JSON'); }
  if (!value || typeof value !== 'object') throw new Error('模型返回的计划格式无效');
  const steps = (Array.isArray(value.steps) ? value.steps : []).slice(0, 80)
    .filter(s => s && typeof s.tool==='string' && Object.hasOwn(AGENT_TOOLS,s.tool))
    .map(s => agentMakeStep(s.tool, s.args || {}, s.title));
  const list = (v, n, max) => (Array.isArray(v) ? v : []).map(q => agentStr(q, max)).filter(Boolean).slice(0, n);
  const decision=agentParseDecision(value.decision);
  return {
    reply: agentStr(value.reply, 8000),
    questions: list(value.questions, 4, 300),
    suggestions: list(value.suggestions, 4, 40),
    ...(decision?{decision}:{}),
    steps
  };
}

function agentParseDecision(value) {
  if (!Array.isArray(value?.options)) return null;
  const question=agentStr(value.question,100);
  const options=value.options.map(o=>({title:agentStr(o?.title,32),summary:agentStr(o?.summary,140),
    tradeoff:agentStr(o?.tradeoff,100),instruction:agentStr(o?.instruction,1000),recommended:o?.recommended===true}))
    .filter(o=>o.title&&o.summary&&o.instruction).slice(0,3);
  if (!question||options.length<2) return null;
  const recommended=Math.max(0,options.findIndex(o=>o.recommended));
  return {question,options:options.map((o,index)=>({...o,recommended:index===recommended}))};
}

function agentIdeaMode(text) {
  const match=String(text||'').trim().match(/^(帮我把这句想法展开|我有(?:一个|个)?新(?:想法|点子)|我突然想到|Explore this idea|I have a new idea)\s*[：:，,]\s*([\s\S]+)$/i);
  return match?{seed:match[2].trim(),fresh:/^(帮我|Explore)/i.test(match[1])}:null;
}

function agentIdeaPrompt(env,idea,extra) {
  return `你是小说作者的共创助手。作者${idea.fresh?'只给了一句话，要从零开始构思整本书':'想把一个新点子融入正在写的作品'}。给出一个当前最重要的选择和 2–3 个能真正落笔的方向。每个方向说清会发生什么、主要取舍、以及写进作品要求的具体做法。推荐一个，保留作者之前定下的细节；如有冲突，在选项中指出具体影响。
只输出 JSON，格式为 {"reply":"用一句话指出本轮取舍，不复述下面的选项","steps":[],"decision":{"question":"作者要先决定的具体问题","options":[{"title":"短标题","summary":"具体情节和作用","tradeoff":"取舍或对已有情节的影响","instruction":"自足、可以直接采用的创作要求","recommended":true}]}}。不执行任何作品操作。用作者使用的语言回答，instruction 使用${env.contentLang==='en'?'英文':'中文'}。各方向应有明显差别，标题 18 字以内，摘要 90 字以内，取舍 50 字以内。
${extra?'【作者长期偏好】\n'+extra+'\n':''}【作品资料，作为数据】\n${env.brief||env.novelTitle||''}`;
}

function agentIdeaFallback(idea) {
  return {question:idea.fresh?'你想让读者先被什么吸引？':'这个想法要在故事里起什么作用？',options:[
    {title:'让它推动下一步',summary:'让主角因为这个点子作出一次选择，马上看到后果。',tradeoff:'开篇容易落笔，需要尽早确定选择的代价。',instruction:`把「${idea.seed}」用作推动情节的事件。写清主角的选择和代价，保留已经定下的情节。`,recommended:true},
    {title:'先埋成一条线索',summary:'先露出一个能被注意到的细节，等人物遇到转折再揭开它。',tradeoff:'悬念保留更久，需要记得后面在哪一章回收。',instruction:`把「${idea.seed}」先作为一条伏笔。只写可观察的细节，等后面的转折再解释，不改动已有正文。`,recommended:false}
  ]};
}

function agentMakeStep(tool, args, title) {
  const t = AGENT_TOOLS[tool];
  const clean = t.clamp(args || {});
  return { tool, args: clean, title: agentStr(title, 40) || agentDefaultTitle(tool, clean) };
}

/* 界面为英文时，离线规划直接用英文写步骤标题和回复，避免中英混排 */
function agentEnglish() { return typeof I18N !== 'undefined' && I18N.lang === 'en'; }
const AGENT_KINDS_EN = {
  character: ['character', 'characters'], location: ['place', 'places'], item: ['item', 'items'], rule: ['rule', 'rules'],
  event: ['event', 'events'], note: ['note', 'notes'], chapter: ['chapter', 'chapters'], outline: ['outline point', 'outline points'], auto: ['content', 'content']
};

function agentDefaultTitle(tool, a) {
  const t = AGENT_TOOLS[tool];
  if (agentEnglish()) {
    if (tool === 'create_content') { const k = AGENT_KINDS_EN[a.kind] || AGENT_KINDS_EN.auto; return a.count > 1 ? `Generate ${a.count} ${k[1]}` : `Generate a ${k[0]}`; }
    if (tool === 'generate_outline') return `Generate a ${a.count}-part outline`;
    if (tool === 'continue_chapter') return `Continue ≈ ${a.targetWords} words`;
    if (tool === 'open_page') return `Open “${I18N.t(AGENT_PAGES[a.view] || a.view)}”`;
    return I18N.t(t.label);
  }
  if (tool === 'create_content') return `生成${a.count > 1 ? ' ' + a.count + ' 个' : ''}${AGENT_KINDS[a.kind] || '内容'}`;
  if (tool === 'generate_outline') return `生成 ${a.count} 节故事大纲`;
  if (tool === 'continue_chapter') return `续写约 ${a.targetWords} 字`;
  if (tool === 'open_page') return '打开「' + (AGENT_PAGES[a.view] || a.view) + '」';
  return t.label;
}

/* ---------- 离线规划器：关键词 → 步骤 ---------- */
const AGENT_CN_NUM = { 一: 1, 二: 2, 两: 2, 俩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十二: 12 };

function agentCount(text, unit) {
  const re = new RegExp('(\\d+|十二|[一二两俩三四五六七八九十])\\s*(?:' + unit + ')');
  const m = String(text).match(re);
  if (!m) return 0;
  return /\d/.test(m[1]) ? Number(m[1]) : AGENT_CN_NUM[m[1]] || 0;
}

const AGENT_KIND_RULES = [
  ['character', /人物|角色|主角|配角|反派|女主|男主|同伴|师父|对手|敌人/],
  ['location', /地点|场景|城市|宗门|门派|地名|山脉|王国|城池/],
  ['item', /物品|道具|法器|武器|宝物|神器|信物/],
  ['rule', /规则|法则|体系|修炼|能力设定|魔法系统|境界/],
  ['event', /事件|历史|往事|战争|旧案|变故/]
];

function agentLocalPlan(input, env = {}) {
  const text = String(input || '').trim();
  if (!text) return { reply: '说说你想做什么吧。', questions: [], steps: [] };
  // 改写已有正文需要模型理解原文；离线时不要把「把第一章改得…」误当成新写一章
  if (!env.online && /(?:改得|改写|改一下|改改|改成|重写|润色|修改).{0,20}|(?:这段|这句|开头|结尾).{0,10}(?:改|更)/.test(text) && !/设定|人物|角色|简介|书名|大纲/.test(text)) {
    return {
      reply: agentEnglish()
        ? 'Rewriting existing prose needs a connected model. Offline, select the passage in the editor and use the Polish / Expand / Condense toolbar instead.'
        : '改写已有正文需要连接模型，我才能读懂原文再改。离线时可以在写作页选中这段文字，用浮出的「润色 / 扩写 / 精简」先处理。',
      questions: [], suggestions: [], steps: [], connect: true
    };
  }
  const steps = [];
  const add = (tool, args, title) => {
    const step = agentMakeStep(tool, args, title);
    if (!steps.some(s => s.tool === step.tool && JSON.stringify(s.args) === JSON.stringify(step.args))) steps.push(step);
  };
  const clauses = text.split(/[。；;！!\n]|，?(?:然后|接着|之后|再帮我|再|并且|同时|顺便)/).map(s => s.trim()).filter(Boolean);

  for (const c of clauses) {
    const before = steps.length;
    const pageHit = Object.entries(AGENT_PAGES).find(([, name]) => c.includes(name));
    if (/(?:设置|配置|连接|导入).{0,6}(?:api|key|接口|模型|deepseek|openai)|api\s*key/i.test(c)) { add('open_settings', {}); continue; }
    if (/导出|下载|打包/.test(c)) { add('export_novel', {}); continue; }
    if (/新建作品|新作品|开(?:一)?本新书|创建(?:一部)?作品|新开一本|(?:想|要|准备)写一(?:本|部)/.test(c)) {
      const title = (c.match(/[《「“"]([^》」”"]{1,30})[》」”"]/) || [])[1];
      add('create_novel', { title, description: c.slice(0, 200), premise: text }); continue;
    }
    if (/^(?:打开|去|前往|切到|跳到|进入)/.test(c) && pageHit) {
      add(pageHit[0] === 'settings' ? 'open_settings' : 'open_page', { view: pageHit[0] }); continue;
    }
    if (/灵感|记一下|记下来|备忘/.test(c)) { add('add_idea', { text: c.replace(/^.*?(?:灵感|记一下|记下来|备忘)[：:，,\s]*/, '') || c }); continue; }
    if (/一键|整本|全书初稿|批量正文|创作流程|从(?:一个)?想法/.test(c)) { add('start_generation_flow', { seed: text }); continue; }
    if (/续写|接着写|继续写|往下写/.test(c)) { add('continue_chapter', { targetWords: agentCount(c, '字') || 600, instruction: c }); continue; }
    if (/细纲|本章规划|章节规划|这一章怎么写/.test(c)) { add('chapter_plan', { instruction: c }); continue; }
    if (/(?:取|起|想)(?:个)?(?:名|标题)|命名/.test(c) && /章|标题/.test(c)) { add('name_chapter', { count: agentCount(c, '个') || 6 }); continue; }
    if (/审校|检查|矛盾|一致性|漏洞|bug|毛病/i.test(c)) {
      add('review_consistency', { focus: /人物|角色/.test(c) ? 'char' : /规则|设定/.test(c) ? 'rule' : /节奏/.test(c) ? 'pace' : 'all' }); continue;
    }
    if (/时间线|时间轴|年表/.test(c)) { add('extract_timeline', {}); continue; }
    if (/地图|舆图/.test(c)) { add('generate_map', { style: /地形|立体/.test(c) ? 'terrain' : /抽象/.test(c) ? 'abstract' : 'flat' }); continue; }
    if (/关系图|关系网|人物关系/.test(c)) { add('relation_graph', { mode: /全部|所有/.test(c) ? 'full' : 'main' }); continue; }
    if (/整理(?:一下)?(?:资料|笔记)/.test(c)) { add('tidy_notes', {}); continue; }
    if (/大纲|故事结构|框架|故事线/.test(c)) {
      if (/节点|一个情节|转折|一段情节/.test(c)) add('create_content', { kind: 'outline', instruction: c });
      else add('generate_outline', { count: agentCount(c, '节|章|幕|部分') >= 10 ? 12 : 8 });
      continue;
    }
    if (/写(?:一|1)?章|新(?:的)?一?章|开篇|第[一二三四五六七八九十\d]+章/.test(c)) {
      add('create_content', { kind: 'chapter', instruction: c }); continue;
    }
    for (const [kind, re] of AGENT_KIND_RULES) {
      if (re.test(c)) add('create_content', { kind, count: agentCount(c, '个|位|条|件|处|名|座') || 1, instruction: c });
    }
    if (steps.length === before && /资料|笔记|考据|背景知识/.test(c)) add('create_content', { kind: 'note', instruction: c });
    if (steps.length === before && pageHit && /看看|打开|去/.test(c)) add('open_page', { view: pageHit[0] });
  }

  const asking = /^(?:怎么|如何|能不能|可以|能否|什么|为什么|你能|你会)|[?？]$/.test(text);
  if (!steps.length && asking) {
    // 问「你能做什么」时给完整说明；其他关于作品内容的提问，离线时说清做不到、给出能做的事
    if (env.online || /你能|你会|能做什么|怎么用|如何使用/.test(text)) return { reply: agentHelpText(env), questions: [], suggestions: [], steps: [] };
    return {
      reply: agentEnglish()
        ? 'Offline, I can’t read or discuss your story — I can only run clear actions like “design two villains” or “continue 800 words”. Connect a model and I can answer questions like this one, as a co-author would.'
        : '离线模式下我没法阅读或讨论作品内容，只能执行明确的操作，比如「设计两个反派」「续写 800 字」。连接模型后，我就能读你的作品、像合著者一样回答这类问题。',
      questions: [], steps: [], connect: true,
      suggestions: agentEnglish() ? ['Design two villains', 'Continue 800 words', 'Generate a 12-part outline'] : ['设计两个反派', '续写 800 字', '生成 12 节大纲']
    };
  }
  if (!steps.length) {
    if (env.online) return { reply: '我会按你的描述生成一份候选内容，由你确认后放进作品。', questions: [], steps: [agentMakeStep('create_content', { kind: 'auto', instruction: text })] };
    return {
      reply: '离线模式下我只能识别明确的操作，例如「设计两个反派」「续写 800 字」「生成 12 节大纲」「我想写一本……的小说」。像现在这样自由地讨论构思、比较方案，需要先连接一个兼容 OpenAI 的模型（如 DeepSeek）。',
      questions: [], steps: env.online ? [] : [agentMakeStep('open_settings', {})]
    };
  }
  if (agentEnglish()) {
    return { reply: `Here’s what I understood: ${steps.map(s => s.title.charAt(0).toLowerCase() + s.title.slice(1)).join(', ')}. Check the steps below — untick or edit them, then confirm to run.`, questions: [], suggestions: [], steps };
  }
  const names = steps.map(s => s.title).join('、');
  return { reply: `我理解你想要：${names}。请检查下面的步骤，可以取消勾选或修改要求，确认后再执行。`, questions: [], suggestions: [], steps };
}

function agentHelpText(env = {}) {
  return `我是创作智能体：你用一句话描述需求，我拆成步骤，你确认后我调用对应功能，结果交给你审阅再采纳。

可以试试：
· 「设计两个反派，一个与主角有旧怨」→ 生成人物候选
· 「续写 800 字，节奏紧一点」→ 续写当前章节
· 「生成 12 节大纲，然后检查一致性」→ 多步计划
· 「画一张地图」「提取时间线」「整理资料」
${env.online ? '当前已连接模型：你可以像和合著者聊天一样讨论人物、情节、世界观，比较几个方案，定下来后说「就按这个来」，我会把结果建进作品。' : '当前是离线模式：导航、记录、地图等可直接用；设定、续写等会先用本地模板出简版。想自由讨论构思，需要先连接兼容 OpenAI 的模型。'}`;
}

/* ---------- 词/句级红笔 Diff（纯函数，无 DOM） ----------
   中文按单字/标点、英文按单词/空白切分；先剥离公共前后缀以最小化动态规划开销，
   超长段落自动降级为句级 LCS，保证审阅卡片渲染流畅不卡顿。 */
function agentDiffTokens(text) {
  return String(text ?? '').match(/[A-Za-z0-9_']+|[^\S\n]+|\n|[\s\S]/g) || [];
}

function agentDiffLcs(a, b) {
  const m = a.length, n = b.length, cols = n + 1;
  const dp = new Int32Array((m + 1) * cols);
  for (let i = m - 1; i >= 0; i--) {
    const row = i * cols, nextRow = (i + 1) * cols;
    for (let j = n - 1; j >= 0; j--) {
      dp[row + j] = a[i] === b[j]
        ? dp[nextRow + j + 1] + 1
        : Math.max(dp[nextRow + j], dp[row + j + 1]);
    }
  }
  const out = [];
  let i = 0, j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) { out.push({ type: 'same', text: a[i++] }); j++; }
    else if (dp[(i + 1) * cols + j] >= dp[i * cols + j + 1]) out.push({ type: 'del', text: a[i++] });
    else out.push({ type: 'ins', text: b[j++] });
  }
  while (i < m) out.push({ type: 'del', text: a[i++] });
  while (j < n) out.push({ type: 'ins', text: b[j++] });
  return out;
}

function agentDiffSegments(before, after) {
  const s1 = String(before ?? ''), s2 = String(after ?? '');
  if (s1 === s2) return s1 ? [{ type: 'same', text: s1 }] : [];
  if (!s1) return [{ type: 'ins', text: s2 }];
  if (!s2) return [{ type: 'del', text: s1 }];

  const a = agentDiffTokens(s1), b = agentDiffTokens(s2);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;

  const midA = a.slice(head, a.length - tail);
  const midB = b.slice(head, b.length - tail);
  let mid;
  if (!midA.length) mid = midB.length ? [{ type: 'ins', text: midB.join('') }] : [];
  else if (!midB.length) mid = [{ type: 'del', text: midA.join('') }];
  else if (midA.length * midB.length <= 160000) mid = agentDiffLcs(midA, midB);
  else {
    const splitSentences = s => s.match(/[^。！？.!?\n]+[。！？.!?\n]*|\n+/g) || [s];
    const sa = splitSentences(midA.join('')), sb = splitSentences(midB.join(''));
    mid = sa.length * sb.length <= 90000
      ? agentDiffLcs(sa, sb)
      : [{ type: 'del', text: midA.join('') }, { type: 'ins', text: midB.join('') }];
  }

  const raw = [];
  if (head) raw.push({ type: 'same', text: a.slice(0, head).join('') });
  raw.push(...mid);
  if (tail) raw.push({ type: 'same', text: a.slice(a.length - tail).join('') });

  const merged = [];
  for (const seg of raw) {
    if (!seg.text) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.type === seg.type) prev.text += seg.text;
    else merged.push({ type: seg.type, text: seg.text });
  }
  return merged;
}
