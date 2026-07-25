import type BetterSqlite3 from "better-sqlite3";

export type GeneratorType = "rule" | "character" | "organization";
export type JsonMap = Record<string, unknown>;

export type CandidatePayload = {
  variantLabel: string;
  direction: string;
  lockedFieldsAcknowledged: string[];
  generatedFields: Record<string, string>;
  alternatives: Record<string, string[]>;
  assumptions: string[];
  canonReferences: string[];
  possibleConflicts: string[];
  balanceRisks: string[];
  timelineImpacts: string[];
  relatedEntitySuggestions: Array<JsonMap | string>;
  foreshadowingSuggestions: Array<JsonMap | string>;
  questionsForAuthor: string[];
  confidence: number;
};

export const generatorLabels: Record<GeneratorType, string> = {
  rule: "法则",
  character: "人物",
  organization: "组织"
};

export const generatorSteps = [
  "建立骨架", "检索相关正史", "选择模板与参数", "生成候选",
  "并排比较", "逐字段审批", "一致性预检", "写回预览", "确认写回"
] as const;

export const generatorFields: Record<GeneratorType, Array<{ key: string; label: string; required?: boolean; multiline?: boolean }>> = {
  rule: [
    { key: "name", label: "法则名称", required: true },
    { key: "aliases", label: "别名" },
    { key: "category", label: "层级与类型" },
    { key: "surfaceAbility", label: "表层能力", multiline: true },
    { key: "userPurpose", label: "希望偏向的用途", multiline: true },
    { key: "stage", label: "强度／出场阶段" },
    { key: "combatRole", label: "战斗定位", multiline: true },
    { key: "nonCombatUse", label: "非战斗用途", multiline: true },
    { key: "strengthUpperLimit", label: "强度上限", multiline: true },
    { key: "forbiddenEffects", label: "禁止出现的效果", multiline: true },
    { key: "mustKeepWeakness", label: "必须保留的缺点", multiline: true },
    { key: "definition", label: "核心定义", required: true, multiline: true },
    { key: "entryPoint", label: "可观察入口", required: true, multiline: true },
    { key: "derivationPath", label: "完整推导链", required: true, multiline: true },
    { key: "requiredUnderstanding", label: "每步所需理解", multiline: true },
    { key: "conditions", label: "成立条件", required: true, multiline: true },
    { key: "cost", label: "代价", required: true, multiline: true },
    { key: "cognitiveLimit", label: "认知限制", multiline: true },
    { key: "counters", label: "反制与克制", required: true, multiline: true },
    { key: "hiddenTruth", label: "隐藏真相", multiline: true },
    { key: "evolution", label: "升级方向", multiline: true },
    { key: "relatedRuleIds", label: "希望关联的法则 ID" },
    { key: "avoidRuleIds", label: "希望避开的法则 ID" },
    { key: "socialUse", label: "社会生产用途", multiline: true },
    { key: "medicalUse", label: "医疗用途", multiline: true },
    { key: "militaryUse", label: "军事用途", multiline: true },
    { key: "intelligenceUse", label: "情报用途", multiline: true },
    { key: "failureConsequence", label: "失败后果／失控表现", multiline: true },
    { key: "worldHistoryImpact", label: "世界历史影响", multiline: true },
    { key: "socialChange", label: "社会制度变化", multiline: true },
    { key: "narrativeFunction", label: "叙事作用", multiline: true },
    { key: "foreshadowGoal", label: "伏笔目标", multiline: true },
    { key: "storyConflict", label: "剧情冲突候选", multiline: true },
    { key: "timelineAnchor", label: "发现／出现时间" },
    { key: "authorNote", label: "作者备注", multiline: true }
  ],
  character: [
    { key: "name", label: "人物姓名", required: true },
    { key: "aliases", label: "别名" },
    { key: "gender", label: "性别" },
    { key: "birthDate", label: "出生时间", required: true },
    { key: "birthLocationId", label: "出生地点 ID" },
    { key: "age", label: "年龄" },
    { key: "race", label: "种族" },
    { key: "identity", label: "身份", required: true, multiline: true },
    { key: "plotRole", label: "剧情定位", multiline: true },
    { key: "relationToProtagonist", label: "与主角／世界的关系", multiline: true },
    { key: "publicIdentity", label: "公开身份", multiline: true },
    { key: "trueIdentity", label: "真实身份", multiline: true },
    { key: "appearance", label: "外貌", multiline: true },
    { key: "personality", label: "性格", required: true, multiline: true },
    { key: "personalityOrigin", label: "人格来源", required: true, multiline: true },
    { key: "valuesText", label: "价值观", multiline: true },
    { key: "moralBoundary", label: "道德底线", multiline: true },
    { key: "longGoal", label: "独立长期目标", required: true, multiline: true },
    { key: "shortGoal", label: "短期目标", multiline: true },
    { key: "coreDesire", label: "核心欲望", multiline: true },
    { key: "advantage", label: "一个优点", multiline: true },
    { key: "disadvantage", label: "一个缺点", multiline: true },
    { key: "fears", label: "恐惧", multiline: true },
    { key: "desires", label: "欲望", multiline: true },
    { key: "flaws", label: "缺陷", multiline: true },
    { key: "secrets", label: "秘密", multiline: true },
    { key: "abilities", label: "能力候选", multiline: true },
    { key: "speechStyle", label: "角色口吻", required: true, multiline: true },
    { key: "habits", label: "习惯", multiline: true },
    { key: "growthHistory", label: "生平与成长", multiline: true },
    { key: "organizationIds", label: "组织关联 ID" },
    { key: "joinDate", label: "加入组织时间" },
    { key: "currentPosition", label: "当前职位" },
    { key: "knowledgeBoundary", label: "知识边界", multiline: true },
    { key: "relationshipCandidates", label: "双向关系候选", multiline: true },
    { key: "dialogueExamples", label: "对话与内心示例", multiline: true },
    { key: "oocForbidden", label: "OOC 禁区", multiline: true },
    { key: "expectedEnding", label: "预计结局", multiline: true },
    { key: "emotionalEffect", label: "希望产生的情绪", multiline: true },
    { key: "timelineAnchor", label: "首次出场／时间锚点" },
    { key: "authorNote", label: "作者备注", multiline: true }
  ],
  organization: [
    { key: "name", label: "组织名称", required: true },
    { key: "aliases", label: "别名" },
    { key: "type", label: "组织类型", required: true },
    { key: "coreFeature", label: "核心特点", multiline: true },
    { key: "worldRelation", label: "与世界／主线的关系", multiline: true },
    { key: "foundedAt", label: "建立时间", required: true },
    { key: "founderIds", label: "创建者 ID" },
    { key: "goal", label: "公开目标", required: true, multiline: true },
    { key: "trueGoal", label: "真实目标", multiline: true },
    { key: "ideology", label: "理念", multiline: true },
    { key: "culture", label: "文化", multiline: true },
    { key: "memberScale", label: "成员规模" },
    { key: "powerStructure", label: "权力结构与职位体系", multiline: true },
    { key: "entryRule", label: "加入规则", multiline: true },
    { key: "exitRule", label: "退出规则", multiline: true },
    { key: "discipline", label: "纪律", multiline: true },
    { key: "resourceSource", label: "资源与收入来源", required: true, multiline: true },
    { key: "economy", label: "经济与支出", required: true, multiline: true },
    { key: "resourceLimits", label: "资源上限", multiline: true },
    { key: "military", label: "武力", multiline: true },
    { key: "controlledLocations", label: "控制地点", multiline: true },
    { key: "research", label: "研究能力", multiline: true },
    { key: "ruleTechnology", label: "法则／技术", multiline: true },
    { key: "intelligence", label: "情报能力", multiline: true },
    { key: "diplomacy", label: "外交", multiline: true },
    { key: "internalFactions", label: "内部派系与冲突", required: true, multiline: true },
    { key: "longConflict", label: "长期矛盾", multiline: true },
    { key: "currentCrisis", label: "当前危机", required: true, multiline: true },
    { key: "longGoal", label: "长期目标", multiline: true },
    { key: "shortPlan", label: "短期计划", multiline: true },
    { key: "authorSecret", label: "作者秘密", multiline: true },
    { key: "memberCandidates", label: "适合的成员角色", multiline: true },
    { key: "ruleCandidates", label: "可使用的法则", multiline: true },
    { key: "foreshadowCandidates", label: "可埋设的伏笔", multiline: true },
    { key: "timelineAnchor", label: "当前时间锚点" },
    { key: "authorNote", label: "作者备注", multiline: true }
  ]
};

