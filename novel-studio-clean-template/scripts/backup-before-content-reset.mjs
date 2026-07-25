import Database from "better-sqlite3";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const sourcePath = path.resolve(
  process.env.LAW_STUDY_DATABASE_PATH || path.join(root, "data", "fazeshufang.db"),
);
const backupDirectory = path.join(root, "backups", "before-content-reset");
const timestamp = new Date()
  .toISOString()
  .replaceAll("-", "")
  .replaceAll(":", "")
  .replace(/\.\d{3}Z$/, "Z")
  .replace("T", "-");
const databaseBackupPath = path.join(
  backupDirectory,
  `database-before-reset-${timestamp}.sqlite`,
);
const contentBackupPath = path.join(
  backupDirectory,
  `project-content-before-reset-${timestamp}.json`,
);

if (!fs.existsSync(sourcePath)) {
  throw new Error(`数据库不存在：${sourcePath}`);
}
fs.mkdirSync(backupDirectory, { recursive: true });
if (fs.existsSync(databaseBackupPath) || fs.existsSync(contentBackupPath)) {
  throw new Error("目标备份文件已存在，已停止以避免覆盖。");
}

const database = new Database(sourcePath, { readonly: true });
try {
  const quickCheck = database.pragma("quick_check", { simple: true });
  if (quickCheck !== "ok") {
    throw new Error(`源数据库完整性检查失败：${String(quickCheck)}`);
  }
  await database.backup(databaseBackupPath);

  const tables = database
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .all()
    .map((row) => row.name);
  const data = {};
  for (const table of tables) {
    data[table] = database.prepare(`SELECT * FROM "${table}"`).all();
  }
  const payload = {
    format: "法则书房清空前完整数据导出",
    version: 1,
    exportedAt: new Date().toISOString(),
    sourceDatabase: path.basename(sourcePath),
    tables: data,
  };
  fs.writeFileSync(contentBackupPath, JSON.stringify(payload, null, 2), {
    encoding: "utf8",
    flag: "wx",
  });
} finally {
  database.close();
}

const databaseStat = fs.statSync(databaseBackupPath);
const contentStat = fs.statSync(contentBackupPath);
if (databaseStat.size < 4096 || contentStat.size < 100) {
  throw new Error(
    `备份大小异常，已停止：database=${databaseStat.size}, json=${contentStat.size}`,
  );
}

const verificationDatabase = new Database(databaseBackupPath, { readonly: true });
const backupQuickCheck = verificationDatabase.pragma("quick_check", { simple: true });
verificationDatabase.close();
if (backupQuickCheck !== "ok") {
  throw new Error(`数据库备份完整性检查失败：${String(backupQuickCheck)}`);
}
JSON.parse(fs.readFileSync(contentBackupPath, "utf8"));

const sha256 = (filePath) =>
  crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");

console.log(
  JSON.stringify(
    {
      sourcePath,
      databaseBackupPath,
      databaseBytes: databaseStat.size,
      databaseSha256: sha256(databaseBackupPath),
      contentBackupPath,
      contentBytes: contentStat.size,
      contentSha256: sha256(contentBackupPath),
      verification: "ok",
    },
    null,
    2,
  ),
);
