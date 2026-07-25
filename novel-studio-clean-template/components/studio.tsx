"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  IconActivity, IconAdjustments, IconArrowRight, IconBook2, IconBookUpload, IconBox, IconBrain, IconBuildingCommunity,
  IconBulb, IconCheck, IconChevronDown, IconChevronLeft,
  IconChevronRight, IconCircleCheck, IconCloudDownload,
  IconCopy, IconDatabaseExport, IconDeviceFloppy, IconDots, IconEdit, IconFileText,
  IconFlask, IconFocus2, IconGitBranch, IconHistory, IconHome, IconLayoutDashboard, IconLibrary,
  IconListDetails, IconMap2, IconMenu2, IconMoon, IconNetwork, IconPackageExport,
  IconPlus, IconRefresh, IconRestore, IconSearch, IconSettings, IconShieldCheck,
  IconSparkles, IconSun, IconTimeline, IconTrash, IconUser, IconUsers, IconX
} from "@tabler/icons-react";
import {
  Background, BackgroundVariant, Controls, Handle, Position, ReactFlow,
  type Edge, type Node, type NodeProps
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { entityDefinitions, type EntityDefinition, type FieldDefinition } from "@/lib/entities";
import {
  AISettings, OrganizationCenter, PresetLab, PromptWorkbench, WorldSimulation
} from "@/components/advanced-workbench";
import { ExternalEditor, GeneratorWorkbench } from "@/components/generator-workbench";
import { IdeaHub } from "@/components/idea-hub";

type Row = Record<string, any>;
type BootstrapData = {
  emptyWorkspace?: boolean;
  project: Row;
  dashboard: Row;
  volumes: Row[];
  chapters: Row[];
  world: Row[];
  characters: Row[];
  states: Row[];
  knowledge: Row[];
  relationships: Row[];
  relationshipHistory: Row[];
  abilities: Row[];
  secrets: Row[];
  rules: Row[];
  ruleRelations: Row[];
  ruleDerivations: Row[];
  timeline: Row[];
  timelineBranches: Row[];
  foreshadowing: Row[];
  plotlines: Row[];
  locations: Row[];
  items: Row[];
  promptModules: Row[];
  pending: Row[];
  issues: Row[];
  backups: Row[];
  entityVersions: Row[];
  worldConflicts: Row[];
  chapterReferences: Row[];
  narrativeAssertions: Row[];
  aiCandidates: Row[];
  organizations: Row[];
  organizationPositions: Row[];
  organizationMembers: Row[];
  organizationStates: Row[];
  organizationResources: Row[];
  organizationRelationships: Row[];
  organizationTimeline: Row[];
  worldTimelines: Row[];
  timelineDependencies: Row[];
  timelineParticipants: Row[];
  characterTimeline: Row[];
  locationConnections: Row[];
  travelRules: Row[];
  abilityUsages: Row[];
  itemStates: Row[];
  pendingWorldSimulations: Row[];
  consistencyExceptions: Row[];
  aiProviders: Row[];
  aiConnections: Row[];
  aiModels: Row[];
  aiTaskProfiles: Row[];
  aiRequestLogs: Row[];
  promptPresets: Row[];
  promptModuleVersions: Row[];
  promptCompilations: Row[];
  promptTestCases: Row[];
  promptTestRuns: Row[];
  promptTestScores: Row[];
  chapterContextPackages: Row[];
  canonChanges: Row[];
  generatorSessions: Row[];
  generatorTemplates: Row[];
  ruleGenerationProfiles: Row[];
  characterGenerationProfiles: Row[];
  organizationGenerationProfiles: Row[];
  externalReviewPackages: Row[];
  externalReviewReports: Row[];
  externalReviewSuggestions: Row[];
  externalReviewTasks: Row[];
  currentChapter: Row;
};

type ViewKey =
  | "observatory" | "dashboard" | "world" | "characters" | "timeline"
  | "foreshadowing" | "chapters" | "plotlines" | "consistency" | "context"
  | "pending" | "locations" | "items" | "organizations" | "worldSimulation"
  | "promptWorkbench" | "presetLab" | "aiSettings" | "settings"
  | "ruleGenerator" | "characterGenerator" | "organizationGenerator" | "externalEditor";

const viewMeta: Record<ViewKey, { label: string; description: string }> = {
  observatory: { label: "法则观测台", description: "追踪法则定义、关联和角色可接触边界" },
  dashboard: { label: "项目总览", description: "查看全书进度、风险与最近活动" },
  world: { label: "世界书", description: "维护正史、秘密与未定设定" },
  characters: { label: "人物档案", description: "分离长期档案、动态状态和知识边界" },
  timeline: { label: "时间线", description: "校对世界历史、主线剧情与人物生平" },
  foreshadowing: { label: "伏笔与秘密", description: "规划埋设、强化与回收节奏" },
  chapters: { label: "章节写作", description: "沉浸写作、自动保存与版本管理" },
  plotlines: { label: "剧情规划", description: "统筹主线、角色弧光和真相揭露" },
  consistency: { label: "一致性检查", description: "定位冲突并跳转到问题源头" },
  context: { label: "上下文包", description: "组合可复制的 AI 写作提示词" },
  pending: { label: "待确认区", description: "人工确认后才写入正史数据库" },
  locations: { label: "地点图谱", description: "维护场景与空间关系" },
  items: { label: "物品与技术", description: "追踪物品归属、获得与损坏状态" },
  organizations: { label: "组织中心", description: "管理组织档案、结构、成员、状态、资源、关系与时间线" },
  worldSimulation: { label: "世界演算", description: "推演主角视野外的组织行动，并人工确认后写入正史" },
  promptWorkbench: { label: "提示词工作台", description: "编排模块、检查冲突并查看最终模型上下文" },
  presetLab: { label: "预设实验室", description: "使用固定场景进行匿名 A/B/C 提示词测试" },
  aiSettings: { label: "AI 设置", description: "安全配置 DeepSeek、任务角色、模型参数与调用日志" },
  ruleGenerator: { label: "法则生成器", description: "锁定骨架、比较候选、预检后写入法则正史" },
  characterGenerator: { label: "人物生成器", description: "生成具备独立人格、知识边界和时间轨迹的人物候选" },
  organizationGenerator: { label: "组织生成器", description: "生成拥有独立目标、资源经济和内部派系的组织候选" },
  externalEditor: { label: "外部总编", description: "导出最小审阅包，并把外部意见导回待确认区" },
  settings: { label: "项目与备份", description: "导入导出、完整备份和恢复" }
};

const navGroups: Array<{ label: string; items: Array<{ key: ViewKey; label: string; icon: typeof IconHome; badge?: "pending" | "issue" }> }> = [
  { label: "项目", items: [
    { key: "observatory", label: "法则观测台", icon: IconNetwork },
    { key: "dashboard", label: "总览", icon: IconLayoutDashboard }
  ]},
  { label: "写作", items: [
    { key: "chapters", label: "章节写作", icon: IconEdit },
    { key: "plotlines", label: "剧情规划", icon: IconGitBranch },
    { key: "timeline", label: "时间线", icon: IconTimeline },
    { key: "context", label: "上下文包", icon: IconSparkles },
    { key: "pending", label: "待确认区", icon: IconListDetails, badge: "pending" }
  ]},
  { label: "世界构建", items: [
    { key: "world", label: "世界书", icon: IconLibrary },
    { key: "characters", label: "人物档案", icon: IconUsers },
    { key: "organizations", label: "组织中心", icon: IconBuildingCommunity },
    { key: "foreshadowing", label: "伏笔与秘密", icon: IconBulb },
    { key: "locations", label: "地点图谱", icon: IconMap2 },
    { key: "items", label: "物品与技术", icon: IconBox }
  ]},
  { label: "工具", items: [
    { key: "consistency", label: "一致性检查", icon: IconShieldCheck, badge: "issue" },
    { key: "worldSimulation", label: "世界演算", icon: IconActivity },
    { key: "ruleGenerator", label: "法则生成器", icon: IconNetwork },
    { key: "characterGenerator", label: "人物生成器", icon: IconUser },
    { key: "organizationGenerator", label: "组织生成器", icon: IconBuildingCommunity },
    { key: "externalEditor", label: "外部总编", icon: IconBookUpload },
    { key: "promptWorkbench", label: "提示词工作台", icon: IconBrain },
    { key: "presetLab", label: "预设实验室", icon: IconFlask },
    { key: "aiSettings", label: "AI 设置", icon: IconSparkles },
    { key: "settings", label: "项目与备份", icon: IconSettings }
  ]}
];

async function apiAction(action: string, payload: Row = {}) {
  const response = await fetch("/api/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...payload })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "操作失败");
  return data;
}

async function workspaceAction(action: string, payload: Row = {}) {
  const response = await fetch("/api/workspace", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...payload })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "工作区操作失败");
  return data;
}

function formatDate(value?: string) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"
  }).format(new Date(value));
}

function textPreview(value?: unknown, length = 72) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  return text.length > length ? `${text.slice(0, length)}…` : text || "尚未填写";
}

