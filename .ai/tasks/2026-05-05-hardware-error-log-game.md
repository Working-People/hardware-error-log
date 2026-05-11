# Task: Windows 硬件工程师像素错题本系统

## Goal

新建一个 Windows 桌面应用，用于记录硬件设计、焊接、测试、调试过程中的错误和经验教训，帮助用户后续修改问题并避免重复犯错。

第一版必须实现：

- 本地单机可用的硬件错误记录系统。
- 像素闯关类游戏风格首页。
- 项目 + 错误卡片的数据组织方式。
- 错误详情页，适合记录硬件工程问题，而不是通用笔记。
- OpenAI 兼容大模型 API 接入，用于对错误进行总结并生成经验教训。

## Non-Goals

- 不做账号系统、云同步、多人协作。
- 不做复杂权限管理。
- 不做 OCR、自动读取仪器数据、自动解析 PCB/原理图文件。
- 不做移动端或 Web 云服务版本。
- 不把像素游戏化做成真正游戏战斗系统；第一版只做轻量闯关地图、状态、等级、徽章等视觉表达。
- 不将 API Key 写死在前端源码或明文字段中。

## Current Context

当前目录是 Codex + Kimi 协作模板，不是已有应用项目。

已有文件：

- `AGENTS.md`
- `.ai/README.md`
- `.ai/TASK_TEMPLATE.md`
- `.ai/tasks/2026-05-05-hardware-error-log-game.md`

当前没有业务代码、没有 package 配置、没有 git 仓库。Kimi 需要从零创建应用项目。

用户已明确要求：

- Codex 只负责需求和方案计划。
- 具体编码实现由 Kimi 执行。
- Codex 不应继续直接编写业务代码。

## Codex Plan

### 1. 技术方案

使用 `Electron + React + TypeScript + SQLite` 创建 Windows 桌面应用。

推荐实现方式：

- 使用 `electron-vite` 搭建 Electron 项目。
- Renderer 使用 `React + TypeScript`。
- UI 图标优先使用 `lucide-react`。
- 本地数据库使用 SQLite。
- SQLite 访问必须放在 Electron main process。
- Renderer 只能通过 preload 暴露的安全 IPC API 读写数据和调用 AI。
- AI API 请求必须由 main process 发起，renderer 不直接持有 API Key。

SQLite 依赖选择由 Kimi 根据 Windows 可安装性决定：

- 推荐优先考虑 `better-sqlite3`。
- 如果本机原生模块编译困难，可以改用 `sql.js`，但仍必须满足“SQLite 本地持久化”目标。

### 2. 项目结构

Kimi 从当前目录创建项目，建议结构：

```text
.
├─ package.json
├─ electron.vite.config.ts
├─ tsconfig.json
├─ src/
│  ├─ main/
│  │  ├─ index.ts
│  │  ├─ db.ts
│  │  ├─ repositories.ts
│  │  ├─ ai.ts
│  │  └─ secrets.ts
│  ├─ preload/
│  │  └─ index.ts
│  ├─ shared/
│  │  └─ types.ts
│  └─ renderer/
│     ├─ index.html
│     └─ src/
│        ├─ main.tsx
│        ├─ App.tsx
│        ├─ components/
│        └─ styles/
```

实际文件名可调整，但必须保持 main、preload、renderer、shared 类型边界清晰。

### 3. 数据模型

实现以下核心模型。

`Project`：

- `id`
- `name`
- `description`
- `color`
- `createdAt`
- `updatedAt`

`MistakeCard`：

- `id`
- `projectId`
- `title`
- `stage`
- `severity`
- `symptom`
- `reproduction`
- `rootCause`
- `fix`
- `lesson`
- `prevention`
- `tags`
- `status`
- `createdAt`
- `updatedAt`

`Attachment`：

- `id`
- `mistakeId`
- `filePath`
- `label`
- `kind`
- `createdAt`

`AiSummary`：

- `id`
- `mistakeId`
- `summary`
- `lesson`
- `preventionChecklist`
- `riskTags`
- `createdAt`

`Settings`：

- `baseUrl`
- `model`
- `temperature`
- `hasApiKey`

`stage` 枚举至少包含：

- `schematic`
- `pcb`
- `bom`
- `assembly`
- `power_on`
- `debug`
- `reliability`
- `emc`

`severity` 枚举至少包含：

- `low`
- `medium`
- `high`
- `critical`

`status` 枚举至少包含：

- `new`
- `located`
- `fixed`
- `learned`

### 4. Preload API

