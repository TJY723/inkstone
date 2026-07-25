import type BetterSqlite3 from "better-sqlite3";
import { estimateTokens } from "@/lib/ai";

type Row = Record<string, any>;

export const promptCompilationOrder = [
  "不可覆盖的核心创作协议",
  "当前项目正史摘要",
  "世界底层规则",
  "当前任务说明",
  "当前时间、地点和视角",
  "相关人物长期档案",
  "相关人物最新状态",
  "人物知识边界",
  "相关组织档案和组织状态",
  "相关地点",
  "相关法则与能力",
  "相关物品",
  "相关时间线事件",
  "相关伏笔与秘密",
  "最近章节摘要",
  "未解决事件",
  "当前章节大纲",
  "当前文风模块",
  "当前节奏模块",
  "输出格式",
  "用户本轮具体要求"
] as const;

type CompileInput = {
  projectId: string;
  chapterId?: string;
  taskType: string;
  userRequest: string;
  moduleIds?: string[];
  excludedSectionNames?: string[];
};

function csv(value: unknown) {
  return String(value || "").split(",").map((item) => item.trim()).filter(Boolean);
}

function rowsByIds(db: BetterSqlite3.Database, table: string, ids: string[]) {
  if (!ids.length) return [];
  const placeholders = ids.map(() => "?").join(",");
  return db.prepare(`SELECT * FROM "${table}" WHERE deleted_at IS NULL AND id IN (${placeholders})`).all(...ids) as Row[];
}

function lineRows(rows: Row[], fields: string[]) {
  return rows.map((row) => fields.map((field) => row[field]).filter(Boolean).join("｜")).filter(Boolean).join("\n");
}

