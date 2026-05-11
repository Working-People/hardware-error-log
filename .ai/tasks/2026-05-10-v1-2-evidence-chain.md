# Task: V1.2 附件与证据链

## Goal

把当前附件列表升级为硬件问题“证据链”，便于记录波形、PCB 截图、原理图截图、测试报告和测试条件。

本任务必须在 `2026-05-10-v1-2-knowledge-base.md` 通过 Codex 验收后再执行。

## Non-Goals

- 不复制附件文件到应用目录。
- 不做图片预览编辑器。
- 不做 OCR。
- 不解析仪器数据文件。
- 不改变错题主表单字段。

## Current Context

当前已有：

- 附件添加。
- 附件删除。
- 附件打开。
- 附件字段：`filePath`、`label`、`kind`。

当前不足：

- 附件信息不能表达测试现场上下文。
- 无法记录测试仪器、探头方式、环境、期望结果、实测结果。
- 附件类型没有统一枚举和展示。

## Codex Plan

### 1. 扩展附件模型

扩展附件字段：

```text
kind: waveform | pcb | schematic | photo | test_report | other
note
instrument
setup
environment
expected
actual
```

数据库迁移要求：

- 对旧附件保留兼容。
- 旧附件 `kind` 为空时显示为 `other`。
- 新增字段允许为空。
- 不删除旧附件数据。

### 2. 类型与 API

更新 `src/shared/types.ts`：

- 增加 `AttachmentKind`。
- 扩展 `Attachment`。
- 扩展 `AttachmentInput`。
- 新增 `AttachmentUpdateInput`。

新增或调整 preload API：

```text
attachments.update(id, input)
attachments.open(id)
dialog.openFile()
```

### 3. Repository / Main Process

在 `src/main/repositories.ts`：

- 更新 `fromDbAttachment`。
- 更新 `addAttachment`。
- 新增 `updateAttachment(id, input)`。
- 保留 `getAttachment(id)`。

在 `src/main/index.ts`：

- 注册 `attachments:update` IPC handler。
- 保持 `attachments:open` 由 main process 执行。

### 4. Renderer UI

错题详情页附件区改为证据卡片：

- 类型选择。
- 标签。
- 路径。
- 备注。
- 仪器/测试条件。
- 期望结果。
- 实测结果。
- 打开按钮。
- 保存/更新按钮。
- 删除按钮。

添加附件时：

- 支持系统文件选择器。
- 支持手动输入 URL 或路径。
- 新附件默认 `kind = other`。

展示要求：

- 附件卡片按类型显示不同标识或文字标签。
- 删除后立即刷新列表。
- 打开失败显示页面可见错误。

## Files / Modules

Kimi 预计修改：

- `src/main/db.ts`
- `src/main/repositories.ts`
- `src/main/index.ts`
- `src/preload/index.ts`
- `src/shared/types.ts`
- `src/renderer/src/pages/MistakeDetailPage.tsx`
- `.ai/tasks/2026-05-10-v1-2-evidence-chain.md` 的 `Kimi Execution Report`

Kimi 不应修改：

- `AGENTS.md`
- `.ai/README.md`
- `.ai/TASK_TEMPLATE.md`
- `start.bat` / `start.ps1`
- 知识库功能的业务逻辑，除非为了兼容类型必须小范围调整

## Acceptance Criteria

- 用户可以给附件选择类型。
- 用户可以填写备注、仪器/测试条件、期望结果、实测结果。
- 旧附件仍能正常显示，缺省类型为 `other`。
- 本地附件和 URL 附件都能打开。
- 附件可以更新。
- 删除附件后列表刷新。
- 操作失败时有页面可见错误提示。
- `npm run typecheck` 通过。
- `npm run build` 通过。

## Test Plan

Kimi 必须运行：

```text
npm run typecheck
npm run build
```

手动验证：

- 打开旧附件记录，确认仍能显示。
- 添加本地波形附件，填写测试条件。
- 添加 URL 附件，类型设为 `test_report`。
- 更新附件备注和实测结果。
- 打开本地附件和 URL 附件。
- 删除附件并确认列表刷新。

## Kimi Execution Report

由 Kimi 填写：

- 修改文件：
  - `src/main/db.ts`
  - `src/main/repositories.ts`
  - `src/main/index.ts`
  - `src/preload/index.ts`
  - `src/shared/types.ts`
  - `src/renderer/src/pages/MistakeDetailPage.tsx`