const promptOrder: Record<GeneratorType, string[]> = {
  rule: ["核心正史协议", "世界底层规则", "当前法则网络", "相似法则", "相关历史和组织", "用户锁定主干", "允许补全字段", "平衡要求", "输出 JSON Schema"],
  character: ["核心正史协议", "当前世界时代", "相关地区", "相关组织", "相关法则", "相似人物", "用户锁定主干", "人物差异化要求", "时间线限制", "输出 JSON Schema"],
  organization: ["核心正史协议", "当前国家和政治结构", "相关资源和经济制度", "已有组织", "历史时间线", "用户锁定主干", "独立运行要求", "输出 JSON Schema"]
};

export function normalizeGeneratorType(value: unknown): GeneratorType {
  if (value === "rule" || value === "character" || value === "organization") return value;
  throw new Error("生成器类型无效");
}

function textValue(value: unknown) {
  if (typeof value === "string") return value.trim();
  if (value === null || value === undefined) return "";
  return JSON.stringify(value);
}

function listValue(value: unknown): string[] {
  return Array.isArray(value) ? value.map(textValue).filter(Boolean) : textValue(value) ? [textValue(value)] : [];
}

export function normalizeCandidate(value: unknown, index = 0): CandidatePayload {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`候选 ${index + 1} 不是对象`);
  const row = value as JsonMap;
  const generated = row.generatedFields;
  if (!generated || typeof generated !== "object" || Array.isArray(generated)) throw new Error(`候选 ${index + 1} 缺少 generatedFields`);
  const generatedFields = Object.fromEntries(Object.entries(generated as JsonMap).map(([key, item]) => [key, textValue(item)]));
  const alternatives = row.alternatives && typeof row.alternatives === "object" && !Array.isArray(row.alternatives)
    ? Object.fromEntries(Object.entries(row.alternatives as JsonMap).map(([key, item]) => [key, listValue(item)]))
    : {};
  return {
    variantLabel: textValue(row.variantLabel) || String.fromCharCode(65 + index),
    direction: textValue(row.direction) || ["稳妥方案", "戏剧性方案", "高风险高潜力方案"][index] || "补充方案",
    lockedFieldsAcknowledged: listValue(row.lockedFieldsAcknowledged),
    generatedFields,
    alternatives,
    assumptions: listValue(row.assumptions),
    canonReferences: listValue(row.canonReferences),
    possibleConflicts: listValue(row.possibleConflicts),
    balanceRisks: listValue(row.balanceRisks),
    timelineImpacts: listValue(row.timelineImpacts),
    relatedEntitySuggestions: Array.isArray(row.relatedEntitySuggestions) ? row.relatedEntitySuggestions as Array<JsonMap | string> : [],
    foreshadowingSuggestions: Array.isArray(row.foreshadowingSuggestions) ? row.foreshadowingSuggestions as Array<JsonMap | string> : [],
    questionsForAuthor: listValue(row.questionsForAuthor),
    confidence: Math.max(0, Math.min(100, Number(row.confidence) || 0))
  };
}

