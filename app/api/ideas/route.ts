import { NextRequest, NextResponse } from "next/server";
import { getDatabase, nowIso, stableId } from "@/lib/database";
import { getStoredApiKey, requestChat, safeJsonParse } from "@/lib/ai";
import {
  IDEA_PROMPT_VERSION, buildPreflight, commitIdeaBatch, destinationFor, ideaAnalysisSchema,
  ideaExpansionSchema, ideaItemSchema, insertRow, localCandidates, localIdeaAnalysis,
  parseJsonColumn, rollbackIdeaBatch, type JsonMap
} from "@/lib/idea-hub";

export const dynamic = "force-dynamic";

function projectIdFrom(value?: unknown) {
  if (value) return String(value);
  const project = getDatabase().prepare("SELECT id FROM projects WHERE deleted_at IS NULL LIMIT 1").get() as { id: string } | undefined;
  if (!project) throw new Error("没有可用项目");
  return project.id;
}

function bundle(entryId: string) {
  const db = getDatabase();
  const entry = db.prepare("SELECT * FROM idea_inbox_entries WHERE id = ? AND deleted_at IS NULL").get(entryId) as JsonMap | undefined;
  if (!entry) throw new Error("创意记录不存在");
  const items = db.prepare("SELECT * FROM idea_extracted_items WHERE entry_id = ? AND deleted_at IS NULL ORDER BY sort_order").all(entryId) as JsonMap[];
  return {
    entry,
    attachments: db.prepare("SELECT id, entry_id, file_name, format, mime_type, size, created_at FROM idea_source_attachments WHERE entry_id = ? AND deleted_at IS NULL").all(entryId),
    analyses: db.prepare("SELECT * FROM idea_analyses WHERE entry_id = ? AND deleted_at IS NULL ORDER BY created_at DESC").all(entryId),
    items: items.map((item) => ({
      ...item,
      clarifications: db.prepare("SELECT * FROM idea_clarifications WHERE item_id = ? AND deleted_at IS NULL ORDER BY created_at").all(item.id),
      destinations: db.prepare("SELECT * FROM idea_destination_suggestions WHERE item_id = ? AND deleted_at IS NULL ORDER BY confidence DESC").all(item.id),
      candidates: (db.prepare("SELECT * FROM idea_candidates WHERE item_id = ? AND deleted_at IS NULL ORDER BY created_at").all(item.id) as JsonMap[]).map((candidate) => ({
        ...candidate,
        fields: db.prepare("SELECT * FROM idea_candidate_fields WHERE candidate_id = ? AND deleted_at IS NULL ORDER BY created_at").all(candidate.id)
      }))
    })),
    batches: db.prepare("SELECT * FROM idea_write_batches WHERE entry_id = ? AND deleted_at IS NULL ORDER BY created_at DESC").all(entryId),
    logs: db.prepare("SELECT * FROM idea_processing_logs WHERE entry_id = ? AND deleted_at IS NULL ORDER BY created_at DESC").all(entryId)
  };
}

function log(entryId: string, stage: string, status: string, message = "", rawResponse = "", modelId = "") {
  const stamp = nowIso();
  insertRow(getDatabase(), "idea_processing_logs", {
    id: stableId("idea_log"), entry_id: entryId, stage, status, message,
    raw_response: rawResponse, model_id: modelId, prompt_version: IDEA_PROMPT_VERSION,
    created_at: stamp, updated_at: stamp, deleted_at: null
  });
}

