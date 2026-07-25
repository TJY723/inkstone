import Database from "better-sqlite3";
import path from "node:path";

const databasePath = path.resolve(
  process.env.LAW_STUDY_DATABASE_PATH || path.join("data", "fazeshufang.db"),
);
const database = new Database(databasePath, { readonly: true });
const tables = database
  .prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  )
  .all()
  .map((row) => row.name);

for (const table of tables) {
  const count = database.prepare(`SELECT COUNT(*) AS count FROM "${table}"`).get().count;
  const foreignKeys = database.pragma(`foreign_key_list("${table}")`);
  const projectGroups = database
    .pragma(`table_info("${table}")`)
    .some((column) => column.name === "project_id")
    ? database
        .prepare(`SELECT project_id, COUNT(*) AS count FROM "${table}" GROUP BY project_id`)
        .all()
    : [];
  const details = [
    foreignKeys.length
      ? `FK ${foreignKeys
          .map((key) => `${key.from}->${key.table}.${key.to}`)
          .join(",")}`
      : "",
    projectGroups.length ? `projects ${JSON.stringify(projectGroups)}` : "",
  ]
    .filter(Boolean)
    .join(" | ");
  console.log(`${table}=${count}${details ? ` | ${details}` : ""}`);
}

console.log(`quick_check=${database.pragma("quick_check", { simple: true })}`);
console.log(`foreign_key_check=${JSON.stringify(database.pragma("foreign_key_check"))}`);
database.close();