export function normalizeCandidateResponse(value: unknown, count: number) {
  const root = value && typeof value === "object" && !Array.isArray(value) ? value as JsonMap : {};
  const raw = Array.isArray(root.candidates) ? root.candidates : Array.isArray(value) ? value : [];
  if (!raw.length) throw new Error("JSON 中没有 candidates 数组");
  return raw.slice(0, Math.max(1, Math.min(3, count))).map(normalizeCandidate);
}

export function enforceLockedFields(candidate: CandidatePayload, backbone: JsonMap, fieldPolicies: Record<string, string>) {
  const conflicts = [...candidate.possibleConflicts];
  const locked: string[] = [];
  for (const [key, policy] of Object.entries(fieldPolicies)) {
    if (/禁止/.test(policy)) {
      const snapshot = textValue(backbone[key]);
      if (candidate.generatedFields[key] && candidate.generatedFields[key] !== snapshot) conflicts.push(`禁止生成字段“${key}”已丢弃 AI 内容。`);
      candidate.generatedFields[key] = snapshot;
      continue;
    }
    if (!/锁定/.test(policy)) continue;
    locked.push(key);
    const snapshot = textValue(backbone[key]);
    if (candidate.generatedFields[key] !== snapshot) {
      conflicts.push(`锁定字段“${key}”已被恢复为作者值，AI 候选未获准覆盖。`);
      candidate.generatedFields[key] = snapshot;
    }
  }
  candidate.lockedFieldsAcknowledged = [...new Set([...candidate.lockedFieldsAcknowledged, ...locked])];
  candidate.possibleConflicts = conflicts;
  return { candidate, locked };
}

