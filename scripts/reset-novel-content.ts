import Database from "better-sqlite3";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { closeDatabase, getDatabase } from "../lib/database";

const CONFIRMATION = "YES";
const SYSTEM_PROJECT_ID = "__system__";
const root = process.cwd();
const databasePath = path.resolve(
  process.env.LAW_STUDY_DATABASE_PATH || path.join(root, "data", "fazeshufang.db"),
);
const backupDirectory = path.resolve(root, "backups", "before-content-reset");
const reviewPackageDirectory = path.resolve(root, "data", "review-packages");

const preservedTables = new Set([
  "__drizzle_migrations",
  "backup_records",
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
]);

const systemProjectTables = [
  "ai_providers",
  "ai_connections",
  "ai_task_profiles",
  "prompt_modules",
  "prompt_presets",
  "generator_templates",
  "rule_generation_profiles",
  "character_generation_profiles",
  "organization_generation_profiles",
  "writing_presets",
];

function timestamp() {
  return new Date()
    .toISOString()
    .replaceAll("-", "")
    .replaceAll(":", "")
    .replace(/\.\d{3}Z$/, "Z")
    .replace("T", "-");
}

function assertInside(parent: string, target: string) {
  const relative = path.relative(parent, target);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`拒绝操作未验证路径：${target}`);
  }
}

async function createBackup() {
  if (!fs.existsSync(databasePath)) throw new Error(`数据库不存在：${databasePath}`);
  fs.mkdirSync(backupDirectory, { recursive: true });
  const stamp = timestamp();
  const databaseBackupPath = path.join(
    backupDirectory,
    `database-before-reset-${stamp}.sqlite`,
  );
  const contentBackupPath = path.join(
    backupDirectory,
    `project-content-before-reset-${stamp}.json`,
  );
  const packageBackupPath = path.join(
    backupDirectory,
    `review-packages-before-reset-${stamp}`,
  );
  for (const target of [databaseBackupPath, contentBackupPath, packageBackupPath]) {
    if (fs.existsSync(target)) throw new Error(`备份目标已存在，拒绝覆盖：${target}`);
  }

  const source = new Database(databasePath);
  try {
    const checkpoint = source.pragma("wal_checkpoint(TRUNCATE)") as Array<{
      busy: number;
      log: number;
      checkpointed: number;
    }>;
    if (checkpoint.some((row) => row.busy !== 0 || row.log !== row.checkpointed)) {
      throw new Error(`WAL 检查点未完成，可能仍有服务占用数据库：${JSON.stringify(checkpoint)}`);
    }
    const sourceCheck = source.pragma("quick_check", { simple: true });
    if (sourceCheck !== "ok") throw new Error(`源数据库完整性失败：${String(sourceCheck)}`);
    const tables = source
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
      )
      .all() as Array<{ name: string }>;
    const tableNames = tables
      .map((row) => String(row.name));
    const data = Object.fromEntries(
      tableNames.map((table) => [
        table,
        source.prepare(`SELECT * FROM "${table}"`).all(),
      ]),
    );
    fs.writeFileSync(
      contentBackupPath,
      JSON.stringify(
        {
          format: "法则书房清空前完整数据导出",
          version: 1,
          exportedAt: new Date().toISOString(),
          sourceDatabase: path.basename(databasePath),
          tables: data,
        },
        null,
        2,
      ),
      { encoding: "utf8", flag: "wx" },
    );
  } finally {
    source.close();
  }
  fs.copyFileSync(databasePath, databaseBackupPath, fs.constants.COPYFILE_EXCL);

  if (
    fs.existsSync(reviewPackageDirectory) &&
    fs.readdirSync(reviewPackageDirectory).length > 0
  ) {
    assertInside(path.resolve(root, "data"), reviewPackageDirectory);
    fs.cpSync(reviewPackageDirectory, packageBackupPath, {
      recursive: true,
      errorOnExist: true,
      force: false,
    });
  }

  const databaseBytes = fs.statSync(databaseBackupPath).size;
  const contentBytes = fs.statSync(contentBackupPath).size;
  if (databaseBytes < 4096 || contentBytes < 100) {
    throw new Error(`备份大小异常：database=${databaseBytes}, json=${contentBytes}`);
  }
  const verification = new Database(databaseBackupPath, { readonly: true });
  const backupCheck = verification.pragma("quick_check", { simple: true });
  verification.close();
  if (backupCheck !== "ok") throw new Error(`数据库备份校验失败：${String(backupCheck)}`);
  JSON.parse(fs.readFileSync(contentBackupPath, "utf8"));

  const checksum = (filePath: string) =>
    crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
  return {
    databaseBackupPath,
    databaseBytes,
    databaseSha256: checksum(databaseBackupPath),
    contentBackupPath,
    contentBytes,
    contentSha256: checksum(contentBackupPath),
    packageBackupPath: fs.existsSync(packageBackupPath) ? packageBackupPath : null,
  };
}

