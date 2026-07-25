import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { getDatabase, nowIso, stableId } from "@/lib/database";
import { entityDefinitions } from "@/lib/entities";
import { runConsistency as runConsistencyEngine } from "@/lib/consistency";

export const dynamic = "force-dynamic";

const exportTables = [
  "projects", "volumes", "chapters", "chapter_versions", "chapter_summaries",
  "world_entries", "characters", "character_states", "character_knowledge",
  "character_relationships", "abilities", "rule_nodes", "rule_relations",
  "locations", "organizations", "items", "timeline_events", "plotlines",
  "foreshadowing", "canon_facts", "secrets", "tags", "entity_links",
  "writing_presets", "prompt_modules", "consistency_issues",
  "pending_extractions", "backup_records", "entity_versions", "world_conflicts",
  "chapter_references", "relationship_history", "timeline_branches",
  "narrative_assertions", "rule_derivations", "ai_candidates",
  "ai_providers", "ai_connections", "ai_models", "ai_task_profiles", "ai_request_logs",
  "prompt_presets", "prompt_module_versions", "prompt_compilations",
  "prompt_test_cases", "prompt_test_runs", "prompt_test_scores",
  "chapter_context_packages", "canon_changes", "character_timeline_events",
  "organization_positions", "organization_members", "organization_states",
  "organization_resources", "organization_relationships", "organization_timeline_events",
  "world_timelines", "timeline_dependencies", "timeline_participants",
  "location_connections", "travel_rules", "ability_usages", "item_states",
  "pending_world_simulations", "consistency_exceptions",
  "generator_sessions", "generator_drafts", "generator_locked_fields",
  "generator_candidates", "generator_candidate_fields", "generator_comparisons",
  "generator_approvals", "generator_writebacks", "generator_templates",
  "rule_generation_profiles", "character_generation_profiles", "organization_generation_profiles",
  "external_review_packages", "external_review_reports", "external_review_suggestions",
  "external_review_tasks", "entity_similarity_reports", "balance_analyses",
  "canon_impact_analyses", "idea_inbox_entries", "idea_source_attachments",
  "idea_analyses", "idea_extracted_items", "idea_clarifications", "idea_candidates",
  "idea_candidate_fields", "idea_destination_suggestions", "idea_write_batches",
  "idea_write_operations", "idea_processing_logs", "idea_revisions", "idea_tags"
] as const;

type ExportPayload = {
  format: "law-study-backup";
  version: 1 | 2 | 3;
  exportedAt: string;
  tables: Record<string, Record<string, unknown>[]>;
};

function exportData(includeBackups = false, includeAILogs = false): ExportPayload {
  const db = getDatabase();
  const tables: ExportPayload["tables"] = {};
  for (const table of exportTables) {
    if (table === "backup_records" && !includeBackups) continue;
    if (table === "ai_request_logs" && !includeAILogs) continue;
    tables[table] = db.prepare(`SELECT * FROM "${table}"`).all() as Record<string, unknown>[];
  }
  return { format: "law-study-backup", version: 3, exportedAt: nowIso(), tables };
}

