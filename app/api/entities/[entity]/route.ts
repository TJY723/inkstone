import { NextRequest, NextResponse } from "next/server";
import { entityDefinitions } from "@/lib/entities";
import { getDatabase, nowIso, stableId } from "@/lib/database";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ entity: string }> };

function definition(entity: string) {
  return entityDefinitions[entity];
}

function cleanInput(entity: string, input: Record<string, unknown>) {
  const def = definition(entity);
  const allowed = new Set([
    ...def.fields.map((field) => field.key),
    ...(entity === "rules" ? ["x", "y"] : [])
  ]);
  return Object.fromEntries(
    Object.entries(input)
      .filter(([key]) => allowed.has(key))
      .map(([key, value]) => {
        const field = def.fields.find((item) => item.key === key);
        if (field?.type === "boolean") return [key, value ? 1 : 0];
        if (field?.type === "number") return [key, Number(value) || 0];
        return [key, value ?? ""];
      })
  );
}

export async function GET(request: NextRequest, { params }: Params) {
  const { entity } = await params;
  const def = definition(entity);
  if (!def) return NextResponse.json({ error: "未知实体类型" }, { status: 404 });
  const versionEntityId = request.nextUrl.searchParams.get("versions");
  if (versionEntityId) {
    const versions = getDatabase().prepare(`
      SELECT * FROM entity_versions
      WHERE entity_type = ? AND entity_id = ? AND deleted_at IS NULL
      ORDER BY version_number DESC
    `).all(entity, versionEntityId);
    return NextResponse.json(versions);
  }
  const includeDeleted = request.nextUrl.searchParams.get("deleted") === "1";
  const rows = getDatabase()
    .prepare(`SELECT * FROM "${def.table}" ${includeDeleted ? "" : "WHERE deleted_at IS NULL"} ORDER BY updated_at DESC`)
    .all();
  return NextResponse.json(rows);
}

