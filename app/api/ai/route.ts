import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  classifyAIError, deleteApiKey, estimateCost, estimateTokens, fetchModels, getStoredApiKey,
  maskApiKey, normalizeBaseUrl, requestChat, safeJsonParse, saveApiKey, type AIErrorInfo
} from "@/lib/ai";
import { getDatabase, nowIso, stableId } from "@/lib/database";
import { compilePrompt } from "@/lib/prompt-compiler";

export const dynamic = "force-dynamic";

type Row = Record<string, any>;

const memoryItemSchema = z.object({
  type: z.string().min(1),
  title: z.string().min(1),
  content: z.string().min(1),
  evidenceQuote: z.string().min(1),
  targetType: z.string().min(1),
  targetId: z.string().optional().default(""),
  before: z.string().optional().default(""),
  after: z.string().optional().default(""),
  confidence: z.number().min(0).max(100).optional().default(70),
  canonConflict: z.string().optional().default("")
});

const memoryResponseSchema = z.object({
  items: z.array(memoryItemSchema)
});

function getProject(db: ReturnType<typeof getDatabase>) {
  const project = db.prepare("SELECT * FROM projects WHERE deleted_at IS NULL LIMIT 1").get() as Row | undefined;
  if (!project) throw new Error("没有可用项目");
  return project;
}

function getConnection(db: ReturnType<typeof getDatabase>, projectId: string) {
  const row = db.prepare(`
    SELECT c.*, p.base_url, p.proxy_url, p.name AS provider_name
    FROM ai_connections c
    JOIN ai_providers p ON p.id = c.provider_id
    WHERE c.project_id IN (?, '__system__') AND c.deleted_at IS NULL AND p.deleted_at IS NULL
    ORDER BY CASE WHEN c.project_id = ? THEN 0 ELSE 1 END, c.updated_at DESC LIMIT 1
  `).get(projectId, projectId) as Row | undefined;
  if (!row) throw new Error("没有可用的 AI 连接");
  return row;
}

function connectionConfig(connection: Row) {
  return {
    baseUrl: connection.base_url,
    proxyUrl: connection.proxy_url,
    requestTimeout: Number(connection.request_timeout || 120000),
    maxRetries: Number(connection.max_retries || 2)
  };
}

function serializeError(error: unknown) {
  if (typeof error === "object" && error && "friendly" in error) return error as AIErrorInfo;
  return classifyAIError(0, error instanceof Error ? error.message : String(error));
}

function insertLog(db: ReturnType<typeof getDatabase>, input: Row) {
  const id = stableId("ai_log");
  const timestamp = nowIso();
  db.prepare(`
    INSERT INTO ai_request_logs (
      id, project_id, chapter_id, task_type, task_profile_id, provider_id, model_id,
      prompt_version, module_ids, input_tokens, output_tokens, cache_hit_tokens,
      estimated_cost, duration_ms, success, finish_reason, error_code, error_message,
      retry_count, adoption_status, adopted_characters, prompt_text, response_text,
      created_at, updated_at, deleted_at
    ) VALUES (
      @id, @projectId, @chapterId, @taskType, @taskProfileId, @providerId, @modelId,
      @promptVersion, @moduleIds, @inputTokens, @outputTokens, @cacheHitTokens,
      @estimatedCost, @durationMs, @success, @finishReason, @errorCode, @errorMessage,
      @retryCount, @adoptionStatus, @adoptedCharacters, @promptText, @responseText,
      @createdAt, @updatedAt, NULL
    )
  `).run({
    id,
    projectId: input.projectId,
    chapterId: input.chapterId || null,
    taskType: input.taskType,
    taskProfileId: input.taskProfileId || null,
    providerId: input.providerId || null,
    modelId: input.modelId || "",
    promptVersion: input.promptVersion || "",
    moduleIds: input.moduleIds || "",
    inputTokens: input.inputTokens || 0,
    outputTokens: input.outputTokens || 0,
    cacheHitTokens: input.cacheHitTokens || 0,
    estimatedCost: input.estimatedCost || "0",
    durationMs: input.durationMs || 0,
    success: input.success ? 1 : 0,
    finishReason: input.finishReason || "",
    errorCode: input.errorCode || "",
    errorMessage: input.errorMessage || "",
    retryCount: input.retryCount || 0,
    adoptionStatus: input.adoptionStatus || "未决定",
    adoptedCharacters: input.adoptedCharacters || 0,
    promptText: input.promptText || "",
    responseText: input.responseText || "",
    createdAt: timestamp,
    updatedAt: timestamp
  });
  return id;
}

function extractAssistant(payload: Row) {
  const choice = Array.isArray(payload.choices) ? payload.choices[0] : undefined;
  const message = choice?.message || {};
  return {
    content: String(message.content || ""),
    finishReason: String(choice?.finish_reason || ""),
    usage: payload.usage || {}
  };
}

function validateTargetId(db: ReturnType<typeof getDatabase>, type: string, id: string) {
  if (!id) return true;
  const tableMap: Record<string, string> = {
    character: "characters", characters: "characters", organization: "organizations",
    world: "world_entries", timeline: "timeline_events", item: "items", ability: "abilities",
    foreshadowing: "foreshadowing", chapter: "chapters", location: "locations", rule: "rule_nodes"
  };
  const table = tableMap[type];
  if (!table) return false;
  return Boolean(db.prepare(`SELECT 1 FROM "${table}" WHERE id = ? AND deleted_at IS NULL`).get(id));
}

