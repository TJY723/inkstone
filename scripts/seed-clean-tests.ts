import fs from "node:fs";
import path from "node:path";

const target = path.resolve(
  process.env.LAW_STUDY_DATABASE_PATH || path.join(process.cwd(), "data", "test.sqlite"),
);
const emptyDatabase = path.join(process.cwd(), "templates", "empty-system.sqlite");

if (!fs.existsSync(target)) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(emptyDatabase, target);
}

async function main() {
  const { closeDatabase, getDatabase, nowIso } = await import("../lib/database");
  const database = getDatabase();
  const now = nowIso();
  database.prepare(`
    INSERT OR IGNORE INTO projects (
      id, name, synopsis, genre, backup_retention, expected_length, language,
      ai_enabled, external_design_import, created_at, updated_at, deleted_at
    ) VALUES (?, ?, '', '未分类', 10, 0, 'zh-CN', 1, 0, ?, ?, NULL)
  `).run("project_only_law", "自动化测试空项目", now, now);
  closeDatabase();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