function EmptyWorkspace({
  backups,
  onRefresh,
  onCreated,
  onToast,
  toast
}: {
  backups: Row[];
  onRefresh: () => Promise<void>;
  onCreated: () => Promise<void>;
  onToast: (message: string) => void;
  toast: string;
}) {
  const [mode, setMode] = useState<"home" | "create" | "import" | "restore">("home");
  const [busy, setBusy] = useState(false);
  const [project, setProject] = useState({
    name: "", synopsis: "", genre: "", expectedLength: "", language: "zh-CN",
    aiEnabled: true, externalDesignImport: false
  });
  const [material, setMaterial] = useState({
    projectName: "", type: "world", format: "text", sourceName: "GPT 设计资料", content: ""
  });

  const createProject = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await workspaceAction("createProject", {
        ...project,
        expectedLength: Number(project.expectedLength || 0)
      });
      onToast("空白项目已创建，没有写入任何示例内容");
      await onCreated();
    } catch (error) {
      onToast(error instanceof Error ? error.message : "创建项目失败");
    } finally {
      setBusy(false);
    }
  };

  const importMaterial = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      if (material.format === "json") {
        const parsed = JSON.parse(material.content) as Row;
        if (parsed?.format === "novel-studio-empty-project") {
          await workspaceAction("importProjectTemplate", { name: material.projectName, template: parsed });
          onToast("空白项目模板已导入，没有写入任何小说内容");
          await onCreated();
          return;
        }
      }
      const created = await workspaceAction("createProject", {
        name: material.projectName,
        language: "zh-CN",
        aiEnabled: true,
        externalDesignImport: true
      });
      const result = await workspaceAction("importDesignMaterial", {
        projectId: created.projectId,
        materialType: material.type,
        format: material.format,
        sourceName: material.sourceName,
        content: material.content
      });
      onToast(`已解析 ${result.imported} 条候选；尚未写入正史`);
      await onCreated();
    } catch (error) {
      onToast(error instanceof Error ? error.message : "导入失败");
    } finally {
      setBusy(false);
    }
  };

  const readFile = async (file?: File) => {
    if (!file) return;
    const extension = file.name.split(".").pop()?.toLowerCase();
    if (!["md", "markdown", "json", "txt"].includes(extension || "")) {
      onToast("仅支持 Markdown、JSON 和纯文本文件");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      onToast("单个设计资料文件不能超过 2 MB");
      return;
    }
    setMaterial((current) => ({
      ...current,
      sourceName: file.name,
      format: extension === "json" ? "json" : extension === "md" || extension === "markdown" ? "markdown" : "text",
      content: ""
    }));
    const content = await file.text();
    setMaterial((current) => ({ ...current, content }));
  };

  return (
    <main className="empty-workspace">
      <div className="empty-workspace-glow" />
      <section className="empty-workspace-card">
        <div className="flex items-center gap-3">
          <div className="brand-seal"><IconNetwork size={21} stroke={1.45} /></div>
          <div>
            <div className="font-serif text-xl font-semibold">法则书房</div>
            <div className="text-[10px] tracking-[.18em] text-[var(--faint)]">LOCAL NOVEL STUDIO</div>
          </div>
        </div>

        {mode === "home" && (
          <div className="mt-12">
            <div className="eyebrow mb-3">干净工作区</div>
            <h1 className="max-w-2xl font-serif text-4xl font-semibold leading-tight">开始你的新世界</h1>
            <p className="mt-4 max-w-2xl text-[15px] leading-7 text-[var(--muted)]">
              当前还没有小说项目。你可以先创建故事主干，再逐步导入 GPT 设计好的世界观、人物、大纲和时间线。
            </p>
            <div className="mt-8 grid gap-3 md:grid-cols-3">
              <button className="empty-action-card" onClick={() => setMode("create")}>
                <IconPlus size={22} /><strong>创建新项目</strong><span>只填项目名称也能开始</span>
              </button>
              <button className="empty-action-card" onClick={() => setMode("import")}>
                <IconBookUpload size={22} /><strong>导入项目资料</strong><span>Markdown、JSON 或纯文本</span>
              </button>
              <button className="empty-action-card" onClick={() => setMode("restore")}>
                <IconRestore size={22} /><strong>恢复备份</strong><span>{backups.length} 份历史备份可用</span>
              </button>
            </div>
            <div className="mt-8 rounded-xl border border-[var(--line-soft)] bg-[var(--panel-2)] p-4 text-sm leading-6 text-[var(--muted)]">
              <IconShieldCheck className="mr-2 inline text-[var(--cyan)]" size={17} />
              正常启动不会自动创建示例人物、法则、组织、章节或时间线。AI 导入内容只进入待确认区。
            </div>
          </div>
        )}

        {mode === "create" && (
          <form className="mt-9 grid gap-5" onSubmit={createProject}>
            <button type="button" className="btn btn-ghost w-fit" onClick={() => setMode("home")}><IconChevronLeft size={16} />返回</button>
            <div><div className="eyebrow mb-2">首次使用 · 第 2 步 / 5</div><h1 className="font-serif text-3xl font-semibold">创建空白项目</h1><p className="mt-2 text-sm leading-6 text-[var(--muted)]">第 1 步欢迎已完成；这里创建项目并选择是否配置 AI。创建后会直接进入第 4 步“开始设计”，AI 也可以稍后配置。</p></div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="field md:col-span-2"><label>项目名称 *</label><input className="input" autoFocus required maxLength={120} value={project.name} onChange={(event) => setProject({ ...project, name: event.target.value })} placeholder="例如：潮汐尽头" /></div>
              <div className="field md:col-span-2"><label>一句话简介（可选）</label><textarea className="input" value={project.synopsis} onChange={(event) => setProject({ ...project, synopsis: event.target.value })} /></div>
              <div className="field"><label>题材（可选）</label><input className="input" value={project.genre} onChange={(event) => setProject({ ...project, genre: event.target.value })} placeholder="玄幻、悬疑、科幻…" /></div>
              <div className="field"><label>预计篇幅（字，可选）</label><input className="input" type="number" min={0} value={project.expectedLength} onChange={(event) => setProject({ ...project, expectedLength: event.target.value })} /></div>
              <div className="field"><label>默认语言</label><select className="input" value={project.language} onChange={(event) => setProject({ ...project, language: event.target.value })}><option value="zh-CN">简体中文</option><option value="zh-TW">繁体中文</option><option value="en">English</option></select></div>
              <div className="grid gap-2 pt-1 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" checked={project.aiEnabled} onChange={(event) => setProject({ ...project, aiEnabled: event.target.checked })} />启用 DeepSeek 辅助</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={project.externalDesignImport} onChange={(event) => setProject({ ...project, externalDesignImport: event.target.checked })} />准备从外部 GPT 导入设计资料</label>
              </div>
            </div>
            <div className="rounded-xl border border-[var(--line-soft)] bg-[var(--panel-2)] p-4">
              <div className="mb-2 text-xs font-semibold text-[var(--muted)]">第 5 步 · 推荐顺序（不强制）</div>
              <div className="flex flex-wrap gap-2">{["世界观", "人物", "能力", "组织", "历史", "大纲", "时间线", "开始写作"].map((item, index) => <span className="chip" key={item}>{index + 1}. {item}</span>)}</div>
            </div>
            <div className="flex justify-end"><button className="btn btn-primary" disabled={busy || !project.name.trim()}><IconPlus size={16} />{busy ? "正在创建…" : "创建空白项目"}</button></div>
          </form>
        )}

        {mode === "import" && (
          <form className="mt-9 grid gap-5" onSubmit={importMaterial}>
            <button type="button" className="btn btn-ghost w-fit" onClick={() => setMode("home")}><IconChevronLeft size={16} />返回</button>
            <div><div className="eyebrow mb-2">Design import</div><h1 className="font-serif text-3xl font-semibold">导入 GPT 设计资料</h1><p className="mt-2 text-sm text-[var(--muted)]">先创建空白项目；解析结果全部进入待确认区，不会直接改写正史。</p></div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="field md:col-span-2"><label>新项目名称 *</label><input className="input" required value={material.projectName} onChange={(event) => setMaterial({ ...material, projectName: event.target.value })} /></div>
              <div className="field"><label>资料类型</label><select className="input" value={material.type} onChange={(event) => setMaterial({ ...material, type: event.target.value })}>{[["world","世界观"],["character","人物设定"],["organization","组织设定"],["rule","法则设定"],["location","地点设定"],["timeline","时间线草稿"],["outline","故事大纲"],["foreshadowing","伏笔"],["notes","作者备注"]].map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></div>
              <div className="field"><label>上传文件</label><input className="input !pt-2" type="file" accept=".md,.markdown,.json,.txt,text/plain,application/json,text/markdown" onChange={(event) => readFile(event.target.files?.[0])} /></div>
              <div className="field md:col-span-2"><label>粘贴或预览内容</label><textarea className="input min-h-56 font-mono text-sm" required value={material.content} onChange={(event) => setMaterial({ ...material, content: event.target.value, sourceName: material.sourceName || "粘贴的 GPT 设计资料" })} placeholder="在这里粘贴 GPT 输出，或从上方选择文件…" /></div>
            </div>
            <div className="flex justify-end"><button className="btn btn-primary" disabled={busy || !material.projectName.trim() || !material.content.trim()}><IconBookUpload size={16} />{busy ? "正在解析…" : "创建项目并导入待确认区"}</button></div>
          </form>
        )}

        {mode === "restore" && (
          <div className="mt-9">
            <button type="button" className="btn btn-ghost w-fit" onClick={() => setMode("home")}><IconChevronLeft size={16} />返回</button>
            <div className="mt-5"><div className="eyebrow mb-2">Recovery</div><h1 className="font-serif text-3xl font-semibold">恢复历史备份</h1></div>
            <div className="mt-6 grid gap-3">
              {backups.length === 0 && <div className="rounded-xl border border-dashed border-[var(--line)] p-8 text-center text-[var(--muted)]">暂无数据库内登记的历史备份；清空前安全备份仍保存在本地 backups 目录。</div>}
              {backups.map((backup) => (
                <div key={backup.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--line-soft)] bg-[var(--panel-2)] p-4">
                  <div><div className="font-medium">{backup.file_name}</div><div className="mt-1 text-xs text-[var(--muted)]">{backup.backup_type} · {formatDate(backup.created_at)} · {Math.ceil(Number(backup.size || 0) / 1024)} KB</div></div>
                  <button className="btn" disabled={busy} onClick={async () => { setBusy(true); try { await apiAction("restoreBackup", { id: backup.id }); await onRefresh(); onToast("备份已恢复"); } catch (error) { onToast(error instanceof Error ? error.message : "恢复失败"); } finally { setBusy(false); } }}><IconRestore size={16} />恢复</button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
      {toast && <div className="toast" role="status" aria-live="polite">{toast}</div>}
    </main>
  );
}

export function Studio() {
  const [data, setData] = useState<BootstrapData | null>(null);
  const [view, setView] = useState<ViewKey>(() => {
    if (typeof window === "undefined") return "observatory";
    return (window.localStorage.getItem("law-study:view") as ViewKey) || "observatory";
  });
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [asideCollapsed, setAsideCollapsed] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [shortcutHelp, setShortcutHelp] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Row[]>([]);
  const [selectedRuleId, setSelectedRuleId] = useState("rule_sound");
  const [selectedCharacterId, setSelectedCharacterId] = useState("character_tang_jiuting");
  const [toast, setToast] = useState("");
  const [focusMode, setFocusMode] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window === "undefined") return "dark";
    return window.localStorage.getItem("law-study:theme") === "light" ? "light" : "dark";
  });
  const autoBackupChecked = useRef(false);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/bootstrap", { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "加载失败");
    setData(payload);
  }, []);

  useEffect(() => {
    refresh().catch((error) => setToast(error.message));
  }, [refresh]);

  useEffect(() => {
    if (!data?.project || autoBackupChecked.current) return;
    autoBackupChecked.current = true;
    const last = data.project.last_auto_backup_at ? new Date(data.project.last_auto_backup_at).getTime() : 0;
    if (Date.now() - last > 6 * 60 * 60 * 1000) {
      apiAction("autoBackup", { projectId: data.project.id }).then(() => setToast("已完成本次自动备份")).catch(() => setToast("自动备份失败，请在项目与备份页手动检查"));
    }
  }, [data]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((open) => !open);
      }
      if ((event.ctrlKey || event.metaKey) && event.key === "/") {
        event.preventDefault();
        setShortcutHelp((open) => !open);
      }
      if (event.key === "Escape") {
        setCommandOpen(false);
        setShortcutHelp(false);
        if (focusMode) setFocusMode(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [focusMode]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem("law-study:theme", theme);
  }, [theme]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      apiAction("search", { query: searchQuery }).then((result) => setSearchResults(result.results)).catch(() => setSearchResults([]));
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const navigate = (next: ViewKey) => {
    setView(next);
    window.localStorage.setItem("law-study:view", next);
    setCommandOpen(false);
    setMobileNavOpen(false);
  };

  const notify = (message: string) => setToast(message);

  if (!data) {
    return <div className="loading-screen"><div className="flex items-center gap-3"><div className="spinner" />正在展开法则卷宗…</div></div>;
  }

  if (!data.project) {
    return (
      <EmptyWorkspace
        backups={data.backups}
        onRefresh={refresh}
        onCreated={async () => {
          setView("dashboard");
          setAsideCollapsed(true);
          await refresh();
        }}
        onToast={notify}
        toast={toast}
      />
    );
  }

  const selectedRule = data.rules.find((rule) => rule.id === selectedRuleId) ?? data.rules[0];
  const selectedCharacter = data.characters.find((character) => character.id === selectedCharacterId) ?? data.characters[0];
  const openIssues = data.issues.filter((issue) => issue.status === "待处理");
  const pendingCount = data.pending.filter((item) => item.status === "待确认").length;
  const effectiveAsideCollapsed = asideCollapsed || !data.currentChapter;

  return (
    <div
      className={`app-shell ${navCollapsed ? "nav-collapsed" : ""} ${effectiveAsideCollapsed ? "aside-collapsed" : ""} ${focusMode ? "focus-mode" : ""} ${mobileNavOpen ? "mobile-nav-open" : ""}`}
      style={{ ["--nav-width" as string]: navCollapsed ? "74px" : "214px", ["--aside-width" as string]: effectiveAsideCollapsed ? "0px" : "324px" }}
    >
      <aside className="sidebar flex h-screen flex-col">
        <div className="flex h-16 items-center gap-3 border-b border-[var(--line-soft)] px-5">
          <div className="brand-seal"><IconNetwork size={19} stroke={1.45} /></div>
          <div className="nav-label min-w-0">
            <div className="font-serif text-[17px] font-semibold tracking-wide">法则书房</div>
            <div className="text-[10px] tracking-[.18em] text-[var(--faint)]">LAW STUDY</div>
          </div>
        </div>

        <div className="project-meta border-b border-[var(--line-soft)] px-5 py-4">
          <div className="mb-1 text-[10px] uppercase tracking-[.15em] text-[var(--faint)]">项目</div>
          <div className="flex items-center justify-between gap-2">
            <div className="truncate font-serif text-[16px]">《{data.project.name}》</div>
            <IconBulb size={16} className="text-[var(--gold)]" />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-[var(--muted)]">
            <span>{data.volumes[0]?.title || "未分卷"}</span><IconChevronDown size={13} />
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="主要导航">
          {navGroups.map((group) => (
            <div key={group.label} className="mb-3">
              <div className="nav-section-label mb-1 px-3 text-[10px] tracking-[.12em] text-[var(--faint)]">{group.label}</div>
              <div className="grid gap-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const badge = item.badge === "pending" ? pendingCount : item.badge === "issue" ? openIssues.length : 0;
                  return (
                    <button key={item.key} className={`nav-item ${view === item.key ? "active" : ""}`} onClick={() => navigate(item.key)} title={item.label}>
                      <Icon size={17} stroke={1.6} />
                      <span className="nav-label flex-1 text-left">{item.label}</span>
                      {badge > 0 && <span className="nav-label min-w-5 rounded-full bg-[var(--panel-3)] px-1.5 text-center text-[11px] text-[var(--cyan)]">{badge}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-[var(--line-soft)] p-2">
          <button className="nav-item" onClick={() => setNavCollapsed((value) => !value)}>
            {navCollapsed ? <IconChevronRight size={17} /> : <IconChevronLeft size={17} />}
            <span className="nav-label">收起侧栏</span>
          </button>
        </div>
      </aside>

      <section className="main-column">
        <header className="topbar flex items-center gap-4 px-5">
          <button className="btn btn-ghost icon-btn mobile-menu-button" onClick={() => setMobileNavOpen(true)} aria-label="打开导航"><IconMenu2 size={18} /></button>
          <button className="flex h-9 min-w-0 max-w-[460px] flex-1 items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 text-left text-[var(--muted)]" onClick={() => setCommandOpen(true)}>
            <IconSearch size={17} /><span className="truncate">搜索法则、人物、地点、章节…</span>
            <kbd className="ml-auto rounded border border-[var(--line)] px-1.5 py-0.5 text-[10px]">Ctrl K</kbd>
          </button>
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden items-center gap-2 text-xs text-[var(--muted)] lg:flex">
              <span className="h-2 w-2 rounded-full bg-[var(--success)]" />本地备份 · 已同步
            </div>
            <div className="flex rounded-full border border-[var(--line)] p-0.5">
              <button className={`grid h-7 w-8 place-items-center rounded-full ${theme === "light" ? "bg-[var(--panel-3)] text-[var(--gold)]" : "text-[var(--faint)]"}`} onClick={() => setTheme("light")} aria-label="浅色模式"><IconSun size={15} /></button>
              <button className={`grid h-7 w-8 place-items-center rounded-full ${theme === "dark" ? "bg-[var(--panel-3)] text-[var(--cyan)]" : "text-[var(--faint)]"}`} onClick={() => setTheme("dark")} aria-label="深色模式"><IconMoon size={15} /></button>
            </div>
            <button className="btn btn-ghost icon-btn" onClick={() => setAsideCollapsed((value) => !value)} aria-label="切换详情侧栏"><IconAdjustments size={18} /></button>
            <button className="btn btn-ghost icon-btn" onClick={() => setShortcutHelp(true)} aria-label="快捷键说明"><IconListDetails size={18} /></button>
          </div>
        </header>

        <main className="main-scroll">
          <div className={view === "chapters" ? "h-full" : "content-wrap"}>
            <PageRouter
              view={view}
              data={data}
              selectedRuleId={selectedRuleId}
              onSelectRule={setSelectedRuleId}
              selectedCharacterId={selectedCharacterId}
              onSelectCharacter={setSelectedCharacterId}
              onRefresh={refresh}
              onNavigate={navigate}
              onToast={notify}
              focusMode={focusMode}
              onFocusMode={setFocusMode}
            />
          </div>
        </main>
      </section>

      {!effectiveAsideCollapsed && (
        <aside className="inspector h-screen overflow-y-auto">
          <Inspector
            view={view}
            data={data}
            selectedRule={selectedRule}
            selectedCharacter={selectedCharacter}
            onNavigate={navigate}
          />
        </aside>
      )}

      {commandOpen && (
        <CommandPalette
          query={searchQuery}
          onQuery={setSearchQuery}
          results={searchResults}
          onClose={() => setCommandOpen(false)}
          onNavigate={navigate}
          onRefresh={refresh}
          onToast={notify}
        />
      )}
      {shortcutHelp && <div className="modal-backdrop"><div className="modal !max-w-[520px]"><div className="flex items-center justify-between border-b border-[var(--line)] p-5"><div><div className="eyebrow mb-1">Keyboard</div><h2 className="text-lg font-semibold">快捷键说明</h2></div><button className="btn btn-ghost icon-btn" onClick={() => setShortcutHelp(false)}><IconX size={18} /></button></div><div className="grid gap-3 p-5">{[["Ctrl / ⌘ + K", "打开全局搜索与命令面板"], ["Ctrl / ⌘ + /", "打开本说明"], ["Esc", "关闭弹窗、命令面板或专注模式"], ["章节页按钮", "保存、版本、关联、锁定等操作均可点击完成"]].map(([key, description]) => <div key={key} className="flex items-center justify-between gap-4 rounded-lg border border-[var(--line-soft)] p-3"><kbd className="rounded border border-[var(--line)] bg-[var(--panel-3)] px-2 py-1 text-xs">{key}</kbd><span className="text-sm text-[var(--muted)]">{description}</span></div>)}</div></div></div>}
      {mobileNavOpen && <button className="mobile-nav-backdrop" aria-label="关闭导航" onClick={() => setMobileNavOpen(false)} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

function PageHeader({ view, actions }: { view: ViewKey; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex items-start justify-between gap-5">
      <div>
        <div className="eyebrow mb-2">本地小说工作区</div>
        <h1 className="font-serif text-3xl font-semibold tracking-tight">{viewMeta[view].label}</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">{viewMeta[view].description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center justify-end gap-2">{actions}</div>}
    </div>
  );
}

function PageRouter(props: {
  view: ViewKey;
  data: BootstrapData;
  selectedRuleId: string;
  onSelectRule: (id: string) => void;
  selectedCharacterId: string;
  onSelectCharacter: (id: string) => void;
  onRefresh: () => Promise<void>;
  onNavigate: (view: ViewKey) => void;
  onToast: (message: string) => void;
  focusMode: boolean;
  onFocusMode: (value: boolean) => void;
}) {
  const { view, data } = props;
  if (!data.currentChapter && ["chapters", "context"].includes(view)) {
    return (
      <div>
        <PageHeader view={view} />
        <div className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--panel)] p-10 text-center">
          <IconFileText className="mx-auto text-[var(--cyan)]" size={32} />
          <h2 className="mt-4 font-serif text-2xl">这个项目还没有章节</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[var(--muted)]">
            你可以先建立世界、人物和法则，也可以现在创建第一份空白章节。系统不会填入示例正文。
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <button className="btn" onClick={() => props.onNavigate("world")}><IconLibrary size={16} />先建立世界书</button>
            <button className="btn" onClick={() => props.onNavigate("ruleGenerator")}><IconNetwork size={16} />打开法则生成器</button>
            <button className="btn btn-primary" onClick={async () => {
              await apiAction("newChapter", { projectId: data.project.id });
              await props.onRefresh();
              props.onNavigate("chapters");
              props.onToast("第一份空白章节已创建");
            }}><IconPlus size={16} />创建空白章节</button>
          </div>
        </div>
      </div>
    );
  }
  if (view === "observatory") return <Observatory {...props} />;
  if (view === "dashboard") return <Dashboard data={data} onNavigate={props.onNavigate} onRefresh={props.onRefresh} onToast={props.onToast} />;
  if (view === "chapters") return <ChapterEditor data={data} onRefresh={props.onRefresh} onToast={props.onToast} focusMode={props.focusMode} onFocusMode={props.onFocusMode} />;
  if (view === "timeline") return <TimelinePage data={data} onRefresh={props.onRefresh} onToast={props.onToast} />;
  if (view === "consistency") return <ConsistencyPage data={data} onRefresh={props.onRefresh} onToast={props.onToast} onNavigate={props.onNavigate} />;
  if (view === "context") return <ContextPage data={data} onToast={props.onToast} />;
  if (view === "pending") return <PendingPage data={data} onRefresh={props.onRefresh} onToast={props.onToast} />;
  if (view === "settings") return <SettingsPage data={data} onRefresh={props.onRefresh} onToast={props.onToast} />;
  if (view === "characters") return <CharacterPage data={data} selectedId={props.selectedCharacterId} onSelect={props.onSelectCharacter} onRefresh={props.onRefresh} onToast={props.onToast} />;
  if (view === "organizations") return <OrganizationCenter data={data} onRefresh={props.onRefresh} onToast={props.onToast} />;
  if (view === "worldSimulation") return <WorldSimulation data={data} onRefresh={props.onRefresh} onToast={props.onToast} />;
  if (view === "promptWorkbench") return <PromptWorkbench data={data} onRefresh={props.onRefresh} onToast={props.onToast} />;
  if (view === "presetLab") return <PresetLab data={data} onRefresh={props.onRefresh} onToast={props.onToast} />;
  if (view === "aiSettings") return <AISettings data={data} onRefresh={props.onRefresh} onToast={props.onToast} />;
  if (view === "ruleGenerator") return <GeneratorWorkbench type="rule" data={data} onRefresh={props.onRefresh} onToast={props.onToast} />;
  if (view === "characterGenerator") return <GeneratorWorkbench type="character" data={data} onRefresh={props.onRefresh} onToast={props.onToast} />;
  if (view === "organizationGenerator") return <GeneratorWorkbench type="organization" data={data} onRefresh={props.onRefresh} onToast={props.onToast} />;
  if (view === "externalEditor") return <ExternalEditor data={data} onRefresh={props.onRefresh} onToast={props.onToast} />;

  const entityKey = view === "world" ? "world"
    : view === "foreshadowing" ? "foreshadowing"
      : view === "plotlines" ? "plotlines"
        : view === "locations" ? "locations" : "items";
  const rows = view === "world" ? data.world
    : view === "foreshadowing" ? data.foreshadowing
      : view === "plotlines" ? data.plotlines
        : view === "locations" ? data.locations : data.items;
  return <EntityPage view={view} entityKey={entityKey} rows={rows} data={data} onRefresh={props.onRefresh} onToast={props.onToast} onNavigate={props.onNavigate} />;
}

function LawNode({ data, selected }: NodeProps<Node<{ label: string; brief: string; tone?: string }>>) {
  return (
    <div className={`law-flow-node ${selected ? "selected" : ""} ${data.tone === "active" ? "active" : ""}`}>
      <Handle type="target" position={Position.Left} />
      <div className="law-flow-icon"><IconNetwork size={17} stroke={1.45} /></div>
      <div className="min-w-0">
        <div className="law-flow-title">{data.label}</div>
        <div className="law-flow-brief">{data.brief || "定义尚未展开"}</div>
      </div>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

const nodeTypes = { law: LawNode };

function Observatory(props: {
  data: BootstrapData;
  selectedRuleId: string;
  onSelectRule: (id: string) => void;
  onRefresh: () => Promise<void>;
  onNavigate: (view: ViewKey) => void;
  onToast: (message: string) => void;
}) {
  const { data, selectedRuleId, onSelectRule, onRefresh, onNavigate, onToast } = props;
  const [characterFilter, setCharacterFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const [relationFilter, setRelationFilter] = useState("");
  const [showHidden, setShowHidden] = useState(false);
  const [relationModal, setRelationModal] = useState<Row | null>(null);
  const [derivation, setDerivation] = useState({ baseRuleId: "rule_color", targetRuleId: "rule_cognition", characterId: "character_leng_yiyi" });
  const [derivationResult, setDerivationResult] = useState<Row | null>(null);
  const selectedChapter = data.currentChapter ?? data.chapters[0];
  const chapterCharacters = data.characters.filter((character) =>
    !characterFilter || character.id === characterFilter || character.id === selectedChapter?.pov_character_id
  );

  const characterRuleIds = useMemo(() => {
    if (!characterFilter) return new Set(data.rules.map((rule) => rule.id));
    const direct = new Set(data.abilities.filter((ability) => ability.character_id === characterFilter).map((ability) => ability.rule_node_id));
    for (const relation of data.ruleRelations) {
      if (direct.has(relation.from_rule_id)) direct.add(relation.to_rule_id);
      if (direct.has(relation.to_rule_id)) direct.add(relation.from_rule_id);
    }
    return direct;
  }, [characterFilter, data.abilities, data.ruleRelations, data.rules]);

  const filteredRules = useMemo(() => data.rules.filter((rule) =>
    characterRuleIds.has(rule.id) &&
    (!categoryFilter || rule.category === categoryFilter) &&
    (!levelFilter || Number(rule.level) === Number(levelFilter)) &&
    (showHidden || rule.is_public || rule.id === selectedRuleId)
  ), [data.rules, characterRuleIds, categoryFilter, levelFilter, showHidden, selectedRuleId]);

  const visibleRuleIds = useMemo(() => new Set(filteredRules.map((rule) => rule.id)), [filteredRules]);

  const nodes: Node[] = useMemo(() => filteredRules.map((rule) => ({
    id: rule.id,
    type: "law",
    position: { x: Number(rule.x || 80), y: Number(rule.y || 80) },
    data: {
      label: rule.name,
      brief: textPreview(rule.surface_ability, 22),
      tone: rule.id === selectedRuleId ? "active" : ""
    },
    selected: rule.id === selectedRuleId
  })), [filteredRules, selectedRuleId]);

  const edges: Edge[] = useMemo(() => data.ruleRelations.filter((relation) =>
    visibleRuleIds.has(relation.from_rule_id) &&
    visibleRuleIds.has(relation.to_rule_id) &&
    (!relationFilter || relation.relation_type === relationFilter) &&
    (showHidden || !relation.is_hidden)
  ).map((relation) => ({
    id: relation.id,
    source: relation.from_rule_id,
    target: relation.to_rule_id,
    label: relation.relation_type,
    animated: relation.relation_type === "联动",
    style: { stroke: relation.relation_type === "联动" ? "#63c8c2" : relation.is_hidden ? "#b69c62" : "#627f8c", strokeWidth: relation.relation_type === "联动" ? 2 : 1.25, strokeDasharray: relation.is_hidden ? "6 5" : undefined },
    labelStyle: { fill: relation.relation_type === "联动" ? "#80d5cf" : "#94a8b0", fontSize: 11 },
    labelBgStyle: { fill: "#0a151d", fillOpacity: .92 }
  })), [data.ruleRelations, relationFilter, showHidden, visibleRuleIds]);

  const onDragStop = async (_: unknown, node: Node) => {
    try {
      await fetch("/api/entities/rules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: node.id, x: Math.round(node.position.x), y: Math.round(node.position.y) })
      });
      await onRefresh();
    } catch {
      onToast("节点位置暂未保存");
    }
  };

  const autoLayout = async () => {
    const updates = filteredRules.map((rule, index) => {
      const level = Math.max(1, Number(rule.level || 1));
      const peers = filteredRules.filter((item) => Number(item.level || 1) === level);
      const peerIndex = peers.findIndex((item) => item.id === rule.id);
      return {
        id: rule.id,
        x: 90 + (level - 1) * 260,
        y: 70 + peerIndex * 125 + (index % 2) * 8
      };
    });
    await Promise.all(updates.map((position) => fetch("/api/entities/rules", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(position)
    })));
    await onRefresh();
    onToast(`已自动排列 ${updates.length} 个节点`);
  };

  const generateDerivation = async () => {
    try {
      const result = await apiAction("deriveAbility", { projectId: data.project.id, ...derivation });
      setDerivationResult(result);
      onToast("候选推导已生成，确认后才会进入正史");
    } catch (error) {
      onToast(error instanceof Error ? error.message : "无法生成推导");
    }
  };

  return (
    <>
      <div className="mb-3 flex items-start justify-between gap-5">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight">法则观测台</h1>
          <p className="mt-1.5 text-sm text-[var(--muted)]">《{data.project.name}》· 当前写作：{selectedChapter?.title || "尚未创建章节"}</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
            <label className="sr-only" htmlFor="character-rule-filter">角色可接触法则筛选</label>
            <select id="character-rule-filter" className="input !min-h-9 !w-auto" value={characterFilter} onChange={(event) => setCharacterFilter(event.target.value)}>
              <option value="">显示全部法则</option>
              {data.characters.map((character) => <option key={character.id} value={character.id}>{character.name}可接触法则</option>)}
            </select>
            <select className="input !min-h-9 !w-auto" aria-label="法则类型筛选" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
              <option value="">全部类型</option>
              {[...new Set(data.rules.map((rule) => rule.category || "基础法则"))].map((category) => <option key={category}>{category}</option>)}
            </select>
            <select className="input !min-h-9 !w-auto" aria-label="法则层级筛选" value={levelFilter} onChange={(event) => setLevelFilter(event.target.value)}>
              <option value="">全部层级</option>
              {[...new Set(data.rules.map((rule) => Number(rule.level || 1)))].sort().map((level) => <option key={level} value={level}>第 {level} 层</option>)}
            </select>
            <select className="input !min-h-9 !w-auto" aria-label="关系类型筛选" value={relationFilter} onChange={(event) => setRelationFilter(event.target.value)}>
              <option value="">全部关系</option>
              {["相生", "相克", "同源", "上位", "下位", "组合", "联动", "未确认"].map((type) => <option key={type}>{type}</option>)}
            </select>
            <label className="flex min-h-9 items-center gap-2 rounded-lg border border-[var(--line)] px-3 text-xs text-[var(--muted)]">
              <input type="checkbox" checked={showHidden} onChange={(event) => setShowHidden(event.target.checked)} />显示未公开真相
            </label>
            <button className="btn" onClick={autoLayout}><IconRefresh size={16} />自动布局</button>
            <button className="btn" onClick={() => onNavigate("world")}><IconBook2 size={16} />打开世界书</button>
        </div>
      </div>

      <div className="graph-shell">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodeClick={(_, node) => onSelectRule(node.id)}
          onNodeDragStop={onDragStop}
          onEdgeClick={(_, edge) => setRelationModal(data.ruleRelations.find((relation) => relation.id === edge.id) || null)}
          fitView
          minZoom={0.45}
          maxZoom={1.8}
          colorMode="dark"
          proOptions={{ hideAttribution: true }}
          aria-label="可拖动缩放的法则关系图"
        >
          <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="#27404b" />
          <Controls position="bottom-left" showInteractive={false} />
        </ReactFlow>
        <div className="graph-legend" aria-label="关系图例">
          <span><i className="solid" />已确认</span>
          <span><i className="accent" />当前链路</span>
          <span><i className="dashed" />隐藏／未确认</span>
        </div>
      </div>

      <section className="card mt-4 p-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="eyebrow mb-1">能力推导器</div>
            <h2 className="text-lg font-semibold">沿法则链生成候选使用方式</h2>
            <p className="mt-1 text-xs text-[var(--muted)]">候选会显示路径、理解要求、限制、代价与平衡风险；只有确认后才保存为已确认能力。</p>
          </div>
          <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-4">
            <select className="input" aria-label="基础法则" value={derivation.baseRuleId} onChange={(event) => setDerivation({ ...derivation, baseRuleId: event.target.value })}>
              {data.rules.map((rule) => <option key={rule.id} value={rule.id}>起点：{rule.name}</option>)}
            </select>
            <select className="input" aria-label="目标法则" value={derivation.targetRuleId} onChange={(event) => setDerivation({ ...derivation, targetRuleId: event.target.value })}>
              {data.rules.map((rule) => <option key={rule.id} value={rule.id}>目标：{rule.name}</option>)}
            </select>
            <select className="input" aria-label="使用角色" value={derivation.characterId} onChange={(event) => setDerivation({ ...derivation, characterId: event.target.value })}>
              <option value="">未指定角色</option>{data.characters.map((character) => <option key={character.id} value={character.id}>{character.name}</option>)}
            </select>
            <button className="btn btn-primary" onClick={generateDerivation}><IconSparkles size={16} />生成候选推导</button>
          </div>
        </div>
        {derivationResult?.candidate && <div className="mt-4 grid gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4 lg:grid-cols-3">
          <div className="lg:col-span-3"><div className="text-sm font-semibold">{derivationResult.candidate.name}</div><div className="mt-1 text-xs text-[var(--cyan)]">{derivationResult.path.map((rule: Row) => rule.name).join(" → ")}</div></div>
          <FactBlock label="需要理解" value={derivationResult.candidate.required_understanding} />
          <FactBlock label="可实现效果" value={derivationResult.candidate.effect} />
          <FactBlock label="限制与代价" value={`${derivationResult.candidate.limitations}\n代价：${derivationResult.candidate.cost}`} tone="gold" />
          <div className="lg:col-span-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line-soft)] pt-3 text-xs">
            <span>正史检查：{derivationResult.candidate.canon_verdict} · 战力风险：{derivationResult.candidate.balance_risk}</span>
            <div className="flex gap-2"><button className="btn" onClick={() => setDerivationResult(null)}>放弃候选</button><button className="btn btn-primary" onClick={async () => { await apiAction("confirmDerivation", { id: derivationResult.candidate.id }); await onRefresh(); setDerivationResult(null); onToast("推导已确认保存"); }}><IconCheck size={16} />确认保存</button></div>
          </div>
        </div>}
      </section>

      <section className="readiness-panel mt-4">
        <div className="flex items-center justify-between border-b border-[var(--line-soft)] px-4 py-3">
          <div>
            <div className="text-sm font-semibold">本章写作就绪</div>
            <div className="mt-1 text-xs text-[var(--faint)]">当前写作：{selectedChapter?.title}</div>
          </div>
          <span className="chip cyan"><IconCircleCheck size={13} />基础设定已齐</span>
        </div>
        <div className="readiness-grid">
          <FactBlock label="本章目标" value={selectedChapter?.plot_goal} />
          <FactBlock label="POV" value={data.characters.find((character) => character.id === selectedChapter?.pov_character_id)?.name || "未指定"} />
          <FactBlock label="时间／地点" value={`${selectedChapter?.story_time || "未定"} / ${data.locations.find((location) => location.id === selectedChapter?.location_id)?.name || "地点未定"}`} />
          <FactBlock label="必须发生" value={selectedChapter?.must_happen} tone="cyan" />
          <FactBlock label="禁止揭露" value={selectedChapter?.forbidden_reveal} tone="gold" />
        </div>
        <div className="grid grid-cols-2 gap-3 border-t border-[var(--line-soft)] p-4">
          <button className="btn btn-primary" onClick={() => onNavigate("context")}><IconSparkles size={17} />生成本章上下文包</button>
          <button className="btn" onClick={() => onNavigate("chapters")}><IconEdit size={17} />继续写作</button>
        </div>
      </section>

      <section className="mt-5">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-semibold">问题与待办 <span className="ml-1 text-sm text-[var(--faint)]">{data.issues.length + data.pending.filter((item) => item.status === "待确认").length}</span></h2>
          <button className="btn btn-ghost" onClick={() => onNavigate("consistency")}>查看全部<IconArrowRight size={15} /></button>
        </div>
        <div className="quiet-table">
          {data.issues.filter((issue) => issue.status === "待处理").slice(0, 2).map((issue) => (
            <button key={issue.id} className="quiet-row" onClick={() => onNavigate("consistency")}>
              <span className={`severity-dot ${issue.severity}`} />
              <span className="w-28 text-left text-xs text-[var(--warning)]">{issue.issue_type}</span>
              <span className="min-w-0 flex-1 truncate text-left">{issue.title}</span>
              <span className="text-xs text-[var(--faint)]">{issue.severity}</span>
            </button>
          ))}
          {data.pending.filter((item) => item.status === "待确认").slice(0, 4).map((item) => (
            <button key={item.id} className="quiet-row" onClick={() => onNavigate("pending")}>
              <span className="h-2 w-2 rounded-full bg-[var(--blue)]" />
              <span className="w-28 text-left text-xs text-[var(--blue)]">待提取</span>
              <span className="min-w-0 flex-1 truncate text-left">{item.title}：{item.content}</span>
              <span className="text-xs text-[var(--faint)]">{item.extraction_type}</span>
            </button>
          ))}
          {!data.issues.length && !data.pending.length && <div className="px-3 py-7 text-center text-[var(--muted)]">当前没有待处理问题。</div>}
        </div>
      </section>

      <div className="mt-5 text-xs text-[var(--faint)]">
        当前显示 {filteredRules.length} / {data.rules.length} 个节点 · 角色筛选：{chapterCharacters.map((character) => character.name).join("、")} · 拖动节点会保存位置 · 点击关系线可编辑
      </div>
      {relationModal && <RelationModal relation={relationModal} onClose={() => setRelationModal(null)} onSaved={async () => { setRelationModal(null); await onRefresh(); onToast("法则关系已更新"); }} />}
    </>
  );
}

function RelationModal({ relation, onClose, onSaved }: { relation: Row; onClose: () => void; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState({ relationType: String(relation.relation_type || "联动"), description: String(relation.description || ""), isHidden: Boolean(relation.is_hidden) });
  return <div className="modal-backdrop"><form className="modal !max-w-[560px]" onSubmit={async (event) => { event.preventDefault(); await apiAction("updateRuleRelation", { id: relation.id, ...form }); await onSaved(); }}>
    <div className="flex items-center justify-between border-b border-[var(--line)] p-5"><div><div className="eyebrow mb-1">关系说明</div><h2 className="text-lg font-semibold">编辑法则关系</h2></div><button type="button" className="btn btn-ghost icon-btn" onClick={onClose}><IconX size={18} /></button></div>
    <div className="grid gap-4 p-5">
      <div className="field"><label>关系类型</label><select className="input" value={form.relationType} onChange={(event) => setForm({ ...form, relationType: event.target.value })}>{["相生", "相克", "同源", "上位", "下位", "组合", "联动", "未确认"].map((type) => <option key={type}>{type}</option>)}</select></div>
      <div className="field"><label>关系说明</label><textarea className="input" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></div>
      <label className="flex items-center gap-2"><input type="checkbox" checked={form.isHidden} onChange={(event) => setForm({ ...form, isHidden: event.target.checked })} />这是未公开真相</label>
    </div>
    <div className="flex justify-end gap-2 border-t border-[var(--line)] p-5"><button type="button" className="btn" onClick={onClose}>取消</button><button className="btn btn-primary">保存关系</button></div>
  </form></div>;
}

function FactBlock({ label, value, tone }: { label: string; value?: unknown; tone?: "cyan" | "gold" }) {
  return (
    <div className="min-w-0 px-4 py-4">
      <div className="mb-2 text-[11px] tracking-wide text-[var(--faint)]">{label}</div>
      <div className={`line-clamp-2 text-sm leading-6 ${tone === "cyan" ? "text-[var(--cyan)]" : tone === "gold" ? "text-[var(--gold)]" : ""}`}>{String(value || "尚未设置")}</div>
    </div>
  );
}

function Dashboard({ data, onNavigate, onRefresh, onToast }: { data: BootstrapData; onNavigate: (view: ViewKey) => void; onRefresh: () => Promise<void>; onToast: (message: string) => void }) {
  const metrics = [
    { label: "总字数", value: data.dashboard.words.toLocaleString("zh-CN"), target: "chapters" as ViewKey, hint: `${data.dashboard.chapters} 个章节` },
    { label: "人物档案", value: data.dashboard.characters, target: "characters" as ViewKey, hint: "含动态状态" },
    { label: "正史设定", value: data.dashboard.worldEntries, target: "world" as ViewKey, hint: "世界书条目" },
    { label: "未回收伏笔", value: data.dashboard.openForeshadowing, target: "foreshadowing" as ViewKey, hint: "持续追踪" },
    { label: "待确认提取", value: data.dashboard.pending, target: "pending" as ViewKey, hint: "人工确认后入库" },
    { label: "时间线冲突", value: data.dashboard.timelineConflicts, target: "consistency" as ViewKey, hint: "需处理" }
  ];
  return (
    <>
      <PageHeader view="dashboard" actions={data.currentChapter ? <button className="btn btn-primary" onClick={() => onNavigate("chapters")}><IconEdit size={16} />继续写作</button> : <button className="btn btn-primary" onClick={async () => { await apiAction("newChapter", { projectId: data.project.id }); await onRefresh(); onNavigate("chapters"); onToast("第一份空白章节已创建"); }}><IconPlus size={16} />创建第一章</button>} />
      <IdeaHub projectId={data.project.id} data={data} onRefresh={onRefresh} onNavigate={(next) => onNavigate(next as ViewKey)} onToast={onToast} />
      <section className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--line-soft)] bg-[var(--line-soft)] lg:grid-cols-3">
        {metrics.map((metric) => (
          <button key={metric.label} className="bg-[var(--panel)] p-5 text-left transition-colors hover:bg-[var(--panel-2)]" onClick={() => onNavigate(metric.target)}>
            <div className="text-xs text-[var(--muted)]">{metric.label}</div>
            <div className="metric-value mt-2 text-3xl">{metric.value}</div>
            <div className="mt-2 text-xs text-[var(--faint)]">{metric.hint}</div>
          </button>
        ))}
      </section>
      <div className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
        {data.currentChapter ? <section className="card p-5">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <div className="eyebrow mb-2">继续写作</div>
              <h2 className="font-serif text-2xl">{data.currentChapter.title}</h2>
              <p className="mt-2 max-w-2xl leading-7 text-[var(--muted)]">{data.currentChapter.plot_goal}</p>
            </div>
            <span className="chip cyan">{data.currentChapter.status}</span>
          </div>
          <div className="mb-5 grid gap-px overflow-hidden rounded-lg bg-[var(--line-soft)] sm:grid-cols-3">
            <FactBlock label="当前视角" value={data.characters.find((item) => item.id === data.currentChapter.pov_character_id)?.name} />
            <FactBlock label="故事时间" value={data.currentChapter.story_time} />
            <FactBlock label="字数" value={`${data.currentChapter.word_count} 字`} />
          </div>
          <button className="btn btn-primary" onClick={() => onNavigate("chapters")}>进入写作台<IconArrowRight size={16} /></button>
        </section> : <section className="card p-5">
          <div className="eyebrow mb-2">开始写作</div>
          <h2 className="font-serif text-2xl">还没有章节</h2>
          <p className="mt-2 leading-7 text-[var(--muted)]">你可以继续在创意中枢构建世界，也可以创建第一份完全空白的章节。</p>
          <button className="btn btn-primary mt-5" onClick={async () => { await apiAction("newChapter", { projectId: data.project.id }); await onRefresh(); onNavigate("chapters"); onToast("第一份空白章节已创建"); }}><IconPlus size={16} />创建空白章节</button>
        </section>}
        <section className="card p-5">
          <div className="mb-4 flex items-center justify-between"><h2 className="text-base font-semibold">当前剧情脉搏</h2><IconGitBranch size={18} className="text-[var(--cyan)]" /></div>
          {data.dashboard.plotlines.map((plotline: Row) => (
            <button key={plotline.id} className="mb-3 w-full border-b border-[var(--line-soft)] pb-3 text-left last:border-0" onClick={() => onNavigate("plotlines")}>
              <div className="flex items-center justify-between"><span>{plotline.name}</span><span className="chip gold">{plotline.stage}</span></div>
              <div className="mt-2 line-clamp-2 text-xs leading-5 text-[var(--muted)]">{plotline.goal}</div>
            </button>
          ))}
        </section>
      </div>
      <section className="mt-5">
        <h2 className="mb-3 text-base font-semibold">最近编辑</h2>
        <div className="quiet-table">
          {data.dashboard.recent.map((item: Row) => (
            <div key={`${item.type}-${item.id}`} className="quiet-row">
              <IconFileText size={16} className="text-[var(--faint)]" />
              <span className="min-w-0 flex-1 truncate">{item.name}</span>
              <span className="text-xs text-[var(--faint)]">{formatDate(item.updated_at)}</span>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function EntityPage({ view, entityKey, rows, data, onRefresh, onToast, onNavigate }: {
  view: ViewKey;
  entityKey: string;
  rows: Row[];
  data: BootstrapData;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
  onNavigate: (view: ViewKey) => void;
}) {
  const definition = entityDefinitions[entityKey];
  const [selectedId, setSelectedId] = useState(rows[0]?.id || "");
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState<{ row?: Row } | null>(null);
  const [showTrash, setShowTrash] = useState(false);
  const [trashRows, setTrashRows] = useState<Row[]>([]);
  const selected = rows.find((row) => row.id === selectedId) ?? rows[0];
  const filtered = rows.filter((row) =>
    `${row[definition.titleField] || ""} ${row[definition.subtitleField || definition.titleField] || ""}`.toLowerCase().includes(query.toLowerCase())
  );
  const references = selected ? data.chapterReferences.filter((reference) => reference.entity_type === entityKey && reference.entity_id === selected.id) : [];
  const versions = selected ? data.entityVersions.filter((version) => version.entity_type === entityKey && version.entity_id === selected.id) : [];

  const remove = async (id: string) => {
    if (!window.confirm("该记录会进入回收站，相关链接与正文引用也会同步废弃；之后仍可恢复。确认移入回收站？")) return;
    const response = await fetch(`/api/entities/${entityKey}?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!response.ok) return onToast("删除失败");
    await onRefresh();
    setSelectedId("");
    onToast("记录已移入回收站，可随时恢复");
  };

  const openTrash = async () => {
    const response = await fetch(`/api/entities/${entityKey}?deleted=1`, { cache: "no-store" });
    const all = await response.json();
    setTrashRows((all as Row[]).filter((row) => row.deleted_at));
    setShowTrash(true);
  };

  return (
    <>
      <PageHeader view={view} actions={<><button className="btn" onClick={openTrash}><IconTrash size={16} />回收站</button><button className="btn btn-primary" onClick={() => setModal({})}><IconPlus size={16} />新建{definition.singular}</button></>} />
      <div className="split-workspace">
        <section className="card list-panel flex min-h-0 flex-col">
          <div className="border-b border-[var(--line-soft)] p-3">
            <div className="relative">
              <IconSearch size={16} className="pointer-events-none absolute left-3 top-3 text-[var(--faint)]" />
              <input className="input !pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`搜索${definition.label}…`} />
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {filtered.map((row) => (
              <button key={row.id} className={`list-row w-full text-left ${selected?.id === row.id ? "active" : ""}`} onClick={() => setSelectedId(row.id)}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{row[definition.titleField]}</div>
                    <div className="mt-1 line-clamp-2 text-xs leading-5 text-[var(--muted)]">{textPreview(row[definition.subtitleField || definition.titleField], 70)}</div>
                  </div>
                  {row.status && <span className={`chip ${row.status === "正史" || row.status === "已回收" ? "cyan" : ""}`}>{row.status}</span>}
                </div>
              </button>
            ))}
            {!filtered.length && <EmptyState title="没有匹配记录" description="尝试更换搜索词，或创建第一条记录。" />}
          </div>
        </section>
        <section className="card detail-panel overflow-hidden">
          {selected ? (
            <>
              <div className="flex items-start justify-between gap-4 border-b border-[var(--line-soft)] p-5">
                <div>
                  <div className="eyebrow mb-2">{definition.singular}</div>
                  <h2 className="font-serif text-2xl">{selected[definition.titleField]}</h2>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {selected.type && <span className="chip">{selected.type}</span>}
                    {selected.visibility && <span className="chip gold">{selected.visibility}</span>}
                    {selected.fact_kind && <span className="chip">{selected.fact_kind}</span>}
                    {selected.is_locked ? <span className="chip cyan"><IconShieldCheck size={12} />正史锁定</span> : null}
                    {selected.status && <span className="chip cyan">{selected.status}</span>}
                  </div>
                </div>
                <div className="flex gap-1">
                  <button className="btn icon-btn" onClick={() => setModal({ row: selected })} aria-label="编辑"><IconEdit size={16} /></button>
                  <button className="btn btn-danger icon-btn" onClick={() => remove(selected.id)} aria-label="删除"><IconTrash size={16} /></button>
                </div>
              </div>
              <div className="detail-grid p-5">
                {definition.fields.filter((field) => !["name", "title"].includes(field.key)).map((field) => (
                  <div key={field.key} className={field.type === "textarea" ? "wide" : ""}>
                    <div className="mb-1.5 text-xs font-semibold text-[var(--muted)]">{field.label}</div>
                    <div className="whitespace-pre-wrap leading-7">{field.type === "boolean" ? (selected[field.key] ? "是" : "否") : selected[field.key] || "—"}</div>
                  </div>
                ))}
              </div>
              {entityKey === "world" && <div className="grid gap-4 border-t border-[var(--line-soft)] p-5 lg:grid-cols-2">
                <div>
                  <div className="mb-2 flex items-center justify-between"><h3 className="font-semibold">正文引用 {references.length}</h3><span className="text-xs text-[var(--faint)]">双向关联</span></div>
                  <div className="quiet-table">
                    {references.map((reference) => <div key={reference.id} className="quiet-row !items-start"><IconBook2 size={16} className="mt-1 text-[var(--cyan)]" /><div><div className="text-xs text-[var(--faint)]">{data.chapters.find((chapter) => chapter.id === reference.chapter_id)?.title}</div><div className="mt-1 leading-6">{reference.snippet}</div></div></div>)}
                    {!references.length && <div className="p-4 text-sm text-[var(--muted)]">尚未被正文引用。</div>}
                  </div>
                </div>
                <div>
                  <div className="mb-2 flex items-center justify-between"><h3 className="font-semibold">版本历史 {versions.length}</h3><span className="text-xs text-[var(--faint)]">每次修改前自动保存</span></div>
                  <div className="quiet-table">
                    {versions.slice(0, 5).map((version) => <div key={version.id} className="quiet-row"><IconHistory size={16} className="text-[var(--gold)]" /><div className="min-w-0 flex-1"><div>版本 {version.version_number}</div><div className="truncate text-xs text-[var(--faint)]">{version.change_note} · {formatDate(version.created_at)}</div></div></div>)}
                    {!versions.length && <div className="p-4 text-sm text-[var(--muted)]">首次修改后会出现版本。</div>}
                  </div>
                </div>
              </div>}
            </>
          ) : <div className="grid min-h-[420px] place-items-center p-8 text-center">
            <div>
              <IconBulb className="mx-auto text-[var(--cyan)]" size={30} />
              <h2 className="mt-4 font-serif text-2xl">{entityKey === "world" ? "这个世界还没有被定义。" : entityKey === "foreshadowing" ? "还没有伏笔或作者秘密。" : entityKey === "plotlines" ? "还没有剧情规划。" : entityKey === "locations" ? "还没有地点。" : "还没有物品。"}</h2>
              <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-[var(--muted)]">可以手动创建，也可以从一句零散想法开始；AI 结果仍需你确认后才会写入。</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button className="btn btn-primary" onClick={() => setModal({})}><IconPlus size={16} />手动新建</button>
                <button className="btn" onClick={() => onNavigate("dashboard")}><IconSparkles size={16} />回到创意中枢</button>
                <button className="btn" onClick={() => onNavigate("externalEditor")}><IconBookUpload size={16} />导入资料</button>
              </div>
            </div>
          </div>}
        </section>
      </div>
      {modal && <EntityModal entityKey={entityKey} definition={definition} row={modal.row} onClose={() => setModal(null)} onSaved={async () => { setModal(null); await onRefresh(); onToast(modal.row ? "修改已保存" : "记录已创建"); }} />}
      {showTrash && <div className="modal-backdrop"><div className="modal !max-w-[680px]">
        <div className="sticky top-0 flex items-center justify-between border-b border-[var(--line)] bg-[var(--panel)] p-5"><div><div className="eyebrow mb-1">软删除</div><h2 className="text-lg font-semibold">{definition.label}回收站</h2></div><button className="btn btn-ghost icon-btn" onClick={() => setShowTrash(false)}><IconX size={18} /></button></div>
        <div className="p-5">
          <div className="quiet-table">{trashRows.map((row) => <div key={row.id} className="quiet-row"><IconTrash size={16} className="text-[var(--faint)]" /><div className="min-w-0 flex-1"><div>{row[definition.titleField]}</div><div className="text-xs text-[var(--faint)]">删除于 {formatDate(row.deleted_at)}</div></div><button className="btn" onClick={async () => { await apiAction("restoreEntity", { entity: entityKey, id: row.id }); await onRefresh(); setTrashRows((current) => current.filter((item) => item.id !== row.id)); onToast("记录已恢复"); }}><IconRestore size={16} />恢复</button></div>)}</div>
          {!trashRows.length && <EmptyState title="回收站为空" description="软删除的记录会保留在这里。" />}
        </div>
      </div></div>}
    </>
  );
}

function EntityModal({ entityKey, definition, row, onClose, onSaved }: {
  entityKey: string;
  definition: EntityDefinition;
  row?: Row;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [form, setForm] = useState<Row>(() => Object.fromEntries(definition.fields.map((field) => [field.key, row?.[field.key] ?? (field.type === "boolean" ? false : "")])));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [impact, setImpact] = useState<Row | null>(null);
  const update = (key: string, value: unknown) => setForm((current) => ({ ...current, [key]: value }));
  const submit = async (acknowledgeImpact = false) => {
    setSaving(true);
    setError("");
    const response = await fetch(`/api/entities/${entityKey}`, {
      method: row ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...(row ? { id: row.id } : {}), ...form, acknowledgeImpact, changeNote: acknowledgeImpact ? "确认正史影响后修改" : "界面编辑" })
    });
    const payload = await response.json();
    setSaving(false);
    if (!response.ok) {
      setError(payload.error || "保存失败");
      if (response.status === 409 && payload.impact) setImpact(payload.impact);
      return;
    }
    await onSaved();
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    await submit(false);
  };
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form className="modal" onSubmit={save}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--line)] bg-[var(--panel)] px-5 py-4">
          <div><div className="eyebrow mb-1">{row ? "编辑记录" : "创建记录"}</div><h2 className="text-lg font-semibold">{definition.singular}</h2></div>
          <button type="button" className="btn btn-ghost icon-btn" onClick={onClose} aria-label="关闭"><IconX size={18} /></button>
        </div>
        <div className="detail-grid p-5">
          {definition.fields.map((field) => <FormField key={field.key} field={field} value={form[field.key]} onChange={(value) => update(field.key, value)} />)}
        </div>
        {error && <div className="mx-5 mb-4 rounded-lg border border-[color-mix(in_srgb,var(--danger)_55%,var(--line))] bg-[color-mix(in_srgb,var(--danger)_10%,var(--panel))] p-4 text-sm">
          <div className="font-semibold text-[var(--danger)]">{error}</div>
          {impact && <div className="mt-2 text-[var(--muted)]">预计影响 {impact.chapterCount || 0} 个章节引用、{impact.linkedEntityCount || 0} 条人物/能力/时间线关联。系统会先保存旧版本。</div>}
        </div>}
        <div className="sticky bottom-0 flex justify-end gap-2 border-t border-[var(--line)] bg-[var(--panel)] px-5 py-4">
          <button type="button" className="btn" onClick={onClose}>取消</button>
          {impact ? <button type="button" className="btn btn-primary" disabled={saving} onClick={() => submit(true)}>{saving ? "保存中…" : "确认影响并保存"}</button> : <button className="btn btn-primary" disabled={saving}>{saving ? "保存中…" : "保存"}</button>}
        </div>
      </form>
    </div>
  );
}

function FormField({ field, value, onChange }: { field: FieldDefinition; value: unknown; onChange: (value: unknown) => void }) {
  if (field.type === "boolean") {
    return (
      <label className="wide flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-[var(--line-soft)] px-3">
        <input type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} />
        <span>{field.label}</span>
      </label>
    );
  }
  const className = field.type === "textarea" ? "field wide" : "field";
  return (
    <div className={className}>
      <label htmlFor={`field-${field.key}`}>{field.label}{field.required ? " *" : ""}</label>
      {field.type === "textarea" ? (
        <textarea id={`field-${field.key}`} className="input" value={String(value ?? "")} required={field.required} placeholder={field.placeholder} onChange={(event) => onChange(event.target.value)} />
      ) : field.type === "select" ? (
        <select id={`field-${field.key}`} className="input" value={String(value ?? "")} required={field.required} onChange={(event) => onChange(event.target.value)}>
          <option value="">请选择</option>
          {field.options?.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      ) : (
        <input id={`field-${field.key}`} className="input" type={field.type === "number" ? "number" : "text"} value={String(value ?? "")} required={field.required} placeholder={field.placeholder} onChange={(event) => onChange(field.type === "number" ? Number(event.target.value) : event.target.value)} />
      )}
    </div>
  );
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="grid min-h-56 place-items-center p-8 text-center">
      <div><IconLibrary size={28} className="mx-auto mb-3 text-[var(--faint)]" /><div className="font-medium">{title}</div><div className="mt-2 text-sm text-[var(--muted)]">{description}</div></div>
    </div>
  );
}

function CharacterPage({ data, selectedId, onSelect, onRefresh, onToast }: {
  data: BootstrapData;
  selectedId: string;
  onSelect: (id: string) => void;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
}) {
  const [tab, setTab] = useState("overview");
  const [modal, setModal] = useState<{ kind: "character" | "state" | "knowledge" | "relationship" | "timeline"; row?: Row } | null>(null);
  const selected = data.characters.find((character) => character.id === selectedId) ?? data.characters[0];
  const state = data.states.find((item) => item.character_id === selected?.id && !item.is_snapshot);
  const stateHistory = data.states.filter((item) => item.character_id === selected?.id && item.is_snapshot);
  const knowledge = data.knowledge.filter((item) => item.character_id === selected?.id);
  const relationships = data.relationships.filter((item) => item.from_character_id === selected?.id || item.to_character_id === selected?.id);
  const abilities = data.abilities.filter((item) => item.character_id === selected?.id);
  const appearances = data.chapterReferences.filter((item) => item.entity_type === "characters" && item.entity_id === selected?.id);
  const lifeEvents = data.timeline.filter((event) => String(event.participant_ids || "").split(",").includes(selected?.id));
  const personalTimeline = data.characterTimeline.filter((event) => event.character_id === selected?.id);

  const profileSections = [
    ["身份与出生", `${selected?.identity || "—"} · ${selected?.birth_date || "出生时间未定"} · ${selected?.age || "年龄未定"}`],
    ["核心性格", selected?.personality],
    ["性格成因", selected?.personality_origin],
    ["价值观与边界", `${selected?.values_text || "—"}\n道德边界：${selected?.moral_boundary || "—"}`],
    ["长期目标", selected?.long_goal],
    ["恐惧、欲望与缺点", `恐惧：${selected?.fears || "—"}\n欲望：${selected?.desires || "—"}\n缺点：${selected?.flaws || "—"}`],
    ["说话方式", selected?.speech_style],
    ["OOC 禁止", selected?.ooc_forbidden]
  ];

  return (
    <>
      <PageHeader view="characters" actions={<button className="btn btn-primary" onClick={() => setModal({ kind: "character" })}><IconPlus size={16} />新建人物</button>} />
      <div className="split-workspace">
        <section className="card list-panel">
          {data.characters.map((character) => (
            <button key={character.id} className={`list-row w-full text-left ${selected?.id === character.id ? "active" : ""}`} onClick={() => onSelect(character.id)}>
              <div className="flex items-center gap-3">
                <div className="grid h-9 w-9 flex-none place-items-center rounded-full border border-[var(--line)] bg-[var(--panel-3)] font-serif text-base">{character.name.slice(0, 1)}</div>
                <div className="min-w-0"><div className="truncate font-medium">{character.name}</div><div className="mt-1 truncate text-xs text-[var(--muted)]">{character.identity}</div></div>
                <span className="ml-auto chip">{character.status}</span>
              </div>
            </button>
          ))}
        </section>

        <section className="card detail-panel">
          <div className="border-b border-[var(--line-soft)] p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="eyebrow mb-2">长期档案 · 稳定事实</div>
                <h2 className="font-serif text-2xl">{selected?.name}</h2>
                <div className="mt-2 text-sm text-[var(--muted)]">{selected?.aliases ? `别名：${selected.aliases}` : selected?.identity}</div>
              </div>
              <button className="btn" onClick={() => setModal({ kind: "character", row: selected })}><IconEdit size={16} />编辑档案</button>
            </div>
            <div className="mt-5 flex flex-wrap gap-1 border-b border-[var(--line-soft)]">
              {([
                ["overview", "概览"], ["biography", "生平"], ["personality", "性格"], ["abilities", `能力 ${abilities.length}`],
                ["relations", `关系 ${relationships.length}`], ["state", "当前状态"], ["knowledge", `知识边界 ${knowledge.length}`],
                ["secrets", "秘密"], ["appearances", `出场章节 ${appearances.length}`], ["history", `状态历史 ${stateHistory.length}`],
                ["timeline", `个人时间线 ${personalTimeline.length}`], ["voice", "角色口吻"], ["notes", "作者备注"]
              ]).map(([key, label]) => (
                <button key={key} className={`border-b-2 px-3 py-2 text-sm ${tab === key ? "border-[var(--cyan)] text-[var(--text)]" : "border-transparent text-[var(--muted)]"}`} onClick={() => setTab(key)}>{label}</button>
              ))}
            </div>
          </div>

          <div className="p-5">
            {tab === "overview" && <div className="detail-grid">
              {[["身份", selected?.identity], ["出生／年龄", `${selected?.birth_date || "未定"} / ${selected?.age || "未定"}`], ["外貌", selected?.appearance], ["长期目标", selected?.long_goal], ["当前状态", selected?.status]].map(([label, value]) => <div key={label} className={label === "外貌" || label === "长期目标" ? "wide" : ""}><div className="mb-1 text-xs text-[var(--muted)]">{label}</div><div className="leading-7">{value || "—"}</div></div>)}
            </div>}

            {tab === "personality" && <div className="grid gap-0">
              {profileSections.map(([label, value]) => (
                <div key={label} className="grid gap-2 border-b border-[var(--line-soft)] py-4 last:border-0 md:grid-cols-[150px_1fr]">
                  <div className="text-xs font-semibold text-[var(--muted)]">{label}</div>
                  <div className="whitespace-pre-wrap leading-7">{value || "—"}</div>
                </div>
              ))}
            </div>}

            {tab === "biography" && <div className="quiet-table">
              {lifeEvents.map((event) => <div key={event.id} className="quiet-row !items-start"><IconTimeline size={17} className="mt-1 text-[var(--cyan)]" /><div><div className="font-medium">{event.name}</div><div className="mt-1 text-xs text-[var(--faint)]">{event.start_time}{event.end_time ? ` → ${event.end_time}` : ""}</div><div className="mt-2 text-sm text-[var(--muted)]">{event.result || event.process}</div></div></div>)}
              {!lifeEvents.length && <EmptyState title="尚无生平事件" description="在时间线中创建并关联该人物。" />}
            </div>}

            {tab === "abilities" && <div className="quiet-table">
              {abilities.map((ability) => <div key={ability.id} className="quiet-row !items-start"><IconSparkles size={17} className="mt-1 text-[var(--gold)]" /><div className="min-w-0 flex-1"><div className="font-medium">{ability.name} · {ability.stage}</div><div className="mt-1 text-sm leading-6 text-[var(--muted)]">{ability.description}</div><div className="mt-2 text-xs text-[var(--warning)]">限制：{ability.conditions || "未记录"} · 代价：{ability.cost || "未记录"}</div></div></div>)}
              {!abilities.length && <EmptyState title="尚无能力档案" description="从法则推导器确认能力，或在数据层添加能力记录。" />}
            </div>}

            {tab === "state" && (
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <div><div className="font-medium">当前动态状态</div><div className="mt-1 text-xs text-[var(--muted)]">与长期档案分开保存，章节快照不会覆盖这里。</div></div>
                  <button className="btn" onClick={() => setModal({ kind: "state", row: state })}><IconEdit size={16} />编辑状态</button>
                </div>
                {state ? <div className="detail-grid">
                  {[
                    ["当前时间", "current_time"], ["当前位置", "location_id"], ["身体状态", "physical_state"], ["伤势", "injuries"],
                    ["情绪", "emotion"], ["持有物", "possessions"], ["当前目标", "current_goal"], ["当前任务", "task"],
                    ["能力状态", "ability_state"], ["误解", "misunderstandings"], ["怀疑", "suspicions"], ["承诺", "promises"],
                    ["债务", "debts"], ["隐藏行为", "hidden_action"]
                  ].map(([label, key]) => <div key={key} className={["misunderstandings", "suspicions", "hidden_action"].includes(key) ? "wide" : ""}><div className="mb-1 text-xs text-[var(--muted)]">{label}</div><div className="leading-6">{state[key] || "—"}</div></div>)}
                </div> : <EmptyState title="尚无动态状态" description="创建该人物的第一条当前状态。" />}
              </div>
            )}

            {tab === "knowledge" && (
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <div><div className="font-medium">人物知识边界</div><div className="mt-1 text-xs text-[var(--muted)]">一致性检查会阻止人物依据未知事实行动。</div></div>
                  <button className="btn" onClick={() => setModal({ kind: "knowledge" })}><IconPlus size={16} />添加知识</button>
                </div>
                <div className="quiet-table">
                  {knowledge.map((item) => (
                    <div key={item.id} className="quiet-row !items-start">
                      <IconBrain size={17} className={item.is_false ? "text-[var(--danger)]" : "text-[var(--cyan)]"} />
                      <div className="min-w-0 flex-1"><div className="leading-6">{item.content}</div><div className="mt-1 text-xs text-[var(--faint)]">{item.source_type} · 可信度 {item.confidence}%</div></div>
                      <span className={`chip ${item.is_false ? "danger" : ""}`}>{item.knowledge_type || (item.is_false ? "错误认知" : item.source_type)}</span>
                    </div>
                  ))}
                  {!knowledge.length && <EmptyState title="尚无知识记录" description="记录亲眼所见、听闻、推测、谣言或错误认知。" />}
                </div>
              </div>
            )}

            {tab === "relations" && <div>
              <div className="mb-4 flex items-center justify-between"><div><div className="font-medium">双向人物关系</div><div className="mt-1 text-xs text-[var(--muted)]">分别记录 A→B、B→A、公开关系、真实关系与变化来源。</div></div><button className="btn" onClick={() => setModal({ kind: "relationship" })}><IconPlus size={16} />添加关系</button></div>
              <div className="quiet-table">
              {relationships.map((relation) => {
                const otherId = relation.from_character_id === selected?.id ? relation.to_character_id : relation.from_character_id;
                const other = data.characters.find((character) => character.id === otherId);
                return <button key={relation.id} className="quiet-row text-left" onClick={() => setModal({ kind: "relationship", row: relation })}><IconUsers size={17} className="text-[var(--gold)]" /><div className="min-w-0 flex-1"><div>{other?.name || otherId} · {relation.relation_type} / {relation.reverse_relation_type || "反向未定义"}</div><div className="mt-1 text-xs text-[var(--muted)]">{relation.public_relation || "未公开"} → {relation.true_relation || relation.description}</div><div className="mt-2 grid grid-cols-4 gap-2 text-[10px] text-[var(--faint)]"><span>信任 {relation.trust}</span><span>亲密 {relation.intimacy}</span><span>依赖 {relation.dependence}</span><span>畏惧 {relation.fear}</span></div></div><span className="chip">{relation.status}</span></button>;
              })}
              {!relationships.length && <EmptyState title="尚无关系记录" description="人物关系变化可由待确认提取写入。" />}
              </div>
            </div>}

            {tab === "secrets" && <div className="grid gap-4">
              <div className="card p-4"><div className="mb-2 text-xs text-[var(--faint)]">人物自身秘密</div><div className="whitespace-pre-wrap leading-7">{selected?.secrets || "—"}</div></div>
              {data.secrets.filter((secret) => String(secret.known_by || "").split(",").includes(selected?.id)).map((secret) => <div key={secret.id} className="card p-4"><div className="font-medium">{secret.name}</div><div className="mt-2 text-sm leading-6 text-[var(--muted)]">{secret.truth}</div></div>)}
            </div>}

            {tab === "appearances" && <div className="quiet-table">
              {appearances.map((reference) => <div key={reference.id} className="quiet-row !items-start"><IconBook2 size={17} className="mt-1 text-[var(--cyan)]" /><div><div className="font-medium">{data.chapters.find((chapter) => chapter.id === reference.chapter_id)?.title || reference.chapter_id}</div><div className="mt-1 text-sm text-[var(--muted)]">{reference.snippet}</div></div></div>)}
              {!appearances.length && <EmptyState title="尚无结构化出场引用" description="在章节编辑器选择正文并关联人物后会出现在这里。" />}
            </div>}

            {tab === "history" && <div className="quiet-table">
              {stateHistory.map((snapshot) => <div key={snapshot.id} className="quiet-row !items-start"><IconHistory size={17} className="mt-1 text-[var(--gold)]" /><div><div className="font-medium">{data.chapters.find((chapter) => chapter.id === snapshot.chapter_id)?.title || snapshot.current_time}</div><div className="mt-1 text-sm text-[var(--muted)]">{snapshot.location_id} · {snapshot.physical_state} · {snapshot.emotion}</div></div></div>)}
              {!stateHistory.length && <EmptyState title="尚无状态历史" description="在章节编辑器保存状态快照后会保留历史。" />}
            </div>}

            {tab === "timeline" && <div>
              <div className="mb-4 flex items-center justify-between"><div><div className="font-medium">人物个人时间线</div><div className="mt-1 text-xs text-[var(--muted)]">生平、正文事件、成长节点、组织任职与当前行动可以并列查看。</div></div><button className="btn btn-primary" onClick={() => setModal({ kind: "timeline" })}><IconPlus size={16} />新增个人事件</button></div>
              <div className="quiet-table">{personalTimeline.map((event) => <button key={event.id} className="quiet-row text-left" onClick={() => setModal({ kind: "timeline", row: event })}><IconTimeline size={17} className="text-[var(--cyan)]" /><div className="min-w-0 flex-1"><div className="font-medium">{event.title}</div><div className="mt-1 text-xs text-[var(--faint)]">{event.occurred_at} · {event.event_type} · {event.status}</div><div className="mt-2 text-sm text-[var(--muted)]">{event.description}</div></div></button>)}{!personalTimeline.length && <EmptyState title="暂无个人时间线" description="新增事件后会写入独立人物时间线，不与当前状态混写。" />}</div>
            </div>}

            {tab === "voice" && <div className="detail-grid">
              <div className="wide"><div className="mb-1 text-xs text-[var(--muted)]">说话方式</div><div className="leading-7">{selected?.speech_style || "—"}</div></div>
              <div className="wide"><div className="mb-1 text-xs text-[var(--muted)]">行为习惯</div><div className="leading-7">{selected?.habits || "—"}</div></div>
              <div className="wide"><div className="mb-1 text-xs text-[var(--muted)]">角色约束</div><div className="leading-7">{selected?.role_prompt || "—"}</div></div>
              <div className="wide"><div className="mb-1 text-xs text-[var(--muted)]">OOC 禁止</div><div className="leading-7">{selected?.ooc_forbidden || "—"}</div></div>
            </div>}

            {tab === "notes" && <div className="card p-5 leading-7">{selected?.author_note || "暂无作者备注。"}</div>}
          </div>
        </section>
      </div>

      {modal?.kind === "character" && <EntityModal entityKey="characters" definition={entityDefinitions.characters} row={modal.row} onClose={() => setModal(null)} onSaved={async () => { setModal(null); await onRefresh(); onToast("人物档案已保存"); }} />}
      {modal?.kind === "state" && <CharacterStateModal characterId={selected.id} state={state} onClose={() => setModal(null)} onSaved={async () => { setModal(null); await onRefresh(); onToast("当前状态已更新"); }} />}
      {modal?.kind === "knowledge" && <KnowledgeModal characterId={selected.id} onClose={() => setModal(null)} onSaved={async () => { setModal(null); await onRefresh(); onToast("知识边界已更新"); }} />}
      {modal?.kind === "relationship" && <EntityModal entityKey="relationships" definition={entityDefinitions.relationships} row={modal.row} onClose={() => setModal(null)} onSaved={async () => { setModal(null); await onRefresh(); onToast("双向关系已保存并记录历史"); }} />}
      {modal?.kind === "timeline" && <CharacterTimelineModal characterId={selected.id} row={modal.row} onClose={() => setModal(null)} onSaved={async () => { setModal(null); await onRefresh(); onToast("人物时间线事件已保存"); }} />}
    </>
  );
}

function CharacterTimelineModal({ characterId, row, onClose, onSaved }: { characterId: string; row?: Row; onClose: () => void; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState<Row>({
    event_type: row?.event_type || "正文事件",
    occurred_at: row?.occurred_at || "",
    location_id: row?.location_id || "",
    chapter_id: row?.chapter_id || "",
    title: row?.title || "",
    description: row?.description || "",
    status: row?.status || "已确认"
  });
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const response = await fetch("/api/workbench", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: row?.id ? "update" : "create",
        table: "character_timeline_events",
        id: row?.id,
        values: { ...form, character_id: characterId }
      })
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "人物时间线事件保存失败");
    await onSaved();
  };
  return <div className="modal-backdrop"><form className="modal !max-w-[680px]" onSubmit={save}><div className="flex items-center justify-between border-b border-[var(--line)] p-5"><h2 className="text-lg font-semibold">{row?.id ? "编辑" : "新增"}人物时间线事件</h2><button type="button" className="btn btn-ghost icon-btn" onClick={onClose}><IconX size={18} /></button></div><div className="detail-grid p-5">{[["title", "标题"], ["event_type", "事件类型"], ["occurred_at", "发生时间"], ["location_id", "地点 ID"], ["chapter_id", "来源章节 ID"], ["status", "状态"]].map(([key, label]) => <div className="field" key={key}><label>{label}</label><input className="input" required={["title", "event_type", "occurred_at"].includes(key)} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></div>)}<div className="field wide"><label>说明</label><textarea className="input" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></div></div><div className="flex justify-end gap-2 border-t border-[var(--line)] p-5"><button type="button" className="btn" onClick={onClose}>取消</button><button className="btn btn-primary">保存事件</button></div></form></div>;
}

const stateFields: FieldDefinition[] = [
  { key: "current_time", label: "当前时间" }, { key: "location_id", label: "当前位置 ID" },
  { key: "physical_state", label: "身体状态" }, { key: "injuries", label: "当前伤势" },
  { key: "emotion", label: "当前情绪" }, { key: "clothing", label: "当前衣着" },
  { key: "possessions", label: "当前持有物", type: "textarea" }, { key: "current_goal", label: "当前目标", type: "textarea" },
  { key: "task", label: "当前任务" }, { key: "ability_state", label: "能力状态" },
  { key: "misunderstandings", label: "当前误解", type: "textarea" }, { key: "suspicions", label: "当前怀疑", type: "textarea" },
  { key: "promises", label: "当前承诺", type: "textarea" }, { key: "debts", label: "当前债务", type: "textarea" },
  { key: "hidden_action", label: "隐藏行为", type: "textarea" }
];

function CharacterStateModal({ characterId, state, onClose, onSaved }: { characterId: string; state?: Row; onClose: () => void; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState<Row>(() => Object.fromEntries(stateFields.map((field) => [field.key, state?.[field.key] || ""])));
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    await apiAction("updateCharacterState", { characterId, stateId: state?.id, values: form });
    await onSaved();
  };
  return <div className="modal-backdrop"><form className="modal" onSubmit={save}><div className="flex items-center justify-between border-b border-[var(--line)] p-5"><h2 className="text-lg font-semibold">编辑当前动态状态</h2><button type="button" className="btn btn-ghost icon-btn" onClick={onClose}><IconX size={18} /></button></div><div className="detail-grid p-5">{stateFields.map((field) => <FormField key={field.key} field={field} value={form[field.key]} onChange={(value) => setForm((current) => ({ ...current, [field.key]: value }))} />)}</div><div className="flex justify-end gap-2 border-t border-[var(--line)] p-5"><button type="button" className="btn" onClick={onClose}>取消</button><button className="btn btn-primary">保存状态</button></div></form></div>;
}

function KnowledgeModal({ characterId, onClose, onSaved }: { characterId: string; onClose: () => void; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState({ content: "", sourceType: "亲眼所见", knowledgeType: "已确认事实", confidence: 100, isFalse: false });
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    await apiAction("addKnowledge", { characterId, ...form });
    await onSaved();
  };
  return (
    <div className="modal-backdrop"><form className="modal !max-w-[580px]" onSubmit={save}>
      <div className="flex items-center justify-between border-b border-[var(--line)] p-5"><h2 className="text-lg font-semibold">添加人物知识</h2><button type="button" className="btn btn-ghost icon-btn" onClick={onClose}><IconX size={18} /></button></div>
      <div className="grid gap-4 p-5">
        <div className="field"><label>知识内容</label><textarea className="input" required value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} /></div>
        <div className="grid grid-cols-2 gap-4"><div className="field"><label>知识类型</label><select className="input" value={form.knowledgeType} onChange={(event) => setForm({ ...form, knowledgeType: event.target.value, isFalse: ["错误认知", "被欺骗内容"].includes(event.target.value) })}>{["已确认事实", "听闻", "推测", "怀疑", "错误认知", "被欺骗内容", "已遗忘内容", "无法理解内容", "作者真相"].map((item) => <option key={item}>{item}</option>)}</select></div><div className="field"><label>来源</label><select className="input" value={form.sourceType} onChange={(event) => setForm({ ...form, sourceType: event.target.value })}>{["亲眼所见", "亲耳听到", "他人告知", "自己推测", "谣言", "作者知道但人物不知道"].map((item) => <option key={item}>{item}</option>)}</select></div></div>
        <div className="field"><label>可信度</label><input className="input" type="number" min={0} max={100} value={form.confidence} onChange={(event) => setForm({ ...form, confidence: Number(event.target.value) })} /></div>
        <label className="flex items-center gap-2"><input type="checkbox" checked={form.isFalse} onChange={(event) => setForm({ ...form, isFalse: event.target.checked })} />这是错误认知</label>
      </div>
      <div className="flex justify-end gap-2 border-t border-[var(--line)] p-5"><button type="button" className="btn" onClick={onClose}>取消</button><button className="btn btn-primary">添加知识</button></div>
    </form></div>
  );
}

function TimelinePage({ data, onRefresh, onToast }: { data: BootstrapData; onRefresh: () => Promise<void>; onToast: (message: string) => void }) {
  const [timelineType, setTimelineType] = useState("主线剧情");
  const [viewMode, setViewMode] = useState("axis");
  const [modal, setModal] = useState<{ row?: Row } | null>(null);
  const [characterFilter, setCharacterFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("timeline_main");
  const [showHidden, setShowHidden] = useState(false);
  const [scale, setScale] = useState(1);
  const [worldTimelineId, setWorldTimelineId] = useState("");
  const events = data.timeline.filter((event) =>
    (viewMode === "overlay" || event.timeline_type === timelineType) &&
    (!worldTimelineId || event.world_timeline_id === worldTimelineId) &&
    (!characterFilter || String(event.participant_ids).includes(characterFilter)) &&
    (!branchFilter || event.branch_id === branchFilter) &&
    (showHidden || !event.is_hidden) &&
    !event.is_abandoned
  );
  const laneGroups = useMemo(() => {
    const groups = new Map<string, Row[]>();
    for (const event of events) {
      const keys = viewMode === "characterLane"
        ? String(event.participant_ids || "").split(",").filter(Boolean)
        : viewMode === "factionLane"
          ? String(event.organization_ids || event.faction_ids || "").split(",").filter(Boolean)
          : [String(event.location_id || "location_unknown")];
      for (const key of keys.length ? keys : ["未分组"]) groups.set(key, [...(groups.get(key) || []), event]);
    }
    return [...groups.entries()];
  }, [events, viewMode]);
  const laneLabel = (id: string) => viewMode === "characterLane"
    ? data.characters.find((item) => item.id === id)?.name || id
    : viewMode === "locationLane"
      ? data.locations.find((item) => item.id === id)?.name || id
      : data.organizations.find((item) => item.id === id)?.name || (id === "未分组" ? "未关联势力" : id);
  return (
    <>
      <PageHeader view="timeline" actions={<button className="btn btn-primary" onClick={() => setModal({})}><IconPlus size={16} />新建事件</button>} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {[["calendar", "日历"], ["axis", "横向时间轴"], ["characterLane", "人物泳道"], ["factionLane", "势力泳道"], ["locationLane", "地点泳道"], ["overlay", "历史/正文叠加"]].map(([key, label]) => <button key={key} className={`btn ${viewMode === key ? "btn-primary" : ""}`} onClick={() => setViewMode(key)}>{label}</button>)}
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <select className="input !w-auto" value={worldTimelineId} onChange={(event) => setWorldTimelineId(event.target.value)}><option value="">全部世界时间线</option>{data.worldTimelines.map((timeline) => <option key={timeline.id} value={timeline.id}>{timeline.name}</option>)}</select>
        {["世界历史", "主线剧情", "人物生平"].map((type) => <button key={type} className={`btn ${timelineType === type ? "btn-primary" : ""}`} onClick={() => setTimelineType(type)}>{type}</button>)}
        <select className="input ml-auto !min-h-9 !w-auto" value={characterFilter} onChange={(event) => setCharacterFilter(event.target.value)}>
          <option value="">全部人物</option>{data.characters.map((character) => <option key={character.id} value={character.id}>{character.name}</option>)}
        </select>
        <select className="input !min-h-9 !w-auto" aria-label="时间线分支" value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}>
          <option value="">全部分支</option>{data.timelineBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}{branch.status === "废弃" ? "（废弃）" : ""}</option>)}
        </select>
        <label className="flex min-h-9 items-center gap-2 rounded-lg border border-[var(--line)] px-3 text-xs"><input type="checkbox" checked={showHidden} onChange={(event) => setShowHidden(event.target.checked)} />隐藏事件</label>
        <label className="flex min-h-9 items-center gap-2 rounded-lg border border-[var(--line)] px-3 text-xs">缩放<input className="w-24" type="range" min="0.6" max="1.8" step="0.2" value={scale} onChange={(event) => setScale(Number(event.target.value))} /></label>
      </div>
      <section className="card overflow-auto p-5">
        {(viewMode === "axis" || viewMode === "overlay") && <div className="timeline-line min-w-[680px]" style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: `${100 / scale}%` }}>
          {events.map((event) => (
            <article key={event.id} className="timeline-event">
              <button className="w-full rounded-lg border border-[var(--line-soft)] bg-[var(--panel-2)] p-4 text-left transition-colors hover:border-[var(--line)]" onClick={() => setModal({ row: event })}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><div className="font-medium">{event.name}</div><div className="mt-1 text-xs text-[var(--muted)]">{event.start_time}{event.end_time ? ` → ${event.end_time}` : ""} · {event.precision}{event.relative_offset ? ` · ${event.relative_offset}` : ""}</div></div>
                  <div className="flex gap-2"><span className="chip">{event.timeline_type}</span>{event.is_public ? <span className="chip cyan">公开</span> : <span className="chip gold">未公开</span>}{event.is_foreshadowing ? <span className="chip">伏笔</span> : null}</div>
                </div>
                <p className="mt-3 line-clamp-2 leading-6 text-[var(--muted)]">{event.process || event.result || "尚未补充事件过程"}</p>
              </button>
            </article>
          ))}
          {!events.length && <EmptyState title="该时间线暂无事件" description="创建事件，或调整人物筛选。" />}
        </div>}
        {viewMode === "calendar" && <div className="grid min-w-[720px] grid-cols-7 gap-2">
          {events.map((event) => <button key={event.id} className="min-h-32 rounded-lg border border-[var(--line-soft)] bg-[var(--panel-2)] p-3 text-left" onClick={() => setModal({ row: event })}><div className="text-[10px] text-[var(--faint)]">{event.start_time}</div><div className="mt-2 font-medium">{event.name}</div><div className="mt-2 text-xs text-[var(--muted)]">{event.precision}{event.relative_offset ? ` · ${event.relative_offset}` : ""}</div></button>)}
          {!events.length && <div className="col-span-7"><EmptyState title="日历中暂无事件" description="支持精确、模糊和相对时间；新建事件后会显示。" /></div>}
        </div>}
        {["characterLane", "factionLane", "locationLane"].includes(viewMode) && <div className="grid min-w-[820px] gap-3">
          {laneGroups.map(([lane, laneEvents]) => <div key={lane} className="grid grid-cols-[140px_1fr] gap-3 border-b border-[var(--line-soft)] pb-3"><div className="pt-3 text-sm font-semibold">{laneLabel(lane)}</div><div className="flex gap-3 overflow-x-auto">{laneEvents.map((event) => <button key={event.id} className="min-w-64 rounded-lg border border-[var(--line)] bg-[var(--panel-2)] p-3 text-left" onClick={() => setModal({ row: event })}><div className="text-xs text-[var(--cyan)]">{event.start_time}</div><div className="mt-2 font-medium">{event.name}</div><div className="mt-2 line-clamp-2 text-xs text-[var(--muted)]">{event.process || event.result}</div></button>)}</div></div>)}
          {!laneGroups.length && <EmptyState title="泳道中暂无事件" description="给事件关联人物、势力或地点后会出现在对应泳道。" />}
        </div>}
      </section>
      <div className="mt-4 text-xs text-[var(--faint)]">支持精确、模糊、相对时间、事件依赖、并行事件、隐藏事件与时间线分支；废弃分支默认不进入正史检查。</div>
      {modal && <EntityModal entityKey="timeline" definition={entityDefinitions.timeline} row={modal.row} onClose={() => setModal(null)} onSaved={async () => { setModal(null); await onRefresh(); onToast("时间线事件已保存"); }} />}
    </>
  );
}

function ChapterEditor({ data, onRefresh, onToast, focusMode, onFocusMode }: {
  data: BootstrapData;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
  focusMode: boolean;
  onFocusMode: (value: boolean) => void;
}) {
  const [selectedId, setSelectedId] = useState(data.currentChapter?.id || data.chapters[0]?.id);
  const selected = data.chapters.find((chapter) => chapter.id === selectedId) ?? data.chapters[0];
  const [form, setForm] = useState<Row>(selected || {});
  const [saveState, setSaveState] = useState("已保存");
  const [findOpen, setFindOpen] = useState(false);
  const [findValue, setFindValue] = useState("");
  const [replaceValue, setReplaceValue] = useState("");
  const [history, setHistory] = useState<Row[] | null>(null);
  const [versionCompare, setVersionCompare] = useState<Row | null>(null);
  const [outlineSplit, setOutlineSplit] = useState(Boolean(selected?.outline_layout === "split"));
  const [planningOpen, setPlanningOpen] = useState(false);
  const [candidate, setCandidate] = useState<Row | null>(null);
  const [candidateOperation, setCandidateOperation] = useState("续写");
  const [taskProfileId, setTaskProfileId] = useState(data.aiTaskProfiles.find((profile) => profile.role_key === "writer")?.id || data.aiTaskProfiles[0]?.id || "");
  const [aiBusy, setAiBusy] = useState(false);
  const [referenceDraft, setReferenceDraft] = useState<{ snippet: string; startOffset: number; endOffset: number } | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const dirty = useRef(false);

  useEffect(() => {
    setForm(selected || {});
    setOutlineSplit(selected?.outline_layout === "split");
    dirty.current = false;
  }, [selected]);

  const save = useCallback(async (manual = false) => {
    if (!selectedId) return;
    setSaveState("保存中…");
    const response = await fetch(`/api/chapters/${selectedId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, baseUpdatedAt: form.updated_at })
    });
    if (!response.ok) {
      const payload = await response.json();
      setSaveState(response.status === 409 ? "检测到版本冲突，已停止自动保存" : response.status === 423 ? "章节已锁定" : "保存失败");
      onToast(payload.error || "章节保存失败");
      return;
    }
    const saved = await response.json();
    dirty.current = false;
    setForm((current) => ({ ...current, updated_at: saved.updated_at, word_count: saved.word_count }));
    setSaveState(manual ? "手动保存完成" : "已自动保存");
    if (manual) {
      await onRefresh();
      onToast("章节已保存");
    }
  }, [form, selectedId, onRefresh, onToast]);

  useEffect(() => {
    if (!dirty.current || form.is_locked) return;
    setSaveState("等待自动保存");
    const timer = window.setTimeout(() => save(false), 950);
    return () => window.clearTimeout(timer);
  }, [form, save]);

  const update = (key: string, value: unknown) => {
    dirty.current = true;
    setForm((current) => ({ ...current, [key]: value }));
  };

  const chapterAction = async (action: string, note?: string) => {
    const response = await fetch(`/api/chapters/${selectedId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, note })
    });
    const payload = await response.json();
    if (!response.ok) return onToast(payload.error || "操作失败");
    await onRefresh();
    if (action === "duplicate") setSelectedId(payload.id);
    onToast(action === "version" ? "已保存手动版本" : action === "snapshot" ? `已保存 ${payload.count} 个人物状态快照` : action === "restoreVersion" ? "旧版本已恢复，原正文已自动快照" : "章节副本已创建");
  };

  const createChapter = async () => {
    const result = await apiAction("newChapter", { projectId: data.project.id });
    await onRefresh();
    setSelectedId(result.id);
    onToast("新章节已创建");
  };

  const extract = async () => {
    const result = await apiAction("extract", { chapterId: selectedId });
    await onRefresh();
    onToast(`已生成 ${result.pending.length} 条待确认提取`);
  };

  const showHistory = async () => {
    const response = await fetch(`/api/chapters/${selectedId}`);
    const result = await response.json();
    setHistory(result.versions || []);
  };

  const replaceAll = () => {
    if (!findValue) return;
    update("content", String(form.content || "").split(findValue).join(replaceValue));
    onToast("已完成替换，等待自动保存");
  };

  const replaceAcrossBook = async () => {
    if (!findValue || !window.confirm(`将在全书所有章节中把“${findValue}”替换为“${replaceValue}”。操作前建议保存版本。继续？`)) return;
    const result = await apiAction("replaceAll", { projectId: data.project.id, find: findValue, replacement: replaceValue });
    await onRefresh();
    onToast(`已更新 ${result.chapters} 个章节`);
  };

  const toggleLock = async () => {
    const response = await fetch(`/api/chapters/${selectedId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_locked: form.is_locked ? 0 : 1, baseUpdatedAt: form.updated_at })
    });
    const payload = await response.json();
    if (!response.ok) return onToast(payload.error || "锁定状态更新失败");
    setForm((current) => ({ ...current, is_locked: payload.is_locked, updated_at: payload.updated_at }));
    await onRefresh();
    onToast(payload.is_locked ? "章节已锁定，自动保存暂停" : "章节已解锁");
  };

  const setSplit = async (value: boolean) => {
    setOutlineSplit(value);
    const response = await fetch(`/api/chapters/${selectedId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ outline_layout: value ? "split" : "single", baseUpdatedAt: form.updated_at })
    });
    const payload = await response.json();
    if (response.ok) setForm((current) => ({ ...current, outline_layout: payload.outline_layout, updated_at: payload.updated_at }));
  };

  const generateCandidate = async () => {
    const result = await apiAction("generateCandidate", { chapterId: selectedId, operation: candidateOperation });
    setCandidate(result);
    onToast("候选稿已生成，正文未被修改");
  };

  const generateModelCandidate = async () => {
    setAiBusy(true);
    try {
      const profile = data.aiTaskProfiles.find((item) => item.id === taskProfileId);
      const userRequest = `${candidateOperation}。只返回候选正文，不要覆盖作者原文。`;
      if (profile?.stream_enabled) {
        const started = Date.now();
        const response = await fetch("/api/ai/stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chapterId: selectedId, taskProfileId, userRequest })
        });
        if (!response.ok) {
          const result = await response.json();
          throw new Error(result.error || "流式模型调用失败");
        }
        if (!response.body) throw new Error("模型没有返回可读取的流");
        let content = "";
        let buffer = "";
        const decoder = new TextDecoder();
        const reader = response.body.getReader();
        setCandidate({
          id: "",
          operation: profile.name,
          source_content: form.content || "",
          candidate_content: "",
          diff_text: "模型正在流式生成…",
          streaming: true
        });
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const raw = trimmed.slice(5).trim();
            if (!raw || raw === "[DONE]") continue;
            try {
              const event = JSON.parse(raw);
              const delta = String(event.choices?.[0]?.delta?.content || "");
              if (!delta) continue;
              content += delta;
              setCandidate((current) => current ? {
                ...current,
                candidate_content: content,
                diff_text: `+ ${content}`
              } : current);
            } catch {
              // 不完整 SSE 行会保留在 buffer；单个非 JSON 心跳不会中断生成。
            }
          }
        }
        if (!content.trim()) throw new Error("模型流结束但没有生成候选正文");
        const inputTokens = Number(response.headers.get("X-Estimated-Input-Tokens") || 0);
        const saveResponse = await fetch("/api/ai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "saveStreamCandidate",
            chapterId: selectedId,
            taskProfileId,
            userRequest,
            content,
            inputTokens,
            durationMs: Date.now() - started
          })
        });
        const saved = await saveResponse.json();
        if (!saveResponse.ok) throw new Error(saved.error || "流式候选稿保存失败");
        setCandidate((current) => current ? { ...current, id: saved.candidateId, streaming: false, usage: { inputTokens: saved.inputTokens, outputTokens: saved.outputTokens } } : current);
      } else {
        const response = await fetch("/api/ai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "call", chapterId: selectedId, taskProfileId, userRequest })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "模型调用失败");
        setCandidate({
          id: result.candidateId,
          operation: profile?.name || candidateOperation,
          source_content: form.content || "",
          candidate_content: result.content,
          diff_text: `+ ${result.content}`,
          usage: result.usage
        });
      }
      onToast("模型候选稿已生成，正文尚未修改");
    } catch (error) {
      onToast((error as Error).message);
    } finally {
      setAiBusy(false);
    }
  };

  const extractWithAI = async () => {
    setAiBusy(true);
    try {
      const response = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "memoryExtract", chapterId: selectedId })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "记忆提取失败");
      await onRefresh();
      onToast(`AI 已生成 ${result.count} 条待确认记忆，正史尚未修改`);
    } catch (error) {
      onToast((error as Error).message);
    } finally {
      setAiBusy(false);
    }
  };

  const openReference = () => {
    const target = textareaRef.current;
    if (!target) return;
    const startOffset = target.selectionStart;
    const endOffset = target.selectionEnd;
    const snippet = String(form.content || "").slice(startOffset, endOffset).trim();
    if (!snippet) return onToast("请先在正文中选中需要关联的文字");
    setReferenceDraft({ snippet, startOffset, endOffset });
  };

  const content = String(form.content || "");
  const paragraphCount = content.trim() ? content.split(/\n\s*\n/).filter(Boolean).length : 0;
  const dialogueChars = (content.match(/[“「『][^”」』]*[”」』]/g) || []).join("").length;
  const dialogueRatio = content.length ? Math.round(dialogueChars / content.length * 100) : 0;

  return (
    <div className="chapter-workspace">
      {!focusMode && (
        <aside className="chapter-tree border-r border-[var(--line-soft)] bg-[var(--panel)]">
          <div className="flex h-14 items-center justify-between border-b border-[var(--line-soft)] px-3">
            <div className="font-medium">卷与章节</div>
            <button className="btn btn-ghost icon-btn" onClick={createChapter} aria-label="新建章节"><IconPlus size={17} /></button>
          </div>
          <div className="overflow-y-auto py-2">
            {data.volumes.map((volume) => (
              <div key={volume.id}>
                <div className="px-3 py-2 text-xs font-semibold text-[var(--muted)]">{volume.title}</div>
                {data.chapters.filter((chapter) => chapter.volume_id === volume.id).map((chapter) => (
                  <button key={chapter.id} className={`w-full border-l-2 px-3 py-3 text-left ${selectedId === chapter.id ? "border-[var(--cyan)] bg-[var(--panel-3)]" : "border-transparent hover:bg-[var(--panel-2)]"}`} onClick={() => setSelectedId(chapter.id)}>
                    <div className="truncate text-sm">{chapter.title}</div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--faint)]"><span>{chapter.status}</span><span>{chapter.word_count} 字</span></div>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </aside>
      )}

      <section className="min-w-0 bg-[var(--bg)]">
        <div className="editor-toolbar">
          <div className="min-w-0">
            <input className="chapter-title-input" value={String(form.title || "")} onChange={(event) => update("title", event.target.value)} aria-label="章节标题" />
            <div className="mt-0.5 text-[11px] text-[var(--faint)]">{saveState} · {formatDate(form.updated_at)}</div>
          </div>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
            <button className="btn btn-ghost icon-btn" onClick={() => setFindOpen((value) => !value)} aria-label="查找替换"><IconSearch size={17} /></button>
            <button className="btn btn-ghost icon-btn" onClick={showHistory} aria-label="版本历史"><IconHistory size={17} /></button>
            <button className="btn btn-ghost icon-btn" onClick={() => chapterAction("duplicate")} aria-label="复制章节"><IconCopy size={17} /></button>
            <button className="btn btn-ghost icon-btn" onClick={() => chapterAction("snapshot")} aria-label="保存状态快照"><IconUsers size={17} /></button>
            <button className="btn btn-ghost icon-btn" onClick={openReference} aria-label="关联选中文字"><IconBook2 size={17} /></button>
            <button className="btn btn-ghost icon-btn" onClick={() => setSplit(!outlineSplit)} aria-label="大纲与正文并排"><IconLayoutDashboard size={17} /></button>
            <button className="btn btn-ghost icon-btn" onClick={() => onFocusMode(!focusMode)} aria-label="专注模式"><IconFocus2 size={17} /></button>
            <button className={`btn ${form.is_locked ? "border-[var(--gold)] text-[var(--gold)]" : ""}`} onClick={toggleLock}><IconShieldCheck size={16} />{form.is_locked ? "解锁章节" : "锁定章节"}</button>
            <button className="btn" onClick={() => chapterAction("version", `手动版本 ${new Date().toLocaleString("zh-CN")}`)}><IconDeviceFloppy size={16} />保存版本</button>
            <button className="btn btn-primary" onClick={() => save(true)} disabled={Boolean(form.is_locked)}><IconDeviceFloppy size={16} />保存</button>
          </div>
        </div>

        {findOpen && (
          <div className="flex flex-wrap gap-2 border-b border-[var(--line-soft)] bg-[var(--panel)] px-4 py-2">
            <input className="input !min-h-8 !w-52" placeholder="查找" value={findValue} onChange={(event) => setFindValue(event.target.value)} />
            <input className="input !min-h-8 !w-52" placeholder="替换为" value={replaceValue} onChange={(event) => setReplaceValue(event.target.value)} />
            <button className="btn !min-h-8" onClick={replaceAll}>替换本章</button>
            <button className="btn !min-h-8" onClick={replaceAcrossBook}>全书替换</button>
            <button className="btn btn-ghost icon-btn !min-h-8" onClick={() => setFindOpen(false)}><IconX size={16} /></button>
          </div>
        )}

        <div className="editor-meta-strip">
          <label>POV
            <select value={String(form.pov_character_id || "")} onChange={(event) => update("pov_character_id", event.target.value)}>
              <option value="">未指定</option>{data.characters.map((character) => <option key={character.id} value={character.id}>{character.name}</option>)}
            </select>
          </label>
          <label>时间<input value={String(form.story_time || "")} onChange={(event) => update("story_time", event.target.value)} /></label>
          <label>地点
            <select value={String(form.location_id || "")} onChange={(event) => update("location_id", event.target.value)}>
              <option value="">未指定</option>{data.locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
            </select>
          </label>
          <button className="btn btn-ghost" onClick={extract}><IconSparkles size={15} />提取本章事实</button>
          <button className="btn btn-ghost" disabled={aiBusy} onClick={extractWithAI}><IconBrain size={15} />AI 记忆提取</button>
          <button className="btn btn-ghost" onClick={openReference}><IconBook2 size={15} />关联选中文字</button>
          <button className="btn btn-ghost" onClick={() => setPlanningOpen((value) => !value)}><IconAdjustments size={15} />章节规划</button>
        </div>

        {planningOpen && (
          <div className="grid gap-3 border-b border-[var(--line-soft)] bg-[var(--panel)] p-4 md:grid-cols-2 xl:grid-cols-4">
            {[
              ["plot_goal", "本章目标"], ["conflict", "核心冲突"], ["must_happen", "必须发生"],
              ["forbidden_reveal", "禁止揭露"], ["involved_character_ids", "涉及人物 ID"],
              ["involved_organization_ids", "涉及组织 ID"], ["involved_rule_ids", "涉及法则 ID"],
              ["involved_item_ids", "涉及物品 ID"], ["involved_foreshadowing_ids", "涉及伏笔 ID"],
              ["optional_events", "可选事件"], ["forbidden_events", "禁止事件"], ["writing_style", "本章风格"]
            ].map(([key, label]) => <div className="field" key={key}><label>{label}</label><input className="input" value={String(form[key] || "")} onChange={(event) => update(key, event.target.value)} /></div>)}
            <div className="field"><label>目标字数</label><input type="number" className="input" value={Number(form.target_words || 0)} onChange={(event) => update("target_words", Number(event.target.value))} /></div>
            <div className="field"><label>节奏</label><select className="input" value={String(form.pace || "中速")} onChange={(event) => update("pace", event.target.value)}>{["快速", "中速", "慢速"].map((item) => <option key={item}>{item}</option>)}</select></div>
            <div className="field"><label>写作流程</label><select className="input" value={String(form.workflow_stage || "规划")} onChange={(event) => update("workflow_stage", event.target.value)}>{["规划", "草稿", "修订", "定稿", "审计完成"].map((item) => <option key={item}>{item}</option>)}</select></div>
            <div className="field"><label>审计状态</label><select className="input" value={String(form.audit_status || "待检查")} onChange={(event) => update("audit_status", event.target.value)}>{["待检查", "检查中", "有冲突", "已通过"].map((item) => <option key={item}>{item}</option>)}</select></div>
          </div>
        )}

        <div className={`editor-writing-grid ${outlineSplit ? "split" : ""}`}>
          {outlineSplit && <div className="outline-pane"><div className="mb-3 flex items-center justify-between"><div className="text-xs font-semibold text-[var(--muted)]">本章大纲</div><span className="chip">{String(form.outline || "").length} 字</span></div><textarea className="input h-full min-h-[420px] resize-none" value={String(form.outline || "")} onChange={(event) => update("outline", event.target.value)} placeholder="本章目标、场景节拍、必须发生、禁止揭露…" readOnly={Boolean(form.is_locked)} /></div>}
          <textarea
            ref={textareaRef}
            className="editor-textarea"
            value={content}
            onChange={(event) => update("content", event.target.value)}
            placeholder={form.is_locked ? "章节已锁定，解锁后才能编辑。" : "从这里开始书写正文…"}
            spellCheck
            readOnly={Boolean(form.is_locked)}
            aria-label="章节正文"
          />
        </div>
        <div className="border-t border-[var(--line-soft)] bg-[var(--panel)] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-2 text-xs font-semibold text-[var(--muted)]">候选写作</span>
            <select className="input !min-h-8 !w-auto" value={candidateOperation} onChange={(event) => setCandidateOperation(event.target.value)}>
              {["续写", "扩写", "改写", "润色", "对话增强", "动作简化", "节奏加快", "节奏放慢", "增加心理描写", "减少无效描写", "检查人物口吻", "检查角色越权知道信息", "根据大纲生成候选段落"].map((operation) => <option key={operation}>{operation}</option>)}
            </select>
            <button className="btn !min-h-8" onClick={generateCandidate}><IconSparkles size={15} />生成候选稿</button>
            <select className="input !min-h-8 !w-auto" value={taskProfileId} onChange={(event) => setTaskProfileId(event.target.value)}>
              {data.aiTaskProfiles.filter((profile) => profile.enabled).map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}
            </select>
            <button className="btn btn-primary !min-h-8" disabled={aiBusy || !taskProfileId} onClick={generateModelCandidate}><IconBrain size={15} />{aiBusy ? "模型生成中…" : "调用模型"}</button>
            <span className="text-xs text-[var(--faint)]">所有生成内容先进入 Diff/候选版本，不会覆盖正文。</span>
          </div>
        </div>
        <div className="editor-status">
          <span>{content.replace(/\s/g, "").length} 字</span>
          <span>{paragraphCount} 段</span>
          <span>对话比例 {dialogueRatio}%</span>
          <span className="ml-auto">{saveState}</span>
        </div>
      </section>

      {history && (
        <div className="modal-backdrop"><div className="modal !max-w-[620px]">
          <div className="flex items-center justify-between border-b border-[var(--line)] p-5"><h2 className="text-lg font-semibold">历史版本</h2><button className="btn btn-ghost icon-btn" onClick={() => setHistory(null)}><IconX size={18} /></button></div>
          <div className="max-h-[60vh] overflow-y-auto">
            {history.map((version) => <div key={version.id} className="border-b border-[var(--line-soft)] p-4"><div className="flex justify-between"><span>{version.note}</span><span className="text-xs text-[var(--faint)]">{formatDate(version.created_at)}</span></div><div className="mt-2 text-xs text-[var(--muted)]">{version.word_count} 字 · {textPreview(version.content, 120)}</div><div className="mt-3 flex gap-2"><button className="btn" onClick={async () => { const response = await fetch(`/api/chapters/${selectedId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "compareVersion", note: version.id }) }); setVersionCompare(await response.json()); }}><IconHistory size={15} />对比</button><button className="btn" onClick={async () => { if (!window.confirm("恢复前会自动保存当前正文版本。确认恢复？")) return; await chapterAction("restoreVersion", version.id); setHistory(null); }}><IconRestore size={15} />恢复此版本</button></div></div>)}
            {!history.length && <EmptyState title="尚无手动版本" description="点击“保存版本”创建可回看的正文快照。" />}
          </div>
        </div></div>
      )}
      {versionCompare && <div className="modal-backdrop"><div className="modal !max-w-[820px]"><div className="flex items-center justify-between border-b border-[var(--line)] p-5"><div><div className="eyebrow mb-1">版本对比</div><h2 className="text-lg font-semibold">{versionCompare.version?.note}</h2></div><button className="btn btn-ghost icon-btn" onClick={() => setVersionCompare(null)}><IconX size={18} /></button></div><div className="max-h-[65vh] overflow-auto p-5 font-mono text-xs">{versionCompare.diff?.map((line: Row, index: number) => line.type === "same" ? <div key={index} className="px-2 py-1 text-[var(--faint)]"> {line.line}</div> : <div key={index} className="mb-2 rounded border border-[var(--line-soft)]"><div className="bg-[color-mix(in_srgb,var(--danger)_10%,var(--panel))] px-2 py-1 text-[var(--danger)]">- {line.before}</div><div className="bg-[color-mix(in_srgb,var(--success)_10%,var(--panel))] px-2 py-1 text-[var(--success)]">+ {line.after}</div></div>)}</div></div></div>}
      {candidate && <div className="modal-backdrop"><div className="modal !max-w-[860px]"><div className="flex items-center justify-between border-b border-[var(--line)] p-5"><div><div className="eyebrow mb-1">AI / 本地候选稿</div><h2 className="text-lg font-semibold">{candidate.operation}{candidate.streaming ? " · 流式生成中" : ""}</h2></div><button className="btn btn-ghost icon-btn" disabled={candidate.streaming} onClick={() => setCandidate(null)}><IconX size={18} /></button></div><div className="grid max-h-[65vh] overflow-auto lg:grid-cols-2"><div className="border-r border-[var(--line-soft)] p-5"><div className="mb-3 text-xs font-semibold text-[var(--muted)]">当前正文</div><div className="whitespace-pre-wrap leading-7">{candidate.source_content}</div></div><div className="p-5"><div className="mb-3 text-xs font-semibold text-[var(--cyan)]">候选 Diff</div><div className="mb-4 rounded-lg bg-[var(--panel-3)] p-3 text-sm text-[var(--success)]">{candidate.diff_text}</div><div className="whitespace-pre-wrap leading-7">{candidate.candidate_content}</div></div></div><div className="flex items-center justify-between gap-3 border-t border-[var(--line)] p-5"><span className="text-xs text-[var(--faint)]">{candidate.streaming ? "正在接收模型流，完成后才允许采纳。" : "应用前会自动保存当前正文版本。"}</span><div className="flex gap-2"><button className="btn" disabled={candidate.streaming || !candidate.id} onClick={async () => { await apiAction("rejectCandidate", { id: candidate.id }); setCandidate(null); onToast("候选稿已拒绝，正文未修改"); }}>拒绝</button><button className="btn btn-primary" disabled={candidate.streaming || !candidate.id} onClick={async () => { await apiAction("applyCandidate", { id: candidate.id }); setCandidate(null); await onRefresh(); onToast("候选稿已作为新版本应用"); }}><IconCheck size={16} />确认并应用为新版本</button></div></div></div></div>}
      {referenceDraft && <ChapterReferenceModal data={data} chapterId={selectedId} draft={referenceDraft} onClose={() => setReferenceDraft(null)} onSaved={async () => { setReferenceDraft(null); await onRefresh(); onToast("正文片段已关联到设定，可双向查看"); }} />}
    </div>
  );
}