export function compilePrompt(db: BetterSqlite3.Database, input: CompileInput) {
  const project = db.prepare("SELECT * FROM projects WHERE id = ? AND deleted_at IS NULL").get(input.projectId) as Row;
  if (!project) throw new Error("项目不存在");
  const chapter = input.chapterId
    ? db.prepare("SELECT * FROM chapters WHERE id = ? AND project_id = ? AND deleted_at IS NULL").get(input.chapterId, input.projectId) as Row | undefined
    : undefined;
  const characterIds = chapter ? [...new Set([chapter.pov_character_id, ...csv(chapter.involved_character_ids)].filter(Boolean))] as string[] : [];
  const organizationIds = chapter ? csv(chapter.involved_organization_ids) : [];
  const ruleIds = chapter ? csv(chapter.involved_rule_ids) : [];
  const itemIds = chapter ? csv(chapter.involved_item_ids) : [];
  const foreshadowingIds = chapter ? csv(chapter.involved_foreshadowing_ids) : [];
  const locationIds = chapter?.location_id ? [chapter.location_id] : [];

  const characters = rowsByIds(db, "characters", characterIds);
  const states = characterIds.length
    ? characterIds.map((id) => db.prepare("SELECT * FROM character_states WHERE character_id = ? AND deleted_at IS NULL ORDER BY is_snapshot ASC, updated_at DESC LIMIT 1").get(id) as Row).filter(Boolean)
    : [];
  const knowledge = characterIds.length
    ? db.prepare(`SELECT * FROM character_knowledge WHERE deleted_at IS NULL AND character_id IN (${characterIds.map(() => "?").join(",")}) ORDER BY updated_at DESC`).all(...characterIds) as Row[]
    : [];
  const organizations = rowsByIds(db, "organizations", organizationIds);
  const organizationStates = organizationIds.length
    ? organizationIds.map((id) => db.prepare("SELECT * FROM organization_states WHERE organization_id = ? AND deleted_at IS NULL ORDER BY is_snapshot ASC, occurred_at DESC LIMIT 1").get(id) as Row).filter(Boolean)
    : [];
  const locations = rowsByIds(db, "locations", locationIds);
  const rules = rowsByIds(db, "rule_nodes", ruleIds);
  const abilities = characterIds.length
    ? db.prepare(`SELECT * FROM abilities WHERE deleted_at IS NULL AND (character_id IN (${characterIds.map(() => "?").join(",")}) OR rule_node_id IN (${ruleIds.length ? ruleIds.map(() => "?").join(",") : "''"}))`).all(...characterIds, ...ruleIds) as Row[]
    : rowsByIds(db, "abilities", []);
  const items = rowsByIds(db, "items", itemIds);
  const foreshadowing = rowsByIds(db, "foreshadowing", foreshadowingIds);
  const secrets = characterIds.length
    ? db.prepare("SELECT * FROM secrets WHERE project_id = ? AND deleted_at IS NULL").all(input.projectId) as Row[]
    : [];
  const timeline = chapter
    ? db.prepare("SELECT * FROM timeline_events WHERE project_id = ? AND deleted_at IS NULL AND (source_chapter_id = ? OR participant_ids LIKE ? OR organization_ids LIKE ?) ORDER BY start_time ASC LIMIT 20")
        .all(input.projectId, chapter.id, `%${chapter.pov_character_id || ""}%`, `%${organizationIds[0] || "__none__"}%`) as Row[]
    : [];
  const recentSummaries = chapter
    ? db.prepare("SELECT title, summary, story_time FROM chapters WHERE project_id = ? AND deleted_at IS NULL AND sort_order < ? ORDER BY sort_order DESC LIMIT 3").all(input.projectId, chapter.sort_order) as Row[]
    : [];
  const unresolved = db.prepare("SELECT name, status, surface FROM foreshadowing WHERE project_id = ? AND deleted_at IS NULL AND status NOT IN ('已回收','废弃') ORDER BY updated_at DESC LIMIT 12").all(input.projectId) as Row[];
  const canon = db.prepare("SELECT subject_type, predicate, value, certainty FROM canon_facts WHERE project_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 40").all(input.projectId) as Row[];
  const worldRules = db.prepare("SELECT name, brief, description, status, is_locked FROM world_entries WHERE project_id = ? AND deleted_at IS NULL AND (is_absolute = 1 OR type IN ('世界根源','第一法则','法则网络')) ORDER BY is_locked DESC, updated_at DESC LIMIT 20").all(input.projectId) as Row[];
  const requestedModules = input.moduleIds?.length
    ? rowsByIds(db, "prompt_modules", input.moduleIds)
    : db.prepare("SELECT * FROM prompt_modules WHERE project_id IN (?, '__system__') AND deleted_at IS NULL AND enabled = 1 AND (applicable_scenes LIKE ? OR applicable_scenes LIKE '%通用%') ORDER BY priority DESC, sort_order ASC")
      .all(input.projectId, `%${input.taskType}%`) as Row[];
  const coreModules = requestedModules.filter((module) => ["核心", "安全", "一致性", "角色"].includes(module.category));
  const styleModules = requestedModules.filter((module) => ["文风", "反AI味", "清理", "排版", "写作"].includes(module.category));
  const paceModules = requestedModules.filter((module) => ["节奏", "结构", "任务限制"].includes(module.category));

  const sections = [
    { name: promptCompilationOrder[0], content: lineRows(coreModules, ["name", "content"]), source: "prompt_modules", canon: true, containsAuthorSecret: false, allowedForModel: true },
    { name: promptCompilationOrder[1], content: `《${project.name}》：${project.synopsis}\n${lineRows(canon, ["subject_type", "predicate", "value", "certainty"])}`, source: "projects,canon_facts", canon: true, containsAuthorSecret: false, allowedForModel: true },
    { name: promptCompilationOrder[2], content: lineRows(worldRules, ["name", "brief", "description", "status"]), source: "world_entries", canon: true, containsAuthorSecret: worldRules.some((row) => row.visibility === "作者专用"), allowedForModel: input.taskType !== "正文写手" },
    { name: promptCompilationOrder[3], content: `AI 任务角色：${input.taskType}。所有输出先进入候选区，不得直接修改正文或正史。`, source: "task", canon: true, containsAuthorSecret: false, allowedForModel: true },
    { name: promptCompilationOrder[4], content: chapter ? `时间：${chapter.story_time}\n地点：${locations[0]?.name || "未指定"}\n视角：${characters.find((row) => row.id === chapter.pov_character_id)?.name || "未指定"}` : "未指定章节", source: "chapters,locations,characters", canon: true, containsAuthorSecret: false, allowedForModel: true },
    { name: promptCompilationOrder[5], content: lineRows(characters, ["name", "identity", "personality", "values_text", "moral_boundary", "long_goal", "speech_style", "ooc_forbidden"]), source: "characters", canon: true, containsAuthorSecret: false, allowedForModel: true },
    { name: promptCompilationOrder[6], content: lineRows(states, ["character_id", "current_time", "location_id", "physical_state", "injuries", "fatigue", "emotion", "current_goal", "task", "current_plan", "possessions", "promises", "debts"]), source: "character_states", canon: true, containsAuthorSecret: false, allowedForModel: true },
    { name: promptCompilationOrder[7], content: lineRows(knowledge, ["character_id", "knowledge_type", "content", "confidence", "source_type", "learned_chapter_id"]), source: "character_knowledge", canon: true, containsAuthorSecret: knowledge.some((row) => row.knowledge_type === "作者知道但人物不知道"), allowedForModel: true },
    { name: promptCompilationOrder[8], content: `${lineRows(organizations, ["name", "goal", "true_goal", "current_crisis", "short_plan"])}\n${lineRows(organizationStates, ["organization_id", "current_goal", "current_plan", "known_information", "misinformation", "resource_summary"])}`, source: "organizations,organization_states", canon: true, containsAuthorSecret: organizations.some((row) => row.author_secret), allowedForModel: input.taskType !== "正文写手" },
    { name: promptCompilationOrder[9], content: lineRows(locations, ["name", "type", "description", "coordinates"]), source: "locations", canon: true, containsAuthorSecret: false, allowedForModel: true },
    { name: promptCompilationOrder[10], content: `${lineRows(rules, ["name", "definition", "conditions", "cost", "cognitive_limit"])}\n${lineRows(abilities, ["name", "stage", "description", "conditions", "cost"])}`, source: "rule_nodes,abilities", canon: true, containsAuthorSecret: rules.some((row) => row.hidden_truth), allowedForModel: true },
    { name: promptCompilationOrder[11], content: lineRows(items, ["name", "status", "owner_character_id", "description"]), source: "items", canon: true, containsAuthorSecret: false, allowedForModel: true },
    { name: promptCompilationOrder[12], content: lineRows(timeline, ["name", "start_time", "location_id", "cause", "result", "canon_status"]), source: "timeline_events", canon: true, containsAuthorSecret: timeline.some((row) => row.is_hidden), allowedForModel: true },
    { name: promptCompilationOrder[13], content: `${lineRows(foreshadowing, ["name", "surface", "status", "reader_understanding"])}\n${lineRows(secrets, ["name", "truth", "known_by"])}`, source: "foreshadowing,secrets", canon: true, containsAuthorSecret: secrets.length > 0, allowedForModel: input.taskType !== "正文写手" },
    { name: promptCompilationOrder[14], content: lineRows(recentSummaries, ["title", "story_time", "summary"]), source: "chapters", canon: true, containsAuthorSecret: false, allowedForModel: true },
    { name: promptCompilationOrder[15], content: lineRows(unresolved, ["name", "status", "surface"]), source: "foreshadowing", canon: true, containsAuthorSecret: false, allowedForModel: true },
    { name: promptCompilationOrder[16], content: chapter ? `${chapter.outline}\n目标：${chapter.plot_goal}\n冲突：${chapter.conflict}\n必须发生：${chapter.must_happen}\n可选：${chapter.optional_events}\n禁止：${chapter.forbidden_events}\n禁止揭露：${chapter.forbidden_reveal}` : "", source: "chapters", canon: true, containsAuthorSecret: Boolean(chapter?.forbidden_reveal), allowedForModel: true },
    { name: promptCompilationOrder[17], content: lineRows(styleModules, ["name", "content"]), source: "prompt_modules", canon: false, containsAuthorSecret: false, allowedForModel: true },
    { name: promptCompilationOrder[18], content: lineRows(paceModules, ["name", "content"]), source: "prompt_modules", canon: false, containsAuthorSecret: false, allowedForModel: true },
    { name: promptCompilationOrder[19], content: input.taskType === "记忆提取器" || input.taskType === "一致性审计员" ? "仅输出合法 JSON，不使用 Markdown 代码块；每项包含 evidenceQuote、targetType、targetId、before、after、confidence、canonConflict。" : "仅输出候选内容；不要输出系统标签、XML、HTML、JSON 状态栏或隐藏思维。", source: "output_contract", canon: true, containsAuthorSecret: false, allowedForModel: true },
    { name: promptCompilationOrder[20], content: input.userRequest.trim() || "按当前任务生成候选。", source: "user", canon: false, containsAuthorSecret: false, allowedForModel: true }
  ].filter((section) => section.content.trim() && !input.excludedSectionNames?.includes(section.name));

  const includedModules = [...new Set([...coreModules, ...styleModules, ...paceModules].map((module) => module.id))];
  const selectedSet = new Set(includedModules);
  const conflicts: string[] = [];
  const dependencies: string[] = [];
  for (const promptModule of requestedModules) {
    for (const conflict of csv(promptModule.conflict_module_ids)) {
      if (selectedSet.has(conflict)) conflicts.push(`${promptModule.name} 与 ${requestedModules.find((candidate) => candidate.id === conflict)?.name || conflict} 冲突`);
    }
    for (const dependency of csv(promptModule.dependency_module_ids)) {
      if (!selectedSet.has(dependency)) dependencies.push(`${promptModule.name} 依赖未启用模块 ${dependency}`);
    }
  }
  // 作者秘密仍展示在上下文包中供作者审阅；未经当前任务授权时，
  // 它们不会进入真正发送给模型的提示词。
  const compiledPrompt = sections
    .filter((section) => section.allowedForModel)
    .map((section, index) => `## ${index + 1}. ${section.name}\n${section.content}`)
    .join("\n\n");
  return {
    sections: sections.map((section) => ({ ...section, tokens: estimateTokens(section.content) })),
    compiledPrompt,
    estimatedTokens: estimateTokens(compiledPrompt),
    moduleIds: includedModules,
    conflictReport: [...new Set([...conflicts, ...dependencies])]
  };
}
