import type BetterSqlite3 from "better-sqlite3";
import { z } from "zod";
import { nowIso, stableId } from "@/lib/database";
import { runConsistency } from "@/lib/consistency";

export const IDEA_PROMPT_VERSION = "idea-hub-v1";

export const ideaModes = ["快速归档", "智能补全", "深度设计", "头脑风暴", "仅检查", "直接导入解析"] as const;

export const ideaEntityTypes = [
  "世界观", "世界本源", "社会制度", "国家", "地区", "地点", "人物", "人物关系", "人物经历",
  "人物秘密", "人物目标", "规则", "能力", "法则关系", "组织", "组织结构", "组织目标", "组织关系",
  "历史事件", "世界时间线事件", "人物时间线事件", "组织时间线事件", "剧情大纲", "分卷大纲",
  "章节大纲", "剧情线", "伏笔", "秘密", "物品", "未确定想法", "作者备注"
] as const;

export type IdeaEntityType = typeof ideaEntityTypes[number];
export type JsonMap = Record<string, unknown>;

const stringList = z.array(z.string()).default([]);

export const ideaItemSchema = z.object({
  temporaryId: z.string().min(1),
  entityType: z.enum(ideaEntityTypes),
  title: z.string().min(1).max(160),
  explicitFacts: stringList,
  lockedFacts: stringList,
  missingFields: stringList,
  assumptions: stringList,
  suggestedDestination: z.string().default(""),
  relatedEntityIds: stringList,
  timelineHints: stringList,
  foreshadowingHints: stringList,
  possibleConflicts: stringList,
  confidence: z.number().min(0).max(100).default(50)
});

export const ideaAnalysisSchema = z.object({
  sourceSummary: z.string().default(""),
  detectedLanguage: z.string().default("zh-CN"),
  items: z.array(ideaItemSchema).min(1).max(100)
});

export const ideaCandidateSchema = z.object({
  candidateId: z.string().default(""),
  sourceItemId: z.string().min(1),
  direction: z.enum(["safe", "dramatic", "ambitious"]),
  generatedFields: z.record(z.unknown()).default({}),
  assumptions: stringList,
  canonReferences: stringList,
  possibleConflicts: stringList,
  timelineImpacts: stringList,
  characterImpacts: stringList,
  organizationImpacts: stringList,
  ruleImpacts: stringList,
  foreshadowingSuggestions: stringList,
  questionsForAuthor: z.array(z.string()).max(3).default([])
});

export const ideaExpansionSchema = z.object({
  candidates: z.array(ideaCandidateSchema).min(1).max(30)
});

const destinations: Record<IdeaEntityType, { label: string; table: string; entityType: string }> = {
  世界观: { label: "世界书 → 世界结构", table: "world_entries", entityType: "world" },
  世界本源: { label: "世界书 → 世界本源", table: "world_entries", entityType: "world" },
  社会制度: { label: "世界书 → 社会制度", table: "world_entries", entityType: "world" },
  国家: { label: "世界书 → 国家", table: "world_entries", entityType: "world" },
  地区: { label: "世界书 → 地区", table: "world_entries", entityType: "world" },
  地点: { label: "地点图谱", table: "locations", entityType: "locations" },
  人物: { label: "人物 → 长期档案", table: "characters", entityType: "characters" },
  人物关系: { label: "人物 → 关系候选", table: "pending_extractions", entityType: "pending" },
  人物经历: { label: "人物 → 生平与个人时间线", table: "characters", entityType: "characters" },
  人物秘密: { label: "人物 → 秘密", table: "characters", entityType: "characters" },
  人物目标: { label: "人物 → 长期目标", table: "characters", entityType: "characters" },
  规则: { label: "法则网络", table: "rule_nodes", entityType: "rules" },
  能力: { label: "法则网络 → 能力", table: "rule_nodes", entityType: "rules" },
  法则关系: { label: "法则网络 → 关系候选", table: "pending_extractions", entityType: "pending" },
  组织: { label: "组织档案", table: "organizations", entityType: "organizations" },
  组织结构: { label: "组织 → 结构", table: "organizations", entityType: "organizations" },
  组织目标: { label: "组织 → 目标", table: "organizations", entityType: "organizations" },
  组织关系: { label: "组织 → 关系候选", table: "pending_extractions", entityType: "pending" },
  历史事件: { label: "世界时间线", table: "timeline_events", entityType: "timeline" },
  世界时间线事件: { label: "世界时间线", table: "timeline_events", entityType: "timeline" },
  人物时间线事件: { label: "人物时间线", table: "timeline_events", entityType: "timeline" },
  组织时间线事件: { label: "组织时间线", table: "timeline_events", entityType: "timeline" },
  剧情大纲: { label: "大纲系统 → 主线", table: "plotlines", entityType: "plotlines" },
  分卷大纲: { label: "大纲系统 → 分卷", table: "plotlines", entityType: "plotlines" },
  章节大纲: { label: "大纲系统 → 章节候选", table: "pending_extractions", entityType: "pending" },
  剧情线: { label: "大纲系统 → 剧情线", table: "plotlines", entityType: "plotlines" },
  伏笔: { label: "伏笔系统", table: "foreshadowing", entityType: "foreshadowing" },
  秘密: { label: "作者秘密 / 伏笔", table: "foreshadowing", entityType: "foreshadowing" },
  物品: { label: "物品与技术", table: "items", entityType: "items" },
  未确定想法: { label: "待确认区", table: "pending_extractions", entityType: "pending" },
  作者备注: { label: "待确认区 → 作者备注", table: "pending_extractions", entityType: "pending" }
};