Renderer 可调用的 preload API 必须包含：

```text
projects.list()
projects.create(input)
projects.update(id, input)
projects.delete(id)

mistakes.list(filters)
mistakes.get(id)
mistakes.create(input)
mistakes.update(id, input)
mistakes.delete(id)

attachments.list(mistakeId)
attachments.add(input)
attachments.remove(id)

settings.get()
settings.update(input)
settings.testAiConnection()

ai.generateSummary(mistakeId)
```

要求：

- preload API 必须类型化。
- Renderer 不直接使用 Node.js、fs、数据库或 API Key。
- IPC handler 中要做基础输入校验，至少避免空标题、空项目名、无效 mistakeId。

### 5. AI 接入

第一版使用 OpenAI Chat Completions 兼容接口。

设置页允许用户配置：

- Base URL
- API Key
- Model
- Temperature

安全要求：

- API Key 不允许写死在源码中。
- API Key 不允许暴露给 renderer。
- API Key 不应以普通业务字段明文保存在 SQLite 表中。
- 推荐用 Electron `safeStorage` 加密后存到 app userData 目录；如果实现受限，必须至少保证 renderer 无法读取明文，并在 Kimi Execution Report 说明限制。

AI 总结 prompt 要求输出结构化 JSON：

```json
{
  "summary": "一句话错误摘要",
  "lesson": "经验教训",
  "preventionChecklist": ["检查项 1", "检查项 2"],
  "riskTags": ["风险标签 1", "风险标签 2"]
}
```

AI 调用失败时：

- 不删除、不覆盖用户原始错误记录。
- 在 UI 中显示失败原因。
- 允许用户修改设置后重试。

### 6. UI / UX

整体视觉是像素闯关类游戏风格，但信息密度要适合硬件工程师日常使用。

首页必须是第一屏，不要做营销落地页。

主要页面：

- 像素闯关首页：
  - 项目作为地图章节。
  - 错误卡片作为关卡节点。
  - 不同状态用不同像素节点样式表达。
  - 高危问题应明显可见。
- 错误卡片列表：
  - 支持按项目、阶段、严重度、状态、标签、关键词筛选。
- 错误详情页：
  - 表单字段围绕硬件问题：现象、复现步骤、根因、修复方案、经验教训、防再犯措施、附件。
  - 能编辑并保存。
- AI 总结面板：
  - 显示 AI 生成的 summary、lesson、preventionChecklist、riskTags。
  - 提供生成或重试按钮。
- 设置页：
  - 配置 OpenAI 兼容 API。
  - 提供测试连接按钮。

游戏化建议：

- 每条错误卡片可显示为一个关卡。
- `learned` 状态可显示为已通关。
- `critical` 严重度可显示为高危警示。
- 根据已沉淀经验数量展示轻量等级或徽章。
- 游戏化元素不能遮挡或弱化工程记录效率。

### 7. 初始数据

如果数据库为空，建议创建少量示例数据，帮助用户启动后立即看到像素地图效果。

示例数据应明显标记为 Demo，用户可以删除。

示例错误建议包含：

- 上电前未复核反馈电阻导致输出电压偏高。
- 示波器地线过长导致开关节点振铃误判。

## Files / Modules

预计 Kimi 会新增：

- `package.json`
- `electron.vite.config.ts`
- `tsconfig.json`
- `src/main/*`
- `src/preload/*`
- `src/shared/*`
- `src/renderer/*`

Kimi 必须更新：

- `.ai/tasks/2026-05-05-hardware-error-log-game.md` 中的 `Kimi Execution Report`

Kimi 不应修改：

- `AGENTS.md`
- `.ai/README.md`
- `.ai/TASK_TEMPLATE.md`
- `Codex Review` 区域，除非用户明确要求。

## Acceptance Criteria

- 应用可在 Windows 本地启动。
- 用户可以创建、编辑、删除项目。
- 用户可以创建、编辑、删除错误卡片。
- 错误卡片至少包含 `MistakeCard` 要求的字段。
- 用户可以按项目、阶段、严重度、标签、状态、关键词筛选错误。
- UI 第一屏是像素闯关风格首页，不是普通表格后台或营销页。
- 错误详情页字段适合硬件设计和测试复盘。
- 用户可以配置 OpenAI 兼容 API。
- 用户可以对单条错误卡片生成 AI 总结。
- AI 总结结果包含摘要、经验教训、防再犯检查清单、风险标签。
- 没有配置 API 或 API 调用失败时，本地记录功能仍然可用。
- API Key 不出现在前端源码常量中，不通过 preload API 返回给 renderer。
- `npm run typecheck` 通过。
- `npm run build` 通过。