function ChapterReferenceModal({ data, chapterId, draft, onClose, onSaved }: { data: BootstrapData; chapterId: string; draft: { snippet: string; startOffset: number; endOffset: number }; onClose: () => void; onSaved: () => Promise<void> }) {
  const [entityType, setEntityType] = useState("characters");
  const [entityId, setEntityId] = useState(data.characters[0]?.id || "");
  const rows = useMemo(() => {
    const choices: Record<string, Row[]> = { characters: data.characters, world: data.world, rules: data.rules, locations: data.locations, timeline: data.timeline, foreshadowing: data.foreshadowing, items: data.items };
    return choices[entityType] || [];
  }, [data.characters, data.world, data.rules, data.locations, data.timeline, data.foreshadowing, data.items, entityType]);
  useEffect(() => { setEntityId(rows[0]?.id || ""); }, [entityType, rows]);
  return <div className="modal-backdrop"><form className="modal !max-w-[620px]" onSubmit={async (event) => { event.preventDefault(); await apiAction("linkReference", { projectId: data.project.id, chapterId, entityType, entityId, snippet: draft.snippet, startOffset: draft.startOffset, endOffset: draft.endOffset }); await onSaved(); }}><div className="flex items-center justify-between border-b border-[var(--line)] p-5"><div><div className="eyebrow mb-1">卡片式资料引用</div><h2 className="text-lg font-semibold">关联选中文字</h2></div><button type="button" className="btn btn-ghost icon-btn" onClick={onClose}><IconX size={18} /></button></div><div className="grid gap-4 p-5"><div className="rounded-lg border border-[var(--line-soft)] bg-[var(--panel-2)] p-4 leading-7">“{draft.snippet}”</div><div className="grid grid-cols-2 gap-4"><div className="field"><label>资料类型</label><select className="input" value={entityType} onChange={(event) => setEntityType(event.target.value)}>{[["characters", "人物"], ["world", "世界设定"], ["rules", "法则"], ["locations", "地点"], ["timeline", "事件"], ["foreshadowing", "伏笔"], ["items", "物品"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div><div className="field"><label>关联记录</label><select className="input" value={entityId} onChange={(event) => setEntityId(event.target.value)}>{rows.map((row) => <option key={row.id} value={row.id}>{row.name || row.title}</option>)}</select></div></div></div><div className="flex justify-end gap-2 border-t border-[var(--line)] p-5"><button type="button" className="btn" onClick={onClose}>取消</button><button className="btn btn-primary" disabled={!entityId}>创建双向关联</button></div></form></div>;
}

function ConsistencyPage({ data, onRefresh, onToast, onNavigate }: {
  data: BootstrapData;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
  onNavigate: (view: ViewKey) => void;
}) {
  const [running, setRunning] = useState(false);
  const [filter, setFilter] = useState("全部");
  const run = async () => {
    setRunning(true);
    const result = await apiAction("consistency", { projectId: data.project.id });
    setRunning(false);
    await onRefresh();
    onToast(result.issues.length ? `发现 ${result.issues.length} 个需要关注的问题` : "检查完成，未发现自动规则冲突");
  };
  const resolve = async (id: string, status: string) => {
    const reason = status === "合理例外" ? window.prompt("请记录为什么这是合理例外，便于后续检查避免重复报警：") || "" : "";
    if (status === "合理例外" && !reason) return;
    await apiAction("resolveIssue", { id, status, reason });
    await onRefresh();
    onToast(status === "已忽略" ? "已忽略问题" : "已标记为合理例外");
  };
  const explain = async (id: string) => {
    const explanation = window.prompt("填写能够同时解释冲突双方的新正史事实：");
    if (!explanation) return;
    await apiAction("createCanonExplanation", { id, explanation });
    await onRefresh();
    onToast("已创建正史解释并保留问题证据");
  };
  const issues = data.issues.filter((issue) => filter === "全部" || issue.severity === filter);
  const severities = ["阻断错误", "高风险", "中风险", "风格建议", "可忽略提示"];
  const counts = severities.map((severity) => ({ severity, count: data.issues.filter((issue) => issue.status === "待处理" && issue.severity === severity).length }));
  return (
    <>
      <PageHeader view="consistency" actions={<button className="btn btn-primary" onClick={run} disabled={running}><IconRefresh size={16} className={running ? "animate-spin" : ""} />{running ? "检查中…" : "运行完整检查"}</button>} />
      <div className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--line-soft)] bg-[var(--line-soft)] lg:grid-cols-5">
        {counts.map((item) => <button key={item.severity} className="bg-[var(--panel)] p-4 text-left" onClick={() => setFilter(item.severity)}><div className="flex items-center gap-2 text-xs text-[var(--muted)]"><span className={`severity-dot ${item.severity}`} />{item.severity}</div><div className="metric-value mt-2 text-2xl">{item.count}</div></button>)}
      </div>
      <div className="mb-4 flex flex-wrap gap-2">{["全部", ...severities].map((item) => <button key={item} className={`btn ${filter === item ? "btn-primary" : ""}`} onClick={() => setFilter(item)}>{item}</button>)}</div>
      <div className="grid gap-3">
        {issues.map((issue) => (
          <article key={issue.id} className="card p-5">
            <div className="flex items-start gap-3">
              <span className={`severity-dot ${issue.severity} mt-2`} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><h2 className="font-medium">{issue.title}</h2><span className="chip">{issue.issue_type}</span><span className={`chip ${issue.severity === "阻断错误" ? "danger" : issue.severity === "高风险" ? "gold" : ""}`}>{issue.severity}</span></div>
                <p className="mt-2 leading-7 text-[var(--muted)]">{issue.description}</p>
                <div className="mt-3 grid gap-2 text-sm lg:grid-cols-2">
                  <div className="rounded-lg bg-[var(--panel-3)] px-3 py-2"><span className="text-[var(--faint)]">证据：</span>{issue.evidence || "未记录"}</div>
                  <div className="rounded-lg bg-[var(--panel-3)] px-3 py-2"><span className="text-[var(--faint)]">可能原因：</span>{issue.possible_cause || "未记录"}</div>
                  <div className="rounded-lg bg-[var(--panel-3)] px-3 py-2"><span className="text-[var(--faint)]">修复建议：</span>{issue.suggestion}</div>
                  <div className="rounded-lg bg-[var(--panel-3)] px-3 py-2"><span className="text-[var(--faint)]">跳转位置：</span>{issue.location_hint || data.chapters.find((chapter) => chapter.id === issue.chapter_id)?.title || "未定位"}</div>
                </div>
              </div>
              {issue.status === "待处理" ? <div className="flex min-w-36 flex-col gap-2"><button className="btn" onClick={() => onNavigate(issue.entity_type === "timeline" ? "timeline" : issue.entity_type === "foreshadowing" ? "foreshadowing" : issue.entity_type === "characters" ? "characters" : issue.entity_type === "canon_facts" ? "world" : "chapters")}><IconEdit size={15} />跳转编辑</button><button className="btn" onClick={() => explain(issue.id)}><IconBook2 size={15} />创建正史解释</button><button className="btn btn-ghost" onClick={() => resolve(issue.id, "合理例外")}>合理例外</button><button className="btn btn-ghost" onClick={() => resolve(issue.id, "已忽略")}>忽略</button></div> : <span className="chip cyan">{issue.status}</span>}
            </div>
          </article>
        ))}
        {!issues.length && <div className="card"><EmptyState title="没有符合筛选的问题" description="运行检查后，时间、知识、物品和伏笔冲突会出现在这里。" /></div>}
      </div>
    </>
  );
}

function ContextPage({ data, onToast }: { data: BootstrapData; onToast: (message: string) => void }) {
  const [chapterId, setChapterId] = useState(data.currentChapter.id);
  const [result, setResult] = useState<{ markdown: string; structured: Row; estimatedTokens: number; sections: Row[] } | null>(null);
  const [selectedSections, setSelectedSections] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [modules, setModules] = useState(data.promptModules);

  const generate = async () => {
    setLoading(true);
    const payload = await apiAction("context", { chapterId });
    setResult(payload);
    setSelectedSections(payload.sections.map((section: Row) => section.id));
    setLoading(false);
    onToast("上下文包已生成");
  };
  const toggle = async (module: Row) => {
    await fetch("/api/entities/promptModules", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: module.id, enabled: !module.enabled }) });
    setModules((current) => current.map((item) => item.id === module.id ? { ...item, enabled: !item.enabled } : item));
  };
  const move = async (index: number, delta: number) => {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= modules.length) return;
    const next = [...modules];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    setModules(next);
    await apiAction("reorderModules", { ids: next.map((item) => item.id) });
  };
  const copy = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(result.sections.filter((section) => selectedSections.includes(section.id)).map((section) => section.content).join("\n"));
    onToast("完整提示词已复制");
  };
  const download = (format: "md" | "json") => {
    if (!result) return;
    const markdown = result.sections.filter((section) => selectedSections.includes(section.id)).map((section) => section.content).join("\n");
    const content = format === "md" ? markdown : JSON.stringify({ ...result.structured, selectedSectionIds: selectedSections }, null, 2);
    const blob = new Blob([content], { type: format === "md" ? "text/markdown;charset=utf-8" : "application/json;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `上下文包-${chapterId}.${format}`;
    link.click();
    URL.revokeObjectURL(link.href);
  };
  const selectedTokens = result?.sections.filter((section) => selectedSections.includes(section.id)).reduce((sum, section) => sum + Number(section.estimatedTokens || 0), 0) || 0;
  return (
    <>
      <PageHeader view="context" actions={<button className="btn btn-primary" onClick={generate} disabled={loading}><IconSparkles size={16} />{loading ? "生成中…" : "生成上下文包"}</button>} />
      <div className="grid gap-5 xl:grid-cols-[360px_1fr]">
        <aside className="card overflow-hidden">
          <div className="border-b border-[var(--line-soft)] p-4">
            <div className="field"><label>目标章节</label><select className="input" value={chapterId} onChange={(event) => setChapterId(event.target.value)}>{data.chapters.map((chapter) => <option key={chapter.id} value={chapter.id}>{chapter.title}</option>)}</select></div>
          </div>
          <div className="p-4">
            <div className="mb-3 flex items-center justify-between"><div className="font-medium">写作模块</div><span className="text-xs text-[var(--faint)]">按此顺序组合</span></div>
            <div className="grid gap-2">
              {modules.map((module, index) => (
                <div key={module.id} className={`flex items-center gap-2 rounded-lg border border-[var(--line-soft)] p-2.5 ${module.enabled ? "bg-[var(--panel-2)]" : "opacity-55"}`}>
                  <span className="grid h-6 w-6 place-items-center rounded bg-[var(--panel-3)] text-[11px] text-[var(--faint)]">{index + 1}</span>
                  <button className="min-w-0 flex-1 text-left" onClick={() => toggle(module)}><div className="truncate text-sm">{module.name}</div><div className="mt-0.5 text-[10px] text-[var(--faint)]">{module.category} · 优先级 {module.priority || 50} · 约 {module.estimated_tokens || 0} Token · {module.enabled ? "已启用" : "已关闭"}</div></button>
                  <div className="flex flex-col"><button className="text-[var(--faint)] hover:text-[var(--text)]" onClick={() => move(index, -1)} aria-label="上移">↑</button><button className="text-[var(--faint)] hover:text-[var(--text)]" onClick={() => move(index, 1)} aria-label="下移">↓</button></div>
                </div>
              ))}
            </div>
          </div>
        </aside>
        <section className="card min-h-[620px] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--line-soft)] px-4 py-3">
            <div><div className="font-medium">提示词上下文包</div><div className="mt-1 text-xs text-[var(--faint)]">按大纲、POV、地点、前置事件、最近章节、状态、知识边界和禁止揭露内容检索</div></div>
            {result && <div className="flex gap-2"><button className="btn" onClick={copy}><IconCopy size={15} />复制</button><button className="btn" onClick={() => download("md")}>Markdown</button><button className="btn" onClick={() => download("json")}>JSON</button></div>}
          </div>
          {result ? <div className="grid min-h-0 lg:grid-cols-[250px_1fr]"><aside className="border-r border-[var(--line-soft)] p-4"><div className="mb-3"><div className="text-sm font-semibold">预计 {selectedTokens.toLocaleString("zh-CN")} Token</div><div className="mt-1 text-xs text-[var(--faint)]">可手动移除不需要的信息</div></div><div className="grid gap-2">{result.sections.map((section) => <label key={section.id} className="flex items-start gap-2 rounded-lg border border-[var(--line-soft)] p-2.5 text-xs"><input type="checkbox" checked={selectedSections.includes(section.id)} disabled={section.required} onChange={(event) => setSelectedSections((current) => event.target.checked ? [...current, section.id] : current.filter((id) => id !== section.id))} /><span className="min-w-0 flex-1"><span className="block truncate">{section.title}</span><span className="mt-1 block text-[10px] text-[var(--faint)]">{section.estimatedTokens} Token{section.required ? " · 必需" : ""}</span></span></label>)}</div></aside><pre className="max-h-[calc(100vh-230px)] overflow-auto whitespace-pre-wrap p-6 font-sans text-sm leading-7 text-[var(--muted)]">{result.sections.filter((section) => selectedSections.includes(section.id)).map((section) => section.content).join("\n")}</pre></div> : <EmptyState title="选择章节后生成上下文包" description="系统只加入与本章相关的资料，并允许在复制前手动移除区块。" />}
        </section>
      </div>
    </>
  );
}

function PendingPage({ data, onRefresh, onToast }: { data: BootstrapData; onRefresh: () => Promise<void>; onToast: (message: string) => void }) {
  const [filter, setFilter] = useState("待确认");
  const records = data.pending.filter((item) => filter === "全部" || item.status === filter);
  const decide = async (item: Row, approve: boolean) => {
    const content = approve ? window.prompt("确认或编辑后写入正史数据库：", String(item.content || "")) : "";
    if (approve && !content) return;
    await apiAction(approve ? "approveExtraction" : "rejectExtraction", { id: item.id, content });
    await onRefresh();
    onToast(approve ? "已确认并写入对应正史数据" : "已拒绝该提取");
  };
  return (
    <>
      <PageHeader view="pending" actions={<span className="chip gold">{data.pending.filter((item) => item.status === "待确认").length} 条等待人工确认</span>} />
      <div className="mb-4 flex gap-2">{["待确认", "已确认", "已拒绝", "全部"].map((item) => <button key={item} className={`btn ${filter === item ? "btn-primary" : ""}`} onClick={() => setFilter(item)}>{item}</button>)}</div>
      <div className="grid gap-3">
        {records.map((item) => (
          <article key={item.id} className="card p-5">
            <div className="flex items-start gap-4">
              <div className="grid h-9 w-9 flex-none place-items-center rounded-lg border border-[var(--line)] bg-[var(--panel-3)]"><IconSparkles size={17} className="text-[var(--gold)]" /></div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><h2 className="font-medium">{item.title}</h2><span className="chip">{item.extraction_type}</span><span className={`chip ${item.status === "待确认" ? "gold" : item.status === "已确认" ? "cyan" : ""}`}>{item.status}</span></div>
                <p className="mt-2 leading-7 text-[var(--muted)]">{item.content}</p>
                {item.diff_text && <div className="mt-3 rounded-lg bg-[var(--panel-3)] p-3 text-xs text-[var(--success)]">{item.diff_text}</div>}
                <div className="mt-2 text-xs text-[var(--faint)]">来源章节：{data.chapters.find((chapter) => chapter.id === item.chapter_id)?.title || item.chapter_id || "未知"} · 写入目标：{item.target_type} · 置信度 {item.confidence || 0}%</div>
              </div>
              {item.status === "待确认" && <div className="flex gap-2"><button className="btn" onClick={() => decide(item, false)}><IconX size={15} />拒绝</button><button className="btn btn-primary" onClick={() => decide(item, true)}><IconCheck size={15} />编辑并确认</button></div>}
            </div>
          </article>
        ))}
        {!records.length && <div className="card"><EmptyState title="该状态下没有记录" description="在章节写作页运行“提取本章事实”后，候选项会先进入这里。" /></div>}
      </div>
    </>
  );
}

function SettingsPage({ data, onRefresh, onToast }: { data: BootstrapData; onRefresh: () => Promise<void>; onToast: (message: string) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Row | null>(null);
  const [retention, setRetention] = useState(Number(data.project.backup_retention || 10));
  const [packaging, setPackaging] = useState(false);
  const [packageResult, setPackageResult] = useState<Row | null>(null);
  const downloadText = (content: string, fileName: string, type = "text/markdown;charset=utf-8") => {
    const blob = new Blob([content], { type });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(link.href);
  };
  const downloadExport = async () => {
    const payload = await apiAction("export", { projectId: data.project.id });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${String(data.project.name || "本地小说项目").replace(/[<>:"/\\|?*]/g, "_")}-完整导出-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    onToast("完整 JSON 已导出");
  };
  const backup = async () => {
    await apiAction("backup", { projectId: data.project.id });
    await onRefresh();
    onToast("完整备份已写入本地备份目录");
  };
  const restore = async (id: string) => {
    const checked = await apiAction("previewBackup", { id });
    setPreview({ ...checked, backupId: id });
  };
  const confirmRestore = async (id: string) => {
    if (!window.confirm("系统会先创建导入前保护备份，再恢复所选版本。确认继续？")) return;
    await apiAction("restoreBackup", { id });
    setPreview(null);
    await onRefresh();
    onToast("备份已恢复");
  };
  const exportMarkdown = async (scope: "project" | "volume" | "chapter") => {
    const result = await apiAction("exportMarkdown", { projectId: data.project.id, scope, chapterId: data.currentChapter?.id, volumeId: data.currentChapter?.volume_id });
    downloadText(result.markdown, result.fileName);
    onToast(`${scope === "chapter" ? "单章" : scope === "volume" ? "单卷" : "全书"} Markdown 已导出`);
  };
  const generateCleanTemplate = async () => {
    if (!window.confirm("系统将在隔离的 releases 目录重新生成空白数据库、干净源码副本和 ZIP，并运行密钥扫描。不会复制或修改当前项目数据库。确认继续？")) return;
    setPackaging(true);
    try {
      const result = await apiAction("generateCleanTemplate", { projectId: data.project.id, confirmation: "GENERATE_CLEAN_TEMPLATE" });
      setPackageResult(result);
      onToast("空白模板与 GitHub 发布包已生成并通过安全扫描");
    } catch (error) {
      onToast(error instanceof Error ? error.message : "生成干净模板失败");
    } finally {
      setPackaging(false);
    }
  };
  const exportCards = async (action: "exportWorld" | "exportCharacters") => {
    const result = await apiAction(action, { projectId: data.project.id });
    downloadText(result.markdown, result.fileName);
    onToast(`${action === "exportWorld" ? "世界书" : "人物卡"}已导出`);
  };
  const exportArtifact = async (action: string, fallbackName: string) => {
    const result = await apiAction(action, { projectId: data.project.id });
    if (typeof result.markdown === "string") {
      downloadText(result.markdown, result.fileName || `${fallbackName}.md`);
    } else {
      downloadText(JSON.stringify(result, null, 2), `${fallbackName}.json`, "application/json;charset=utf-8");
    }
    onToast(`${fallbackName}已导出`);
  };
  const importFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const payload = JSON.parse(await file.text());
      const validation = await apiAction("validateImport", { payload });
      if (!validation.valid) throw new Error(`导入校验失败：${validation.errors.join("；")}`);
      if (!window.confirm(`校验通过：${validation.tableCount} 张表、${validation.recordCount} 条记录。系统会先自动备份当前项目，再导入 ${file.name}。是否继续？`)) return;
      await apiAction("import", { payload });
      await onRefresh();
      onToast("项目数据已导入");
    } catch (error) {
      onToast(error instanceof Error ? error.message : "导入失败");
    } finally {
      event.target.value = "";
    }
  };
  return (
    <>
      <PageHeader view="settings" />
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="card p-5">
          <div className="mb-4 flex items-center gap-3"><IconDatabaseExport className="text-[var(--cyan)]" /><div><h2 className="font-medium">导入与导出</h2><p className="mt-1 text-xs text-[var(--muted)]">所有主要记录、关系和稳定 ID 均包含在 JSON 中。</p></div></div>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={downloadExport}><IconPackageExport size={16} />导出完整 JSON</button>
            <button className="btn" onClick={() => fileRef.current?.click()}><IconBookUpload size={16} />导入并恢复</button>
            <button className="btn" onClick={() => exportMarkdown("project")}>全书 Markdown</button>
            <button className="btn" disabled={!data.currentChapter} onClick={() => exportMarkdown("volume")}>当前卷</button>
            <button className="btn" disabled={!data.currentChapter} onClick={() => exportMarkdown("chapter")}>当前章</button>
            <button className="btn" onClick={() => exportCards("exportWorld")}>世界书</button>
            <button className="btn" onClick={() => exportCards("exportCharacters")}>人物卡</button>
            <button className="btn" onClick={() => exportArtifact("exportCharacterTimeline", "人物时间线")}>人物时间线</button>
            <button className="btn" onClick={() => exportArtifact("exportWorldTimeline", "世界时间线")}>世界时间线</button>
            <button className="btn" onClick={() => exportArtifact("exportOrganizations", "组织档案")}>组织档案</button>
            <button className="btn" onClick={() => exportArtifact("exportOrganizationTimeline", "组织时间线")}>组织时间线</button>
            <button className="btn" onClick={() => exportArtifact("exportPromptPresets", "提示词预设")}>提示词预设</button>
            <button className="btn" onClick={() => exportArtifact("exportAIRequestLogs", "AI调用日志")}>AI 日志</button>
            <input ref={fileRef} className="hidden" type="file" accept=".json,application/json" onChange={importFile} />
          </div>
        </section>
        <section className="card p-5">
          <div className="mb-4 flex items-center gap-3"><IconCloudDownload className="text-[var(--gold)]" /><div><h2 className="font-medium">一键完整备份</h2><p className="mt-1 text-xs text-[var(--muted)]">备份保存在本机 data/backups 目录，不依赖云服务。</p></div></div>
          <div className="flex flex-wrap items-center gap-2"><button className="btn btn-primary" onClick={backup}><IconDeviceFloppy size={16} />立即创建备份</button><label className="flex items-center gap-2 text-xs text-[var(--muted)]">自动备份保留<input className="input !min-h-8 !w-20" type="number" min={3} max={50} value={retention} onChange={(event) => setRetention(Number(event.target.value))} />份</label><button className="btn !min-h-8" onClick={async () => { await apiAction("updateBackupSettings", { projectId: data.project.id, retention }); await onRefresh(); onToast("自动备份保留数量已更新"); }}>保存策略</button></div>
        </section>
      </div>
      <section className="mt-5">
        <div className="mb-3 flex items-center justify-between"><h2 className="text-base font-semibold">本地备份记录</h2><span className="text-xs text-[var(--faint)]">{data.backups.length} 份</span></div>
        <div className="quiet-table">
          {data.backups.map((record) => (
            <div key={record.id} className="quiet-row">
              <IconFileText size={17} className="text-[var(--faint)]" />
              <div className="min-w-0 flex-1"><div className="truncate">{record.file_name}</div><div className="mt-1 text-xs text-[var(--faint)]">{(record.size / 1024).toFixed(1)} KB · {record.backup_type || "手动"} · {record.validation_status || "待校验"} · {record.note}</div></div>
              <span className="text-xs text-[var(--muted)]">{formatDate(record.created_at)}</span>
              <button className="btn" onClick={() => restore(record.id)}><IconRestore size={15} />恢复</button>
            </div>
          ))}
          {!data.backups.length && <EmptyState title="尚无备份" description="建议每完成一章创建一次完整备份。" />}
        </div>
      </section>
      <section className="mt-5 card p-5">
        <div className="flex flex-wrap items-start gap-4">
          <IconPackageExport className="text-[var(--cyan)]" size={24} />
          <div className="min-w-0 flex-1">
            <h2 className="font-medium">生成空白模板</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--muted)]">生成空白项目 JSON、只含系统默认值的全新 SQLite，以及可安全上传 GitHub 的完整源码副本与 ZIP。打包前会检查密钥、令牌、绝对路径、用户内容、日志和旧数据库。</p>
            {packageResult && <div className="mt-3 rounded-lg border border-[var(--line-soft)] bg-[var(--panel-2)] p-3 text-xs leading-6 text-[var(--muted)]"><div>目录：{packageResult.directory}</div><div>压缩包：{packageResult.zip}</div><div className="text-[var(--cyan)]">安全扫描通过 · 当前数据库未改变</div></div>}
          </div>
          <button className="btn btn-primary" disabled={packaging} onClick={generateCleanTemplate}>{packaging ? <><span className="spinner !h-4 !w-4" />正在生成…</> : <><IconShieldCheck size={16} />生成并验证</>}</button>
        </div>
      </section>
      <section className="mt-5 card p-5">
        <h2 className="font-medium">AI 数据安全</h2>
        <p className="mt-2 leading-7 text-[var(--muted)]">DeepSeek 已通过服务端 AI 网关接入。API Key 只保存在本机 <code>.env.local</code>，不会写入数据库、完整项目 JSON、备份或 AI 日志导出。请在侧栏“AI 设置”中测试连接和配置七类任务角色。</p>
      </section>
      {preview && <div className="modal-backdrop"><div className="modal !max-w-[640px]"><div className="flex items-center justify-between border-b border-[var(--line)] p-5"><div><div className="eyebrow mb-1">恢复前预览</div><h2 className="text-lg font-semibold">{preview.valid ? "备份校验通过" : "备份不可恢复"}</h2></div><button className="btn btn-ghost icon-btn" onClick={() => setPreview(null)}><IconX size={18} /></button></div><div className="detail-grid p-5"><div><div className="text-xs text-[var(--faint)]">数据表</div><div className="mt-1 text-xl">{preview.tableCount}</div></div><div><div className="text-xs text-[var(--faint)]">记录数</div><div className="mt-1 text-xl">{preview.recordCount}</div></div><div><div className="text-xs text-[var(--faint)]">校验和</div><div className="mt-1">{preview.checksumMatches ? "匹配" : "不匹配"}</div></div><div><div className="text-xs text-[var(--faint)]">导出时间</div><div className="mt-1">{formatDate(preview.exportedAt)}</div></div>{preview.errors?.length ? <div className="wide text-[var(--danger)]">{preview.errors.join("；")}</div> : null}{preview.warnings?.length ? <div className="wide text-[var(--warning)]">{preview.warnings.join("；")}</div> : null}</div><div className="flex justify-end gap-2 border-t border-[var(--line)] p-5"><button className="btn" onClick={() => setPreview(null)}>取消</button><button className="btn btn-primary" disabled={!preview.valid || preview.checksumMatches === false} onClick={() => confirmRestore(preview.backupId)}><IconRestore size={16} />创建保护备份并恢复</button></div></div></div>}
    </>
  );
}

function Inspector({ view, data, selectedRule, selectedCharacter, onNavigate }: {
  view: ViewKey;
  data: BootstrapData;
  selectedRule?: Row;
  selectedCharacter?: Row;
  onNavigate: (view: ViewKey) => void;
}) {
  if (view === "observatory" && selectedRule) {
    const relatedRelations = data.ruleRelations.filter((relation) => relation.from_rule_id === selectedRule.id || relation.to_rule_id === selectedRule.id);
    const relatedCharacters = data.characters.filter((character) => String(character.abilities).includes(selectedRule.name) || character.id === data.currentChapter.pov_character_id);
    return (
      <div>
        <div className="flex h-16 items-center justify-between border-b border-[var(--line-soft)] px-5"><div className="text-xs tracking-wide text-[var(--muted)]">选中节点</div><IconDots size={18} className="text-[var(--faint)]" /></div>
        <div className="p-5">
          <div className="mb-5 flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-full border border-[var(--cyan)] bg-[rgba(76,173,166,.1)] text-[var(--cyan)]"><IconNetwork size={23} /></div>
            <div><h2 className="font-serif text-2xl">{selectedRule.name}</h2><span className="chip gold mt-2">{selectedRule.is_public ? "已公开法则" : "核心法则"}</span></div>
          </div>
          <InspectorFact label="表层能力" value={selectedRule.surface_ability} />
          <InspectorFact label="底层定义" value={selectedRule.definition} />
          <InspectorFact label="进入点" value={selectedRule.entry_point} icon={<IconBulb size={15} />} tone="gold" />
          <InspectorFact label="条件" value={selectedRule.conditions} />
          <InspectorFact label="代价" value={selectedRule.cost} icon={<IconBrain size={15} />} tone="gold" />
          <InspectorFact label="隐藏真相" value={selectedRule.hidden_truth} icon={<IconShieldCheck size={15} />} tone="gold" />
        </div>
        <div className="border-t border-[var(--line-soft)] p-5">
          <div className="mb-3 text-xs tracking-wide text-[var(--muted)]">关联关系 · {relatedRelations.length}</div>
          {relatedRelations.map((relation) => {
            const otherId = relation.from_rule_id === selectedRule.id ? relation.to_rule_id : relation.from_rule_id;
            return <div key={relation.id} className="mb-2 flex items-center gap-2 rounded-lg border border-[var(--line-soft)] p-3"><IconGitBranch size={16} className="text-[var(--cyan)]" /><div className="min-w-0 flex-1"><div className="truncate">{data.rules.find((rule) => rule.id === otherId)?.name}</div><div className="text-[11px] text-[var(--faint)]">{relation.relation_type}</div></div></div>;
          })}
        </div>
        <div className="border-t border-[var(--line-soft)] p-5">
          <div className="mb-3 text-xs tracking-wide text-[var(--muted)]">相关角色</div>
          {relatedCharacters.map((character) => <button key={character.id} className="mb-2 flex w-full items-center gap-3 rounded-lg border border-[var(--line-soft)] p-3 text-left" onClick={() => onNavigate("characters")}><div className="grid h-8 w-8 place-items-center rounded-full bg-[var(--panel-3)] font-serif">{character.name[0]}</div><div><div>{character.name}</div><div className="mt-0.5 text-[11px] text-[var(--faint)]">{character.id === data.currentChapter.pov_character_id ? "当前 POV" : "相关人物"}</div></div></button>)}
        </div>
      </div>
    );
  }

  if (view === "characters" && selectedCharacter) {
    const state = data.states.find((item) => item.character_id === selectedCharacter.id && !item.is_snapshot);
    return <div><div className="flex h-16 items-center border-b border-[var(--line-soft)] px-5 text-xs text-[var(--muted)]">人物当前状态</div><div className="p-5"><h2 className="font-serif text-2xl">{selectedCharacter.name}</h2><p className="mt-2 text-sm leading-6 text-[var(--muted)]">{selectedCharacter.identity}</p><div className="mt-5"><InspectorFact label="位置" value={data.locations.find((item) => item.id === state?.location_id)?.name || state?.location_id} /><InspectorFact label="情绪" value={state?.emotion} /><InspectorFact label="目标" value={state?.current_goal} /><InspectorFact label="能力状态" value={state?.ability_state} tone="gold" /><InspectorFact label="人物不知道" value={selectedCharacter.secrets} /></div></div></div>;
  }

  const chapter = data.currentChapter;
  return (
    <div>
      <div className="flex h-16 items-center border-b border-[var(--line-soft)] px-5 text-xs tracking-wide text-[var(--muted)]">当前写作上下文</div>
      <div className="p-5">
        <div className="eyebrow mb-2">{chapter.status}</div>
        <h2 className="font-serif text-xl">{chapter.title}</h2>
        <p className="mt-3 leading-7 text-[var(--muted)]">{chapter.plot_goal}</p>
        <div className="mt-5"><InspectorFact label="POV" value={data.characters.find((item) => item.id === chapter.pov_character_id)?.name} /><InspectorFact label="时间" value={chapter.story_time} /><InspectorFact label="地点" value={data.locations.find((item) => item.id === chapter.location_id)?.name} /><InspectorFact label="必须发生" value={chapter.must_happen} tone="cyan" /><InspectorFact label="禁止揭露" value={chapter.forbidden_reveal} tone="gold" /></div>
        <button className="btn btn-primary mt-4 w-full" onClick={() => onNavigate("chapters")}><IconEdit size={16} />继续写作</button>
      </div>
      <div className="border-t border-[var(--line-soft)] p-5">
        <div className="mb-3 text-xs text-[var(--muted)]">本章提醒</div>
        {data.foreshadowing.filter((item) => item.status !== "已回收").slice(0, 2).map((item) => <button key={item.id} className="mb-2 w-full rounded-lg border border-[var(--line-soft)] p-3 text-left" onClick={() => onNavigate("foreshadowing")}><div className="flex items-center gap-2"><IconBulb size={15} className="text-[var(--gold)]" /><span>{item.name}</span></div><div className="mt-1 line-clamp-2 text-xs leading-5 text-[var(--muted)]">{item.surface}</div></button>)}
      </div>
    </div>
  );
}

function InspectorFact({ label, value, icon, tone }: { label: string; value?: unknown; icon?: React.ReactNode; tone?: "gold" | "cyan" }) {
  return (
    <div className="grid grid-cols-[86px_1fr] gap-3 border-b border-[var(--line-soft)] py-3 last:border-0">
      <div className="text-xs text-[var(--faint)]">{label}</div>
      <div className={`flex items-start gap-2 text-sm leading-6 ${tone === "gold" ? "text-[var(--gold)]" : tone === "cyan" ? "text-[var(--cyan)]" : ""}`}>{icon}{String(value || "—")}</div>
    </div>
  );
}

function CommandPalette({ query, onQuery, results, onClose, onNavigate, onRefresh, onToast }: {
  query: string;
  onQuery: (value: string) => void;
  results: Row[];
  onClose: () => void;
  onNavigate: (view: ViewKey) => void;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
}) {
  const quickActions = [
    { label: "新建章节", icon: IconEdit, action: async () => { await apiAction("newChapter", { projectId: "project_only_law" }); await onRefresh(); onNavigate("chapters"); onToast("新章节已创建"); } },
    { label: "新建人物", icon: IconUser, action: () => onNavigate("characters") },
    { label: "运行一致性检查", icon: IconShieldCheck, action: () => onNavigate("consistency") },
    { label: "创建完整备份", icon: IconCloudDownload, action: async () => { await apiAction("backup", { projectId: "project_only_law" }); await onRefresh(); onToast("备份已创建"); onClose(); } }
  ];
  const resultView = (entity: string): ViewKey => entity === "chapters" ? "chapters" : entity === "rules" ? "observatory" : entity as ViewKey;
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="modal command-modal">
        <div className="flex items-center gap-3 border-b border-[var(--line)] px-4">
          <IconSearch size={19} className="text-[var(--faint)]" />
          <input autoFocus className="h-14 flex-1 bg-transparent outline-none" placeholder="搜索人物、法则、地点、章节，或执行命令…" value={query} onChange={(event) => onQuery(event.target.value)} />
          <kbd className="rounded border border-[var(--line)] px-2 py-1 text-[10px] text-[var(--faint)]">ESC</kbd>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {query ? (
            <>
              <div className="px-2 py-2 text-[10px] tracking-[.12em] text-[var(--faint)]">搜索结果</div>
              {results.map((result) => <button key={`${result.entity}-${result.id}`} className="flex w-full items-start gap-3 rounded-lg px-3 py-3 text-left hover:bg-[var(--panel-3)]" onClick={() => onNavigate(resultView(result.entity))}><IconFileText size={17} className="mt-0.5 text-[var(--cyan)]" /><div className="min-w-0"><div>{result.title}</div><div className="mt-1 truncate text-xs text-[var(--muted)]">{result.excerpt}</div></div><span className="ml-auto chip">{result.entity}</span></button>)}
              {!results.length && <div className="px-3 py-8 text-center text-[var(--muted)]">没有找到匹配内容</div>}
            </>
          ) : (
            <>
              <div className="px-2 py-2 text-[10px] tracking-[.12em] text-[var(--faint)]">快捷命令</div>
              {quickActions.map((action) => { const Icon = action.icon; return <button key={action.label} className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left hover:bg-[var(--panel-3)]" onClick={action.action}><Icon size={17} className="text-[var(--cyan)]" /><span>{action.label}</span><IconArrowRight size={15} className="ml-auto text-[var(--faint)]" /></button>; })}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
