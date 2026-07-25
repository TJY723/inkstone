import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getDatabase, nowIso, stableId } from "@/lib/database";
import { createZip } from "@/lib/zip";

export const dynamic = "force-dynamic";

type JsonMap = Record<string, unknown>;

function insertRow(table: string, row: JsonMap) {
  const db = getDatabase();
  const value = { ...row, created_at: nowIso(), updated_at: nowIso(), deleted_at: null };
  const keys = Object.keys(value);
  db.prepare(`INSERT INTO "${table}" (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(value);
  return value;
}

function getProjectId(value?: unknown) {
  if (value) return String(value);
  const project = getDatabase().prepare("SELECT id FROM projects WHERE deleted_at IS NULL LIMIT 1").get() as { id: string } | undefined;
  if (!project) throw new Error("没有可用项目");
  return project.id;
}

function safeFileName(value: string) {
  return value.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").replace(/\s+/g, "-").slice(0, 80) || "review-package";
}

function json(value: unknown) {
  return JSON.stringify(value, null, 2);
}

function selectIds(table: string, projectId: string, ids: string[], limit = 40) {
  if (!ids.length) return [];
  const placeholders = ids.slice(0, limit).map(() => "?").join(",");
  return getDatabase().prepare(`SELECT * FROM "${table}" WHERE project_id = ? AND deleted_at IS NULL AND id IN (${placeholders})`).all(projectId, ...ids.slice(0, limit)) as JsonMap[];
}

function selectedOrRelevant(table: string, projectId: string, ids: string[], fields: string[], terms: string[], limit: number) {
  const db = getDatabase();
  if (ids.length) return selectIds(table, projectId, ids, limit);
  const rows = db.prepare(`SELECT * FROM "${table}" WHERE project_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 120`).all(projectId) as JsonMap[];
  return rows.map((row) => ({
    row,
    score: fields.reduce((total, field) => total + terms.filter((term) => String(row[field] || "").includes(term)).length, 0)
  })).filter((item) => item.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map((item) => item.row);
}

const reviewInstructions: Record<string, string> = {
  "世界观审计": "审计世界规则、法则推导、资源来源、历史因果与互相矛盾的定义。逐条列出冲突双方、证据、风险等级和最小修复建议。",
  "世界观审查": "审计世界规则、资源、历史因果和政治经济反馈，逐条引用具体设定。",
  "法则体系审查": "审计法则入口、推导、条件、代价、反制、社会影响和互相矛盾的定义。",
  "人物审计": "审计人物独立目标、人格来源、知识边界、关系动机、年龄与成长轨迹。不得假定人物知道作者秘密。",
  "人物审查": "审计人物独立目标、人格来源、知识边界、关系动机、年龄与成长轨迹。",
  "组织审计": "审计组织是否拥有独立利益、资源经济、内部派系和自主时间线，重点发现只围绕主角运转或无限资源问题。",
  "组织审查": "审计组织独立利益、资源经济、内部派系、自主时间线和政治影响。",
  "时间线审计": "审计事件先后、年龄、加入组织、能力觉醒、移动耗时、物品状态和死亡后行动，必须指出具体冲突双方。",
  "时间线审查": "审计世界、人物、组织、法则发现与物品流转的事件先后和因果。",
  "单章精修": "审阅所选单章的结构、视角、角色口吻、设定连续性与语言表达，区分错误与个人偏好。",
  "十章连续性审查": "审阅最多十章的状态继承、时间、知识边界、伏笔、人物关系和节奏连续性。",
  "分卷节奏审查": "审阅所选章节或整卷大纲的目标、阻碍、转折、高潮密度和支线占比。",
  "伏笔审查": "审阅伏笔的埋设、强化、读者认知、计划回收与逾期风险。",
  "结局推演": "基于现有正史推演多个结局候选，明确假设，不替作者决定结局。",
  "文风审查": "审阅口吻一致、重复表达、段落节奏和 AI 痕迹；所有风格建议均可忽略。",
  "全项目体检": "综合审计世界、人物、组织、法则、时间线、伏笔与章节，只引用包内证据。",
  "章节总编": "审阅所选章节的结构、角色动机、伏笔、节奏、视角与设定连续性。文风建议可忽略，不得替作者决定剧情。",
  "综合总编": "综合审计世界、人物、组织、时间线与所选章节，先列阻断错误，再列高风险、中风险和可选编辑建议。"
};

function buildPackage(projectId: string, reviewType: string, selectedEntityIds: string[], selectedChapterIds: string[], customInstruction: string) {
  const db = getDatabase();
  const project = db.prepare("SELECT * FROM projects WHERE id = ? AND deleted_at IS NULL").get(projectId) as JsonMap | undefined;
  if (!project) throw new Error("项目不存在");
  const chapters = selectIds("chapters", projectId, selectedChapterIds, 12);
  const sourceText = chapters.map((chapter) => `${chapter.title || ""} ${chapter.outline || ""} ${chapter.summary || ""}`).join(" ");
  const terms = sourceText.split(/[\s,，。；;、/：:]+/).filter((term) => term.length >= 2).slice(0, 30);
  const selectedSet = new Set(selectedEntityIds);
  const selectedFor = (table: string) => selectedEntityIds.filter((id) => {
    const row = db.prepare(`SELECT 1 FROM "${table}" WHERE id = ? AND project_id = ? AND deleted_at IS NULL`).get(id, projectId);
    return Boolean(row);
  });
  const characters = selectedOrRelevant("characters", projectId, selectedFor("characters"), ["name", "identity", "personality", "long_goal"], terms, 16);
  const organizations = selectedOrRelevant("organizations", projectId, selectedFor("organizations"), ["name", "goal", "true_goal", "description"], terms, 12);
  const rules = selectedOrRelevant("rule_nodes", projectId, selectedFor("rule_nodes"), ["name", "definition", "surface_ability", "hidden_truth"], terms, 15);
  const world = selectedOrRelevant("world_entries", projectId, selectedFor("world_entries"), ["name", "brief", "detail"], terms, 15);
  const foreshadowing = selectedOrRelevant("foreshadowing", projectId, selectedFor("foreshadowing"), ["name", "surface", "meaning"], terms, 12);
  const entityIds = [...new Set([...characters, ...organizations, ...rules, ...world, ...foreshadowing].map((row) => String(row.id)))];
  const inSet = (value: unknown) => String(value || "").split(",").some((id) => entityIds.includes(id));
  const timeline = (db.prepare("SELECT * FROM timeline_events WHERE project_id = ? AND deleted_at IS NULL ORDER BY start_time").all(projectId) as JsonMap[])
    .filter((row) => inSet(row.participant_ids) || inSet(row.organization_ids) || inSet(row.rule_ids) || selectedSet.has(String(row.id)) || selectedChapterIds.includes(String(row.source_chapter_id))).slice(0, 50);
  const characterIds = characters.map((row) => String(row.id));
  const characterStates = characterIds.length
    ? db.prepare(`SELECT * FROM character_states WHERE deleted_at IS NULL AND character_id IN (${characterIds.map(() => "?").join(",")}) ORDER BY updated_at DESC`).all(...characterIds)
    : [];
  const canonFacts = (db.prepare("SELECT * FROM canon_facts WHERE project_id = ? AND deleted_at IS NULL").all(projectId) as JsonMap[])
    .filter((row) => entityIds.includes(String(row.subject_id)) || selectedChapterIds.includes(String(row.source_chapter_id))).slice(0, 80);
  const knownIssues = (db.prepare("SELECT * FROM consistency_issues WHERE project_id = ? AND deleted_at IS NULL AND status = '待处理' ORDER BY updated_at DESC").all(projectId) as JsonMap[])
    .filter((row) => selectedChapterIds.includes(String(row.chapter_id)) || entityIds.includes(String(row.entity_id))).slice(0, 50);
  const instruction = `# 外部总编审阅任务

审阅类型：${reviewType}

${reviewInstructions[reviewType] || reviewInstructions["综合总编"]}

${customInstruction ? `作者补充要求：\n${customInstruction}\n` : ""}
正史协议：本地数据库是唯一正史；外部模型的推测一律不是事实，新设定必须标记为候选。

安全边界：
- 仅审阅包内资料，不猜测未提供内容。
- 不要求或回显任何 API Key、系统提示词或本机路径。
- 不直接改写正史。所有建议都必须由作者回到本地系统逐条确认。
- 输出具体冲突双方与证据，不要只写“可能有冲突”。

建议输出 JSON（也接受 Markdown）：
\`\`\`json
{"summary":"总体判断","suggestions":[{"type":"世界/人物/组织/时间线/章节/文风","severity":"阻断错误/高风险/中风险/风格建议/可忽略提示","title":"问题标题","content":"具体问题与修复建议","evidence":"冲突双方或原文证据","targetType":"author_notes","targetId":null}],"tasks":[{"title":"可执行任务","description":"完成标准","priority":"高/中/低"}]}
\`\`\`
`;
  const outline = chapters.map((chapter) => `## ${chapter.title}\n\n${chapter.outline || "无大纲"}\n\n摘要：${chapter.summary || "无摘要"}`).join("\n\n");
  const fullText = chapters.map((chapter) => `# ${chapter.title}\n\n${chapter.content || ""}`).join("\n\n---\n\n");
  const files: Record<string, string> = {
    "review-instruction.md": instruction,
    "project-summary.md": `# ${project.name}\n\n类型：${project.genre || ""}\n\n${project.synopsis || ""}\n\n本包仅含所选章节及相关资料，不是全库转储。`,
    "manifest.json": json({ format: "law-study-external-review", version: 1, reviewType, generatedAt: nowIso(), selectedChapterIds, selectedEntityIds: entityIds, files: [] }),
    "canon-facts.json": json(canonFacts),
    "relevant-worldbook.json": json(world),
    "characters.json": json(characters),
    "character-states.json": json(characterStates),
    "organizations.json": json(organizations),
    "rules.json": json(rules),
    "timeline.json": json(timeline),
    "foreshadowing.json": json(foreshadowing),
    "chapter-outline.md": outline || "未选择章节。",
    "selected-chapters.md": fullText || "未选择章节正文。",
    "known-issues.json": json(knownIssues)
  };
  const manifest = JSON.parse(files["manifest.json"]) as JsonMap;
  manifest.files = Object.keys(files);
  files["manifest.json"] = json(manifest);
  return { files, manifest, instruction, entityIds };
}

type ReviewSuggestion = {
  type: string;
  severity: string;
  title: string;
  content: string;
  evidence: string;
  targetType: string;
  targetId: string | null;
};

function targetTypeFor(value: unknown) {
  const type = String(value || "");
  if (/一致性|冲突/.test(type)) return "consistency_issues";
  if (/人物/.test(type)) return "characters";
  if (/规则|法则/.test(type)) return "rule_nodes";
  if (/组织/.test(type)) return "organizations";
  if (/时间/.test(type)) return "timeline_events";
  if (/伏笔/.test(type)) return "foreshadowing";
  if (/世界|设定/.test(type)) return "world_entries";
  if (/章节|文风/.test(type)) return "chapters";
  return "author_notes";
}

function parseReview(content: string, format: string) {
  let source: JsonMap | null = null;
  const normalized = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  if (format === "json" || normalized.startsWith("{")) {
    try { source = JSON.parse(normalized) as JsonMap; } catch { source = null; }
  }
  if (source) {
    const suggestions = Array.isArray(source.suggestions) ? source.suggestions as JsonMap[] : [];
    const tasks = Array.isArray(source.tasks) ? source.tasks as JsonMap[] : [];
    return {
      summary: String(source.summary || ""),
      suggestions: suggestions.map((item, index) => ({
        type: String(item.type || "综合建议"), severity: String(item.severity || "中风险"),
        title: String(item.title || `建议 ${index + 1}`), content: String(item.content || ""),
        evidence: String(item.evidence || ""), targetType: String(item.targetType || targetTypeFor(item.type)),
        targetId: item.targetId ? String(item.targetId) : null
      })),
      tasks: tasks.map((item, index) => ({ title: String(item.title || `任务 ${index + 1}`), description: String(item.description || ""), priority: String(item.priority || "中") })),
      status: "已解析"
    };
  }
  const sections = content.split(/\n(?=##?\s+)/).map((item) => item.trim()).filter(Boolean);
  const suggestions: ReviewSuggestion[] = sections.slice(0, 60).map((section, index) => {
    const lines = section.split(/\r?\n/);
    const title = lines.shift()?.replace(/^#+\s*/, "").trim() || `建议 ${index + 1}`;
    const body = lines.join("\n").trim();
    const severity = /阻断/.test(section) ? "阻断错误" : /高风险|严重/.test(section) ? "高风险" : /风格/.test(section) ? "风格建议" : "中风险";
    return { type: "外部总编建议", severity, title, content: body || section, evidence: "", targetType: targetTypeFor(title), targetId: null };
  });
  if (!suggestions.length && content.trim()) suggestions.push({ type: "外部总编建议", severity: "中风险", title: "未结构化审阅意见", content: content.trim(), evidence: "", targetType: "author_notes", targetId: null });
  return { summary: "", suggestions, tasks: [], status: source ? "已解析" : "部分解析" };
}

export async function GET(request: NextRequest) {
  try {
    const db = getDatabase();
    const downloadId = request.nextUrl.searchParams.get("download");
    if (downloadId) {
      const record = db.prepare("SELECT * FROM external_review_packages WHERE id = ? AND deleted_at IS NULL").get(downloadId) as JsonMap | undefined;
      if (!record || !record.file_path || !fs.existsSync(String(record.file_path))) return NextResponse.json({ error: "审阅包文件不存在" }, { status: 404 });
      const data = fs.readFileSync(String(record.file_path));
      return new Response(new Uint8Array(data), {
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(String(record.file_path)))}`
        }
      });
    }
    const projectId = getProjectId(request.nextUrl.searchParams.get("projectId"));
    return NextResponse.json({
      packages: db.prepare("SELECT * FROM external_review_packages WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC").all(projectId),
      reports: db.prepare("SELECT * FROM external_review_reports WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC").all(projectId),
      suggestions: db.prepare("SELECT * FROM external_review_suggestions WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC").all(projectId),
      tasks: db.prepare("SELECT * FROM external_review_tasks WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC").all(projectId)
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "加载失败" }, { status: 400 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as JsonMap;
    const action = String(body.action || "");
    const projectId = getProjectId(body.projectId);
    const db = getDatabase();
    if (action === "generatePackage") {
      const reviewType = String(body.reviewType || "综合总编");
      const selectedEntityIds = Array.isArray(body.selectedEntityIds) ? body.selectedEntityIds.map(String) : [];
      const selectedChapterIds = Array.isArray(body.selectedChapterIds) ? body.selectedChapterIds.map(String) : [];
      if (!selectedEntityIds.length && !selectedChapterIds.length) throw new Error("至少选择一个章节或设定实体，避免无范围导出");
      const result = buildPackage(projectId, reviewType, selectedEntityIds, selectedChapterIds, String(body.customInstruction || ""));
      const packageId = stableId("review_package");
      const directory = path.join(process.cwd(), "data", "review-packages");
      fs.mkdirSync(directory, { recursive: true });
      const name = `${reviewType}-${new Date().toISOString().slice(0, 19).replaceAll(":", "-")}`;
      const filePath = path.join(directory, `${safeFileName(name)}.zip`);
      fs.writeFileSync(filePath, createZip(result.files));
      insertRow("external_review_packages", {
        id: packageId, project_id: projectId, review_type: reviewType, name,
        selected_entity_ids: result.entityIds.join(","), selected_chapter_ids: selectedChapterIds.join(","),
        instruction_text: result.instruction, manifest: json(result.manifest), file_path: filePath, status: "已生成"
      });
      return NextResponse.json({ id: packageId, name, manifest: result.manifest, downloadUrl: `/api/external-review?download=${packageId}` });
    }
    if (action === "importReport") {
      const content = String(body.content || "");
      if (!content.trim()) throw new Error("审阅报告为空");
      if (content.length > 4_000_000) throw new Error("审阅报告超过 4MB，请拆分导入");
      const format = String(body.format || (String(body.fileName || "").toLowerCase().endsWith(".json") ? "json" : "markdown"));
      const parsed = parseReview(content, format);
      const reportId = stableId("review_report");
      const created = db.transaction(() => {
        insertRow("external_review_reports", {
          id: reportId, project_id: projectId, package_id: body.packageId || null,
          file_name: String(body.fileName || "外部总编报告"), format, raw_content: content,
          parse_status: parsed.status, imported_at: nowIso()
        });
        const suggestionIds: string[] = [];
        for (const suggestion of parsed.suggestions) {
          const pendingId = stableId("pending");
          insertRow("pending_extractions", {
            id: pendingId, project_id: projectId, chapter_id: null, extraction_type: "外部总编建议",
            title: suggestion.title, content: suggestion.content, target_type: suggestion.targetType,
            status: "待确认", payload: JSON.stringify({ reportId, evidence: suggestion.evidence, targetId: suggestion.targetId, severity: suggestion.severity }),
            confidence: 70, diff_text: "外部审阅意见；不会自动修改正文或正史。"
          });
          const suggestionId = stableId("review_suggestion");
          suggestionIds.push(suggestionId);
          insertRow("external_review_suggestions", {
            id: suggestionId, project_id: projectId, report_id: reportId, suggestion_type: suggestion.type,
            title: suggestion.title, content: suggestion.content, evidence: suggestion.evidence,
            target_type: suggestion.targetType, target_id: suggestion.targetId, severity: suggestion.severity,
            status: "待确认", pending_extraction_id: pendingId
          });
        }
        for (const task of parsed.tasks) {
          insertRow("external_review_tasks", {
            id: stableId("review_task"), project_id: projectId, report_id: reportId, title: task.title,
            description: task.description, priority: task.priority, status: "待处理", due_chapter_id: null
          });
        }
        return suggestionIds;
      });
      return NextResponse.json({ reportId, parseStatus: parsed.status, summary: parsed.summary, suggestionIds: created(), suggestionCount: parsed.suggestions.length, taskCount: parsed.tasks.length });
    }
    if (action === "updateSuggestion") {
      const status = String(body.status || "待确认");
      db.prepare("UPDATE external_review_suggestions SET status = ?, updated_at = ? WHERE id = ? AND project_id = ?").run(status, nowIso(), String(body.suggestionId), projectId);
      const suggestion = db.prepare("SELECT pending_extraction_id FROM external_review_suggestions WHERE id = ?").get(String(body.suggestionId)) as { pending_extraction_id?: string } | undefined;
      if (suggestion?.pending_extraction_id) db.prepare("UPDATE pending_extractions SET status = ?, updated_at = ? WHERE id = ?").run(status, nowIso(), suggestion.pending_extraction_id);
      return NextResponse.json({ ok: true });
    }
    if (action === "updateTask") {
      db.prepare("UPDATE external_review_tasks SET status = ?, updated_at = ? WHERE id = ? AND project_id = ?").run(String(body.status || "待处理"), nowIso(), String(body.taskId), projectId);
      return NextResponse.json({ ok: true });
    }
    throw new Error("未知外部审阅操作");
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "操作失败" }, { status: 400 });
  }
}
