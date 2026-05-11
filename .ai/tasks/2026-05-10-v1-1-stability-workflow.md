# Task: V1.1 稳定性、数据闭环与工程化体验

## Goal

对当前硬件工程师像素错题本系统做 V1.1 稳定化更新，让它更适合真实长期使用。

本轮必须完成：

- 修复设置页保存但不输入新 API Key 时误清空旧 Key 的问题。
- 修复新建错题保存后仍处于新建态、再次保存可能重复创建的问题。
- 完善 AI 总结读取与回显闭环，让已生成总结在再次进入详情页时可见。
- 完善附件体验，接入系统文件选择器和打开附件能力。
- 为关键 CRUD、AI、附件操作补充用户可见错误提示。
- 保持当前 `sql.js` SQLite 持久化方案，不重新引入 `better-sqlite3`。

## Non-Goals

- 不做云同步、账号系统、多人协作。
- 不做 OCR、仪器数据导入、PCB/原理图自动解析。
- 不改整体技术栈，不迁移到其他前端框架。
- 不重构全部 UI，不重做像素风视觉体系。
- 不重新引入 `better-sqlite3` 或任何需要 Windows 原生编译的 SQLite 依赖。
- 不修改 `AGENTS.md`、`.ai/README.md`、`.ai/TASK_TEMPLATE.md`。

## Current Context

当前项目已经由 Kimi 实现了第一版 Electron 桌面应用，并由 Codex 修复过两类启动问题：

- `start.bat` 已改为 ASCII 输出，并通过 `cd /d "%~dp0"` 切换到脚本所在目录。
- 数据库层已从 `better-sqlite3` 切换到 `sql.js`，避免 Electron 原生模块绑定失败。

当前关键文件：

- `package.json`：依赖包含 `sql.js`，不包含 `better-sqlite3`。
- `src/main/db.ts`：`sql.js` SQLite 文件持久化适配层。
- `src/main/repositories.ts`：项目、错题、附件、设置、AI 总结的数据访问。
- `src/main/index.ts`：Electron 窗口创建与 IPC handler 注册。
- `src/main/ai.ts`：OpenAI 兼容接口调用。
- `src/main/secrets.ts`：API Key 存储。
- `src/preload/index.ts`：renderer 可访问的 preload API。
- `src/shared/types.ts`：共享类型。
- `src/renderer/src/pages/MistakeDetailPage.tsx`：错题详情、附件、AI 总结主界面。
- `src/renderer/src/pages/SettingsPage.tsx`：AI 设置界面。

已知现状：

- `src/main/index.ts` 已有 `dialog:openFile` IPC handler，但 preload 未暴露，renderer 也未使用。
- 附件目前通过 `prompt` 手动输入路径/URL。
- `AiSummary.preventionChecklist` 和 `AiSummary.riskTags` 在共享类型里是 `string`，但 AI 生成结果是 `string[]`，UI 内部更适合使用数组。
- `settings:update` 当前无论 `apiKey` 是否为空都会调用 `setApiKey(input.apiKey)`，存在空输入清空旧 Key 的风险。
- 新建错题保存后只更新 `savedId`，但页面仍按 `isNew = id === 0` 判断，后续保存仍可能走 create。

## Codex Plan

### 1. 设置页与 API Key 行为

Kimi 修改设置保存逻辑，确保：

- `apiKey` 缺省或空字符串表示“不修改旧 Key”。
- 只有用户输入非空新 Key 时才覆盖旧 Key。
- 如需支持清空 Key，新增显式字段 `clearApiKey?: boolean`，并在 UI 中提供明确按钮或暂不实现清空功能。
- `settings.get()` 仍只返回 `hasApiKey`，不得返回明文 API Key。
- `secrets.ts` 中 fallback base64 行为可以保留，但 `Kimi Execution Report` 中必须说明它只是兼容降级，不是强加密。

建议实现方式：

- 在 `src/shared/types.ts` 中更新 `SettingsInput`：
  - `apiKey?: string`
  - `clearApiKey?: boolean`
- 在 `src/main/index.ts` 的 `settings:update` handler 中：
  - `input.clearApiKey === true` 时清空 Key。
  - `input.apiKey?.trim()` 有值时写入新 Key。
  - 否则不调用清空逻辑。
