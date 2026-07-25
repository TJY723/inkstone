"use client";

import { useEffect, useMemo, useState } from "react";
import {
  IconArrowRight, IconCheck, IconDownload, IconEdit, IconFileImport,
  IconHistory, IconLock, IconLockOpen, IconRefresh, IconRestore,
  IconShieldCheck, IconSparkles, IconTrash, IconX
} from "@tabler/icons-react";
import { generatorFields, generatorLabels, generatorSteps, type GeneratorType } from "@/lib/generator";

type Row = Record<string, any>;

async function generatorApi(payload: Row) {
  const response = await fetch("/api/generators", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "生成器操作失败");
  return result;
}

async function reviewApi(payload: Row) {
  const response = await fetch("/api/external-review", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "外部审阅操作失败");
  return result;
}

function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== "string") return (value as T) ?? fallback;
  try { return JSON.parse(value) as T; } catch { return fallback; }
}

const roleByType: Record<GeneratorType, string> = {
  rule: "法则架构师", character: "人物设计师", organization: "组织设计师"
};

export function GeneratorWorkbench({ type, data, onRefresh, onToast }: {
  type: GeneratorType;
  data: Row;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
}) {
  const [catalog, setCatalog] = useState<Row>({ sessions: [], templates: [], roles: [] });
  const [bundle, setBundle] = useState<Row | null>(null);
  const [backbone, setBackbone] = useState<Row>({});
  const [policies, setPolicies] = useState<Record<string, string>>({});
  const [mode, setMode] = useState("极简");
  const [candidateCount, setCandidateCount] = useState(3);
  const [templateId, setTemplateId] = useState("");
  const [relevantIds, setRelevantIds] = useState<string[]>([]);
  const [busy, setBusy] = useState("");
  const [preflight, setPreflight] = useState<Row | null>(null);
  const [templateName, setTemplateName] = useState("");

  const loadCatalog = async () => {
    const response = await fetch(`/api/generators?projectId=${encodeURIComponent(data.project.id)}`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "加载生成器失败");
    setCatalog(result);
  };
  const loadSession = async (sessionId: string) => {
    const response = await fetch(`/api/generators?sessionId=${encodeURIComponent(sessionId)}`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "加载会话失败");
    setBundle(result);
    setBackbone(parseJson(result.session.input_backbone, {}));
    setPolicies(parseJson(result.session.field_policies, {}));
    setMode(result.session.mode || "极简");
    setTemplateId(result.session.selected_template_id || "");
  };

  // Initial project-bound catalog load; action handlers refresh it after mutations.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadCatalog().catch((error) => onToast(error.message)); }, [data.project.id]);

  const templates = (catalog.templates || []).filter((item: Row) => item.generator_type === type);
  const sessions = (catalog.sessions || []).filter((item: Row) => item.generator_type === type);
  const currentStep = Number(bundle?.session?.current_step || 1);
  const fields = generatorFields[type];
  const candidates = bundle?.candidates || [];
  const minimalKeys: Record<GeneratorType, string[]> = {
    rule: ["name", "surfaceAbility", "userPurpose", "stage"],
    character: ["name", "plotRole", "coreDesire", "relationToProtagonist", "advantage", "disadvantage"],
    organization: ["type", "goal", "trueGoal", "coreFeature", "worldRelation"]
  };
  const canonOptions = useMemo(() => [
    ...data.world.map((row: Row) => ({ ...row, entityLabel: "世界" })),
    ...data.rules.map((row: Row) => ({ ...row, entityLabel: "法则" })),
    ...data.characters.map((row: Row) => ({ ...row, entityLabel: "人物" })),
    ...data.organizations.map((row: Row) => ({ ...row, entityLabel: "组织" }))
  ].slice(0, 80), [data]);

  const act = async (name: string, task: () => Promise<any>, message?: string) => {
    setBusy(name);
    try {
      const result = await task();
      if (result?.bundle) setBundle(result.bundle);
      else if (result?.session) setBundle(result);
      if (message) onToast(message);
      return result;
    } catch (error) {
      onToast(error instanceof Error ? error.message : "操作失败");
      return null;
    } finally {
      setBusy("");
    }
  };

  const createSession = async () => {
    const result = await act("create", () => generatorApi({
      action: "createSession", projectId: data.project.id, generatorType: type, mode,
      name: `${backbone.name || "未命名"}·${generatorLabels[type]}生成`, backbone, fieldPolicies: policies,
      relevantEntityIds: relevantIds.join(","), templateId: templateId || null
    }), "生成会话已建立，草稿已保存");
    if (result) {
      setBundle(result);
      await loadCatalog();
    }
  };

  const ensureSession = async () => {
    if (bundle?.session?.id) return bundle.session.id as string;
    const result = await generatorApi({
      action: "createSession", projectId: data.project.id, generatorType: type, mode,
      name: `${backbone.name || "未命名"}·${generatorLabels[type]}生成`, backbone, fieldPolicies: policies,
      relevantEntityIds: relevantIds.join(","), templateId: templateId || null
    });
    setBundle(result);
    await loadCatalog();
    return result.session.id as string;
  };

  const saveDraft = async () => {
    const sessionId = await ensureSession();
    await act("save", () => generatorApi({ action: "saveDraft", projectId: data.project.id, sessionId, backbone, note: "作者手动保存" }), "草稿已保存");
  };

  const setPolicy = async (field: Row, policy: string) => {
    const next = { ...policies, [field.key]: policy };
    setPolicies(next);
    if (!bundle?.session?.id) return;
    await act(`policy-${field.key}`, () => generatorApi({
      action: "setFieldPolicy", projectId: data.project.id, sessionId: bundle.session.id,
      fieldKey: field.key, label: field.label, policy, value: backbone[field.key] || ""
    }));
  };

  const applyTemplate = (id: string) => {
    setTemplateId(id);
    const template = templates.find((item: Row) => item.id === id);
    if (!template) return;
    setBackbone((current) => ({ ...parseJson(template.default_backbone, {}), ...current }));
    setPolicies((current) => ({ ...parseJson(template.field_policies, {}), ...current }));
  };

  const generate = async () => {
    const sessionId = await ensureSession();
    await act("generate", () => generatorApi({
      action: "generate", projectId: data.project.id, sessionId, backbone,
      relevantEntityIds: relevantIds.join(","), candidateCount
    }), "候选已生成；尚未写入正史");
  };

  const decide = async (field: Row, decision: string, editedValue?: string) => {
    await act(`field-${field.id}`, () => generatorApi({
      action: "fieldDecision", projectId: data.project.id, sessionId: bundle!.session.id,
      fieldId: field.id, decision, editedValue
    }));
  };

  const runPreflight = async (candidateId: string, previewOnly = false) => {
    const result = await act("preflight", () => generatorApi({
      action: previewOnly ? "previewWriteback" : "preflight", projectId: data.project.id,
      sessionId: bundle!.session.id, candidateId
    }), previewOnly ? "写回预览已生成" : "一致性预检已完成");
    if (result) setPreflight(result);
  };

  const commit = async (candidateId: string) => {
    const result = await act("commit", () => generatorApi({
      action: "commitWriteback", projectId: data.project.id, sessionId: bundle!.session.id, candidateId
    }), `${generatorLabels[type]}已确认写入正史与时间线`);
    if (result) await onRefresh();
  };

  const saveTemplate = async () => {
    if (!templateName.trim()) return onToast("请填写模板名称");
    await act("template", () => generatorApi({
      action: "saveTemplate", projectId: data.project.id, generatorType: type,
      name: templateName, description: "作者自定义生成模板", backbone, fieldPolicies: policies
    }), "自定义模板已保存");
    setTemplateName("");
    await loadCatalog();
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="eyebrow mb-2">AI 候选工作流 · 本地审批</div>
          <h1 className="font-serif text-3xl font-semibold">{generatorLabels[type]}生成器</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">锁定字段不会被覆盖；只有逐字段确认并通过预检后，才允许写入正史。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select className="input h-10" value={bundle?.session?.id || ""} onChange={(event) => event.target.value && loadSession(event.target.value).catch((error) => onToast(error.message))}>
            <option value="">载入历史会话</option>
            {sessions.map((session: Row) => <option key={session.id} value={session.id}>{session.name} · {session.status}</option>)}
          </select>
          <button className="btn" onClick={() => { setBundle(null); setBackbone({}); setPolicies({}); setPreflight(null); }}><IconRefresh size={16} />新会话</button>
          <button className="btn btn-primary" disabled={busy === "save"} onClick={saveDraft}><IconHistory size={16} />保存草稿</button>
        </div>
      </div>

      <div className="generator-steps mb-5">
        {generatorSteps.map((step, index) => <div key={step} className={`generator-step ${index + 1 <= currentStep ? "active" : ""}`}><span>{index + 1}</span>{step}</div>)}
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(320px,.85fr)]">
        <section className="card p-5">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div><div className="eyebrow mb-1">01 · 骨架与锁定</div><h2 className="text-lg font-semibold">作者控制的输入</h2></div>
            <div className="flex gap-2">
              <select className="input h-9" value={mode} onChange={(event) => setMode(event.target.value)}><option>极简</option><option>高级</option></select>
              <select className="input h-9" value={templateId} onChange={(event) => applyTemplate(event.target.value)}><option value="">选择模板</option>{templates.map((item: Row) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {fields.filter((field) => mode === "高级" || minimalKeys[type].includes(field.key)).map((field) => (
              <label key={field.key} className={field.multiline ? "md:col-span-2" : ""}>
                <span className="mb-1.5 flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
                  <span>{field.label}{field.required ? " *" : ""}</span>
                  <select className="generator-policy" value={policies[field.key] || "AI补全"} onChange={(event) => setPolicy(field, event.target.value)}>
                    <option>AI补全</option><option>用户填写</option><option>用户锁定</option><option>多方案</option><option>暂不确定</option><option>禁止生成</option>
                  </select>
                </span>
                {field.multiline ? <textarea className="input min-h-24 w-full" value={backbone[field.key] || ""} onChange={(event) => setBackbone({ ...backbone, [field.key]: event.target.value })} /> : <input className="input w-full" value={backbone[field.key] || ""} onChange={(event) => setBackbone({ ...backbone, [field.key]: event.target.value })} />}
                {/锁定/.test(policies[field.key] || "") && <span className="mt-1 flex items-center gap-1 text-[10px] text-[var(--gold)]"><IconLock size={11} />AI 必须原样返回</span>}
              </label>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap gap-2 border-t border-[var(--line-soft)] pt-4">
            <input className="input min-w-[180px] flex-1" placeholder="保存为自定义模板…" value={templateName} onChange={(event) => setTemplateName(event.target.value)} />
            <button className="btn" onClick={saveTemplate}>保存模板</button>
            {templateId && <button className="btn btn-ghost text-[var(--danger)]" onClick={async () => { await generatorApi({ action: "deleteTemplate", projectId: data.project.id, templateId }); setTemplateId(""); await loadCatalog(); onToast("模板已废弃，可从备份恢复"); }}><IconTrash size={15} />废弃模板</button>}
          </div>
        </section>

        <aside className="grid content-start gap-5">
          <section className="card p-5">
            <div className="eyebrow mb-1">02 · 相关正史范围</div>
            <h2 className="text-lg font-semibold">只检索所需资料</h2>
            <p className="mt-2 text-xs leading-5 text-[var(--muted)]">选择会提高检索优先级；系统还会按骨架关键词限量检索，不会把全库塞进提示词。</p>
            <div className="mt-3 max-h-48 space-y-1 overflow-y-auto pr-1">
              {canonOptions.map((item: Row) => <label key={`${item.entityLabel}-${item.id}`} className="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-[var(--panel-2)]"><input type="checkbox" checked={relevantIds.includes(item.id)} onChange={() => setRelevantIds((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id])} /><span className="chip">{item.entityLabel}</span><span className="min-w-0 truncate text-sm">{item.name || item.title}</span></label>)}
            </div>
          </section>
          <section className="card p-5">
            <div className="eyebrow mb-1">03 · 模型任务</div>
            <div className="flex items-center justify-between gap-3"><div><h2 className="font-semibold">{roleByType[type]}</h2><p className="mt-1 text-xs text-[var(--muted)]">严格 JSON · 最多两次结构修复</p></div><select className="input h-9" value={candidateCount} onChange={(event) => setCandidateCount(Number(event.target.value))}><option value={1}>1 个候选</option><option value={2}>2 个候选</option><option value={3}>3 个候选</option></select></div>
            {!bundle && <button className="btn mt-4 w-full" onClick={createSession}><IconArrowRight size={16} />先建立会话</button>}
            <button className="btn btn-primary mt-2 w-full" disabled={busy === "generate"} onClick={generate}><IconSparkles size={16} />{busy === "generate" ? "正在生成并校验…" : "生成候选（不写正史）"}</button>
            {bundle?.session?.last_error && <div className="mt-3 rounded-lg border border-[var(--danger)]/40 bg-[var(--danger)]/5 p-3 text-xs text-[var(--danger)]">{bundle.session.last_error}</div>}
          </section>
        </aside>
      </div>

      {candidates.length > 0 && <section className="mt-5">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3"><div><div className="eyebrow mb-1">04–06 · 比较与字段审批</div><h2 className="text-xl font-semibold">候选 A / B / C</h2></div>{candidates.filter((item: Row) => !["已拒绝", "解析失败"].includes(item.status)).length >= 2 && <button className="btn" onClick={() => act("merge", () => generatorApi({ action: "mergeCandidates", projectId: data.project.id, sessionId: bundle!.session.id, candidateIds: candidates.filter((item: Row) => !["已拒绝", "解析失败"].includes(item.status)).slice(0, 3).map((item: Row) => item.id) }), "已按各候选中被接受的字段生成融合候选，未新增核心设定")}><IconSparkles size={15} />融合已接受字段</button>}</div>
        <div className="generator-candidates">
          {candidates.map((candidate: Row) => <article key={candidate.id} className="card min-w-0 overflow-hidden">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--line-soft)] p-4">
              <div><div className="eyebrow mb-1">候选 {candidate.variant_label}</div><h3 className="font-semibold">{candidate.direction}</h3><div className="mt-1 text-xs text-[var(--muted)]">置信度 {candidate.confidence}% · {candidate.status}</div></div>
              <div className="flex gap-1"><button className="btn btn-ghost icon-btn" title="保存为平行候选" onClick={() => act("parallel", () => generatorApi({ action: "saveParallel", projectId: data.project.id, sessionId: bundle!.session.id, candidateId: candidate.id }), "已保存为平行候选")}><IconHistory size={16} /></button><button className="btn btn-ghost icon-btn text-[var(--danger)]" title="拒绝整案" onClick={() => act("reject", () => generatorApi({ action: "rejectCandidate", projectId: data.project.id, sessionId: bundle!.session.id, candidateId: candidate.id }), "候选已拒绝，未写入正史")}><IconX size={16} /></button></div>
            </div>
            <div className="max-h-[620px] overflow-y-auto p-3">
              {candidate.fields.map((field: Row) => <CandidateField key={field.id} field={field} onDecide={decide} onRegenerate={() => act(`regen-${field.id}`, () => generatorApi({ action: "regenerateField", projectId: data.project.id, sessionId: bundle!.session.id, candidateId: candidate.id, fieldKey: field.field_key }), `${field.field_label}已生成新候选；旧候选仍保留`)} />)}
            </div>
            <div className="grid gap-2 border-t border-[var(--line-soft)] p-4">
              {(parseJson(candidate.possible_conflicts, []) as string[]).slice(0, 3).map((item) => <div key={item} className="rounded-md bg-[var(--warning)]/8 p-2 text-xs text-[var(--warning)]">{item}</div>)}
              <button className="btn" onClick={() => act("accept", () => generatorApi({ action: "acceptAll", projectId: data.project.id, sessionId: bundle!.session.id, candidateId: candidate.id }), "所有未决定字段已接受")}><IconCheck size={15} />接受所有未决定字段</button>
              <button className="btn" onClick={() => runPreflight(candidate.id)}><IconShieldCheck size={15} />运行一致性预检</button>
              <button className="btn" onClick={() => runPreflight(candidate.id, true)}><IconEdit size={15} />写回预览</button>
              <button className="btn btn-primary" disabled={busy === "commit" || candidate.status === "已拒绝"} onClick={() => commit(candidate.id)}><IconLockOpen size={15} />确认写入正史</button>
            </div>
          </article>)}
        </div>
      </section>}

      {preflight && <section className="card mt-5 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="eyebrow mb-1">07–08 · 一致性与影响</div><h2 className="text-lg font-semibold">{preflight.verdict} · {preflight.score} 分</h2></div><span className={`chip ${preflight.verdict === "通过" ? "text-[var(--success)]" : "text-[var(--warning)]"}`}>仅预览，尚未写回</span></div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{[
          ["影响实体", preflight.impact?.affectedEntityIds?.length || 0],
          ["影响章节", preflight.impact?.affectedChapterIds?.length || 0],
          ["影响时间线", preflight.impact?.affectedTimelineIds?.length || 0],
          ["影响伏笔", preflight.impact?.affectedForeshadowingIds?.length || 0]
        ].map(([label, value]) => <div key={String(label)} className="rounded-lg border border-[var(--line-soft)] p-3"><div className="text-xs text-[var(--faint)]">{label}</div><div className="mt-1 text-xl">{value}</div></div>)}</div>
        {preflight.dimensionScores && <details className="mt-3 rounded-lg border border-[var(--line-soft)] p-3"><summary className="cursor-pointer text-sm">查看平衡／差异化维度</summary><div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{Object.entries(preflight.dimensionScores).map(([key, value]) => <div key={key} className="flex items-center justify-between gap-2 text-xs"><span className="text-[var(--muted)]">{key}</span><strong>{String(value)}</strong></div>)}</div></details>}
        <div className="mt-4 grid gap-2">{(preflight.issues || []).map((issue: Row) => <div key={issue.code} className="rounded-lg border border-[var(--line-soft)] p-3"><div className="flex items-center gap-2"><span className={`severity-dot ${issue.severity}`} /><strong>{issue.title}</strong><span className="chip ml-auto">{issue.severity}</span></div><p className="mt-2 text-sm text-[var(--muted)]">{issue.evidence}</p><p className="mt-1 text-xs text-[var(--cyan)]">建议：{issue.suggestion}</p></div>)}{!(preflight.issues || []).length && <div className="empty-state">未发现阻断或高风险冲突。</div>}</div>
      </section>}

      {(bundle?.writebacks || []).length > 0 && <section className="card mt-5 p-5">
        <div className="eyebrow mb-1">09 · 写回历史</div><h2 className="text-lg font-semibold">可追溯与软回滚</h2>
        <div className="mt-3 grid gap-2">{bundle?.writebacks?.map((item: Row) => <div key={item.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--line-soft)] p-3"><div className="min-w-0 flex-1"><div className="font-medium">{item.target_type} · {item.target_id}</div><div className="mt-1 text-xs text-[var(--muted)]">{item.written_at} · {item.rollback_status}</div></div>{item.rollback_status !== "已回滚" && <button className="btn" onClick={async () => { const result = await generatorApi({ action: "rollbackWriteback", projectId: data.project.id, sessionId: bundle?.session?.id, writebackId: item.id }); setBundle(result); await onRefresh(); onToast("本次生成写回已软回滚"); }}><IconRestore size={15} />回滚</button>}</div>)}</div>
      </section>}
    </div>
  );
}

function CandidateField({ field, onDecide, onRegenerate }: { field: Row; onDecide: (field: Row, decision: string, editedValue?: string) => Promise<void>; onRegenerate: () => Promise<any> }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(field.edited_value || field.candidate_value || "");
  useEffect(() => setValue(field.edited_value || field.candidate_value || ""), [field.edited_value, field.candidate_value]);
  return <div className="mb-2 rounded-lg border border-[var(--line-soft)] p-3">
    <div className="flex items-center justify-between gap-2"><div className="text-xs text-[var(--faint)]">{field.field_label}</div><span className={`chip ${field.decision === "已接受" || field.decision === "已编辑" ? "text-[var(--success)]" : field.decision === "已拒绝" ? "text-[var(--danger)]" : ""}`}>{field.decision}</span></div>
    {editing ? <textarea className="input mt-2 min-h-24 w-full" value={value} onChange={(event) => setValue(event.target.value)} /> : <div className="mt-2 whitespace-pre-wrap text-sm leading-6">{field.decision === "已编辑" ? field.edited_value : field.candidate_value || "—"}</div>}
    {field.original_value && field.original_value !== field.candidate_value && <div className="mt-2 rounded bg-[var(--panel-2)] p-2 text-[11px] text-[var(--muted)]">作者原值：{field.original_value}</div>}
    <div className="mt-3 flex flex-wrap gap-1.5">
      <button className="btn btn-ghost h-8 px-2 text-xs" onClick={() => onDecide(field, "已接受")}><IconCheck size={13} />接受</button>
      <button className="btn btn-ghost h-8 px-2 text-xs text-[var(--danger)]" onClick={() => onDecide(field, "已拒绝")}><IconX size={13} />拒绝</button>
      {editing ? <button className="btn btn-ghost h-8 px-2 text-xs" onClick={async () => { await onDecide(field, "已编辑", value); setEditing(false); }}><IconEdit size={13} />保存编辑</button> : <button className="btn btn-ghost h-8 px-2 text-xs" onClick={() => setEditing(true)}><IconEdit size={13} />编辑后接受</button>}
      <button className="btn btn-ghost h-8 px-2 text-xs" onClick={onRegenerate}><IconRefresh size={13} />单字段重生成</button>
    </div>
  </div>;
}

export function ExternalEditor({ data, onRefresh, onToast }: {
  data: Row;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
}) {
  const [reviewType, setReviewType] = useState("全项目体检");
  const [selectedChapters, setSelectedChapters] = useState<string[]>([data.currentChapter.id]);
  const [selectedEntities, setSelectedEntities] = useState<string[]>([]);
  const [instruction, setInstruction] = useState("");
  const [state, setState] = useState<Row>({ packages: [], reports: [], suggestions: [], tasks: [] });
  const [busy, setBusy] = useState("");

  const load = async () => {
    const response = await fetch(`/api/external-review?projectId=${encodeURIComponent(data.project.id)}`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "加载外部审阅记录失败");
    setState(result);
  };
  // Initial project-bound review load; imports and status actions refresh explicitly.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load().catch((error) => onToast(error.message)); }, [data.project.id]);

  const entities = [
    ...data.world.map((row: Row) => ({ ...row, group: "世界" })),
    ...data.rules.map((row: Row) => ({ ...row, group: "法则" })),
    ...data.characters.map((row: Row) => ({ ...row, group: "人物" })),
    ...data.organizations.map((row: Row) => ({ ...row, group: "组织" }))
  ];
  const toggle = (values: string[], setValues: (value: string[]) => void, id: string) => setValues(values.includes(id) ? values.filter((item) => item !== id) : [...values, id]);

  const generatePackage = async () => {
    setBusy("package");
    try {
      const result = await reviewApi({ action: "generatePackage", projectId: data.project.id, reviewType, selectedChapterIds: selectedChapters, selectedEntityIds: selectedEntities, customInstruction: instruction });
      window.location.href = result.downloadUrl;
      await load();
      onToast("外部总编包已生成并下载；不含 API 密钥");
    } catch (error) { onToast(error instanceof Error ? error.message : "生成失败"); } finally { setBusy(""); }
  };

  const importFile = async (file?: File) => {
    if (!file) return;
    setBusy("import");
    try {
      const content = await file.text();
      const result = await reviewApi({ action: "importReport", projectId: data.project.id, fileName: file.name, content, format: file.name.toLowerCase().endsWith(".json") ? "json" : "markdown" });
      await Promise.all([load(), onRefresh()]);
      onToast(`已导入 ${result.suggestionCount} 条待确认意见、${result.taskCount} 个任务；未修改正史`);
    } catch (error) { onToast(error instanceof Error ? error.message : "导入失败"); } finally { setBusy(""); }
  };

  return <div>
    <div className="mb-6"><div className="eyebrow mb-2">ChatGPT Plus · 手动外部总编</div><h1 className="font-serif text-3xl font-semibold">外部总编审阅</h1><p className="mt-2 text-sm text-[var(--muted)]">生成最小相关资料包，上传到你自己的 ChatGPT Plus 会话；报告导回后只进入待确认区。</p></div>
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="card p-5">
        <div className="eyebrow mb-1">导出范围</div><h2 className="text-lg font-semibold">创建审阅 ZIP</h2>
        <label className="mt-4 block text-xs text-[var(--muted)]">审阅类型<select className="input mt-1.5 w-full" value={reviewType} onChange={(event) => setReviewType(event.target.value)}>{["世界观审查", "法则体系审查", "人物审查", "组织审查", "时间线审查", "单章精修", "十章连续性审查", "分卷节奏审查", "伏笔审查", "结局推演", "文风审查", "全项目体检"].map((item) => <option key={item}>{item}</option>)}</select></label>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div><div className="mb-2 text-xs text-[var(--muted)]">章节（最多 12 章）</div><div className="max-h-52 overflow-y-auto rounded-lg border border-[var(--line-soft)] p-2">{data.chapters.map((chapter: Row) => <label key={chapter.id} className="flex items-center gap-2 rounded px-2 py-2 hover:bg-[var(--panel-2)]"><input type="checkbox" checked={selectedChapters.includes(chapter.id)} onChange={() => toggle(selectedChapters, setSelectedChapters, chapter.id)} /><span className="truncate text-sm">{chapter.title}</span></label>)}</div></div>
          <div><div className="mb-2 text-xs text-[var(--muted)]">指定设定（可选）</div><div className="max-h-52 overflow-y-auto rounded-lg border border-[var(--line-soft)] p-2">{entities.map((item: Row) => <label key={`${item.group}-${item.id}`} className="flex items-center gap-2 rounded px-2 py-2 hover:bg-[var(--panel-2)]"><input type="checkbox" checked={selectedEntities.includes(item.id)} onChange={() => toggle(selectedEntities, setSelectedEntities, item.id)} /><span className="chip">{item.group}</span><span className="truncate text-sm">{item.name}</span></label>)}</div></div>
        </div>
        <label className="mt-4 block text-xs text-[var(--muted)]">作者补充要求<textarea className="input mt-1.5 min-h-24 w-full" value={instruction} onChange={(event) => setInstruction(event.target.value)} placeholder="例如：只审计时间与知识边界，不评价文风。" /></label>
        <div className="mt-4 rounded-lg border border-[var(--line-soft)] bg-[var(--panel-2)] p-3 text-xs leading-5 text-[var(--muted)]"><strong className="text-[var(--text)]">隐私边界：</strong>只导出所选章节及按关键词检索到的相关资料；不会打包全书正文、API Key、AI 调用日志或本机配置。</div>
        <button className="btn btn-primary mt-4 w-full" disabled={busy === "package"} onClick={generatePackage}><IconDownload size={16} />{busy === "package" ? "正在创建…" : "创建并下载审阅包"}</button>
      </section>
      <section className="card p-5">
        <div className="eyebrow mb-1">报告回流</div><h2 className="text-lg font-semibold">导入 JSON 或 Markdown</h2>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">支持结构化 JSON 和普通 Markdown。无法完全结构化时保留原文并按章节标题拆成建议。</p>
        <label className="mt-5 grid min-h-40 cursor-pointer place-items-center rounded-xl border border-dashed border-[var(--line)] bg-[var(--panel-2)] p-6 text-center hover:border-[var(--cyan)]"><input className="hidden" type="file" accept=".json,.md,.txt,application/json,text/markdown,text/plain" onChange={(event) => importFile(event.target.files?.[0])} /><span><IconFileImport className="mx-auto mb-3 text-[var(--cyan)]" size={28} /><strong>{busy === "import" ? "正在校验并导入…" : "选择总编报告文件"}</strong><span className="mt-1 block text-xs text-[var(--muted)]">导入只创建待确认建议和任务，不自动改正文或正史</span></span></label>
        <div className="mt-5"><div className="mb-2 text-xs text-[var(--muted)]">最近审阅包</div>{state.packages.slice(0, 5).map((item: Row) => <div key={item.id} className="mb-2 flex items-center gap-3 rounded-lg border border-[var(--line-soft)] p-3"><div className="min-w-0 flex-1"><div className="truncate text-sm">{item.name}</div><div className="mt-1 text-[11px] text-[var(--faint)]">{item.review_type} · {item.status}</div></div><a className="btn btn-ghost icon-btn" href={`/api/external-review?download=${item.id}`} title="重新下载"><IconDownload size={15} /></a></div>)}</div>
      </section>
    </div>
    <section className="card mt-5 p-5">
      <div className="flex items-center justify-between"><div><div className="eyebrow mb-1">待确认意见</div><h2 className="text-lg font-semibold">{state.suggestions.filter((item: Row) => item.status === "待确认").length} 条尚未处理</h2></div><button className="btn" onClick={() => load().catch((error) => onToast(error.message))}><IconRefresh size={15} />刷新</button></div>
      <div className="mt-4 grid gap-2">{state.suggestions.slice(0, 30).map((item: Row) => <div key={item.id} className="rounded-lg border border-[var(--line-soft)] p-3"><div className="flex flex-wrap items-center gap-2"><span className={`severity-dot ${item.severity}`} /><strong>{item.title}</strong><span className="chip">{item.severity}</span><span className="chip">{item.status}</span></div><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--muted)]">{item.content}</p><div className="mt-3 flex gap-2">{item.status === "待确认" && <><button className="btn btn-ghost h-8 px-2 text-xs" onClick={async () => { await reviewApi({ action: "updateSuggestion", projectId: data.project.id, suggestionId: item.id, status: "已接受" }); await load(); onToast("意见已标记接受，仍需在待确认区执行目标写入"); }}><IconCheck size={13} />接受为待办</button><button className="btn btn-ghost h-8 px-2 text-xs" onClick={async () => { await reviewApi({ action: "updateSuggestion", projectId: data.project.id, suggestionId: item.id, status: "已忽略" }); await load(); }}><IconX size={13} />忽略</button></>}</div></div>)}{!state.suggestions.length && <div className="empty-state">尚未导入外部总编报告。</div>}</div>
    </section>
  </div>;
}