function importData(payload: ExportPayload) {
  if (payload?.format !== "law-study-backup" || ![1, 2, 3].includes(payload.version) || !payload.tables) {
    throw new Error("备份格式不受支持");
  }
  const db = getDatabase();
  const restore = db.transaction(() => {
    for (const table of [...exportTables].reverse()) {
      if (table === "backup_records") continue;
      if (!Array.isArray(payload.tables[table])) continue;
      db.prepare(`DELETE FROM "${table}"`).run();
    }
    for (const table of exportTables) {
      if (table === "backup_records") continue;
      const rows = payload.tables[table] ?? [];
      for (const row of rows) {
        const keys = Object.keys(row);
        if (!keys.length) continue;
        db.prepare(`INSERT INTO "${table}" (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(row);
      }
    }
  });
  restore();
}

function validateImport(payload: ExportPayload) {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (payload?.format !== "law-study-backup") errors.push("文件标识不是 law-study-backup");
  if (![1, 2, 3].includes(payload?.version)) errors.push("备份版本不受支持");
  if (!payload?.tables || typeof payload.tables !== "object") errors.push("缺少 tables 数据");
  for (const required of ["projects", "chapters", "characters", "world_entries"]) {
    if (!Array.isArray(payload?.tables?.[required])) errors.push(`缺少核心表：${required}`);
  }
  const ids = new Map<string, string>();
  for (const [table, rows] of Object.entries(payload?.tables || {})) {
    for (const row of rows) {
      const id = String(row.id || "");
      if (!id) errors.push(`${table} 中存在缺少 ID 的记录`);
      const key = `${table}:${id}`;
      if (ids.has(key)) errors.push(`${table} 中存在重复 ID：${id}`);
      ids.set(key, table);
    }
  }
  if (payload?.version === 1) warnings.push("这是旧版备份；导入后会自动补齐新版字段和默认值。");
  return {
    valid: errors.length === 0,
    errors,
    warnings,
    tableCount: Object.keys(payload?.tables || {}).length,
    recordCount: Object.values(payload?.tables || {}).reduce((sum, rows) => sum + rows.length, 0),
    exportedAt: payload?.exportedAt
  };
}

function createBackup(projectId: string, note: string, backupType: "手动" | "自动" | "导入前") {
  const db = getDatabase();
  const project = db.prepare("SELECT name FROM projects WHERE id = ?").get(projectId) as { name?: string } | undefined;
  const safeProjectName = String(project?.name || "本地小说项目").replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_");
  const payload = exportData();
  const directory = path.join(process.cwd(), "data", "backups");
  fs.mkdirSync(directory, { recursive: true });
  const safeType = backupType === "自动" ? "auto" : backupType === "导入前" ? "pre-import" : "manual";
  const fileName = `${safeProjectName}-${safeType}-${new Date().toISOString().replaceAll(":", "-").replace(/\.\d{3}Z$/, "Z")}.json`;
  const filePath = path.join(directory, fileName);
  const content = JSON.stringify(payload, null, 2);
  const checksum = createHash("sha256").update(content).digest("hex");
  fs.writeFileSync(filePath, content, "utf8");
  const row = {
    id: stableId("backup"),
    project_id: projectId,
    file_name: fileName,
    file_path: filePath,
    size: Buffer.byteLength(content),
    note,
    backup_type: backupType,
    checksum,
    validation_status: "有效",
    created_at: nowIso(),
    updated_at: nowIso(),
    deleted_at: null
  };
  const keys = Object.keys(row);
  db.prepare(`INSERT INTO backup_records (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(row);
  if (backupType === "自动") {
    db.prepare("UPDATE projects SET last_auto_backup_at = ?, updated_at = ? WHERE id = ?").run(nowIso(), nowIso(), projectId);
    const retention = Number((db.prepare("SELECT backup_retention FROM projects WHERE id = ?").get(projectId) as { backup_retention?: number } | undefined)?.backup_retention || 10);
    const expired = db.prepare(`
      SELECT * FROM backup_records
      WHERE project_id = ? AND backup_type = '自动' AND deleted_at IS NULL
      ORDER BY created_at DESC LIMIT -1 OFFSET ?
    `).all(projectId, retention) as Array<{ id: string; file_path: string }>;
    for (const old of expired) {
      if (fs.existsSync(old.file_path)) fs.unlinkSync(old.file_path);
      db.prepare("UPDATE backup_records SET deleted_at = ?, updated_at = ? WHERE id = ?").run(nowIso(), nowIso(), old.id);
    }
  }
  return row;
}

function runConsistency(projectId: string) {
  const db = getDatabase();
  const stamp = nowIso();
  db.prepare("UPDATE consistency_issues SET deleted_at = ?, updated_at = ? WHERE project_id = ? AND status = '待处理'").run(stamp, stamp, projectId);
  const issues: Record<string, unknown>[] = [];

  const add = (issue: Record<string, unknown>) => issues.push({
    id: stableId("issue"),
    project_id: projectId,
    status: "待处理",
    created_at: stamp,
    updated_at: stamp,
    deleted_at: null,
    ...issue
  });

  const events = db.prepare("SELECT * FROM timeline_events WHERE project_id = ? AND deleted_at IS NULL").all(projectId) as Array<Record<string, unknown>>;
  for (let index = 0; index < events.length; index += 1) {
    for (let other = index + 1; other < events.length; other += 1) {
      const a = events[index];
      const b = events[other];
      const peopleA = String(a.participant_ids || "").split(",").filter(Boolean);
      const peopleB = String(b.participant_ids || "").split(",").filter(Boolean);
      const overlap = peopleA.find((id) => peopleB.includes(id));
      if (overlap && a.start_time === b.start_time && a.location_id && b.location_id && a.location_id !== b.location_id) {
        add({
          issue_type: "时间线冲突",
          severity: "严重",
          title: "人物在同一时间出现于两个地点",
          description: `${a.name} 与 ${b.name} 的时间相同，但地点不同。`,
          chapter_id: a.source_chapter_id,
          entity_type: "timeline",
          entity_id: a.id,
          suggestion: "调整其中一个事件的时间或参与人物。"
        });
      }
    }
  }

  const duplicates = db.prepare(`
    SELECT name, COUNT(*) AS count FROM characters
    WHERE project_id = ? AND deleted_at IS NULL GROUP BY name HAVING COUNT(*) > 1
  `).all(projectId) as Array<{ name: string; count: number }>;
  for (const duplicate of duplicates) add({
    issue_type: "人物身份冲突",
    severity: "警告",
    title: `人物姓名“${duplicate.name}”重复`,
    description: `同名人物共 ${duplicate.count} 条，可能是重复档案或需要补充身份区分。`,
    chapter_id: null,
    entity_type: "characters",
    entity_id: null,
    suggestion: "合并重复档案，或补充别名与身份说明。"
  });

  const knowledgeBoundaryChapters = db.prepare(`
    SELECT c.id, c.title, c.outline, c.pov_character_id, ch.name AS pov_name
    FROM chapters c LEFT JOIN characters ch ON ch.id = c.pov_character_id
    WHERE c.project_id = ? AND c.deleted_at IS NULL AND c.outline LIKE '%声音%'
  `).all(projectId) as Array<{ id: string; title: string; outline: string; pov_character_id: string; pov_name: string }>;
  for (const chapter of knowledgeBoundaryChapters) {
    const knowsInformation = db.prepare(`
      SELECT COUNT(*) AS count FROM character_knowledge
      WHERE character_id = ? AND deleted_at IS NULL AND content LIKE '%信息%'
    `).get(chapter.pov_character_id) as { count: number };
    if (!knowsInformation.count) add({
      issue_type: "人物知识越界",
      severity: "警告",
      title: `${chapter.pov_name || "视角人物"}可能沿声音链推演过深`,
      description: `“${chapter.title}”计划建立声音法则链，但当前知识记录尚未支持视角人物直接抵达信息层。`,
      chapter_id: chapter.id,
      entity_type: "rules",
      entity_id: "rule_sound",
      suggestion: "在正文中补充一次可观察证据，或把更深推演留给具备相应知识的人物。"
    });
  }

  const currentOrder = (db.prepare(`
    SELECT c.sort_order FROM projects p LEFT JOIN chapters c ON c.id = p.current_chapter_id
    WHERE p.id = ?
  `).get(projectId) as { sort_order?: number } | undefined)?.sort_order ?? 0;
  const stale = db.prepare(`
    SELECT * FROM foreshadowing WHERE project_id = ? AND deleted_at IS NULL
      AND status NOT IN ('已回收','废弃') AND (? - last_mention_chapter) >= 8
  `).all(projectId, currentOrder) as Array<Record<string, unknown>>;
  for (const item of stale) add({
    issue_type: "伏笔遗漏",
    severity: "提醒",
    title: `伏笔“${item.name}”已较久未提及`,
    description: `最后提及在第 ${item.last_mention_chapter} 章，当前写到第 ${currentOrder} 章。`,
    chapter_id: item.planned_payoff_chapter_id,
    entity_type: "foreshadowing",
    entity_id: item.id,
    suggestion: "考虑在近期章节轻量强化，或更新计划回收章节。"
  });

  const deadCharacters = db.prepare("SELECT id, name FROM characters WHERE project_id = ? AND deleted_at IS NULL AND status = '死亡'").all(projectId) as Array<{ id: string; name: string }>;
  for (const character of deadCharacters) {
    const postDeath = db.prepare("SELECT * FROM timeline_events WHERE project_id = ? AND deleted_at IS NULL AND participant_ids LIKE ? ORDER BY start_time DESC LIMIT 1").get(projectId, `%${character.id}%`) as Record<string, unknown> | undefined;
    if (postDeath) add({
      issue_type: "死亡人物出现",
      severity: "警告",
      title: `已死亡人物“${character.name}”仍有活动事件`,
      description: `事件“${postDeath.name}”仍将其列为参与者。`,
      chapter_id: postDeath.source_chapter_id,
      entity_type: "timeline",
      entity_id: postDeath.id,
      suggestion: "确认这是回忆、尸体、复活或数据错误，并标记合理例外。"
    });
  }

  const brokenItems = db.prepare("SELECT * FROM items WHERE project_id = ? AND deleted_at IS NULL AND status = '销毁'").all(projectId) as Array<Record<string, unknown>>;
  for (const item of brokenItems) {
    const used = db.prepare("SELECT id,title FROM chapters WHERE project_id = ? AND deleted_at IS NULL AND content LIKE ? ORDER BY sort_order DESC LIMIT 1").get(projectId, `%${item.name}%`) as Record<string, unknown> | undefined;
    if (used) add({
      issue_type: "物品状态冲突",
      severity: "警告",
      title: `已销毁物品“${item.name}”仍在正文中出现`,
      description: `章节“${used.title}”提到了该物品，请确认时间先后。`,
      chapter_id: used.id,
      entity_type: "items",
      entity_id: item.id,
      suggestion: "确认章节发生在销毁前，或调整物品状态。"
    });
  }

  for (const issue of issues) {
    const keys = Object.keys(issue);
    db.prepare(`INSERT INTO consistency_issues (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(issue);
  }
  return issues;
}

function generateContext(chapterId: string) {
  const db = getDatabase();
  const chapter = db.prepare("SELECT * FROM chapters WHERE id = ? AND deleted_at IS NULL").get(chapterId) as Record<string, unknown> | undefined;
  if (!chapter) throw new Error("章节不存在");
  const relevanceText = [chapter.title, chapter.outline, chapter.summary, chapter.content, chapter.plot_goal, chapter.conflict, chapter.must_happen, chapter.forbidden_reveal].map((value) => String(value || "")).join("\n");
  const references = db.prepare("SELECT * FROM chapter_references WHERE chapter_id = ? AND deleted_at IS NULL").all(chapterId) as Record<string, unknown>[];
  const referenceIds = (type: string) => new Set(references.filter((row) => row.entity_type === type).map((row) => String(row.entity_id)));
  const allCharacters = db.prepare(`
    SELECT c.*, s.current_time, s.location_id AS current_location_id, s.physical_state, s.injuries, s.emotion,
      s.current_goal, s.task, s.ability_state, s.misunderstandings, s.suspicions, s.promises, s.debts
    FROM characters c LEFT JOIN character_states s ON s.character_id = c.id AND s.is_snapshot = 0 AND s.deleted_at IS NULL
    WHERE c.project_id = ? AND c.deleted_at IS NULL
  `).all(chapter.project_id) as Record<string, unknown>[];
  const characters = allCharacters.filter((character) =>
    character.id === chapter.pov_character_id ||
    referenceIds("characters").has(String(character.id)) ||
    relevanceText.includes(String(character.name))
  );
  if (!characters.length && allCharacters.length) characters.push(allCharacters[0]);
  const characterIds = new Set(characters.map((row) => String(row.id)));
  const knowledge = (db.prepare("SELECT * FROM character_knowledge WHERE deleted_at IS NULL").all() as Record<string, unknown>[]).filter((row) => characterIds.has(String(row.character_id)));
  const allWorld = db.prepare("SELECT id,name,type,brief,description,keywords,fact_kind,visibility,reader_visibility,known_by,unknown_by,status,is_locked FROM world_entries WHERE project_id = ? AND deleted_at IS NULL AND status != '废弃' ORDER BY is_absolute DESC, updated_at DESC").all(chapter.project_id) as Record<string, unknown>[];
  const world = allWorld.filter((row) =>
    referenceIds("world").has(String(row.id)) ||
    relevanceText.includes(String(row.name)) ||
    String(row.keywords || "").split(",").some((keyword) => keyword && relevanceText.includes(keyword))
  ).slice(0, 12);
  const allRules = db.prepare("SELECT id,name,surface_ability,definition,entry_point,conditions,cost,cognitive_limit,hidden_truth,is_public FROM rule_nodes WHERE project_id = ? AND deleted_at IS NULL").all(chapter.project_id) as Record<string, unknown>[];
  const rules = allRules.filter((row) =>
    referenceIds("rules").has(String(row.id)) ||
    relevanceText.includes(String(row.name)) ||
    (row.entry_point && relevanceText.includes(String(row.entry_point)))
  );
  const allForeshadowing = db.prepare("SELECT id,name,surface,meaning,status,reader_understanding,character_understanding,planted_chapter_id,planned_payoff_chapter_id FROM foreshadowing WHERE project_id = ? AND deleted_at IS NULL AND status NOT IN ('已回收','废弃')").all(chapter.project_id) as Record<string, unknown>[];
  const foreshadowing = allForeshadowing.filter((row) =>
    referenceIds("foreshadowing").has(String(row.id)) ||
    row.planted_chapter_id === chapterId ||
    row.planned_payoff_chapter_id === chapterId ||
    relevanceText.includes(String(row.name)) ||
    relevanceText.includes(String(row.surface || ""))
  );
  const precedingEvents = db.prepare(`
    SELECT id,name,start_time,result,participant_ids,location_id
    FROM timeline_events
    WHERE project_id = ? AND deleted_at IS NULL AND is_abandoned = 0
      AND (source_chapter_id = ? OR participant_ids LIKE ? OR location_id = ?)
    ORDER BY start_time DESC LIMIT 8
  `).all(chapter.project_id, chapterId, `%${chapter.pov_character_id || ""}%`, chapter.location_id || "");
  const location = chapter.location_id ? db.prepare("SELECT id,name,description FROM locations WHERE id = ? AND deleted_at IS NULL").get(chapter.location_id) : null;
  const previous = db.prepare("SELECT title,summary FROM chapters WHERE project_id = ? AND deleted_at IS NULL AND sort_order < ? ORDER BY sort_order DESC LIMIT 3").all(chapter.project_id, chapter.sort_order);
  const modules = db.prepare("SELECT name,content FROM prompt_modules WHERE project_id IN (?, '__system__') AND deleted_at IS NULL AND enabled = 1 ORDER BY sort_order ASC").all(chapter.project_id) as Array<{ name: string; content: string }>;
  const preset = db.prepare("SELECT * FROM writing_presets WHERE project_id IN (?, '__system__') AND deleted_at IS NULL AND is_active = 1 ORDER BY CASE WHEN project_id = ? THEN 0 ELSE 1 END LIMIT 1").get(chapter.project_id, chapter.project_id) as Record<string, unknown> | undefined;

  const characterText = characters.map((character) => {
    const known = knowledge.filter((entry) => entry.character_id === character.id).map((entry) => `- [${entry.source_type}] ${entry.content}（可信度 ${entry.confidence}%）`).join("\n") || "- 暂无显式知识记录";
    return `### ${character.name}
身份：${character.identity}
核心性格：${character.personality}
长期目标：${character.long_goal}
说话方式：${character.speech_style}
OOC 禁止：${character.ooc_forbidden}
最新状态：${character.current_time} / ${character.current_location_id || "地点未定"} / ${character.physical_state} / ${character.emotion}
当前目标：${character.current_goal}
当前误解与怀疑：${character.misunderstandings || "无"}；${character.suspicions || "无"}
知识边界：
${known}`;
  }).join("\n\n");

  const projectName = (db.prepare("SELECT name FROM projects WHERE id = ?").get(chapter.project_id) as { name?: string } | undefined)?.name || "本地小说项目";
  const markdown = `# 《${projectName}》章节写作上下文包

## 当前章节
- 标题：${chapter.title}
- 大纲：${chapter.outline}
- 时间／地点：${chapter.story_time} / ${(location as Record<string, unknown> | null)?.name || chapter.location_id || "未指定"}
- 视角人物：${characters.find((item) => item.id === chapter.pov_character_id)?.name || "未指定"}
- 剧情目标：${chapter.plot_goal}
- 核心冲突：${chapter.conflict}
- 必须发生：${chapter.must_happen}
- 禁止提前揭露：${chapter.forbidden_reveal}

## 前三章摘要
${(previous as Array<Record<string, unknown>>).map((item) => `- ${item.title}：${item.summary || "暂无摘要"}`).join("\n") || "- 当前为首章"}

## 人物档案、最新状态与知识边界
${characterText}

## 前置事件与当前位置
\`\`\`json
${JSON.stringify({ location, precedingEvents }, null, 2)}
\`\`\`

## 相关世界书
\`\`\`json
${JSON.stringify(world, null, 2)}
\`\`\`

## 相关法则与代价
\`\`\`json
${JSON.stringify(rules, null, 2)}
\`\`\`

## 未解决伏笔
\`\`\`json
${JSON.stringify(foreshadowing, null, 2)}
\`\`\`

## 文风与篇幅
- 文风：${preset?.style || "第三人称限知，克制玄幻"}
- 目标字数：${preset?.target_words || 3000}
- 节奏：${preset?.pace || "适中"}

## 已启用写作模块（按顺序执行）
${modules.map((module, index) => `${index + 1}. **${module.name}**：${module.content}`).join("\n")}

## 输出约束
只续写当前章节正文。不得把作者专用真相当作角色已知信息，不得替主角做未经铺垫的核心决定。完成后另列“候选事实、人物状态变化、关系变化、伏笔变化、时间线事件”，这些候选内容必须等待作者确认，不得直接修改正史数据库。`;

  const sections = markdown.split(/\n(?=## )/).map((content, index) => {
    const heading = content.match(/^##\s+(.+)$/m)?.[1] || (index === 0 ? "章节身份" : `区块 ${index + 1}`);
    return {
      id: `context_${index + 1}`,
      title: heading,
      content,
      estimatedTokens: Math.max(1, Math.ceil(content.length / 1.7)),
      required: index === 0 || /当前章节|人物档案|输出约束/.test(heading)
    };
  });
  return {
    markdown,
    estimatedTokens: sections.reduce((sum, section) => sum + section.estimatedTokens, 0),
    sections,
    structured: { chapter, previous, precedingEvents, location, characters, knowledge, world, rules, foreshadowing, preset, modules, references }
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as Record<string, unknown>;
    const action = String(body.action || "");
    const db = getDatabase();
    const fallbackProject = db.prepare("SELECT id FROM projects WHERE deleted_at IS NULL LIMIT 1").get() as { id?: string } | undefined;
    const projectId = String(body.projectId || fallbackProject?.id || "");
    const activeProject = projectId
      ? db.prepare("SELECT name FROM projects WHERE id = ?").get(projectId) as { name?: string } | undefined
      : undefined;
    const safeProjectName = String(activeProject?.name || "本地小说项目").replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_");

    if (action === "consistency") {
      runConsistency(projectId);
      return NextResponse.json({ issues: runConsistencyEngine(db, projectId) });
    }

    if (action === "context") {
      return NextResponse.json(generateContext(String(body.chapterId)));
    }

    if (action === "search") {
      const query = String(body.query || "").trim();
      if (!query) return NextResponse.json({ results: [] });
      const like = `%${query}%`;
      const sources = [
        ["characters", "name", "identity", "characters"],
        ["world_entries", "name", "brief", "world"],
        ["rule_nodes", "name", "definition", "rules"],
        ["chapters", "title", "content", "chapters"],
        ["foreshadowing", "name", "surface", "foreshadowing"],
        ["timeline_events", "name", "process", "timeline"],
        ["items", "name", "description", "items"],
        ["locations", "name", "description", "locations"]
      ];
      const results = sources.flatMap(([table, title, content, entity]) =>
        (db.prepare(`SELECT id, "${title}" AS title, substr("${content}",1,160) AS excerpt FROM "${table}" WHERE deleted_at IS NULL AND ("${title}" LIKE ? OR "${content}" LIKE ?) LIMIT 8`).all(like, like) as Record<string, unknown>[])
          .map((row) => ({ ...row, entity }))
      );
      return NextResponse.json({ results: results.slice(0, 40) });
    }

    if (action === "extract") {
      const chapterId = String(body.chapterId);
      const chapter = db.prepare("SELECT * FROM chapters WHERE id = ?").get(chapterId) as Record<string, unknown> | undefined;
      if (!chapter) throw new Error("章节不存在");
      const candidates = [
        { extraction_type: "章节摘要", title: `${chapter.title}摘要`, content: String(chapter.summary || chapter.outline || "需要人工补充摘要"), target_type: "chapter_summaries" },
        { extraction_type: "新事实", title: `${chapter.title}的明确事件`, content: String(chapter.must_happen || chapter.summary || "需要人工补充事实"), target_type: "canon_facts" },
        { extraction_type: "人物位置变化", title: "视角人物位置变化", content: `章节结束时位置应从正文提取并确认；当前记录为 ${chapter.location_id || "未指定"}。`, target_type: "character_states" },
        { extraction_type: "人物伤势变化", title: "人物伤势变化", content: "对照章节开头状态，确认新增、加重、缓解或痊愈的伤势。", target_type: "character_states" },
        { extraction_type: "持有物变化", title: "人物持有物变化", content: "确认获得、交付、遗失、损坏或销毁的物品。", target_type: "character_states" },
        { extraction_type: "关系变化", title: "人物关系变化", content: "确认信任、亲密、依赖、畏惧或未说出口的感情是否发生变化。", target_type: "relationship_history" },
        { extraction_type: "能力变化", title: "能力与代价变化", content: "确认能力觉醒、阶段变化、封印、解除与代价兑现。", target_type: "abilities" },
        { extraction_type: "新事件", title: "时间线候选事件", content: String(chapter.must_happen || "从正文选择需要进入正史时间线的事件。"), target_type: "timeline_events" },
        { extraction_type: "新秘密", title: "秘密与揭露范围变化", content: `检查“${chapter.forbidden_reveal || "未设置禁止揭露内容"}”是否仍保持隐藏。`, target_type: "secrets" },
        { extraction_type: "伏笔变化", title: "本章伏笔触点", content: `检查“${chapter.forbidden_reveal || "未设置禁止揭露内容"}”是否仍保持隐藏。`, target_type: "foreshadowing" },
        { extraction_type: "未解决任务", title: "章节结束未解决任务", content: String(chapter.conflict || chapter.plot_goal || "确认仍需推进的任务。"), target_type: "plotlines" },
        { extraction_type: "可能冲突", title: "写作后一致性候选", content: "对照人物状态、知识边界、法则代价、时间线和物品状态运行完整检查。", target_type: "consistency_issues" }
      ];
      const inserted = candidates.map((candidate) => {
        const row = {
          id: stableId("pending"),
          project_id: chapter.project_id,
          chapter_id: chapterId,
          ...candidate,
          status: "待确认",
          payload: JSON.stringify({ source: "chapter-extraction", chapterId, candidate }),
          confidence: candidate.extraction_type === "新事实" ? 85 : 70,
          diff_text: `候选新增：${candidate.content}`,
          created_at: nowIso(),
          updated_at: nowIso(),
          deleted_at: null
        };
        const keys = Object.keys(row);
        db.prepare(`INSERT INTO pending_extractions (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(row);
        return row;
      });
      return NextResponse.json({ pending: inserted });
    }

    if (action === "approveExtraction") {
      const id = String(body.id);
      const pending = db.prepare("SELECT * FROM pending_extractions WHERE id = ?").get(id) as Record<string, unknown> | undefined;
      if (!pending) throw new Error("待确认记录不存在");
      if (typeof body.content === "string" && body.content.trim()) pending.content = body.content.trim();
      const approve = db.transaction(() => {
        if (pending.target_type === "canon_facts" || pending.extraction_type === "新事实") {
          const fact = {
            id: stableId("fact"),
            project_id: pending.project_id,
            subject_type: "chapter",
            subject_id: pending.chapter_id,
            predicate: pending.title,
            value: pending.content,
            source_chapter_id: pending.chapter_id,
            certainty: "已确认",
            created_at: nowIso(),
            updated_at: nowIso(),
            deleted_at: null
          };
          const keys = Object.keys(fact);
          db.prepare(`INSERT INTO canon_facts (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(fact);
        } else if (pending.target_type === "chapter_summaries") {
          const summary = {
            id: stableId("summary"),
            chapter_id: pending.chapter_id,
            summary: pending.content,
            facts: "",
            created_at: nowIso(),
            updated_at: nowIso(),
            deleted_at: null
          };
          const keys = Object.keys(summary);
          db.prepare(`INSERT INTO chapter_summaries (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(summary);
          db.prepare("UPDATE chapters SET summary = ?, updated_at = ? WHERE id = ?").run(pending.content, nowIso(), pending.chapter_id);
        } else {
          const chapter = db.prepare("SELECT * FROM chapters WHERE id = ?").get(pending.chapter_id) as Record<string, unknown> | undefined;
          const assertion = {
            id: stableId("assertion"),
            project_id: pending.project_id,
            chapter_id: pending.chapter_id,
            chapter_order: Number(chapter?.sort_order || 0),
            subject_type: String(pending.target_type || "chapter"),
            subject_id: String(chapter?.pov_character_id || pending.chapter_id || pending.id),
            assertion_type: String(pending.extraction_type),
            value: String(pending.content),
            related_id: null,
            occurred_at: String(chapter?.story_time || ""),
            location_id: chapter?.location_id || null,
            evidence_quote: String(pending.content),
            status: "已确认",
            created_at: nowIso(),
            updated_at: nowIso(),
            deleted_at: null
          };
          const keys = Object.keys(assertion);
          db.prepare(`INSERT INTO narrative_assertions (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(assertion);
        }
        db.prepare("UPDATE pending_extractions SET content = ?, status = '已确认', updated_at = ? WHERE id = ?").run(pending.content, nowIso(), id);
      });
      approve();
      return NextResponse.json({ ok: true });
    }

    if (action === "rejectExtraction") {
      db.prepare("UPDATE pending_extractions SET status = '已拒绝', updated_at = ? WHERE id = ?").run(nowIso(), String(body.id));
      return NextResponse.json({ ok: true });
    }

    if (action === "resolveIssue") {
      db.prepare("UPDATE consistency_issues SET status = ?, exception_reason = ?, updated_at = ? WHERE id = ?")
        .run(String(body.status || "已忽略"), String(body.reason || ""), nowIso(), String(body.id));
      return NextResponse.json({ ok: true });
    }

    if (action === "createCanonExplanation") {
      const issueRow = db.prepare("SELECT * FROM consistency_issues WHERE id = ? AND deleted_at IS NULL").get(String(body.id)) as Record<string, unknown> | undefined;
      if (!issueRow) throw new Error("一致性问题不存在");
      const explanation = String(body.explanation || "").trim();
      if (!explanation) throw new Error("请填写正史解释");
      const fact = {
        id: stableId("fact"),
        project_id: issueRow.project_id,
        subject_type: issueRow.entity_type || "consistency_issue",
        subject_id: issueRow.entity_id || issueRow.id,
        predicate: `解释：${issueRow.title}`,
        value: explanation,
        source_chapter_id: issueRow.chapter_id,
        certainty: "正史",
        created_at: nowIso(),
        updated_at: nowIso(),
        deleted_at: null
      };
      const keys = Object.keys(fact);
      const save = db.transaction(() => {
        db.prepare(`INSERT INTO canon_facts (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(fact);
        db.prepare("UPDATE consistency_issues SET status = '已解释', exception_reason = ?, updated_at = ? WHERE id = ?").run(explanation, nowIso(), issueRow.id);
      });
      save();
      return NextResponse.json({ ok: true, fact });
    }

    if (action === "reorderModules") {
      const ids = body.ids as string[];
      const update = db.prepare("UPDATE prompt_modules SET sort_order = ?, updated_at = ? WHERE id = ?");
      const reorder = db.transaction(() => ids.forEach((id, index) => update.run(index + 1, nowIso(), id)));
      reorder();
      return NextResponse.json({ ok: true });
    }

    if (action === "updateCharacterState") {
      const characterId = String(body.characterId);
      const values = body.values as Record<string, unknown>;
      const allowed = [
        "current_time", "location_id", "physical_state", "injuries", "emotion", "clothing",
        "possessions", "current_goal", "task", "ability_state", "misunderstandings",
        "suspicions", "promises", "debts", "hidden_action"
      ];
      const clean = Object.fromEntries(Object.entries(values || {}).filter(([key]) => allowed.includes(key)));
      const stateId = body.stateId ? String(body.stateId) : stableId("state");
      if (body.stateId) {
        const keys = Object.keys(clean);
        db.prepare(`UPDATE character_states SET ${keys.map((key) => `"${key}" = @${key}`).join(",")}, updated_at = @updated_at WHERE id = @id`)
          .run({ ...clean, updated_at: nowIso(), id: stateId });
      } else {
        const row = {
          id: stateId,
          character_id: characterId,
          chapter_id: null,
          ...clean,
          is_snapshot: 0,
          created_at: nowIso(),
          updated_at: nowIso(),
          deleted_at: null
        };
        const keys = Object.keys(row);
        db.prepare(`INSERT INTO character_states (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(row);
      }
      return NextResponse.json({ ok: true, id: stateId });
    }

    if (action === "addKnowledge") {
      const row = {
        id: stableId("knowledge"),
        character_id: String(body.characterId),
        fact_id: null,
        content: String(body.content || ""),
        source_type: String(body.sourceType || "亲眼所见"),
        confidence: Number(body.confidence || 100),
        learned_chapter_id: body.chapterId ? String(body.chapterId) : null,
        is_false: body.isFalse ? 1 : 0,
        knowledge_type: String(body.knowledgeType || (body.isFalse ? "错误认知" : "已确认事实")),
        forgotten_at_chapter_id: body.forgottenAtChapterId ? String(body.forgottenAtChapterId) : null,
        deception_source_id: body.deceptionSourceId ? String(body.deceptionSourceId) : null,
        created_at: nowIso(),
        updated_at: nowIso(),
        deleted_at: null
      };
      const keys = Object.keys(row);
      db.prepare(`INSERT INTO character_knowledge (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(row);
      return NextResponse.json(row, { status: 201 });
    }

    if (action === "newChapter") {
      const latest = db.prepare("SELECT * FROM chapters WHERE project_id = ? AND deleted_at IS NULL ORDER BY sort_order DESC LIMIT 1").get(projectId) as Record<string, unknown>;
      const id = stableId("chapter");
      const order = Number(latest?.sort_order || 0) + 1;
      const stamp = nowIso();
      const create = db.transaction(() => {
        let volumeId = String(latest?.volume_id || "");
        if (!volumeId) {
          const existingVolume = db.prepare("SELECT id FROM volumes WHERE project_id = ? AND deleted_at IS NULL ORDER BY sort_order LIMIT 1").get(projectId) as { id: string } | undefined;
          volumeId = existingVolume?.id || stableId("volume");
          if (!existingVolume) {
            db.prepare("INSERT INTO volumes (id,project_id,title,summary,sort_order,status,created_at,updated_at,deleted_at) VALUES (?,?,?,?,?,?,?,?,NULL)")
              .run(volumeId, projectId, "未命名卷", "", 1, "规划", stamp, stamp);
          }
        }
        db.prepare(`
          INSERT INTO chapters (
            id,project_id,volume_id,title,content,outline,summary,pov_character_id,story_time,location_id,
            plot_goal,conflict,must_happen,forbidden_reveal,status,sort_order,word_count,created_at,updated_at,deleted_at
          ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL)
        `).run(id, projectId, volumeId, `第${order}章 未命名`, "", "", "", null, "", null, "", "", "", "", "草稿", order, 0, stamp, stamp);
        db.prepare("UPDATE projects SET current_volume_id = COALESCE(current_volume_id, ?), current_chapter_id = ?, updated_at = ? WHERE id = ?")
          .run(volumeId, id, stamp, projectId);
      });
      create();
      return NextResponse.json(db.prepare("SELECT * FROM chapters WHERE id = ?").get(id), { status: 201 });
    }

    if (action === "restoreEntity") {
      const entity = String(body.entity);
      const def = entityDefinitions[entity];
      if (!def) throw new Error("未知实体类型");
      const id = String(body.id);
      const restore = db.transaction(() => {
        db.prepare(`UPDATE "${def.table}" SET deleted_at = NULL, updated_at = ? WHERE id = ?`).run(nowIso(), id);
        db.prepare(`
          UPDATE entity_links SET deleted_at = NULL, updated_at = ?
          WHERE (from_type = ? AND from_id = ?) OR (to_type = ? AND to_id = ?)
        `).run(nowIso(), entity, id, entity, id);
        db.prepare("UPDATE chapter_references SET deleted_at = NULL, updated_at = ? WHERE entity_type = ? AND entity_id = ?")
          .run(nowIso(), entity, id);
      });
      restore();
      return NextResponse.json({ ok: true });
    }

    if (action === "canonImpact") {
      const entityType = String(body.entityType || "world");
      const entityId = String(body.entityId || "");
      const references = db.prepare(`
        SELECT cr.*, c.title AS chapter_title
        FROM chapter_references cr JOIN chapters c ON c.id = cr.chapter_id
        WHERE cr.entity_type = ? AND cr.entity_id = ? AND cr.deleted_at IS NULL
        ORDER BY c.sort_order
      `).all(entityType, entityId);
      const links = db.prepare(`
        SELECT * FROM entity_links
        WHERE deleted_at IS NULL AND ((from_type = ? AND from_id = ?) OR (to_type = ? AND to_id = ?))
      `).all(entityType, entityId, entityType, entityId);
      const timeline = db.prepare("SELECT id,name,source_chapter_id FROM timeline_events WHERE deleted_at IS NULL AND (cause LIKE ? OR process LIKE ? OR result LIKE ?)").all(`%${entityId}%`, `%${entityId}%`, `%${entityId}%`);
      return NextResponse.json({
        references,
        links,
        timeline,
        counts: {
          chapters: (references as unknown[]).length,
          linkedEntities: (links as unknown[]).length,
          timelineEvents: (timeline as unknown[]).length
        }
      });
    }

    if (action === "linkReference") {
      const chapterId = String(body.chapterId || "");
      const entityType = String(body.entityType || "");
      const entityId = String(body.entityId || "");
      const snippet = String(body.snippet || "").trim();
      if (!chapterId || !entityType || !entityId || !snippet) throw new Error("关联章节、实体和正文片段不能为空");
      const row = {
        id: stableId("reference"),
        project_id: projectId,
        chapter_id: chapterId,
        entity_type: entityType,
        entity_id: entityId,
        snippet,
        start_offset: Number(body.startOffset || 0),
        end_offset: Number(body.endOffset || 0),
        relation_type: String(body.relationType || "正文引用"),
        created_at: nowIso(),
        updated_at: nowIso(),
        deleted_at: null
      };
      const keys = Object.keys(row);
      db.prepare(`INSERT INTO chapter_references (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(row);
      return NextResponse.json(row, { status: 201 });
    }

    if (action === "deriveAbility") {
      const baseRuleId = String(body.baseRuleId || "");
      const targetRuleId = String(body.targetRuleId || "");
      const rules = db.prepare("SELECT * FROM rule_nodes WHERE project_id = ? AND deleted_at IS NULL").all(projectId) as Record<string, unknown>[];
      const relations = db.prepare("SELECT * FROM rule_relations WHERE deleted_at IS NULL").all() as Record<string, unknown>[];
      const adjacency = new Map<string, Array<{ id: string; relation: Record<string, unknown> }>>();
      for (const relation of relations) {
        const from = String(relation.from_rule_id);
        const to = String(relation.to_rule_id);
        adjacency.set(from, [...(adjacency.get(from) || []), { id: to, relation }]);
        adjacency.set(to, [...(adjacency.get(to) || []), { id: from, relation }]);
      }
      const queue: string[][] = [[baseRuleId]];
      const visited = new Set<string>();
      let pathIds: string[] = [];
      while (queue.length) {
        const current = queue.shift()!;
        const last = current[current.length - 1];
        if (last === targetRuleId) {
          pathIds = current;
          break;
        }
        if (visited.has(last) || current.length > 8) continue;
        visited.add(last);
        for (const next of adjacency.get(last) || []) {
          if (!current.includes(next.id)) queue.push([...current, next.id]);
        }
      }
      if (!pathIds.length) throw new Error("当前法则网络中不存在可用推导路径");
      const pathRules = pathIds.map((id) => rules.find((rule) => rule.id === id)).filter(Boolean) as Record<string, unknown>[];
      const hidden = pathRules.some((rule) => !rule.is_public);
      const candidate = {
        id: stableId("derivation"),
        project_id: projectId,
        name: `${pathRules[0]?.name || "基础能力"} → ${pathRules[pathRules.length - 1]?.name || "目标效果"}`,
        base_rule_id: baseRuleId,
        character_id: body.characterId ? String(body.characterId) : null,
        path_rule_ids: pathIds.join(","),
        required_understanding: pathRules.map((rule) => `${rule.name}：${rule.definition}`).join("\n"),
        effect: `沿“${pathRules.map((rule) => rule.name).join(" → ")}”形成候选使用方式。`,
        limitations: pathRules.map((rule) => String(rule.conditions || rule.cognitive_limit || "")).filter(Boolean).join("；"),
        cost: pathRules.map((rule) => String(rule.cost || "")).filter(Boolean).join("；"),
        canon_verdict: hidden ? "包含未公开真相，保存前需确认" : "不违反已公开正史",
        balance_risk: pathIds.length >= 5 ? "高" : pathIds.length >= 3 ? "中" : "低",
        status: "候选",
        created_at: nowIso(),
        updated_at: nowIso(),
        deleted_at: null
      };
      const keys = Object.keys(candidate);
      db.prepare(`INSERT INTO rule_derivations (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(candidate);
      return NextResponse.json({ candidate, path: pathRules });
    }

    if (action === "updateRuleRelation") {
      const id = String(body.id || "");
      const allowedTypes = ["相生", "相克", "同源", "上位", "下位", "组合", "联动", "未确认"];
      const relationType = allowedTypes.includes(String(body.relationType)) ? String(body.relationType) : "联动";
      db.prepare(`
        UPDATE rule_relations
        SET relation_type = ?, description = ?, is_hidden = ?, updated_at = ?
        WHERE id = ? AND deleted_at IS NULL
      `).run(relationType, String(body.description || ""), body.isHidden ? 1 : 0, nowIso(), id);
      return NextResponse.json(db.prepare("SELECT * FROM rule_relations WHERE id = ?").get(id));
    }

    if (action === "confirmDerivation") {
      db.prepare("UPDATE rule_derivations SET status = '已确认', updated_at = ? WHERE id = ?").run(nowIso(), String(body.id));
      return NextResponse.json({ ok: true });
    }

    if (action === "generateCandidate") {
      const chapterId = String(body.chapterId || "");
      const operation = String(body.operation || "续写");
      const chapter = db.prepare("SELECT * FROM chapters WHERE id = ? AND deleted_at IS NULL").get(chapterId) as Record<string, unknown> | undefined;
      if (!chapter) throw new Error("章节不存在");
      const sourceContent = String(chapter.content || "");
      const promptByOperation: Record<string, string> = {
        "续写": `\n\n【候选续写入口】从本章大纲、视角人物当前状态与最后一个可观察动作继续；这里不自动生成项目专属事实，请调用已配置的 AI 写作角色取得真实候选。`,
        "扩写": `\n\n【候选扩写说明】补充环境、动作与人物反应，但不改变既有剧情结论。`,
        "改写": `\n\n【候选改写说明】保留原意，减少解释性句子，用可观察动作承载信息。`,
        "润色": `\n\n【候选润色说明】调整句式与节奏，不新增正史事实。`,
        "对话增强": `\n\n【候选对白说明】依据本章出场人物的口吻档案增强对白，不替角色新增决定。`,
        "动作简化": `\n\n【候选简化说明】删除重复动作，只保留推动关系与信息的动作。`,
        "节奏加快": `\n\n【候选节奏说明】压缩不影响因果、状态或伏笔的过渡。`,
        "节奏放慢": `\n\n【候选节奏说明】放大当前关键动作前后的感官与心理变化。`,
        "增加心理描写": `\n\n【候选心理说明】只使用 POV 人物已知信息描写判断与犹豫。`,
        "减少无效描写": `\n\n【候选清理说明】移除不影响行动、关系或伏笔的重复环境信息。`,
        "检查人物口吻": `\n\n【口吻检查说明】逐一对照本章人物的角色口吻与 OOC 禁区。`,
        "检查角色越权知道信息": `\n\n【知识边界说明】把无法确认的作者真相改为人物可观察到的疑点。`,
        "根据大纲生成候选段落": `\n\n【大纲候选】${String(chapter.outline || chapter.plot_goal || "根据本章目标推进下一段")}`
      };
      const candidateContent = sourceContent + (promptByOperation[operation] || promptByOperation["续写"]);
      const candidate = {
        id: stableId("candidate"),
        project_id: chapter.project_id,
        chapter_id: chapterId,
        operation,
        source_content: sourceContent,
        candidate_content: candidateContent,
        diff_text: `+ ${candidateContent.slice(sourceContent.length).trim()}`,
        status: "候选",
        created_at: nowIso(),
        updated_at: nowIso(),
        deleted_at: null
      };
      const keys = Object.keys(candidate);
      db.prepare(`INSERT INTO ai_candidates (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(candidate);
      return NextResponse.json(candidate);
    }

    if (action === "applyCandidate") {
      const candidate = db.prepare("SELECT * FROM ai_candidates WHERE id = ? AND status = '候选' AND deleted_at IS NULL").get(String(body.id)) as Record<string, unknown> | undefined;
      if (!candidate) throw new Error("候选稿不存在或已处理");
      const chapter = db.prepare("SELECT * FROM chapters WHERE id = ?").get(candidate.chapter_id) as Record<string, unknown>;
      const save = db.transaction(() => {
        db.prepare("INSERT INTO chapter_versions (id,chapter_id,content,note,word_count,created_at,updated_at,deleted_at) VALUES (?,?,?,?,?,?,?,NULL)")
          .run(stableId("version"), chapter.id, chapter.content, `应用候选前：${candidate.operation}`, chapter.word_count, nowIso(), nowIso());
        db.prepare("UPDATE chapters SET content = ?, word_count = ?, updated_at = ? WHERE id = ?")
          .run(candidate.candidate_content, String(candidate.candidate_content).replace(/\s/g, "").length, nowIso(), chapter.id);
        db.prepare("UPDATE ai_candidates SET status = '已应用为新版本', updated_at = ? WHERE id = ?").run(nowIso(), candidate.id);
      });
      save();
      return NextResponse.json({ ok: true });
    }

    if (action === "rejectCandidate") {
      db.prepare("UPDATE ai_candidates SET status = '已拒绝', updated_at = ? WHERE id = ?").run(nowIso(), String(body.id));
      return NextResponse.json({ ok: true });
    }

    if (action === "replaceAll") {
      const find = String(body.find || "");
      const replacement = String(body.replacement || "");
      if (!find) throw new Error("查找内容不能为空");
      const chapters = db.prepare("SELECT id,content FROM chapters WHERE project_id = ? AND deleted_at IS NULL AND content LIKE ?").all(projectId, `%${find}%`) as Array<{ id: string; content: string }>;
      const update = db.transaction(() => {
        for (const chapter of chapters) {
          const next = chapter.content.split(find).join(replacement);
          db.prepare("UPDATE chapters SET content = ?, word_count = ?, updated_at = ? WHERE id = ?").run(next, next.replace(/\s/g, "").length, nowIso(), chapter.id);
        }
      });
      update();
      return NextResponse.json({ ok: true, chapters: chapters.length });
    }

    if (action === "export") {
      return NextResponse.json(exportData(false, Boolean(body.includeAILogs)));
    }

    if (action === "backup") {
      return NextResponse.json(createBackup(projectId, String(body.note || "手动完整备份"), "手动"));
    }

    if (action === "autoBackup") {
      return NextResponse.json(createBackup(projectId, "自动周期备份", "自动"));
    }

    if (action === "updateBackupSettings") {
      const retention = Math.max(3, Math.min(50, Number(body.retention || 10)));
      db.prepare("UPDATE projects SET backup_retention = ?, updated_at = ? WHERE id = ?").run(retention, nowIso(), projectId);
      return NextResponse.json({ ok: true, retention });
    }

    if (action === "previewBackup") {
      const record = db.prepare("SELECT * FROM backup_records WHERE id = ? AND deleted_at IS NULL").get(String(body.id)) as { file_path: string; checksum: string } | undefined;
      if (!record || !fs.existsSync(record.file_path)) throw new Error("备份文件不存在");
      const content = fs.readFileSync(record.file_path, "utf8");
      const checksum = createHash("sha256").update(content).digest("hex");
      const payload = JSON.parse(content) as ExportPayload;
      return NextResponse.json({ ...validateImport(payload), checksumMatches: !record.checksum || record.checksum === checksum });
    }

    if (action === "restoreBackup") {
      const record = db.prepare("SELECT * FROM backup_records WHERE id = ? AND deleted_at IS NULL").get(String(body.id)) as { file_path: string } | undefined;
      if (!record || !fs.existsSync(record.file_path)) throw new Error("备份文件不存在");
      createBackup(projectId, "恢复备份前自动保护", "导入前");
      importData(JSON.parse(fs.readFileSync(record.file_path, "utf8")) as ExportPayload);
      return NextResponse.json({ ok: true });
    }

    if (action === "validateImport") {
      return NextResponse.json(validateImport(body.payload as ExportPayload));
    }

    if (action === "import") {
      const payload = body.payload as ExportPayload;
      const validation = validateImport(payload);
      if (!validation.valid) return NextResponse.json(validation, { status: 422 });
      createBackup(projectId, "导入前自动保护", "导入前");
      importData(payload);
      return NextResponse.json({ ok: true });
    }

    if (action === "exportMarkdown") {
      const scope = String(body.scope || "project");
      let query = "SELECT c.*, v.title AS volume_title FROM chapters c JOIN volumes v ON v.id = c.volume_id WHERE c.project_id = ? AND c.deleted_at IS NULL";
      const params: unknown[] = [projectId];
      if (scope === "chapter") {
        query += " AND c.id = ?";
        params.push(String(body.chapterId || ""));
      } else if (scope === "volume") {
        query += " AND c.volume_id = ?";
        params.push(String(body.volumeId || ""));
      }
      query += " ORDER BY v.sort_order, c.sort_order";
      const rows = db.prepare(query).all(...params) as Record<string, unknown>[];
      const markdown = rows.map((row, index) => `${index === 0 || rows[index - 1]?.volume_title !== row.volume_title ? `# ${row.volume_title}\n\n` : ""}## ${row.title}\n\n${row.content}`).join("\n\n---\n\n");
      return NextResponse.json({ markdown, fileName: scope === "chapter" ? `${rows[0]?.title || "章节"}.md` : scope === "volume" ? `${rows[0]?.volume_title || "分卷"}.md` : `${safeProjectName}-正文.md` });
    }

    if (action === "exportWorld") {
      const world = db.prepare("SELECT * FROM world_entries WHERE project_id = ? AND deleted_at IS NULL ORDER BY type,name").all(projectId) as Record<string, unknown>[];
      const markdown = world.map((row) => `## ${row.name}\n\n- 类型：${row.type}\n- 事实类型：${row.fact_kind}\n- 公开范围：${row.visibility} / ${row.reader_visibility}\n- 状态：${row.status}${row.is_locked ? "（正史锁定）" : ""}\n\n${row.description || row.brief}`).join("\n\n---\n\n");
      return NextResponse.json({ markdown, fileName: `${safeProjectName}-世界书.md` });
    }

    if (action === "exportCharacters") {
      const rows = db.prepare("SELECT * FROM characters WHERE project_id = ? AND deleted_at IS NULL ORDER BY name").all(projectId) as Record<string, unknown>[];
      const markdown = rows.map((row) => `## ${row.name}\n\n- 身份：${row.identity}\n- 性格：${row.personality}\n- 价值观：${row.values_text}\n- 道德边界：${row.moral_boundary}\n- 目标：${row.long_goal}\n- 口吻：${row.speech_style}\n- OOC 禁止：${row.ooc_forbidden}\n\n作者备注：${row.author_note || "无"}`).join("\n\n---\n\n");
      return NextResponse.json({ markdown, fileName: `${safeProjectName}-人物卡.md` });
    }

    if (action === "exportCharacterTimeline") {
      const rows = db.prepare(`
        SELECT e.*, c.name AS character_name, l.name AS location_name, ch.title AS chapter_title
        FROM character_timeline_events e
        JOIN characters c ON c.id = e.character_id
        LEFT JOIN locations l ON l.id = e.location_id
        LEFT JOIN chapters ch ON ch.id = e.chapter_id
        WHERE e.project_id = ? AND e.deleted_at IS NULL
        ORDER BY c.name, e.occurred_at
      `).all(projectId) as Record<string, unknown>[];
      const markdown = rows.map((row) => `## ${row.character_name} · ${row.title}\n\n- 时间：${row.occurred_at}\n- 类型：${row.event_type}\n- 地点：${row.location_name || "未指定"}\n- 来源：${row.chapter_title || "作者设定"}\n- 状态：${row.status}\n\n${row.description || ""}`).join("\n\n---\n\n");
      return NextResponse.json({ markdown, fileName: `${safeProjectName}-人物时间线.md` });
    }

    if (action === "exportWorldTimeline") {
      const rows = db.prepare(`
        SELECT e.*, w.name AS world_timeline_name, l.name AS location_name
        FROM timeline_events e
        LEFT JOIN world_timelines w ON w.id = e.world_timeline_id
        LEFT JOIN locations l ON l.id = e.location_id
        WHERE e.project_id = ? AND e.deleted_at IS NULL
        ORDER BY e.start_time
      `).all(projectId) as Record<string, unknown>[];
      const markdown = rows.map((row) => `## ${row.name}\n\n- 时间线：${row.world_timeline_name || row.timeline_type}\n- 时间：${row.start_time}${row.end_time ? ` → ${row.end_time}` : ""}\n- 地点：${row.location_name || "未指定"}\n- 正史：${row.canon_status || "未指定"}\n\n原因：${row.cause || "—"}\n\n过程：${row.process || "—"}\n\n结果：${row.result || "—"}`).join("\n\n---\n\n");
      return NextResponse.json({ markdown, fileName: `${safeProjectName}-世界时间线.md` });
    }

    if (action === "exportOrganizations") {
      const organizations = db.prepare("SELECT * FROM organizations WHERE project_id = ? AND deleted_at IS NULL ORDER BY name").all(projectId) as Record<string, unknown>[];
      const markdown = organizations.map((row) => {
        const states = db.prepare("SELECT * FROM organization_states WHERE organization_id = ? AND deleted_at IS NULL ORDER BY occurred_at DESC LIMIT 1").get(row.id) as Record<string, unknown> | undefined;
        const resources = db.prepare("SELECT * FROM organization_resources WHERE organization_id = ? AND deleted_at IS NULL ORDER BY strategic_value DESC").all(row.id) as Record<string, unknown>[];
        return `## ${row.name}\n\n- 类型：${row.type}\n- 公开目标：${row.goal}\n- 真实目标：${row.true_goal}\n- 理念：${row.ideology}\n- 总部：${row.headquarters_location_id || "未指定"}\n- 状态：${row.status}\n- 当前计划：${states?.current_plan || row.short_plan || "—"}\n- 当前危机：${states?.current_crisis || row.current_crisis || "—"}\n\n### 资源\n\n${resources.map((resource) => `- ${resource.name}（${resource.resource_type}）：${resource.quantity} / ${resource.status}`).join("\n") || "暂无"}\n\n${row.description || ""}`;
      }).join("\n\n---\n\n");
      return NextResponse.json({ markdown, fileName: `${safeProjectName}-组织档案.md` });
    }

    if (action === "exportOrganizationTimeline") {
      const rows = db.prepare(`
        SELECT e.*, o.name AS organization_name
        FROM organization_timeline_events e
        JOIN organizations o ON o.id = e.organization_id
        WHERE e.project_id = ? AND e.deleted_at IS NULL
        ORDER BY e.occurred_at
      `).all(projectId) as Record<string, unknown>[];
      const markdown = rows.map((row) => `## ${row.organization_name} · ${row.title}\n\n- 时间：${row.occurred_at}\n- 类型：${row.event_type}\n- 状态：${row.status}\n- 资源变化：${row.resource_change || "—"}\n- 关系变化：${row.relationship_change || "—"}\n\n${row.description || ""}`).join("\n\n---\n\n");
      return NextResponse.json({ markdown, fileName: `${safeProjectName}-组织时间线.md` });
    }

    if (action === "exportPromptPresets") {
      const payload = {
        format: "law-study-prompt-presets",
        version: 1,
        exportedAt: nowIso(),
        presets: db.prepare("SELECT * FROM prompt_presets WHERE project_id = ? AND deleted_at IS NULL").all(projectId),
        modules: db.prepare("SELECT * FROM prompt_modules WHERE project_id IN (?, '__system__') AND deleted_at IS NULL").all(projectId),
        versions: db.prepare("SELECT v.* FROM prompt_module_versions v JOIN prompt_modules m ON m.id = v.module_id WHERE m.project_id IN (?, '__system__') AND v.deleted_at IS NULL").all(projectId)
      };
      return NextResponse.json(payload);
    }

    if (action === "exportAIRequestLogs") {
      const rows = db.prepare(`
        SELECT id, project_id, chapter_id, task_type, task_profile_id, provider_id, model_id,
          prompt_version, module_ids, input_tokens, output_tokens, cache_hit_tokens,
          estimated_cost, duration_ms, success, finish_reason, error_code, error_message,
          retry_count, adoption_status, adopted_characters, created_at, updated_at
        FROM ai_request_logs WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC
      `).all(projectId);
      return NextResponse.json({ format: "law-study-ai-logs", version: 1, exportedAt: nowIso(), rows });
    }

    if (action === "generateCleanTemplate") {
      if (body.confirmation !== "GENERATE_CLEAN_TEMPLATE") {
        throw new Error("必须明确确认后才能生成干净发布包");
      }
      const script = path.join(process.cwd(), "scripts", "package-clean.mjs");
      const result = spawnSync(process.execPath, [script], {
        cwd: process.cwd(),
        env: { ...process.env, CONFIRM_CLEAN_RESET: "YES" },
        encoding: "utf8",
        timeout: 10 * 60 * 1000,
        maxBuffer: 2 * 1024 * 1024
      });
      if (result.status !== 0) throw new Error(`生成失败：${result.stderr || result.stdout}`);
      const output = JSON.parse(result.stdout.slice(result.stdout.indexOf("{")));
      return NextResponse.json(output);
    }

    return NextResponse.json({ error: "未知动作" }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "操作失败" }, { status: 400 });
  }
}
