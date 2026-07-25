import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const audit = {
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  deletedAt: text("deleted_at")
};

export const projects = sqliteTable("projects", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  synopsis: text("synopsis").notNull().default(""),
  genre: text("genre").notNull().default("玄幻"),
  currentVolumeId: text("current_volume_id"),
  currentChapterId: text("current_chapter_id"),
  backupRetention: integer("backup_retention").notNull().default(10),
  lastAutoBackupAt: text("last_auto_backup_at"),
  expectedLength: integer("expected_length").notNull().default(0),
  language: text("language").notNull().default("zh-CN"),
  aiEnabled: integer("ai_enabled", { mode: "boolean" }).notNull().default(true),
  externalDesignImport: integer("external_design_import", { mode: "boolean" }).notNull().default(false),
  ...audit
});

export const volumes = sqliteTable("volumes", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  title: text("title").notNull(),
  summary: text("summary").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
  status: text("status").notNull().default("规划"),
  ...audit
});

export const chapters = sqliteTable("chapters", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  volumeId: text("volume_id").notNull(),
  title: text("title").notNull(),
  content: text("content").notNull().default(""),
  outline: text("outline").notNull().default(""),
  summary: text("summary").notNull().default(""),
  povCharacterId: text("pov_character_id"),
  storyTime: text("story_time").notNull().default(""),
  locationId: text("location_id"),
  plotGoal: text("plot_goal").notNull().default(""),
  conflict: text("conflict").notNull().default(""),
  mustHappen: text("must_happen").notNull().default(""),
  forbiddenReveal: text("forbidden_reveal").notNull().default(""),
  status: text("status").notNull().default("草稿"),
  sortOrder: integer("sort_order").notNull().default(0),
  wordCount: integer("word_count").notNull().default(0),
  isLocked: integer("is_locked", { mode: "boolean" }).notNull().default(false),
  outlineLayout: text("outline_layout").notNull().default("single"),
  involvedCharacterIds: text("involved_character_ids").notNull().default(""),
  involvedOrganizationIds: text("involved_organization_ids").notNull().default(""),
  involvedRuleIds: text("involved_rule_ids").notNull().default(""),
  involvedItemIds: text("involved_item_ids").notNull().default(""),
  involvedForeshadowingIds: text("involved_foreshadowing_ids").notNull().default(""),
  optionalEvents: text("optional_events").notNull().default(""),
  forbiddenEvents: text("forbidden_events").notNull().default(""),
  targetWords: integer("target_words").notNull().default(3000),
  pace: text("pace").notNull().default("适中"),
  writingStyle: text("writing_style").notNull().default("中文自然网文"),
  workflowStage: text("workflow_stage").notNull().default("章节规划"),
  auditStatus: text("audit_status").notNull().default("草稿"),
  ...audit
});

export const chapterVersions = sqliteTable("chapter_versions", {
  id: text("id").primaryKey(),
  chapterId: text("chapter_id").notNull(),
  content: text("content").notNull(),
  note: text("note").notNull().default("手动版本"),
  wordCount: integer("word_count").notNull().default(0),
  ...audit
});

export const chapterSummaries = sqliteTable("chapter_summaries", {
  id: text("id").primaryKey(),
  chapterId: text("chapter_id").notNull(),
  summary: text("summary").notNull(),
  facts: text("facts").notNull().default(""),
  ...audit
});

export const worldEntries = sqliteTable("world_entries", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  type: text("type").notNull(),
  brief: text("brief").notNull().default(""),
  description: text("description").notNull().default(""),
  tags: text("tags").notNull().default(""),
  keywords: text("keywords").notNull().default(""),
  firstChapterId: text("first_chapter_id"),
  isAbsolute: integer("is_absolute", { mode: "boolean" }).notNull().default(false),
  visibility: text("visibility").notNull().default("作者专用"),
  knownBy: text("known_by").notNull().default(""),
  unknownBy: text("unknown_by").notNull().default(""),
  authorNote: text("author_note").notNull().default(""),
  status: text("status").notNull().default("正史"),
  factKind: text("fact_kind").notNull().default("正史事实"),
  readerVisibility: text("reader_visibility").notNull().default("未揭露"),
  isLocked: integer("is_locked", { mode: "boolean" }).notNull().default(false),
  conflictState: text("conflict_state").notNull().default("无冲突"),
  lastAppearedChapterId: text("last_appeared_chapter_id"),
  lastAppearedOrder: integer("last_appeared_order").notNull().default(0),
  unusedThreshold: integer("unused_threshold").notNull().default(8),
  aliases: text("aliases").notNull().default(""),
  authorTruth: text("author_truth").notNull().default(""),
  source: text("source").notNull().default("作者设定"),
  evidence: text("evidence").notNull().default(""),
  ...audit
});

export const characters = sqliteTable("characters", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  aliases: text("aliases").notNull().default(""),
  birthDate: text("birth_date").notNull().default(""),
  birthLocationId: text("birth_location_id"),
  age: text("age").notNull().default(""),
  race: text("race").notNull().default("人类"),
  organizationIds: text("organization_ids").notNull().default(""),
  identity: text("identity").notNull().default(""),
  appearance: text("appearance").notNull().default(""),
  personality: text("personality").notNull().default(""),
  personalityOrigin: text("personality_origin").notNull().default(""),
  valuesText: text("values_text").notNull().default(""),
  moralBoundary: text("moral_boundary").notNull().default(""),
  longGoal: text("long_goal").notNull().default(""),
  fears: text("fears").notNull().default(""),
  desires: text("desires").notNull().default(""),
  flaws: text("flaws").notNull().default(""),
  secrets: text("secrets").notNull().default(""),
  abilities: text("abilities").notNull().default(""),
  combatStyle: text("combat_style").notNull().default(""),
  growthHistory: text("growth_history").notNull().default(""),
  publicIdentity: text("public_identity").notNull().default(""),
  trueIdentity: text("true_identity").notNull().default(""),
  speechStyle: text("speech_style").notNull().default(""),
  habits: text("habits").notNull().default(""),
  rolePrompt: text("role_prompt").notNull().default(""),
  oocForbidden: text("ooc_forbidden").notNull().default(""),
  authorNote: text("author_note").notNull().default(""),
  status: text("status").notNull().default("活跃"),
  ...audit
});

export const characterStates = sqliteTable("character_states", {
  id: text("id").primaryKey(),
  characterId: text("character_id").notNull(),
  chapterId: text("chapter_id"),
  currentTime: text("current_time").notNull().default(""),
  locationId: text("location_id"),
  physicalState: text("physical_state").notNull().default("正常"),
  injuries: text("injuries").notNull().default(""),
  fatigue: integer("fatigue").notNull().default(0),
  emotion: text("emotion").notNull().default(""),
  clothing: text("clothing").notNull().default(""),
  possessions: text("possessions").notNull().default(""),
  currentGoal: text("current_goal").notNull().default(""),
  task: text("task").notNull().default(""),
  currentPlan: text("current_plan").notNull().default(""),
  abilityState: text("ability_state").notNull().default(""),
  identityState: text("identity_state").notNull().default(""),
  organizationRank: text("organization_rank").notNull().default(""),
  relationshipState: text("relationship_state").notNull().default(""),
  misunderstandings: text("misunderstandings").notNull().default(""),
  suspicions: text("suspicions").notNull().default(""),
  promises: text("promises").notNull().default(""),
  debts: text("debts").notNull().default(""),
  hiddenAction: text("hidden_action").notNull().default(""),
  isSnapshot: integer("is_snapshot", { mode: "boolean" }).notNull().default(false),
  ...audit
});