export function destinationFor(type: IdeaEntityType) {
  return destinations[type];
}

function titleFrom(raw: string, fallback: string) {
  const line = raw.split(/[\r\n。！？；]/).map((item) => item.trim()).find(Boolean) || fallback;
  return line.slice(0, 42);
}

function makeItem(raw: string, type: IdeaEntityType, index: number, confidence = 72) {
  const destination = destinationFor(type);
  return {
    temporaryId: `local-${index + 1}`,
    entityType: type,
    title: titleFrom(raw, type),
    explicitFacts: [raw.trim()],
    lockedFacts: [raw.trim()],
    missingFields: missingFieldsFor(type),
    assumptions: [],
    suggestedDestination: destination.label,
    relatedEntityIds: [],
    timelineHints: [],
    foreshadowingHints: type === "伏笔" || type === "秘密" ? [raw.trim()] : [],
    possibleConflicts: [],
    confidence
  };
}

function missingFieldsFor(type: IdeaEntityType) {
  if (["规则", "能力"].includes(type)) return ["使用条件", "限制", "代价"];
  if (type.startsWith("人物")) return ["身份", "动机", "变化来源"];
  if (type.startsWith("组织")) return ["公开目标", "真实目标", "资源与约束"];
  if (type.includes("时间线") || type === "历史事件") return ["发生时间", "地点", "因果"];
  if (["世界观", "世界本源", "社会制度"].includes(type)) return ["适用范围", "例外", "社会影响"];
  if (type.includes("大纲") || type === "剧情线") return ["目标", "阻碍", "转折"];
  return ["边界", "关联", "影响"];
}

export function localIdeaAnalysis(rawText: string) {
  const raw = rawText.trim();
  if (!raw) throw new Error("创意内容不能为空");
  const detected: IdeaEntityType[] = [];
  const add = (type: IdeaEntityType) => { if (!detected.includes(type)) detected.push(type); };

  if (/世界|定义|本源|位面|宇宙/.test(raw)) add(/本源|底层|由.+构成/.test(raw) ? "世界本源" : "世界观");
  if (/制度|货币|交易|经济|工业化|社会/.test(raw)) add("社会制度");
  if (/国家|王国|帝国/.test(raw)) add("国家");
  if (/地区|大陆|区域/.test(raw)) add("地区");
  if (/地点|城市|村|山|医院|宗门驻地/.test(raw)) add("地点");
  if (/人物|主角|希望|想要|目标|成为|他|她|[一-龥]{2,4}(?:希望|想|决定)/.test(raw)) add(/希望|想要|目标|成为/.test(raw) ? "人物目标" : "人物");
  if (/关系|朋友|敌人|恋人|信任|背叛/.test(raw)) add("人物关系");
  if (/童年|经历|曾经|过去/.test(raw)) add("人物经历");
  if (/人物.+秘密|真实身份/.test(raw)) add("人物秘密");
  if (/法则|规则|能力|血统|力量|术式/.test(raw)) add(/能力|术式/.test(raw) ? "能力" : "规则");
  if (/相生|相克|同源|上位|下位|组合/.test(raw)) add("法则关系");
  if (/组织|宗门|教会|公司|学院|医院|势力/.test(raw)) add("组织");
  if (/组织.+结构|阶级|部门/.test(raw)) add("组织结构");
  if (/组织.+目标|发展方向|经营/.test(raw)) add("组织目标");
  if (/战争|旧时代|新时代|历史|建立|毁灭|革命/.test(raw)) add("历史事件");
  if (/时间线|公元|纪元|年代/.test(raw)) add("世界时间线事件");
  if (/大纲|主线|剧情/.test(raw)) add("剧情大纲");
  if (/伏笔|后续揭晓|表面.+实际|真相|秘密/.test(raw)) add(/秘密/.test(raw) ? "秘密" : "伏笔");
  if (/物品|武器|遗物|道具/.test(raw)) add("物品");
  if (!detected.length) add("未确定想法");

  return ideaAnalysisSchema.parse({
    sourceSummary: titleFrom(raw, "未命名创意"),
    detectedLanguage: /[\u3400-\u9fff]/.test(raw) ? "zh-CN" : "unknown",
    items: detected.slice(0, 12).map((type, index) => makeItem(raw, type, index))
  });
}

