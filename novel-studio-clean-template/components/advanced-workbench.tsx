"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  IconActivity, IconAdjustments, IconCheck, IconCopy,
  IconDownload, IconEdit, IconFlask, IconKey, IconPlayerPlay, IconPlus,
  IconRefresh, IconRestore, IconSearch, IconSettings, IconTrash, IconX
} from "@tabler/icons-react";

type Row = Record<string, any>;
type Props = { data: Row; onRefresh: () => Promise<void>; onToast: (message: string) => void };

async function post(url: string, body: Row) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "操作失败");
  return payload;
}

async function mutateEntity(entity: string, method: "POST" | "PATCH" | "DELETE", body?: Row, id?: string) {
  const response = await fetch(`/api/entities/${entity}${id ? `?id=${encodeURIComponent(id)}` : ""}`, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "保存失败");
  return payload;
}

function Heading({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <div className="eyebrow mb-2">{eyebrow}</div>
        <h1 className="font-serif text-3xl font-semibold">{title}</h1>
        <p className="mt-2 max-w-3xl text-sm text-[var(--muted)]">{description}</p>
      </div>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}

function Tabs({ value, onChange, items }: { value: string; onChange: (value: string) => void; items: string[] }) {
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto rounded-lg border border-[var(--line)] bg-[var(--panel)] p-1">
      {items.map((item) => <button key={item} className={`btn min-w-max ${value === item ? "btn-primary" : "btn-ghost"}`} onClick={() => onChange(item)}>{item}</button>)}
    </div>
  );
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="modal-backdrop">
      <div className="modal">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--line)] bg-[var(--panel)] p-5">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button className="btn btn-ghost icon-btn" onClick={onClose}><IconX size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

const organizationFields: Array<[string, string, boolean?]> = [
  ["name", "名称"], ["aliases", "别名"], ["type", "类型"], ["status", "状态"],
  ["founded_at", "成立时间"], ["founder_ids", "创始人 ID"], ["headquarters_location_id", "总部地点 ID"],
  ["activity_region_ids", "活动区域 ID"], ["goal", "公开目标", true], ["true_goal", "真实目标", true],
  ["ideology", "理念", true], ["member_scale", "成员规模"], ["culture", "组织文化", true],
  ["emblem", "徽记"], ["slogan", "口号"], ["entry_rule", "加入规则", true], ["exit_rule", "退出规则", true],
  ["discipline", "纪律", true], ["resource_source", "资源来源", true], ["economy", "经济", true],
  ["military", "军事", true], ["rule_technology", "法则技术", true], ["intelligence", "情报能力", true],
  ["diplomacy", "外交", true], ["reputation", "声誉"], ["legitimacy", "合法性"],
  ["current_crisis", "当前危机", true], ["long_goal", "长期目标", true], ["short_plan", "短期计划", true],
  ["author_secret", "作者秘密", true], ["description", "说明", true]
];

const childConfig: Record<string, { table: string; rows: string; title: string; fields: Array<[string, string, string?]> }> = {
  结构: { table: "organization_positions", rows: "organizationPositions", title: "职位", fields: [["name", "职位名"], ["level", "层级"], ["parent_position_id", "上级职位 ID"], ["permissions", "权限"], ["responsibilities", "职责"], ["current_holder_character_id", "当前持有人 ID"], ["historical_holder_ids", "历任持有人 ID"], ["term", "任期"], ["acquisition_method", "获得方式"], ["succession_method", "继任方式"], ["secret_level", "保密级别", "number"]] },
  成员: { table: "organization_members", rows: "organizationMembers", title: "成员", fields: [["character_id", "人物 ID"], ["position_id", "职位 ID"], ["joined_at", "加入时间"], ["left_at", "退出时间"], ["public_loyalty", "公开忠诚", "number"], ["true_loyalty", "真实忠诚", "number"], ["faction", "派系"], ["current_task", "当前任务"], ["permission_level", "权限等级", "number"], ["known_secret_ids", "已知秘密 ID"], ["member_debt", "成员欠组织"], ["organization_debt", "组织欠成员"], ["status", "状态"]] },
  状态: { table: "organization_states", rows: "organizationStates", title: "状态快照", fields: [["occurred_at", "发生时间"], ["chapter_id", "来源章节 ID"], ["current_goal", "当前目标"], ["current_plan", "当前计划"], ["current_crisis", "当前危机"], ["known_information", "已知情报"], ["misinformation", "错误情报"], ["resource_summary", "资源概况"], ["leadership_state", "领导层状态"]] },
  资源: { table: "organization_resources", rows: "organizationResources", title: "资源", fields: [["resource_type", "资源类型"], ["name", "名称"], ["quantity", "数量"], ["status", "状态"], ["controlled_location_id", "控制地点 ID"], ["owner_character_id", "持有人 ID"], ["strategic_value", "战略价值", "number"], ["author_note", "作者备注"]] },
  关系: { table: "organization_relationships", rows: "organizationRelationships", title: "双向关系", fields: [["to_organization_id", "目标组织 ID"], ["public_relation", "公开关系"], ["true_relation", "真实关系"], ["diplomatic_status", "外交状态"], ["trust", "信任", "number"], ["hostility", "敌意", "number"], ["dependence", "依赖", "number"], ["trade", "贸易"], ["military", "军事"], ["intelligence", "情报"], ["secret_agreement", "秘密协议"], ["history_conflict", "历史冲突"], ["current_dispute", "当前争端"]] },
  时间线: { table: "organization_timeline_events", rows: "organizationTimeline", title: "组织事件", fields: [["event_type", "事件类型"], ["occurred_at", "发生时间"], ["chapter_id", "来源章节 ID"], ["title", "标题"], ["description", "说明"], ["resource_change", "资源变化"], ["relationship_change", "关系变化"], ["status", "状态"]] }
};