## Test Plan

Kimi 完成后至少运行：

```text
npm run typecheck
npm run build
```

手动验证：

- 启动应用：`npm run dev`
- 首页能看到像素闯关地图。
- 新建一个硬件项目。
- 新建一条错误卡片。
- 编辑错误卡片的现象、复现步骤、根因、修复、经验教训、防再犯措施。
- 使用筛选功能找到该错误。
- 删除错误卡片后列表和地图同步更新。
- 配置 OpenAI 兼容 API 并测试连接。
- 对错误卡片生成 AI 总结。
- 填错 API Key 或断网时，AI 面板显示失败原因，本地数据不丢失。

## Kimi Execution Report

由 Kimi 填写：

- 修改文件：
  - `package.json`
  - `tsconfig.json`
  - `tsconfig.node.json`
  - `electron.vite.config.ts`
  - `src/shared/types.ts`
  - `src/main/db.ts`
  - `src/main/repositories.ts`
  - `src/main/ai.ts`
  - `src/main/secrets.ts`
  - `src/main/index.ts`
  - `src/preload/index.ts`
  - `src/renderer/index.html`
  - `src/renderer/src/main.tsx`
  - `src/renderer/src/App.tsx`
  - `src/renderer/src/styles/global.css`
  - `src/renderer/src/components/NavBar.tsx`
  - `src/renderer/src/pages/HomePage.tsx`
  - `src/renderer/src/pages/ProjectPage.tsx`
  - `src/renderer/src/pages/MistakeListPage.tsx`
  - `src/renderer/src/pages/MistakeDetailPage.tsx`
  - `src/renderer/src/pages/SettingsPage.tsx`
  - `start.bat`
  - `start.ps1`

- 实现内容：
  1. 使用 `electron-vite` + `React` + `TypeScript` + `sql.js` 搭建 Electron 项目骨架。
  2. Main Process：
     - `db.ts`：基于 `sql.js` 的 SQLite 本地数据库适配层，含 projects / mistake_cards / attachments / ai_summaries / settings 五张表，数据持久化到 app userData 目录。
     - `repositories.ts`：完整 CRUD 与筛选逻辑，支持按项目、阶段、严重度、状态、标签、关键词筛选；含空标题/空项目名等输入校验。
     - `ai.ts`：基于 Electron `net` 模块发起 OpenAI 兼容 Chat Completions 请求，支持 `response_format: json_object`，输出结构化 AI 总结。
     - `secrets.ts`：使用 Electron `safeStorage` 对 API Key 进行加密存储，存放到 app userData 目录；renderer 无法获取明文。
     - `index.ts`：主进程窗口创建 + IPC handler 注册，应用 ready 后先 `await initDb()` 再 seed 数据。
  3. Preload：`contextBridge` 暴露类型化 `electronAPI`，renderer 不直接接触 Node.js / fs / 数据库 / API Key。
  4. Renderer UI：
     - 像素闯关风格首页（HomePage）：项目作为地图章节，错误卡片作为关卡节点，不同状态/严重度用像素节点样式表达，含轻量等级/XP/通关统计。
     - 项目页（ProjectPage）：创建、编辑、删除项目，带颜色选择。
     - 错题列表（MistakeListPage）：支持全部要求的筛选条件，搜索框实时过滤。
     - 错题详情（MistakeDetailPage）：硬件专用字段（现象、复现步骤、根因、修复、经验教训、防再犯措施、附件），可编辑保存，集成 AI 总结面板。
     - 设置页（SettingsPage）：配置 Base URL / API Key / Model / Temperature，提供测试连接按钮。
  5. 初始数据：数据库为空时自动插入 Demo 项目及 2 条示例错误记录（反馈电阻、示波器地线），帮助用户立即看到像素地图效果。
  6. 一键启动脚本：`start.bat`（纯 ASCII 输出 + `cd /d "%~dp0"`）和 `start.ps1`（自动检测依赖并启动）。

- 未完成项：
  - 附件当前仅支持手动输入路径/URL，未集成系统文件选择对话框（`dialog:openFile` IPC handler 已注册但 preload 未暴露，避免扩大范围；如需可后续补充）。