async function main() {
  if (process.env.CONFIRM_CLEAN_RESET !== CONFIRMATION && process.env.RESET_NOVEL_CONTENT !== CONFIRMATION) {
    throw new Error(
      "安全保护已阻止清空。请显式设置 CONFIRM_CLEAN_RESET=YES 后再运行 npm run reset:content。",
    );
  }

  const backup = await createBackup();
  console.log("备份已验证，清空前路径如下：");
  console.log(JSON.stringify(backup, null, 2));

  const database = getDatabase();
  const countRows = (table: string) =>
    Number(
      (database.prepare(`SELECT COUNT(*) AS count FROM "${table}"`).get() as { count: number })
        .count,
    );
  const before = {
    projects: countRows("projects"),
    characters: countRows("characters"),
    organizations: countRows("organizations"),
    rules: countRows("rule_nodes"),
    chapters: countRows("chapters"),
  };

  const allTableRows = database
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .all() as Array<{ name: string }>;
  const allTables = allTableRows
    .map((row) => String(row.name));
  const contentTables = allTables.filter((table) => !preservedTables.has(table));
  const reset = database.transaction(() => {
    for (const table of systemProjectTables) {
      database.prepare(`UPDATE "${table}" SET project_id = ?`).run(SYSTEM_PROJECT_ID);
    }
    const oldDemoTitle = ["唯", "一", "法", "则"].join("");
    database
      .prepare(
        "UPDATE prompt_presets SET name = REPLACE(name, ?, ''), description = REPLACE(description, ?, '本地长篇项目'), updated_at = ?",
      )
      .run(`${oldDemoTitle}·`, oldDemoTitle, new Date().toISOString());
    database.pragma("defer_foreign_keys = ON");
    for (const table of contentTables) {
      database.prepare(`DELETE FROM "${table}"`).run();
    }
    const foreignKeyProblems = database.pragma("foreign_key_check") as unknown[];
    if (foreignKeyProblems.length) {
      throw new Error(`清空后发现孤立外键：${JSON.stringify(foreignKeyProblems)}`);
    }
  });
  reset();

  if (fs.existsSync(reviewPackageDirectory)) {
    assertInside(path.resolve(root, "data"), reviewPackageDirectory);
    for (const entry of fs.readdirSync(reviewPackageDirectory)) {
      const target = path.resolve(reviewPackageDirectory, entry);
      assertInside(reviewPackageDirectory, target);
      fs.rmSync(target, { recursive: true, force: false });
    }
  }

  const after = Object.fromEntries(
    [
      ["projects", "projects"],
      ["characters", "characters"],
      ["organizations", "organizations"],
      ["rules", "rule_nodes"],
      ["chapters", "chapters"],
      ["timelineEvents", "timeline_events"],
      ["pending", "pending_extractions"],
      ["issues", "consistency_issues"],
      ["worldEntries", "world_entries"],
      ["foreshadowing", "foreshadowing"],
    ].map(([label, table]) => [
      label,
      countRows(table),
    ]),
  );
  const retained = Object.fromEntries(
    [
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
    ].map((table) => [
      table,
      countRows(table),
    ]),
  );
  const quickCheck = database.pragma("quick_check", { simple: true });
  const foreignKeyCheck = database.pragma("foreign_key_check") as unknown[];
  closeDatabase();

  console.log(
    JSON.stringify(
      {
        databasePath,
        before,
        after,
        retained,
        quickCheck,
        foreignKeyCheck,
        demoSeed: "正常启动已禁用；仅 npm run seed:demo 手动执行",
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  closeDatabase();
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
