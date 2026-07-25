import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/database";

export const dynamic = "force-dynamic";

const SYSTEM_PROJECT_ID = "__system__";
const emptyArrayKeys = [
  "volumes", "chapters", "world", "characters", "states", "knowledge", "relationships",
  "relationshipHistory", "abilities", "secrets", "rules", "ruleRelations", "ruleDerivations",
  "timeline", "timelineBranches", "foreshadowing", "plotlines", "locations", "items",
  "pending", "issues", "entityVersions", "worldConflicts", "chapterReferences",
  "narrativeAssertions", "aiCandidates", "organizations", "organizationPositions",
  "organizationMembers", "organizationStates", "organizationResources",
  "organizationRelationships", "organizationTimeline", "worldTimelines",
  "timelineDependencies", "timelineParticipants", "characterTimeline",
  "locationConnections", "travelRules", "abilityUsages", "itemStates",
  "pendingWorldSimulations", "consistencyExceptions", "aiRequestLogs",
  "promptCompilations", "promptTestCases", "promptTestRuns", "promptTestScores",
  "chapterContextPackages", "canonChanges", "generatorSessions",
  "externalReviewPackages", "externalReviewReports", "externalReviewSuggestions",
  "externalReviewTasks"
] as const;

export async function GET() {
  const db = getDatabase();
  const project = db.prepare("SELECT * FROM projects WHERE deleted_at IS NULL LIMIT 1").get();
  const systemList = (table: string, order = "updated_at DESC") =>
    db.prepare(`SELECT * FROM "${table}" WHERE deleted_at IS NULL AND project_id = ? ORDER BY ${order}`).all(SYSTEM_PROJECT_ID);
  if (!project) {
    return NextResponse.json({
      emptyWorkspace: true,
      project: null,
      dashboard: {
        words: 0, chapters: 0, characters: 0, worldEntries: 0,
        openForeshadowing: 0, timelineConflicts: 0, pending: 0,
        recent: [], recentFacts: [], plotlines: [], currentChapterOrder: 0
      },
      ...Object.fromEntries(emptyArrayKeys.map((key) => [key, []])),
      promptModules: systemList("prompt_modules", "sort_order ASC"),
      backups: db.prepare("SELECT * FROM backup_records WHERE deleted_at IS NULL ORDER BY created_at DESC").all(),
      aiProviders: systemList("ai_providers", "created_at ASC"),
      aiConnections: systemList("ai_connections", "created_at ASC"),
      aiModels: db.prepare("SELECT * FROM ai_models WHERE deleted_at IS NULL ORDER BY available DESC, model_id").all(),
      aiTaskProfiles: systemList("ai_task_profiles", "created_at ASC"),
      promptPresets: systemList("prompt_presets", "created_at ASC"),
      promptModuleVersions: db.prepare("SELECT * FROM prompt_module_versions WHERE deleted_at IS NULL ORDER BY module_id, version_number DESC").all(),
      generatorTemplates: systemList("generator_templates", "generator_type ASC, sort_order ASC"),
      ruleGenerationProfiles: systemList("rule_generation_profiles", "created_at ASC"),
      characterGenerationProfiles: systemList("character_generation_profiles", "created_at ASC"),
      organizationGenerationProfiles: systemList("organization_generation_profiles", "created_at ASC"),
      currentChapter: null
    });
  }
  const projectId = (project as { id: string }).id;

  const list = (table: string, order = "updated_at DESC") =>
    db.prepare(`SELECT * FROM "${table}" WHERE deleted_at IS NULL AND project_id = ? ORDER BY ${order}`).all(projectId);
  const count = (table: string) =>
    (db.prepare(`SELECT COUNT(*) AS count FROM "${table}" WHERE deleted_at IS NULL AND project_id = ?`).get(projectId) as { count: number }).count;
  const listWithSystem = (table: string, order = "updated_at DESC") =>
    db.prepare(`SELECT * FROM "${table}" WHERE deleted_at IS NULL AND project_id IN (?, ?) ORDER BY ${order}`).all(projectId, SYSTEM_PROJECT_ID);

  const chapters = list("chapters", "sort_order ASC") as Array<{ word_count: number; id: string }>;
  const currentChapterId = (project as { current_chapter_id: string }).current_chapter_id;
  const currentChapter = chapters.find((chapter) => chapter.id === currentChapterId) ?? chapters[0];
  const currentChapterOrder = (currentChapter as { sort_order?: number })?.sort_order ?? 1;

  const dashboard = {
    words: chapters.reduce((sum, chapter) => sum + chapter.word_count, 0),
    chapters: chapters.length,
    characters: count("characters"),
    worldEntries: count("world_entries"),
    openForeshadowing: (db.prepare("SELECT COUNT(*) AS count FROM foreshadowing WHERE deleted_at IS NULL AND project_id = ? AND status NOT IN ('已回收','废弃')").get(projectId) as { count: number }).count,
    timelineConflicts: (db.prepare("SELECT COUNT(*) AS count FROM consistency_issues WHERE deleted_at IS NULL AND project_id = ? AND issue_type = '时间线冲突' AND status = '待处理'").get(projectId) as { count: number }).count,
    pending: (db.prepare("SELECT COUNT(*) AS count FROM pending_extractions WHERE deleted_at IS NULL AND project_id = ? AND status = '待确认'").get(projectId) as { count: number }).count,
    recent: db.prepare(`
      SELECT id, title AS name, 'chapter' AS type, updated_at FROM chapters WHERE project_id = ? AND deleted_at IS NULL
      UNION ALL SELECT id, name, 'world', updated_at FROM world_entries WHERE project_id = ? AND deleted_at IS NULL
      UNION ALL SELECT id, name, 'character', updated_at FROM characters WHERE project_id = ? AND deleted_at IS NULL
      ORDER BY updated_at DESC LIMIT 6
    `).all(projectId, projectId, projectId),
    recentFacts: db.prepare("SELECT * FROM canon_facts WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 5").all(projectId),
    plotlines: db.prepare("SELECT * FROM plotlines WHERE project_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 4").all(projectId),
    currentChapterOrder
  };

  return NextResponse.json({
    project,
    dashboard,
    volumes: list("volumes", "sort_order ASC"),
    chapters,
    world: list("world_entries"),
    characters: list("characters"),
    states: db.prepare("SELECT * FROM character_states WHERE deleted_at IS NULL ORDER BY is_snapshot ASC, updated_at DESC").all(),
    knowledge: db.prepare("SELECT * FROM character_knowledge WHERE deleted_at IS NULL ORDER BY updated_at DESC").all(),
    relationships: db.prepare("SELECT * FROM character_relationships WHERE deleted_at IS NULL ORDER BY updated_at DESC").all(),
    relationshipHistory: db.prepare("SELECT * FROM relationship_history WHERE deleted_at IS NULL ORDER BY created_at DESC").all(),
    abilities: list("abilities", "name ASC"),
    secrets: list("secrets", "name ASC"),
    rules: list("rule_nodes", "name ASC"),
    ruleRelations: db.prepare("SELECT * FROM rule_relations WHERE deleted_at IS NULL ORDER BY created_at ASC").all(),
    ruleDerivations: list("rule_derivations", "updated_at DESC"),
    timeline: list("timeline_events", "start_time ASC"),
    timelineBranches: list("timeline_branches", "created_at ASC"),
    foreshadowing: list("foreshadowing"),
    plotlines: list("plotlines"),
    locations: list("locations", "name ASC"),
    items: list("items", "name ASC"),
    promptModules: listWithSystem("prompt_modules", "sort_order ASC"),
    pending: list("pending_extractions"),
    issues: list("consistency_issues", "CASE severity WHEN '阻断错误' THEN 0 WHEN '高风险' THEN 1 WHEN '中风险' THEN 2 WHEN '风格建议' THEN 3 ELSE 4 END, updated_at DESC"),
    backups: db.prepare("SELECT * FROM backup_records WHERE deleted_at IS NULL ORDER BY created_at DESC").all(),
    entityVersions: list("entity_versions", "created_at DESC"),
    worldConflicts: list("world_conflicts", "updated_at DESC"),
    chapterReferences: list("chapter_references", "created_at DESC"),
    narrativeAssertions: list("narrative_assertions", "chapter_order ASC, created_at ASC"),
    aiCandidates: list("ai_candidates", "created_at DESC"),
    organizations: list("organizations", "name ASC"),
    organizationPositions: db.prepare("SELECT * FROM organization_positions WHERE deleted_at IS NULL ORDER BY organization_id, level, created_at").all(),
    organizationMembers: db.prepare("SELECT * FROM organization_members WHERE deleted_at IS NULL ORDER BY organization_id, created_at").all(),
    organizationStates: db.prepare("SELECT * FROM organization_states WHERE deleted_at IS NULL ORDER BY occurred_at DESC").all(),
    organizationResources: db.prepare("SELECT * FROM organization_resources WHERE deleted_at IS NULL ORDER BY strategic_value DESC").all(),
    organizationRelationships: db.prepare("SELECT * FROM organization_relationships WHERE deleted_at IS NULL ORDER BY updated_at DESC").all(),
    organizationTimeline: list("organization_timeline_events", "occurred_at ASC"),
    worldTimelines: list("world_timelines", "created_at ASC"),
    timelineDependencies: list("timeline_dependencies", "created_at ASC"),
    timelineParticipants: list("timeline_participants", "created_at ASC"),
    characterTimeline: list("character_timeline_events", "occurred_at ASC"),
    locationConnections: list("location_connections", "created_at ASC"),
    travelRules: list("travel_rules", "created_at ASC"),
    abilityUsages: list("ability_usages", "occurred_at ASC"),
    itemStates: list("item_states", "occurred_at ASC"),
    pendingWorldSimulations: list("pending_world_simulations", "created_at DESC"),
    consistencyExceptions: list("consistency_exceptions", "created_at DESC"),
    aiProviders: listWithSystem("ai_providers", "created_at ASC"),
    aiConnections: listWithSystem("ai_connections", "created_at ASC"),
    aiModels: db.prepare("SELECT * FROM ai_models WHERE deleted_at IS NULL ORDER BY available DESC, model_id").all(),
    aiTaskProfiles: listWithSystem("ai_task_profiles", "created_at ASC"),
    aiRequestLogs: list("ai_request_logs", "created_at DESC"),
    promptPresets: listWithSystem("prompt_presets", "created_at ASC"),
    promptModuleVersions: db.prepare("SELECT * FROM prompt_module_versions WHERE deleted_at IS NULL ORDER BY module_id, version_number DESC").all(),
    promptCompilations: list("prompt_compilations", "created_at DESC"),
    promptTestCases: list("prompt_test_cases", "created_at ASC"),
    promptTestRuns: list("prompt_test_runs", "created_at DESC"),
    promptTestScores: db.prepare("SELECT * FROM prompt_test_scores WHERE deleted_at IS NULL ORDER BY created_at DESC").all(),
    chapterContextPackages: list("chapter_context_packages", "created_at DESC"),
    canonChanges: list("canon_changes", "created_at DESC"),
    generatorSessions: list("generator_sessions", "updated_at DESC"),
    generatorTemplates: listWithSystem("generator_templates", "generator_type ASC, sort_order ASC"),
    ruleGenerationProfiles: listWithSystem("rule_generation_profiles", "created_at ASC"),
    characterGenerationProfiles: listWithSystem("character_generation_profiles", "created_at ASC"),
    organizationGenerationProfiles: listWithSystem("organization_generation_profiles", "created_at ASC"),
    externalReviewPackages: list("external_review_packages", "created_at DESC"),
    externalReviewReports: list("external_review_reports", "created_at DESC"),
    externalReviewSuggestions: list("external_review_suggestions", "created_at DESC"),
    externalReviewTasks: list("external_review_tasks", "created_at DESC"),
    currentChapter
  });
}
