import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import Database from "better-sqlite3";
import { verifyEmptyDatabase } from "./clean-package-utils.mjs";

if (process.env.CONFIRM_CLEAN_RESET !== "YES") {
  throw new Error("安全保护已阻止覆盖模板。请显式设置 CONFIRM_CLEAN_RESET=YES 后运行 npm run create:empty-template。");
}

const root = process.cwd();
const templatesDirectory = path.resolve(root, "templates");
const target = path.resolve(templatesDirectory, "empty-system.sqlite");
const temporary = path.resolve(templatesDirectory, `empty-system-${process.pid}.tmp.sqlite`);
const source = path.resolve(process.env.LAW_STUDY_DATABASE_PATH || path.join(root, "data", "fazeshufang.db"));

function assertExactTemplatePath(value) {
  if (path.dirname(value) !== templatesDirectory || !/^empty-system(?:-\d+\.tmp)?\.sqlite$/.test(path.basename(value))) {
    throw new Error(`拒绝操作未验证的模板路径：${value}`);
  }
}

assertExactTemplatePath(target);
assertExactTemplatePath(temporary);
fs.mkdirSync(templatesDirectory, { recursive: true });
for (const suffix of ["-wal", "-shm"]) {
  const sidecar = `${target}${suffix}`;
  if (fs.existsSync(sidecar)) fs.rmSync(sidecar, { force: false });
}
for (const name of fs.readdirSync(templatesDirectory)) {
  if (/^empty-system-\d+\.tmp\.sqlite(?:-wal|-shm)?$/.test(name)) {
    const stale = path.resolve(templatesDirectory, name);
    if (path.dirname(stale) !== templatesDirectory) throw new Error(`拒绝清理未验证路径：${stale}`);
    fs.rmSync(stale, { force: false });
  }
}
if (fs.existsSync(temporary)) fs.rmSync(temporary, { force: false });

const runner = path.join(root, "node_modules", "tsx", "dist", "cli.mjs");
const initialized = spawnSync(process.execPath, [runner, "scripts/init-db.ts"], {
  cwd: root,
  env: { ...process.env, LAW_STUDY_DATABASE_PATH: temporary, SKIP_EMPTY_TEMPLATE_COPY: "1" },
  encoding: "utf8"
});
if (initialized.status !== 0) {
  throw new Error(`空白数据库迁移失败：${initialized.stderr || initialized.stdout}`);
}

const output = new Database(temporary);
const input = fs.existsSync(source) ? new Database(source, { readonly: true }) : null;
const systemTables = [
  "ai_providers", "ai_connections", "ai_models", "ai_task_profiles", "prompt_modules", "prompt_presets",
  "prompt_module_versions", "generator_templates", "rule_generation_profiles", "character_generation_profiles",
  "organization_generation_profiles", "writing_presets"
];

function available(db, table) {
  return Boolean(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(table));
}

function insertDynamic(db, table, row) {
  const allowed = new Set(db.prepare(`PRAGMA table_info("${table}")`).all().map((column) => column.name));
  const clean = Object.fromEntries(Object.entries(row).filter(([key]) => allowed.has(key)));
  const keys = Object.keys(clean);
  db.prepare(`INSERT INTO "${table}" (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(clean);
}

if (input) {
  const copy = output.transaction(() => {
    for (const table of systemTables) {
      if (!available(input, table) || !available(output, table)) continue;
      output.prepare(`DELETE FROM "${table}"`).run();
      let rows;
      if (table === "prompt_module_versions") {
        rows = input.prepare("SELECT v.* FROM prompt_module_versions v JOIN prompt_modules m ON m.id = v.module_id WHERE m.project_id = '__system__' AND v.deleted_at IS NULL").all();
      } else if (table === "ai_models") {
        rows = input.prepare("SELECT * FROM ai_models WHERE deleted_at IS NULL").all();
      } else {
        const columns = new Set(input.prepare(`PRAGMA table_info("${table}")`).all().map((column) => column.name));
        rows = columns.has("project_id")
          ? input.prepare(`SELECT * FROM "${table}" WHERE project_id = '__system__' AND deleted_at IS NULL`).all()
          : input.prepare(`SELECT * FROM "${table}" WHERE deleted_at IS NULL`).all();
      }
      for (const original of rows) {
        const row = { ...original };
        if ("project_id" in row) row.project_id = "__system__";
        if (table === "ai_providers") {
          row.base_url = "https://api.deepseek.com";
          row.proxy_url = "";
          row.description = "兼容 OpenAI Chat Completions 的本地可选 AI 服务";
        }
        if (table === "ai_connections") {
          row.key_ref = "DEEPSEEK_API_KEY";
          row.key_mask = "未设置";
          row.last_status = "未测试";
          row.last_error = "";
          row.last_connected_at = null;
          row.save_prompt = 0;
          row.save_response = 0;
        }
        insertDynamic(output, table, row);
      }
    }
  });
  copy();
}

if (available(output, "generator_templates")) {
  const neutralNames = new Map([
    ["generator_template_character_05", "传统信仰成员"],
    ["generator_template_character_06", "医疗资源管理者"],
    ["generator_template_organization_10", "失落文明遗民"]
  ]);
  const update = output.prepare("UPDATE generator_templates SET name = ?, updated_at = ? WHERE id = ?");
  const now = new Date().toISOString();
  for (const [id, name] of neutralNames) update.run(name, now, id);
}

for (const table of ["projects", "idea_inbox_entries", "ai_request_logs", "pending_extractions", "backup_records"]) {
  if (available(output, table)) output.prepare(`DELETE FROM "${table}"`).run();
}
output.pragma("wal_checkpoint(TRUNCATE)");
const quick = output.pragma("quick_check", { simple: true });
output.close();
input?.close();
if (quick !== "ok") throw new Error(`空白数据库完整性检查失败：${quick}`);

const issues = verifyEmptyDatabase(temporary);
if (issues.length) {
  fs.rmSync(temporary, { force: false });
  throw new Error(`空白数据库验证失败：${JSON.stringify(issues)}`);
}
for (const suffix of ["-wal", "-shm"]) {
  const sidecar = `${temporary}${suffix}`;
  if (fs.existsSync(sidecar)) fs.rmSync(sidecar, { force: false });
}
if (fs.existsSync(target)) fs.rmSync(target, { force: false });
fs.renameSync(temporary, target);

const templateJson = path.join(templatesDirectory, "empty-project-template.json");
if (!fs.existsSync(templateJson)) throw new Error("缺少空白项目数据模板");
const parsed = JSON.parse(fs.readFileSync(templateJson, "utf8"));
if (parsed.project?.name || parsed.characters?.length || parsed.rules?.length || parsed.organizations?.length) {
  throw new Error("空白项目数据模板含有具体项目内容");
}

console.log(JSON.stringify({
  ok: true,
  projectTemplate: templateJson,
  emptyDatabase: target,
  databaseBytes: fs.statSync(target).size,
  systemTables,
  verification: "quick_check ok；用户内容 0；密钥 0；调用日志 0"
}, null, 2));
