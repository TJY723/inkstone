"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  IconAlertTriangle, IconArrowRight, IconBulb, IconCheck, IconChevronDown, IconDeviceFloppy,
  IconFileUpload, IconHistory, IconLink, IconLoader2, IconLock, IconRestore,
  IconShieldCheck, IconSparkles, IconTrash, IconX
} from "@tabler/icons-react";

type Row = Record<string, any>;

const modes = [
  ["快速归档", "只分类和摘要，适合已较完整的资料"],
  ["智能补全", "保留主干并补齐缺失字段"],
  ["深度设计", "生成三个方向并分析长期影响"],
  ["头脑风暴", "生成多个灵感方向，不进入正史"],
  ["仅检查", "只检查矛盾、强度、重复和剧情价值"],
  ["直接导入解析", "拆分外部 GPT 资料并进入待确认区"]
] as const;

const destinationOptions = [
  ["world_entries", "世界书"], ["characters", "人物档案"], ["rule_nodes", "法则网络"],
  ["organizations", "组织档案"], ["timeline_events", "时间线"], ["plotlines", "大纲系统"],
  ["foreshadowing", "伏笔系统"], ["locations", "地点图谱"], ["items", "物品与技术"],
  ["pending_extractions", "仅进入待确认区"]
];

const directionLabels: Record<string, string> = {
  safe: "稳妥方案",
  dramatic: "戏剧性方案",
  ambitious: "高潜力方案",
  merged: "合并方案"
};

const statusTone: Record<string, string> = {
  草稿: "", 待分析: "", 分析中: "gold", 待补充: "gold", 候选已生成: "cyan",
  待确认: "cyan", 部分写入: "gold", 已写入: "cyan", 已拒绝: "", 处理失败: "danger"
};

function parseJson<T>(value: unknown, fallback: T): T {
  try {
    return typeof value === "string" ? JSON.parse(value) as T : (value as T) ?? fallback;
  } catch {
    return fallback;
  }
}

async function ideaAction(action: string, payload: Row) {
  const response = await fetch("/api/ideas", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...payload })
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "创意处理失败");
  return result;
}

function summarize(value: unknown, limit = 86) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

