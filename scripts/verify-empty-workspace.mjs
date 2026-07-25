import Database from "better-sqlite3";
import path from "node:path";

const databasePath = path.resolve(
  process.env.LAW_STUDY_DATABASE_PATH || path.join("data", "fazeshufang.db"),
);
const database = new Database(databasePath, { readonly: true });
const contentTables = [
  "projects",
  "volumes",
  "chapters",
  "chapter_versions",
  "chapter_summaries",
  "world_entries",
  "characters",
  "character_states",
  "character_knowledge",
  "character_relationships",
  "abilities",
  "rule_nodes",
  "rule_relations",
  "locations",
  "organizations",
  "items",
  "timeline_events",
  "plotlines",
  "foreshadowing",
  "canon_facts",
  "secrets",
  "pending_extractions",
  "consistency_issues",
  "generator_sessions",
  "generator_candidates",
  "external_review_packages",
  "external_review_reports",
  "external_review_suggestions",
  "external_review_tasks",
];
const retainedTables = [
  "ai_providers",
  "ai_connections",
  "ai_models",
  "ai_task_profiles",
  "prompt_modules",
  "prompt_presets",
  "prompt_module_versions",
  "generator_templates",
  "rule_generation_profiles",
  "character_generation_profiles",
  "organization_generation_profiles",
  "writing_presets",
  "backup_records",
];

const counts = (tables) =>
  Object.fromEntries(
    tables.map((table) => [
      table,
      database.prepare(`SELECT COUNT(*) AS count FROM "${table}"`).get().count,
    ]),
  );
const contentCounts = counts(contentTables);
const retainedCounts = counts(retainedTables);
const nonEmptyContent = Object.entries(contentCounts).filter(([, count]) => count !== 0);
if (nonEmptyContent.length) {
  throw new Error(`正式库仍有小说内容：${JSON.stringify(nonEmptyContent)}`);
}
for (const required of [
  "ai_providers",
  "ai_connections",
  "ai_task_profiles",
  "prompt_modules",
  "generator_templates",
]) {
  if (!retainedCounts[required]) throw new Error(`系统配置丢失：${required}`);
}

const searchableSystemTables = retainedTables.filter(
  (table) => !["backup_records", "ai_connections"].includes(table),
);
const forbiddenTerms = [
  ["唯", "一", "法", "则"].join(""),
  ["唐", "玖", "廷"].join(""),
  ["冷", "依", "依"].join(""),
  ["铜", "铃"].join(""),
  ["头", "发", "颜", "色"].join(""),
  ["水", "分", "浓", "度"].join("")
];
const demoHits = [];
for (const table of searchableSystemTables) {
  const rows = database.prepare(`SELECT * FROM "${table}"`).all();
  for (const row of rows) {
    const text = JSON.stringify(row);
    for (const term of forbiddenTerms) {
      if (text.includes(term)) demoHits.push({ table, id: row.id, term });
    }
  }
}
if (demoHits.length) throw new Error(`系统配置仍含演示专属内容：${JSON.stringify(demoHits)}`);

const result = {
  databasePath,
  contentCounts,
  retainedCounts,
  quickCheck: database.pragma("quick_check", { simple: true }),
  foreignKeyCheck: database.pragma("foreign_key_check"),
  demoHits,
};
database.close();
console.log(JSON.stringify(result, null, 2));