export const characterKnowledge = sqliteTable("character_knowledge", {
  id: text("id").primaryKey(),
  characterId: text("character_id").notNull(),
  factId: text("fact_id"),
  content: text("content").notNull(),
  sourceType: text("source_type").notNull().default("亲眼所见"),
  confidence: integer("confidence").notNull().default(100),
  learnedChapterId: text("learned_chapter_id"),
  isFalse: integer("is_false", { mode: "boolean" }).notNull().default(false),
  knowledgeType: text("knowledge_type").notNull().default("已确认事实"),
  learnedAt: text("learned_at").notNull().default(""),
  learnedLocationId: text("learned_location_id"),
  learnedMethod: text("learned_method").notNull().default(""),
  sourceCharacterId: text("source_character_id"),
  isVerified: integer("is_verified", { mode: "boolean" }).notNull().default(false),
  isDenied: integer("is_denied", { mode: "boolean" }).notNull().default(false),
  authorNote: text("author_note").notNull().default(""),
  forgottenAtChapterId: text("forgotten_at_chapter_id"),
  deceptionSourceId: text("deception_source_id"),
  ...audit
});

export const characterRelationships = sqliteTable("character_relationships", {
  id: text("id").primaryKey(),
  fromCharacterId: text("from_character_id").notNull(),
  toCharacterId: text("to_character_id").notNull(),
  relationType: text("relation_type").notNull(),
  description: text("description").notNull().default(""),
  status: text("status").notNull().default("稳定"),
  sinceEventId: text("since_event_id"),
  reverseRelationType: text("reverse_relation_type").notNull().default(""),
  publicRelation: text("public_relation").notNull().default(""),
  trueRelation: text("true_relation").notNull().default(""),
  trust: integer("trust").notNull().default(50),
  intimacy: integer("intimacy").notNull().default(50),
  dependence: integer("dependence").notNull().default(0),
  fear: integer("fear").notNull().default(0),
  interestBond: text("interest_bond").notNull().default(""),
  unspokenFeeling: text("unspoken_feeling").notNull().default(""),
  sourceChapterId: text("source_chapter_id"),
  ...audit
});

export const abilities = sqliteTable("abilities", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  characterId: text("character_id"),
  ruleNodeId: text("rule_node_id"),
  stage: text("stage").notNull().default("认知"),
  description: text("description").notNull().default(""),
  conditions: text("conditions").notNull().default(""),
  cost: text("cost").notNull().default(""),
  learnedChapterId: text("learned_chapter_id"),
  ...audit
});

export const ruleNodes = sqliteTable("rule_nodes", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  surfaceAbility: text("surface_ability").notNull().default(""),
  definition: text("definition").notNull().default(""),
  entryPoint: text("entry_point").notNull().default(""),
  conditions: text("conditions").notNull().default(""),
  cost: text("cost").notNull().default(""),
  cognitiveLimit: text("cognitive_limit").notNull().default(""),
  hiddenTruth: text("hidden_truth").notNull().default(""),
  evolution: text("evolution").notNull().default(""),
  firstChapterId: text("first_chapter_id"),
  isPublic: integer("is_public", { mode: "boolean" }).notNull().default(false),
  category: text("category").notNull().default("基础法则"),
  level: integer("level").notNull().default(1),
  x: integer("x").notNull().default(80),
  y: integer("y").notNull().default(80),
  ...audit
});

export const ruleRelations = sqliteTable("rule_relations", {
  id: text("id").primaryKey(),
  fromRuleId: text("from_rule_id").notNull(),
  toRuleId: text("to_rule_id").notNull(),
  relationType: text("relation_type").notNull(),
  description: text("description").notNull().default(""),
  isHidden: integer("is_hidden", { mode: "boolean" }).notNull().default(false),
  ...audit
});

export const locations = sqliteTable("locations", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  parentId: text("parent_id"),
  type: text("type").notNull().default("地点"),
  description: text("description").notNull().default(""),
  coordinates: text("coordinates").notNull().default(""),
  ...audit
});

export const organizations = sqliteTable("organizations", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  aliases: text("aliases").notNull().default(""),
  type: text("type").notNull().default("势力"),
  foundedAt: text("founded_at").notNull().default(""),
  founderIds: text("founder_ids").notNull().default(""),
  headquartersLocationId: text("headquarters_location_id"),
  activityRegionIds: text("activity_region_ids").notNull().default(""),
  goal: text("goal").notNull().default(""),
  trueGoal: text("true_goal").notNull().default(""),
  ideology: text("ideology").notNull().default(""),
  memberScale: text("member_scale").notNull().default(""),
  culture: text("culture").notNull().default(""),
  emblem: text("emblem").notNull().default(""),
  slogan: text("slogan").notNull().default(""),
  entryRule: text("entry_rule").notNull().default(""),
  exitRule: text("exit_rule").notNull().default(""),
  discipline: text("discipline").notNull().default(""),
  resourceSource: text("resource_source").notNull().default(""),
  economy: text("economy").notNull().default(""),
  military: text("military").notNull().default(""),
  ruleTechnology: text("rule_technology").notNull().default(""),
  intelligence: text("intelligence").notNull().default(""),
  diplomacy: text("diplomacy").notNull().default(""),
  reputation: text("reputation").notNull().default(""),
  legitimacy: text("legitimacy").notNull().default(""),
  currentCrisis: text("current_crisis").notNull().default(""),
  longGoal: text("long_goal").notNull().default(""),
  shortPlan: text("short_plan").notNull().default(""),
  authorSecret: text("author_secret").notNull().default(""),
  status: text("status").notNull().default("运作中"),
  description: text("description").notNull().default(""),
  ...audit
});

export const items = sqliteTable("items", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  ownerCharacterId: text("owner_character_id"),
  status: text("status").notNull().default("完好"),
  acquiredEventId: text("acquired_event_id"),
  description: text("description").notNull().default(""),
  ...audit
});

export const timelineEvents = sqliteTable("timeline_events", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  timelineType: text("timeline_type").notNull().default("主线剧情"),
  worldTimelineId: text("world_timeline_id"),
  calendarSystem: text("calendar_system").notNull().default("公历"),
  startTime: text("start_time").notNull(),
  endTime: text("end_time").notNull().default(""),
  precision: text("precision").notNull().default("日"),
  duration: text("duration").notNull().default(""),
  timeConfidence: integer("time_confidence").notNull().default(100),
  locationId: text("location_id"),
  participantIds: text("participant_ids").notNull().default(""),
  organizationIds: text("organization_ids").notNull().default(""),
  ruleIds: text("rule_ids").notNull().default(""),
  itemIds: text("item_ids").notNull().default(""),
  cause: text("cause").notNull().default(""),
  process: text("process").notNull().default(""),
  result: text("result").notNull().default(""),
  worldImpact: text("world_impact").notNull().default(""),
  characterImpact: text("character_impact").notNull().default(""),
  organizationImpact: text("organization_impact").notNull().default(""),
  isPublic: integer("is_public", { mode: "boolean" }).notNull().default(false),
  isForeshadowing: integer("is_foreshadowing", { mode: "boolean" }).notNull().default(false),
  sourceChapterId: text("source_chapter_id"),
  foreshadowingIds: text("foreshadowing_ids").notNull().default(""),
  authorTruth: text("author_truth").notNull().default(""),
  canonStatus: text("canon_status").notNull().default("已确认正史"),
  confidence: integer("confidence").notNull().default(100),
  branchId: text("branch_id").notNull().default("timeline_main"),
  dependencyIds: text("dependency_ids").notNull().default(""),
  relativeToEventId: text("relative_to_event_id"),
  relativeOffset: text("relative_offset").notNull().default(""),
  factionIds: text("faction_ids").notNull().default(""),
  isHidden: integer("is_hidden", { mode: "boolean" }).notNull().default(false),
  isAbandoned: integer("is_abandoned", { mode: "boolean" }).notNull().default(false),
  ...audit
});