export function candidateDirections(count: number) {
  return (count >= 3 ? ["safe", "dramatic", "ambitious"] : ["safe"]) as Array<"safe" | "dramatic" | "ambitious">;
}

export function localCandidates(item: z.infer<typeof ideaItemSchema>, count = 3) {
  const labels = {
    safe: { name: "稳妥方案", suffix: "保留作者明示内容，仅补足最小可用边界。", risk: "低风险：仍需作者确认缺失字段。" },
    dramatic: { name: "戏剧性方案", suffix: "强化冲突双方、代价与可见后果。", risk: "中风险：可能改变后续冲突密度。" },
    ambitious: { name: "高潜力方案", suffix: "扩展为能连接人物、组织、法则与时间线的长期母题。", risk: "高影响：必须先完成正史与时间线预审。" }
  } as const;
  const backbone = item.explicitFacts.join("\n");
  return candidateDirections(count).map((direction) => ({
    candidateId: "",
    sourceItemId: item.temporaryId,
    direction,
    generatedFields: {
      name: item.title,
      title: item.title,
      description: `${backbone}\n\n${labels[direction].suffix}`,
      brief: backbone,
      goal: backbone,
      definition: backbone,
      process: backbone,
      assumptions_note: labels[direction].suffix
    },
    assumptions: [labels[direction].suffix],
    canonReferences: [],
    possibleConflicts: item.possibleConflicts,
    timelineImpacts: item.timelineHints,
    characterImpacts: item.entityType.startsWith("人物") ? [labels[direction].risk] : [],
    organizationImpacts: item.entityType.startsWith("组织") ? [labels[direction].risk] : [],
    ruleImpacts: ["规则", "能力", "法则关系"].includes(item.entityType) ? [labels[direction].risk] : [],
    foreshadowingSuggestions: item.foreshadowingHints,
    questionsForAuthor: item.missingFields.slice(0, 3).map((field) => `${field}由作者明确，还是保留为未定？`)
  }));
}

export function parseJsonColumn<T>(value: unknown, fallback: T): T {
  try {
    return typeof value === "string" ? JSON.parse(value) as T : (value as T) ?? fallback;
  } catch {
    return fallback;
  }
}

