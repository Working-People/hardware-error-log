# Task: V1.2 复盘知识库

## Goal

新增“复盘知识库”，把已修复或已通关的错题沉淀成可搜索、可复用的工程经验条目。

本任务必须在 `2026-05-10-v1-1-fix-attachment-open.md` 通过 Codex 验收后再执行。

## Non-Goals

- 不做云同步。
- 不做多人协作。
- 不做 AI 自动批量生成知识库。
- 不改现有错题主流程。
- 不删除或迁移已有错题数据。

## Current Context

当前已有：

- 项目 CRUD。
- 错题 CRUD。
- 错题阶段、严重度、状态、标签。
- AI 总结。
- 本地 `sql.js` SQLite 持久化。

当前缺少：

- 独立知识库页面。
- 从错题沉淀经验的工作流。
- 知识条目检索和跳回原错题能力。

## Codex Plan

### 1. 数据模型

新增数据库表 `knowledge_entries`：

```text
id
mistake_id
title
problem_pattern
root_cause_pattern
lesson
checklist
tags
stage
created_at
updated_at
```

要求：

- `mistake_id` 对应原错题。
- 一个错题最多对应一个知识条目，建议对 `mistake_id` 加 `UNIQUE`。
- 重复从同一错题沉淀经验时更新已有条目，不创建重复记录。
- `checklist` 在数据库中使用 JSON 字符串保存，renderer 中使用 `string[]`。
- 删除知识条目不删除原错题。

### 2. 类型与 API

在 `src/shared/types.ts` 增加：

```text
KnowledgeEntry
KnowledgeEntryInput
KnowledgeFilters
```

新增 preload API：

```text
knowledge.list(filters)
knowledge.get(id)
knowledge.createFromMistake(mistakeId)
knowledge.update(id, input)
knowledge.delete(id)
```

### 3. Main Process / Repository

在 `src/main/repositories.ts` 增加：

- `listKnowledge(filters)`
- `getKnowledge(id)`
- `createKnowledgeFromMistake(mistakeId)`
- `updateKnowledge(id, input)`
- `deleteKnowledge(id)`

`createKnowledgeFromMistake` 初始映射建议：

- `title` 使用错题标题。
- `problem_pattern` 使用错题现象。
- `root_cause_pattern` 使用错题根因。
- `lesson` 使用错题经验教训。
- `checklist` 优先从 `prevention` 按换行拆分；没有则生成单项数组。
- `tags` 使用错题 tags。
- `stage` 使用错题 stage。

### 4. Renderer 页面

新增 `KnowledgePage`：

- 导航栏增加“知识库”入口。
- 支持按关键词、阶段、标签筛选。
- 每个知识条目显示：
  - 标题
  - 问题模式
  - 根因模式
  - 经验教训
  - 检查清单
  - 标签
  - 跳回原错题按钮
  - 删除按钮

错题详情页新增：

- 当状态为 `fixed` 或 `learned` 时显示“沉淀为经验”按钮。
- 点击后调用 `knowledge.createFromMistake(mistakeId)`。
- 成功后显示知识条目入口。

### 5. 错误处理

- 所有知识库 CRUD 操作必须有页面可见错误提示。
- 不只依赖 `alert`。

## Files / Modules

Kimi 预计修改：

- `src/main/db.ts`
- `src/main/repositories.ts`
- `src/main/index.ts`
- `src/preload/index.ts`
- `src/shared/types.ts`
- `src/renderer/src/App.tsx`
- `src/renderer/src/components/NavBar.tsx`
- `src/renderer/src/pages/MistakeDetailPage.tsx`
- 新增 `src/renderer/src/pages/KnowledgePage.tsx`
- `.ai/tasks/2026-05-10-v1-2-knowledge-base.md` 的 `Kimi Execution Report`

Kimi 不应修改：

- `AGENTS.md`
- `.ai/README.md`
- `.ai/TASK_TEMPLATE.md`
- `start.bat` / `start.ps1`
- SQLite 依赖方向，不得重新引入 `better-sqlite3`

