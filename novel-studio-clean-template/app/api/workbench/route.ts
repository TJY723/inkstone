import { NextRequest, NextResponse } from "next/server";
import { getDatabase, nowIso, stableId } from "@/lib/database";

export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;

const allowedTables = new Set([
  "organization_positions", "organization_members", "organization_states",
  "organization_resources", "organization_relationships", "organization_timeline_events",
  "character_timeline_events", "world_timelines", "timeline_dependencies",
  "timeline_participants", "location_connections", "travel_rules", "ability_usages",
  "item_states", "prompt_test_runs", "prompt_test_scores"
]);

const prefixes: Record<string, string> = {
  organization_positions: "org_position",
  organization_members: "org_member",
  organization_states: "org_state",
  organization_resources: "org_resource",
  organization_relationships: "org_relation",
  organization_timeline_events: "org_event",
  character_timeline_events: "character_event",
  world_timelines: "world_timeline",
  timeline_dependencies: "timeline_dependency",
  timeline_participants: "timeline_participant",
  location_connections: "location_connection",
  travel_rules: "travel_rule",
  ability_usages: "ability_usage",
  item_states: "item_state",
  prompt_test_runs: "prompt_test_run",
  prompt_test_scores: "prompt_test_score"
};

function columnsFor(table: string) {
  return (getDatabase().prepare(`PRAGMA table_info("${table}")`).all() as Array<{ name: string }>).map((column) => column.name);
}

function clean(table: string, input: Row) {
  const allowed = new Set(columnsFor(table).filter((column) => !["id", "created_at", "updated_at", "deleted_at"].includes(column)));
  return Object.fromEntries(Object.entries(input).filter(([key]) => allowed.has(key)).map(([key, value]) => [key, value ?? ""]));
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as Row;
    const action = String(body.action || "");
    const table = String(body.table || "");
    const db = getDatabase();
    const project = db.prepare("SELECT id FROM projects WHERE deleted_at IS NULL LIMIT 1").get() as { id: string } | undefined;
    if (!project) return NextResponse.json({ error: "没有可用项目" }, { status: 404 });

    if (action === "restorePromptVersion") {
      const version = db.prepare("SELECT * FROM prompt_module_versions WHERE id = ? AND deleted_at IS NULL").get(String(body.versionId || "")) as Row | undefined;
      if (!version) return NextResponse.json({ error: "提示词版本不存在" }, { status: 404 });
      const current = db.prepare("SELECT * FROM prompt_modules WHERE id = ? AND project_id IN (?, '__system__') AND deleted_at IS NULL").get(version.module_id, project.id) as Row | undefined;
      if (!current) return NextResponse.json({ error: "提示词模块不存在" }, { status: 404 });
      const nextVersion = Number(current.version_number || 1) + 1;
      const timestamp = nowIso();
      const transaction = db.transaction(() => {
        db.prepare(`
          INSERT INTO prompt_module_versions (
            id, module_id, version_number, name, content, snapshot, change_note,
            created_at, updated_at, deleted_at
          ) VALUES (?, ?, ?, ?, ?, ?, '恢复前自动版本', ?, ?, NULL)
        `).run(stableId("promptversion"), current.id, current.version_number, current.name, current.content, JSON.stringify(current), timestamp, timestamp);
        db.prepare("UPDATE prompt_modules SET name = ?, content = ?, version_number = ?, updated_at = ? WHERE id = ?")
          .run(version.name, version.content, nextVersion, timestamp, current.id);
      });
      transaction();
      return NextResponse.json({ ok: true, versionNumber: nextVersion });
    }

    if (!allowedTables.has(table)) return NextResponse.json({ error: "不允许操作该数据表" }, { status: 400 });
    const timestamp = nowIso();

    if (action === "create") {
      const values: Row = {
        id: stableId(prefixes[table] || "record"),
        ...clean(table, body.values as Row || {}),
        created_at: timestamp,
        updated_at: timestamp,
        deleted_at: null
      };
      if (columnsFor(table).includes("project_id") && !values.project_id) values.project_id = project.id;
      const keys = Object.keys(values);
      db.prepare(`INSERT INTO "${table}" (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(values);
      return NextResponse.json(db.prepare(`SELECT * FROM "${table}" WHERE id = ?`).get(values.id), { status: 201 });
    }

    const id = String(body.id || "");
    if (!id) return NextResponse.json({ error: "缺少记录 ID" }, { status: 400 });
    const existing = db.prepare(`SELECT * FROM "${table}" WHERE id = ?`).get(id) as Row | undefined;
    if (!existing) return NextResponse.json({ error: "记录不存在" }, { status: 404 });

    if (action === "update") {
      const values = { ...clean(table, body.values as Row || {}), updated_at: timestamp };
      const keys = Object.keys(values);
      if (keys.length === 1) return NextResponse.json({ error: "没有可更新字段" }, { status: 400 });
      db.prepare(`UPDATE "${table}" SET ${keys.map((key) => `"${key}" = @${key}`).join(",")} WHERE id = @id`).run({ ...values, id });
      return NextResponse.json(db.prepare(`SELECT * FROM "${table}" WHERE id = ?`).get(id));
    }

    if (action === "delete") {
      db.prepare(`UPDATE "${table}" SET deleted_at = ?, updated_at = ? WHERE id = ?`).run(timestamp, timestamp, id);
      return NextResponse.json({ ok: true });
    }

    if (action === "restore") {
      db.prepare(`UPDATE "${table}" SET deleted_at = NULL, updated_at = ? WHERE id = ?`).run(timestamp, id);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "未知工作台操作" }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "工作台操作失败" }, { status: 400 });
  }
}
