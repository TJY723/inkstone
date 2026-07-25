import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const tsxCli = path.join(root, "node_modules", "tsx", "dist", "cli.mjs");
const testFiles = ["idea-hub.test.ts", "workspace-empty.test.ts"];
const runtimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), "novel-studio-clean-tests-"));

try {
  for (const testFile of testFiles) {
    const databasePath = path.join(runtimeRoot, `${path.basename(testFile, ".test.ts")}.sqlite`);
    const env = { ...process.env, LAW_STUDY_DATABASE_PATH: databasePath };
    if (testFile === "idea-hub.test.ts") {
      const seed = spawnSync(
        process.execPath,
        [tsxCli, path.join(root, "scripts", "seed-clean-tests.ts")],
        { cwd: root, env, stdio: "inherit" },
      );
      if (seed.status !== 0) process.exit(seed.status ?? 1);
    }
    const result = spawnSync(
      process.execPath,
      [tsxCli, "--test", path.join(root, "tests", testFile)],
      { cwd: root, env, stdio: "inherit" },
    );
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
} finally {
  fs.rmSync(runtimeRoot, { recursive: true, force: true });
}
