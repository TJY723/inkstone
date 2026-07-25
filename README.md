# 法则书房 · 本地长篇小说创作系统

法则书房是一个本地优先的中文长篇小说创作工作区。它把世界书、人物长期档案与当前状态、法则网络、组织、时间线、伏笔、章节正文和 AI 候选分开保存，重点解决长篇创作中的设定遗忘、角色越权知情、时间线冲突和 AI 幻觉。

AI 生成内容永远先进入候选或待确认区；只有作者明确确认后才会写入正史数据库。

## 功能概览

- 创意中枢：输入零散想法或导入 `.txt`、`.md`、`.json`，拆分为多个结构化实体。
- 正史世界书：区分正史、猜想、作者秘密、读者可见范围、版本与废弃状态。
- 人物系统：长期档案、当前状态、知识边界、关系和个人时间线分开管理。
- 法则与能力：规则节点、关系网络、推导器、限制、代价和战力预检。
- 组织系统：档案、结构、成员、资源、关系、状态和组织时间线。
- 时间线：世界、人物、组织事件与一致性规则。
- 章节工作台：自动保存、快照、版本恢复、上下文包和写后待确认提取。
- DeepSeek 网关：兼容 OpenAI Chat Completions 接口，可按任务角色配置模型。
- 备份迁移：完整 JSON、Markdown、世界书、人物卡、时间线、自动备份和恢复预览。
- 干净发布：生成不含小说内容、密钥、日志和本地路径的 GitHub 模板。

功能截图建议放在 `docs/screenshots/`；发布包不会包含本机调试截图。

## 技术栈

- Next.js 15 / React 19 / TypeScript
- SQLite / better-sqlite3 / Drizzle ORM
- Zod 结构化 JSON 校验
- Tailwind CSS 与本地组件样式
- Node.js 内置测试运行器

## 本地安装

需要 Node.js 20 或更高版本。

```bash
npm install
npm run db:migrate
npm run dev
```

浏览器打开 `http://localhost:3000`。

生产构建：

```bash
npm run build
npm run start
```

## 数据库初始化

默认数据库位于 `data/fazeshufang.db`，该目录已被 `.gitignore` 忽略。首次执行 `npm run db:migrate` 时：

1. 如果存在 `templates/empty-system.sqlite`，从经过验证的空白系统数据库初始化。
2. 继续应用 `drizzle/` 中尚未执行的迁移。
3. 不自动写入示例小说、人物、章节、时间线或创意历史。

演示 Seed 只能通过 `npm run seed:demo` 手动执行，不能用于个人正式数据库。

## DeepSeek API 配置

复制示例环境文件：

```bash
copy .env.example .env.local
```

在 `.env.local` 中填写：

```dotenv
DEEPSEEK_API_KEY=你的本机密钥
```

也可以在“AI 设置”页面保存和测试密钥。密钥只应存在于本机 `.env.local`，不会写入数据库、项目导出、备份或发布包。不要提交 `.env.local`。

没有 API Key 时，世界书、人物、时间线、章节、导入导出、备份和本地创意分类仍可使用；只有 AI 扩展与生成不可用。

## 首次使用

首次打开干净系统会显示向导：

1. 了解本地优先和人工确认原则。
2. 创建项目，最低只需项目名称。
3. 选择立即配置 DeepSeek 或稍后配置。
4. 在创意中枢输入第一个想法，或导入外部 GPT 资料。
5. 按“世界观 → 人物 → 能力 → 组织 → 历史 → 大纲 → 时间线 → 写作”的建议顺序工作；该顺序不强制。

也可导入 `templates/empty-project-template.json` 创建新项目。

## 创意中枢

主页“项目总览”顶部即为创意中枢。

处理模式：

- 快速归档：只分类与摘要。
- 智能补全：保留作者主干并补足缺失字段，默认模式。
- 深度设计：生成稳妥、戏剧性、高潜力三个方向。
- 头脑风暴：保存为未确认灵感。
- 仅检查：检查矛盾、强度、限制、重复和剧情价值。
- 直接导入解析：拆分外部对话、人物卡、世界观和大纲。

标准流程：

