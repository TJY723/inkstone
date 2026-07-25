import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { NextRequest } from "next/server";
import { closeDatabase, getDatabase } from "../lib/database";
import { localIdeaAnalysis, localCandidates } from "../lib/idea-hub";
import { POST as postIdea } from "../app/api/ideas/route";
import { POST as postWorkspace } from "../app/api/workspace/route";
// 该发布脚本是原生 ESM，测试在运行时直接验证它。
// @ts-expect-error 原生 .mjs 工具不单独发布 TypeScript 声明。
import { scanDirectory, verifyEmptyDatabase } from "../scripts/clean-package-utils.mjs";

const projectId = "project_only_law";
const originalFetch = globalThis.fetch;
const originalKey = process.env.DEEPSEEK_API_KEY;

function request(pathname: string, body: Record<string, unknown>) {
  return new NextRequest(`http://localhost${pathname}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
}

test("本地创意解析会把一段文本拆成多种实体", () => {
  const result = localIdeaAnalysis("世界由定义构成，旧时代宗门依赖血统继承法则，新时代要把法则工业化，某位主角希望成为神，这会成为后续秘密。");
  const types = new Set(result.items.map((item) => item.entityType));
  assert.ok(types.has("世界本源"));
  assert.ok(types.has("规则"));
  assert.ok(types.has("组织"));
  assert.ok(types.has("人物目标"));
  assert.ok(types.has("历史事件"));
  assert.ok(types.has("秘密"));
  assert.ok(result.items.length >= 6);
});

test("本地候选保留作者主干并生成差异方向", () => {
  const item = localIdeaAnalysis("一种能力可以交换寿命，但必须付出记忆。").items[0];
  const candidates = localCandidates(item, 3);
  assert.deepEqual(candidates.map((candidate) => candidate.direction), ["safe", "dramatic", "ambitious"]);
  for (const candidate of candidates) assert.match(String(candidate.generatedFields.description), /交换寿命/);
  assert.notEqual(candidates[0].generatedFields.description, candidates[2].generatedFields.description);
});

test("创意原文可保存、分析，未确认候选不会进入正史", async () => {
  const db = getDatabase();
  const before = Number((db.prepare("SELECT COUNT(*) count FROM world_entries WHERE project_id = ? AND deleted_at IS NULL").get(projectId) as { count: number }).count);
  const rawText = "世界的底层由名字构成，但所有改名都必须失去一段记忆。";
  const saved = await postIdea(request("/api/ideas", { action: "saveDraft", projectId, rawText, mode: "智能补全" }));
  assert.equal(saved.status, 201);
  const savedBody = await saved.json() as { entry: { id: string; raw_text: string } };
  assert.equal(savedBody.entry.raw_text, rawText);
  const analyzed = await postIdea(request("/api/ideas", { action: "analyze", projectId, entryId: savedBody.entry.id, rawText, mode: "深度设计", useAI: false }));
  const analyzedBody = await analyzed.json() as { items: Array<{ candidates: unknown[] }>; error?: string };
  assert.equal(analyzed.status, 200, analyzedBody.error);
  assert.ok(analyzedBody.items.length >= 1);
  assert.ok(analyzedBody.items.every((item) => item.candidates.length === 3));
  const after = Number((db.prepare("SELECT COUNT(*) count FROM world_entries WHERE project_id = ? AND deleted_at IS NULL").get(projectId) as { count: number }).count);
  assert.equal(after, before);
});

test("锁定字段不能被候选覆盖", async () => {
  const db = getDatabase();
  const field = db.prepare(`
    SELECT f.id, i.entry_id FROM idea_candidate_fields f
    JOIN idea_candidates c ON c.id = f.candidate_id JOIN idea_extracted_items i ON i.id = c.item_id
    WHERE f.locked = 1 AND f.deleted_at IS NULL ORDER BY f.created_at DESC LIMIT 1
  `).get() as { id: string; entry_id: string };
  const response = await postIdea(request("/api/ideas", {
    action: "updateField", projectId, entryId: field.entry_id, fieldId: field.id,
    candidateValue: "覆盖作者原文"
  }));
  assert.equal(response.status, 400);
  const row = db.prepare("SELECT original_value, candidate_value FROM idea_candidate_fields WHERE id = ?").get(field.id) as { original_value: string; candidate_value: string };
  assert.equal(row.candidate_value, row.original_value);
});

test("多实体可部分确认、写入多系统并整批回滚", async () => {
  const db = getDatabase();
  const tables = ["world_entries", "characters", "rule_nodes", "organizations", "timeline_events"];
  const before = Object.fromEntries(tables.map((table) => [table, Number((db.prepare(`SELECT COUNT(*) count FROM "${table}" WHERE project_id = ? AND deleted_at IS NULL`).get(projectId) as { count: number }).count)]));
  const rawText = "世界由定义构成。新时代宗门尝试把法则工业化。主角希望保护普通人。旧时代因此爆发战争，某个秘密将在后续揭晓。";
  const analyzed = await postIdea(request("/api/ideas", { action: "analyze", projectId, rawText, mode: "智能补全", useAI: false }));
  const body = await analyzed.json() as { entry: { id: string }; items: Array<Record<string, any>>; error?: string };
  assert.equal(analyzed.status, 200, body.error);
  const wanted = new Set(["world_entries", "characters", "rule_nodes", "organizations", "timeline_events"]);
  const chosen: string[] = [];
  for (const item of body.items) {
    const destination = item.destinations.find((row: Record<string, unknown>) => row.selected);
    if (wanted.has(destination?.target_table) && !chosen.some((id) => id === item.candidates[0]?.id)) chosen.push(item.candidates[0].id);
  }
  assert.ok(chosen.length >= 4);
  const preflight = await postIdea(request("/api/ideas", { action: "preflight", projectId, entryId: body.entry.id, candidateIds: chosen }));
  const preflightBody = await preflight.json() as { report: { blocking: number } };
  assert.equal(preflightBody.report.blocking, 0);
  const committed = await postIdea(request("/api/ideas", { action: "commit", projectId, entryId: body.entry.id, candidateIds: chosen }));
  assert.equal(committed.status, 200);
  const committedBody = await committed.json() as { result: { batchId: string; created: Array<{ table: string }> } };
  assert.ok(committedBody.result.created.length >= 4);
  assert.ok(committedBody.result.created.some((item) => item.table === "world_entries"));
  assert.ok(committedBody.result.created.some((item) => item.table === "rule_nodes"));
  const partial = db.prepare("SELECT status FROM idea_inbox_entries WHERE id = ?").get(body.entry.id) as { status: string };
  assert.match(partial.status, /部分写入|已写入/);
  const rolledBack = await postIdea(request("/api/ideas", { action: "rollback", projectId, entryId: body.entry.id, batchId: committedBody.result.batchId }));
  assert.equal(rolledBack.status, 200);
  for (const table of tables) {
    const after = Number((db.prepare(`SELECT COUNT(*) count FROM "${table}" WHERE project_id = ? AND deleted_at IS NULL`).get(projectId) as { count: number }).count);
    assert.equal(after, before[table], `${table} 应恢复到写入前`);
  }
});

test("不存在的关联实体会在写入前被阻断", async () => {
  const db = getDatabase();
  const rawText = "一个新地点建立在不存在的城市之上。";
  const response = await postIdea(request("/api/ideas", { action: "analyze", projectId, rawText, mode: "智能补全", useAI: false }));
  const body = await response.json() as { entry: { id: string }; items: Array<Record<string, any>>; error?: string };
  assert.equal(response.status, 200, body.error);
  const item = body.items[0];
  db.prepare("UPDATE idea_extracted_items SET related_entity_ids = ? WHERE id = ?").run(JSON.stringify(["missing_entity_123456"]), item.id);
  const preflight = await postIdea(request("/api/ideas", { action: "preflight", projectId, entryId: body.entry.id, candidateIds: [item.candidates[0].id] }));
  const result = await preflight.json() as { report: { blocking: number; issues: Array<{ type: string }> } };
  assert.equal(result.report.blocking, 1);
  assert.ok(result.report.issues.some((issue) => issue.type === "无效关联"));
});

test("DeepSeek 请求失败时仍保留原始想法", async () => {
  const db = getDatabase();
  const secret = ["sk", "idea-fixture", "failure"].join("-");
  process.env.DEEPSEEK_API_KEY = secret;
  globalThis.fetch = async () => new Response(JSON.stringify({ error: { message: "temporary unavailable" } }), { status: 503, headers: { "Content-Type": "application/json" } });
  const rawText = "这条创意必须在网络失败后保留。";
  try {
    const response = await postIdea(request("/api/ideas", { action: "analyze", projectId, rawText, mode: "智能补全", useAI: true }));
    assert.equal(response.status, 400);
    const payload = await response.json() as { entryId: string };
    const row = db.prepare("SELECT raw_text, status FROM idea_inbox_entries WHERE id = ?").get(payload.entryId) as { raw_text: string; status: string };
    assert.equal(row.raw_text, rawText);
    assert.equal(row.status, "处理失败");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = originalKey;
  }
});

test("空白项目模板可创建项目且不导入小说内容", async () => {
  const db = getDatabase();
  const template = JSON.parse(fs.readFileSync(path.join(process.cwd(), "templates", "empty-project-template.json"), "utf8"));
  db.exec("SAVEPOINT empty_template_import");
  try {
    const response = await postWorkspace(request("/api/workspace", { action: "importProjectTemplate", name: "临时空项目", template }));
    assert.equal(response.status, 201);
    const payload = await response.json() as { projectId: string };
    const counts = ["characters", "world_entries", "rule_nodes", "organizations", "chapters"].map((table) =>
      Number((db.prepare(`SELECT COUNT(*) count FROM "${table}" WHERE project_id = ?`).get(payload.projectId) as { count: number }).count)
    );
    assert.deepEqual(counts, [0, 0, 0, 0, 0]);
  } finally {
    db.exec("ROLLBACK TO empty_template_import");
    db.exec("RELEASE empty_template_import");
  }
});

test("空白数据库无用户内容，安全扫描能发现测试密钥", () => {
  const emptyDatabase = path.join(process.cwd(), "templates", "empty-system.sqlite");
  assert.deepEqual(verifyEmptyDatabase(emptyDatabase), []);
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "novel-clean-scan-"));
  try {
    const secret = ["sk", "scanner-fixture", "must-be-found"].join("-");
    fs.writeFileSync(path.join(temp, "fixture.txt"), `token=${secret}`, "utf8");
    const issues = scanDirectory(temp);
    assert.ok(issues.some((issue: { reason: string }) => /API Key/.test(issue.reason)));
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test.after(() => {
  globalThis.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.DEEPSEEK_API_KEY;
  else process.env.DEEPSEEK_API_KEY = originalKey;
  closeDatabase();
});