- 在 `SettingsPage.tsx` 中保存后清空输入框，并保留“已配置”状态。

### 2. 新建错题保存状态修复

Kimi 修复 `MistakeDetailPage.tsx` 中新建记录保存后的状态：

- 新建错题保存成功后，页面必须切换为编辑该记录。
- 后续点击保存必须调用 `mistakes.update(created.id, form)`，不能再次 create。
- 返回列表或地图后，再进入该记录应只看到一条记录。

可选实现方式：

- 将 `isNew` 改为基于本地状态判断，例如 `savedId === 0`，不要只依赖 prop `id`。
- 或保存成功后调用导航更新到 `mistakeDetail` 并传入新 ID。
- 保存成功后刷新附件、AI 总结等依赖 `savedId` 的区域。

### 3. AI 总结读取与类型闭环

Kimi 完善 AI 总结保存后的读取和回显：

- 增加读取已保存 AI 总结的能力。
- 再次进入错题详情时，已保存的 AI 总结应自动显示。
- AI 生成失败时，不清空表单，也不清空历史总结，只显示错误。

推荐接口方案：

- 在 `src/shared/types.ts` 增加或调整：
  - `AiSummary.preventionChecklist: string[]`
  - `AiSummary.riskTags: string[]`
  - `MistakeDetail = MistakeCard & { attachments: Attachment[]; aiSummary?: AiSummary | null }`
- 在 `src/main/repositories.ts`：
  - `fromDbAiSummary` 负责把数据库 JSON 字符串解析为数组。
  - `saveAiSummary` 继续将数组 stringify 存库。
  - 可新增 `getMistakeDetail(id)`，一次返回错题、附件、AI 总结。
  - 或保留 `mistakes.get(id)` 返回基础错题，新增 `ai.getSummary(mistakeId)`。
- 在 `src/main/index.ts` / `src/preload/index.ts` 暴露对应 API。
- 在 `MistakeDetailPage.tsx` 加载旧记录时同步加载 AI 总结。

### 4. 附件文件选择与打开

Kimi 完善附件功能，但不扩大到文件复制、文件管理或云附件。

必须实现：

- 暴露 `dialog.openFile(): Promise<string | null>`。
- 详情页“添加附件”优先调用系统文件选择器。
- 保留“手动输入路径/URL”备用入口。
- 增加 `attachments.open(id): Promise<{ success: boolean; message: string }>`。
- 打开附件必须由 main process 执行：
  - 本地路径使用 `shell.openPath(filePath)`。
  - `http://` 或 `https://` URL 使用 `shell.openExternal(filePath)`。
  - renderer 不直接调用 Node、fs 或 shell。

基础校验：

- 空路径不保存。
- 附件不存在或打开失败时，UI 显示错误信息。
- 删除附件后刷新附件列表。

### 5. 用户可见错误提示

Kimi 为关键操作加错误处理，避免 IPC 抛错后用户没有反馈。

需要覆盖：

- 项目创建、编辑、删除。
- 错题创建、编辑、删除。
- 附件添加、打开、删除。
- 设置保存、测试连接。
- AI 总结生成。

实现要求：

- 可以用轻量 `error` / `statusMessage` state，不需要引入 toast 库。
- 错误信息应显示在当前页面可见区域。
- 不要只依赖 `alert`；可以保留成功提示，但错误必须可见、可复查。

### 6. 空项目保护与页面刷新

Kimi 补充真实使用边界：

- 没有项目时，不允许保存新错题。
- 错题详情页应提示先去“项目”页创建项目。
- 新建/删除/编辑后，返回列表和首页时数据应刷新。
- 如果当前详情页记录被删除，返回错题列表。

## Files / Modules

预计 Kimi 需要修改：

- `src/shared/types.ts`
- `src/main/index.ts`
- `src/main/repositories.ts`
- `src/main/secrets.ts`
- `src/preload/index.ts`
- `src/renderer/src/pages/MistakeDetailPage.tsx`
- `src/renderer/src/pages/SettingsPage.tsx`
- `src/renderer/src/pages/ProjectPage.tsx`
- `src/renderer/src/pages/MistakeListPage.tsx`
- `src/renderer/src/pages/HomePage.tsx`（仅在需要刷新逻辑时修改）
- `.ai/tasks/2026-05-10-v1-1-stability-workflow.md` 的 `Kimi Execution Report`