export const plotlines = sqliteTable("plotlines", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  type: text("type").notNull().default("主线"),
  stage: text("stage").notNull().default("铺垫"),
  goal: text("goal").notNull().default(""),
  obstacle: text("obstacle").notNull().default(""),
  turningPoint: text("turning_point").notNull().default(""),
  climax: text("climax").notNull().default(""),
  ending: text("ending").notNull().default(""),
  chapterIds: text("chapter_ids").notNull().default(""),
  characterIds: text("character_ids").notNull().default(""),
  ...audit
});

export const foreshadowing = sqliteTable("foreshadowing", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  surface: text("surface").notNull().default(""),
  meaning: text("meaning").notNull().default(""),
  plantedChapterId: text("planted_chapter_id"),
  strengthenedChapterIds: text("strengthened_chapter_ids").notNull().default(""),
  plannedPayoffChapterId: text("planned_payoff_chapter_id"),
  actualPayoffChapterId: text("actual_payoff_chapter_id"),
  readerUnderstanding: text("reader_understanding").notNull().default(""),
  characterUnderstanding: text("character_understanding").notNull().default(""),
  status: text("status").notNull().default("计划"),
  payoffMethod: text("payoff_method").notNull().default(""),
  lastMentionChapter: integer("last_mention_chapter").notNull().default(0),
  ...audit
});

export const canonFacts = sqliteTable("canon_facts", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  subjectType: text("subject_type").notNull(),
  subjectId: text("subject_id"),
  predicate: text("predicate").notNull(),
  value: text("value").notNull(),
  sourceChapterId: text("source_chapter_id"),
  certainty: text("certainty").notNull().default("绝对"),
  ...audit
});

export const secrets = sqliteTable("secrets", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  truth: text("truth").notNull(),
  knownBy: text("known_by").notNull().default(""),
  revealChapterId: text("reveal_chapter_id"),
  ...audit
});

export const tags = sqliteTable("tags", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  color: text("color").notNull().default("#5e7d8d"),
  ...audit
});

export const entityLinks = sqliteTable("entity_links", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  fromType: text("from_type").notNull(),
  fromId: text("from_id").notNull(),
  toType: text("to_type").notNull(),
  toId: text("to_id").notNull(),
  relationType: text("relation_type").notNull().default("关联"),
  ...audit
});

export const writingPresets = sqliteTable("writing_presets", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  style: text("style").notNull().default(""),
  targetWords: integer("target_words").notNull().default(3000),
  pace: text("pace").notNull().default("适中"),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  ...audit
});

export const promptModules = sqliteTable("prompt_modules", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  category: text("category").notNull().default("写作"),
  content: text("content").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  applicableScenes: text("applicable_scenes").notNull().default("通用"),
  priority: integer("priority").notNull().default(50),
  conflictModuleIds: text("conflict_module_ids").notNull().default(""),
  dependencyModuleIds: text("dependency_module_ids").notNull().default(""),
  estimatedTokens: integer("estimated_tokens").notNull().default(0),
  isProjectDefault: integer("is_project_default", { mode: "boolean" }).notNull().default(true),
  chapterId: text("chapter_id"),
  versionNumber: integer("version_number").notNull().default(1),
  allowChapterOverride: integer("allow_chapter_override", { mode: "boolean" }).notNull().default(true),
  ...audit
});

export const consistencyIssues = sqliteTable("consistency_issues", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  issueType: text("issue_type").notNull(),
  severity: text("severity").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  chapterId: text("chapter_id"),
  entityType: text("entity_type"),
  entityId: text("entity_id"),
  suggestion: text("suggestion").notNull().default(""),
  status: text("status").notNull().default("待处理"),
  evidence: text("evidence").notNull().default(""),
  possibleCause: text("possible_cause").notNull().default(""),
  relatedChapterIds: text("related_chapter_ids").notNull().default(""),
  relatedEntityIds: text("related_entity_ids").notNull().default(""),
  locationHint: text("location_hint").notNull().default(""),
  exceptionReason: text("exception_reason").notNull().default(""),
  ...audit
});

export const pendingExtractions = sqliteTable("pending_extractions", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  chapterId: text("chapter_id"),
  extractionType: text("extraction_type").notNull(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  targetType: text("target_type").notNull().default("canon_facts"),
  status: text("status").notNull().default("待确认"),
  payload: text("payload").notNull().default("{}"),
  confidence: integer("confidence").notNull().default(70),
  diffText: text("diff_text").notNull().default(""),
  ...audit
});

export const backupRecords = sqliteTable("backup_records", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  fileName: text("file_name").notNull(),
  filePath: text("file_path").notNull(),
  size: integer("size").notNull().default(0),
  note: text("note").notNull().default(""),
  backupType: text("backup_type").notNull().default("手动"),
  checksum: text("checksum").notNull().default(""),
  validationStatus: text("validation_status").notNull().default("有效"),
  ...audit
});

export const entityVersions = sqliteTable("entity_versions", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  versionNumber: integer("version_number").notNull(),
  snapshot: text("snapshot").notNull(),
  changeNote: text("change_note").notNull().default("修改前自动快照"),
  sourceChapterId: text("source_chapter_id"),
  ...audit
});

export const worldConflicts = sqliteTable("world_conflicts", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  leftEntryId: text("left_entry_id").notNull(),
  rightEntryId: text("right_entry_id").notNull(),
  description: text("description").notNull(),
  evidence: text("evidence").notNull().default(""),
  resolution: text("resolution").notNull().default(""),
  status: text("status").notNull().default("待处理"),
  ...audit
});

export const chapterReferences = sqliteTable("chapter_references", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  chapterId: text("chapter_id").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  snippet: text("snippet").notNull(),
  startOffset: integer("start_offset").notNull().default(0),
  endOffset: integer("end_offset").notNull().default(0),
  relationType: text("relation_type").notNull().default("正文引用"),
  ...audit
});

export const relationshipHistory = sqliteTable("relationship_history", {
  id: text("id").primaryKey(),
  relationshipId: text("relationship_id").notNull(),
  chapterId: text("chapter_id"),
  eventId: text("event_id"),
  changeSummary: text("change_summary").notNull(),
  beforeSnapshot: text("before_snapshot").notNull().default("{}"),
  afterSnapshot: text("after_snapshot").notNull().default("{}"),
  ...audit
});

export const timelineBranches = sqliteTable("timeline_branches", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  status: text("status").notNull().default("使用中"),
  color: text("color").notNull().default("#58b8b5"),
  ...audit
});