1. 永久保存原始输入和修订版本。
2. 拆分实体并标记明确事实、锁定主干、缺失字段、假设和冲突。
3. 生成可比较、可逐字段接受、编辑、锁定、删除或合并的候选。
4. 自动建议世界书、人物、法则、组织、时间线、大纲、伏笔等目标。
5. 运行正史、关联 ID、重复实体和一致性预审。
6. 作者确认后批量写入，创建版本与双向“同源创意”关联。
7. 如需撤销，可整批回滚。

DeepSeek 返回必须通过 Zod 结构校验。代码围栏会自动剥离，空响应或格式错误会重试；最终失败时保留原始输入、错误和原始响应。

## 世界书、生成器与时间线

- 世界书用于确认正史；锁定记录修改前会展示影响范围。
- 人物、法则、组织生成器采用“骨架 → 锁定字段 → 候选 → 比较 → 预检 → 确认写入”流程。
- 人物长期设定不得与动态伤势、位置、情绪或知识状态混用。
- 世界、人物和组织时间线分别存储，并由一致性引擎检查因果、位置、能力、物品和死亡状态。
- 外部总编导入、写后提取和创意中枢结果都先进入待确认区。

## 章节写作流程

- 写作前：按大纲、视角、人物、地点、法则、伏笔、前置事件和知识边界生成最小上下文包。
- 写作中：AI 输出以候选、Diff 或新版本出现，不覆盖正文。
- 写作后：摘要、事实、人物状态、关系、能力、时间线和伏笔变化逐条确认后入库。

所有文风建议都可忽略；系统不会强迫作者采纳。

## 数据备份与导入导出

“项目与备份”页面支持：

- 完整项目 JSON 导出与导入前校验。
- 全书、单卷、单章 Markdown。
- 世界书、人物卡、人物时间线、世界时间线、组织档案与组织时间线。
- 手动备份、自动备份、保留数量、恢复前预览和校验和检查。

备份位于本机运行数据目录，不应上传 GitHub。

## 安全清空与空白模板

危险命令必须显式确认。

安全清空小说内容但保留系统功能和本机 AI 配置：

```powershell
$env:CONFIRM_CLEAN_RESET="YES"
npm run reset:content
Remove-Item Env:CONFIRM_CLEAN_RESET
```

生成空白项目 JSON 和全新空白数据库：

```powershell
$env:CONFIRM_CLEAN_RESET="YES"
npm run create:empty-template
Remove-Item Env:CONFIRM_CLEAN_RESET
```

生成 GitHub 干净副本和 ZIP：

```powershell
$env:CONFIRM_CLEAN_RESET="YES"
npm run package:clean
Remove-Item Env:CONFIRM_CLEAN_RESET
```

验证发布目录：

```bash
npm run verify:clean-package
```

生成物：

- `templates/empty-project-template.json`
- `templates/empty-system.sqlite`
- `releases/novel-studio-clean-template/`
- `releases/novel-studio-clean-template.zip`

打包会检查环境文件、API Key、Bearer Token、私钥、用户名、绝对路径、旧 SQLite、上传、日志、缓存、备份和 AI 调用记录。打包前后还会比较正式数据库与 `.env.local` 的 SHA-256，确保打包没有修改当前项目。

## 质量检查

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

测试使用独立临时 SQLite，不写入正式数据库。

## 贡献代码

1. 从干净模板创建分支。
2. 不提交 `.env.local`、数据库、备份、上传、日志或私人小说资料。
3. 数据结构变化必须新增迁移，不能修改已发布迁移。
4. 新 AI 能力必须保留人工确认和失败原文。
5. 提交前运行全部质量检查与 `npm run verify:clean-package`。

## 已知限制

- 本轮创意中枢的本地离线模式以关键词分类和最小候选为主，高质量扩展仍依赖兼容的 DeepSeek 接口。
- 创意候选可编辑、锁定、合并和整批回滚；单字段 AI 重生成仍主要由人物、法则和组织生成器提供。
- 当前为单机、单用户、本地 SQLite 架构，不提供实时多人协作。
- 语音转文字仅保留产品入口规划，尚未接入本地语音模型。

## 开源协议

[MIT](LICENSE)