export async function GET() {
  try {
    const db = getDatabase();
    const project = getProject(db);
    const connection = getConnection(db, project.id);
    const key = getStoredApiKey();
    return NextResponse.json({
      provider: {
        id: connection.provider_id,
        name: connection.provider_name,
        baseUrl: connection.base_url,
        proxyUrl: connection.proxy_url
      },
      connection: {
        id: connection.id,
        defaultModel: connection.default_model,
        requestTimeout: connection.request_timeout,
        maxRetries: connection.max_retries,
        streamEnabled: Boolean(connection.stream_enabled),
        savePrompt: Boolean(connection.save_prompt),
        saveResponse: Boolean(connection.save_response),
        lastStatus: connection.last_status,
        lastError: connection.last_error,
        lastConnectedAt: connection.last_connected_at,
        hasKey: Boolean(key),
        keyMask: maskApiKey(key)
      }
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "读取 AI 设置失败" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const db = getDatabase();
  try {
    const body = await request.json() as Row;
    const action = String(body.action || "");
    const project = getProject(db);
    const connection = getConnection(db, project.id);
    const timestamp = nowIso();

    if (action === "saveKey") {
      const mask = saveApiKey(String(body.apiKey || ""));
      db.prepare("UPDATE ai_connections SET key_mask = ?, last_status = '密钥已保存，尚未测试', last_error = '', updated_at = ? WHERE id = ?")
        .run(mask, timestamp, connection.id);
      return NextResponse.json({ ok: true, keyMask: mask });
    }

    if (action === "deleteKey") {
      deleteApiKey();
      db.prepare("UPDATE ai_connections SET key_mask = '未设置', last_status = '未设置', last_error = '', last_connected_at = NULL, updated_at = ? WHERE id = ?")
        .run(timestamp, connection.id);
      return NextResponse.json({ ok: true });
    }

    if (action === "revealKey") {
      const key = getStoredApiKey();
      if (!key) return NextResponse.json({ error: "尚未保存 API Key" }, { status: 404 });
      return NextResponse.json({ apiKey: key, expiresInSeconds: 30 }, {
        headers: { "Cache-Control": "no-store, max-age=0" }
      });
    }

    if (action === "updateConnection") {
      const baseUrl = normalizeBaseUrl(String(body.baseUrl || connection.base_url));
      const timeout = Math.max(5000, Math.min(600000, Number(body.requestTimeout || connection.request_timeout)));
      const retries = Math.max(0, Math.min(5, Number(body.maxRetries ?? connection.max_retries)));
      db.prepare(`
        UPDATE ai_providers SET name = ?, base_url = ?, proxy_url = ?, updated_at = ? WHERE id = ?
      `).run(String(body.providerName || connection.provider_name), baseUrl, String(body.proxyUrl || ""), timestamp, connection.provider_id);
      db.prepare(`
        UPDATE ai_connections
        SET default_model = ?, request_timeout = ?, max_retries = ?, stream_enabled = ?,
            save_prompt = ?, save_response = ?, updated_at = ?
        WHERE id = ?
      `).run(
        String(body.defaultModel || connection.default_model), timeout, retries,
        body.streamEnabled ? 1 : 0, body.savePrompt ? 1 : 0, body.saveResponse ? 1 : 0,
        timestamp, connection.id
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "fetchModels" || action === "testConnection") {
      try {
        const models = await fetchModels(connectionConfig(connection));
        const upsert = db.prepare(`
          INSERT INTO ai_models (
            id, provider_id, model_id, display_name, owned_by, supports_thinking,
            supports_json, supports_streaming, context_window, max_output_tokens,
            is_manual, available, created_at, updated_at, deleted_at
          ) VALUES (?, ?, ?, ?, ?, 1, 1, 1, 0, 8192, 0, 1, ?, ?, NULL)
          ON CONFLICT(id) DO UPDATE SET
            display_name = excluded.display_name, owned_by = excluded.owned_by,
            available = 1, updated_at = excluded.updated_at, deleted_at = NULL
        `);
        const transaction = db.transaction(() => {
          db.prepare("UPDATE ai_models SET available = 0, updated_at = ? WHERE provider_id = ?").run(timestamp, connection.provider_id);
          for (const model of models) {
            upsert.run(`ai_model_${model.id.replace(/[^a-zA-Z0-9]+/g, "_")}`, connection.provider_id, model.id, model.id, model.ownedBy, timestamp, timestamp);
          }
          db.prepare("UPDATE ai_connections SET last_status = '连接成功', last_error = '', last_connected_at = ?, updated_at = ? WHERE id = ?")
            .run(timestamp, timestamp, connection.id);
        });
        transaction();
        return NextResponse.json({ ok: true, models });
      } catch (error) {
        const detail = serializeError(error);
        db.prepare("UPDATE ai_connections SET last_status = '连接失败', last_error = ?, last_connected_at = ?, updated_at = ? WHERE id = ?")
          .run(detail.friendly, timestamp, timestamp, connection.id);
        return NextResponse.json({ error: detail.friendly, detail }, { status: detail.code === "HTTP_401" ? 401 : 502 });
      }
    }

    if (action === "addManualModel") {
      const modelId = String(body.modelId || "").trim();
      if (!modelId) return NextResponse.json({ error: "模型名称不能为空" }, { status: 400 });
      db.prepare(`
        INSERT INTO ai_models (
          id, provider_id, model_id, display_name, owned_by, supports_thinking,
          supports_json, supports_streaming, context_window, max_output_tokens,
          is_manual, available, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, 'manual', 1, 1, 1, 0, 8192, 1, 1, ?, ?, NULL)
        ON CONFLICT(id) DO UPDATE SET display_name = excluded.display_name, available = 1, updated_at = excluded.updated_at
      `).run(`ai_model_manual_${modelId.replace(/[^a-zA-Z0-9]+/g, "_")}`, connection.provider_id, modelId, modelId, timestamp, timestamp);
      return NextResponse.json({ ok: true });
    }

    if (action === "updateProfile") {
      const profileId = String(body.profileId || "");
      const existing = db.prepare("SELECT * FROM ai_task_profiles WHERE id = ? AND project_id IN (?, '__system__') AND deleted_at IS NULL").get(profileId, project.id) as Row | undefined;
      if (!existing) return NextResponse.json({ error: "AI 任务角色不存在" }, { status: 404 });
      const thinkingEnabled = Boolean(body.thinkingEnabled);
      const modelId = String(body.modelId || existing.model_id);
      db.prepare(`
        UPDATE ai_task_profiles SET
          model_id = ?, thinking_enabled = ?, reasoning_effort = ?, max_output_tokens = ?,
          temperature = ?, top_p = ?, presence_penalty = ?, frequency_penalty = ?,
          stop_sequences = ?, stream_enabled = ?, json_output = ?, request_timeout = ?,
          max_retries = ?, enabled = ?, updated_at = ?
        WHERE id = ?
      `).run(
        modelId, thinkingEnabled ? 1 : 0, thinkingEnabled ? String(body.reasoningEffort || "medium") : "disabled",
        Math.max(128, Number(body.maxOutputTokens || existing.max_output_tokens)),
        String(body.temperature ?? existing.temperature), String(body.topP ?? existing.top_p),
        String(body.presencePenalty ?? existing.presence_penalty), String(body.frequencyPenalty ?? existing.frequency_penalty),
        String(body.stopSequences ?? existing.stop_sequences), body.streamEnabled ? 1 : 0, body.jsonOutput ? 1 : 0,
        Math.max(5000, Number(body.requestTimeout || existing.request_timeout)),
        Math.max(0, Math.min(5, Number(body.maxRetries ?? existing.max_retries))), body.enabled === false ? 0 : 1,
        timestamp, profileId
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "compilePrompt") {
      const result = compilePrompt(db, {
        projectId: project.id,
        chapterId: body.chapterId || project.current_chapter_id,
        taskType: String(body.taskType || "正文写手"),
        userRequest: String(body.userRequest || ""),
        moduleIds: Array.isArray(body.moduleIds) ? body.moduleIds : undefined,
        excludedSectionNames: Array.isArray(body.excludedSectionNames) ? body.excludedSectionNames : undefined
      });
      const id = stableId("prompt_compile");
      db.prepare(`
        INSERT INTO prompt_compilations (
          id, project_id, chapter_id, task_type, task_profile_id, preset_id, module_ids,
          compiled_prompt, estimated_tokens, conflict_report, version_number,
          created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, NULL)
      `).run(
        id, project.id, body.chapterId || project.current_chapter_id, String(body.taskType || "正文写手"),
        body.taskProfileId || null, body.presetId || null, result.moduleIds.join(","),
        result.compiledPrompt, result.estimatedTokens, result.conflictReport.join("\n"), timestamp, timestamp
      );
      return NextResponse.json({ ...result, compilationId: id });
    }

    if (action === "saveStreamCandidate") {
      const chapterId = String(body.chapterId || project.current_chapter_id || "");
      const content = String(body.content || "");
      if (!content.trim()) return NextResponse.json({ error: "流式候选稿内容为空" }, { status: 400 });
      if (content.length > 2_000_000) return NextResponse.json({ error: "候选稿超过本地保存上限" }, { status: 413 });
      const profile = db.prepare(`
        SELECT * FROM ai_task_profiles
        WHERE id = ? AND project_id IN (?, '__system__') AND deleted_at IS NULL
      `).get(String(body.taskProfileId || ""), project.id) as Row | undefined;
      if (!profile) return NextResponse.json({ error: "AI 任务角色不存在" }, { status: 404 });
      const chapter = db.prepare(`
        SELECT * FROM chapters WHERE id = ? AND project_id = ? AND deleted_at IS NULL
      `).get(chapterId, project.id) as Row | undefined;
      if (!chapter) return NextResponse.json({ error: "章节不存在" }, { status: 404 });
      const compilation = compilePrompt(db, {
        projectId: project.id,
        chapterId,
        taskType: profile.name,
        userRequest: String(body.userRequest || "")
      });
      const inputTokens = Math.max(0, Number(body.inputTokens || compilation.estimatedTokens));
      const outputTokens = Math.max(0, Number(body.outputTokens || estimateTokens(content)));
      const logId = insertLog(db, {
        projectId: project.id,
        chapterId,
        taskType: profile.name,
        taskProfileId: profile.id,
        providerId: connection.provider_id,
        modelId: profile.model_id,
        moduleIds: compilation.moduleIds.join(","),
        inputTokens,
        outputTokens,
        estimatedCost: estimateCost(profile.model_id, inputTokens, outputTokens),
        durationMs: Math.max(0, Number(body.durationMs || 0)),
        success: true,
        finishReason: "stream_stop",
        promptText: connection.save_prompt ? compilation.compiledPrompt : "",
        responseText: connection.save_response ? content : ""
      });
      const candidateId = stableId("ai_candidate");
      db.prepare(`
        INSERT INTO ai_candidates (
          id, project_id, chapter_id, operation, source_content, candidate_content,
          diff_text, status, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, '候选', ?, ?, NULL)
      `).run(candidateId, project.id, chapterId, profile.name, chapter.content || "", content, `+ ${content}`, timestamp, timestamp);
      return NextResponse.json({ ok: true, candidateId, logId, inputTokens, outputTokens });
    }

    if (action === "call") {
      const chapterId = String(body.chapterId || project.current_chapter_id || "");
      const profile = db.prepare("SELECT * FROM ai_task_profiles WHERE id = ? AND project_id IN (?, '__system__') AND deleted_at IS NULL").get(body.taskProfileId, project.id) as Row | undefined;
      if (!profile) return NextResponse.json({ error: "请选择有效的 AI 任务角色" }, { status: 400 });
      const compilation = compilePrompt(db, {
        projectId: project.id,
        chapterId,
        taskType: profile.name,
        userRequest: String(body.userRequest || ""),
        moduleIds: Array.isArray(body.moduleIds) ? body.moduleIds : undefined
      });
      const started = Date.now();
      try {
        const result = await requestChat({
          ...connectionConfig(connection),
          requestTimeout: Number(profile.request_timeout),
          maxRetries: Number(profile.max_retries)
        }, {
          model: profile.model_id,
          messages: [{ role: "system", content: compilation.compiledPrompt }],
          temperature: Number(profile.temperature),
          top_p: Number(profile.top_p),
          presence_penalty: Number(profile.presence_penalty),
          frequency_penalty: Number(profile.frequency_penalty),
          max_tokens: Number(profile.max_output_tokens),
          stop: String(profile.stop_sequences || "").split("\n").filter(Boolean),
          stream: false,
          ...(profile.json_output ? { response_format: { type: "json_object" as const } } : {}),
          ...(profile.thinking_enabled ? { thinking: { type: "enabled" as const }, reasoning_effort: profile.reasoning_effort } : { thinking: { type: "disabled" as const } })
        });
        const assistant = extractAssistant(result.payload || {});
        const usage = assistant.usage as Row;
        const inputTokens = Number(usage.prompt_tokens || compilation.estimatedTokens);
        const outputTokens = Number(usage.completion_tokens || estimateTokens(assistant.content));
        const cacheHitTokens = Number(usage.prompt_cache_hit_tokens || 0);
        const logId = insertLog(db, {
          projectId: project.id, chapterId, taskType: profile.name, taskProfileId: profile.id,
          providerId: connection.provider_id, modelId: profile.model_id, promptVersion: "1",
          moduleIds: compilation.moduleIds.join(","), inputTokens, outputTokens, cacheHitTokens,
          estimatedCost: estimateCost(profile.model_id, inputTokens, outputTokens, cacheHitTokens),
          durationMs: Date.now() - started, success: true, finishReason: assistant.finishReason,
          retryCount: result.retryCount, promptText: connection.save_prompt ? compilation.compiledPrompt : "",
          responseText: connection.save_response ? assistant.content : ""
        });
        const candidateId = stableId("ai_candidate");
        const chapter = db.prepare("SELECT content FROM chapters WHERE id = ?").get(chapterId) as Row;
        db.prepare(`
          INSERT INTO ai_candidates (
            id, project_id, chapter_id, operation, source_content, candidate_content,
            diff_text, status, created_at, updated_at, deleted_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, '候选', ?, ?, NULL)
        `).run(candidateId, project.id, chapterId, profile.name, chapter?.content || "", assistant.content, `+ ${assistant.content}`, timestamp, timestamp);
        return NextResponse.json({
          ok: true, content: assistant.content, candidateId, logId, finishReason: assistant.finishReason,
          usage: { inputTokens, outputTokens, cacheHitTokens }
        });
      } catch (error) {
        const detail = serializeError(error);
        const logId = insertLog(db, {
          projectId: project.id, chapterId, taskType: profile.name, taskProfileId: profile.id,
          providerId: connection.provider_id, modelId: profile.model_id,
          inputTokens: compilation.estimatedTokens, durationMs: Date.now() - started,
          success: false, errorCode: detail.code, errorMessage: detail.friendly,
          promptText: connection.save_prompt ? compilation.compiledPrompt : ""
        });
        return NextResponse.json({ error: detail.friendly, detail, logId }, { status: 502 });
      }
    }

    if (action === "memoryExtract") {
      const chapterId = String(body.chapterId || project.current_chapter_id || "");
      const chapter = db.prepare("SELECT * FROM chapters WHERE id = ? AND project_id = ? AND deleted_at IS NULL").get(chapterId, project.id) as Row | undefined;
      if (!chapter) return NextResponse.json({ error: "章节不存在" }, { status: 404 });
      const profile = db.prepare("SELECT * FROM ai_task_profiles WHERE role_key = 'memory' AND project_id IN (?, '__system__') AND deleted_at IS NULL ORDER BY CASE WHEN project_id = ? THEN 0 ELSE 1 END LIMIT 1").get(project.id, project.id) as Row;
      const compilation = compilePrompt(db, {
        projectId: project.id, chapterId, taskType: "记忆提取器",
        userRequest: `只提取以下正文已经发生的内容，并为每项提供原文证据：\n${chapter.content}`
      });
      let raw = "";
      let parsed: z.infer<typeof memoryResponseSchema> | null = null;
      let retryCount = 0;
      let lastParseError = "";
      const started = Date.now();
      for (let attempt = 0; attempt < 2; attempt++) {
        const result = await requestChat({
          ...connectionConfig(connection), requestTimeout: Number(profile.request_timeout), maxRetries: Number(profile.max_retries)
        }, {
          model: profile.model_id,
          messages: [
            { role: "system", content: compilation.compiledPrompt },
            { role: "user", content: attempt === 0 ? "输出结构：{\"items\":[{\"type\":\"章节摘要|新事实|人物状态|人物位置|人物伤势|人物目标|人物关系|人物知识|物品|能力|组织状态|组织关系|时间线事件|伏笔|秘密|未解决任务|承诺|债务\",\"title\":\"\",\"content\":\"\",\"evidenceQuote\":\"\",\"targetType\":\"\",\"targetId\":\"\",\"before\":\"\",\"after\":\"\",\"confidence\":70,\"canonConflict\":\"\"}]}" : `上次 JSON 无法通过校验：${lastParseError}。请修复并只输出合法 JSON。` }
          ],
          temperature: 0.1, max_tokens: Number(profile.max_output_tokens), stream: false,
          response_format: { type: "json_object" }, thinking: { type: "disabled" }
        });
        retryCount += result.retryCount;
        raw = extractAssistant(result.payload || {}).content;
        const json = safeJsonParse<unknown>(raw);
        if (!json.ok) {
          lastParseError = json.error;
          continue;
        }
        const validation = memoryResponseSchema.safeParse(json.value);
        if (!validation.success) {
          lastParseError = validation.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
          continue;
        }
        const invalid = validation.data.items.filter((item) => item.targetId && !validateTargetId(db, item.targetType, item.targetId));
        if (invalid.length) {
          lastParseError = `引用不存在的实体 ID：${invalid.map((item) => item.targetId).join(", ")}`;
          continue;
        }
        parsed = validation.data;
        break;
      }
      const inputTokens = compilation.estimatedTokens;
      const outputTokens = estimateTokens(raw);
      const logId = insertLog(db, {
        projectId: project.id, chapterId, taskType: "记忆提取器", taskProfileId: profile.id,
        providerId: connection.provider_id, modelId: profile.model_id, moduleIds: compilation.moduleIds.join(","),
        inputTokens, outputTokens, estimatedCost: estimateCost(profile.model_id, inputTokens, outputTokens),
        durationMs: Date.now() - started, success: Boolean(parsed), finishReason: parsed ? "stop" : "json_validation_failed",
        errorCode: parsed ? "" : "INVALID_JSON", errorMessage: parsed ? "" : lastParseError,
        retryCount, promptText: connection.save_prompt ? compilation.compiledPrompt : "",
        responseText: connection.save_response || !parsed ? raw : ""
      });
      if (!parsed) {
        const pendingId = stableId("pending_raw");
        db.prepare(`
          INSERT INTO pending_extractions (
            id, project_id, chapter_id, extraction_type, title, content, target_type,
            status, payload, confidence, diff_text, created_at, updated_at, deleted_at
          ) VALUES (?, ?, ?, '解析失败', '记忆提取原始结果待手动处理', ?, 'author_notes',
            '待确认', ?, 0, ?, ?, ?, NULL)
        `).run(pendingId, project.id, chapterId, raw || "模型返回为空", JSON.stringify({ parseError: lastParseError, aiRequestLogId: logId }), lastParseError, timestamp, timestamp);
        return NextResponse.json({ error: "模型结果两次未通过 JSON 校验，原始文本已保留到待确认区。", raw, parseError: lastParseError, pendingId, logId }, { status: 422 });
      }
      const insertPending = db.prepare(`
        INSERT INTO pending_extractions (
          id, project_id, chapter_id, extraction_type, title, content, target_type,
          status, payload, confidence, diff_text, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, '待确认', ?, ?, ?, ?, ?, NULL)
      `);
      const ids: string[] = [];
      const transaction = db.transaction(() => {
        for (const item of parsed!.items) {
          const id = stableId("pending_ai");
          ids.push(id);
          insertPending.run(
            id, project.id, chapterId, item.type, item.title, item.content, item.targetType,
            JSON.stringify({ ...item, aiRequestLogId: logId }), item.confidence,
            `${item.before || "—"} → ${item.after || item.content}`, timestamp, timestamp
          );
        }
      });
      transaction();
      return NextResponse.json({ ok: true, count: ids.length, ids, logId });
    }

    if (action === "simulateWorld") {
      const advanceType = String(body.advanceType || "一周");
      const selectedIds = Array.isArray(body.organizationIds) && body.organizationIds.length
        ? body.organizationIds
        : (db.prepare("SELECT id FROM organizations WHERE project_id = ? AND deleted_at IS NULL").all(project.id) as Row[]).map((row) => row.id);
      const organizations = selectedIds.map((id: string) => {
        const organization = db.prepare("SELECT * FROM organizations WHERE id = ? AND project_id = ? AND deleted_at IS NULL").get(id, project.id) as Row;
        const state = db.prepare("SELECT * FROM organization_states WHERE organization_id = ? AND deleted_at IS NULL ORDER BY occurred_at DESC LIMIT 1").get(id) as Row;
        return { organization, state };
      }).filter((item: Row) => item.organization);
      const candidates = organizations.map(({ organization, state }: Row, index: number) => {
        const summary = `${organization.name}继续推进“${state?.current_plan || organization.short_plan || organization.goal}”，并根据自身已知情报调整下一步。`;
        return {
          id: stableId("world_sim"), projectId: project.id, advanceType,
          startTime: String(body.startTime || "当前世界时间"),
          endTime: `${String(body.startTime || "当前世界时间")} + ${advanceType}`,
          organizationIds: organization.id, summary, probability: Math.max(35, 75 - index * 8),
          rationale: `依据组织目标“${organization.true_goal || organization.goal}”、已知情报“${state?.known_information || "有限"}”和当前危机“${state?.current_crisis || organization.current_crisis || "无"}”。`,
          involvedCharacterIds: "", resourceChange: "消耗少量行动资源；具体数值待作者确认。",
          relationshipChange: "若行动接触其他组织，再建立候选关系变化。",
          worldImpact: `${organization.name}的计划继续推进，不因主角是否在场而暂停。`,
          canonVerdict: "未发现直接正史冲突", mainlineImpact: organization.id === "organization_rule_academy" ? "可能间接影响研究院调查线" : "当前不直接影响主线",
          payload: JSON.stringify({ organizationId: organization.id, sourceStateId: state?.id || null })
        };
      });
      const insert = db.prepare(`
        INSERT INTO pending_world_simulations (
          id, project_id, advance_type, start_time, end_time, organization_ids, summary,
          probability, rationale, involved_character_ids, resource_change, relationship_change,
          world_impact, canon_verdict, mainline_impact, payload, status, ai_request_log_id,
          created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '候选', NULL, ?, ?, NULL)
      `);
      const transaction = db.transaction(() => {
        for (const item of candidates) insert.run(
          item.id, item.projectId, item.advanceType, item.startTime, item.endTime, item.organizationIds,
          item.summary, item.probability, item.rationale, item.involvedCharacterIds, item.resourceChange,
          item.relationshipChange, item.worldImpact, item.canonVerdict, item.mainlineImpact, item.payload,
          timestamp, timestamp
        );
      });
      transaction();
      return NextResponse.json({ ok: true, candidates });
    }

    if (action === "resolveWorldSimulation") {
      const simulation = db.prepare("SELECT * FROM pending_world_simulations WHERE id = ? AND project_id = ? AND deleted_at IS NULL").get(body.id, project.id) as Row | undefined;
      if (!simulation) return NextResponse.json({ error: "候选事件不存在" }, { status: 404 });
      if (body.status === "拒绝") {
        db.prepare("UPDATE pending_world_simulations SET status = '已拒绝', updated_at = ? WHERE id = ?").run(timestamp, simulation.id);
        return NextResponse.json({ ok: true });
      }
      const editedSummary = String(body.summary || simulation.summary);
      const organizationId = String(simulation.organization_ids).split(",")[0];
      const eventId = stableId("org_event");
      const timelineId = stableId("timeline_event");
      const transaction = db.transaction(() => {
        db.prepare(`
          INSERT INTO organization_timeline_events (
            id, project_id, organization_id, timeline_event_id, event_type, occurred_at,
            chapter_id, title, description, resource_change, relationship_change, status,
            created_at, updated_at, deleted_at
          ) VALUES (?, ?, ?, ?, '自主推进', ?, NULL, ?, ?, ?, ?, '已确认', ?, ?, NULL)
        `).run(eventId, project.id, organizationId, timelineId, simulation.end_time, editedSummary.slice(0, 60), editedSummary, simulation.resource_change, simulation.relationship_change, timestamp, timestamp);
        db.prepare(`
          INSERT INTO timeline_events (
            id, project_id, name, timeline_type, world_timeline_id, calendar_system,
            start_time, end_time, precision, duration, time_confidence,
            organization_ids, cause, process, result, world_impact,
            organization_impact, canon_status, confidence, branch_id, faction_ids,
            created_at, updated_at, deleted_at
          ) VALUES (
            @id, @projectId, @name, '组织行动', 'world_timeline_current', '公历',
            @startTime, @endTime, '模糊', @duration, 70,
            @organizationIds, @cause, @process, @result, @worldImpact,
            @organizationImpact, '已确认正史', 70, 'timeline_main', @factionIds,
            @createdAt, @updatedAt, NULL
          )
        `).run({
          id: timelineId,
          projectId: project.id,
          name: editedSummary.slice(0, 60),
          startTime: simulation.start_time,
          endTime: simulation.end_time,
          duration: simulation.advance_type,
          organizationIds: organizationId,
          cause: simulation.rationale,
          process: editedSummary,
          result: editedSummary,
          worldImpact: simulation.world_impact,
          organizationImpact: simulation.resource_change,
          factionIds: organizationId,
          createdAt: timestamp,
          updatedAt: timestamp
        });
        db.prepare("UPDATE pending_world_simulations SET summary = ?, status = '已确认', updated_at = ? WHERE id = ?")
          .run(editedSummary, timestamp, simulation.id);
      });
      transaction();
      return NextResponse.json({ ok: true, timelineId, organizationTimelineEventId: eventId });
    }

    if (action === "runPromptTest") {
      const testCase = db.prepare(`
        SELECT * FROM prompt_test_cases
        WHERE id = ? AND project_id = ? AND deleted_at IS NULL
      `).get(String(body.testCaseId || ""), project.id) as Row | undefined;
      const profile = db.prepare(`
        SELECT * FROM ai_task_profiles
        WHERE id = ? AND project_id = ? AND deleted_at IS NULL AND enabled = 1
      `).get(String(body.taskProfileId || ""), project.id) as Row | undefined;
      if (!testCase || !profile) {
        return NextResponse.json({ error: "测试场景或任务角色不存在" }, { status: 404 });
      }
      const variantLabel = ["A", "B", "C"].includes(String(body.variantLabel)) ? String(body.variantLabel) : "A";
      const enabledModules = db.prepare(`
        SELECT id, category, priority FROM prompt_modules
        WHERE project_id = ? AND deleted_at IS NULL AND enabled = 1
        ORDER BY sort_order, priority DESC
      `).all(project.id) as Row[];
      const variantModuleIds = variantLabel === "A"
        ? enabledModules.map((item) => item.id)
        : variantLabel === "B"
          ? enabledModules.filter((item) => !["文风", "节奏"].includes(String(item.category)) || Number(item.priority) >= 70).map((item) => item.id)
          : enabledModules.filter((item) => Number(item.priority) >= 60 || ["安全", "一致性", "任务限制"].includes(String(item.category))).map((item) => item.id);
      const variantInstruction = variantLabel === "A"
        ? "保持项目默认模块组合。"
        : variantLabel === "B"
          ? "减少文风干预，优先场景逻辑与清晰推进。"
          : "优先一致性、角色知识隔离与作者控制权，表达保持克制。";
      const compilation = compilePrompt(db, {
        projectId: project.id,
        chapterId: project.current_chapter_id,
        taskType: testCase.task_type || profile.name,
        userRequest: `${testCase.scenario}\n\n预期遵守：${testCase.expected_rules}\n${variantInstruction}`,
        moduleIds: variantModuleIds
      });
      const started = Date.now();
      try {
        const result = await requestChat({
          ...connectionConfig(connection),
          requestTimeout: Number(profile.request_timeout),
          maxRetries: Number(profile.max_retries)
        }, {
          model: profile.model_id,
          messages: [{ role: "system", content: compilation.compiledPrompt }],
          temperature: Number(profile.temperature),
          top_p: Number(profile.top_p),
          presence_penalty: Number(profile.presence_penalty),
          frequency_penalty: Number(profile.frequency_penalty),
          max_tokens: Number(profile.max_output_tokens),
          stream: false,
          ...(profile.thinking_enabled
            ? { thinking: { type: "enabled" as const }, reasoning_effort: profile.reasoning_effort }
            : { thinking: { type: "disabled" as const } })
        });
        const assistant = extractAssistant(result.payload || {});
        const usage = assistant.usage as Row;
        const inputTokens = Number(usage.prompt_tokens || compilation.estimatedTokens);
        const outputTokens = Number(usage.completion_tokens || estimateTokens(assistant.content));
        const cost = estimateCost(profile.model_id, inputTokens, outputTokens, Number(usage.prompt_cache_hit_tokens || 0));
        const logId = insertLog(db, {
          projectId: project.id,
          chapterId: project.current_chapter_id,
          taskType: `预设测试 ${variantLabel}`,
          taskProfileId: profile.id,
          providerId: connection.provider_id,
          modelId: profile.model_id,
          moduleIds: compilation.moduleIds.join(","),
          inputTokens,
          outputTokens,
          cacheHitTokens: Number(usage.prompt_cache_hit_tokens || 0),
          estimatedCost: cost,
          durationMs: Date.now() - started,
          success: true,
          finishReason: assistant.finishReason,
          retryCount: result.retryCount,
          promptText: connection.save_prompt ? compilation.compiledPrompt : "",
          responseText: connection.save_response ? assistant.content : ""
        });
        const runId = stableId("prompt_test_run");
        db.prepare(`
          INSERT INTO prompt_test_runs (
            id, project_id, test_case_id, variant_label, task_profile_id,
            prompt_compilation_id, ai_request_log_id, result_text, input_tokens,
            output_tokens, estimated_cost, duration_ms, status, is_anonymous,
            created_at, updated_at, deleted_at
          ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, '已完成', 1, ?, ?, NULL)
        `).run(
          runId, project.id, testCase.id, variantLabel, profile.id, logId,
          assistant.content, inputTokens, outputTokens, cost, Date.now() - started,
          timestamp, timestamp
        );
        return NextResponse.json({ ok: true, runId, logId, content: assistant.content });
      } catch (error) {
        const detail = serializeError(error);
        const logId = insertLog(db, {
          projectId: project.id,
          chapterId: project.current_chapter_id,
          taskType: `预设测试 ${variantLabel}`,
          taskProfileId: profile.id,
          providerId: connection.provider_id,
          modelId: profile.model_id,
          inputTokens: compilation.estimatedTokens,
          durationMs: Date.now() - started,
          success: false,
          errorCode: detail.code,
          errorMessage: detail.friendly,
          promptText: connection.save_prompt ? compilation.compiledPrompt : ""
        });
        return NextResponse.json({ error: detail.friendly, detail, logId }, { status: 502 });
      }
    }

    if (action === "importPromptPreset") {
      const payload = body.payload as Row | undefined;
      if (!payload || payload.format !== "law-study-prompt-presets" || !Array.isArray(payload.modules)) {
        return NextResponse.json({ error: "提示词预设文件格式无效" }, { status: 400 });
      }
      if (payload.modules.length > 500) {
        return NextResponse.json({ error: "单次最多导入 500 个提示词模块" }, { status: 400 });
      }
      const conflictStrategy = ["overwrite", "copy", "skip"].includes(String(body.conflictStrategy))
        ? String(body.conflictStrategy)
        : "copy";
      const allowedModuleFields = [
        "name", "category", "content", "sort_order", "enabled", "applicable_scenes",
        "priority", "conflict_module_ids", "dependency_module_ids", "estimated_tokens",
        "is_project_default", "chapter_id", "allow_chapter_override"
      ];
      let imported = 0;
      let skipped = 0;
      const transaction = db.transaction(() => {
        for (const raw of payload.modules as Row[]) {
          const name = String(raw.name || "").trim();
          const content = String(raw.content || "").trim();
          if (!name || !content) { skipped += 1; continue; }
          const existing = db.prepare(`
            SELECT * FROM prompt_modules
            WHERE project_id = ? AND name = ? AND deleted_at IS NULL
          `).get(project.id, name) as Row | undefined;
          if (existing && conflictStrategy === "skip") { skipped += 1; continue; }
          const values = Object.fromEntries(
            allowedModuleFields.map((field) => [field, raw[field]]).filter(([, value]) => value !== undefined)
          ) as Row;
          values.name = existing && conflictStrategy === "copy" ? `${name}（导入副本）` : name;
          values.content = content;
          values.category = values.category || "导入";
          values.sort_order = Number(values.sort_order || 0);
          values.enabled = values.enabled === false ? 0 : 1;
          values.priority = Number(values.priority || 50);
          values.estimated_tokens = Number(values.estimated_tokens || estimateTokens(content));
          values.is_project_default = values.is_project_default ? 1 : 0;
          values.allow_chapter_override = values.allow_chapter_override === false ? 0 : 1;
          if (existing && conflictStrategy === "overwrite") {
            const keys = Object.keys(values);
            db.prepare(`UPDATE prompt_modules SET ${keys.map((key) => `"${key}" = @${key}`).join(",")}, version_number = version_number + 1, updated_at = @updated_at WHERE id = @id`)
              .run({ ...values, updated_at: timestamp, id: existing.id });
          } else {
            const row = {
              id: stableId("prompt_module"),
              project_id: project.id,
              version_number: 1,
              ...values,
              created_at: timestamp,
              updated_at: timestamp,
              deleted_at: null
            };
            const keys = Object.keys(row);
            db.prepare(`INSERT INTO prompt_modules (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(row);
          }
          imported += 1;
        }
      });
      transaction();
      return NextResponse.json({ ok: true, imported, skipped, conflictStrategy });
    }

    if (action === "clearLogs") {
      db.prepare("UPDATE ai_request_logs SET deleted_at = ?, updated_at = ? WHERE project_id = ? AND deleted_at IS NULL")
        .run(timestamp, timestamp, project.id);
      return NextResponse.json({ ok: true });
    }

    if (action === "updateLogAdoption") {
      db.prepare("UPDATE ai_request_logs SET adoption_status = ?, adopted_characters = ?, updated_at = ? WHERE id = ? AND project_id = ?")
        .run(String(body.status || "未决定"), Math.max(0, Number(body.adoptedCharacters || 0)), timestamp, body.id, project.id);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "未知 AI 操作" }, { status: 400 });
  } catch (error) {
    const detail = serializeError(error);
    return NextResponse.json({ error: detail.friendly || "AI 操作失败", detail }, { status: 500 });
  }
}