function connectionFor(projectId: string, roleKey: string) {
  const db = getDatabase();
  const connection = db.prepare(`
    SELECT c.*, p.base_url, p.proxy_url
    FROM ai_connections c JOIN ai_providers p ON p.id = c.provider_id
    WHERE c.project_id IN (?, '__system__') AND c.deleted_at IS NULL AND p.deleted_at IS NULL AND p.enabled = 1
    ORDER BY CASE WHEN c.project_id = ? THEN 0 ELSE 1 END, c.updated_at DESC LIMIT 1
  `).get(projectId, projectId) as JsonMap | undefined;
  const profile = db.prepare(`
    SELECT * FROM ai_task_profiles
    WHERE project_id IN (?, '__system__') AND role_key = ? AND enabled = 1 AND deleted_at IS NULL
    ORDER BY CASE WHEN project_id = ? THEN 0 ELSE 1 END LIMIT 1
  `).get(projectId, roleKey, projectId) as JsonMap | undefined;
  if (!connection) throw new Error("尚未配置可用 AI 连接");
  return {
    config: {
      baseUrl: String(connection.base_url),
      proxyUrl: String(connection.proxy_url || ""),
      requestTimeout: Number(profile?.request_timeout || connection.request_timeout || 120000),
      maxRetries: Number(profile?.max_retries ?? connection.max_retries ?? 2)
    },
    model: String(profile?.model_id || connection.default_model || "deepseek-chat"),
    profile
  };
}

function extractContent(payload: Record<string, unknown>) {
  const choices = payload.choices as Array<{ message?: { content?: string } }> | undefined;
  return String(choices?.[0]?.message?.content || "");
}

function canonIndex(projectId: string) {
  const db = getDatabase();
  const tables = [
    ["world_entries", "世界书"], ["characters", "人物"], ["rule_nodes", "法则"],
    ["organizations", "组织"], ["locations", "地点"], ["timeline_events", "时间线"]
  ];
  return tables.flatMap(([table, label]) =>
    (db.prepare(`SELECT id, name FROM "${table}" WHERE project_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 80`).all(projectId) as Array<{ id: string; name: string }>)
      .map((row) => ({ type: label, id: row.id, name: row.name }))
  );
}

async function strictAiJson<T>(args: {
  projectId: string;
  entryId: string;
  roleKey: string;
  stage: string;
  system: string;
  prompt: string;
  validate: (value: unknown) => T;
}) {
  const connection = connectionFor(args.projectId, args.roleKey);
  let raw = "";
  let parseError = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const result = await requestChat(connection.config, {
      model: connection.model,
      stream: false,
      response_format: { type: "json_object" },
      temperature: Number(connection.profile?.temperature || 0.2),
      max_tokens: Number(connection.profile?.max_output_tokens || 6144),
      messages: [
        { role: "system", content: args.system },
        { role: "user", content: `${args.prompt}${attempt ? `\n\n上次响应无效：${parseError}。请重新输出完整 JSON，不要解释，不要代码围栏。` : ""}` }
      ]
    });
    raw = extractContent(result.payload || {});
    if (!raw.trim()) {
      parseError = "模型返回空内容";
      continue;
    }
    const decoded = safeJsonParse<unknown>(raw);
    if (!decoded.ok) {
      parseError = decoded.error;
      continue;
    }
    try {
      const value = args.validate(decoded.value);
      log(args.entryId, args.stage, "成功", `使用 ${connection.model}；重试 ${attempt} 次`, raw, connection.model);
      return { value, raw, model: connection.model };
    } catch (error) {
      parseError = error instanceof Error ? error.message : "结构校验失败";
    }
  }
  log(args.entryId, args.stage, "失败", parseError, raw, connection.model);
  throw new Error(`AI 连续三次未返回有效结构：${parseError}`);
}

function analysisPrompt(rawText: string, canon: JsonMap[]) {
  return `将作者输入拆分为多个独立实体。只能提取作者明确表达的事实，所有推测放 assumptions；不得输出隐藏思维过程。
允许类型：世界观、世界本源、社会制度、国家、地区、地点、人物、人物关系、人物经历、人物秘密、人物目标、规则、能力、法则关系、组织、组织结构、组织目标、组织关系、历史事件、世界时间线事件、人物时间线事件、组织时间线事件、剧情大纲、分卷大纲、章节大纲、剧情线、伏笔、秘密、物品、未确定想法、作者备注。
现有实体索引：${JSON.stringify(canon)}
作者原文：
${rawText}
返回严格 JSON：
{"sourceSummary":"","detectedLanguage":"zh-CN","items":[{"temporaryId":"","entityType":"","title":"","explicitFacts":[],"lockedFacts":[],"missingFields":[],"assumptions":[],"suggestedDestination":"","relatedEntityIds":[],"timelineHints":[],"foreshadowingHints":[],"possibleConflicts":[],"confidence":0}]}`;
}

