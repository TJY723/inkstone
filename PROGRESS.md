# PROGRESS.md — 实施进度看板

> **维护规则**：每完成一个阶段或交接前必须更新本文件，写清**实际改动文件、实测通过情况与下一步入口**，禁止虚报未测项。

---

## 当前总览

- **当前阶段**：
  - **Sprint A**（Agent 改稿交互爽感升级，A0–A9）：**✅ 已完成**
  - **Sprint B1**（商业化画风重塑、轻盈字体、去冗余聚焦、多会话选择器、文风与去 AI 味、设定生成确认流，B1–B5）：**✅ 已完成并通过全量中/英端到端验收**
- **最近一次实施负责人**：Antigravity
- **最后更新时间**：2026-12-06
- **当前验证基线**：
  - `npm run check`：**PASS**（38 scripts，无重复全局声明，所有 HTML 资源引用通过）
  - `npm test`：**415 / 415 PASS**（0 失败；含 `agent-revision-ux.test.cjs` 与 `commercial-ux-presets-sessions.test.cjs`）
  - `node dev/agent-acceptance/run.mjs zh 1440 900`：**22 / 22 PASS**
  - `node dev/agent-acceptance/run.mjs en 1440 900`：**23 / 23 PASS**（含 `Z1` 英文界面零残留中文）
  - **真实 Chrome 全页面实机巡检**：`总览`、`一键开书`、`专业精调`、`世界观`、`大纲`、`写作`、夜间模式全量 0 控制台报错、0 横向溢出，并已逐张人工审视实机截图。

---

## Sprint B1 任务清单（商业化画风、聚焦减法与核心创作流重塑）

| 编号 | 任务内容 | 状态 | 涉及文件 | 验证情况 |
| --- | --- | --- | --- | --- |
| **B1** | 素宣轻墨双主题重构 + 轻盈文学正文字体 + 写作页 `Aa` 排版浮层（字体/字号/行距） | ✅ 已完成 | `app/css/00-tokens.css`, `app/css/01-base.css`, `app/css/02-shell.css`, `app/css/05-pages.css`, `app/js/05-view-write.js` | 中/英桌面截图视觉核验通过 |
| **B2** | 左侧主导航精简至 6 大核心入口 + 次级工具折叠抽屉 + 右侧 AI 助手拖拽调宽与默认常驻 | ✅ 已完成 | `app/index.html`, `app/css/02-shell.css`, `app/css/11-agent.css`, `app/js/09-app.js`, `app/js/21-agent.js` | `npm run check` + `i18n.test.cjs` + 浏览器验收通过 |
| **B3** | 右侧 AI 助手可视化多会话切换栏（自动保存、下拉秒切、重命名、删除、新建） | ✅ 已完成 | `app/js/21-agent.js`, `app/css/11-agent.css` | 单测 + I1/I2 浏览器验收通过 |
| **B4** | 去 AI 味三档引擎 + 自定义禁用词 + AI 助手输入区常驻「文风 & 去 AI 味」控制浮层并全链路注入 | ✅ 已完成 | `app/js/02c-writing-presets.js`, `app/js/20-agent-tools.js`, `app/js/21-agent.js`, `app/css/11-agent.css` | 专项单测 + 全量 413 项单测通过 |
| **B5** | 世界观「生成人物/地点/物品/规则/事件/批量补全」重构为「意图确认 → 候选预览编辑 → 勾选加入」 | ✅ 已完成 | `app/js/06-view-world.js`, `app/js/04-view-dash.js`, `app/css/05-pages.css` | 单测验证绝不静默写入 + 界面核验通过 |
| **B6** | 补齐 114 条新增英文词条 + 更新 `AGENTS.md` / `ROADMAP.md` / `PROGRESS.md` + 全量验证 | ✅ 已完成 | `app/js/i18n-en.js`, `AGENTS.md`, `ROADMAP.md`, `PROGRESS.md`, `dev/tests/commercial-ux-presets-sessions.test.cjs` | 413/413 单测 + 22/22 中文 + 23/23 英文（`Z1` 零残留） |
| **B7** | 明确创作先后顺序（工作台：总览/创作流程；创作顺序：01 世界观 → 02 大纲 → 03 写作 → 04 AI 审校；总览四步路径条、大纲生成确认弹窗、写作空态引导先写大纲再生成章节、创作流程优先确认方案） | ✅ 已完成 | `app/index.html`, `app/css/02-shell.css`, `app/css/05-pages.css`, `app/js/04-view-dash.js`, `app/js/05-view-write.js`, `app/js/06-view-world.js`, `app/js/07-view-plan.js`, `app/js/09-app.js`, `app/js/14-cmdk.js`, `app/js/16-view-generation.js`, `app/js/20-agent-tools.js`, `app/js/21-agent.js`, `app/js/i18n-en.js`, `dev/tests/commercial-ux-presets-sessions.test.cjs` | `npm run check` + 414/414 单测 + 22/22 中文 + 23/23 英文（`Z1` 零残留） |
| **B8** | 静奢出版级视觉呼吸感升级 + 彻底消除双右侧栏四栏挤压 + 双模式分流（小白轮椅「一键开书」vs 进阶「专业精调」）+ 爆款配方库与 20 套文风试读预设 | ✅ 已完成 | `app/js/02c-writing-presets.js`, `app/js/02h-story-kits.js`, `app/js/16b-view-quick.js`, `app/js/16-view-generation.js`, `app/js/04-view-dash.js`, `app/js/09-app.js`, `app/js/20-agent-tools.js`, `app/js/21-agent.js`, `app/js/i18n-en.js`, `app/index.html`, `app/css/00-tokens.css`, `02-shell.css`, `03-components.css`, `04-ai.css`, `05-pages.css`, `09-generation.css`, `dev/tests/commercial-ux-presets-sessions.test.cjs` | 38 脚本 PASS + 415/415 单测 + 22/22 中文 + 23/23 英文 + 全页面实机视觉核验通过 |
| **B9** | 全面贴合大众爆款题材重构 18 套热门模板（系统神豪/末世囤货/穿书读心/公路求生/凡人苟道/抄家流放/先婚后爱/直播玄学/无限流等）+ 快捷模式可视化「捏书」选项面板（主角/外挂/感情线/爽点/节奏/自动拼梗概）+ 全站字号与控件框放大升级（正文默认 17.5px、基础 16px、按钮 40px、输入框 44px） | ✅ 已完成 | `app/js/02h-story-kits.js`, `app/js/16b-view-quick.js`, `app/js/16-view-generation.js`, `app/js/05-view-write.js`, `app/js/i18n-en.js`, `app/css/00-tokens.css`, `01-base.css`, `02-shell.css`, `03-components.css`, `05-pages.css`, `09-generation.css`, `11-agent.css`, `dev/tests/commercial-ux-presets-sessions.test.cjs` | 38 脚本 PASS + 415/415 单测 + 22/22 中文 + 23/23 英文 + 实机截屏零截断核验通过 |