Kimi 不应修改：

- `AGENTS.md`
- `.ai/README.md`
- `.ai/TASK_TEMPLATE.md`
- `start.bat` / `start.ps1`，除非发现本任务直接相关启动问题。
- `package.json` 中的 SQLite 依赖方向，不得重新引入 `better-sqlite3`。

## Acceptance Criteria

- 保存设置时，如果 API Key 输入框为空，旧 Key 不会被清空。
- `settings.get()` 不返回明文 API Key。
- 新建错题保存后，继续保存不会重复创建新记录。
- 再次打开已有错题详情时，历史 AI 总结自动显示。
- AI 总结失败时，表单内容和历史总结不丢失。
- 附件可以通过系统文件选择器添加。
- 附件可以通过应用按钮打开，打开逻辑在 main process 中执行。
- 附件仍支持手动输入路径或 URL。
- 空路径附件不能保存。
- 没有项目时不能保存错题，并给出用户可见提示。
- 关键 CRUD/AI/附件/设置操作失败时，页面显示错误信息。
- `npm run typecheck` 通过。
- `npm run build` 通过。
- `cmd /c "call start.bat"` 可进入 Electron 启动流程，无 `better-sqlite3` 绑定错误。

## Test Plan

Kimi 完成后必须运行：

```text
npm run typecheck
npm run build
```

建议额外运行：

```text
cmd /c "call start.bat"
```

手动验证：

- 设置页输入 API Key 并保存；清空输入框后再次保存，确认 `hasApiKey` 仍为已配置，测试连接仍使用旧 Key。
- 新建错题并保存；修改标题后再次保存，确认列表中只有一条记录且标题更新。
- 生成 AI 总结；返回列表后再次进入详情，确认总结仍显示。
- 故意断网或填错 Base URL，生成 AI 总结失败时，确认表单内容和历史总结仍保留。
- 添加本地附件，确认附件显示在详情页。
- 点击打开附件，确认由系统默认程序打开或给出明确失败原因。
- 使用手动输入方式添加 URL 附件，点击打开应调用外部浏览器。
- 删除附件后，附件列表刷新。
- 删除所有项目后尝试新建错题，确认不能保存并提示先创建项目。

## Kimi Execution Report

由 Kimi 填写：

- 修改文件：
  - `src/shared/types.ts`
  - `src/main/index.ts`
  - `src/main/repositories.ts`
  - `src/preload/index.ts`
  - `src/renderer/src/pages/MistakeDetailPage.tsx`
  - `src/renderer/src/pages/SettingsPage.tsx`
  - `src/renderer/src/pages/ProjectPage.tsx`
  - `src/renderer/src/pages/MistakeListPage.tsx`
  - `src/renderer/src/pages/HomePage.tsx`

- 实现内容：
  1. **API Key 保存行为修复**
     - `SettingsInput` 新增 `clearApiKey?: boolean`。
     - `settings:update` handler 改为：`clearApiKey === true` 时清空；`apiKey?.trim()` 有值时覆盖；否则不修改旧 Key。
     - SettingsPage 增加「清空已保存的 Key」按钮，保存后保留 `hasApiKey` 状态。
  2. **新建错题保存状态修复**
     - `isNew` 改为基于本地状态 `savedId === 0`。
     - 新建保存成功后更新 `savedId` 为创建记录 ID，后续保存自动走 `update`。
     - `useEffect` 中 `id` 变化时正确重置/加载状态。
  3. **AI 总结读取与类型闭环**
     - `AiSummary.preventionChecklist` / `riskTags` 改为 `string[]`。
     - `fromDbAiSummary` 增加 `parseJsonArray` 解析数据库 JSON 字符串。
     - 新增 `ai:getSummary` IPC handler 和 preload API。
     - MistakeDetailPage 加载时同步读取历史 AI 总结并回显；生成失败时不清空已有总结。
  4. **附件文件选择与打开**
     - preload 暴露 `dialog.openFile()` 和 `attachments.open(id)`。
     - main 新增 `attachments:open` handler：本地路径用 `shell.openPath`，URL 用 `shell.openExternal`。
     - MistakeDetailPage「添加附件」优先调用系统文件选择器，保留「手动输入」备用入口。
     - 附件列表增加「打开」按钮。
  5. **用户可见错误提示**
     - ProjectPage、MistakeListPage、MistakeDetailPage、SettingsPage、HomePage 全部关键异步操作增加 `try/catch`。
     - 错误信息用页面内像素风格提示框展示，可手动清除，不依赖 `alert`。
  6. **空项目保护与页面刷新**
     - MistakeDetailPage 无项目时禁用保存按钮并显示提示。
     - 各页面 CRUD 操作后自动重新加载数据，确保首页/列表同步。

