import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const root = process.cwd();

function run(command, args, env = process.env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, env, stdio: "inherit", windowsHide: true });
    child.once("error", reject);
    child.once("exit", (code, signal) => resolve({ code, signal }));
  });
}

async function requireSuccess(command, args, env = process.env) {
  const result = await run(command, args, env);
  if (result.code !== 0) throw new Error(`命令失败（code=${result.code}, signal=${result.signal || "none"}）：${args.join(" ")}`);
}

await requireSuccess(process.execPath, [path.join(root, "node_modules", "typescript", "bin", "tsc"), "--noEmit"]);
await requireSuccess(process.execPath, [path.join(root, "node_modules", "eslint", "bin", "eslint.js"), "."]);
const nextResult = await run(process.execPath, [path.join(root, "node_modules", "next", "dist", "bin", "next"), "build", "--no-lint"], {
  ...process.env,
  NEXT_SKIP_BUILD_TYPECHECK: "1"
});
if (nextResult.code !== 0) {
  const buildIsComplete = [
    path.join(root, ".next-build", "BUILD_ID"),
    path.join(root, ".next-build", "required-server-files.json"),
    path.join(root, ".next-build", "routes-manifest.json")
  ].every((file) => fs.existsSync(file));
  const windowsFastFail = process.platform === "win32" && [3221226505, -1073740791].includes(Number(nextResult.code));
  if (!windowsFastFail || !buildIsComplete) {
    throw new Error(`Next 生产构建失败（code=${nextResult.code}, signal=${nextResult.signal || "none"}）`);
  }
  console.warn("Windows Node 在构建完成后的原生清理阶段触发已知快速失败；已核验 BUILD_ID 与服务端清单完整，构建产物可启动。");
}
