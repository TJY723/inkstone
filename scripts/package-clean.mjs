import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createZipFromDirectory, scanDirectory, sha256 } from "./clean-package-utils.mjs";

if (process.env.CONFIRM_CLEAN_RESET !== "YES") {
  throw new Error("安全保护已阻止重新生成发布包。请显式设置 CONFIRM_CLEAN_RESET=YES 后运行 npm run package:clean。");
}

const root = process.cwd();
const releases = path.resolve(root, "releases");
const target = path.resolve(releases, "novel-studio-clean-template");
const zipPath = path.resolve(releases, "novel-studio-clean-template.zip");
const databasePath = path.resolve(process.env.LAW_STUDY_DATABASE_PATH || path.join(root, "data", "fazeshufang.db"));
const envPath = path.resolve(root, ".env.local");

function assertReleaseTarget(value) {
  if (path.dirname(value) !== releases || !/^novel-studio-clean-template(?:\.zip)?$/.test(path.basename(value))) {
    throw new Error(`拒绝操作未验证的发布路径：${value}`);
  }
}

assertReleaseTarget(target);
assertReleaseTarget(zipPath);
const before = {
  database: fs.existsSync(databasePath) ? sha256(databasePath) : null,
  env: fs.existsSync(envPath) ? sha256(envPath) : null
};

const runner = path.join(root, "scripts", "create-empty-template.mjs");
const generated = spawnSync(process.execPath, [runner], {
  cwd: root,
  env: { ...process.env, CONFIRM_CLEAN_RESET: "YES" },
  encoding: "utf8"
});
if (generated.status !== 0) throw new Error(`生成空白模板失败：${generated.stderr || generated.stdout}`);

fs.mkdirSync(releases, { recursive: true });
if (fs.existsSync(target)) fs.rmSync(target, { recursive: true, force: false });
if (fs.existsSync(zipPath)) fs.rmSync(zipPath, { force: false });
fs.mkdirSync(target, { recursive: true });

const cleanSourceExclusions = new Set([
  "lib/seed.ts",
  "scripts/seed-demo.ts",
  "scripts/run-tests.mjs",
  "tests/ai.test.ts",
  "tests/database.test.ts",
  "tests/generator.test.ts"
]);

function copyTree(source, destination) {
  fs.mkdirSync(destination, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    const relative = path.relative(root, from).replaceAll("\\", "/");
    if (cleanSourceExclusions.has(relative)) continue;
    if (entry.isDirectory()) copyTree(from, to);
    else if (entry.isFile()) fs.copyFileSync(from, to);
  }
}

const directories = ["app", "components", "db", "drizzle", "lib", "scripts", "tests", "templates"];
for (const name of directories) {
  const source = path.join(root, name);
  if (fs.existsSync(source)) copyTree(source, path.join(target, name));
}
if (fs.existsSync(path.join(root, "public"))) copyTree(path.join(root, "public"), path.join(target, "public"));
const files = [
  "package.json", "package-lock.json", "next.config.ts", "next-env.d.ts", "tsconfig.json", "eslint.config.mjs",
  "postcss.config.mjs", "tailwind.config.ts", "drizzle.config.ts", ".gitignore", ".env.example",
  "README.md", "README.en.md", "LICENSE"
];
for (const name of files) {
  const source = path.join(root, name);
  if (!fs.existsSync(source)) throw new Error(`发布包缺少必要文件：${name}`);
  fs.copyFileSync(source, path.join(target, name));
}

const cleanPackageJsonPath = path.join(target, "package.json");
const cleanPackageJson = JSON.parse(fs.readFileSync(cleanPackageJsonPath, "utf8"));
delete cleanPackageJson.scripts["seed:demo"];
cleanPackageJson.scripts.test = "node scripts/run-clean-tests.mjs";
fs.writeFileSync(cleanPackageJsonPath, `${JSON.stringify(cleanPackageJson, null, 2)}\n`, "utf8");

const migrationPath = path.join(target, "drizzle", "0004_generator_template_names.sql");
const cleanMigration = fs.readFileSync(migrationPath, "utf8")
  .replaceAll("旧神教徒", "传统信仰成员")
  .replaceAll("医疗与寿命管理者", "医疗资源管理者")
  .replaceAll("旧神遗民", "失落文明遗民");
fs.writeFileSync(migrationPath, cleanMigration, "utf8");

const issues = scanDirectory(target);
if (issues.length) {
  throw new Error(`隐私与密钥扫描未通过，已停止压缩：\n${JSON.stringify(issues, null, 2)}`);
}
fs.writeFileSync(zipPath, createZipFromDirectory(target, "novel-studio-clean-template"));

const after = {
  database: fs.existsSync(databasePath) ? sha256(databasePath) : null,
  env: fs.existsSync(envPath) ? sha256(envPath) : null
};
if (before.database !== after.database || before.env !== after.env) {
  throw new Error("打包期间正式数据库或本地密钥文件发生变化，发布包已视为不可信");
}

console.log(JSON.stringify({
  ok: true,
  directory: target,
  zip: zipPath,
  zipBytes: fs.statSync(zipPath).size,
  scan: "passed",
  currentDatabaseUnchanged: before.database === after.database,
  localEnvUnchanged: before.env === after.env
}, null, 2));