export const narrativeAssertions = sqliteTable("narrative_assertions", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  chapterId: text("chapter_id"),
  chapterOrder: integer("chapter_order").notNull().default(0),
  subjectType: text("subject_type").notNull(),
  subjectId: text("subject_id").notNull(),
  assertionType: text("assertion_type").notNull(),
  value: text("value").notNull(),
  relatedId: text("related_id"),
  occurredAt: text("occurred_at").notNull().default(""),
  locationId: text("location_id"),
  evidenceQuote: text("evidence_quote").notNull().default(""),
  status: text("status").notNull().default("已确认"),
  ...audit
});

export const ruleDerivations = sqliteTable("rule_derivations", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  baseRuleId: text("base_rule_id").notNull(),
  characterId: text("character_id"),
  pathRuleIds: text("path_rule_ids").notNull(),
  requiredUnderstanding: text("required_understanding").notNull().default(""),
  effect: text("effect").notNull().default(""),
  limitations: text("limitations").notNull().default(""),
  cost: text("cost").notNull().default(""),
  canonVerdict: text("canon_verdict").notNull().default("待检查"),
  balanceRisk: text("balance_risk").notNull().default("中"),
  status: text("status").notNull().default("候选"),
  ...audit
});

export const aiCandidates = sqliteTable("ai_candidates", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  chapterId: text("chapter_id").notNull(),
  operation: text("operation").notNull(),
  sourceContent: text("source_content").notNull(),
  candidateContent: text("candidate_content").notNull(),
  diffText: text("diff_text").notNull().default(""),
  status: text("status").notNull().default("候选"),
  ...audit
});

export const aiProviders = sqliteTable("ai_providers", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  providerType: text("provider_type").notNull().default("DeepSeek"),
  baseUrl: text("base_url").notNull().default("https://api.deepseek.com"),
  proxyUrl: text("proxy_url").notNull().default(""),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  ...audit
});

export const aiConnections = sqliteTable("ai_connections", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  providerId: text("provider_id").notNull(),
  keyRef: text("key_ref").notNull().default("DEEPSEEK_API_KEY"),
  keyMask: text("key_mask").notNull().default("未设置"),
  defaultModel: text("default_model").notNull().default("deepseek-v4-flash"),
  requestTimeout: integer("request_timeout").notNull().default(120000),
  maxRetries: integer("max_retries").notNull().default(2),
  streamEnabled: integer("stream_enabled", { mode: "boolean" }).notNull().default(true),
  savePrompt: integer("save_prompt", { mode: "boolean" }).notNull().default(false),
  saveResponse: integer("save_response", { mode: "boolean" }).notNull().default(false),
  lastStatus: text("last_status").notNull().default("未测试"),
  lastError: text("last_error").notNull().default(""),
  lastConnectedAt: text("last_connected_at"),
  ...audit
});

export const aiModels = sqliteTable("ai_models", {
  id: text("id").primaryKey(),
  providerId: text("provider_id").notNull(),
  modelId: text("model_id").notNull(),
  displayName: text("display_name").notNull(),
  ownedBy: text("owned_by").notNull().default(""),
  supportsThinking: integer("supports_thinking", { mode: "boolean" }).notNull().default(true),
  supportsJson: integer("supports_json", { mode: "boolean" }).notNull().default(true),
  supportsStreaming: integer("supports_streaming", { mode: "boolean" }).notNull().default(true),
  contextWindow: integer("context_window").notNull().default(0),
  maxOutputTokens: integer("max_output_tokens").notNull().default(8192),
  isManual: integer("is_manual", { mode: "boolean" }).notNull().default(false),
  available: integer("available", { mode: "boolean" }).notNull().default(true),
  ...audit
});

export const aiTaskProfiles = sqliteTable("ai_task_profiles", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  roleKey: text("role_key").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  modelId: text("model_id").notNull().default("deepseek-v4-flash"),
  thinkingEnabled: integer("thinking_enabled", { mode: "boolean" }).notNull().default(false),
  reasoningEffort: text("reasoning_effort").notNull().default("medium"),
  maxOutputTokens: integer("max_output_tokens").notNull().default(4096),
  temperature: text("temperature").notNull().default("1.0"),
  topP: text("top_p").notNull().default("1"),
  presencePenalty: text("presence_penalty").notNull().default("0"),
  frequencyPenalty: text("frequency_penalty").notNull().default("0"),
  stopSequences: text("stop_sequences").notNull().default(""),
  streamEnabled: integer("stream_enabled", { mode: "boolean" }).notNull().default(true),
  jsonOutput: integer("json_output", { mode: "boolean" }).notNull().default(false),
  requestTimeout: integer("request_timeout").notNull().default(120000),
  maxRetries: integer("max_retries").notNull().default(2),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  ...audit
});

export const aiRequestLogs = sqliteTable("ai_request_logs", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  chapterId: text("chapter_id"),
  taskType: text("task_type").notNull(),
  taskProfileId: text("task_profile_id"),
  providerId: text("provider_id"),
  modelId: text("model_id").notNull(),
  promptVersion: text("prompt_version").notNull().default(""),
  moduleIds: text("module_ids").notNull().default(""),
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  cacheHitTokens: integer("cache_hit_tokens").notNull().default(0),
  estimatedCost: text("estimated_cost").notNull().default("0"),
  durationMs: integer("duration_ms").notNull().default(0),
  success: integer("success", { mode: "boolean" }).notNull().default(false),
  finishReason: text("finish_reason").notNull().default(""),
  errorCode: text("error_code").notNull().default(""),
  errorMessage: text("error_message").notNull().default(""),
  retryCount: integer("retry_count").notNull().default(0),
  adoptionStatus: text("adoption_status").notNull().default("未决定"),
  adoptedCharacters: integer("adopted_characters").notNull().default(0),
  promptText: text("prompt_text").notNull().default(""),
  responseText: text("response_text").notNull().default(""),
  ...audit
});

export const promptPresets = sqliteTable("prompt_presets", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  taskTypes: text("task_types").notNull().default("通用"),
  moduleIds: text("module_ids").notNull().default(""),
  isDefault: integer("is_default", { mode: "boolean" }).notNull().default(false),
  versionNumber: integer("version_number").notNull().default(1),
  ...audit
});

export const promptModuleVersions = sqliteTable("prompt_module_versions", {
  id: text("id").primaryKey(),
  moduleId: text("module_id").notNull(),
  versionNumber: integer("version_number").notNull(),
  name: text("name").notNull(),
  content: text("content").notNull(),
  snapshot: text("snapshot").notNull().default("{}"),
  changeNote: text("change_note").notNull().default("手动版本"),
  ...audit
});

export const promptCompilations = sqliteTable("prompt_compilations", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  chapterId: text("chapter_id"),
  taskType: text("task_type").notNull(),
  taskProfileId: text("task_profile_id"),
  presetId: text("preset_id"),
  moduleIds: text("module_ids").notNull().default(""),
  compiledPrompt: text("compiled_prompt").notNull(),
  estimatedTokens: integer("estimated_tokens").notNull().default(0),
  conflictReport: text("conflict_report").notNull().default(""),
  versionNumber: integer("version_number").notNull().default(1),
  ...audit
});