export function compileGeneratorPrompt(args: {
  type: GeneratorType;
  backbone: JsonMap;
  fieldPolicies: Record<string, string>;
  relevantCanon: JsonMap;
  candidateCount: number;
  template?: JsonMap;
}) {
  const { type, backbone, fieldPolicies, relevantCanon, candidateCount, template } = args;
  const sections: Record<string, string> = {
    "核心正史协议": `你是“${generatorLabels[type]}生成器”。本地数据库是唯一正史；只生成候选，不修改正史。输出 ${candidateCount} 个方案，默认依次为稳妥、戏剧性、高风险高潜力。`,
    "世界底层规则": JSON.stringify(relevantCanon.world || []),
    "当前法则网络": JSON.stringify(relevantCanon.rules || []),
    "相似法则": JSON.stringify(relevantCanon.rules || []),
    "相关历史和组织": JSON.stringify({ timeline: relevantCanon.timeline, organizations: relevantCanon.organizations }),
    "当前世界时代": JSON.stringify(relevantCanon.timeline || []),
    "相关地区": JSON.stringify(relevantCanon.locations || []),
    "相关组织": JSON.stringify(relevantCanon.organizations || []),
    "相关法则": JSON.stringify(relevantCanon.rules || []),
    "相似人物": JSON.stringify(relevantCanon.characters || []),
    "当前国家和政治结构": JSON.stringify({ world: relevantCanon.world, organizations: relevantCanon.organizations }),
    "相关资源和经济制度": JSON.stringify({ items: relevantCanon.items, organizations: relevantCanon.organizations }),
    "已有组织": JSON.stringify(relevantCanon.organizations || []),
    "历史时间线": JSON.stringify(relevantCanon.timeline || []),
    "用户锁定主干": `模板与主干：${JSON.stringify({ template, backbone })}\n字段策略：${JSON.stringify(fieldPolicies)}。锁定字段必须原样返回，禁止生成字段必须为空或保持作者原值。`,
    "允许补全字段": `字段清单：${JSON.stringify(generatorFields[type])}。AI补全、多方案与暂不确定字段可以提出候选；用户填写字段不得无提示覆盖。法则必须给出逐步推导、条件、代价与反制。`,
    "平衡要求": "分析强度、成长、范围、距离、速度、精度、隐蔽、资源、情绪、身体、时间、认知、反制、社会、战斗、无限循环、绕过防御、无条件秒杀和替代其他法则的风险。",
    "人物差异化要求": "人格由经历解释，人物有主角不在场时仍推进的目标；检查性格、经历、能力、剧情功能、口吻和秘密重复度。",
    "时间线限制": "出生、成长、组织建立与加入、能力发现与觉醒、首次出场必须符合先后；严格隔离作者真相和人物知识。",
    "独立运行要求": "组织必须有独立利益、收入支出、资源上限、至少两个内部立场；主角不在场时仍按自身计划行动。",
    "输出 JSON Schema": `只输出 JSON 对象，不要 Markdown，不显示隐藏思维过程。结构：
{"candidates":[{"variantLabel":"A","direction":"稳妥方案","lockedFieldsAcknowledged":[],"generatedFields":${JSON.stringify(Object.fromEntries(generatorFields[type].map((field) => [field.key, "字符串"])))},"alternatives":{},"assumptions":[],"canonReferences":[],"possibleConflicts":[],"balanceRisks":[],"timelineImpacts":[],"relatedEntitySuggestions":[],"foreshadowingSuggestions":[],"questionsForAuthor":[],"confidence":80}]}`
  };
  return promptOrder[type].map((name, index) => `${index + 1}. ${name}\n${sections[name]}`).join("\n\n");
}

