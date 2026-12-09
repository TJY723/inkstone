# PROGRESS.md — 实施进度看板

> **维护规则**：每完成一个阶段或交接前必须更新本文件，写清**实际改动文件、实测通过情况与下一步入口**，禁止虚报未测项。

---

## 当前总览

- **当前阶段**：
  - **Sprint A**（Agent 改稿交互爽感升级，A0–A9）：**✅ 已完成**
  - **Sprint B1**（商业化画风、轻盈排版、双模式分流、多会话与去 AI 味，B1–B9）：**✅ 已完成**
  - **Inkstone 2.0 标志性产品力升级**（自由词条拼装工坊 + 可视化世界观工作室 + Image 2.6/Seedream 视觉生图联动 + 章节上下文精准校验）：**✅ 已完成**
  - **Inkstone 3.0 全面生态重塑**（火花工坊 + 势力格局 + 舆图轨迹 + 交互式百科与剧情树 + 视觉风格圣经 + HTML展示站/酒馆V2导出）：**✅ 已完成**
  - **Inkstone 3.1 建筑级布局重构（Magazine × Game Codex × Full-Bleed Atlas）**（取消传统左侧边栏升级为统一顶部杂志报头 Masthead + 移动端底部停靠栏；总览彻底抛弃四卡片网格升级为非对称杂志封面跨页、书封展台、编辑部火花列表与实时缩略舆图；世界观角色图鉴升级为 3:4 英雄海报 + 底部人物胶片卷；世界舆图升级为全屏无框画布 + 悬浮毛玻璃 HUD）：**✅ 已完成**
  - **Inkstone 3.5 旗舰示例世界、策展式百科、双向联动、生图工作台与博物馆级展示站**（内置零配置旗舰示例世界《冷依依 · 零号定理》并支持一键复制二创；分类型策展博物馆百科网格；人物/势力/舆图/能力/器物/大纲/时间线/写作台账全链路双向跳转；内联生图模型配置与参考图一致性锚点；离线 base64 自包含博物馆级 HTML 世界展示站）：**✅ 已完成并通过全量验收**
- **最近一次实施负责人**：Antigravity
- **最后更新时间**：2026-12-10
- **当前验证基线**：
  - `npm run check`：**PASS**（43 scripts，无重复全局声明，所有 HTML 资源引用通过）
  - `npm test`：**427 / 427 PASS**（0 失败；含 `dev/tests/inkstone-ecosystem-redesign.test.cjs` 共 8 项生态、示范世界、生图参考与展示站测试）
  - `node dev/agent-acceptance/run.mjs zh 1440 900`：**22 / 22 PASS**
  - `node dev/agent-acceptance/run.mjs en 1440 900`：**23 / 23 PASS**（含 `Z1` 英文界面零残留中文）
  - `node dev/agent-acceptance/run.mjs zh 390 844`：**22 / 22 PASS**（移动端底部停靠栏交互正常）
  - **真实 Chrome 全新冷启动实机巡检**：覆盖首次冷启动《冷依依 · 零号定理》、分类型百科图鉴、多参考图角色档案、城市舆图与角色行动轨迹、势力横幅、能力阶位碑刻、弧线关系图谱、器物流转、写作状态台账、生图工作台弹窗及离线 HTML 展示站（17 张图片全部 base64 内联），全量 **0 控制台报错、0 破图、0 横向溢出**，截图已逐张人工复核。

### 2026-12-10（第三轮）— Inkstone 3.5《冷依依 · 零号定理》内置旗舰示例世界、分类型策展图鉴、双向联动与生图/展示站升级
- **内置旗舰示例世界（`app/js/02k-demo-world.js`, `app/assets/demo-zero-theorem/*.jpg`, `app/index.html`, `app/js/09-app.js`, `app/js/04-view-dash.js`）**：
  - 新建《冷依依 · 零号定理》近未来都市异能示例世界（严格保留冷依依 18 岁、165cm、冷银白长直发、浅冰蓝灰眼、左侧交叉银色发夹、左耳水晶耳坠及白衬衫黑领带百褶裙短靴人设；含唐玖延、季承曜、白芷共 4 位角色、3 支势力、5 个对齐 `city-map.jpg` 坐标的地点、3 件流转器物、2 条法则、2 件历史事件、5 条时间线、6 节绑定大纲、2 条平行分支与 3 章带剧照配图的试读正文）。
  - 全新空库首次打开自动安装；总览顶部提供「复制为我的二创副本」（完整重映射 `factionId` / `locationId` / `itemEntityId` 外键，不污染原示例）与「新建我的原创世界」；作品选择器新增一键载入入口。