---

## Sprint A 任务清单（Agent 改稿交互爽感升级）

| 编号 | 任务内容 | 状态 | 涉及文件 | 验证情况 |
| --- | --- | --- | --- | --- |
| **A0–A9** | 多 Agent 规范文档、单步改稿直出红笔 Diff、逐条采纳微调、原地与 Toast 一键撤销恢复、保位高亮、方向微调换一版与多版本切换、标点容错与 Safe Rebase、纸面失焦锚定与 `Ctrl+L` | ✅ 已完成 | `app/js/01-store.js`, `05-view-write.js`, `05b-write-ai.js`, `09-app.js`, `20-agent-tools.js`, `21-agent.js`, `i18n-en.js`, `app/css/05-pages.css`, `11-agent.css`, `99-responsive.css`, `dev/tests/agent-revision-ux.test.cjs` | 全部验收通过 |

---

## 下一步交接入口（Sprint B2）

下一位接手的 Agent 可直接从 [ROADMAP.md](./ROADMAP.md) 的 **Sprint B2（Agent 读长篇与核心智能深度升级）** 开工：
1. **只读查书补全**：新增按段读章工具、`search_novel_text` 单章多处命中与别名检索、`agentIdIndex` 补齐 `generationKey`；
2. **输入区 `@引用`**：在 `#agent-input` 支持 `@章节 / @人物 / @设定 / @大纲 / @资料` 快捷挂载上下文；
3. **底层协议与记忆**：Multi-turn `messages` + Prompt Cache 友好前缀 + 原生 Tool Calling 降级兼容 + 长对话共识压缩；
4. **审校 → 改稿闭环 & 并发解耦**：`review_consistency` 结构化回传问题清单供 Agent 直接起草修订；解耦聊天只读通道与后台批量生成锁。

---

## 变更与验证日志

### 2026-12-06（第三轮）— 完成 Sprint B1-B7（全链路明确「先设定与大纲，最后生成章节」创作顺序）
- **核心改动**：重构侧栏分组顺序（工作台：总览 / 创作流程；创作顺序：01 世界观 → 02 大纲 → 03 写作 → 04 AI 审校）及 `Ctrl+1..6` 快捷键；总览新增四步创作路径条并将人物/大纲置于章节目录之前；世界观/大纲页加入步骤引导与「下一步」动作栏；大纲生成新增 `openOutlineGenDialog` 定制确认弹窗；写作页无章空态优先引导先写大纲；创作流程与开篇向导默认优先「先生成方案（设定→大纲→细纲）」，章节放在最后生成；补齐 100 条英文词条。
- **实测结果**：`npm run check` PASS，`npm test` 414 / 414 PASS，中文桌面 22 / 22 PASS，英文桌面 23 / 23 PASS（`Z1` 零残留）。

### 2026-12-06（第二轮）— 完成 Sprint B1（商业化重塑与核心体验聚焦）
- **实测结果**：
  - `npm run check`：PASS（36 scripts，无重复全局声明）。
  - `npm test`：413 / 413 PASS（0 失败，新增 `dev/tests/commercial-ux-presets-sessions.test.cjs` 4 组测试）。
  - `node dev/agent-acceptance/run.mjs zh 1440 900`：22 / 22 PASS（截图复核新版素宣轻墨画风、轻盈正文、多会话切换栏、文风/去 AI 味药丸与红笔改稿正常）。
  - `node dev/agent-acceptance/run.mjs en 1440 900`：23 / 23 PASS（含 `Z1` 英文界面零残留中文）。

### 2026-12-06（第一轮）— 完成 Sprint A（Agent 改稿交互爽感升级）
- **实测结果**：`npm run check` PASS，`npm test` 409 / 409 PASS，中文桌面 22 / 22 PASS，英文桌面 23 / 23 PASS。
