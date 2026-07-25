import { NextRequest, NextResponse } from "next/server";
import { getDatabase, nowIso, stableId } from "@/lib/database";
import { requestChat, safeJsonParse, type AIErrorInfo } from "@/lib/ai";
import { runConsistency } from "@/lib/consistency";
import {
  compileGeneratorPrompt,
  enforceLockedFields,
  generatorFields,
  normalizeCandidateResponse,
  normalizeGeneratorType,
  retrieveRelevantCanon,
  runGeneratorPreflight,
  type GeneratorType,
  type JsonMap
} from "@/lib/generator";

export const dynamic = "force-dynamic";

function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== "string") return (value as T) ?? fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function insertRow(table: string, row: Record<string, unknown>) {
  const db = getDatabase();
  const withAudit = { ...row, created_at: nowIso(), updated_at: nowIso(), deleted_at: null };
  const keys = Object.keys(withAudit);
  db.prepare(`INSERT INTO "${table}" (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(withAudit);
  return withAudit;
}

function projectIdFrom(body?: JsonMap) {
  if (body?.projectId) return String(body.projectId);
  const project = getDatabase().prepare("SELECT id FROM projects WHERE deleted_at IS NULL LIMIT 1").get() as { id: string } | undefined;
  if (!project) throw new Error("没有可用项目");
  return project.id;
}

function sessionBundle(sessionId: string) {
  const db = getDatabase();
  const session = db.prepare("SELECT * FROM generator_sessions WHERE id = ? AND deleted_at IS NULL").get(sessionId) as Record<string, unknown> | undefined;
  if (!session) throw new Error("生成会话不存在");
  const candidates = db.prepare("SELECT * FROM generator_candidates WHERE session_id = ? AND deleted_at IS NULL ORDER BY created_at").all(sessionId) as Array<Record<string, unknown>>;
  return {
    session,
    drafts: db.prepare("SELECT * FROM generator_drafts WHERE session_id = ? AND deleted_at IS NULL ORDER BY revision DESC").all(sessionId),
    lockedFields: db.prepare("SELECT * FROM generator_locked_fields WHERE session_id = ? AND deleted_at IS NULL").all(sessionId),
    candidates: candidates.map((candidate) => ({
      ...candidate,
      fields: db.prepare("SELECT * FROM generator_candidate_fields WHERE candidate_id = ? AND deleted_at IS NULL ORDER BY created_at").all(candidate.id)
    })),
    comparisons: db.prepare("SELECT * FROM generator_comparisons WHERE session_id = ? AND deleted_at IS NULL ORDER BY created_at DESC").all(sessionId),
    approvals: db.prepare("SELECT * FROM generator_approvals WHERE session_id = ? AND deleted_at IS NULL ORDER BY created_at DESC").all(sessionId),
    writebacks: db.prepare("SELECT * FROM generator_writebacks WHERE session_id = ? AND deleted_at IS NULL ORDER BY created_at DESC").all(sessionId),
    similarity: db.prepare("SELECT * FROM entity_similarity_reports WHERE session_id = ? AND deleted_at IS NULL ORDER BY created_at DESC").all(sessionId),
    balance: db.prepare("SELECT * FROM balance_analyses WHERE session_id = ? AND deleted_at IS NULL ORDER BY created_at DESC").all(sessionId),
    canonImpact: db.prepare("SELECT * FROM canon_impact_analyses WHERE session_id = ? AND deleted_at IS NULL ORDER BY created_at DESC").all(sessionId)
  };
}

function saveDraft(sessionId: string, draftData: JsonMap, note = "自动保存") {
  const db = getDatabase();
  const revision = Number((db.prepare("SELECT MAX(revision) AS revision FROM generator_drafts WHERE session_id = ?").get(sessionId) as { revision?: number }).revision || 0) + 1;
  db.prepare("UPDATE generator_drafts SET is_current = 0, updated_at = ? WHERE session_id = ? AND deleted_at IS NULL").run(nowIso(), sessionId);
  const row = insertRow("generator_drafts", {
    id: stableId("generator_draft"), session_id: sessionId, revision,
    draft_data: JSON.stringify(draftData), note, is_current: 1
  });
  db.prepare("UPDATE generator_sessions SET input_backbone = ?, updated_at = ? WHERE id = ?").run(JSON.stringify(draftData), nowIso(), sessionId);
  return row;
}

function updateFieldPolicy(sessionId: string, fieldKey: string, policy: string, value: unknown, label = "") {
  const db = getDatabase();
  const session = db.prepare("SELECT field_policies FROM generator_sessions WHERE id = ?").get(sessionId) as { field_policies: string };
  const policies = parseJson<Record<string, string>>(session.field_policies, {});
  policies[fieldKey] = policy;
  db.prepare("UPDATE generator_sessions SET field_policies = ?, updated_at = ? WHERE id = ?").run(JSON.stringify(policies), nowIso(), sessionId);
  const existing = db.prepare("SELECT id FROM generator_locked_fields WHERE session_id = ? AND field_key = ? AND deleted_at IS NULL").get(sessionId, fieldKey) as { id: string } | undefined;
  if (/锁定/.test(policy)) {
    if (existing) db.prepare("UPDATE generator_locked_fields SET field_label = ?, policy = ?, value_snapshot = ?, updated_at = ? WHERE id = ?").run(label, policy, String(value ?? ""), nowIso(), existing.id);
    else insertRow("generator_locked_fields", { id: stableId("generator_lock"), session_id: sessionId, field_key: fieldKey, field_label: label, policy, value_snapshot: String(value ?? "") });
  } else if (existing) {
    db.prepare("UPDATE generator_locked_fields SET deleted_at = ?, updated_at = ? WHERE id = ?").run(nowIso(), nowIso(), existing.id);
  }
}

function extractContent(payload: Record<string, unknown>) {
  const choices = payload.choices as Array<{ message?: { content?: string } }> | undefined;
  return String(choices?.[0]?.message?.content || "");
}

function getConnection(projectId: string, session: Record<string, unknown>) {
  const db = getDatabase();
  const connection = db.prepare(`
    SELECT c.*, p.base_url, p.proxy_url
    FROM ai_connections c JOIN ai_providers p ON p.id = c.provider_id
    WHERE c.project_id IN (?, '__system__') AND c.deleted_at IS NULL AND p.deleted_at IS NULL AND p.enabled = 1
    ORDER BY CASE WHEN c.project_id = ? THEN 0 ELSE 1 END, c.updated_at DESC LIMIT 1
  `).get(projectId, projectId) as Record<string, unknown> | undefined;
  if (!connection) throw new Error("尚未配置可用 AI 连接");
  const profile = session.task_profile_id
    ? db.prepare("SELECT * FROM ai_task_profiles WHERE id = ? AND deleted_at IS NULL").get(session.task_profile_id) as Record<string, unknown> | undefined
    : undefined;
  return {
    config: {
      baseUrl: String(connection.base_url),
      proxyUrl: String(connection.proxy_url || ""),
      requestTimeout: Number(profile?.request_timeout || connection.request_timeout || 180000),
      maxRetries: Number(profile?.max_retries ?? connection.max_retries ?? 2)
    },
    model: String(session.model_id || profile?.model_id || connection.default_model || "deepseek-chat"),
    profile
  };
}

function persistCandidates(session: Record<string, unknown>, raw: string, candidates: ReturnType<typeof normalizeCandidateResponse>) {
  const db = getDatabase();
  const type = normalizeGeneratorType(session.generator_type);
  const projectId = String(session.project_id);
  const backbone = parseJson<JsonMap>(session.input_backbone, {});
  const policies = parseJson<Record<string, string>>(session.field_policies, {});
  const knownIds = new Set<string>();
  for (const table of ["world_entries", "rule_nodes", "characters", "organizations", "locations", "items", "timeline_events", "foreshadowing"]) {
    const rows = db.prepare(`SELECT id FROM "${table}" WHERE project_id = ? AND deleted_at IS NULL`).all(projectId) as Array<{ id: string }>;
    rows.forEach((row) => knownIds.add(row.id));
  }
  const ids: string[] = [];
  const create = db.transaction(() => {
    candidates.forEach((candidate) => {
      const referenceIds = [
        ...candidate.canonReferences,
        ...candidate.relatedEntitySuggestions.flatMap((item) => typeof item === "string" ? [] : Object.entries(item)
          .filter(([key]) => /ids?$/i.test(key))
          .flatMap(([, value]) => String(value || "").split(",").map((id) => id.trim()).filter(Boolean)))
      ].filter((value) => /^[a-z][a-z0-9_:-]{5,}$/i.test(value));
      const missingIds = referenceIds.filter((id) => !knownIds.has(id));
      if (missingIds.length) candidate.possibleConflicts.push(`引用实体不存在：${[...new Set(missingIds)].join("、")}`);
      const enforced = enforceLockedFields(candidate, backbone, policies).candidate;
      const id = stableId("generator_candidate");
      ids.push(id);
      insertRow("generator_candidates", {
        id, session_id: session.id, variant_label: enforced.variantLabel, direction: enforced.direction,
        status: "候选", raw_response: raw, structured_result: JSON.stringify(enforced.generatedFields),
        assumptions: JSON.stringify(enforced.assumptions), canon_references: JSON.stringify(enforced.canonReferences),
        possible_conflicts: JSON.stringify(enforced.possibleConflicts), balance_risks: JSON.stringify(enforced.balanceRisks),
        timeline_impacts: JSON.stringify(enforced.timelineImpacts), related_entity_suggestions: JSON.stringify(enforced.relatedEntitySuggestions),
        foreshadowing_suggestions: JSON.stringify(enforced.foreshadowingSuggestions), questions_for_author: JSON.stringify(enforced.questionsForAuthor),
        confidence: enforced.confidence, ai_request_log_id: null
      });
      for (const definition of generatorFields[type]) {
        insertRow("generator_candidate_fields", {
          id: stableId("generator_field"), candidate_id: id, field_key: definition.key, field_label: definition.label,
          original_value: String(backbone[definition.key] ?? ""), candidate_value: enforced.generatedFields[definition.key] || "",
          source_basis: enforced.canonReferences.join("；"), conflict_status: enforced.possibleConflicts.some((item) => item.includes(definition.key) || item.includes(definition.label)) ? "有冲突" : "未发现",
          decision: /锁定/.test(policies[definition.key] || "") ? "已接受" : "待决定", edited_value: ""
        });
      }
    });
    insertRow("generator_comparisons", {
      id: stableId("generator_comparison"), session_id: session.id, candidate_ids: ids.join(","),
      comparison_data: JSON.stringify(candidates.map((item) => ({ label: item.variantLabel, direction: item.direction, confidence: item.confidence, risks: item.balanceRisks.length + item.possibleConflicts.length }))),
      selected_candidate_id: null
    });
  });
  create();
  return ids;
}

function finalFields(candidateId: string) {
  const rows = getDatabase().prepare("SELECT * FROM generator_candidate_fields WHERE candidate_id = ? AND deleted_at IS NULL").all(candidateId) as Array<Record<string, unknown>>;
  return Object.fromEntries(rows.filter((row) => row.decision === "已接受" || row.decision === "已编辑").map((row) => [
    String(row.field_key),
    String(row.decision === "已编辑" ? row.edited_value : row.candidate_value)
  ]));
}

function preflightAndPersist(session: Record<string, unknown>, candidateId: string) {
  const db = getDatabase();
  const projectId = String(session.project_id);
  const type = normalizeGeneratorType(session.generator_type);
  const fields = finalFields(candidateId);
  const backbone = parseJson<JsonMap>(session.input_backbone, {});
  const canon = retrieveRelevantCanon(db, projectId, backbone, String(session.relevant_entity_ids || "").split(",").filter(Boolean));
  const result = runGeneratorPreflight(type, fields, canon);
  const issues = result.issues;
  const affectedIds = [...new Set([
    ...String(session.relevant_entity_ids || "").split(",").filter(Boolean),
    String(backbone.targetId || "")
  ].filter(Boolean))];
  const affectedChapterIds = new Set<string>();
  const affectedTimelineIds = new Set<string>();
  const affectedForeshadowingIds = new Set<string>();
  for (const entityId of affectedIds) {
    const references = db.prepare("SELECT chapter_id FROM chapter_references WHERE entity_id = ? AND deleted_at IS NULL").all(entityId) as Array<{ chapter_id: string }>;
    references.forEach((row) => affectedChapterIds.add(row.chapter_id));
    const timelines = db.prepare(`
      SELECT id FROM timeline_events WHERE project_id = ? AND deleted_at IS NULL
      AND (participant_ids LIKE ? OR organization_ids LIKE ? OR rule_ids LIKE ? OR item_ids LIKE ?)
    `).all(projectId, `%${entityId}%`, `%${entityId}%`, `%${entityId}%`, `%${entityId}%`) as Array<{ id: string }>;
    timelines.forEach((row) => affectedTimelineIds.add(row.id));
    const links = db.prepare(`
      SELECT from_id,to_id FROM entity_links WHERE project_id = ? AND deleted_at IS NULL
      AND (from_id = ? OR to_id = ?)
    `).all(projectId, entityId, entityId) as Array<{ from_id: string; to_id: string }>;
    for (const link of links) {
      const otherId = link.from_id === entityId ? link.to_id : link.from_id;
      if (db.prepare("SELECT 1 FROM foreshadowing WHERE id = ? AND deleted_at IS NULL").get(otherId)) affectedForeshadowingIds.add(otherId);
    }
  }
  const impact = {
    affectedEntityIds: affectedIds,
    affectedChapterIds: [...affectedChapterIds],
    affectedTimelineIds: [...affectedTimelineIds],
    affectedForeshadowingIds: [...affectedForeshadowingIds]
  };
  insertRow("balance_analyses", {
    id: stableId("balance"), project_id: projectId, session_id: session.id, candidate_id: candidateId, entity_type: type,
    balance_score: result.score, risk_level: result.verdict, dimension_scores: JSON.stringify(result.dimensionScores),
    concrete_problems: JSON.stringify(issues), suggested_limits: JSON.stringify(issues.filter((item) => item.code.includes("cost") || item.code.includes("unbounded")).map((item) => item.suggestion)),
    suggested_counters: JSON.stringify(issues.filter((item) => item.code.includes("counter")).map((item) => item.suggestion)),
    suggested_story_costs: JSON.stringify(issues.filter((item) => item.code.includes("cost")).map((item) => item.suggestion))
  });
  if (result.similarity) insertRow("entity_similarity_reports", {
    id: stableId("similarity"), project_id: projectId, session_id: session.id, candidate_id: candidateId,
    entity_type: type, compared_entity_id: null, overall_score: result.similarity.score,
    dimension_scores: JSON.stringify({ semantic: result.similarity.score }),
    duplicate_risks: JSON.stringify(result.similarity.score >= 65 ? [`与“${result.similarity.name}”核心特征接近`] : []),
    differentiation_suggestions: JSON.stringify(result.similarity.score >= 65 ? ["调整目标、来源、口吻、机制或资源结构"] : [])
  });
  insertRow("canon_impact_analyses", {
    id: stableId("canon_impact"), project_id: projectId, session_id: session.id, candidate_id: candidateId,
    verdict: result.verdict, conflicts: JSON.stringify(issues), affected_entity_ids: impact.affectedEntityIds.join(","),
    affected_chapter_ids: impact.affectedChapterIds.join(","), affected_timeline_ids: impact.affectedTimelineIds.join(","), affected_foreshadowing_ids: impact.affectedForeshadowingIds.join(","),
    required_explanations: JSON.stringify(issues.filter((item) => item.severity === "阻断错误" || item.severity === "高风险").map((item) => item.suggestion))
  });
  return { ...result, fields, canon, impact };
}

const entityMap: Record<GeneratorType, { table: string; type: string; fields: Record<string, string> }> = {
  rule: {
    table: "rule_nodes", type: "rules", fields: {
      name: "name", surfaceAbility: "surface_ability", definition: "definition", entryPoint: "entry_point",
      conditions: "conditions", cost: "cost", cognitiveLimit: "cognitive_limit", hiddenTruth: "hidden_truth",
      evolution: "evolution", category: "category"
    }
  },
  character: {
    table: "characters", type: "characters", fields: {
      name: "name", aliases: "aliases", birthDate: "birth_date", age: "age", race: "race",
      birthLocationId: "birth_location_id", organizationIds: "organization_ids", identity: "identity", appearance: "appearance", personality: "personality",
      personalityOrigin: "personality_origin", valuesText: "values_text", moralBoundary: "moral_boundary",
      longGoal: "long_goal", fears: "fears", desires: "desires", flaws: "flaws", secrets: "secrets",
      abilities: "abilities", growthHistory: "growth_history", publicIdentity: "public_identity",
      trueIdentity: "true_identity", speechStyle: "speech_style", habits: "habits",
      oocForbidden: "ooc_forbidden", authorNote: "author_note"
    }
  },
  organization: {
    table: "organizations", type: "organizations", fields: {
      name: "name", aliases: "aliases", type: "type", foundedAt: "founded_at", founderIds: "founder_ids", goal: "goal", trueGoal: "true_goal",
      ideology: "ideology", culture: "culture", memberScale: "member_scale", entryRule: "entry_rule",
      exitRule: "exit_rule", discipline: "discipline", resourceSource: "resource_source", economy: "economy",
      military: "military", ruleTechnology: "rule_technology", intelligence: "intelligence", diplomacy: "diplomacy",
      currentCrisis: "current_crisis", longGoal: "long_goal", shortPlan: "short_plan", authorSecret: "author_secret"
    }
  }
};

function insertDynamic(table: string, row: Record<string, unknown>) {
  return insertRow(table, row);
}

function createPending(projectId: string, candidate: Record<string, unknown>, targetId: string, type: GeneratorType, fields: Record<string, unknown>) {
  const suggestions: Array<{ kind: string; value: unknown; target: string }> = [
    { kind: "关联实体建议", value: parseJson(candidate.related_entity_suggestions, []), target: "entity_links" },
    { kind: "伏笔建议", value: parseJson(candidate.foreshadowing_suggestions, []), target: "foreshadowing" },
    { kind: "时间线影响", value: parseJson(candidate.timeline_impacts, []), target: "timeline_events" }
  ];
  for (const suggestion of suggestions) {
    if (!Array.isArray(suggestion.value) || !suggestion.value.length) continue;
    insertRow("pending_extractions", {
      id: stableId("pending"), project_id: projectId, chapter_id: null, extraction_type: `生成器·${suggestion.kind}`,
      title: `${String(candidate.variant_label)} 方案的${suggestion.kind}`, content: JSON.stringify(suggestion.value),
      target_type: suggestion.target, status: "待确认", payload: JSON.stringify({ generatorType: type, targetId, suggestions: suggestion.value }),
      confidence: Number(candidate.confidence || 70), diff_text: "候选辅助记录；确认后才写入正史。"
    });
  }
  const fieldTargets: Record<GeneratorType, Array<[string, string, string]>> = {
    rule: [
      ["relatedRuleIds", "法则关系候选", "rule_relations"], ["socialUse", "世界生产影响候选", "world_entries"],
      ["foreshadowGoal", "法则伏笔候选", "foreshadowing"], ["storyConflict", "剧情冲突候选", "plotlines"]
    ],
    character: [
      ["abilities", "人物能力候选", "abilities"], ["relationshipCandidates", "人物双向关系候选", "character_relationships"],
      ["knowledgeBoundary", "人物知识边界候选", "character_knowledge"], ["secrets", "人物秘密候选", "secrets"],
      ["organizationIds", "组织成员身份候选", "organization_members"], ["dialogueExamples", "角色口吻模块候选", "prompt_modules"]
    ],
    organization: [
      ["powerStructure", "组织职位体系候选", "organization_positions"], ["internalFactions", "组织内部派系候选", "organization_positions"],
      ["memberCandidates", "组织成员候选", "organization_members"], ["ruleCandidates", "组织法则应用候选", "abilities"],
      ["foreshadowCandidates", "组织伏笔候选", "foreshadowing"]
    ]
  };
  for (const [fieldKey, title, targetType] of fieldTargets[type]) {
    const content = String(fields[fieldKey] || "").trim();
    if (!content) continue;
    insertRow("pending_extractions", {
      id: stableId("pending"), project_id: projectId, chapter_id: null, extraction_type: `生成器·${title}`,
      title: `${fields.name || candidate.variant_label}·${title}`, content, target_type: targetType,
      status: "待确认", payload: JSON.stringify({ generatorType: type, targetId, fieldKey, content }),
      confidence: Number(candidate.confidence || 70), diff_text: "由已确认主实体派生；仍需逐项确认后才创建关联实体。"
    });
  }
}

function commitWriteback(session: Record<string, unknown>, candidateId: string, allowRisk = false) {
  const db = getDatabase();
  const projectId = String(session.project_id);
  const type = normalizeGeneratorType(session.generator_type);
  const candidate = db.prepare("SELECT * FROM generator_candidates WHERE id = ? AND session_id = ? AND deleted_at IS NULL").get(candidateId, session.id) as Record<string, unknown> | undefined;
  if (!candidate) throw new Error("候选不存在");
  if (candidate.status === "已拒绝" || candidate.status === "平行候选" || candidate.status === "解析失败") {
    throw new Error(`“${candidate.status}”状态的候选不能写入正史`);
  }
  const undecided = Number((db.prepare("SELECT COUNT(*) AS count FROM generator_candidate_fields WHERE candidate_id = ? AND deleted_at IS NULL AND decision = '待决定'").get(candidateId) as { count: number }).count);
  if (undecided) throw new Error(`仍有 ${undecided} 个字段未逐项决定`);
  const check = preflightAndPersist(session, candidateId);
  if (check.verdict === "不可写回" && !allowRisk) throw new Error("一致性预检存在阻断错误；修正字段后再写回");
  const fields = check.fields;
  if (!String(fields.name || "").trim()) throw new Error("名称字段未接受，不能写回");
  const mapping = entityMap[type];
  const backbone = parseJson<JsonMap>(session.input_backbone, {});
  const existingTarget = String(backbone.targetId || "");
  const targetId = existingTarget || stableId(type);
  const stamp = nowIso();
  const created: Array<{ table: string; id: string }> = [];
  const versionIds: string[] = [];
  const timelineIds: string[] = [];
  const transaction = db.transaction(() => {
    const mapped = Object.fromEntries(Object.entries(mapping.fields).map(([source, target]) => [target, String(fields[source] ?? "")]));
    if (existingTarget) {
      const previous = db.prepare(`SELECT * FROM "${mapping.table}" WHERE id = ? AND project_id = ? AND deleted_at IS NULL`).get(existingTarget, projectId) as Record<string, unknown> | undefined;
      if (!previous) throw new Error("要扩展的正史实体不存在");
      const locked = db.prepare("SELECT field_key FROM generator_locked_fields WHERE session_id = ? AND deleted_at IS NULL").all(session.id) as Array<{ field_key: string }>;
      for (const row of locked) delete mapped[mapping.fields[row.field_key] || row.field_key];
      const versionId = stableId("entity_version");
      versionIds.push(versionId);
      insertRow("entity_versions", { id: versionId, project_id: projectId, entity_type: mapping.type, entity_id: existingTarget, version_number: Number((db.prepare("SELECT MAX(version_number) AS value FROM entity_versions WHERE entity_type = ? AND entity_id = ?").get(mapping.type, existingTarget) as { value?: number }).value || 0) + 1, snapshot: JSON.stringify(previous), change_note: "生成器写回前自动快照", source_chapter_id: null });
      const keys = Object.keys(mapped);
      db.prepare(`UPDATE "${mapping.table}" SET ${keys.map((key) => `"${key}" = @${key}`).join(",")}, updated_at = @updated_at WHERE id = @id`).run({ ...mapped, id: existingTarget, updated_at: stamp });
    } else {
      insertDynamic(mapping.table, { id: targetId, project_id: projectId, ...mapped });
      created.push({ table: mapping.table, id: targetId });
      const versionId = stableId("entity_version");
      versionIds.push(versionId);
      insertRow("entity_versions", { id: versionId, project_id: projectId, entity_type: mapping.type, entity_id: targetId, version_number: 1, snapshot: JSON.stringify({ id: targetId, project_id: projectId, ...mapped }), change_note: "由生成器确认写入", source_chapter_id: null });
    }
    if (type === "rule" && String(fields.derivationPath || "").trim()) {
      const derivationId = stableId("rule_derivation");
      insertRow("rule_derivations", {
        id: derivationId, project_id: projectId, base_rule_id: targetId, name: `${fields.name}·生成推导`,
        path_rule_ids: String(fields.derivationPath), required_understanding: String(fields.requiredUnderstanding || ""),
        effect: String(fields.surfaceAbility || ""), limitations: `${fields.conditions || ""}\n${fields.cognitiveLimit || ""}`,
        cost: String(fields.cost || ""), canon_verdict: check.verdict === "通过" ? "符合" : "需确认",
        balance_risk: JSON.stringify(check.issues), status: "已确认"
      });
      created.push({ table: "rule_derivations", id: derivationId });
    }
    const occurredAt = String(fields.timelineAnchor || fields.birthDate || fields.foundedAt || "");
    if (occurredAt) {
      const timelineId = stableId("timeline");
      timelineIds.push(timelineId);
      insertRow("timeline_events", {
        id: timelineId, project_id: projectId, name: `${fields.name}${type === "rule" ? "首次被发现" : type === "character" ? "出生／首次记录" : "建立"}`,
        timeline_type: type === "character" ? "人物生平" : type === "organization" ? "组织历史" : "世界历史",
        world_timeline_id: type === "character" ? "world_timeline_current" : "world_timeline_era", calendar_system: "公历",
        start_time: occurredAt, participant_ids: type === "character" ? targetId : "", organization_ids: type === "organization" ? targetId : "",
        rule_ids: type === "rule" ? targetId : "", cause: "生成器候选经作者确认", result: String(fields.definition || fields.identity || fields.goal || ""),
        canon_status: "已确认正史", branch_id: "timeline_main"
      });
      created.push({ table: "timeline_events", id: timelineId });
      if (type === "character") {
        const detailId = stableId("character_timeline");
        insertRow("character_timeline_events", { id: detailId, project_id: projectId, character_id: targetId, timeline_event_id: timelineId, event_type: "出生／首次记录", occurred_at: occurredAt, title: `${fields.name}出生／首次记录`, description: String(fields.growthHistory || ""), status: "已确认" });
        created.push({ table: "character_timeline_events", id: detailId });
      }
      if (type === "organization") {
        const detailId = stableId("organization_timeline");
        insertRow("organization_timeline_events", { id: detailId, project_id: projectId, organization_id: targetId, timeline_event_id: timelineId, event_type: "建立", occurred_at: occurredAt, title: `${fields.name}建立`, description: String(fields.goal || ""), resource_change: String(fields.resourceSource || ""), relationship_change: "", status: "已确认" });
        created.push({ table: "organization_timeline_events", id: detailId });
      }
    }
    createPending(projectId, candidate, targetId, type, fields);
    const writebackId = stableId("generator_writeback");
    insertRow("generator_writebacks", {
      id: writebackId, session_id: session.id, candidate_id: candidateId, target_type: mapping.type, target_id: targetId,
      final_payload: JSON.stringify(fields), created_entities: JSON.stringify(created), affected_entity_ids: targetId,
      affected_chapter_ids: "", affected_timeline_ids: timelineIds.join(","), affected_foreshadowing_ids: "",
      version_record_ids: versionIds.join(","), written_at: stamp, rollback_status: "未回滚", rolled_back_at: null
    });
    db.prepare("UPDATE generator_sessions SET status = '已写回', current_step = 9, updated_at = ? WHERE id = ?").run(stamp, session.id);
    db.prepare("UPDATE generator_candidates SET status = '已采用', updated_at = ? WHERE id = ?").run(stamp, candidateId);
    return writebackId;
  });
  const writebackId = transaction();
  const consistencyIssues = runConsistency(db, projectId);
  return { writebackId, targetId, created, check, consistencyIssueCount: consistencyIssues.length };
}

export async function GET(request: NextRequest) {
  try {
    const db = getDatabase();
    const sessionId = request.nextUrl.searchParams.get("sessionId");
    if (sessionId) return NextResponse.json(sessionBundle(sessionId));
    const projectId = projectIdFrom({ projectId: request.nextUrl.searchParams.get("projectId") || undefined });
    return NextResponse.json({
      sessions: db.prepare("SELECT * FROM generator_sessions WHERE project_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC").all(projectId),
      templates: db.prepare("SELECT * FROM generator_templates WHERE project_id IN (?, '__system__') AND deleted_at IS NULL ORDER BY generator_type, sort_order").all(projectId),
      profiles: {
        rule: db.prepare("SELECT * FROM rule_generation_profiles WHERE project_id IN (?, '__system__') AND deleted_at IS NULL").all(projectId),
        character: db.prepare("SELECT * FROM character_generation_profiles WHERE project_id IN (?, '__system__') AND deleted_at IS NULL").all(projectId),
        organization: db.prepare("SELECT * FROM organization_generation_profiles WHERE project_id IN (?, '__system__') AND deleted_at IS NULL").all(projectId)
      },
      roles: db.prepare("SELECT * FROM ai_task_profiles WHERE project_id IN (?, '__system__') AND deleted_at IS NULL AND role_key IN ('rule_architect','character_designer','character_psychology_auditor','organization_designer','setting_conflict_auditor','candidate_merger') ORDER BY created_at").all(projectId)
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "加载失败" }, { status: 400 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as JsonMap;
    const action = String(body.action || "");
    const db = getDatabase();
    const projectId = projectIdFrom(body);
    if (action === "createSession") {
      const type = normalizeGeneratorType(body.generatorType);
      const id = stableId("generator_session");
      const defaults: Record<GeneratorType, string> = { rule: "ai_role_rule_architect", character: "ai_role_character_designer", organization: "ai_role_organization_designer" };
      insertRow("generator_sessions", {
        id, project_id: projectId, generator_type: type, name: String(body.name || `未命名${type}生成`),
        mode: String(body.mode || "极简"), current_step: 1, status: "草稿",
        input_backbone: JSON.stringify(body.backbone || {}), field_policies: JSON.stringify(body.fieldPolicies || {}),
        relevant_entity_ids: String(body.relevantEntityIds || ""), selected_template_id: body.templateId || null,
        task_profile_id: String(body.taskProfileId || defaults[type]), model_id: String(body.modelId || ""),
        model_parameters: JSON.stringify(body.modelParameters || {}), prompt_version: "generator-v1", last_error: ""
      });
      saveDraft(id, (body.backbone || {}) as JsonMap, "创建会话");
      const initialPolicies = (body.fieldPolicies || {}) as Record<string, string>;
      for (const [fieldKey, policy] of Object.entries(initialPolicies)) {
        const definition = generatorFields[type].find((item) => item.key === fieldKey);
        updateFieldPolicy(id, fieldKey, policy, (body.backbone as JsonMap | undefined)?.[fieldKey], definition?.label || fieldKey);
      }
      return NextResponse.json(sessionBundle(id));
    }
    const sessionId = String(body.sessionId || "");
    const session = db.prepare("SELECT * FROM generator_sessions WHERE id = ? AND project_id = ? AND deleted_at IS NULL").get(sessionId, projectId) as Record<string, unknown> | undefined;
    if (!session && !["saveTemplate", "deleteTemplate"].includes(action)) throw new Error("生成会话不存在");
    if (action === "saveDraft") {
      saveDraft(sessionId, (body.backbone || {}) as JsonMap, String(body.note || "手动保存"));
      return NextResponse.json(sessionBundle(sessionId));
    }
    if (action === "setFieldPolicy") {
      updateFieldPolicy(sessionId, String(body.fieldKey), String(body.policy || "AI补全"), body.value, String(body.label || ""));
      return NextResponse.json(sessionBundle(sessionId));
    }
    if (action === "generate") {
      const backbone = (body.backbone || parseJson(session!.input_backbone, {})) as JsonMap;
      saveDraft(sessionId, backbone, "生成前自动保存");
      const type = normalizeGeneratorType(session!.generator_type);
      const policies = parseJson<Record<string, string>>(session!.field_policies, {});
      const selectedIds = String(body.relevantEntityIds || session!.relevant_entity_ids || "").split(",").filter(Boolean);
      const canon = retrieveRelevantCanon(db, projectId, backbone, selectedIds);
      const template = session!.selected_template_id ? db.prepare("SELECT * FROM generator_templates WHERE id = ? AND deleted_at IS NULL").get(session!.selected_template_id) as JsonMap | undefined : undefined;
      const count = Math.max(1, Math.min(3, Number(body.candidateCount) || 3));
      const prompt = compileGeneratorPrompt({ type, backbone, fieldPolicies: policies, relevantCanon: canon, candidateCount: count, template });
      const connection = getConnection(projectId, session!);
      let raw = "";
      let parsed: ReturnType<typeof normalizeCandidateResponse> | null = null;
      let parseError = "";
      for (let attempt = 0; attempt < 3 && !parsed; attempt++) {
        const response = await requestChat(connection.config, {
          model: connection.model,
          messages: [
            { role: "system", content: "你必须服从正史锁定与候选审批规则，只输出可解析 JSON。" },
            { role: "user", content: attempt === 0 ? prompt : `${prompt}\n\n上次 JSON 无法解析：${parseError}。请重新输出完整 JSON，不要解释。` }
          ],
          temperature: Number(connection.profile?.temperature || 0.7),
          max_tokens: Number(connection.profile?.max_output_tokens || 9000),
          stream: false,
          response_format: { type: "json_object" }
        });
        raw = extractContent(response.payload || {});
        const decoded = safeJsonParse<unknown>(raw);
        if (decoded.ok) {
          try { parsed = normalizeCandidateResponse(decoded.value, count); } catch (error) { parseError = error instanceof Error ? error.message : "候选结构无效"; }
        } else parseError = decoded.error;
      }
      if (!parsed) {
        const failedId = stableId("generator_candidate");
        insertRow("generator_candidates", { id: failedId, session_id: sessionId, variant_label: "解析失败", direction: "原始响应", status: "解析失败", raw_response: raw, structured_result: "{}", possible_conflicts: JSON.stringify([parseError]), confidence: 0 });
        db.prepare("UPDATE generator_sessions SET status = '生成失败', last_error = ?, updated_at = ? WHERE id = ?").run(`JSON 解析失败：${parseError}`, nowIso(), sessionId);
        throw new Error(`AI 返回内容已保留，但连续三次无法解析 JSON：${parseError}`);
      }
      persistCandidates(session!, raw, parsed);
      db.prepare("UPDATE generator_sessions SET status = '待审批', current_step = 5, last_error = '', relevant_entity_ids = ?, model_id = ?, updated_at = ? WHERE id = ?").run(selectedIds.join(","), connection.model, nowIso(), sessionId);
      return NextResponse.json({ ...sessionBundle(sessionId), relevantCanon: canon });
    }
    if (action === "regenerateField") {
      const candidateId = String(body.candidateId);
      const fieldKey = String(body.fieldKey);
      const sourceCandidate = db.prepare("SELECT * FROM generator_candidates WHERE id = ? AND session_id = ? AND deleted_at IS NULL").get(candidateId, sessionId) as Record<string, unknown> | undefined;
      const sourceFields = db.prepare("SELECT * FROM generator_candidate_fields WHERE candidate_id = ? AND deleted_at IS NULL").all(candidateId) as Array<Record<string, unknown>>;
      const sourceField = sourceFields.find((item) => item.field_key === fieldKey);
      if (!sourceCandidate || !sourceField) throw new Error("要重生成的候选字段不存在");
      const policies = parseJson<Record<string, string>>(session!.field_policies, {});
      if (/锁定|禁止/.test(policies[fieldKey] || "")) throw new Error("锁定或禁止生成字段不能单独重生成");
      const type = normalizeGeneratorType(session!.generator_type);
      const backbone = parseJson<JsonMap>(session!.input_backbone, {});
      const canon = retrieveRelevantCanon(db, projectId, backbone, String(session!.relevant_entity_ids || "").split(",").filter(Boolean));
      const connection = getConnection(projectId, session!);
      const fieldDefinition = generatorFields[type].find((item) => item.key === fieldKey);
      let raw = "";
      let nextValue = "";
      let parseError = "";
      for (let attempt = 0; attempt < 3 && !nextValue; attempt++) {
        const response = await requestChat(connection.config, {
          model: connection.model, stream: false, response_format: { type: "json_object" },
          temperature: Number(connection.profile?.temperature || 0.7),
          max_tokens: Math.min(3000, Number(connection.profile?.max_output_tokens || 3000)),
          messages: [
            { role: "system", content: "只重生成一个候选字段，不修改锁定主干，不新增其他核心设定。只输出 JSON。" },
            { role: "user", content: `生成器：${type}\n字段：${fieldDefinition?.label || fieldKey}\n作者主干：${JSON.stringify(backbone)}\n当前候选：${sourceCandidate.structured_result}\n相关正史：${JSON.stringify(canon)}\n输出 {"value":"新的字段值","basis":"依据","risks":["风险"]}。${attempt ? `上次解析失败：${parseError}` : ""}` }
          ]
        });
        raw = extractContent(response.payload || {});
        const decoded = safeJsonParse<{ value?: unknown }>(raw);
        if (decoded.ok) nextValue = String(decoded.value.value || "").trim();
        else parseError = decoded.error;
        if (!nextValue && !parseError) parseError = "value 为空";
      }
      if (!nextValue) throw new Error(`单字段重生成失败，原候选已保留：${parseError}`);
      const newCandidateId = stableId("generator_candidate");
      const clone = db.transaction(() => {
        insertRow("generator_candidates", {
          id: newCandidateId, session_id: sessionId, variant_label: `${sourceCandidate.variant_label}-R`,
          direction: `${sourceCandidate.direction}·单字段重生成`, status: "候选", raw_response: raw,
          structured_result: sourceCandidate.structured_result, assumptions: sourceCandidate.assumptions,
          canon_references: sourceCandidate.canon_references, possible_conflicts: sourceCandidate.possible_conflicts,
          balance_risks: sourceCandidate.balance_risks, timeline_impacts: sourceCandidate.timeline_impacts,
          related_entity_suggestions: sourceCandidate.related_entity_suggestions,
          foreshadowing_suggestions: sourceCandidate.foreshadowing_suggestions,
          questions_for_author: sourceCandidate.questions_for_author, confidence: sourceCandidate.confidence,
          ai_request_log_id: null
        });
        for (const field of sourceFields) {
          insertRow("generator_candidate_fields", {
            id: stableId("generator_field"), candidate_id: newCandidateId, field_key: field.field_key,
            field_label: field.field_label, original_value: field.original_value,
            candidate_value: field.field_key === fieldKey ? nextValue : field.candidate_value,
            source_basis: field.field_key === fieldKey ? `单字段重生成；原值：${field.candidate_value}` : field.source_basis,
            conflict_status: field.conflict_status, decision: field.field_key === fieldKey ? "待决定" : field.decision,
            edited_value: field.edited_value
          });
        }
      });
      clone();
      return NextResponse.json(sessionBundle(sessionId));
    }
    if (action === "fieldDecision") {
      const fieldId = String(body.fieldId);
      const field = db.prepare("SELECT * FROM generator_candidate_fields WHERE id = ? AND deleted_at IS NULL").get(fieldId) as Record<string, unknown> | undefined;
      if (!field) throw new Error("候选字段不存在");
      const decision = String(body.decision);
      if (!["已接受", "已拒绝", "已编辑", "待决定"].includes(decision)) throw new Error("字段决定无效");
      db.prepare("UPDATE generator_candidate_fields SET decision = ?, edited_value = ?, updated_at = ? WHERE id = ?").run(decision, String(body.editedValue ?? field.edited_value ?? ""), nowIso(), fieldId);
      insertRow("generator_approvals", { id: stableId("generator_approval"), session_id: sessionId, candidate_id: field.candidate_id, field_key: field.field_key, decision, final_value: decision === "已编辑" ? String(body.editedValue || "") : String(field.candidate_value || ""), decided_by: "本地作者" });
      return NextResponse.json(sessionBundle(sessionId));
    }
    if (action === "acceptAll") {
      const candidateId = String(body.candidateId);
      db.prepare("UPDATE generator_candidate_fields SET decision = '已接受', updated_at = ? WHERE candidate_id = ? AND deleted_at IS NULL AND decision = '待决定'").run(nowIso(), candidateId);
      insertRow("generator_approvals", { id: stableId("generator_approval"), session_id: sessionId, candidate_id: candidateId, field_key: "*", decision: "整案接受", final_value: "", decided_by: "本地作者" });
      return NextResponse.json(sessionBundle(sessionId));
    }
    if (action === "rejectCandidate" || action === "saveParallel") {
      const candidateId = String(body.candidateId);
      const status = action === "rejectCandidate" ? "已拒绝" : "平行候选";
      db.prepare("UPDATE generator_candidates SET status = ?, updated_at = ? WHERE id = ?").run(status, nowIso(), candidateId);
      insertRow("generator_approvals", { id: stableId("generator_approval"), session_id: sessionId, candidate_id: candidateId, field_key: "*", decision: status, final_value: "", decided_by: "本地作者" });
      return NextResponse.json(sessionBundle(sessionId));
    }
    if (action === "mergeCandidates") {
      const candidateIds = Array.isArray(body.candidateIds) ? body.candidateIds.map(String).slice(0, 3) : [];
      if (candidateIds.length < 2) throw new Error("至少选择两个候选进行融合");
      const placeholders = candidateIds.map(() => "?").join(",");
      const candidates = db.prepare(`SELECT * FROM generator_candidates WHERE session_id = ? AND id IN (${placeholders}) AND deleted_at IS NULL`).all(sessionId, ...candidateIds) as Array<Record<string, unknown>>;
      if (candidates.length !== candidateIds.length) throw new Error("部分候选不存在");
      const selections = (body.fieldSelections || {}) as Record<string, string>;
      const grouped = db.prepare(`SELECT * FROM generator_candidate_fields WHERE candidate_id IN (${placeholders}) AND deleted_at IS NULL`).all(...candidateIds) as Array<Record<string, unknown>>;
      const type = normalizeGeneratorType(session!.generator_type);
      const mergedId = stableId("generator_candidate");
      const merge = db.transaction(() => {
        insertRow("generator_candidates", {
          id: mergedId, session_id: sessionId, variant_label: "M", direction: "作者选定字段融合",
          status: "候选", raw_response: "", structured_result: "{}", assumptions: "[]",
          canon_references: JSON.stringify(candidateIds), possible_conflicts: "[]", balance_risks: "[]",
          timeline_impacts: "[]", related_entity_suggestions: "[]", foreshadowing_suggestions: "[]",
          questions_for_author: "[]", confidence: Math.round(candidates.reduce((total, item) => total + Number(item.confidence || 0), 0) / candidates.length),
          ai_request_log_id: null
        });
        for (const definition of generatorFields[type]) {
          const options = grouped.filter((field) => field.field_key === definition.key && (field.decision === "已接受" || field.decision === "已编辑"));
          const selected = options.find((field) => field.candidate_id === selections[definition.key]) || options[0];
          insertRow("generator_candidate_fields", {
            id: stableId("generator_field"), candidate_id: mergedId, field_key: definition.key, field_label: definition.label,
            original_value: String(selected?.original_value || ""), candidate_value: String(selected ? (selected.decision === "已编辑" ? selected.edited_value : selected.candidate_value) : ""),
            source_basis: selected ? `来自候选 ${selected.candidate_id}` : "没有已接受来源",
            conflict_status: options.length > 1 && new Set(options.map((item) => String(item.candidate_value))).size > 1 ? "需确认" : "未发现",
            decision: selected ? "已接受" : "待决定", edited_value: ""
          });
        }
        insertRow("generator_comparisons", {
          id: stableId("generator_comparison"), session_id: sessionId, candidate_ids: candidateIds.join(","),
          comparison_data: JSON.stringify({ mode: "作者选定字段融合", mergedId }), selected_candidate_id: mergedId
        });
      });
      merge();
      return NextResponse.json(sessionBundle(sessionId));
    }
    if (action === "preflight" || action === "previewWriteback") {
      const result = preflightAndPersist(session!, String(body.candidateId));
      return NextResponse.json({ ...result, bundle: sessionBundle(sessionId), previewOnly: action === "previewWriteback" });
    }
    if (action === "commitWriteback") {
      const result = commitWriteback(session!, String(body.candidateId), Boolean(body.allowRisk));
      return NextResponse.json({ ...result, bundle: sessionBundle(sessionId) });
    }
    if (action === "rollbackWriteback") {
      const writebackId = String(body.writebackId);
      const writeback = db.prepare("SELECT * FROM generator_writebacks WHERE id = ? AND session_id = ? AND deleted_at IS NULL").get(writebackId, sessionId) as Record<string, unknown> | undefined;
      if (!writeback) throw new Error("写回记录不存在");
      if (writeback.rollback_status === "已回滚") throw new Error("该写回已回滚");
      const entities = parseJson<Array<{ table: string; id: string }>>(writeback.created_entities, []);
      const stamp = nowIso();
      const rollback = db.transaction(() => {
        for (const entity of [...entities].reverse()) db.prepare(`UPDATE "${entity.table}" SET deleted_at = ?, updated_at = ? WHERE id = ?`).run(stamp, stamp, entity.id);
        const targetId = String(writeback.target_id || "");
        const versionIds = String(writeback.version_record_ids || "").split(",").filter(Boolean);
        if (!entities.some((item) => item.id === targetId) && versionIds.length) {
          const version = db.prepare("SELECT * FROM entity_versions WHERE id = ?").get(versionIds[0]) as Record<string, unknown> | undefined;
          if (version) {
            const snapshot = parseJson<Record<string, unknown>>(version.snapshot, {});
            const mapping = entityMap[normalizeGeneratorType(session!.generator_type)];
            const keys = Object.keys(snapshot).filter((key) => !["id", "created_at", "deleted_at"].includes(key));
            db.prepare(`UPDATE "${mapping.table}" SET ${keys.map((key) => `"${key}" = @${key}`).join(",")} WHERE id = @id`).run({ ...snapshot, id: targetId });
          }
        }
        db.prepare("UPDATE generator_writebacks SET rollback_status = '已回滚', rolled_back_at = ?, updated_at = ? WHERE id = ?").run(stamp, stamp, writebackId);
        db.prepare("UPDATE generator_sessions SET status = '已回滚', updated_at = ? WHERE id = ?").run(stamp, sessionId);
      });
      rollback();
      return NextResponse.json(sessionBundle(sessionId));
    }
    if (action === "saveTemplate") {
      const id = String(body.templateId || stableId("generator_template"));
      const existing = db.prepare("SELECT id FROM generator_templates WHERE id = ? AND project_id = ?").get(id, projectId);
      if (existing) db.prepare("UPDATE generator_templates SET name = ?, description = ?, default_backbone = ?, field_policies = ?, enabled = ?, updated_at = ?, deleted_at = NULL WHERE id = ?").run(String(body.name || "未命名模板"), String(body.description || ""), JSON.stringify(body.backbone || {}), JSON.stringify(body.fieldPolicies || {}), body.enabled === false ? 0 : 1, nowIso(), id);
      else insertRow("generator_templates", { id, project_id: projectId, generator_type: normalizeGeneratorType(body.generatorType), name: String(body.name || "未命名模板"), description: String(body.description || ""), default_backbone: JSON.stringify(body.backbone || {}), field_policies: JSON.stringify(body.fieldPolicies || {}), sort_order: Number(body.sortOrder || 999), enabled: body.enabled === false ? 0 : 1 });
      return NextResponse.json({ ok: true, id });
    }
    if (action === "deleteTemplate") {
      db.prepare("UPDATE generator_templates SET deleted_at = ?, updated_at = ? WHERE id = ? AND project_id = ?").run(nowIso(), nowIso(), String(body.templateId), projectId);
      return NextResponse.json({ ok: true });
    }
    throw new Error("未知生成器操作");
  } catch (error) {
    const detail = error as Partial<AIErrorInfo>;
    return NextResponse.json({
      error: detail.friendly || (error instanceof Error ? error.message : "操作失败"),
      technical: detail.technical || "", suggestions: detail.suggestions || []
    }, { status: 400 });
  }
}