- **差异化策展式世界观与全链路双向联动（`app/js/06-view-world.js`, `app/js/06b-world-studio.js`, `app/js/07-view-plan.js`, `app/js/05-view-write.js`, `app/js/11-view-extra.js`, `app/css/02-shell.css`, `app/css/05-pages.css`, `app/css/12-world-studio.css`）**：
  - 百科图鉴由统一白卡片升级为分类型博物馆策展网格（人物 3:4 立绘、地点 16:9 地标横幅、势力徽章卡、器物/法则/事件色带铭牌）。
  - 角色图鉴新增多参考立绘切换条及所属势力、地点、持有器物与出场章节双向直达；势力格局升级为横幅卡与圆形头像成员芯片；能力法则升级为阶位碑刻网格 + 世界铁律铭牌；关系图谱采用弧线分流、圆形头像与单点聚焦模式；大纲、剧情树、写作状态台账与时间线全线接入跨模块点击直达。
- **生图工作台升级与博物馆级离线 HTML 展示站（`app/js/02i-image-gen.js`, `app/js/12c-world-export.js`, `app/js/i18n-en.js`, `dev/tests/inkstone-ecosystem-redesign.test.cjs`）**：
  - 生图弹窗集成折叠式模型端点内联配置、参考图一致性锚点锁定、局部重绘/光影变体快捷芯片及全书视觉资产库一键复用（支持传参 `referenceImage` 且在 400 不支持时优雅降级并脱敏密钥）。
  - 导出 HTML 展示站自动内联本地图片为 base64（脱离本地服务器亦可离线完整打开），内置冷银轻科幻暗色/素宣双模式、3D 书封展台、角色多图切换胶片卷、含势力投影与轨迹播放的城市舆图及可调字号插画正文阅读器，并补齐中英双语词条与 4 项新增单测。

### 2026-12-10（第二轮）— Inkstone 3.1 顶部杂志报头、杂志封面总览、游戏角色海报展示台与全屏悬浮舆图重构
- **空间与信息架构重塑（`app/index.html`, `app/css/00-tokens.css`, `app/css/02-shell.css`, `app/css/11-agent.css`, `app/css/99-responsive.css`, `app/js/09-app.js`）**：
  - 移除传统 SaaS 左侧边栏与双顶栏，统一为 **杂志式顶部报头（Masthead）**：书封篆刻标 + 作品切换器 + 极简底线分页（总览 / 灵感工坊 / 专业精调 / 世界观 / 大纲 / 写作 / 审校 / 更多浮动菜单）+ 快捷搜索/语言/主题/AI 助手；窄屏（≤760px）自动演化为 **底部 Studio Dock** 停靠栏。
- **数字杂志封面总览跨页（`app/js/04-view-dash.js`, `app/css/12-world-studio.css`）**：
  - 全页改用非对称编辑部版式：左侧超大衬线主标题、行动操作与细线版记（Colophon 字数/对象/势力/大纲），右侧温润石台托起 3D 书脊质感 **2:3 立体书封展台**；下半区左侧为编号细线「火花启程」目录、手稿引用展台与章节列表，右侧为 3:4 人物群像竖卡与实时 SVG 缩略舆图。
- **游戏角色海报展示台 & 全屏悬浮舆图（`app/js/06-view-world.js`, `app/js/06b-world-studio.js`, `app/js/07-view-plan.js`, `app/js/i18n-en.js`）**：
  - 彻底移除世界观与大纲右侧冗余参谋栏；角色档案改用 **左侧 3:4 全出血海报立绘展示台 + 右侧开放式无框细线档案 + 底部人物胶片切换条**；世界舆图改用 **全屏画布 + 顶部悬浮毛玻璃 HUD + 可折叠右侧浮层详情栏**。

### 2026-12-10 — Inkstone 3.0 渐进式世界构建、可视化图谱与跨平台生态上线
- **杂志级总览与 4 门渐进式火花工坊（`app/js/04-view-dash.js`, `app/js/16b-view-quick.js`, `app/css/12-world-studio.css`）**：
  - 总览升级为 2:3 作品封面 Hero + 四门渐进式起点（「从一句话 / 一个角色 / 一段关系 / 一个法则开始」→ `openSparkWeaverDialog` AI 推演并预览勾选入库，绝不强迫先填满长表单或静默写入）。
- **视觉风格圣经与全书画风一致生图（`app/js/02j-world-ledger.js`, `app/js/02i-image-gen.js`）**：
  - 作品级 `visualStyle`（画风、主色彩、光影、时代符号、视觉避忌）与 `coverImage` 持久化，并通过 `visualStylePromptPrefix` 自动注入作品封面（`800×1200`）、角色立绘、剧情插画与世界舆图生图词。
