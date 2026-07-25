import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { closeDatabase, getDatabase } from "../lib/database";
import { GET as getBootstrap } from "../app/api/bootstrap/route";
import { POST as postWorkspace } from "../app/api/workspace/route";

function request(body: Record<string, unknown>) {
  return new NextRequest("http://localhost/api/workspace", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("正常初始化保持空工作区，不自动写入演示 Seed", async () => {
  const database = getDatabase();
  assert.equal(
    (database.prepare("SELECT COUNT(*) AS count FROM projects").get() as { count: number }).count,
    0,
  );
  const response = await getBootstrap();
  const payload = (await response.json()) as { emptyWorkspace: boolean; project: unknown };
  assert.equal(response.status, 200);
  assert.equal(payload.emptyWorkspace, true);
  assert.equal(payload.project, null);
});

test("只填写名称即可创建没有示例内容的空白项目", async () => {
  const response = await postWorkspace(
    request({ action: "createProject", name: "空白项目验收" }),
  );
  const payload = (await response.json()) as { projectId: string };
  assert.equal(response.status, 201);
  const database = getDatabase();
  assert.ok(database.prepare("SELECT 1 FROM projects WHERE id = ?").get(payload.projectId));
  for (const table of [
    "volumes",
    "chapters",
    "characters",
    "organizations",
    "rule_nodes",
    "world_entries",
    "timeline_events",
    "foreshadowing",
  ]) {
    assert.equal(
      (database.prepare(`SELECT COUNT(*) AS count FROM "${table}"`).get() as { count: number })
        .count,
      0,
      `${table} 不应被自动填充`,
    );
  }
});

test("GPT 设计资料导入只进入待确认区", async () => {
  const database = getDatabase();
  const project = database.prepare("SELECT id FROM projects LIMIT 1").get() as { id: string };
  const beforeCanon = (
    database.prepare("SELECT COUNT(*) AS count FROM canon_facts").get() as { count: number }
  ).count;
  const response = await postWorkspace(
    request({
      action: "importDesignMaterial",
      projectId: project.id,
      format: "json",
      materialType: "world",
      sourceName: "world.json",
      content: JSON.stringify({
        world: [{ name: "候选世界本源", description: "只用于导入验收" }],
        characters: [{ name: "候选人物", identity: "尚未确认" }],
      }),
    }),
  );
  const payload = (await response.json()) as {
    imported: number;
    wroteCanon: boolean;
    destination: string;
  };
  assert.equal(response.status, 200);
  assert.equal(payload.imported, 2);
  assert.equal(payload.wroteCanon, false);
  assert.equal(payload.destination, "资料解析与待确认区");
  assert.equal(
    (
      database
        .prepare("SELECT COUNT(*) AS count FROM pending_extractions WHERE status = '待确认'")
        .get() as { count: number }
    ).count,
    2,
  );
  assert.equal(
    (database.prepare("SELECT COUNT(*) AS count FROM world_entries").get() as { count: number })
      .count,
    0,
  );
  assert.equal(
    (database.prepare("SELECT COUNT(*) AS count FROM characters").get() as { count: number })
      .count,
    0,
  );
  assert.equal(
    (
      database.prepare("SELECT COUNT(*) AS count FROM canon_facts").get() as {
        count: number;
      }
    ).count,
    beforeCanon,
  );
});

test.after(() => closeDatabase());
