## 快速开始

法则书房是一个本地优先的中文长篇小说创作系统，可用于管理世界观、人物档案、法则能力、组织、时间线、伏笔和章节正文。

AI 功能为可选功能。未配置 API Key 时，项目管理、写作、时间线、导入导出和备份功能仍可正常使用。

### 环境要求

- Node.js 20 LTS 或 22 LTS
- npm
- Windows、macOS 或 Linux
- 推荐使用 Chrome、Edge 或 Firefox

> 本项目包含 Next.js 服务端接口和本地 SQLite 数据库，不能直接部署到 GitHub Pages。

### 安装

克隆项目：

```bash
git clone https://github.com/你的用户名/你的仓库名.git
cd 你的仓库名

安装依赖：

npm install

初始化本地数据库：

npm run db:migrate

启动开发服务器：

npm run dev

浏览器打开：

http://localhost:3000
Windows 快速启动

首次使用仍需先运行：

npm install
npm run db:migrate

之后可以运行：

powershell -ExecutionPolicy Bypass -File .\scripts\launch-law-study.ps1

脚本会启动本地服务器，并自动打开浏览器。

配置 DeepSeek

复制环境变量示例文件：

Windows：

Copy-Item .env.example .env.local

macOS / Linux：

cp .env.example .env.local

编辑 .env.local：

DEEPSEEK_API_KEY=你的DeepSeek_API_Key

请勿把 .env.local、个人数据库、小说正文、备份或日志上传到 GitHub。

生产模式
npm run build
npm run start

启动后访问 http://localhost:3000。

数据存储

个人数据默认保存在：

data/fazeshufang.db

data/ 已被 Git 忽略，不会默认上传到 GitHub。更新代码前仍建议在“项目与备份”页面导出备份。

质量检查
npm run typecheck
npm run lint
npm test
npm run build
npm run verify:clean-package -- .
注意事项
这是单机、单用户、本地优先的应用。
GitHub 仅用于保存和发布源代码，不会自动运行网页。
如需在线部署，需要支持 Node.js 和持久化磁盘的服务器。
不建议直接部署到无持久化 SQLite 存储的 Serverless 平台。
AI 生成内容应经过作者确认后再写入正式设定。
License

本项目采用 MIT License。