export function OrganizationCenter({ data, onRefresh, onToast }: Props) {
  const organizations = useMemo(() => data.organizations || [], [data.organizations]);
  const [selectedId, setSelectedId] = useState(organizations[0]?.id || "");
  const selected = organizations.find((item: Row) => item.id === selectedId) || organizations[0];
  const [tab, setTab] = useState("档案");
  const [editor, setEditor] = useState<Row | null>(null);
  const [childEditor, setChildEditor] = useState<{ config: typeof childConfig[string]; row: Row } | null>(null);

  useEffect(() => { if (!selectedId && organizations[0]) setSelectedId(organizations[0].id); }, [organizations, selectedId]);

  const saveOrganization = async () => {
    if (!editor?.name?.trim()) return onToast("组织名称不能为空");
    try {
      await mutateEntity("organizations", editor.id ? "PATCH" : "POST", editor);
      setEditor(null); await onRefresh(); onToast("组织档案已保存");
    } catch (error) { onToast((error as Error).message); }
  };

  const childRows = tab === "关系"
    ? (data.organizationRelationships || []).filter((row: Row) => row.from_organization_id === selected?.id)
    : childConfig[tab] ? (data[childConfig[tab].rows] || []).filter((row: Row) => row.organization_id === selected?.id) : [];

  const saveChild = async () => {
    if (!childEditor || !selected) return;
    const { config, row } = childEditor;
    const values = {
      ...row,
      ...(tab === "关系" ? { from_organization_id: selected.id } : { organization_id: selected.id })
    };
    try {
      await post("/api/workbench", { action: row.id ? "update" : "create", table: config.table, id: row.id, values });
      setChildEditor(null); await onRefresh(); onToast(`${config.title}已保存`);
    } catch (error) { onToast((error as Error).message); }
  };

  return (
    <>
      <Heading eyebrow="World Institution" title="组织中心" description="组织长期档案、结构、成员、状态、资源、双向关系与事件时间线使用独立数据表，避免与人物档案混写。"
        actions={<button className="btn btn-primary" onClick={() => setEditor({ type: "势力", status: "运作中" })}><IconPlus size={16} />新建组织</button>} />
      <div className="split-workspace">
        <div className="card list-panel">
          <div className="border-b border-[var(--line)] p-3 text-xs text-[var(--muted)]">{organizations.length} 个组织</div>
          {organizations.map((item: Row) => (
            <button key={item.id} className={`list-row block w-full text-left ${selected?.id === item.id ? "active" : ""}`} onClick={() => setSelectedId(item.id)}>
              <div className="flex items-center justify-between gap-3"><span className="font-semibold">{item.name}</span><span className="chip">{item.status}</span></div>
              <div className="mt-1 line-clamp-2 text-xs text-[var(--muted)]">{item.goal || item.description}</div>
            </button>
          ))}
        </div>
        <div className="min-w-0">
          {!selected ? <div className="card p-10 text-center text-[var(--muted)]">新建第一个组织后即可维护组织结构。</div> : <>
            <div className="card mb-4 p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div><div className="eyebrow mb-2">{selected.type}</div><h2 className="font-serif text-2xl">{selected.name}</h2><p className="mt-2 text-sm text-[var(--muted)]">{selected.goal}</p></div>
                <button className="btn" onClick={() => setEditor({ ...selected })}><IconEdit size={16} />编辑档案</button>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">{[["总部", selected.headquarters_location_id], ["规模", selected.member_scale], ["当前危机", selected.current_crisis]].map(([label, value]) => <div key={label} className="rounded-lg border border-[var(--line-soft)] p-3"><div className="text-xs text-[var(--faint)]">{label}</div><div className="mt-1 text-sm">{value || "未记录"}</div></div>)}</div>
            </div>
            <Tabs value={tab} onChange={setTab} items={["档案", "结构", "成员", "状态", "资源", "关系", "时间线"]} />
            {tab === "档案" ? (
              <div className="card grid gap-5 p-5 md:grid-cols-2">
                {[["公开目标", selected.goal], ["真实目标", selected.true_goal], ["理念", selected.ideology], ["文化", selected.culture], ["情报", selected.intelligence], ["外交", selected.diplomacy], ["长期目标", selected.long_goal], ["短期计划", selected.short_plan], ["作者秘密", selected.author_secret]].map(([label, value]) => <div key={label} className={label === "作者秘密" ? "rounded-lg border border-[var(--gold)]/30 p-3" : ""}><div className="mb-1 text-xs text-[var(--faint)]">{label}</div><div className="whitespace-pre-wrap text-sm leading-6">{value || "未记录"}</div></div>)}
              </div>
            ) : (
              <div className="card overflow-hidden">
                <div className="flex items-center justify-between border-b border-[var(--line)] p-4"><div className="font-semibold">{childConfig[tab]?.title}记录</div><button className="btn btn-primary" onClick={() => setChildEditor({ config: childConfig[tab], row: {} })}><IconPlus size={15} />新增</button></div>
                {childRows.length ? childRows.map((row: Row) => <div key={row.id} className="quiet-row"><div className="min-w-0 flex-1"><div className="truncate font-medium">{row.name || row.title || row.character_id || row.current_goal || row.to_organization_id || row.event_type}</div><div className="mt-1 truncate text-xs text-[var(--muted)]">{row.description || row.permission_summary || row.current_plan || row.true_relation || row.resource_change}</div></div><button className="btn btn-ghost icon-btn" onClick={() => setChildEditor({ config: childConfig[tab], row: { ...row } })}><IconEdit size={15} /></button></div>) : <div className="p-10 text-center text-sm text-[var(--muted)]">暂无记录。新增按钮会写入本地数据库。</div>}
              </div>
            )}
          </>}
        </div>
      </div>
      {editor && <Modal title={editor.id ? "编辑组织档案" : "新建组织"} onClose={() => setEditor(null)}><div className="detail-grid p-5">{organizationFields.map(([key, label, wide]) => <div key={key} className={`field ${wide ? "wide" : ""}`}><label>{label}</label>{wide ? <textarea className="input" value={editor[key] || ""} onChange={(event) => setEditor({ ...editor, [key]: event.target.value })} /> : <input className="input" value={editor[key] || ""} onChange={(event) => setEditor({ ...editor, [key]: event.target.value })} />}</div>)}<div className="wide flex justify-end gap-2 border-t border-[var(--line)] pt-4"><button className="btn" onClick={() => setEditor(null)}>取消</button><button className="btn btn-primary" onClick={saveOrganization}><IconCheck size={16} />保存</button></div></div></Modal>}
      {childEditor && <Modal title={`${childEditor.row.id ? "编辑" : "新增"}${childEditor.config.title}`} onClose={() => setChildEditor(null)}><div className="detail-grid p-5">{childEditor.config.fields.map(([key, label, type]) => <div className={["description", "note", "known_information", "misinformation", "secret_agreement"].includes(key) ? "field wide" : "field"} key={key}><label>{label}</label><input type={type || "text"} className="input" value={childEditor.row[key] || ""} onChange={(event) => setChildEditor({ ...childEditor, row: { ...childEditor.row, [key]: type === "number" ? Number(event.target.value) : event.target.value } })} /></div>)}<div className="wide flex justify-end gap-2"><button className="btn" onClick={() => setChildEditor(null)}>取消</button><button className="btn btn-primary" onClick={saveChild}>保存</button></div></div></Modal>}
    </>
  );
}