- 实现内容：
  1. **数据模型扩展**：`attachments` 表新增字段 `note`、`instrument`、`setup`、`environment`、`expected`、`actual`。
  2. **数据库迁移**：新增 `migrateAttachmentsColumns()` 函数，使用 `PRAGMA table_info(attachments)` 检查缺失列，通过 `ALTER TABLE ADD COLUMN` 幂等补齐，确保旧数据库附件数据不丢失。
  3. **类型**：新增 `AttachmentKind` 枚举（waveform/pcb/schematic/photo/test_report/other），扩展 `Attachment` 和 `AttachmentInput`，新增 `AttachmentUpdateInput`。
  4. **Repository**：
     - `addAttachment` 支持写入全部新字段。
     - 新增 `updateAttachment(id, input)`，可更新标签、类型、备注、仪器、条件、环境、期望、实测。
     - `fromDbAttachment` 兼容旧数据，空 `kind` 默认返回 `other`，新字段缺失返回空字符串。
  5. **IPC / Preload**：注册 `attachments:update` handler，preload 暴露 `attachments.update`。
  6. **Renderer UI**：
     - 附件区标题改为「证据链」。
     - 每个附件以证据卡片展示，显示类型标签、仪器、条件、环境、期望、实测、备注。
     - 提供「编辑」按钮展开编辑表单，可修改全部字段后保存。
     - 保留系统文件选择器和手动输入双入口添加附件。
     - 保留打开、删除按钮。

- 未完成项：
  - 无。

- 风险点：
  - 旧附件的 `kind` 可能为空字符串，UI 中显示为「其他」。

- 2026-05-15 Bugfix（手动输入按钮无响应）：
  - **问题**：证据链「手动输入」按钮使用 `window.prompt()`，在 Electron renderer 中不稳定，导致点击后无弹窗、用户感知为「没反应」。
  - **修复文件**：`src/renderer/src/pages/MistakeDetailPage.tsx`
  - **修复内容**：
    1. 新增 state `showManualInput` 和 `manualPath`。
    2. `handleAddAttachmentManual` 不再调用 `prompt()`，改为展开内联输入框。
    3. 新增 `confirmManualInput` 函数，点击「确认」或按 Enter 后添加附件，成功后关闭输入框。
    4. 输入框支持按 Escape 取消。
  - **验证**：`npm run typecheck` 通过，`npm run build` 通过。

- 建议测试：
  1. 打开旧附件记录，确认仍能正常显示，缺省类型为「其他」。
  2. 添加本地波形附件，填写测试条件、仪器、期望/实测结果。
  3. 编辑附件备注和实测结果，确认保存成功。
  4. 打开本地附件和 URL 附件。
  5. 删除附件并确认列表刷新。
  6. 点击「手动输入」→ 输入 URL 或路径 → 确认 → 附件列表刷新。

## Codex Review

### 2026-05-10 Codex Review - Recheck

- 验收结果：通过。
- 修复确认：
  - `src/main/db.ts` 的 `attachments` 建表语句已包含 `note`、`instrument`、`setup`、`environment`、`expected`、`actual` 6 个证据链字段。
  - 已新增 `migrateAttachmentsColumns()`，通过 `PRAGMA table_info(attachments)` 检查缺失列，并用 `ALTER TABLE attachments ADD COLUMN ...` 幂等补齐旧数据库 schema。
  - `addAttachment` / `updateAttachment` 写入的新字段与数据库 schema 已对齐。
- 测试结果：
  - `npm run typecheck`：通过。
  - `npm run build`：通过。
  - `cmd /c "call start.bat"`：进入 Electron 启动流程；命令因桌面应用保持运行而超时，未出现 SQLite 原生绑定错误。
- 是否通过：通过。
- 给 Kimi 的修复反馈：无。

### 2026-05-10 Codex Review

- 验收结果：不通过。
- 发现问题：
  - P1：附件证据链新增字段没有进入数据库建表/迁移。`src/main/db.ts` 的 `attachments` 表仍只有 `id/mistake_id/file_path/label/kind/created_at`，但 `src/main/repositories.ts` 的 `addAttachment` 和 `updateAttachment` 已经写入 `note/instrument/setup/environment/expected/actual`。这会导致新库和旧库在添加或更新附件时出现 `no such column: note` 一类运行时错误，附件与证据链主流程不可用。
- 测试结果：
  - `npm run typecheck`：通过，但未覆盖数据库 schema。
  - `npm run build`：通过，但未覆盖附件写入路径。
  - `cmd /c "call start.bat"`：进入 Electron 启动流程；命令因桌面应用保持运行而超时。
- 是否通过：不通过。
- 给 Kimi 的修复反馈：
  1. 在 `src/main/db.ts` 的 `CREATE TABLE IF NOT EXISTS attachments` 中加入 `note`、`instrument`、`setup`、`environment`、`expected`、`actual`，字段允许为空或默认空字符串。
  2. 增加幂等迁移逻辑，针对已有数据库用 `PRAGMA table_info(attachments)` 检查缺失列，并通过 `ALTER TABLE attachments ADD COLUMN ...` 补齐，确保旧附件数据不丢失。
  3. 修复后手动验证添加本地附件、添加 URL 附件、编辑证据字段、打开附件、删除附件，并重新运行 `npm run typecheck` 和 `npm run build`。

由 Codex 填写：

- 验收结果：
- 发现问题：
- 测试结果：
- 是否通过：
- 给 Kimi 的修复反馈：