export const promptTestCases = sqliteTable("prompt_test_cases", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  scenario: text("scenario").notNull(),
  expectedRules: text("expected_rules").notNull().default(""),
  taskType: text("task_type").notNull().default("正文写手"),
  ...audit
});

export const promptTestRuns = sqliteTable("prompt_test_runs", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  testCaseId: text("test_case_id").notNull(),
  variantLabel: text("variant_label").notNull(),
  taskProfileId: text("task_profile_id"),
  promptCompilationId: text("prompt_compilation_id"),
  aiRequestLogId: text("ai_request_log_id"),
  resultText: text("result_text").notNull().default(""),
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  estimatedCost: text("estimated_cost").notNull().default("0"),
  durationMs: integer("duration_ms").notNull().default(0),
  status: text("status").notNull().default("待运行"),
  isAnonymous: integer("is_anonymous", { mode: "boolean" }).notNull().default(true),
  ...audit
});

export const promptTestScores = sqliteTable("prompt_test_scores", {
  id: text("id").primaryKey(),
  runId: text("run_id").notNull(),
  scorerType: text("scorer_type").notNull().default("人工"),
  dimension: text("dimension").notNull(),
  score: integer("score").notNull().default(0),
  note: text("note").notNull().default(""),
  ...audit
});

export const chapterContextPackages = sqliteTable("chapter_context_packages", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  chapterId: text("chapter_id").notNull(),
  taskType: text("task_type").notNull().default("正文写作"),
  sections: text("sections").notNull().default("[]"),
  includedEntityIds: text("included_entity_ids").notNull().default(""),
  estimatedTokens: integer("estimated_tokens").notNull().default(0),
  containsAuthorSecrets: integer("contains_author_secrets", { mode: "boolean" }).notNull().default(false),
  versionNumber: integer("version_number").notNull().default(1),
  ...audit
});

export const canonChanges = sqliteTable("canon_changes", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  sourceType: text("source_type").notNull(),
  sourceChapterId: text("source_chapter_id"),
  aiRequestLogId: text("ai_request_log_id"),
  fieldName: text("field_name").notNull(),
  oldValue: text("old_value").notNull().default(""),
  newValue: text("new_value").notNull().default(""),
  confirmedBy: text("confirmed_by").notNull().default("本地作者"),
  confirmedAt: text("confirmed_at").notNull(),
  rollbackPayload: text("rollback_payload").notNull().default("{}"),
  reversible: integer("reversible", { mode: "boolean" }).notNull().default(true),
  ...audit
});

export const characterTimelineEvents = sqliteTable("character_timeline_events", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  characterId: text("character_id").notNull(),
  timelineEventId: text("timeline_event_id"),
  eventType: text("event_type").notNull(),
  occurredAt: text("occurred_at").notNull(),
  locationId: text("location_id"),
  chapterId: text("chapter_id"),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  status: text("status").notNull().default("已确认"),
  ...audit
});

export const organizationPositions = sqliteTable("organization_positions", {
  id: text("id").primaryKey(),
  organizationId: text("organization_id").notNull(),
  name: text("name").notNull(),
  level: text("level").notNull().default("普通成员"),
  permissions: text("permissions").notNull().default(""),
  responsibilities: text("responsibilities").notNull().default(""),
  currentHolderCharacterId: text("current_holder_character_id"),
  historicalHolderIds: text("historical_holder_ids").notNull().default(""),
  term: text("term").notNull().default(""),
  parentPositionId: text("parent_position_id"),
  acquisitionMethod: text("acquisition_method").notNull().default("任命"),
  successionMethod: text("succession_method").notNull().default(""),
  secretLevel: integer("secret_level").notNull().default(0),
  ...audit
});

export const organizationMembers = sqliteTable("organization_members", {
  id: text("id").primaryKey(),
  organizationId: text("organization_id").notNull(),
  characterId: text("character_id").notNull(),
  positionId: text("position_id"),
  joinedAt: text("joined_at").notNull().default(""),
  leftAt: text("left_at").notNull().default(""),
  publicLoyalty: integer("public_loyalty").notNull().default(50),
  trueLoyalty: integer("true_loyalty").notNull().default(50),
  faction: text("faction").notNull().default(""),
  currentTask: text("current_task").notNull().default(""),
  permissionLevel: integer("permission_level").notNull().default(0),
  knownSecretIds: text("known_secret_ids").notNull().default(""),
  memberDebt: text("member_debt").notNull().default(""),
  organizationDebt: text("organization_debt").notNull().default(""),
  isUndercover: integer("is_undercover", { mode: "boolean" }).notNull().default(false),
  hasBetrayed: integer("has_betrayed", { mode: "boolean" }).notNull().default(false),
  sourceChapterId: text("source_chapter_id"),
  status: text("status").notNull().default("在职"),
  ...audit
});

export const organizationStates = sqliteTable("organization_states", {
  id: text("id").primaryKey(),
  organizationId: text("organization_id").notNull(),
  occurredAt: text("occurred_at").notNull(),
  chapterId: text("chapter_id"),
  currentGoal: text("current_goal").notNull().default(""),
  currentPlan: text("current_plan").notNull().default(""),
  currentCrisis: text("current_crisis").notNull().default(""),
  knownInformation: text("known_information").notNull().default(""),
  misinformation: text("misinformation").notNull().default(""),
  resourceSummary: text("resource_summary").notNull().default(""),
  leadershipState: text("leadership_state").notNull().default(""),
  isSnapshot: integer("is_snapshot", { mode: "boolean" }).notNull().default(false),
  ...audit
});

export const organizationResources = sqliteTable("organization_resources", {
  id: text("id").primaryKey(),
  organizationId: text("organization_id").notNull(),
  resourceType: text("resource_type").notNull(),
  name: text("name").notNull(),
  quantity: text("quantity").notNull().default(""),
  status: text("status").notNull().default("可用"),
  controlledLocationId: text("controlled_location_id"),
  ownerCharacterId: text("owner_character_id"),
  strategicValue: integer("strategic_value").notNull().default(50),
  authorNote: text("author_note").notNull().default(""),
  ...audit
});

export const organizationRelationships = sqliteTable("organization_relationships", {
  id: text("id").primaryKey(),
  fromOrganizationId: text("from_organization_id").notNull(),
  toOrganizationId: text("to_organization_id").notNull(),
  publicRelation: text("public_relation").notNull().default("中立"),
  trueRelation: text("true_relation").notNull().default(""),
  diplomaticStatus: text("diplomatic_status").notNull().default("正常"),
  trust: integer("trust").notNull().default(50),
  hostility: integer("hostility").notNull().default(0),
  dependence: integer("dependence").notNull().default(0),
  trade: text("trade").notNull().default(""),
  military: text("military").notNull().default(""),
  intelligence: text("intelligence").notNull().default(""),
  secretAgreement: text("secret_agreement").notNull().default(""),
  historyConflict: text("history_conflict").notNull().default(""),
  currentDispute: text("current_dispute").notNull().default(""),
  sourceChapterId: text("source_chapter_id"),
  ...audit
});

export const organizationTimelineEvents = sqliteTable("organization_timeline_events", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  organizationId: text("organization_id").notNull(),
  timelineEventId: text("timeline_event_id"),
  eventType: text("event_type").notNull(),
  occurredAt: text("occurred_at").notNull(),
  chapterId: text("chapter_id"),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  resourceChange: text("resource_change").notNull().default(""),
  relationshipChange: text("relationship_change").notNull().default(""),
  status: text("status").notNull().default("已确认"),
  ...audit
});