- **独立百科图鉴互链、势力格局与舆图行动轨迹（`app/js/06-view-world.js`, `app/js/06b-world-studio.js`, `app/js/03b-ai-panel.js`, `app/js/08-view-misc.js`）**：
  - 新增 `faction`（势力）结构化对象与「势力格局」工作室（影响力分布条、势力外交 SVG、成员/据点关联、纹章生图）；百科条目点击「详情」弹出 `openEntityShowcaseModal` 双向互链图鉴（`resolveEntityBacklinks`）；世界舆图新增「势力版图」投影与「角色行动轨迹」（`resolveCharacterTrajectory`）编号路径叠加；升级 `BACKUP_REFERENCES` 支持 `factionId` 备份外键重映射。
- **交互式剧情树、平行分支与写作区联动（`app/js/07-view-plan.js`, `app/js/05-view-write.js`, `app/js/14-cmdk.js`）**：
  - 大纲页支持「结构列表 / 剧情树与平行分支」双视图，并排呈现主线脉络与多条 `plotBranches` What-If 分支，支持节点分岔、AI 分支走向推演与确认合并主线；写作区状态台账抽屉整合立绘缩略图、势力标签、外貌锚点与快速生图。
- **跨平台生态导出与展示站（`app/js/12c-world-export.js`, `app/js/12-export.js`, `app/index.html`, `app/js/i18n-en.js`）**：
  - 新增单文件交互式 **HTML 世界展示站**（`buildWorldShowcaseHTML`，含搜索、日/夜切换、内置地图、势力与正文试读）、**角色图鉴 HTML**（`buildCharacterSheetHTML`）、**设定集 Markdown**、**SillyTavern World Info JSON**，以及完整符合 `chara_card_v2` 规范与 PNG `tEXt` `chara` 块 CRC32 校验的 **酒馆角色卡 V2 (JSON / PNG)**，并补齐 180+ 条英文翻译与单测/真机验证。

### 2026-12-09 — Inkstone 2.0 自由词条工坊 · 可视化世界观 · 视觉生图全面上线
- **自由词条拼装工坊（`app/js/02h-story-kits.js`, `app/js/16b-view-quick.js`, `app/js/15-generation-engine.js`, `app/css/09-generation.css`）**：
  - 新增 6 维二级分类词条混搭器（支持跨题材叠加如「极寒冰河 + 都市异能 + 消费返现系统 + 精神念力」），每个维度底部内置独立「+ 自定义词条」输入框，配齐实时故事配方栏与可折叠 18 套爆款灵感库，全量注入 `traitMixerBrief`。
- **世界状态台账与能力体系引擎（`app/js/02j-world-ledger.js`, `app/js/01-store.js`, `app/js/02-ai.js`）**：
  - 支持力量阶位与单位换算表、特殊设定关系网、分章节区间人物状态/数值/能力/持有物快照解析（`resolveCharacterSnapshotAtChapter`）、物品流转时间轴与唯一物品冲突检测（`resolveItemOwnershipTimeline`、`auditWorldLedgerConsistency`），并在 `buildNovelContext` 自动注入第 N 章精准世界/人物校验快照；同步升级 `BACKUP_REFERENCES` 保证备份恢复外键精确重映射。
- **可视化世界观工作室（`app/js/06-view-world.js`, `app/js/06b-world-studio.js`, `app/css/00-tokens.css`, `app/css/12-world-studio.css`）**：
  - 6 大子模块标签页：`设定总览`、`角色专属档案`（3:4 立绘、基础数值条+五维雷达图、时间线切面滑块、分章持有物台账）、`能力与特殊设定`（阶位对照表+可导出 SVG 关系图）、`世界舆图`（素宣古图/战术沙盘/暗夜星图/AI 绘卷 4 种风格、拖拽调整坐标、路线连通、绑定章节与角色）、`物品流转`（分章归属图+流转链路）、`人物关系网`（立绘节点与色彩连线）。
- **AI 视觉生图与写作/大纲/总览联动（`app/js/02i-image-gen.js`, `app/js/08-view-misc.js`, `app/js/05-view-write.js`, `app/js/05b-write-ai.js`, `app/js/07-view-plan.js`, `app/js/04-view-dash.js`, `app/js/i18n-en.js`）**：
  - 新增兼容火山方舟 Image 2.6 / Seedream 与 OpenAI `/images/generations` 的视觉生图配置与压缩弹窗（离线绝不伪造假图，支持本地图片上传fallback，密钥仅存本地 `settings['imageAi']` 绝不导出）；写作页支持章节地点绑定、「状态台账」浮层与「这一幕画面」剧照画廊；大纲与总览同步打通可视化世界入口与双语翻译。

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