export function WorldSimulation({ data, onRefresh, onToast }: Props) {
  const organizations = data.organizations || [];
  const [advanceType, setAdvanceType] = useState("一周");
  const [selected, setSelected] = useState<string[]>(organizations.map((item: Row) => item.id));
  const [running, setRunning] = useState(false);
  const candidates = (data.pendingWorldSimulations || []).filter((item: Row) => item.status === "候选");
  const run = async () => {
    setRunning(true);
    try {
      const result = await post("/api/ai", { action: "simulateWorld", advanceType, organizationIds: selected });
      await onRefresh(); onToast(`已生成 ${result.candidates.length} 个候选事件，尚未写入正史`);
    } catch (error) { onToast((error as Error).message); } finally { setRunning(false); }
  };
  const resolve = async (id: string, status: string, summary?: string) => {
    try { await post("/api/ai", { action: "resolveWorldSimulation", id, status, summary }); await onRefresh(); onToast(status === "拒绝" ? "候选已拒绝" : "事件已确认并写入双时间线"); }
    catch (error) { onToast((error as Error).message); }
  };
  return (
    <>
      <Heading eyebrow="Autonomous World" title="世界演算" description="按组织目标、已知情报、资源和危机推演世界在主角视野外的变化。所有结果先进入候选区，确认后才写入正史。" />
      <div className="grid gap-5 xl:grid-cols-[330px_minmax(0,1fr)]">
        <div className="card h-fit p-5">
          <div className="field"><label>推进跨度</label><select className="input" value={advanceType} onChange={(event) => setAdvanceType(event.target.value)}>{["一天", "一周", "一月", "一章", "自定义阶段"].map((item) => <option key={item}>{item}</option>)}</select></div>
          <div className="mt-5 text-xs font-semibold text-[var(--muted)]">参与演算的组织</div>
          <div className="mt-2 grid gap-2">{organizations.map((organization: Row) => <label key={organization.id} className="flex items-center gap-3 rounded-lg border border-[var(--line-soft)] p-3 text-sm"><input type="checkbox" checked={selected.includes(organization.id)} onChange={(event) => setSelected(event.target.checked ? [...selected, organization.id] : selected.filter((id) => id !== organization.id))} />{organization.name}</label>)}</div>
          <button className="btn btn-primary mt-5 w-full" disabled={running || !selected.length} onClick={run}><IconPlayerPlay size={16} />{running ? "正在演算…" : "生成候选事件"}</button>
        </div>
        <div className="grid gap-4">
          {candidates.length ? candidates.map((candidate: Row) => <SimulationCard key={candidate.id} candidate={candidate} onResolve={resolve} />) : <div className="card p-12 text-center text-sm text-[var(--muted)]"><IconActivity className="mx-auto mb-3" />暂无待确认演算。运行一次演算后，候选会在此出现。</div>}
        </div>
      </div>
    </>
  );
}