export async function POST(request: NextRequest, { params }: Params) {
  const { entity } = await params;
  const def = definition(entity);
  if (!def) return NextResponse.json({ error: "未知实体类型" }, { status: 404 });
  const db = getDatabase();
  const body = await request.json() as Record<string, unknown>;
  const values: Record<string, unknown> = {
    id: stableId(entity.slice(0, 8)),
    ...(def.projectScoped ? { project_id: body.project_id ?? "project_only_law" } : {}),
    ...cleanInput(entity, body),
    created_at: nowIso(),
    updated_at: nowIso(),
    deleted_at: null
  };
  const keys = Object.keys(values);
  db.prepare(`INSERT INTO "${def.table}" (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(values);
  const row = db.prepare(`SELECT * FROM "${def.table}" WHERE id = ?`).get(values.id);
  return NextResponse.json(row, { status: 201 });
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const { entity } = await params;
  const def = definition(entity);
  if (!def) return NextResponse.json({ error: "未知实体类型" }, { status: 404 });
  const body = await request.json() as Record<string, unknown>;
  const id = String(body.id ?? "");
  if (!id) return NextResponse.json({ error: "缺少记录 ID" }, { status: 400 });
  const db = getDatabase();
  const before = db.prepare(`SELECT * FROM "${def.table}" WHERE id = ? AND deleted_at IS NULL`).get(id) as Record<string, unknown> | undefined;
  if (!before) return NextResponse.json({ error: "记录不存在或已废弃" }, { status: 404 });
  if (entity === "world" && before.is_locked && !body.acknowledgeImpact) {
    const references = db.prepare(`
      SELECT cr.id,cr.chapter_id,cr.snippet,c.title AS chapter_title
      FROM chapter_references cr JOIN chapters c ON c.id = cr.chapter_id
      WHERE cr.entity_type = 'world' AND cr.entity_id = ? AND cr.deleted_at IS NULL
      ORDER BY c.sort_order
    `).all(id);
    const links = db.prepare(`
      SELECT * FROM entity_links
      WHERE deleted_at IS NULL AND ((from_type = 'world' AND from_id = ?) OR (to_type = 'world' AND to_id = ?))
    `).all(id, id);
    return NextResponse.json({
      error: "该设定已正史锁定，修改前必须确认影响范围。",
      impact: { references, links, chapterCount: (references as unknown[]).length, linkedEntityCount: (links as unknown[]).length }
    }, { status: 409 });
  }
  const values: Record<string, unknown> = { ...cleanInput(entity, body), updated_at: nowIso() };
  const keys = Object.keys(values);
  if (keys.length === 1) return NextResponse.json({ error: "没有可更新字段" }, { status: 400 });
  const update = db.transaction(() => {
    const versionNumber = Number((db.prepare(`
      SELECT MAX(version_number) AS version FROM entity_versions
      WHERE entity_type = ? AND entity_id = ?
    `).get(entity, id) as { version?: number } | undefined)?.version || 0) + 1;
    const version = {
      id: stableId("entityversion"),
      project_id: String(before.project_id || body.project_id || "project_only_law"),
      entity_type: entity,
      entity_id: id,
      version_number: versionNumber,
      snapshot: JSON.stringify(before),
      change_note: String(body.changeNote || "修改前自动快照"),
      source_chapter_id: body.sourceChapterId ? String(body.sourceChapterId) : null,
      created_at: nowIso(),
      updated_at: nowIso(),
      deleted_at: null
    };
    const versionKeys = Object.keys(version);
    db.prepare(`INSERT INTO entity_versions (${versionKeys.map((key) => `"${key}"`).join(",")}) VALUES (${versionKeys.map((key) => `@${key}`).join(",")})`).run(version);
    if (entity === "promptModules") {
      const moduleVersion = Number(before.version_number || 1);
      db.prepare(`
        INSERT INTO prompt_module_versions (
          id, module_id, version_number, name, content, snapshot, change_note,
          created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
      `).run(
        stableId("promptversion"), id, moduleVersion, String(before.name || ""),
        String(before.content || ""), JSON.stringify(before),
        String(body.changeNote || "提示词模块修改前版本"), nowIso(), nowIso()
      );
      values.version_number = moduleVersion + 1;
      if (!keys.includes("version_number")) keys.push("version_number");
    }
    db.prepare(`UPDATE "${def.table}" SET ${keys.map((key) => `"${key}" = @${key}`).join(",")} WHERE id = @id`).run({ ...values, id });
    if (entity === "relationships") {
      const after = { ...before, ...values };
      const history = {
        id: stableId("relhistory"),
        relationship_id: id,
        chapter_id: body.sourceChapterId ? String(body.sourceChapterId) : null,
        event_id: null,
        change_summary: String(body.changeNote || "关系档案更新"),
        before_snapshot: JSON.stringify(before),
        after_snapshot: JSON.stringify(after),
        created_at: nowIso(),
        updated_at: nowIso(),
        deleted_at: null
      };
      const historyKeys = Object.keys(history);
      db.prepare(`INSERT INTO relationship_history (${historyKeys.map((key) => `"${key}"`).join(",")}) VALUES (${historyKeys.map((key) => `@${key}`).join(",")})`).run(history);
    }
  });
  update();
  const row = db.prepare(`SELECT * FROM "${def.table}" WHERE id = ?`).get(id);
  return NextResponse.json(row);
}

export async function DELETE(request: NextRequest, { params }: Params) {
  const { entity } = await params;
  const def = definition(entity);
  if (!def) return NextResponse.json({ error: "未知实体类型" }, { status: 404 });
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "缺少记录 ID" }, { status: 400 });
  const db = getDatabase();
  const stamp = nowIso();
  const remove = db.transaction(() => {
    db.prepare(`UPDATE "${def.table}" SET deleted_at = ?, updated_at = ? WHERE id = ?`).run(stamp, stamp, id);
    db.prepare(`
      UPDATE entity_links SET deleted_at = ?, updated_at = ?
      WHERE (from_type = ? AND from_id = ?) OR (to_type = ? AND to_id = ?)
    `).run(stamp, stamp, entity, id, entity, id);
    db.prepare("UPDATE chapter_references SET deleted_at = ?, updated_at = ? WHERE entity_type = ? AND entity_id = ?")
      .run(stamp, stamp, entity, id);
  });
  remove();
  return NextResponse.json({ ok: true, id });
}