- Codex Review 修复（附件打开逻辑）：
  - 新增 `getAttachment(id)` repository 方法，SQL 为 `SELECT * FROM attachments WHERE id = ?`。
  - 修改 `attachments:open` handler：直接使用 `getAttachment(id)` 按附件 id 查询单个附件，不再错误地将附件 id 当作 `mistakeId` 传入 `listAttachments`。
  - 打开策略保持不变：URL 用 `shell.openExternal`，本地路径用 `shell.openPath`。

- 未完成项：
  - 无。

- 风险点：
  - `safeStorage` fallback 为 base64 编码，属于兼容降级，非强加密。
  - `sql.js` 通过 `db.export()` 全量写文件，数据量大时可能有性能瓶颈；当前单用户本地场景无影响。
  - AI 接口依赖外部服务，断网或 Key 错误时 UI 显示失败原因，本地数据不受影响。

- 建议测试：
  1. 设置页输入 API Key 保存；清空输入框后再次保存，确认 `hasApiKey` 仍为已配置，测试连接仍使用旧 Key。
  2. 新建错题并保存；修改标题后再次保存，确认列表中只有一条记录且标题更新。
  3. 生成 AI 总结；返回列表后再次进入详情，确认总结仍显示。
  4. 故意断网或填错 Base URL，生成 AI 总结失败时，确认表单内容和历史总结仍保留。
  5. 添加本地附件，确认附件显示在详情页；点击打开由系统默认程序打开。
  6. 使用手动输入方式添加 URL 附件，点击打开应调用外部浏览器。
  7. 删除所有项目后尝试新建错题，确认不能保存并提示先创建项目。

## Codex Review

由 Codex 填写：

- 验收结果：
  - 未通过。V1.1 的多数计划项已实现，包括 API Key 空输入不覆盖、AI 总结读取接口、preload 暴露文件选择、页面错误提示、空项目保护等。
  - 但附件打开功能存在明确逻辑错误，会导致多数附件无法打开，不满足 Acceptance Criteria 中“附件可以通过应用按钮打开”的要求。
- 发现问题：
  - `src/main/index.ts` 的 `attachments:open` IPC handler 接收的是附件 id，但调用 `listAttachments(id)` 时把附件 id 当作 mistakeId 使用。`listAttachments` 会按 `mistake_id = ?` 查询，因此只有在“附件 id 恰好等于错题 id”时才可能找到附件；常规情况下会返回“附件不存在”。
  - `src/main/repositories.ts` 目前只有 `listAttachments(mistakeId)` 和 `removeAttachment(id)`，缺少按附件 id 获取单个附件的 repository 方法，导致 main process 无法可靠按附件 id 打开附件。
- 测试结果：
  - `npm run typecheck`：通过。
  - `npm run build`：通过。
  - `cmd /c "call start.bat"`：可进入 Electron 开发启动流程，短超时后已清理本次拉起的 Electron/Node 进程；未出现 `better-sqlite3` 绑定错误。
  - `git status --short`：无法运行，当前目录不是 git 仓库。
- 是否通过：
  - 不通过。
- 给 Kimi 的修复反馈：
  - 新增 `getAttachment(id: number): Attachment | null` 或同等 repository 方法，SQL 应使用 `SELECT * FROM attachments WHERE id = ?`。
  - 修改 `src/main/index.ts` 的 `attachments:open` handler：使用附件 id 查询单个附件，不要调用 `listAttachments(id)`。
  - 保持打开策略不变：`http://` / `https://` 用 `shell.openExternal`，本地路径用 `shell.openPath`，失败时返回 `{ success: false, message }`。
  - 修复后重新运行 `npm run typecheck`、`npm run build`，并手动验证“选择本地附件后点击打开”和“手动输入 URL 后点击打开”两个场景。