function expansionPrompt(items: unknown, canon: JsonMap[], count: number) {
  const directions = count === 1 ? "safe" : "safe、dramatic、ambitious";
  return `为每个输入条目生成 ${count} 个候选方向（${directions}）。不得改写 explicitFacts 或 lockedFacts；新增内容必须列入 assumptions。三个方向必须在结构、冲突和长期影响上有差异。
现有实体索引：${JSON.stringify(canon)}
条目：${JSON.stringify(items)}
返回严格 JSON：{"candidates":[{"candidateId":"","sourceItemId":"条目 temporaryId","direction":"safe","generatedFields":{},"assumptions":[],"canonReferences":[],"possibleConflicts":[],"timelineImpacts":[],"characterImpacts":[],"organizationImpacts":[],"ruleImpacts":[],"foreshadowingSuggestions":[],"questionsForAuthor":[]}]}`;
}

function persistAnalysis(entryId: string, projectId: string, analysis: ReturnType<typeof localIdeaAnalysis>, rawResponse: string, model: string, candidatesByTemp: Map<string, JsonMap[]>, classifyOnly: boolean) {
  const db = getDatabase();
  const stamp = nowIso();
  const transaction = db.transaction(() => {
    for (const table of ["idea_clarifications", "idea_candidate_fields", "idea_candidates", "idea_destination_suggestions", "idea_extracted_items", "idea_analyses"]) {
      if (table === "idea_clarifications") db.prepare("UPDATE idea_clarifications SET deleted_at = ?, updated_at = ? WHERE item_id IN (SELECT id FROM idea_extracted_items WHERE entry_id = ? AND deleted_at IS NULL)").run(stamp, stamp, entryId);
      else if (table === "idea_candidate_fields") db.prepare("UPDATE idea_candidate_fields SET deleted_at = ?, updated_at = ? WHERE candidate_id IN (SELECT c.id FROM idea_candidates c JOIN idea_extracted_items i ON i.id = c.item_id WHERE i.entry_id = ? AND c.deleted_at IS NULL)").run(stamp, stamp, entryId);
      else if (table === "idea_candidates") db.prepare("UPDATE idea_candidates SET deleted_at = ?, updated_at = ? WHERE item_id IN (SELECT id FROM idea_extracted_items WHERE entry_id = ? AND deleted_at IS NULL)").run(stamp, stamp, entryId);
      else db.prepare(`UPDATE "${table}" SET deleted_at = ?, updated_at = ? WHERE ${table === "idea_analyses" || table === "idea_extracted_items" ? "entry_id = ?" : "item_id IN (SELECT id FROM idea_extracted_items WHERE entry_id = ?)"} AND deleted_at IS NULL`).run(stamp, stamp, entryId);
    }
    insertRow(db, "idea_analyses", {
      id: stableId("idea_analysis"), entry_id: entryId, source_summary: analysis.sourceSummary,
      detected_language: analysis.detectedLanguage, raw_response: rawResponse,
      parse_status: "已校验", model_id: model, prompt_version: IDEA_PROMPT_VERSION,
      ai_request_log_id: null, created_at: stamp, updated_at: stamp, deleted_at: null
    });
    analysis.items.forEach((rawItem, index) => {
      const item = ideaItemSchema.parse(rawItem);
      const itemId = stableId("idea_item");
      const destination = destinationFor(item.entityType);
      const normalizedConfidence = item.confidence > 0 && item.confidence <= 1 ? Math.round(item.confidence * 100) : Math.round(item.confidence);
      insertRow(db, "idea_extracted_items", {
        id: itemId, entry_id: entryId, temporary_id: item.temporaryId, entity_type: item.entityType, title: item.title,
        explicit_facts: JSON.stringify(item.explicitFacts), locked_facts: JSON.stringify(item.lockedFacts.length ? item.lockedFacts : item.explicitFacts),
        missing_fields: JSON.stringify(item.missingFields), auto_fields: "[]", author_fields: JSON.stringify(item.missingFields.slice(0, 3)),
        assumptions: JSON.stringify(item.assumptions), suggested_destination: item.suggestedDestination || destination.label,
        related_entity_ids: JSON.stringify(item.relatedEntityIds), timeline_hints: JSON.stringify(item.timelineHints),
        foreshadowing_hints: JSON.stringify(item.foreshadowingHints), possible_conflicts: JSON.stringify(item.possibleConflicts),
        confidence: normalizedConfidence, status: classifyOnly ? "待补充" : "待确认", sort_order: index,
        created_at: stamp, updated_at: stamp, deleted_at: null
      });
      insertRow(db, "idea_destination_suggestions", {
        id: stableId("idea_destination"), item_id: itemId, candidate_id: null, destination_type: destination.label,
        target_table: destination.table, target_id: null, reason: `根据“${item.entityType}”自动匹配；写入前可修改`,
        confidence: Math.max(60, normalizedConfidence), selected: 1, created_at: stamp, updated_at: stamp, deleted_at: null
      });
      item.missingFields.slice(0, 3).forEach((field) => insertRow(db, "idea_clarifications", {
        id: stableId("idea_question"), item_id: itemId, question: `${field}需要由你明确吗？`,
        answer: "", is_required: 0, status: "可跳过", created_at: stamp, updated_at: stamp, deleted_at: null
      }));
      const candidates = classifyOnly ? [] : candidatesByTemp.get(item.temporaryId) || localCandidates(item, 1);
      for (const candidateRaw of candidates) {
        const candidate = ideaExpansionSchema.shape.candidates.element.parse({ ...candidateRaw, sourceItemId: item.temporaryId });
        const candidateId = stableId("idea_candidate");
        insertRow(db, "idea_candidates", {
          id: candidateId, item_id: itemId, direction: candidate.direction, status: "候选",
          generated_fields: JSON.stringify(candidate.generatedFields), assumptions: JSON.stringify(candidate.assumptions),
          canon_references: JSON.stringify(candidate.canonReferences), possible_conflicts: JSON.stringify(candidate.possibleConflicts),
          timeline_impacts: JSON.stringify(candidate.timelineImpacts), character_impacts: JSON.stringify(candidate.characterImpacts),
          organization_impacts: JSON.stringify(candidate.organizationImpacts), rule_impacts: JSON.stringify(candidate.ruleImpacts),
          foreshadowing_suggestions: JSON.stringify(candidate.foreshadowingSuggestions),
          questions_for_author: JSON.stringify(candidate.questionsForAuthor.slice(0, 3)), raw_response: "",
          selected: 0, ai_request_log_id: null, created_at: stamp, updated_at: stamp, deleted_at: null
        });
        insertRow(db, "idea_candidate_fields", {
          id: stableId("idea_field"), candidate_id: candidateId, field_key: "source_backbone", field_label: "作者明确主干",
          original_value: item.explicitFacts.join("\n"), candidate_value: item.explicitFacts.join("\n"), edited_value: "",
          decision: "接受", locked: 1, deleted_field: 0, source_basis: "作者原文，不允许 AI 覆盖",
          conflict_status: "未发现", created_at: stamp, updated_at: stamp, deleted_at: null
        });
        for (const [fieldKey, value] of Object.entries(candidate.generatedFields)) {
          insertRow(db, "idea_candidate_fields", {
            id: stableId("idea_field"), candidate_id: candidateId, field_key: fieldKey, field_label: fieldKey,
            original_value: "", candidate_value: typeof value === "string" ? value : JSON.stringify(value), edited_value: "",
            decision: "待决定", locked: 0, deleted_field: 0, source_basis: "AI 候选（未确认）",
            conflict_status: candidate.possibleConflicts.length ? "需预审" : "未发现",
            created_at: stamp, updated_at: stamp, deleted_at: null
          });
        }
      }
      insertRow(db, "pending_extractions", {
        id: stableId("pending_idea"), project_id: projectId, chapter_id: null, extraction_type: `创意中枢·${item.entityType}`,
        title: item.title, content: item.explicitFacts.join("\n"), target_type: destination.table, status: "待确认",
        payload: JSON.stringify({ source: "idea-hub", entryId, itemId }), confidence: normalizedConfidence,
        diff_text: "创意中枢候选，确认前不会写入正史", created_at: stamp, updated_at: stamp, deleted_at: null
      });
    });
    db.prepare("UPDATE idea_inbox_entries SET status = ?, model_id = ?, prompt_version = ?, analysis_error = '', updated_at = ? WHERE id = ?")
      .run(classifyOnly ? "待补充" : "待确认", model, IDEA_PROMPT_VERSION, stamp, entryId);
  });
  transaction();
}

