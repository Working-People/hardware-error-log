# Task: V1.1 修复附件打开问题

## Goal

修复当前 Codex Review 中指出的附件打开 bug，使附件能按附件 id 正确打开。

本任务是 V1.1 稳定化任务的收尾修复。Kimi 必须先完成本任务，再开始后续 V1.2 功能。

## Non-Goals

- 不修改附件 UI。
- 不重构附件模块。
- 不新增附件字段。
- 不修改 `start.bat` / `start.ps1`。
- 不重新引入 `better-sqlite3`。

## Current Context

当前 `.ai/tasks/2026-05-10-v1-1-stability-workflow.md` 的 Codex Review 标记为不通过。

发现的问题：

- `src/main/index.ts` 的 `attachments:open` IPC handler 接收的是附件 id。
- 当前实现调用 `listAttachments(id)`，这会把附件 id 当作 `mistakeId` 查询。
- `listAttachments` 的 SQL 是按 `mistake_id = ?` 查询，所以多数情况下会返回“附件不存在”。

当前目录不是 git 仓库，验收不能依赖 `git diff`。

## Codex Plan

### 1. 增加按附件 id 查询方法

在 `src/main/repositories.ts` 新增：

```ts
export function getAttachment(id: number): Attachment | null
```

SQL 必须使用：

```sql
SELECT * FROM attachments WHERE id = ?
```

返回值：

- 查询到附件时返回 `fromDbAttachment(row)`。
- 查询不到时返回 `null`。

### 2. 修复 `attachments:open` handler

在 `src/main/index.ts`：

- 从 repositories import `getAttachment`。
- 修改 `ipcMain.handle('attachments:open', ...)`：
  - 使用 `getAttachment(id)` 查询单个附件。
  - 如果附件不存在，返回 `{ success: false, message: '附件不存在' }`。
  - 如果附件路径为空，返回 `{ success: false, message: '附件路径为空' }`。
  - `http://` / `https://` 开头的路径使用 `shell.openExternal(filePath)`。
  - 其他路径使用 `shell.openPath(filePath)`。
  - `shell.openPath` 返回非空字符串时，返回 `{ success: false, message: '打开失败: ...' }`。
  - 成功时返回 `{ success: true, message: '已打开' }`。

### 3. 保持现有边界

- Renderer 继续只调用 `window.electronAPI.attachments.open(id)`。
- 不直接暴露 Node、fs、shell 给 renderer。
- 不改附件列表和详情页 UI。

## Files / Modules

Kimi 预计修改：

- `src/main/repositories.ts`
- `src/main/index.ts`
- `.ai/tasks/2026-05-10-v1-1-fix-attachment-open.md` 的 `Kimi Execution Report`

Kimi 不应修改：

- `AGENTS.md`
- `.ai/README.md`
- `.ai/TASK_TEMPLATE.md`
- `package.json` 中 SQLite 依赖方向
- `src/renderer/*`，除非发现现有调用参数不是附件 id

## Acceptance Criteria

- `attachments:open` 不再调用 `listAttachments(id)`。
- 本地文件附件可以通过应用按钮打开。
- URL 附件可以通过应用按钮调用外部浏览器打开。
- 附件不存在时返回明确失败信息。
- 空路径附件返回明确失败信息。
- `npm run typecheck` 通过。
- `npm run build` 通过。

## Test Plan

Kimi 必须运行：

```text
npm run typecheck
npm run build
```

建议手动验证：

- 添加一个本地文件附件，点击打开。
- 手动输入一个 `https://` URL 附件，点击打开。
- 删除附件后确认不能再打开该附件。

## Kimi Execution Report

由 Kimi 填写：

- 修改文件：
  - `src/main/repositories.ts`
  - `src/main/index.ts`

- 实现内容：
  1. 在 `repositories.ts` 新增 `getAttachment(id)`，SQL 为 `SELECT * FROM attachments WHERE id = ?`。
  2. 在 `index.ts` 修复 `attachments:open` handler，改用 `getAttachment(id)` 按附件 id 查询单个附件，不再错误地将附件 id 当作 `mistakeId` 传入 `listAttachments`。
  3. 保持打开策略不变：URL → `shell.openExternal`，本地路径 → `shell.openPath`。

- 未完成项：
  - 无。

- 风险点：
  - 无。

- 建议测试：
  1. 添加本地文件附件，点击打开按钮，确认由系统默认程序打开。
  2. 手动输入 URL 附件，点击打开按钮，确认调用外部浏览器。
  3. 删除附件后确认不能再打开。

## Codex Review

### 2026-05-10 Codex Review

- 验收结果：通过。
- 发现问题：未发现本任务范围内的阻塞问题。`src/main/repositories.ts` 已新增 `getAttachment(id)`，`src/main/index.ts` 的 `attachments:open` 已按附件 id 查询单条附件，不再把附件 id 误传给 `listAttachments(mistakeId)`。
- 测试结果：
  - `npm run typecheck`：通过。
  - `npm run build`：通过。
  - `cmd /c "call start.bat"`：进入 Electron 启动流程；命令因桌面应用保持运行而超时，未出现 better-sqlite3 原生绑定错误。
- 是否通过：通过。
- 给 Kimi 的修复反馈：无。

由 Codex 填写：

- 验收结果：
- 发现问题：
- 测试结果：
- 是否通过：
- 给 Kimi 的修复反馈：