export function IdeaHub({
  projectId,
  data,
  onRefresh,
  onNavigate,
  onToast
}: {
  projectId: string;
  data: Row;
  onRefresh: () => Promise<void>;
  onNavigate: (view: string) => void;
  onToast: (message: string) => void;
}) {
  const [text, setText] = useState("");
  const [mode, setMode] = useState("智能补全");
  const [entryId, setEntryId] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [sourceFormat, setSourceFormat] = useState("text");
  const [attachment, setAttachment] = useState<Row | null>(null);
  const [recent, setRecent] = useState<Row[]>([]);
  const [categories, setCategories] = useState<Row[]>([]);
  const [bundle, setBundle] = useState<Row | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [preflight, setPreflight] = useState<Row | null>(null);
  const [busy, setBusy] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);

  const loadRecent = useCallback(async () => {
    const response = await fetch(`/api/ideas?projectId=${encodeURIComponent(projectId)}`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "加载最近创意失败");
    setRecent(result.recent || []);
    setCategories(result.categories || []);
  }, [projectId]);

  useEffect(() => {
    loadRecent().catch((error) => onToast(error.message));
  }, [loadRecent, onToast]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && text.trim() && !busy) {
        event.preventDefault();
        void analyze(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  const updateBundle = (next: Row) => {
    setBundle(next);
    setEntryId(String(next.entry?.id || ""));
    const defaults = (next.items || []).map((item: Row) =>
      item.candidates?.find((candidate: Row) => candidate.direction === "safe")?.id || item.candidates?.[0]?.id
    ).filter(Boolean);
    setSelected(defaults);
  };

  const openEntry = async (id: string) => {
    setBusy("history");
    try {
      const response = await fetch(`/api/ideas?entryId=${encodeURIComponent(id)}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "加载创意失败");
      updateBundle(result);
      setText(String(result.entry.raw_text || ""));
      setMode(String(result.entry.mode || "智能补全"));
      setSourceName(String(result.entry.source_name || ""));
      setSourceFormat(String(result.entry.source_format || "text"));
      setHistoryOpen(false);
    } catch (error) {
      onToast(error instanceof Error ? error.message : "加载创意失败");
    } finally {
      setBusy("");
    }
  };

  const saveDraft = async () => {
    setBusy("save");
    try {
      const result = await ideaAction("saveDraft", { projectId, entryId: entryId || undefined, rawText: text, mode, sourceName, sourceFormat, attachment });
      updateBundle(result);
      await loadRecent();
      onToast("原始想法已保存为草稿");
    } catch (error) {
      onToast(error instanceof Error ? error.message : "保存草稿失败");
    } finally {
      setBusy("");
    }
  };

  const analyze = async (classifyOnly: boolean) => {
    setBusy(classifyOnly ? "classify" : "analyze");
    setPreflight(null);
    try {
      const result = await ideaAction("analyze", {
        projectId, entryId: entryId || undefined, rawText: text, mode, sourceName, sourceFormat,
        attachment, classifyOnly, candidateCount: mode === "深度设计" || mode === "头脑风暴" ? 3 : 1
      });
      updateBundle(result);
      await loadRecent();
      onToast(result.usedAI ? "DeepSeek 已完成拆分与候选生成" : "已用本地分类器拆分；配置 API Key 后可使用 AI 扩展");
    } catch (error) {
      await loadRecent().catch(() => undefined);
      onToast(error instanceof Error ? `${error.message}；原始想法已保留` : "分析失败；原始想法已保留");
    } finally {
      setBusy("");
    }
  };

  const updateField = async (field: Row, changes: Row) => {
    if (!bundle) return;
    setBusy(`field-${field.id}`);
    try {
      const result = await ideaAction("updateField", { projectId, entryId: bundle.entry.id, fieldId: field.id, ...changes });
      updateBundle(result);
    } catch (error) {
      onToast(error instanceof Error ? error.message : "字段更新失败");
    } finally {
      setBusy("");
    }
  };

  const chooseCandidate = (item: Row, candidateId: string) => {
    setSelected((current) => [...current.filter((id) => !item.candidates.some((candidate: Row) => candidate.id === id)), candidateId]);
    setPreflight(null);
  };

  const runPreflight = async () => {
    if (!bundle || !selected.length) return onToast("请先为至少一个条目选择候选");
    setBusy("preflight");
    try {
      const result = await ideaAction("preflight", { projectId, entryId: bundle.entry.id, candidateIds: selected });
      setPreflight(result.report);
      onToast(result.report.blocking ? "预审发现阻断错误" : "写入前预审已通过");
    } catch (error) {
      onToast(error instanceof Error ? error.message : "预审失败");
    } finally {
      setBusy("");
    }
  };

  const commit = async () => {
    if (!bundle || !preflight || preflight.blocking) return;
    if (!window.confirm(`将按当前选择正式写入 ${selected.length} 条候选，并创建版本与回滚批次。确认继续？`)) return;
    setBusy("commit");
    try {
      const result = await ideaAction("commit", { projectId, entryId: bundle.entry.id, candidateIds: selected });
      updateBundle(result.bundle);
      setPreflight(null);
      await Promise.all([loadRecent(), onRefresh()]);
      onToast(`已写入 ${result.result.created.length} 条记录，可按批次回滚`);
    } catch (error) {
      onToast(error instanceof Error ? error.message : "正式写入失败");
    } finally {
      setBusy("");
    }
  };

  const rollback = async (batchId: string) => {
    if (!bundle || !window.confirm("回滚会将本批次新增记录移入回收状态，并废弃同源关联。确认回滚？")) return;
    setBusy("rollback");
    try {
      const result = await ideaAction("rollback", { projectId, entryId: bundle.entry.id, batchId });
      updateBundle(result.bundle);
      await Promise.all([loadRecent(), onRefresh()]);
      onToast(`已回滚 ${result.result.rolledBackOperations} 项写入`);
    } catch (error) {
      onToast(error instanceof Error ? error.message : "回滚失败");
    } finally {
      setBusy("");
    }
  };

  const readFile = async (file?: File) => {
    if (!file) return;
    const extension = file.name.split(".").pop()?.toLowerCase();
    if (!["txt", "md", "json"].includes(extension || "")) return onToast("仅支持 .txt、.md、.json");
    if (file.size > 2 * 1024 * 1024) return onToast("单个文件不能超过 2 MB");
    const content = await file.text();
    setText(content);
    setSourceName(file.name);
    setSourceFormat(extension === "json" ? "json" : extension === "md" ? "markdown" : "text");
    setAttachment({ fileName: file.name, format: extension, mimeType: file.type || "text/plain", size: file.size, content });
    onToast(`已载入 ${file.name}`);
  };

  const clear = () => {
    setText("");
    setEntryId("");
    setSourceName("");
    setSourceFormat("text");
    setAttachment(null);
    setBundle(null);
    setSelected([]);
    setPreflight(null);
  };

  const completeness = useMemo(() => [
    { label: "世界主干", ready: data.world?.length > 0, view: "world" },
    { label: "核心人物", ready: data.characters?.length > 0, view: "characters" },
    { label: "规则体系", ready: data.rules?.length > 0, view: "ruleGenerator" },
    { label: "核心组织", ready: data.organizations?.length > 0, view: "organizations" },
    { label: "世界历史", ready: data.timeline?.some((item: Row) => /历史|世界/.test(item.timeline_type)), view: "timeline" },
    { label: "主线大纲", ready: data.plotlines?.some((item: Row) => item.type === "主线"), view: "plotlines" },
    { label: "时间线", ready: data.timeline?.length > 0, view: "timeline" },
    { label: "第一卷规划", ready: data.volumes?.length > 0, view: "plotlines" }
  ], [data]);

  return (
    <section className="idea-hub mb-6">
      <div className="idea-hub-head">
        <div className="idea-orbit"><IconSparkles size={21} /></div>
        <div className="min-w-0">
          <div className="eyebrow mb-1">IDEA HUB</div>
          <h2 className="font-serif text-2xl font-semibold">创意中枢</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">输入一个想法，系统会帮你扩展、分类并放到正确的位置。</p>
        </div>
        <button className="btn ml-auto" onClick={() => setHistoryOpen((value) => !value)}><IconHistory size={16} />历史输入</button>
      </div>

      <div className="idea-compose">
        <textarea
          className="idea-textarea"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={"例如：世界由定义构成，旧时代宗门依赖血统继承法则，新时代尝试把法则工业化……\n支持 Markdown 和长文本；Ctrl / ⌘ + Enter 提交。"}
        />
        <div className="idea-toolbar">
          <label className="btn cursor-pointer"><IconFileUpload size={16} />上传资料<input className="hidden" type="file" accept=".txt,.md,.json,text/plain,text/markdown,application/json" onChange={(event) => readFile(event.target.files?.[0])} /></label>
          <div className="relative">
            <select className="input min-w-36 !py-2" value={mode} onChange={(event) => setMode(event.target.value)}>
              {modes.map(([value]) => <option key={value}>{value}</option>)}
            </select>
            <IconChevronDown className="pointer-events-none absolute right-2 top-2.5 text-[var(--faint)]" size={15} />
          </div>
          <span className="hidden text-xs text-[var(--faint)] xl:inline">{modes.find(([value]) => value === mode)?.[1]}</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <button className="btn" disabled={!text.trim() || Boolean(busy)} onClick={saveDraft}>{busy === "save" ? <IconLoader2 className="animate-spin" size={16} /> : <IconDeviceFloppy size={16} />}保存草稿</button>
            <button className="btn" disabled={!text.trim() || Boolean(busy)} onClick={() => analyze(true)}>仅分类</button>
            <button className="btn btn-primary" disabled={!text.trim() || Boolean(busy)} onClick={() => analyze(false)}>{busy === "analyze" ? <IconLoader2 className="animate-spin" size={16} /> : <IconSparkles size={16} />}分类并扩展</button>
            <button className="btn btn-ghost icon-btn" onClick={clear} aria-label="清空输入"><IconX size={17} /></button>
          </div>
        </div>
        {(sourceName || entryId) && <div className="idea-source-line">{sourceName ? `来源：${sourceName}` : "手动输入"}{entryId ? ` · 原始创意 ${entryId}` : ""} · 原文会永久保留并支持重新解析</div>}
      </div>

      {historyOpen && (
        <div className="idea-history">
          <div className="mb-3 flex items-center justify-between"><strong>最近创意</strong><button className="btn btn-ghost icon-btn" onClick={() => setHistoryOpen(false)}><IconX size={16} /></button></div>
          <div className="grid gap-2">
            {recent.map((item) => (
              <button key={item.id} className="idea-history-row" onClick={() => openEntry(item.id)}>
                <div className="min-w-0 flex-1 text-left"><div className="truncate">{summarize(item.raw_text)}</div><div className="mt-1 text-xs text-[var(--faint)]">{new Date(item.updated_at).toLocaleString("zh-CN")} · {item.item_count} 个条目</div></div>
                {item.conflict_count > 0 && <IconAlertTriangle size={15} className="text-[var(--gold)]" />}
                <span className={`chip ${statusTone[item.status] || ""}`}>{item.status}</span>
                <IconArrowRight size={15} />
              </button>
            ))}
            {!recent.length && <div className="rounded-lg border border-dashed border-[var(--line)] p-6 text-center text-sm text-[var(--muted)]">还没有创意历史。原始输入会在第一次保存或分析后出现。</div>}
          </div>
        </div>
      )}

      {bundle?.items?.length > 0 && (
        <div className="idea-results">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><div className="eyebrow mb-1">STRUCTURED CANDIDATES</div><h3 className="text-lg font-semibold">拆分结果 · {bundle!.items.length} 个独立条目</h3></div>
            <span className={`chip ${statusTone[bundle!.entry.status] || ""}`}>{bundle!.entry.status}</span>
          </div>
          <div className="mt-4 grid gap-4">
            {bundle!.items.map((item: Row) => (
              <article className="idea-item" key={item.id}>
                <div className="idea-item-head">
                  <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="chip cyan">{item.entity_type}</span><strong className="truncate">{item.title}</strong><span className="text-xs text-[var(--faint)]">置信度 {item.confidence}</span></div><p className="mt-2 text-sm leading-6 text-[var(--muted)]">{summarize(parseJson<string[]>(item.explicit_facts, []).join(" "), 180)}</p></div>
                  <select
                    className="input min-w-44 !py-2"
                    value={item.destinations?.find((destination: Row) => destination.selected)?.target_table || ""}
                    onChange={async (event) => {
                      const option = destinationOptions.find(([table]) => table === event.target.value);
                      const result = await ideaAction("selectDestination", { projectId, entryId: bundle!.entry.id, itemId: item.id, targetTable: event.target.value, destinationType: option?.[1] });
                      updateBundle(result);
                    }}
                  >
                    {destinationOptions.map(([table, label]) => <option key={table} value={table}>{label}</option>)}
                  </select>
                </div>
                <div className="idea-facts">
                  <div><span>作者明确主干</span><p>{parseJson<string[]>(item.locked_facts, []).join("；") || "—"}</p></div>
                  <div><span>缺失字段</span><p>{parseJson<string[]>(item.missing_fields, []).join("、") || "无"}</p></div>
                  <div><span>系统假设</span><p>{parseJson<string[]>(item.assumptions, []).join("；") || "无"}</p></div>
                  <div><span>潜在冲突</span><p>{parseJson<string[]>(item.possible_conflicts, []).join("；") || "暂未发现"}</p></div>
                </div>
                {item.clarifications?.length > 0 && <details className="idea-questions"><summary>高价值补充问题（可跳过）</summary><div className="mt-3 grid gap-2">{item.clarifications.map((question: Row) => <label key={question.id} className="grid gap-1 text-sm"><span>{question.question}</span><input className="input" defaultValue={question.answer} placeholder="留空即可跳过" onBlur={(event) => ideaAction("answerClarification", { projectId, entryId: bundle!.entry.id, clarificationId: question.id, answer: event.target.value }).catch((error) => onToast(error.message))} /></label>)}</div></details>}
                {item.candidates?.length > 0 && (
                  <>
                  {item.candidates.length > 1 && <div className="flex justify-end px-4 pt-3"><button className="btn" onClick={async () => { const result = await ideaAction("mergeCandidates", { projectId, entryId: bundle!.entry.id, candidateIds: item.candidates.map((candidate: Row) => candidate.id) }); updateBundle(result); onToast("已合并为新的可编辑候选，原方案仍保留"); }}><IconLink size={15} />合并这些方案</button></div>}
                  <div className={`idea-candidate-grid ${item.candidates.length === 1 ? "single" : ""}`}>
                    {item.candidates.map((candidate: Row) => {
                      const active = selected.includes(candidate.id);
                      return (
                        <div key={candidate.id} className={`idea-candidate ${active ? "active" : ""}`}>
                          <button className="idea-candidate-title" onClick={() => chooseCandidate(item, candidate.id)}>
                            <span className={`check-dot ${active ? "active" : ""}`}>{active && <IconCheck size={13} />}</span>
                            <strong>{directionLabels[candidate.direction] || candidate.direction}</strong>
                          </button>
                          <div className="grid gap-2">
                            {candidate.fields.map((field: Row) => (
                              <div className={`idea-field ${field.locked ? "locked" : ""}`} key={field.id}>
                                <div className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate text-xs font-semibold">{field.field_label}</span>{field.locked && <IconLock size={12} className="text-[var(--cyan)]" />}</div>
                                <textarea
                                  className="input mt-1 min-h-20 text-xs leading-5"
                                  disabled={Boolean(field.locked)}
                                  defaultValue={field.edited_value || field.candidate_value || field.original_value}
                                  onBlur={(event) => updateField(field, { editedValue: event.target.value, decision: "接受" })}
                                />
                                <div className="mt-1 flex gap-1">
                                  <button className="mini-action" disabled={Boolean(field.locked)} onClick={() => updateField(field, { decision: "接受" })}>接受字段</button>
                                  <button className="mini-action" onClick={() => updateField(field, { locked: !field.locked })}>{field.locked ? "解锁" : "锁定"}</button>
                                  <button className="mini-action danger" disabled={Boolean(field.locked)} onClick={() => updateField(field, { deletedField: true })}><IconTrash size={11} />删除</button>
                                </div>
                              </div>
                            ))}
                          </div>
                          <div className="mt-3 text-xs leading-5 text-[var(--muted)]"><strong>AI 假设：</strong>{parseJson<string[]>(candidate.assumptions, []).join("；") || "无"}</div>
                          <button className="mini-action mt-2" onClick={async () => { const result = await ideaAction("saveParallel", { projectId, entryId: bundle!.entry.id, candidateId: candidate.id }); updateBundle(result); onToast("已保存为平行方案"); }}>保存为平行方案</button>
                        </div>
                      );
                    })}
                  </div>
                  </>
                )}
              </article>
            ))}
          </div>
          <div className="idea-preflight-bar">
            <div className="min-w-0 flex-1"><strong>写入前必须人工确认</strong><p className="mt-1 text-xs text-[var(--muted)]">已选择 {selected.length} 条候选；不会自动修改正史，预审通过后才可写入。</p></div>
            <button className="btn" disabled={!selected.length || Boolean(busy)} onClick={runPreflight}>{busy === "preflight" ? <IconLoader2 className="animate-spin" size={16} /> : <IconShieldCheck size={16} />}运行写入预审</button>
            <button className="btn btn-primary" disabled={!preflight || preflight.blocking > 0 || Boolean(busy)} onClick={commit}>{busy === "commit" ? <IconLoader2 className="animate-spin" size={16} /> : <IconCheck size={16} />}确认并写入</button>
          </div>
          {preflight && (
            <div className={`idea-preflight ${preflight.blocking ? "blocking" : "passed"}`}>
              <div className="flex items-center gap-2"><IconShieldCheck size={18} /><strong>{preflight.blocking ? `存在 ${preflight.blocking} 个阻断错误` : "预审通过，可以人工确认写入"}</strong></div>
              <div className="mt-3 grid gap-2 sm:grid-cols-4">
                <span>新增 {preflight.summary.additions}</span><span>修改 {preflight.summary.modifications}</span><span>双向关联 {preflight.summary.relations}</span><span>时间线事件 {preflight.summary.timelineEvents}</span>
              </div>
              {preflight.issues?.map((issue: Row, index: number) => <div className="mt-2 rounded-lg border border-[var(--line-soft)] p-3 text-sm" key={`${issue.type}-${index}`}><span className="chip gold">{issue.severity}</span><strong className="ml-2">{issue.type}</strong><p className="mt-1 text-[var(--muted)]">{issue.evidence}</p></div>)}
            </div>
          )}
          {bundle!.batches?.filter((batch: Row) => batch.status === "已写入").map((batch: Row) => (
            <div key={batch.id} className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-[var(--line-soft)] p-3 text-sm">
              <IconLink size={16} className="text-[var(--cyan)]" /><span className="flex-1">已写入批次 {batch.id} · {new Date(batch.confirmed_at).toLocaleString("zh-CN")}</span>
              <button className="btn btn-danger" disabled={Boolean(busy)} onClick={() => rollback(batch.id)}><IconRestore size={15} />回滚整批</button>
            </div>
          ))}
        </div>
      )}

      <div className="idea-overview-grid">
        <div className="card p-4">
          <div className="mb-3 flex items-center justify-between"><strong>最近创意</strong><span className="text-xs text-[var(--faint)]">{recent.length} 条</span></div>
          {recent.slice(0, 4).map((item) => <button key={item.id} className="quiet-row w-full text-left" onClick={() => openEntry(item.id)}><IconBulb size={15} className="text-[var(--gold)]" /><span className="min-w-0 flex-1 truncate">{summarize(item.raw_text, 48)}</span><span className={`chip ${statusTone[item.status] || ""}`}>{item.status}</span></button>)}
          {!recent.length && <p className="text-sm leading-6 text-[var(--muted)]">还没有创意。输入一句话就能开始。</p>}
        </div>
        <div className="card p-4">
          <div className="mb-3 flex items-center justify-between"><strong>待确认内容</strong><button className="text-xs text-[var(--cyan)]" onClick={() => onNavigate("pending")}>进入待确认区</button></div>
          <div className="flex flex-wrap gap-2">{categories.slice(0, 8).map((category) => <span className="chip" key={category.entity_type}>{category.entity_type} {category.count}</span>)}</div>
          {!categories.length && <p className="text-sm leading-6 text-[var(--muted)]">暂无待确认的创意候选。</p>}
        </div>
        <div className="card p-4">
          <div className="mb-3 flex items-center justify-between"><strong>项目完整度</strong><span className="text-xs text-[var(--faint)]">按真实数据判断</span></div>
          <div className="grid grid-cols-2 gap-2">{completeness.map((item) => <button key={item.label} className={`completeness-item ${item.ready ? "ready" : ""}`} onClick={() => onNavigate(item.view)}>{item.ready ? <IconCheck size={14} /> : <span className="empty-dot" />}{item.label}</button>)}</div>
        </div>
      </div>
    </section>
  );
}