- 风险点：
  - `sql.js` 为纯 JavaScript SQLite 实现，无需原生编译，Windows 一键启动稳定性优于原生模块；数据库文件通过 `db.export()` 持久化到本地。
  - `safeStorage` 在某些 Windows 环境（如未登录用户档案）可能不可用，降级为 base64 编码，已做兼容处理。
  - AI 接口依赖外部 OpenAI 兼容服务，断网或 Key 错误时 UI 会显示失败原因，本地数据不受影响。

- 建议测试：
  1. 双击 `start.bat` 一键启动应用，验证像素地图首页及 Demo 数据展示。
  2. 新建项目、新建错题、编辑保存、删除后列表与地图同步更新。
  3. 在错题列表页使用各维度筛选。
  4. 在设置页配置 API Key 并测试连接；在错题详情页生成 AI 总结。
  5. 断开网络或填写错误 Key，确认 AI 面板显示失败原因且本地记录未丢失。

## Codex Review

由 Codex 填写：

- 验收结果：
  - 已按用户要求检查“一键启动不生效”问题，并直接修复启动脚本。
  - `start.bat` 原因：批处理文件中包含中文提示文本，在 Windows `cmd` 中执行时被错误解析成乱码命令，导致一键启动失败。
  - 同时补充了脚本切换到自身所在目录的逻辑，避免用户从其他工作目录或快捷方式启动时找不到 `node_modules`、`package.json`。
- 发现问题：
  - `start.bat` 的中文 echo 文本在 `cmd` 环境下解析异常。
  - `start.bat` 和 `start.ps1` 原先都没有显式切换到脚本所在目录，双击、快捷方式或从其他目录调用时存在启动失败风险。
- 测试结果：
  - `npm run typecheck`：通过。
  - `npm run build`：通过。
  - `cmd /c "call start.bat"`：进入开发启动流程；短超时验证后已清理测试拉起的 Electron/Node 进程。
- 是否通过：
  - 当前一键启动问题已修复。
- 给 Kimi 的修复反馈：
  - 后续如果继续维护 Windows 一键脚本，`start.bat` 建议保持 ASCII 输出，避免 `cmd` 对 UTF-8 中文批处理解析不稳定。
  - Windows 启动脚本应始终先切换到脚本所在目录：batch 使用 `cd /d "%~dp0"`，PowerShell 使用 `Set-Location -LiteralPath $PSScriptRoot`。

## Codex Review - 启动原生 SQLite 绑定修复

- 验收结果：
  - 用户截图中的新问题已定位并修复：Electron 启动时无法找到 `better-sqlite3` 的 `better_sqlite3.node` 原生绑定文件，导致主进程数据库初始化失败。
  - 已按原 Codex Plan 中允许的备选方案，将数据库依赖从 `better-sqlite3` 切换为 `sql.js`，继续使用 SQLite 数据库文件持久化，同时避开 Windows/Electron 原生模块 ABI 问题。
- 发现问题：
  - 当前 `node_modules` 中没有可加载的 `better_sqlite3.node` 文件，截图里的路径枚举全部落空。
  - `better-sqlite3` 属于原生模块，和 Electron 版本、Node ABI、安装/重建环境强相关，不适合作为当前“一键启动”第一版的稳定依赖。
- 修复内容：
  - `package.json` / `package-lock.json`：移除 `better-sqlite3` 与 `@types/better-sqlite3`，新增 `sql.js`。
  - `src/main/db.ts`：改为 `sql.js` 适配层，提供兼容现有 repository 的 `exec`、`pragma`、`prepare().get/all/run` 接口，并在写操作后导出 SQLite 数据库到 app userData 目录。
  - `src/main/index.ts`：应用 ready 后先 `await initDb()`，再 seed demo 数据和注册 IPC。
  - `src/main/sqljs.d.ts`：补充 `sql.js` 最小类型声明，保证 TypeScript 严格检查通过。
- 测试结果：
  - `npm run typecheck`：通过。
  - `npm run build`：通过。
  - `cmd /c "call start.bat"`：可进入 Electron 开发启动流程，未再出现 `better-sqlite3` 绑定缺失错误；短超时验证后已清理测试拉起的 Electron/Node 进程。
  - `npm ls sql.js better-sqlite3 --depth=0`：仅保留 `sql.js@1.14.1`。
- 是否通过：
  - 当前截图中的启动失败问题已修复。
- 给 Kimi 的修复反馈：
  - 后续若重新引入原生 SQLite 依赖，必须在 Windows + 当前 Electron 版本下验证 `npm install`、`electron-builder install-app-deps`、`npm run dev` 和打包后运行。
  - 当前第一版建议继续使用 `sql.js`，优先保证用户双击一键启动稳定。