export const worldTimelines = sqliteTable("world_timelines", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  timelineType: text("timeline_type").notNull(),
  calendarSystem: text("calendar_system").notNull().default("公历"),
  description: text("description").notNull().default(""),
  visibility: text("visibility").notNull().default("作者专用"),
  branchId: text("branch_id").notNull().default("timeline_main"),
  status: text("status").notNull().default("使用中"),
  ...audit
});

export const timelineDependencies = sqliteTable("timeline_dependencies", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  predecessorEventId: text("predecessor_event_id").notNull(),
  successorEventId: text("successor_event_id").notNull(),
  dependencyType: text("dependency_type").notNull().default("因果"),
  minimumDelay: text("minimum_delay").notNull().default(""),
  description: text("description").notNull().default(""),
  ...audit
});

export const timelineParticipants = sqliteTable("timeline_participants", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  eventId: text("event_id").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  role: text("role").notNull().default("参与者"),
  stateBefore: text("state_before").notNull().default(""),
  stateAfter: text("state_after").notNull().default(""),
  ...audit
});

export const locationConnections = sqliteTable("location_connections", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  fromLocationId: text("from_location_id").notNull(),
  toLocationId: text("to_location_id").notNull(),
  connectionType: text("connection_type").notNull().default("道路"),
  distance: text("distance").notNull().default(""),
  baseTravelTime: text("base_travel_time").notNull().default(""),
  conditions: text("conditions").notNull().default(""),
  bidirectional: integer("bidirectional", { mode: "boolean" }).notNull().default(true),
  ...audit
});

export const travelRules = sqliteTable("travel_rules", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  transportType: text("transport_type").notNull(),
  speedPerHour: text("speed_per_hour").notNull().default(""),
  restRule: text("rest_rule").notNull().default(""),
  limitation: text("limitation").notNull().default(""),
  ...audit
});

export const abilityUsages = sqliteTable("ability_usages", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  abilityId: text("ability_id").notNull(),
  characterId: text("character_id").notNull(),
  chapterId: text("chapter_id"),
  timelineEventId: text("timeline_event_id"),
  occurredAt: text("occurred_at").notNull().default(""),
  effect: text("effect").notNull().default(""),
  costPaid: text("cost_paid").notNull().default(""),
  evidenceQuote: text("evidence_quote").notNull().default(""),
  status: text("status").notNull().default("已确认"),
  ...audit
});

export const itemStates = sqliteTable("item_states", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  itemId: text("item_id").notNull(),
  chapterId: text("chapter_id"),
  timelineEventId: text("timeline_event_id"),
  occurredAt: text("occurred_at").notNull().default(""),
  ownerCharacterId: text("owner_character_id"),
  locationId: text("location_id"),
  condition: text("condition").notNull().default("完好"),
  quantity: text("quantity").notNull().default("1"),
  changeReason: text("change_reason").notNull().default(""),
  isSnapshot: integer("is_snapshot", { mode: "boolean" }).notNull().default(false),
  ...audit
});

export const pendingWorldSimulations = sqliteTable("pending_world_simulations", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  advanceType: text("advance_type").notNull(),
  startTime: text("start_time").notNull(),
  endTime: text("end_time").notNull(),
  organizationIds: text("organization_ids").notNull().default(""),
  summary: text("summary").notNull(),
  probability: integer("probability").notNull().default(50),
  rationale: text("rationale").notNull().default(""),
  involvedCharacterIds: text("involved_character_ids").notNull().default(""),
  resourceChange: text("resource_change").notNull().default(""),
  relationshipChange: text("relationship_change").notNull().default(""),
  worldImpact: text("world_impact").notNull().default(""),
  canonVerdict: text("canon_verdict").notNull().default("待检查"),
  mainlineImpact: text("mainline_impact").notNull().default(""),
  payload: text("payload").notNull().default("{}"),
  status: text("status").notNull().default("候选"),
  aiRequestLogId: text("ai_request_log_id"),
  ...audit
});

export const consistencyExceptions = sqliteTable("consistency_exceptions", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  issueId: text("issue_id").notNull(),
  reason: text("reason").notNull(),
  scope: text("scope").notNull().default("单次"),
  expiresAtChapterId: text("expires_at_chapter_id"),
  createdBy: text("created_by").notNull().default("本地作者"),
  ...audit
});

export const generatorSessions = sqliteTable("generator_sessions", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  generatorType: text("generator_type").notNull(),
  name: text("name").notNull().default("未命名生成会话"),
  mode: text("mode").notNull().default("极简"),
  currentStep: integer("current_step").notNull().default(1),
  status: text("status").notNull().default("草稿"),
  inputBackbone: text("input_backbone").notNull().default("{}"),
  fieldPolicies: text("field_policies").notNull().default("{}"),
  relevantEntityIds: text("relevant_entity_ids").notNull().default(""),
  selectedTemplateId: text("selected_template_id"),
  taskProfileId: text("task_profile_id"),
  modelId: text("model_id").notNull().default(""),
  modelParameters: text("model_parameters").notNull().default("{}"),
  promptVersion: text("prompt_version").notNull().default("generator-v1"),
  lastError: text("last_error").notNull().default(""),
  ...audit
});

export const generatorDrafts = sqliteTable("generator_drafts", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  revision: integer("revision").notNull().default(1),
  draftData: text("draft_data").notNull().default("{}"),
  note: text("note").notNull().default(""),
  isCurrent: integer("is_current", { mode: "boolean" }).notNull().default(true),
  ...audit
});

export const generatorLockedFields = sqliteTable("generator_locked_fields", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  fieldKey: text("field_key").notNull(),
  fieldLabel: text("field_label").notNull().default(""),
  policy: text("policy").notNull().default("用户锁定"),
  valueSnapshot: text("value_snapshot").notNull().default(""),
  ...audit
});

export const generatorCandidates = sqliteTable("generator_candidates", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  variantLabel: text("variant_label").notNull(),
  direction: text("direction").notNull().default("稳妥方案"),
  status: text("status").notNull().default("候选"),
  rawResponse: text("raw_response").notNull().default(""),
  structuredResult: text("structured_result").notNull().default("{}"),
  assumptions: text("assumptions").notNull().default("[]"),
  canonReferences: text("canon_references").notNull().default("[]"),
  possibleConflicts: text("possible_conflicts").notNull().default("[]"),
  balanceRisks: text("balance_risks").notNull().default("[]"),
  timelineImpacts: text("timeline_impacts").notNull().default("[]"),
  relatedEntitySuggestions: text("related_entity_suggestions").notNull().default("[]"),
  foreshadowingSuggestions: text("foreshadowing_suggestions").notNull().default("[]"),
  questionsForAuthor: text("questions_for_author").notNull().default("[]"),
  confidence: integer("confidence").notNull().default(0),
  aiRequestLogId: text("ai_request_log_id"),
  ...audit
});

export const generatorCandidateFields = sqliteTable("generator_candidate_fields", {
  id: text("id").primaryKey(),
  candidateId: text("candidate_id").notNull(),
  fieldKey: text("field_key").notNull(),
  fieldLabel: text("field_label").notNull().default(""),
  originalValue: text("original_value").notNull().default(""),
  candidateValue: text("candidate_value").notNull().default(""),
  sourceBasis: text("source_basis").notNull().default(""),
  conflictStatus: text("conflict_status").notNull().default("未发现"),
  decision: text("decision").notNull().default("待决定"),
  editedValue: text("edited_value").notNull().default(""),
  ...audit
});

