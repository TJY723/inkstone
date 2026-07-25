import { NextRequest, NextResponse } from "next/server";
import { getDatabase, nowIso, stableId } from "@/lib/database";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_: NextRequest, { params }: Params) {
  const { id } = await params;
  const db = getDatabase();
  const chapter = db.prepare("SELECT * FROM chapters WHERE id = ? AND deleted_at IS NULL").get(id);
  if (!chapter) return NextResponse.json({ error: "章节不存在" }, { status: 404 });
  return NextResponse.json({
    chapter,
    versions: db.prepare("SELECT * FROM chapter_versions WHERE chapter_id = ? AND deleted_at IS NULL ORDER BY created_at DESC").all(id),
    summaries: db.prepare("SELECT * FROM chapter_summaries WHERE chapter_id = ? AND deleted_at IS NULL ORDER BY created_at DESC").all(id),
    references: db.prepare("SELECT * FROM chapter_references WHERE chapter_id = ? AND deleted_at IS NULL ORDER BY created_at DESC").all(id),
    candidates: db.prepare("SELECT * FROM ai_candidates WHERE chapter_id = ? AND deleted_at IS NULL ORDER BY created_at DESC").all(id)
  });
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await request.json() as Record<string, unknown>;
  const db = getDatabase();
  const current = db.prepare("SELECT * FROM chapters WHERE id = ? AND deleted_at IS NULL").get(id) as Record<string, unknown> | undefined;
  if (!current) return NextResponse.json({ error: "章节不存在" }, { status: 404 });
  const allowed = [
    "title", "content", "outline", "summary", "pov_character_id", "story_time",
    "location_id", "plot_goal", "conflict", "must_happen", "forbidden_reveal",
    "involved_character_ids", "involved_organization_ids", "involved_rule_ids",
    "involved_item_ids", "involved_foreshadowing_ids", "optional_events",
    "forbidden_events", "target_words", "pace", "writing_style", "workflow_stage",
    "audit_status", "status", "sort_order", "is_locked", "outline_layout"
  ];
  const values = Object.fromEntries(Object.entries(body).filter(([key]) => allowed.includes(key)));
  const changesOnlyLock = Object.keys(values).every((key) => ["is_locked", "outline_layout"].includes(key));
  if (current.is_locked && !changesOnlyLock && !body.force) {
    return NextResponse.json({ error: "章节已锁定。请先解锁，或明确选择强制保存为新版本。" }, { status: 423 });
  }
  if (body.baseUpdatedAt && body.baseUpdatedAt !== current.updated_at && !body.force) {
    return NextResponse.json({
      error: "章节已在其他操作中更新，自动保存已暂停，避免覆盖新内容。",
      conflict: { serverUpdatedAt: current.updated_at, serverContent: current.content }
    }, { status: 409 });
  }
  if ("content" in values) {
    values.word_count = String(values.content ?? "").replace(/\s/g, "").length;
  }
  values.updated_at = nowIso();
  const keys = Object.keys(values);
  db.prepare(`UPDATE chapters SET ${keys.map((key) => `"${key}" = @${key}`).join(",")} WHERE id = @id`).run({ ...values, id });
  return NextResponse.json(db.prepare("SELECT * FROM chapters WHERE id = ?").get(id));
}

export async function POST(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await request.json() as { action?: string; note?: string };
  const db = getDatabase();
  const chapter = db.prepare("SELECT * FROM chapters WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  if (!chapter) return NextResponse.json({ error: "章节不存在" }, { status: 404 });

  if (body.action === "version") {
    const versionId = stableId("version");
    db.prepare("INSERT INTO chapter_versions (id,chapter_id,content,note,word_count,created_at,updated_at,deleted_at) VALUES (?,?,?,?,?,?,?,NULL)")
      .run(versionId, id, chapter.content, body.note || "手动版本", chapter.word_count, nowIso(), nowIso());
    return NextResponse.json({ ok: true, id: versionId });
  }

  if (body.action === "restoreVersion") {
    const version = db.prepare("SELECT * FROM chapter_versions WHERE id = ? AND chapter_id = ? AND deleted_at IS NULL").get(body.note, id) as Record<string, unknown> | undefined;
    if (!version) return NextResponse.json({ error: "版本不存在" }, { status: 404 });
    const restore = db.transaction(() => {
      db.prepare("INSERT INTO chapter_versions (id,chapter_id,content,note,word_count,created_at,updated_at,deleted_at) VALUES (?,?,?,?,?,?,?,NULL)")
        .run(stableId("version"), id, chapter.content, "恢复旧版本前自动快照", chapter.word_count, nowIso(), nowIso());
      db.prepare("UPDATE chapters SET content = ?, word_count = ?, updated_at = ? WHERE id = ?")
        .run(version.content, version.word_count, nowIso(), id);
    });
    restore();
    return NextResponse.json({ ok: true });
  }

  if (body.action === "compareVersion") {
    const version = db.prepare("SELECT * FROM chapter_versions WHERE id = ? AND chapter_id = ? AND deleted_at IS NULL").get(body.note, id) as Record<string, unknown> | undefined;
    if (!version) return NextResponse.json({ error: "版本不存在" }, { status: 404 });
    const currentLines = String(chapter.content || "").split("\n");
    const oldLines = String(version.content || "").split("\n");
    const max = Math.max(currentLines.length, oldLines.length);
    const diff = Array.from({ length: max }, (_, index) => {
      if (oldLines[index] === currentLines[index]) return { type: "same", line: currentLines[index] || "" };
      return { type: "changed", before: oldLines[index] || "", after: currentLines[index] || "" };
    });
    return NextResponse.json({ diff, version });
  }

  if (body.action === "duplicate") {
    const duplicateId = stableId("chapter");
    const nextOrder = Number(chapter.sort_order) + 1;
    db.prepare("UPDATE chapters SET sort_order = sort_order + 1 WHERE volume_id = ? AND sort_order >= ?").run(chapter.volume_id, nextOrder);
    const copy = { ...chapter, id: duplicateId, title: `${chapter.title}（副本）`, sort_order: nextOrder, status: "草稿", created_at: nowIso(), updated_at: nowIso(), deleted_at: null };
    const keys = Object.keys(copy);
    db.prepare(`INSERT INTO chapters (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(copy);
    return NextResponse.json(copy, { status: 201 });
  }

  if (body.action === "snapshot") {
    const states = db.prepare("SELECT * FROM character_states WHERE chapter_id = ? AND is_snapshot = 0 AND deleted_at IS NULL").all(id) as Record<string, unknown>[];
    for (const state of states) {
      const copy = { ...state, id: stableId("snapshot"), is_snapshot: 1, created_at: nowIso(), updated_at: nowIso() };
      const keys = Object.keys(copy);
      db.prepare(`INSERT INTO character_states (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`).run(copy);
    }
    return NextResponse.json({ ok: true, count: states.length });
  }

  return NextResponse.json({ error: "未知章节动作" }, { status: 400 });
}