export function insertRow(db: BetterSqlite3.Database, table: string, row: JsonMap) {
  const keys = Object.keys(row);
  db.prepare(`INSERT INTO "${table}" (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(row);
}

const knownEntityTables = ["world_entries", "characters", "rule_nodes", "organizations", "timeline_events", "plotlines", "foreshadowing", "locations", "items"];

export function findMissingRelatedIds(db: BetterSqlite3.Database, projectId: string, ids: string[]) {
  return ids.filter((id) => !knownEntityTables.some((table) =>
    Boolean(db.prepare(`SELECT id FROM "${table}" WHERE id = ? AND project_id = ? AND deleted_at IS NULL`).get(id, projectId))
  ));
}

export function buildPreflight(db: BetterSqlite3.Database, projectId: string, entryId: string, candidateIds: string[]) {
  const candidates = candidateIds.map((id) => db.prepare(`
    SELECT c.*, i.entity_type, i.title, i.related_entity_ids, i.possible_conflicts, d.target_table, d.destination_type, d.target_id
    FROM idea_candidates c
    JOIN idea_extracted_items i ON i.id = c.item_id
    LEFT JOIN idea_destination_suggestions d ON d.item_id = i.id AND d.selected = 1 AND d.deleted_at IS NULL
    WHERE c.id = ? AND i.entry_id = ? AND c.deleted_at IS NULL
  `).get(id, entryId) as JsonMap | undefined).filter(Boolean) as JsonMap[];
  if (!candidates.length) throw new Error("没有可预审的候选");
  const issues: JsonMap[] = [];
  const operations: JsonMap[] = [];
  for (const candidate of candidates) {
    const table = String(candidate.target_table || destinationFor(candidate.entity_type as IdeaEntityType).table);
    const fields = parseJsonColumn<JsonMap>(candidate.generated_fields, {});
    const name = String(fields.name || fields.title || candidate.title || "").trim();
    const duplicate = knownEntityTables.includes(table)
      ? db.prepare(`SELECT id, name FROM "${table}" WHERE project_id = ? AND deleted_at IS NULL AND lower(name) = lower(?) LIMIT 1`).get(projectId, name) as JsonMap | undefined
      : undefined;
    if (duplicate) issues.push({ severity: "高风险", type: "重复实体", candidateId: candidate.id, evidence: `${table}.${duplicate.id} 已存在同名记录“${name}”` });
    const related = parseJsonColumn<string[]>(candidate.related_entity_ids, []);
    for (const missing of findMissingRelatedIds(db, projectId, related)) {
      issues.push({ severity: "阻断错误", type: "无效关联", candidateId: candidate.id, evidence: `引用的实体 ID ${missing} 不存在` });
    }
    for (const conflict of parseJsonColumn<string[]>(candidate.possible_conflicts, [])) {
      issues.push({ severity: "中风险", type: "候选冲突", candidateId: candidate.id, evidence: conflict });
    }
    operations.push({ candidateId: candidate.id, operation: candidate.target_id ? "update" : "insert", table, targetId: candidate.target_id || null, title: name });
  }
  const blocking = issues.filter((issue) => issue.severity === "阻断错误").length;
  return {
    entryId,
    operations,
    issues,
    blocking,
    summary: {
      additions: operations.filter((item) => item.operation === "insert").length,
      modifications: operations.filter((item) => item.operation === "update").length,
      relations: Math.max(0, operations.length - 1) * 2,
      timelineEvents: operations.filter((item) => item.table === "timeline_events").length,
      lockedCanonChanges: 0
    }
  };
}

function effectiveFields(db: BetterSqlite3.Database, candidate: JsonMap) {
  const generated = parseJsonColumn<JsonMap>(candidate.generated_fields, {});
  const rows = db.prepare("SELECT * FROM idea_candidate_fields WHERE candidate_id = ? AND deleted_at IS NULL").all(candidate.id) as JsonMap[];
  for (const row of rows) {
    const key = String(row.field_key);
    if (row.deleted_field) delete generated[key];
    else if (row.locked) generated[key] = row.original_value;
    else if (String(row.edited_value || "")) generated[key] = row.edited_value;
    else if (row.decision === "接受") generated[key] = row.candidate_value;
  }
  return generated;
}

function baseAudit(stamp: string) {
  return { created_at: stamp, updated_at: stamp, deleted_at: null };
}

function rowForCandidate(candidate: JsonMap, fields: JsonMap, projectId: string, targetId: string, stamp: string) {
  const table = String(candidate.target_table || destinationFor(candidate.entity_type as IdeaEntityType).table);
  const title = String(fields.name || fields.title || candidate.title || "未命名创意").slice(0, 160);
  const content = String(fields.description || fields.brief || fields.goal || fields.definition || "");
  const audit = baseAudit(stamp);
  if (table === "world_entries") return { table, entityType: "world", row: { id: targetId, project_id: projectId, name: title, type: candidate.entity_type, brief: String(fields.brief || content).slice(0, 500), description: content, status: "候选", fact_kind: "未定设定", source: "创意中枢", ...audit } };
  if (table === "characters") return { table, entityType: "characters", row: { id: targetId, project_id: projectId, name: title, identity: String(fields.identity || ""), personality: String(fields.personality || ""), long_goal: String(fields.long_goal || fields.goal || content), secrets: candidate.entity_type === "人物秘密" ? content : "", growth_history: candidate.entity_type === "人物经历" ? content : "", author_note: `来源：创意中枢\n${content}`, status: "活跃", ...audit } };
  if (table === "rule_nodes") return { table, entityType: "rules", row: { id: targetId, project_id: projectId, name: title, definition: String(fields.definition || content), surface_ability: candidate.entity_type === "能力" ? content : String(fields.surface_ability || ""), conditions: String(fields.conditions || ""), cost: String(fields.cost || ""), hidden_truth: "", ...audit } };
  if (table === "organizations") return { table, entityType: "organizations", row: { id: targetId, project_id: projectId, name: title, type: "势力", goal: String(fields.goal || content), true_goal: String(fields.true_goal || ""), description: content, status: "运作中", ...audit } };
  if (table === "timeline_events") return { table, entityType: "timeline", row: { id: targetId, project_id: projectId, name: title, timeline_type: candidate.entity_type === "历史事件" ? "世界历史" : candidate.entity_type, start_time: String(fields.start_time || "时间未定"), precision: "模糊", process: content, canon_status: "候选", confidence: 60, ...audit } };
  if (table === "plotlines") return { table, entityType: "plotlines", row: { id: targetId, project_id: projectId, name: title, type: candidate.entity_type === "分卷大纲" ? "分卷" : "主线", stage: "铺垫", goal: String(fields.goal || content), ...audit } };
  if (table === "foreshadowing") return { table, entityType: "foreshadowing", row: { id: targetId, project_id: projectId, name: title, surface: String(fields.surface || title), meaning: content, status: "计划", ...audit } };
  if (table === "locations") return { table, entityType: "locations", row: { id: targetId, project_id: projectId, name: title, type: candidate.entity_type, description: content, ...audit } };
  if (table === "items") return { table, entityType: "items", row: { id: targetId, project_id: projectId, name: title, description: content, status: "完好", ...audit } };
  return { table: "pending_extractions", entityType: "pending", row: { id: targetId, project_id: projectId, chapter_id: null, extraction_type: `创意中枢·${candidate.entity_type}`, title, content, target_type: table, status: "待确认", payload: JSON.stringify({ source: "idea-hub", candidateId: candidate.id }), confidence: 70, diff_text: `候选新增：${content.slice(0, 500)}`, ...audit } };
}

export function commitIdeaBatch(db: BetterSqlite3.Database, projectId: string, entryId: string, candidateIds: string[], preflight: JsonMap) {
  if (Number(preflight.blocking || 0) > 0) throw new Error("预审存在阻断错误，不能写入");
  const entry = db.prepare("SELECT * FROM idea_inbox_entries WHERE id = ? AND project_id = ? AND deleted_at IS NULL").get(entryId, projectId) as JsonMap | undefined;
  if (!entry) throw new Error("原始创意不存在");
  const stamp = nowIso();
  const batchId = stableId("idea_batch");
  const created: Array<{ table: string; entityType: string; id: string; candidateId: string }> = [];
  const transaction = db.transaction(() => {
    insertRow(db, "idea_write_batches", {
      id: batchId, project_id: projectId, entry_id: entryId, status: "写入中",
      preflight_report: JSON.stringify(preflight), confirmed_at: stamp, model_id: entry.model_id || "",
      prompt_version: entry.prompt_version || IDEA_PROMPT_VERSION, ai_request_log_id: null, rolled_back_at: null, ...baseAudit(stamp)
    });
    for (const candidateId of candidateIds) {
      const candidate = db.prepare(`
        SELECT c.*, i.entity_type, i.title, i.related_entity_ids, d.target_table, d.destination_type, d.target_id
        FROM idea_candidates c JOIN idea_extracted_items i ON i.id = c.item_id
        LEFT JOIN idea_destination_suggestions d ON d.item_id = i.id AND d.selected = 1 AND d.deleted_at IS NULL
        WHERE c.id = ? AND i.entry_id = ? AND c.deleted_at IS NULL
      `).get(candidateId, entryId) as JsonMap | undefined;
      if (!candidate) throw new Error(`候选 ${candidateId} 不存在`);
      const fields = effectiveFields(db, candidate);
      const targetId = stableId(String(candidate.target_table || "idea_entity").replaceAll("_", ""));
      const mapped = rowForCandidate(candidate, fields, projectId, targetId, stamp);
      insertRow(db, mapped.table, mapped.row);
      insertRow(db, "entity_versions", {
        id: stableId("entityversion"), project_id: projectId, entity_type: mapped.entityType, entity_id: targetId,
        version_number: 1, snapshot: JSON.stringify(mapped.row), change_note: `由创意中枢确认写入；来源 ${entryId}`,
        source_chapter_id: null, ...baseAudit(stamp)
      });
      insertRow(db, "idea_write_operations", {
        id: stableId("idea_op"), batch_id: batchId, candidate_id: candidateId, operation_type: "insert",
        target_table: mapped.table, target_id: targetId, before_json: "{}", after_json: JSON.stringify(mapped.row),
        related_ids: String(candidate.related_entity_ids || "[]"), rolled_back: 0, ...baseAudit(stamp)
      });
      db.prepare("UPDATE idea_candidates SET status = '已写入', selected = 1, updated_at = ? WHERE id = ?").run(stamp, candidateId);
      db.prepare("UPDATE idea_extracted_items SET status = '已写入', updated_at = ? WHERE id = ?").run(stamp, candidate.item_id);
      created.push({ table: mapped.table, entityType: mapped.entityType, id: targetId, candidateId });
    }
    for (let i = 0; i < created.length; i++) {
      for (let j = i + 1; j < created.length; j++) {
        for (const [from, to] of [[created[i], created[j]], [created[j], created[i]]]) {
          insertRow(db, "entity_links", {
            id: stableId("entitylink"), project_id: projectId, from_type: from.entityType, from_id: from.id,
            to_type: to.entityType, to_id: to.id, relation_type: "同源创意", ...baseAudit(stamp)
          });
        }
      }
    }
    const remaining = db.prepare(`
      SELECT COUNT(*) count FROM idea_extracted_items i
      WHERE i.entry_id = ? AND i.deleted_at IS NULL AND i.status NOT IN ('已写入','已拒绝')
    `).get(entryId) as { count: number };
    const status = remaining.count ? "部分写入" : "已写入";
    db.prepare("UPDATE idea_inbox_entries SET status = ?, is_written = ?, updated_at = ? WHERE id = ?").run(status, remaining.count ? 0 : 1, stamp, entryId);
    db.prepare("UPDATE idea_write_batches SET status = '已写入', updated_at = ? WHERE id = ?").run(stamp, batchId);
  });
  transaction();
  const issues = runConsistency(db, projectId);
  return { batchId, created, consistencyIssueCount: issues.length };
}

export function rollbackIdeaBatch(db: BetterSqlite3.Database, projectId: string, batchId: string) {
  const batch = db.prepare("SELECT * FROM idea_write_batches WHERE id = ? AND project_id = ? AND deleted_at IS NULL").get(batchId, projectId) as JsonMap | undefined;
  if (!batch) throw new Error("写入批次不存在");
  if (batch.rolled_back_at) throw new Error("该批次已经回滚");
  const operations = db.prepare("SELECT * FROM idea_write_operations WHERE batch_id = ? AND rolled_back = 0 AND deleted_at IS NULL ORDER BY created_at DESC").all(batchId) as JsonMap[];
  const stamp = nowIso();
  const transaction = db.transaction(() => {
    for (const operation of operations) {
      const table = String(operation.target_table);
      const id = String(operation.target_id);
      if (operation.operation_type === "insert") {
        db.prepare(`UPDATE "${table}" SET deleted_at = ?, updated_at = ? WHERE id = ?`).run(stamp, stamp, id);
      } else {
        const before = parseJsonColumn<JsonMap>(operation.before_json, {});
        const keys = Object.keys(before).filter((key) => key !== "id");
        if (keys.length) db.prepare(`UPDATE "${table}" SET ${keys.map((key) => `"${key}" = @${key}`).join(",")} WHERE id = @id`).run({ ...before, id });
      }
      db.prepare("UPDATE idea_write_operations SET rolled_back = 1, updated_at = ? WHERE id = ?").run(stamp, operation.id);
      db.prepare("UPDATE entity_links SET deleted_at = ?, updated_at = ? WHERE project_id = ? AND (from_id = ? OR to_id = ?)").run(stamp, stamp, projectId, id, id);
      if (operation.candidate_id) {
        db.prepare("UPDATE idea_candidates SET status = '候选', selected = 0, updated_at = ? WHERE id = ?").run(stamp, operation.candidate_id);
        db.prepare("UPDATE idea_extracted_items SET status = '待确认', updated_at = ? WHERE id = (SELECT item_id FROM idea_candidates WHERE id = ?)").run(stamp, operation.candidate_id);
      }
    }
    db.prepare("UPDATE idea_write_batches SET status = '已回滚', rolled_back_at = ?, updated_at = ? WHERE id = ?").run(stamp, stamp, batchId);
    db.prepare("UPDATE idea_inbox_entries SET status = '待确认', is_written = 0, updated_at = ? WHERE id = ?").run(stamp, batch.entry_id);
  });
  transaction();
  runConsistency(db, projectId);
  return { batchId, rolledBackOperations: operations.length };
}
