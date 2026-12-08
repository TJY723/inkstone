# AGENTS.md — Novel Studio Pro「砚」开发规范与多 Agent 协作标准

> 本文件位于项目根目录，是所有 AI Agent（Antigravity / Claude Code / Codex / Cursor 等）及人类开发者的统一入口规范。
> **任何 Agent 接手工作前，必须先读完本文件，再读 [ROADMAP.md](./ROADMAP.md) 与 [PROGRESS.md](./PROGRESS.md)。**

---

## 一、项目定位与核心技术栈

- **产品定位**：本地优先（Local-First）的长篇小说创作工作室。核心竞争力是**懂全书上下文、安全可控、改稿极度顺手的右侧创作智能体（Agent）**与结构化创作工作流。
- **运行形态**：零后端、零打包构建、纯静态原生 HTML / CSS / ES2022 JS，浏览器打开 `start.html`（或双击 `启动.bat`）即可使用。
- **数据存储**：浏览器本地 IndexedDB（数据库名 `YanStudio`），所有作品、章节、设定、大纲、草稿、操作回执、Agent 分作品会话均保存在本机。
- **核心目录**：
  - `app/index.html`：应用主壳与脚本加载顺序（36 个脚本全局作用域共享，**严禁重名顶层声明**）。
  - `app/css/`：分层样式；**所有颜色 Token 只能在 `app/css/00-tokens.css` 定义**（日间/夜间两套），其余 CSS 只引用变量。
  - `app/js/`：核心模块（`00-i18n.js` / `i18n-en.js` 双语，`01-store.js` 数据与原子事务，`02-ai.js` 模型请求与参数隔离，`05-view-write.js` & `05b-write-ai.js` 写作区，`15-generation-engine.js` 创作流程，`17-ai-collaboration.js` 候选草稿，`20-agent-tools.js` & `21-agent.js` 创作智能体）。
  - `dev/tests/`：Node 原生测试套件（`node --test dev/tests/*.test.cjs`），依赖 `fake-indexeddb`。
  - `dev/agent-acceptance/`：无头 Chrome + 本地模拟 OpenAI 接口的端到端视觉与交互验收套件。
  - `docs/`：设计说明、验收报告与发布计划。
  - `output/`、`dev/.cache/`、`.playwright-cli/`：过程日志与临时产物，打包分享或开源发布时不得带入。

---

## 二、不可突破的工程与产品红线

1. **作者主权与数据安全（最高优先级）**
   - AI **绝不允许未经作者明确采纳就静默覆写正文**。所有正文修改必须进入草稿/修订候选，经作者点「采纳」后通过原子事务（`commitBatchAdoption` / `commitAgentMutation`）落库并生成可撤销回执。
   - **禁止跨作品串数据**：一切读写、查阅、会话、回执、撤销必须严格校验 `novelId`，切换作品时立即中断/隔离。
   - **禁止覆盖作者并发输入**：正文落库必须走 `queueChapterWrite` / `queueMultiChapterWrite` + 读写双窗口脏状态保护。
   - **未确认 AI 提取设定隔离**：`isUnconfirmedEntity(e)` 的候选设定严禁污染正式生成上下文与正式世界观统计。
   - **模型输出永不授信为权限**：模型 JSON 里的 `approved`、`grantMode`、权限字段必须被剥离或拒绝；授权只能由前端 UI 显式触发。
2. **工具契约一致性**
   - `AGENT_TOOLS`（`app/js/20-agent-tools.js`）的工具清单和 `L0 / L1 / L2` 分级受 `dev/tests/agent-permissions-sessions.test.cjs` 严格保护；如需增删工具，必须先在 `ROADMAP.md` 达成规格变更并同步更新权限测试与系统提示词。
   - 不消耗额外模型调用且不改动任何正文的纯本地草稿预检（如已有完整替换文本的单步 `propose_revision_batch`）可以自动就绪以消除多余点击，但**凡涉及额外模型生成或任何正式数据写入的步骤，必须保留显式确认**。
