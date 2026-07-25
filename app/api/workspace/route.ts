import { NextRequest, NextResponse } from "next/server";
import { getDatabase, nowIso, stableId } from "@/lib/database";

export const dynamic = "force-dynamic";

type JsonMap = Record<string, unknown>;

const importTypes: Record<string, { extractionType: string; targetType: string }> = {
  world: { extractionType: "世界设定候选", targetType: "world_entries" },
  character: { extractionType: "人物候选", targetType: "characters" },
  organization: { extractionType: "组织候选", targetType: "organizations" },
  rule: { extractionType: "法则候选", targetType: "rule_nodes" },
  location: { extractionType: "地点候选", targetType: "locations" },
  timeline: { extractionType: "时间线候选", targetType: "timeline_events" },
  outline: { extractionType: "大纲候选", targetType: "plotlines" },
  foreshadowing: { extractionType: "伏笔候选", targetType: "foreshadowing" },
  notes: { extractionType: "作者备注", targetType: "author_notes" },
};

function insert(table: string, row: JsonMap) {
  const database = getDatabase();
  const keys = Object.keys(row);
  database
    .prepare(
      `INSERT INTO "${table}" (${keys.map((key) => `"${key}"`).join(",")}) VALUES (${keys.map((key) => `@${key}`).join(",")})`,
    )
    .run(row);
}

function candidateTitle(value: unknown, fallback: string) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const row = value as JsonMap;
    return String(row.name || row.title || row.label || fallback).slice(0, 120);
  }
  return fallback;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as JsonMap;
    const action = String(body.action || "");
    const database = getDatabase();

    if (action === "createProject") {
      const name = String(body.name || "").trim();
      if (!name) throw new Error("请填写项目名称");
      if (name.length > 120) throw new Error("项目名称不能超过 120 个字符");
      const id = stableId("project");
      const stamp = nowIso();
      insert("projects", {
        id,
        name,
        synopsis: String(body.synopsis || "").trim().slice(0, 1000),
        genre: String(body.genre || "").trim().slice(0, 80),
        current_volume_id: null,
        current_chapter_id: null,
        backup_retention: 10,
        last_auto_backup_at: null,
        expected_length: Math.max(0, Number(body.expectedLength || 0)),
        language: String(body.language || "zh-CN").slice(0, 20),
        ai_enabled: body.aiEnabled === false ? 0 : 1,
        external_design_import: body.externalDesignImport ? 1 : 0,
        created_at: stamp,
        updated_at: stamp,
        deleted_at: null,
      });
      return NextResponse.json({ ok: true, projectId: id }, { status: 201 });
    }

    if (action === "importProjectTemplate") {
      const template = body.template as JsonMap | undefined;
      if (!template || template.format !== "novel-studio-empty-project" || Number(template.version) !== 1) {
        throw new Error("不是受支持的空白项目模板");
      }
      const templateProject = template.project as JsonMap | undefined;
      const name = String(body.name || templateProject?.name || "").trim();
      if (!name) throw new Error("导入空白模板时请填写项目名称");
      const contentArrays = ["characters", "organizations", "rules", "locations", "items", "plotlines", "volumes", "chapters", "foreshadowing", "ideaInbox", "pendingCandidates"];
      if (contentArrays.some((key) => Array.isArray(template[key]) && (template[key] as unknown[]).length > 0)) {
        throw new Error("该文件不是空白项目模板：检测到具体小说内容");
      }
      const id = stableId("project");
      const stamp = nowIso();
      insert("projects", {
        id, name, synopsis: String(templateProject?.synopsis || "").slice(0, 1000),
        genre: String(templateProject?.genre || "").slice(0, 80), current_volume_id: null,
        current_chapter_id: null, backup_retention: 10, last_auto_backup_at: null,
        expected_length: Math.max(0, Number(templateProject?.expectedLength || 0)),
        language: String(templateProject?.language || "zh-CN").slice(0, 20), ai_enabled: 1,
        external_design_import: 0, created_at: stamp, updated_at: stamp, deleted_at: null
      });
      return NextResponse.json({ ok: true, projectId: id, importedTemplate: true }, { status: 201 });
    }

    if (action === "importDesignMaterial") {
      const projectId = String(body.projectId || "");
      const project = database
        .prepare("SELECT id FROM projects WHERE id = ? AND deleted_at IS NULL")
        .get(projectId);
      if (!project) throw new Error("目标项目不存在");
      const rawContent = String(body.content || "").trim();
      if (!rawContent) throw new Error("导入内容不能为空");
      if (Buffer.byteLength(rawContent, "utf8") > 2 * 1024 * 1024) {
        throw new Error("单次导入不能超过 2 MB");
      }
      const format = String(body.format || "text").toLowerCase();
      const sourceName = String(body.sourceName || "粘贴的 GPT 设计资料").slice(0, 180);
      const requestedType = String(body.materialType || "notes");
      const candidates: Array<{ type: string; title: string; content: string; payload: unknown }> = [];

      if (format === "json") {
        let parsed: unknown;
        try {
          parsed = JSON.parse(rawContent);
        } catch {
          throw new Error("JSON 解析失败，请检查文件或粘贴内容");
        }
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          for (const [key, value] of Object.entries(parsed as JsonMap)) {
            const normalizedKey =
              Object.keys(importTypes).find((type) => key.toLowerCase().includes(type)) ||
              requestedType;
            const values = Array.isArray(value) ? value : [value];
            for (const [index, entry] of values.entries()) {
              candidates.push({
                type: normalizedKey,
                title: candidateTitle(entry, `${sourceName} · ${key} ${index + 1}`),
                content: typeof entry === "string" ? entry : JSON.stringify(entry, null, 2),
                payload: entry,
              });
            }
          }
        } else {
          candidates.push({
            type: requestedType,
            title: sourceName,
            content: JSON.stringify(parsed, null, 2),
            payload: parsed,
          });
        }
      } else {
        candidates.push({
          type: requestedType,
          title: sourceName,
          content: rawContent,
          payload: { rawContent },
        });
      }
      if (candidates.length > 200) throw new Error("一次最多解析 200 条候选，请拆分后导入");

      const created: JsonMap[] = [];
      const save = database.transaction(() => {
        for (const candidate of candidates) {
          const definition = importTypes[candidate.type] || importTypes.notes;
          const stamp = nowIso();
          const row = {
            id: stableId("pending_import"),
            project_id: projectId,
            chapter_id: null,
            extraction_type: definition.extractionType,
            title: candidate.title,
            content: candidate.content,
            target_type: definition.targetType,
            status: "待确认",
            payload: JSON.stringify({
              source: "external-gpt-design",
              sourceName,
              format,
              materialType: candidate.type,
              original: candidate.payload,
            }),
            confidence: 60,
            diff_text: `候选新增：${candidate.content.slice(0, 500)}`,
            created_at: stamp,
            updated_at: stamp,
            deleted_at: null,
          };
          insert("pending_extractions", row);
          created.push(row);
        }
      });
      save();
      return NextResponse.json({
        ok: true,
        imported: created.length,
        destination: "资料解析与待确认区",
        wroteCanon: false,
        candidates: created,
      });
    }

    throw new Error("不支持的工作区操作");
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "工作区操作失败" },
      { status: 400 },
    );
  }
}
