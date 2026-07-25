import { NextRequest, NextResponse } from "next/server";
import { classifyAIError, estimateTokens, requestChat, type AIErrorInfo } from "@/lib/ai";
import { getDatabase } from "@/lib/database";
import { compilePrompt } from "@/lib/prompt-compiler";

export const dynamic = "force-dynamic";

type Row = Record<string, any>;

export async function POST(request: NextRequest) {
  const db = getDatabase();
  try {
    const body = await request.json() as Row;
    const project = db.prepare("SELECT * FROM projects WHERE deleted_at IS NULL LIMIT 1").get() as Row;
    const connection = db.prepare(`
      SELECT c.*, p.base_url, p.proxy_url
      FROM ai_connections c JOIN ai_providers p ON p.id = c.provider_id
      WHERE c.project_id = ? AND c.deleted_at IS NULL AND p.deleted_at IS NULL
      LIMIT 1
    `).get(project.id) as Row;
    const profile = db.prepare("SELECT * FROM ai_task_profiles WHERE id = ? AND project_id IN (?, '__system__') AND deleted_at IS NULL").get(body.taskProfileId, project.id) as Row;
    if (!profile) return NextResponse.json({ error: "AI 任务角色不存在" }, { status: 404 });
    const compilation = compilePrompt(db, {
      projectId: project.id,
      chapterId: body.chapterId || project.current_chapter_id,
      taskType: profile.name,
      userRequest: String(body.userRequest || ""),
      moduleIds: Array.isArray(body.moduleIds) ? body.moduleIds : undefined
    });
    const result = await requestChat({
      baseUrl: connection.base_url,
      proxyUrl: connection.proxy_url,
      requestTimeout: Number(profile.request_timeout),
      maxRetries: Number(profile.max_retries)
    }, {
      model: profile.model_id,
      messages: [{ role: "system", content: compilation.compiledPrompt }],
      temperature: Number(profile.temperature),
      top_p: Number(profile.top_p),
      max_tokens: Number(profile.max_output_tokens),
      stream: true,
      ...(profile.thinking_enabled
        ? { thinking: { type: "enabled" as const }, reasoning_effort: profile.reasoning_effort }
        : { thinking: { type: "disabled" as const } })
    });
    if (!result.response?.body) throw classifyAIError(502, "流式响应为空");
    return new Response(result.response.body, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Estimated-Input-Tokens": String(estimateTokens(compilation.compiledPrompt))
      }
    });
  } catch (error) {
    const detail = typeof error === "object" && error && "friendly" in error
      ? error as AIErrorInfo
      : classifyAIError(0, error instanceof Error ? error.message : error);
    return NextResponse.json({ error: detail.friendly, detail }, { status: 502 });
  }
}