3. **商业化「素宣轻墨 · 静奢文学工作台」视觉与低干扰交互**
   - 采用统一的素宣暖纸与轻墨色系（日间 `#f5f3ee / #fcfbf8 / #2c2a27`，夜间暖炭墨 `#151413 / #1c1b19 / #e4dfd6`），告别厚重深色后台侧栏与多余装饰。
   - **正文字体轻盈耐读**：正文默认轻盈阅读体（`font-weight: 400`，`16px`，`line-height: 2.02`），并在写作页提供 `Aa` 排版调节（清雅黑 / 轻盈宋 / 温润楷 + 字号 + 行距），严禁把长篇小说正文渲染得粗黑厚重。
   - **克制聚焦，拒绝功能堆砌，遵循真实创作顺序**：左侧主导航只保留 6 个高频核心入口并严格按写作先后顺序排列（工作台：总览 / 创作流程；创作顺序：01 世界观 → 02 大纲 → 03 写作 → 04 AI 审校），次级资料收纳进折叠抽屉；总览路径条、大纲页、写作页空态与创作流程均强调「先定设定与故事大纲，最后再生成章节」；右侧「创作智能体」为产品核心主舞台（支持拖拽调宽、多会话保存与切换、文风预设与去 AI 味快捷面板）。
   - **尊重作者意图**：所有 AI 设定与大纲生成（生成人物/地点/物品/规则/事件/批量补全/故事大纲）必须经过确认（设定还须预览编辑并勾选加入），严禁无确认静默硬塞模板。
   - 微交互遵循克制原则：UI 过渡时长 `< 300ms`、只过渡具体属性（禁止 `transition: all`）、用 `ease-out` 曲线、尊重 `@media (prefers-reduced-motion: reduce)`、高频键盘快捷键不加多余动画。
   - 编辑纸面严禁破坏 `<textarea id="w-body">` 的原生中文输入法（IME）、`Ctrl+Z` 撤销栈和滚动流畅度。
4. **双语零残留（中 / 英）**
   - 界面模板仍以简体中文书写；**凡是新增的用户可见中文界面文案（按钮、提示、标签、Toast、错误说明、title/aria-label），必须同步补全到 `app/js/i18n-en.js`**。
   - 作品正文、书名、章节名、设定内容、模型生成文本必须带 `data-i18n-skip`（或在 `00-i18n.js` 的 `SKIP` 选择器内），严禁被词典半翻译。
5. **严禁造假与泄露**
   - 严禁把模拟接口/本地模板冒充真实模型结果；严禁在代码、测试、文档或日志中写入真实 API Key 或用户私密稿件。

---

## 三、编码与测试规范

1. **脚本规范**：
   - 无 bundler，不要在 `app/js/` 中使用 ESM `import/export` 或 Node API。
   - 纯算法/纯逻辑优先放在 `20-agent-tools.js` 或工具函数中（不碰 DOM），便于单元测试直接调用。
   - 所有拼入 HTML 的动态文本必须经 `esc(...)` 转义，防止 XSS。
   - 避免大面积整页重绘导致焦点与滚动条丢失（尤其是写作区 `#w-body`）。
2. **必跑验证命令**（每次提交改动或交接前必须全部执行并通过）：
   - `npm run check`：校验所有 HTML 语法、资源引用及 36 个脚本无重复全局声明。
   - `npm test`：运行全量单元测试（当前基线 404+ 项，要求 **0 失败**）。
   - 涉及 Agent 或写作页交互改动时，必须运行浏览器端到端验收：
     - 中文桌面：`npm run accept:agent`（或 `node dev/agent-acceptance/run.mjs zh 1440 900`）
     - 英文桌面：`node dev/agent-acceptance/run.mjs en 1440 900`（重点验证 `Z1` 零残留中文）
     - 视需要验证窄屏手机：`node dev/agent-acceptance/run.mjs zh 390 844`

---

## 四、多 Agent 交接工作流

1. **接手前**：阅读 `AGENTS.md` → `ROADMAP.md` → `PROGRESS.md`，明确当前处于哪个 Sprint、哪些任务已完成、哪些正在进行或被阻塞。
2. **实施中**：
   - 按 `PROGRESS.md` 的任务编号小步推进，每完成一项功能即补齐对应单元测试与英文词条。
   - 若修改了既有交互行为，必须同步核对并更新受影响的单元测试与 `dev/agent-acceptance/` 场景，不得跳过或删减安全断言。
3. **收尾与交接**：
   - 跑完 `npm run check`、`npm test` 以及适用的 `accept:agent` 命令，记录**真实命令输出与通过数**。
   - 立即更新 `PROGRESS.md`（标注状态、修改文件清单、实测结果、遗留/下一步建议），确保下一位 Agent 无需重新摸黑即可无缝衔接。
