import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const targetPath = path.resolve(process.env.LAW_STUDY_DATABASE_PATH || path.join(root, "data", "fazeshufang.db"));
const emptyTemplatePath = path.join(root, "templates", "empty-system.sqlite");

if (!fs.existsSync(targetPath) && process.env.SKIP_EMPTY_TEMPLATE_COPY !== "1" && fs.existsSync(emptyTemplatePath)) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.copyFileSync(emptyTemplatePath, targetPath);
  console.log("已从经过验证的空白系统数据库初始化。");
}

async function main() {
  const { closeDatabase, getDatabase, getDatabasePath } = await import("../lib/database");
  const db = getDatabase();
  const project = db.prepare("SELECT name FROM projects WHERE deleted_at IS NULL LIMIT 1").get() as { name: string } | undefined;
  console.log(`数据库已就绪：${getDatabasePath()}`);
  console.log(project ? `当前项目：${project.name}` : "当前为干净工作区；首次打开后可创建项目。");
  closeDatabase();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