function SimulationCard({ candidate, onResolve }: { candidate: Row; onResolve: (id: string, status: string, summary?: string) => Promise<void> }) {
  const [summary, setSummary] = useState(candidate.summary);
  return <div className="card p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex gap-2"><span className="chip cyan">{candidate.advance_type}</span><span className="chip">概率 {candidate.probability}%</span></div><span className="text-xs text-[var(--muted)]">{candidate.start_time} → {candidate.end_time}</span></div><textarea className="input mt-4 min-h-28" value={summary} onChange={(event) => setSummary(event.target.value)} /><div className="mt-4 grid gap-3 md:grid-cols-2">{[["推演理由", candidate.rationale], ["正史检查", candidate.canon_verdict], ["资源变化", candidate.resource_change], ["主线影响", candidate.mainline_impact]].map(([label, value]) => <div key={label} className="rounded-lg border border-[var(--line-soft)] p-3"><div className="text-xs text-[var(--faint)]">{label}</div><div className="mt-1 text-sm">{value}</div></div>)}</div><div className="mt-4 flex justify-end gap-2"><button className="btn btn-danger" onClick={() => onResolve(candidate.id, "拒绝")}>拒绝</button><button className="btn btn-primary" onClick={() => onResolve(candidate.id, "确认", summary)}><IconCheck size={15} />确认写入正史</button></div></div>;
}