export const generatorComparisons = sqliteTable("generator_comparisons", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  candidateIds: text("candidate_ids").notNull().default(""),
  comparisonData: text("comparison_data").notNull().default("{}"),
  selectedCandidateId: text("selected_candidate_id"),
  ...audit
});

export const generatorApprovals = sqliteTable("generator_approvals", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  candidateId: text("candidate_id"),
  fieldKey: text("field_key").notNull().default("*"),
  decision: text("decision").notNull(),
  finalValue: text("final_value").notNull().default(""),
  decidedBy: text("decided_by").notNull().default("本地作者"),
  ...audit
});

export const generatorWritebacks = sqliteTable("generator_writebacks", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  candidateId: text("candidate_id"),
  targetType: text("target_type").notNull(),
  targetId: text("target_id"),
  finalPayload: text("final_payload").notNull().default("{}"),
  createdEntities: text("created_entities").notNull().default("[]"),
  affectedEntityIds: text("affected_entity_ids").notNull().default(""),
  affectedChapterIds: text("affected_chapter_ids").notNull().default(""),
  affectedTimelineIds: text("affected_timeline_ids").notNull().default(""),
  affectedForeshadowingIds: text("affected_foreshadowing_ids").notNull().default(""),
  versionRecordIds: text("version_record_ids").notNull().default(""),
  writtenAt: text("written_at"),
  rollbackStatus: text("rollback_status").notNull().default("未回滚"),
  rolledBackAt: text("rolled_back_at"),
  ...audit
});

export const generatorTemplates = sqliteTable("generator_templates", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  generatorType: text("generator_type").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  defaultBackbone: text("default_backbone").notNull().default("{}"),
  fieldPolicies: text("field_policies").notNull().default("{}"),
  sortOrder: integer("sort_order").notNull().default(0),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  ...audit
});

export const ruleGenerationProfiles = sqliteTable("rule_generation_profiles", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  balanceWeights: text("balance_weights").notNull().default("{}"),
  requiredFields: text("required_fields").notNull().default("[]"),
  forbiddenEffects: text("forbidden_effects").notNull().default("[]"),
  promptModuleIds: text("prompt_module_ids").notNull().default(""),
  ...audit
});

export const characterGenerationProfiles = sqliteTable("character_generation_profiles", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  differentiationWeights: text("differentiation_weights").notNull().default("{}"),
  requiredFields: text("required_fields").notNull().default("[]"),
  forbiddenPatterns: text("forbidden_patterns").notNull().default("[]"),
  promptModuleIds: text("prompt_module_ids").notNull().default(""),
  ...audit
});

export const organizationGenerationProfiles = sqliteTable("organization_generation_profiles", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  name: text("name").notNull(),
  economyWeights: text("economy_weights").notNull().default("{}"),
  requiredFields: text("required_fields").notNull().default("[]"),
  independenceRules: text("independence_rules").notNull().default("[]"),
  promptModuleIds: text("prompt_module_ids").notNull().default(""),
  ...audit
});

export const externalReviewPackages = sqliteTable("external_review_packages", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  reviewType: text("review_type").notNull(),
  name: text("name").notNull(),
  selectedEntityIds: text("selected_entity_ids").notNull().default(""),
  selectedChapterIds: text("selected_chapter_ids").notNull().default(""),
  instructionText: text("instruction_text").notNull().default(""),
  manifest: text("manifest").notNull().default("{}"),
  filePath: text("file_path").notNull().default(""),
  status: text("status").notNull().default("已生成"),
  ...audit
});

export const externalReviewReports = sqliteTable("external_review_reports", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  packageId: text("package_id"),
  fileName: text("file_name").notNull().default(""),
  format: text("format").notNull().default("text"),
  rawContent: text("raw_content").notNull(),
  parseStatus: text("parse_status").notNull().default("已解析"),
  importedAt: text("imported_at").notNull(),
  ...audit
});

export const externalReviewSuggestions = sqliteTable("external_review_suggestions", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  reportId: text("report_id").notNull(),
  suggestionType: text("suggestion_type").notNull(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  evidence: text("evidence").notNull().default(""),
  targetType: text("target_type").notNull().default("author_notes"),
  targetId: text("target_id"),
  severity: text("severity").notNull().default("中风险"),
  status: text("status").notNull().default("待确认"),
  pendingExtractionId: text("pending_extraction_id"),
  ...audit
});

export const externalReviewTasks = sqliteTable("external_review_tasks", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  reportId: text("report_id"),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  priority: text("priority").notNull().default("中"),
  status: text("status").notNull().default("待处理"),
  dueChapterId: text("due_chapter_id"),
  ...audit
});

export const entitySimilarityReports = sqliteTable("entity_similarity_reports", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  sessionId: text("session_id").notNull(),
  candidateId: text("candidate_id"),
  entityType: text("entity_type").notNull(),
  comparedEntityId: text("compared_entity_id"),
  overallScore: integer("overall_score").notNull().default(0),
  dimensionScores: text("dimension_scores").notNull().default("{}"),
  duplicateRisks: text("duplicate_risks").notNull().default("[]"),
  differentiationSuggestions: text("differentiation_suggestions").notNull().default("[]"),
  ...audit
});

export const balanceAnalyses = sqliteTable("balance_analyses", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  sessionId: text("session_id").notNull(),
  candidateId: text("candidate_id"),
  entityType: text("entity_type").notNull(),
  balanceScore: integer("balance_score").notNull().default(0),
  riskLevel: text("risk_level").notNull().default("待分析"),
  dimensionScores: text("dimension_scores").notNull().default("{}"),
  concreteProblems: text("concrete_problems").notNull().default("[]"),
  suggestedLimits: text("suggested_limits").notNull().default("[]"),
  suggestedCounters: text("suggested_counters").notNull().default("[]"),
  suggestedStoryCosts: text("suggested_story_costs").notNull().default("[]"),
  ...audit
});

export const canonImpactAnalyses = sqliteTable("canon_impact_analyses", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  sessionId: text("session_id").notNull(),
  candidateId: text("candidate_id"),
  verdict: text("verdict").notNull().default("待检查"),
  conflicts: text("conflicts").notNull().default("[]"),
  affectedEntityIds: text("affected_entity_ids").notNull().default(""),
  affectedChapterIds: text("affected_chapter_ids").notNull().default(""),
  affectedTimelineIds: text("affected_timeline_ids").notNull().default(""),
  affectedForeshadowingIds: text("affected_foreshadowing_ids").notNull().default(""),
  requiredExplanations: text("required_explanations").notNull().default("[]"),
  ...audit
});

export const ideaInboxEntries = sqliteTable("idea_inbox_entries", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  rawText: text("raw_text").notNull(),
  mode: text("mode").notNull().default("智能补全"),
  modelId: text("model_id").notNull().default(""),
  promptVersion: text("prompt_version").notNull().default("idea-hub-v1"),
  status: text("status").notNull().default("草稿"),
  isWritten: integer("is_written", { mode: "boolean" }).notNull().default(false),
  sourceFormat: text("source_format").notNull().default("text"),
  sourceName: text("source_name").notNull().default(""),
  analysisError: text("analysis_error").notNull().default(""),
  ...audit
});