## Acceptance Criteria

- 用户可以从 `fixed` 或 `learned` 错题生成知识条目。
- 同一错题重复生成不会产生重复知识条目。
- 知识库页面可以按关键词、阶段、标签筛选。
- 知识条目可以跳回原错题。
- 删除知识条目不删除原错题。
- 知识库 CRUD 失败时有页面可见错误提示。
- `npm run typecheck` 通过。
- `npm run build` 通过。

## Test Plan

Kimi 必须运行：

```text
npm run typecheck
npm run build
```

手动验证：

- 将一条错题状态设为 `fixed` 或 `learned`。
- 点击“沉淀为经验”。
- 到知识库页面搜索该条目。
- 重复点击“沉淀为经验”，确认不会重复创建。
- 从知识条目跳回原错题。
- 删除知识条目，确认原错题仍存在。

## Kimi Execution Report

由 Kimi 填写：

- 修改文件：
  - `src/main/db.ts`
  - `src/main/repositories.ts`
  - `src/main/index.ts`
  - `src/preload/index.ts`
  - `src/shared/types.ts`
  - `src/renderer/src/App.tsx`
  - `src/renderer/src/components/NavBar.tsx`
  - `src/renderer/src/pages/MistakeDetailPage.tsx`
  - `src/renderer/src/pages/KnowledgePage.tsx`

- 实现内容：
  1. **数据模型**：在 `db.ts` 新增 `knowledge_entries` 表，含 `mistake_id UNIQUE` 关联。
  2. **Repository**：新增 `listKnowledge`、`getKnowledge`、`createKnowledgeFromMistake`、`updateKnowledge`、`deleteKnowledge`。`createKnowledgeFromMistake` 从错题字段映射，支持 `ON CONFLICT(mistake_id) DO UPDATE` 避免重复。
  3. **IPC / Preload**：注册 `knowledge:list/get/createFromMistake/update/delete` handler 并暴露到 preload。
  4. **类型**：新增 `KnowledgeEntry`、`KnowledgeEntryInput`、`KnowledgeFilters` 及 PreloadAPI 中的 `knowledge` 命名空间。
  5. **KnowledgePage**：新增知识库页面，支持按关键词、阶段、标签筛选，显示问题模式/根因模式/经验教训/检查清单/标签，提供跳回原错题和删除功能。
  6. **NavBar / App**：新增「知识库」导航入口。
  7. **MistakeDetailPage**：当状态为 `fixed` 或 `learned` 时显示「沉淀为经验」按钮，调用 `createFromMistake`。
  8. **错误处理**：所有知识库 CRUD 操作均有 `try/catch` 和页面可见错误提示。

- 未完成项：
  - 无。

- 风险点：
  - 无。

- 建议测试：
  1. 将错题状态设为 `fixed` 或 `learned`，点击「沉淀为经验」。
  2. 到知识库页面确认条目已生成，可搜索、筛选。
  3. 重复点击「沉淀为经验」，确认不会重复创建。
  4. 从知识条目跳回原错题，确认跳转成功。
  5. 删除知识条目，确认原错题仍存在。

## Codex Review

### 2026-05-10 Codex Review

- 验收结果：通过。
- 发现问题：未发现本任务范围内的阻塞问题。知识库表、repository、IPC/preload、导航入口、知识库页面和错题详情页“沉淀为经验”入口均已接入；`knowledge_entries.mistake_id` 有唯一约束，`createKnowledgeFromMistake` 使用 upsert，重复沉淀不会产生重复条目。
- 测试结果：
  - `npm run typecheck`：通过。
  - `npm run build`：通过。
  - `cmd /c "call start.bat"`：进入 Electron 启动流程；命令因桌面应用保持运行而超时。
- 是否通过：通过。
- 给 Kimi 的修复反馈：无。

由 Codex 填写：

- 验收结果：
- 发现问题：
- 测试结果：
- 是否通过：
- 给 Kimi 的修复反馈：