export async function GET(request: NextRequest) {
  try {
    const db = getDatabase();
    const entryId = request.nextUrl.searchParams.get("entryId");
    if (entryId) return NextResponse.json(bundle(entryId));
    const projectId = projectIdFrom(request.nextUrl.searchParams.get("projectId"));
    const recent = db.prepare(`
      SELECT e.*, (SELECT COUNT(*) FROM idea_extracted_items i WHERE i.entry_id = e.id AND i.deleted_at IS NULL) item_count,
      (SELECT COUNT(*) FROM idea_extracted_items i WHERE i.entry_id = e.id AND i.deleted_at IS NULL AND i.possible_conflicts != '[]') conflict_count
      FROM idea_inbox_entries e WHERE e.project_id = ? AND e.deleted_at IS NULL ORDER BY e.updated_at DESC LIMIT 20
    `).all(projectId);
    const categories = db.prepare(`
      SELECT entity_type, COUNT(*) count FROM idea_extracted_items i
      JOIN idea_inbox_entries e ON e.id = i.entry_id
      WHERE e.project_id = ? AND i.deleted_at IS NULL AND i.status IN ('待确认','待补充')
      GROUP BY entity_type ORDER BY count DESC
    `).all(projectId);
    return NextResponse.json({ recent, categories });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "加载创意失败" }, { status: 400 });
  }
}