export function PromptWorkbench({ data, onRefresh, onToast }: Props) {
  const modules = useMemo(() => data.promptModules || [], [data.promptModules]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("全部");
  const [selectedIds, setSelectedIds] = useState<string[]>(modules.filter((item: Row) => item.enabled).map((item: Row) => item.id));
  const [taskProfileId, setTaskProfileId] = useState(data.aiTaskProfiles?.[0]?.id || "");
  const [request, setRequest] = useState("根据本章大纲生成一个不覆盖正文的候选段落。");
  const [compiled, setCompiled] = useState<Row | null>(null);
  const [editing, setEditing] = useState<Row | null>(null);
  const categories = ["全部", ...Array.from(new Set(modules.map((item: Row) => item.category))) as string[]];
  const filtered = modules.filter((item: Row) => (category === "全部" || item.category === category) && `${item.name}${item.content}`.toLowerCase().includes(query.toLowerCase()));

  useEffect(() => { setSelectedIds((current) => current.length ? current : modules.filter((item: Row) => item.enabled).map((item: Row) => item.id)); }, [modules]);

  const save = async () => {
    if (!editing) return;
    try {
      const payload = { ...editing, estimated_tokens: Math.ceil(String(editing.content || "").length / 2), changeNote: "提示词工作台编辑" };
      await mutateEntity("promptModules", editing.id ? "PATCH" : "POST", payload);
      setEditing(null); await onRefresh(); onToast("提示词模块已保存并记录版本");
    } catch (error) { onToast((error as Error).message); }
  };
  const compile = async () => {
    try {
      const profile = (data.aiTaskProfiles || []).find((item: Row) => item.id === taskProfileId);
      const result = await post("/api/ai", { action: "compilePrompt", chapterId: data.currentChapter?.id, taskType: profile?.name || "正文写手", taskProfileId, userRequest: request, moduleIds: selectedIds });
      setCompiled(result); onToast("提示词已按固定顺序编译");
    } catch (error) { onToast((error as Error).message); }
  };
  const toggle = async (item: Row) => {
    try { await mutateEntity("promptModules", "PATCH", { id: item.id, enabled: !item.enabled, changeNote: "切换启用状态" }); await onRefresh(); }
    catch (error) { onToast((error as Error).message); }
  };
  const duplicate = async (item: Row) => {
    try { const copy = { ...item, id: undefined, name: `${item.name}（副本）`, is_project_default: false }; await mutateEntity("promptModules", "POST", copy); await onRefresh(); onToast("模块副本已创建"); }
    catch (error) { onToast((error as Error).message); }
  };
  const exportPreset = () => {
    const payload = {
      format: "law-study-prompt-presets",
      version: 1,
      exportedAt: new Date().toISOString(),
      project: data.project?.name,
      modules: modules.filter((item: Row) => selectedIds.includes(item.id)).map((item: Row) =>
        Object.fromEntries(Object.entries(item).filter(([key]) => !["id", "project_id", "created_at", "updated_at", "deleted_at"].includes(key)))
      )
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `提示词预设-${new Date().toISOString().slice(0, 10)}.json`; anchor.click();
    URL.revokeObjectURL(url);
    onToast(`已导出 ${payload.modules.length} 个选中模块`);
  };
  const importPreset = async (file?: File) => {
    if (!file) return;
    try {
      const payload = JSON.parse(await file.text());
      const result = await post("/api/ai", { action: "importPromptPreset", payload, conflictStrategy: "copy" });
      await onRefresh(); onToast(`导入完成：${result.imported} 个，跳过 ${result.skipped} 个`);
    } catch (error) { onToast((error as Error).message); }
  };
  return (
    <>
      <Heading eyebrow="Prompt Compiler" title="提示词模块工作台" description="模块化控制人物一致性、世界逻辑、文风、节奏、任务限制与输出格式；编译器按固定顺序装配并显示 Token 与冲突。" actions={<><label className="btn cursor-pointer"><IconDownload size={16} />导入预设<input className="hidden" type="file" accept=".json,application/json" onChange={(event) => { void importPreset(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label><button className="btn" onClick={exportPreset}><IconDownload size={16} />导出选中</button><button className="btn btn-primary" onClick={() => setEditing({ category: "写作", enabled: true, priority: 50, sort_order: modules.length + 1, applicable_scenes: "通用", allow_chapter_override: true })}><IconPlus size={16} />新建模块</button></>} />
      <div className="grid gap-5 2xl:grid-cols-[minmax(440px,.9fr)_minmax(520px,1.1fr)]">
        <div className="card overflow-hidden">
          <div className="grid gap-3 border-b border-[var(--line)] p-4 md:grid-cols-[1fr_150px]"><div className="relative"><IconSearch className="absolute left-3 top-3 text-[var(--faint)]" size={16} /><input className="input pl-9" placeholder="搜索模块…" value={query} onChange={(event) => setQuery(event.target.value)} /></div><select className="input" value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></div>
          <div className="max-h-[720px] overflow-y-auto">{filtered.map((item: Row) => {
            const previous = (data.promptModuleVersions || []).find((version: Row) => version.module_id === item.id);
            return <div key={item.id} className="quiet-row items-start"><input className="mt-1" type="checkbox" checked={selectedIds.includes(item.id)} onChange={(event) => setSelectedIds(event.target.checked ? [...selectedIds, item.id] : selectedIds.filter((id) => id !== item.id))} /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="font-medium">{item.name}</span><span className="chip">{item.category}</span><span className="chip">v{item.version_number}</span><button className={`chip ${item.enabled ? "cyan" : ""}`} onClick={() => toggle(item)}>{item.enabled ? "项目启用" : "已停用"}</button></div><div className="mt-1 line-clamp-2 text-xs leading-5 text-[var(--muted)]">{item.content}</div><div className="mt-2 flex items-center gap-2 text-[10px] text-[var(--faint)]"><span>优先级 {item.priority} · 约 {item.estimated_tokens} Token · 场景 {item.applicable_scenes}</span>{previous && <button className="chip" title={`恢复 v${previous.version_number}`} onClick={async () => { await post("/api/workbench", { action: "restorePromptVersion", versionId: previous.id }); await onRefresh(); onToast(`已恢复到 v${previous.version_number}，恢复前版本也已保留`); }}><IconRestore size={12} />恢复历史</button>}</div></div><div className="flex"><button className="btn btn-ghost icon-btn" title="复制" onClick={() => duplicate(item)}><IconCopy size={14} /></button><button className="btn btn-ghost icon-btn" title="编辑" onClick={() => setEditing({ ...item })}><IconEdit size={14} /></button></div></div>;
          })}</div>
        </div>
        <div className="grid content-start gap-4">
          <div className="card p-5"><div className="grid gap-4 md:grid-cols-2"><div className="field"><label>任务角色</label><select className="input" value={taskProfileId} onChange={(event) => setTaskProfileId(event.target.value)}>{(data.aiTaskProfiles || []).map((profile: Row) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}</select></div><div className="field"><label>当前章节</label><div className="input flex items-center">{data.currentChapter?.title}</div></div><div className="field md:col-span-2"><label>本次任务</label><textarea className="input" value={request} onChange={(event) => setRequest(event.target.value)} /></div></div><button className="btn btn-primary mt-4" onClick={compile}><IconAdjustments size={16} />编译提示词</button></div>
          {compiled && <div className="card overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] p-4"><div><div className="font-semibold">编译结果</div><div className="text-xs text-[var(--muted)]">约 {compiled.estimatedTokens} Token · {compiled.sections?.length} 个上下文区段</div></div><button className="btn" onClick={() => navigator.clipboard.writeText(compiled.compiledPrompt).then(() => onToast("完整提示词已复制"))}><IconCopy size={15} />复制</button></div>{compiled.conflictReport?.length ? <div className="border-b border-[var(--line)] bg-[var(--danger)]/5 p-4 text-sm text-[var(--danger)]">{compiled.conflictReport.join("；")}</div> : <div className="border-b border-[var(--line)] p-4 text-sm text-[var(--success)]">未发现模块冲突或缺失依赖。</div>}<div className="max-h-[520px] overflow-y-auto p-4">{compiled.sections?.map((section: Row, index: number) => <details key={`${section.name}-${index}`} className="mb-2 rounded-lg border border-[var(--line-soft)]" open={index < 3}><summary className="cursor-pointer p-3 text-sm font-medium">{index + 1}. {section.name}<span className="ml-2 text-xs text-[var(--faint)]">{section.tokens} Token · {section.allowedForModel ? "发送给模型" : "仅作者可见"}</span></summary><pre className="max-h-64 overflow-auto whitespace-pre-wrap border-t border-[var(--line-soft)] p-3 text-xs leading-6 text-[var(--muted)]">{section.content}</pre></details>)}</div></div>}
        </div>
      </div>
      {editing && <Modal title={editing.id ? "编辑提示词模块" : "新建提示词模块"} onClose={() => setEditing(null)}><div className="detail-grid p-5">{[["name", "名称"], ["category", "分类"], ["applicable_scenes", "适用场景"], ["priority", "优先级"], ["sort_order", "排序"], ["estimated_tokens", "预计 Token"], ["conflict_module_ids", "冲突模块 ID"], ["dependency_module_ids", "依赖模块 ID"]].map(([key, label]) => <div className="field" key={key}><label>{label}</label><input className="input" value={editing[key] ?? ""} onChange={(event) => setEditing({ ...editing, [key]: ["priority", "sort_order", "estimated_tokens"].includes(key) ? Number(event.target.value) : event.target.value })} /></div>)}<div className="field wide"><label>模块内容</label><textarea className="input min-h-52" value={editing.content || ""} onChange={(event) => setEditing({ ...editing, content: event.target.value })} /></div><div className="wide flex flex-wrap gap-4 text-sm"><label><input type="checkbox" checked={Boolean(editing.enabled)} onChange={(event) => setEditing({ ...editing, enabled: event.target.checked })} /> 启用</label><label><input type="checkbox" checked={Boolean(editing.is_project_default)} onChange={(event) => setEditing({ ...editing, is_project_default: event.target.checked })} /> 项目默认</label><label><input type="checkbox" checked={Boolean(editing.allow_chapter_override)} onChange={(event) => setEditing({ ...editing, allow_chapter_override: event.target.checked })} /> 允许单章覆盖</label></div><div className="wide flex justify-end gap-2"><button className="btn" onClick={() => setEditing(null)}>取消</button><button className="btn btn-primary" onClick={save}>保存新版本</button></div></div></Modal>}
    </>
  );
}

export function AISettings({ data, onRefresh, onToast }: Props) {
  const [tab, setTab] = useState("连接与密钥");
  const [config, setConfig] = useState<Row | null>(null);
  const [key, setKey] = useState("");
  const [manualModel, setManualModel] = useState("");
  const [busy, setBusy] = useState("");
  const [profile, setProfile] = useState<Row | null>(data.aiTaskProfiles?.[0] || null);
  const load = useCallback(() => fetch("/api/ai", { cache: "no-store" }).then((response) => response.json()).then(setConfig).catch((error) => onToast(error.message)), [onToast]);
  useEffect(() => { void load(); }, [load]);
  const act = async (action: string, payload: Row = {}) => {
    setBusy(action);
    try { const result = await post("/api/ai", { action, ...payload }); await load(); await onRefresh(); return result; }
    catch (error) { onToast((error as Error).message); } finally { setBusy(""); }
  };
  const logs = data.aiRequestLogs || [];
  const success = logs.length ? Math.round(logs.filter((item: Row) => item.success).length / logs.length * 100) : 0;
  return (
    <>
      <Heading eyebrow="Server-side AI Gateway" title="AI 设置" description="API Key 仅写入本机 .env.local，浏览器与数据库不保存明文；所有模型调用都经本地服务端转发。" />
      <Tabs value={tab} onChange={setTab} items={["连接与密钥", "任务角色", "调用日志"]} />
      {tab === "连接与密钥" && <div className="grid gap-5 xl:grid-cols-2">
        <div className="card p-5"><h2 className="mb-4 font-semibold">DeepSeek 连接</h2><div className="grid gap-4"><div className="field"><label>服务商</label><input className="input" value={config?.provider?.name || "DeepSeek"} onChange={(event) => setConfig({ ...config, provider: { ...config?.provider, name: event.target.value } })} /></div><div className="field"><label>Base URL</label><input className="input" value={config?.provider?.baseUrl || ""} onChange={(event) => setConfig({ ...config, provider: { ...config?.provider, baseUrl: event.target.value } })} /></div><div className="grid gap-4 sm:grid-cols-2"><div className="field"><label>默认模型</label><select className="input" value={config?.connection?.defaultModel || ""} onChange={(event) => setConfig({ ...config, connection: { ...config?.connection, defaultModel: event.target.value } })}>{(data.aiModels || []).map((model: Row) => <option key={model.id} value={model.model_id}>{model.model_id}{model.available ? "" : "（不可用）"}</option>)}</select></div><div className="field"><label>超时（毫秒）</label><input type="number" className="input" value={config?.connection?.requestTimeout || 120000} onChange={(event) => setConfig({ ...config, connection: { ...config?.connection, requestTimeout: Number(event.target.value) } })} /></div></div><div className="flex flex-wrap gap-2"><button className="btn btn-primary" onClick={() => act("updateConnection", { providerName: config?.provider?.name, baseUrl: config?.provider?.baseUrl, defaultModel: config?.connection?.defaultModel, requestTimeout: config?.connection?.requestTimeout, maxRetries: config?.connection?.maxRetries, streamEnabled: true })}><IconSettings size={15} />保存连接</button><button className="btn" disabled={busy === "testConnection"} onClick={() => act("testConnection").then((result) => result && onToast(`连接成功，发现 ${result.models.length} 个模型`))}><IconRefresh size={15} />测试并同步模型</button></div><div className="rounded-lg border border-[var(--line-soft)] p-3 text-sm"><div className="text-xs text-[var(--faint)]">最近状态</div><div className="mt-1">{config?.connection?.lastStatus || "尚未测试"}</div>{config?.connection?.lastError && <div className="mt-2 text-[var(--danger)]">{config.connection.lastError}</div>}</div></div></div>
        <div className="card p-5"><h2 className="mb-1 font-semibold">API Key 安全区</h2><p className="mb-4 text-xs text-[var(--muted)]">保存后仅显示掩码。删除需要确认，备份和 JSON 导出不会包含密钥。</p><div className="field"><label>当前密钥</label><div className="input flex items-center gap-2 font-mono">{config?.connection?.keyMask || "未设置"}</div></div><div className="field mt-4"><label>输入新密钥</label><input type="password" className="input font-mono" autoComplete="off" value={key} onChange={(event) => setKey(event.target.value)} placeholder="sk-…" /></div><div className="mt-4 flex flex-wrap gap-2"><button className="btn btn-primary" disabled={!key.trim()} onClick={() => act("saveKey", { apiKey: key }).then((result) => { if (result) { setKey(""); onToast("API Key 已安全保存到本机"); } })}><IconKey size={15} />保存密钥</button><button className="btn" disabled={!config?.connection?.hasKey} onClick={() => act("revealKey").then((result) => { if (result) { navigator.clipboard.writeText(result.apiKey); onToast("密钥已复制；界面不显示明文"); } })}><IconCopy size={15} />复制一次</button><button className="btn btn-danger" disabled={!config?.connection?.hasKey} onClick={() => window.confirm("确定从本机删除 API Key？此操作不可撤销。") && act("deleteKey").then(() => onToast("API Key 已删除"))}><IconTrash size={15} />删除</button></div><div className="mt-6 border-t border-[var(--line)] pt-5"><div className="field"><label>手动添加模型名称</label><div className="flex gap-2"><input className="input" value={manualModel} onChange={(event) => setManualModel(event.target.value)} placeholder="模型 ID" /><button className="btn" onClick={() => act("addManualModel", { modelId: manualModel }).then((result) => { if (result) { setManualModel(""); onToast("模型已添加"); } })}><IconPlus size={15} /></button></div></div></div></div>
      </div>}
      {tab === "任务角色" && <div className="grid gap-5 xl:grid-cols-[280px_minmax(0,1fr)]"><div className="card overflow-hidden">{(data.aiTaskProfiles || []).map((item: Row) => <button key={item.id} className={`list-row block w-full text-left ${profile?.id === item.id ? "active" : ""}`} onClick={() => setProfile({ ...item })}><div className="font-medium">{item.name}</div><div className="mt-1 text-xs text-[var(--muted)]">{item.description}</div></button>)}</div>{profile && <div className="card p-5"><div className="detail-grid">{[["model_id", "模型", "text"], ["max_output_tokens", "最大输出 Token", "number"], ["temperature", "温度", "number"], ["top_p", "Top P", "number"], ["presence_penalty", "存在惩罚", "number"], ["frequency_penalty", "频率惩罚", "number"], ["request_timeout", "超时（毫秒）", "number"], ["max_retries", "重试次数", "number"]].map(([keyName, label, type]) => <div className="field" key={keyName}><label>{label}</label><input className="input" type={type} value={profile[keyName] ?? ""} onChange={(event) => setProfile({ ...profile, [keyName]: type === "number" ? Number(event.target.value) : event.target.value })} /></div>)}<div className="wide flex flex-wrap gap-5 text-sm"><label><input type="checkbox" checked={Boolean(profile.thinking_enabled)} onChange={(event) => setProfile({ ...profile, thinking_enabled: event.target.checked })} /> 深度思考</label><label><input type="checkbox" checked={Boolean(profile.stream_enabled)} onChange={(event) => setProfile({ ...profile, stream_enabled: event.target.checked })} /> 流式输出</label><label><input type="checkbox" checked={Boolean(profile.json_output)} onChange={(event) => setProfile({ ...profile, json_output: event.target.checked })} /> JSON 输出</label></div><div className="field wide"><label>推理强度{!profile.thinking_enabled && "（关闭深度思考时不发送）"}</label><select className="input" disabled={!profile.thinking_enabled} value={profile.reasoning_effort} onChange={(event) => setProfile({ ...profile, reasoning_effort: event.target.value })}>{["low", "medium", "high"].map((item) => <option key={item}>{item}</option>)}</select></div><div className="wide flex justify-end"><button className="btn btn-primary" onClick={() => act("updateProfile", { profileId: profile.id, modelId: profile.model_id, thinkingEnabled: profile.thinking_enabled, reasoningEffort: profile.reasoning_effort, maxOutputTokens: profile.max_output_tokens, temperature: profile.temperature, topP: profile.top_p, presencePenalty: profile.presence_penalty, frequencyPenalty: profile.frequency_penalty, requestTimeout: profile.request_timeout, maxRetries: profile.max_retries, streamEnabled: profile.stream_enabled, jsonOutput: profile.json_output, enabled: profile.enabled }).then((result) => result && onToast("任务角色参数已保存"))}>保存角色配置</button></div></div></div>}</div>}
      {tab === "调用日志" && <><div className="mb-4 grid gap-3 sm:grid-cols-4">{[["调用次数", logs.length], ["成功率", `${success}%`], ["输入 Token", logs.reduce((sum: number, item: Row) => sum + item.input_tokens, 0)], ["预估费用", `¥${logs.reduce((sum: number, item: Row) => sum + Number(item.estimated_cost || 0), 0).toFixed(4)}`]].map(([label, value]) => <div key={label} className="card p-4"><div className="text-xs text-[var(--faint)]">{label}</div><div className="metric-value mt-2 text-2xl">{value}</div></div>)}</div><div className="card overflow-x-auto"><div className="flex justify-end border-b border-[var(--line)] p-3"><button className="btn btn-danger" onClick={() => window.confirm("清空全部 AI 调用日志？") && act("clearLogs").then(() => onToast("调用日志已清空"))}><IconTrash size={15} />清空日志</button></div><table className="min-w-[900px] w-full text-left text-sm"><thead className="text-xs text-[var(--faint)]"><tr>{["时间", "任务", "模型", "Token", "耗时", "费用", "状态", "采纳"].map((item) => <th key={item} className="p-3">{item}</th>)}</tr></thead><tbody>{logs.map((log: Row) => <tr key={log.id} className="border-t border-[var(--line-soft)]"><td className="p-3">{new Date(log.created_at).toLocaleString("zh-CN")}</td><td className="p-3">{log.task_type}</td><td className="p-3 font-mono text-xs">{log.model_id}</td><td className="p-3">{log.input_tokens}+{log.output_tokens}</td><td className="p-3">{log.duration_ms}ms</td><td className="p-3">{log.estimated_cost}</td><td className="p-3"><span className={`chip ${log.success ? "cyan" : "danger"}`}>{log.success ? "成功" : log.error_code || "失败"}</span></td><td className="p-3">{log.adoption_status}</td></tr>)}</tbody></table></div></>}
    </>
  );
}

export function PresetLab({ data, onRefresh, onToast }: Props) {
  const [testId, setTestId] = useState(data.promptTestCases?.[0]?.id || "");
  const [profileId, setProfileId] = useState(data.aiTaskProfiles?.find((item: Row) => item.role_key === "writer")?.id || data.aiTaskProfiles?.[0]?.id || "");
  const [running, setRunning] = useState("");
  const currentRuns = (data.promptTestRuns || []).filter((run: Row) => run.test_case_id === testId);
  const run = async (variant: string) => {
    setRunning(variant);
    try { await post("/api/ai", { action: "runPromptTest", testCaseId: testId, taskProfileId: profileId, variantLabel: variant }); await onRefresh(); onToast(`${variant} 方案已完成，结果已匿名保存`); }
    catch (error) { onToast((error as Error).message); } finally { setRunning(""); }
  };
  return (
    <>
      <Heading eyebrow="Prompt Evaluation" title="预设测试实验室" description="用当前项目的临时场景对提示词方案进行匿名 A/B/C 测试。结果、Token、成本与人工评分都写入本地数据库。" />
      <div className="grid gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
        <div className="card p-5"><div className="field"><label>测试场景</label><select className="input" value={testId} onChange={(event) => setTestId(event.target.value)}>{(data.promptTestCases || []).map((item: Row) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div><div className="field mt-4"><label>任务角色</label><select className="input" value={profileId} onChange={(event) => setProfileId(event.target.value)}>{(data.aiTaskProfiles || []).map((item: Row) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>{(() => { const test = (data.promptTestCases || []).find((item: Row) => item.id === testId); return test && <div className="mt-5 rounded-lg border border-[var(--line-soft)] p-4"><div className="text-xs text-[var(--faint)]">场景</div><div className="mt-2 whitespace-pre-wrap text-sm leading-6">{test.scenario}</div><div className="mt-4 text-xs text-[var(--faint)]">预期规则</div><div className="mt-2 text-sm">{test.expected_rules}</div></div>; })()}<div className="mt-5 grid grid-cols-3 gap-2">{["A", "B", "C"].map((variant) => <button key={variant} className="btn btn-primary" disabled={Boolean(running)} onClick={() => run(variant)}>{running === variant ? "运行中…" : `运行 ${variant}`}</button>)}</div></div>
        <div className="grid gap-4">{currentRuns.length ? currentRuns.map((runItem: Row) => <div key={runItem.id} className="card p-5"><div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><span className="chip gold">匿名方案 {runItem.variant_label}</span><span className="chip">{runItem.status}</span></div><span className="text-xs text-[var(--muted)]">{runItem.input_tokens}+{runItem.output_tokens} Token · {runItem.duration_ms}ms</span></div><div className="mt-4 whitespace-pre-wrap text-sm leading-7">{runItem.result_text}</div><div className="mt-4 flex justify-end"><button className="btn" onClick={() => post("/api/workbench", { action: "update", table: "prompt_test_runs", id: runItem.id, values: { status: "最佳方案" } }).then(async () => { await onRefresh(); onToast("已标记为最佳方案"); })}><IconFlask size={15} />标记最佳</button></div></div>) : <div className="card p-12 text-center text-sm text-[var(--muted)]">选择测试场景并运行 A、B 或 C 方案。调用失败时会显示可读错误，不会伪造测试结果。</div>}</div>
      </div>
    </>
  );
}