function compactRows(rows: Array<Record<string, unknown>>, fields: string[]) {
  return rows.map((row) => Object.fromEntries(fields.filter((field) => row[field] !== undefined).map((field) => [field, row[field]])));
}

function keywordScore(row: Record<string, unknown>, terms: string[]) {
  const haystack = Object.values(row).join(" ").toLowerCase();
  return terms.reduce((score, term) => score + (term && haystack.includes(term) ? 1 : 0), 0);
}

export function retrieveRelevantCanon(db: BetterSqlite3.Database, projectId: string, backbone: JsonMap, selectedIds: string[] = []) {
  const terms = Object.values(backbone).map(textValue).join(" ").toLowerCase().split(/[\s,，。；;、/]+/).filter((term) => term.length >= 2).slice(0, 20);
  const select = (table: string) => db.prepare(`SELECT * FROM "${table}" WHERE project_id = ? AND deleted_at IS NULL`).all(projectId) as Array<Record<string, unknown>>;
  const relevant = (rows: Array<Record<string, unknown>>, limit: number) => rows
    .map((row) => ({ row, score: keywordScore(row, terms) + (selectedIds.includes(String(row.id)) ? 100 : 0) }))
    .filter((item) => item.score > 0 || terms.length === 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.row);
  return {
    world: compactRows(relevant(select("world_entries"), 10), ["id", "name", "type", "brief", "detail", "fact_kind", "reader_visibility", "is_locked"]),
    rules: compactRows(relevant(select("rule_nodes"), 10), ["id", "name", "definition", "entry_point", "conditions", "cost", "cognitive_limit", "hidden_truth"]),
    characters: compactRows(relevant(select("characters"), 10), ["id", "name", "birth_date", "identity", "personality", "long_goal", "speech_style", "organization_ids"]),
    organizations: compactRows(relevant(select("organizations"), 10), ["id", "name", "type", "founded_at", "goal", "true_goal", "resource_source", "economy", "current_crisis"]),
    locations: compactRows(relevant(select("locations"), 6), ["id", "name", "type", "description"]),
    items: compactRows(relevant(select("items"), 8), ["id", "name", "owner_character_id", "status", "description"]),
    secrets: compactRows(relevant(select("secrets"), 6), ["id", "name", "truth", "known_by", "reveal_chapter_id"]),
    timeline: compactRows(relevant(select("timeline_events"), 12), ["id", "name", "start_time", "end_time", "participant_ids", "organization_ids", "rule_ids", "cause", "result", "canon_status"]),
    foreshadowing: compactRows(relevant(select("foreshadowing"), 8), ["id", "name", "surface", "meaning", "status", "planned_payoff_chapter_id"])
  };
}

function extractYear(value: unknown) {
  const match = textValue(value).match(/(?:公元)?(\d{3,4})年?/);
  return match ? Number(match[1]) : null;
}

function includesAny(value: unknown, words: string[]) {
  const text = textValue(value);
  return words.some((word) => text.includes(word));
}

export type PreflightIssue = {
  severity: "阻断错误" | "高风险" | "中风险" | "风格建议" | "可忽略提示";
  code: string;
  title: string;
  evidence: string;
  suggestion: string;
};

export function similarityScore(left: JsonMap, right: JsonMap) {
  const words = (value: JsonMap) => {
    const tokens = new Set<string>();
    const chunks = Object.values(value).map(textValue).join(" ").toLowerCase().split(/[\s,，。；;、/：:]+/).filter(Boolean);
    for (const chunk of chunks) {
      if (chunk.length >= 2) tokens.add(chunk);
      if (/[\u3400-\u9fff]/.test(chunk)) {
        for (let index = 0; index < chunk.length - 1; index += 1) tokens.add(chunk.slice(index, index + 2));
      }
    }
    return tokens;
  };
  const a = words(left);
  const b = words(right);
  if (!a.size || !b.size) return 0;
  let overlap = 0;
  for (const item of a) if (b.has(item)) overlap += 1;
  return Math.round((overlap / Math.max(1, Math.min(a.size, b.size))) * 100);
}