export const ideaSourceAttachments = sqliteTable("idea_source_attachments", {
  id: text("id").primaryKey(),
  entryId: text("entry_id").notNull(),
  fileName: text("file_name").notNull(),
  format: text("format").notNull().default("text"),
  mimeType: text("mime_type").notNull().default("text/plain"),
  size: integer("size").notNull().default(0),
  content: text("content").notNull().default(""),
  ...audit
});

export const ideaAnalyses = sqliteTable("idea_analyses", {
  id: text("id").primaryKey(),
  entryId: text("entry_id").notNull(),
  sourceSummary: text("source_summary").notNull().default(""),
  detectedLanguage: text("detected_language").notNull().default("zh-CN"),
  rawResponse: text("raw_response").notNull().default(""),
  parseStatus: text("parse_status").notNull().default("待处理"),
  modelId: text("model_id").notNull().default(""),
  promptVersion: text("prompt_version").notNull().default("idea-hub-v1"),
  aiRequestLogId: text("ai_request_log_id"),
  ...audit
});

export const ideaExtractedItems = sqliteTable("idea_extracted_items", {
  id: text("id").primaryKey(),
  entryId: text("entry_id").notNull(),
  temporaryId: text("temporary_id").notNull(),
  entityType: text("entity_type").notNull(),
  title: text("title").notNull(),
  explicitFacts: text("explicit_facts").notNull().default("[]"),
  lockedFacts: text("locked_facts").notNull().default("[]"),
  missingFields: text("missing_fields").notNull().default("[]"),
  autoFields: text("auto_fields").notNull().default("[]"),
  authorFields: text("author_fields").notNull().default("[]"),
  assumptions: text("assumptions").notNull().default("[]"),
  suggestedDestination: text("suggested_destination").notNull().default(""),
  relatedEntityIds: text("related_entity_ids").notNull().default("[]"),
  timelineHints: text("timeline_hints").notNull().default("[]"),
  foreshadowingHints: text("foreshadowing_hints").notNull().default("[]"),
  possibleConflicts: text("possible_conflicts").notNull().default("[]"),
  confidence: integer("confidence").notNull().default(0),
  status: text("status").notNull().default("待确认"),
  sortOrder: integer("sort_order").notNull().default(0),
  ...audit
});

export const ideaClarifications = sqliteTable("idea_clarifications", {
  id: text("id").primaryKey(),
  itemId: text("item_id").notNull(),
  question: text("question").notNull(),
  answer: text("answer").notNull().default(""),
  isRequired: integer("is_required", { mode: "boolean" }).notNull().default(false),
  status: text("status").notNull().default("待回答"),
  ...audit
});

export const ideaCandidates = sqliteTable("idea_candidates", {
  id: text("id").primaryKey(),
  itemId: text("item_id").notNull(),
  direction: text("direction").notNull(),
  status: text("status").notNull().default("候选"),
  generatedFields: text("generated_fields").notNull().default("{}"),
  assumptions: text("assumptions").notNull().default("[]"),
  canonReferences: text("canon_references").notNull().default("[]"),
  possibleConflicts: text("possible_conflicts").notNull().default("[]"),
  timelineImpacts: text("timeline_impacts").notNull().default("[]"),
  characterImpacts: text("character_impacts").notNull().default("[]"),
  organizationImpacts: text("organization_impacts").notNull().default("[]"),
  ruleImpacts: text("rule_impacts").notNull().default("[]"),
  foreshadowingSuggestions: text("foreshadowing_suggestions").notNull().default("[]"),
  questionsForAuthor: text("questions_for_author").notNull().default("[]"),
  rawResponse: text("raw_response").notNull().default(""),
  selected: integer("selected", { mode: "boolean" }).notNull().default(false),
  aiRequestLogId: text("ai_request_log_id"),
  ...audit
});

export const ideaCandidateFields = sqliteTable("idea_candidate_fields", {
  id: text("id").primaryKey(),
  candidateId: text("candidate_id").notNull(),
  fieldKey: text("field_key").notNull(),
  fieldLabel: text("field_label").notNull().default(""),
  originalValue: text("original_value").notNull().default(""),
  candidateValue: text("candidate_value").notNull().default(""),
  editedValue: text("edited_value").notNull().default(""),
  decision: text("decision").notNull().default("待决定"),
  locked: integer("locked", { mode: "boolean" }).notNull().default(false),
  deletedField: integer("deleted_field", { mode: "boolean" }).notNull().default(false),
  sourceBasis: text("source_basis").notNull().default(""),
  conflictStatus: text("conflict_status").notNull().default("未发现"),
  ...audit
});

export const ideaDestinationSuggestions = sqliteTable("idea_destination_suggestions", {
  id: text("id").primaryKey(),
  itemId: text("item_id").notNull(),
  candidateId: text("candidate_id"),
  destinationType: text("destination_type").notNull(),
  targetTable: text("target_table").notNull(),
  targetId: text("target_id"),
  reason: text("reason").notNull().default(""),
  confidence: integer("confidence").notNull().default(0),
  selected: integer("selected", { mode: "boolean" }).notNull().default(true),
  ...audit
});

export const ideaWriteBatches = sqliteTable("idea_write_batches", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  entryId: text("entry_id").notNull(),
  status: text("status").notNull().default("预审中"),
  preflightReport: text("preflight_report").notNull().default("{}"),
  confirmedAt: text("confirmed_at"),
  modelId: text("model_id").notNull().default(""),
  promptVersion: text("prompt_version").notNull().default("idea-hub-v1"),
  aiRequestLogId: text("ai_request_log_id"),
  rolledBackAt: text("rolled_back_at"),
  ...audit
});

export const ideaWriteOperations = sqliteTable("idea_write_operations", {
  id: text("id").primaryKey(),
  batchId: text("batch_id").notNull(),
  candidateId: text("candidate_id"),
  operationType: text("operation_type").notNull(),
  targetTable: text("target_table").notNull(),
  targetId: text("target_id").notNull(),
  beforeJson: text("before_json").notNull().default("{}"),
  afterJson: text("after_json").notNull().default("{}"),
  relatedIds: text("related_ids").notNull().default("[]"),
  rolledBack: integer("rolled_back", { mode: "boolean" }).notNull().default(false),
  ...audit
});

export const ideaProcessingLogs = sqliteTable("idea_processing_logs", {
  id: text("id").primaryKey(),
  entryId: text("entry_id").notNull(),
  stage: text("stage").notNull(),
  status: text("status").notNull(),
  message: text("message").notNull().default(""),
  rawResponse: text("raw_response").notNull().default(""),
  modelId: text("model_id").notNull().default(""),
  promptVersion: text("prompt_version").notNull().default("idea-hub-v1"),
  ...audit
});

export const ideaRevisions = sqliteTable("idea_revisions", {
  id: text("id").primaryKey(),
  entryId: text("entry_id").notNull(),
  revisionNumber: integer("revision_number").notNull().default(1),
  rawText: text("raw_text").notNull(),
  note: text("note").notNull().default(""),
  ...audit
});

export const ideaTags = sqliteTable("idea_tags", {
  id: text("id").primaryKey(),
  entryId: text("entry_id").notNull(),
  tag: text("tag").notNull(),
  ...audit
});