export async function POST(request: NextRequest) {
  let entryId = "";
  let markProcessingFailure = false;
  try {
    const body = await request.json() as JsonMap;
    const action = String(body.action || "");
    const db = getDatabase();
    const projectId = projectIdFrom(body.projectId);
    const stamp = nowIso();

    if (action === "saveDraft" || action === "analyze") {
      const rawText = String(body.rawText || "").trim();
      if (!rawText) throw new Error("请输入一个想法");
      if (Buffer.byteLength(rawText, "utf8") > 2 * 1024 * 1024) throw new Error("单次创意输入不能超过 2 MB");
      entryId = String(body.entryId || stableId("idea"));
      const existing = db.prepare("SELECT * FROM idea_inbox_entries WHERE id = ? AND project_id = ? AND deleted_at IS NULL").get(entryId, projectId) as JsonMap | undefined;
      if (existing) {
        const revision = Number((db.prepare("SELECT MAX(revision_number) value FROM idea_revisions WHERE entry_id = ?").get(entryId) as { value?: number }).value || 0) + 1;
        insertRow(db, "idea_revisions", { id: stableId("idea_revision"), entry_id: entryId, revision_number: revision, raw_text: String(existing.raw_text), note: "覆盖前自动版本", created_at: stamp, updated_at: stamp, deleted_at: null });
        db.prepare("UPDATE idea_inbox_entries SET raw_text = ?, mode = ?, source_format = ?, source_name = ?, status = ?, updated_at = ? WHERE id = ?")
          .run(rawText, String(body.mode || "智能补全"), String(body.sourceFormat || "text"), String(body.sourceName || ""), action === "analyze" ? "分析中" : "草稿", stamp, entryId);
      } else {
        insertRow(db, "idea_inbox_entries", {
          id: entryId, project_id: projectId, raw_text: rawText, mode: String(body.mode || "智能补全"),
          model_id: "", prompt_version: IDEA_PROMPT_VERSION, status: action === "analyze" ? "分析中" : "草稿",
          is_written: 0, source_format: String(body.sourceFormat || "text"), source_name: String(body.sourceName || ""),
          analysis_error: "", created_at: stamp, updated_at: stamp, deleted_at: null
        });
      }
      if (body.attachment && typeof body.attachment === "object") {
        const attachment = body.attachment as JsonMap;
        insertRow(db, "idea_source_attachments", {
          id: stableId("idea_attachment"), entry_id: entryId, file_name: String(attachment.fileName || "附件"),
          format: String(attachment.format || "text"), mime_type: String(attachment.mimeType || "text/plain"),
          size: Number(attachment.size || 0), content: String(attachment.content || ""),
          created_at: stamp, updated_at: stamp, deleted_at: null
        });
      }
      if (action === "saveDraft") {
        log(entryId, "保存原始想法", "成功", "草稿已保存");
        return NextResponse.json(bundle(entryId), { status: existing ? 200 : 201 });
      }

      markProcessingFailure = true;
      const mode = String(body.mode || "智能补全");
      const classifyOnly = Boolean(body.classifyOnly) || mode === "快速归档" && Boolean(body.onlyClassify);
      const useAI = body.useAI !== false && Boolean(getStoredApiKey());
      let analysis: ReturnType<typeof localIdeaAnalysis>;
      let analysisRaw = "";
      let model = "本地分类器";
      const canon = canonIndex(projectId);
      if (useAI) {
        const result = await strictAiJson({
          projectId, entryId, roleKey: "idea_parser", stage: "创意解析",
          system: "你是创意解析器。只拆分、分类和提取明确事实；假设必须显式标记；只输出 JSON。",
          prompt: analysisPrompt(rawText, canon),
          validate: (value) => ideaAnalysisSchema.parse(value)
        });
        analysis = result.value;
        analysisRaw = result.raw;
        model = result.model;
      } else {
        analysis = localIdeaAnalysis(rawText);
        analysisRaw = JSON.stringify(analysis);
        log(entryId, "创意解析", "成功", getStoredApiKey() ? "用户选择本地分类" : "未配置 API Key，使用本地分类器");
      }

      const count = mode === "深度设计" || mode === "头脑风暴" ? 3 : Number(body.candidateCount || 1);
      const candidatesByTemp = new Map<string, JsonMap[]>();
      if (!classifyOnly) {
        if (useAI && mode !== "仅检查") {
          const result = await strictAiJson({
            projectId, entryId, roleKey: "idea_expander", stage: "创意扩展",
            system: "你是创意扩展师。保留作者锁定主干，新增内容全部标记假设，只输出 JSON。",
            prompt: expansionPrompt(analysis.items, canon, Math.max(1, Math.min(3, count))),
            validate: (value) => ideaExpansionSchema.parse(value)
          });
          for (const candidate of result.value.candidates) {
            const current = candidatesByTemp.get(candidate.sourceItemId) || [];
            current.push(candidate);
            candidatesByTemp.set(candidate.sourceItemId, current);
          }
          model = result.model;
        } else {
          for (const item of analysis.items) candidatesByTemp.set(item.temporaryId, localCandidates(item, Math.max(1, Math.min(3, count))));
        }
      }
      persistAnalysis(entryId, projectId, analysis, analysisRaw, model, candidatesByTemp, classifyOnly);
      return NextResponse.json({ ...bundle(entryId), usedAI: useAI, fallbackReason: useAI ? "" : "未配置 API Key 或选择本地处理" });
    }

    entryId = String(body.entryId || "");
    if (!entryId) throw new Error("缺少创意记录 ID");
    const entry = db.prepare("SELECT * FROM idea_inbox_entries WHERE id = ? AND project_id = ? AND deleted_at IS NULL").get(entryId, projectId);
    if (!entry) throw new Error("创意记录不存在");

    if (action === "updateField") {
      const field = db.prepare(`
        SELECT f.* FROM idea_candidate_fields f JOIN idea_candidates c ON c.id = f.candidate_id
        JOIN idea_extracted_items i ON i.id = c.item_id WHERE f.id = ? AND i.entry_id = ? AND f.deleted_at IS NULL
      `).get(String(body.fieldId), entryId) as JsonMap | undefined;
      if (!field) throw new Error("候选字段不存在");
      if (field.locked && body.candidateValue !== undefined) throw new Error("锁定字段不能由 AI 或候选值覆盖");
      db.prepare("UPDATE idea_candidate_fields SET decision = ?, edited_value = ?, locked = ?, deleted_field = ?, updated_at = ? WHERE id = ?")
        .run(String(body.decision || field.decision), String(body.editedValue ?? field.edited_value ?? ""), body.locked === undefined ? Number(field.locked) : body.locked ? 1 : 0, body.deletedField ? 1 : 0, stamp, field.id);
      return NextResponse.json(bundle(entryId));
    }
    if (action === "answerClarification") {
      db.prepare("UPDATE idea_clarifications SET answer = ?, status = ?, updated_at = ? WHERE id = ? AND item_id IN (SELECT id FROM idea_extracted_items WHERE entry_id = ?)")
        .run(String(body.answer || ""), String(body.answer || "").trim() ? "已回答" : "已跳过", stamp, String(body.clarificationId), entryId);
      return NextResponse.json(bundle(entryId));
    }
    if (action === "selectDestination") {
      const itemId = String(body.itemId);
      const targetTable = String(body.targetTable);
      const allowed = ["world_entries", "characters", "rule_nodes", "organizations", "timeline_events", "plotlines", "foreshadowing", "locations", "items", "pending_extractions"];
      if (!allowed.includes(targetTable)) throw new Error("不支持的写入目标");
      db.prepare("UPDATE idea_destination_suggestions SET selected = 0, updated_at = ? WHERE item_id = ?").run(stamp, itemId);
      insertRow(db, "idea_destination_suggestions", {
        id: stableId("idea_destination"), item_id: itemId, candidate_id: null, destination_type: String(body.destinationType || targetTable),
        target_table: targetTable, target_id: body.targetId ? String(body.targetId) : null, reason: "作者手动选择",
        confidence: 100, selected: 1, created_at: stamp, updated_at: stamp, deleted_at: null
      });
      return NextResponse.json(bundle(entryId));
    }
    if (action === "mergeCandidates") {
      const candidateIds = Array.isArray(body.candidateIds) ? body.candidateIds.map(String) : [];
      if (candidateIds.length < 2) throw new Error("至少选择两个候选才能合并");
      const candidates = candidateIds.map((id) => db.prepare(`
        SELECT c.* FROM idea_candidates c JOIN idea_extracted_items i ON i.id = c.item_id
        WHERE c.id = ? AND i.entry_id = ? AND c.deleted_at IS NULL
      `).get(id, entryId) as JsonMap | undefined);
      if (candidates.some((candidate) => !candidate)) throw new Error("待合并候选不存在");
      const valid = candidates as JsonMap[];
      if (new Set(valid.map((candidate) => candidate.item_id)).size !== 1) throw new Error("只能合并同一条目的候选");
      const mergedFields = Object.assign({}, ...valid.map((candidate) => parseJsonColumn<JsonMap>(candidate.generated_fields, {})));
      const unique = (column: string) => [...new Set(valid.flatMap((candidate) => parseJsonColumn<string[]>(candidate[column], [])))];
      const id = stableId("idea_candidate");
      insertRow(db, "idea_candidates", {
        id, item_id: valid[0].item_id, direction: "merged", status: "候选",
        generated_fields: JSON.stringify(mergedFields), assumptions: JSON.stringify(unique("assumptions")),
        canon_references: JSON.stringify(unique("canon_references")), possible_conflicts: JSON.stringify(unique("possible_conflicts")),
        timeline_impacts: JSON.stringify(unique("timeline_impacts")), character_impacts: JSON.stringify(unique("character_impacts")),
        organization_impacts: JSON.stringify(unique("organization_impacts")), rule_impacts: JSON.stringify(unique("rule_impacts")),
        foreshadowing_suggestions: JSON.stringify(unique("foreshadowing_suggestions")),
        questions_for_author: JSON.stringify(unique("questions_for_author").slice(0, 3)), raw_response: "",
        selected: 0, ai_request_log_id: null, created_at: stamp, updated_at: stamp, deleted_at: null
      });
      const locked = db.prepare("SELECT * FROM idea_candidate_fields WHERE candidate_id = ? AND locked = 1 AND deleted_at IS NULL").all(valid[0].id) as JsonMap[];
      for (const field of locked) {
        insertRow(db, "idea_candidate_fields", {
          id: stableId("idea_field"), candidate_id: id, field_key: field.field_key, field_label: field.field_label,
          original_value: field.original_value, candidate_value: field.original_value, edited_value: "", decision: "接受",
          locked: 1, deleted_field: 0, source_basis: "作者原文，不允许 AI 覆盖", conflict_status: "未发现",
          created_at: stamp, updated_at: stamp, deleted_at: null
        });
      }
      for (const [key, value] of Object.entries(mergedFields)) {
        insertRow(db, "idea_candidate_fields", {
          id: stableId("idea_field"), candidate_id: id, field_key: key, field_label: key, original_value: "",
          candidate_value: typeof value === "string" ? value : JSON.stringify(value), edited_value: "", decision: "待决定",
          locked: 0, deleted_field: 0, source_basis: "作者发起的候选合并", conflict_status: "需预审",
          created_at: stamp, updated_at: stamp, deleted_at: null
        });
      }
      return NextResponse.json(bundle(entryId));
    }
    if (action === "preflight") {
      const candidateIds = Array.isArray(body.candidateIds) ? body.candidateIds.map(String) : [];
      const report = buildPreflight(db, projectId, entryId, candidateIds);
      log(entryId, "正史预审", report.blocking ? "阻断" : "通过", JSON.stringify(report));
      return NextResponse.json({ report, bundle: bundle(entryId) });
    }
    if (action === "commit") {
      const candidateIds = Array.isArray(body.candidateIds) ? body.candidateIds.map(String) : [];
      const report = buildPreflight(db, projectId, entryId, candidateIds);
      const result = commitIdeaBatch(db, projectId, entryId, candidateIds, report);
      log(entryId, "正式写入", "成功", `批次 ${result.batchId}；新增 ${result.created.length} 条记录`);
      return NextResponse.json({ result, report, bundle: bundle(entryId) });
    }
    if (action === "rollback") {
      const result = rollbackIdeaBatch(db, projectId, String(body.batchId));
      log(entryId, "批次回滚", "成功", `已回滚 ${result.rolledBackOperations} 项操作`);
      return NextResponse.json({ result, bundle: bundle(entryId) });
    }
    if (action === "reject") {
      if (body.itemId) db.prepare("UPDATE idea_extracted_items SET status = '已拒绝', updated_at = ? WHERE id = ? AND entry_id = ?").run(stamp, String(body.itemId), entryId);
      else db.prepare("UPDATE idea_inbox_entries SET status = '已拒绝', updated_at = ? WHERE id = ?").run(stamp, entryId);
      return NextResponse.json(bundle(entryId));
    }
    if (action === "saveParallel") {
      db.prepare("UPDATE idea_candidates SET status = '平行方案', updated_at = ? WHERE id = ? AND item_id IN (SELECT id FROM idea_extracted_items WHERE entry_id = ?)").run(stamp, String(body.candidateId), entryId);
      return NextResponse.json(bundle(entryId));
    }
    throw new Error("不支持的创意中枢操作");
  } catch (error) {
    if (entryId && markProcessingFailure) {
      try {
        const stamp = nowIso();
        getDatabase().prepare("UPDATE idea_inbox_entries SET status = '处理失败', analysis_error = ?, updated_at = ? WHERE id = ?")
          .run(error instanceof Error ? error.message : "处理失败", stamp, entryId);
      } catch {
        // 保留原始错误。
      }
    }
    return NextResponse.json({ error: error instanceof Error ? error.message : "创意中枢操作失败", entryId }, { status: 400 });
  }
}