export function runGeneratorPreflight(type: GeneratorType, fields: JsonMap, canon: JsonMap = {}) {
  const issues: PreflightIssue[] = [];
  const add = (severity: PreflightIssue["severity"], code: string, title: string, evidence: string, suggestion: string) =>
    issues.push({ severity, code, title, evidence, suggestion });
  for (const field of generatorFields[type].filter((item) => item.required)) {
    if (!textValue(fields[field.key])) add("阻断错误", `missing_${field.key}`, `缺少${field.label}`, `字段“${field.label}”为空。`, "补充后再写入正史。");
  }
  if (type === "rule") {
    const path = textValue(fields.derivationPath);
    if (!path || !/[→＞>]|然后|因此/.test(path)) add("阻断错误", "rule_derivation_gap", "法则缺少可复核推导链", `当前推导：“${path || "空"}”。`, "至少列出入口、媒介、机制、效果四步。");
    if (!textValue(fields.cost)) add("阻断错误", "rule_no_cost", "法则没有代价", "代价字段为空。", "加入持续消耗、伤害、认知负担或叙事代价。");
    if (!textValue(fields.counters)) add("高风险", "rule_no_counter", "法则没有明确反制", "反制字段为空。", "加入可执行的克制、打断或免疫条件。");
    if (includesAny(fields.definition, ["无限", "无条件", "绝对成功", "无法反制"]) || includesAny(fields.surfaceAbility, ["无限", "无条件", "绝对成功", "无法反制"])) {
      add("阻断错误", "rule_unbounded", "法则效果近似无限或无条件", `${textValue(fields.definition)} ${textValue(fields.surfaceAbility)}`.trim(), "收紧效果范围并与条件、代价逐项绑定。");
    }
    const rules = Array.isArray(canon.rules) ? canon.rules as JsonMap[] : [];
    const sameName = rules.find((item) => textValue(item.name) === textValue(fields.name) && textValue(item.definition) && textValue(item.definition) !== textValue(fields.definition));
    if (sameName) add("阻断错误", "rule_definition_conflict", "同名法则存在互相矛盾的定义", `既有：“${textValue(sameName.definition)}”；候选：“${textValue(fields.definition)}”。`, "合并为同一底层定义，或明确两者并非同一法则。");
    if (includesAny(fields.stage, ["前期", "低级", "入门"]) && includesAny(fields.surfaceAbility, ["现实", "因果", "时间", "存在"])) add("高风险", "rule_low_user_high_effect", "低阶段使用者掌握上位效果", `${textValue(fields.stage)}：${textValue(fields.surfaceAbility)}`, "补足逐级推导、认知门槛和阶段限制。");
    if (textValue(fields.worldHistoryImpact) && !textValue(fields.timelineAnchor)) add("高风险", "rule_history_untracked", "法则足以影响历史但没有时间锚点", textValue(fields.worldHistoryImpact), "补充发现、封锁、失传或组织垄断的时间线解释。");
    if (textValue(fields.socialUse) && !textValue(fields.socialChange)) add("中风险", "rule_social_feedback_missing", "法则影响生产但社会设定没有反馈", textValue(fields.socialUse), "补充职业、制度、监管、成本或垄断影响。");
    if (includesAny(fields.derivationPath, ["循环", "自我复制", "无限叠加"])) add("阻断错误", "rule_infinite_loop", "组合推导可能形成无限循环", textValue(fields.derivationPath), "加入衰减、上限、不可自指或外部资源约束。");
    if (textValue(fields.cost) && includesAny(fields.surfaceAbility, ["消除代价", "恢复全部消耗", "返还消耗"])) add("阻断错误", "rule_self_bypass_cost", "能力可能完全绕过自身代价", `${textValue(fields.surfaceAbility)}；代价：${textValue(fields.cost)}`, "规定代价不可由同一法则或同源能力消除。");
  }
  if (type === "character") {
    if (!textValue(fields.personalityOrigin)) add("高风险", "character_no_origin", "人格没有形成来源", "人格来源为空。", "用具体经历、关系或长期环境解释人格。");
    if (!textValue(fields.longGoal) || includesAny(fields.longGoal, ["帮助主角", "追随主角", "服务主角"])) add("高风险", "character_protagonist_only", "人物缺少独立目标", textValue(fields.longGoal) || "长期目标为空。", "补充主角不在场时仍会推进的目标。");
    const birthYear = extractYear(fields.birthDate);
    const timelineYears = (Array.isArray(canon.timeline) ? canon.timeline as JsonMap[] : [])
      .map((item) => extractYear(item.start_time)).filter((year): year is number => year !== null);
    const storyYear = timelineYears.length ? Math.max(...timelineYears) : 2026;
    const age = Number(textValue(fields.age).replace(/\D/g, ""));
    if (birthYear && age && Math.abs(storyYear - birthYear - age) > 1) add("阻断错误", "character_age_conflict", "年龄与出生时间冲突", `${birthYear} 年出生、年龄 ${age}、故事年份约 ${storyYear}。`, "统一出生年或年龄。");
    const joinYear = extractYear(fields.joinDate);
    const organizationId = textValue(fields.organizationIds).split(",")[0];
    const organizations = Array.isArray(canon.organizations) ? canon.organizations as JsonMap[] : [];
    const organization = organizations.find((item) => String(item.id) === organizationId);
    const foundedYear = extractYear(organization?.founded_at);
    if (joinYear && foundedYear && joinYear < foundedYear) add("阻断错误", "character_join_before_founded", "人物加入组织早于组织建立", `加入时间 ${joinYear}，组织建立时间 ${foundedYear}。`, "调整加入或建立时间。");
    if (includesAny(fields.knowledgeBoundary, ["作者真相", "全知", "所有秘密"]) && !textValue(fields.growthHistory)) add("阻断错误", "character_secret_without_source", "人物掌握秘密但没有信息来源", textValue(fields.knowledgeBoundary), "补充亲眼所见、听闻、推测或被欺骗的来源与时间。");
    const characters = Array.isArray(canon.characters) ? canon.characters as JsonMap[] : [];
    const sameVoice = characters.find((item) => textValue(item.speech_style) && similarityScore({ speech: fields.speechStyle }, { speech: item.speech_style }) >= 80);
    if (sameVoice) add("中风险", "character_voice_duplicate", "人物口吻与已有角色高度相似", `与“${textValue(sameVoice.name)}”的口吻接近。`, "调整句长、措辞、信息组织和对不同身份的态度。");
    if (textValue(fields.disadvantage) && !includesAny(fields.growthHistory, ["失败", "代价", "失去", "破裂", "后果"])) add("中风险", "character_flaw_no_consequence", "人物缺点尚未带来真实后果", textValue(fields.disadvantage), "在生平或未来剧情中安排可追溯后果。");
  }
  if (type === "organization") {
    if (!textValue(fields.resourceSource) || !textValue(fields.economy)) add("阻断错误", "organization_no_economy", "组织资源没有可追溯来源", `资源来源：“${textValue(fields.resourceSource) || "空"}”；经济：“${textValue(fields.economy) || "空"}”。`, "补充收入、支出、获得方式和损耗。");
    if (includesAny(fields.resourceSource, ["无限", "取之不尽", "凭空"]) || includesAny(fields.resourceLimits, ["无限", "没有上限"])) add("阻断错误", "organization_infinite_resources", "组织资源近似无限", `${textValue(fields.resourceSource)} ${textValue(fields.resourceLimits)}`.trim(), "设定数量、补充周期、运输和政治成本。");
    if (!textValue(fields.internalFactions) || !/[、,，；;]/.test(textValue(fields.internalFactions))) add("高风险", "organization_no_factions", "组织缺少可运作的内部派系", textValue(fields.internalFactions) || "内部派系为空。", "至少给出两个立场及其真实利益冲突。");
    if (!textValue(fields.longGoal) && (!textValue(fields.goal) || includesAny(fields.goal, ["帮助主角", "寻找主角", "追随主角"]))) add("高风险", "organization_protagonist_only", "组织只围绕主角运转", `${textValue(fields.goal)} ${textValue(fields.longGoal)}`.trim(), "补充独立长期利益和主角缺席时的行动。");
    const foundedYear = extractYear(fields.foundedAt);
    const actionYear = extractYear(fields.timelineAnchor);
    if (foundedYear && actionYear && actionYear < foundedYear) add("阻断错误", "organization_action_before_founded", "组织在建立前已经行动", `建立于 ${foundedYear}，候选事件时间为 ${actionYear}。`, "调整建立时间或把早期行动归属前身组织。");
    if (includesAny(fields.internalFactions, ["完全一致", "没有分歧", "全员同意"])) add("高风险", "organization_uniform_members", "组织成员立场完全一致", textValue(fields.internalFactions), "按职位、地域、代际或利益划分至少两个立场。");
    if (includesAny(fields.memberScale, ["小型", "十人", "数人"]) && includesAny(fields.controlledLocations, ["全国", "世界", "多个国家", "全球"])) add("高风险", "organization_scale_mismatch", "组织规模与控制范围不匹配", `${textValue(fields.memberScale)}；${textValue(fields.controlledLocations)}`, "缩小控制范围，或补充代理网络、技术与维护成本。");
    if (textValue(fields.goal) && textValue(fields.shortPlan) && similarityScore({ goal: fields.goal }, { plan: fields.shortPlan }) < 15) add("中风险", "organization_goal_action_gap", "组织目标与当前行动缺少可解释联系", `目标：${textValue(fields.goal)}；计划：${textValue(fields.shortPlan)}`, "补充中间目标、内部争议或伪装目的。");
  }
  const existing = Array.isArray(canon[`${type === "rule" ? "rules" : type === "character" ? "characters" : "organizations"}`])
    ? canon[`${type === "rule" ? "rules" : type === "character" ? "characters" : "organizations"}`] as JsonMap[]
    : [];
  let closest: { name: string; score: number } | null = null;
  for (const item of existing) {
    const score = similarityScore(fields, item);
    if (!closest || score > closest.score) closest = { name: textValue(item.name) || textValue(item.id), score };
  }
  if (closest && closest.score >= 65) add("高风险", "entity_similarity", `候选与“${closest.name}”过于相似`, `词义特征相似度 ${closest.score}%。`, "调整核心目标、机制、人格来源或资源结构，而不只是改名。");
  const score = Math.max(0, 100 - issues.reduce((total, issue) => total + (issue.severity === "阻断错误" ? 25 : issue.severity === "高风险" ? 12 : 5), 0));
  const present = (key: string) => textValue(fields[key]) ? 80 : 25;
  const dimensionScores = type === "rule" ? {
    basicStrength: includesAny(fields.surfaceAbility, ["无限", "绝对", "秒杀"]) ? 10 : 70,
    growthSpeed: present("evolution"), range: present("conditions"), distance: present("conditions"),
    activationSpeed: present("conditions"), precision: present("cognitiveLimit"), concealment: present("intelligenceUse"),
    resourceCost: present("cost"), emotionalCost: includesAny(fields.cost, ["情绪", "感情", "心理"]) ? 80 : 45,
    physicalCost: includesAny(fields.cost, ["身体", "受伤", "疲劳", "寿命"]) ? 80 : 45,
    timeCost: includesAny(fields.cost, ["时间", "冷却", "准备"]) ? 80 : 45,
    cognitiveCost: present("cognitiveLimit"), counterDifficulty: present("counters"),
    socialImpact: present("socialChange"), combatImpact: present("combatRole"),
    infiniteLoopSafety: includesAny(fields.definition, ["循环", "无限"]) ? 20 : 80,
    defenseBypassSafety: includesAny(fields.surfaceAbility, ["无视防御", "绕过所有"]) ? 10 : 80,
    instantKillSafety: includesAny(fields.surfaceAbility, ["秒杀", "必死"]) ? 10 : 80,
    ecosystemValue: present("worldHistoryImpact")
  } : type === "character" ? {
    independentGoal: present("longGoal"), personalityOrigin: present("personalityOrigin"),
    voiceDifference: present("speechStyle"), historicalFit: issues.some((item) => /age|join|birth/.test(item.code)) ? 20 : 80,
    knowledgeBoundary: present("knowledgeBoundary"), flawConsequence: present("disadvantage")
  } : {
    independentGoal: present("longGoal"), incomeSource: present("resourceSource"), expenditure: present("economy"),
    resourceLimit: present("resourceLimits"), internalConflict: present("internalFactions"),
    historicalFit: issues.some((item) => item.code.includes("founded")) ? 20 : 80
  };
  return {
    verdict: issues.some((issue) => issue.severity === "阻断错误") ? "不可写回" : issues.some((issue) => issue.severity === "高风险") ? "需确认" : "通过",
    score,
    dimensionScores,
    similarity: closest,
    issues
  };
}
