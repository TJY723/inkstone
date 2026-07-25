import path from "node:path";
import { scanDirectory } from "./clean-package-utils.mjs";

const root = process.cwd();
const target = path.resolve(root, process.argv[2] || path.join("releases", "novel-studio-clean-template"));
const issues = scanDirectory(target);
if (issues.length) {
  console.error(JSON.stringify({ ok: false, target, issues }, null, 2));
  process.exitCode = 1;
} else {
  console.log(JSON.stringify({ ok: true, target, message: "未发现密钥、私人路径、用户内容、调用日志或非模板数据库。" }, null, 2));
}
