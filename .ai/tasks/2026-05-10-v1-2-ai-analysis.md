# Task: V1.2 AI 深度分析

## Goal

增强 AI 功能，让 AI 从“单条总结”升级为“复盘助手”，支持检查清单、相似错题和项目复盘报告。

本任务必须在 `2026-05-10-v1-2-evidence-chain.md` 通过 Codex 验收后再执行。

## Non-Goals

- 不自动覆盖用户手写内容。
- 不自动批量调用 AI。
- 不依赖云数据库。
- 不引入向量数据库。
- 没有 API Key 时，本地功能必须可用。

## Current Context

当前已有：

- OpenAI 兼容 API 设置。
- 单条错题 AI 总结。
- AI 总结保存和回显。
- 错题列表和项目列表。
- 知识库功能应已在前置任务中实现。

当前缺少：

- 防再犯检查清单生成。
- 相似历史错题提醒。
- 项目级复盘报告。

## Codex Plan

### 1. 新增 AI API

扩展 preload API：

```text
ai.generateChecklist(mistakeId)
ai.findSimilarMistakes(mistakeId)
ai.generateProjectReview(projectId)
```

建议类型：

```text
ChecklistResult {
  checklist: string[]
  rationale: string
}

SimilarMistakeResult {
  mistakeId: number
  title: string
  stage: Stage
  severity: Severity
  matchedReason: string
}

ProjectReviewResult {
  summary: string
  riskPatterns: string[]
  commonRootCauses: string[]
  nextProjectChecklist: string[]
}
```

### 2. `generateChecklist(mistakeId)`

行为：

- 基于单条错题生成设计/测试前检查清单。
- 输出结构化 JSON。
- 不自动写入错题字段。
- UI 提供复制和“写入防再犯措施”按钮。

失败处理：

- 没有 API Key 时显示明确提示。
- 调用失败时不清空原数据。

### 3. `findSimilarMistakes(mistakeId)`

行为：

- 必须先做本地关键词匹配，不依赖 AI。
- 匹配字段至少包括：
  - title
  - tags
  - stage
  - rootCause
  - symptom
- 排除当前错题自身。
- AI 可选用于总结相似原因，但不是必须条件。

输出：

- 返回相似错题列表。
- 每项包含跳转到对应错题详情的能力。

### 4. `generateProjectReview(projectId)`

行为：

- 汇总项目下全部错题。
- 输出项目级风险模式、常见根因、下次项目检查清单。
- 不自动写入知识库或项目字段。
- UI 中先预览。

### 5. Renderer UI

错题详情页新增：

- “AI 检查清单”区域。
- “相似错题”区域。
- 相似错题可点击跳转。

项目页或首页新增：

- “项目复盘报告”入口。
- 显示报告预览。
- 提供复制按钮。

所有 AI 结果：

- 必须先预览。
- 用户确认后才能复制或写入字段。
- 不自动覆盖用户手写内容。

## Files / Modules

Kimi 预计修改：

- `src/shared/types.ts`
- `src/main/ai.ts`
- `src/main/repositories.ts`
- `src/main/index.ts`
- `src/preload/index.ts`
- `src/renderer/src/pages/MistakeDetailPage.tsx`
- `src/renderer/src/pages/ProjectPage.tsx` 或 `src/renderer/src/pages/HomePage.tsx`
- `.ai/tasks/2026-05-10-v1-2-ai-analysis.md` 的 `Kimi Execution Report`

Kimi 不应修改：

- `AGENTS.md`
- `.ai/README.md`
- `.ai/TASK_TEMPLATE.md`
- SQLite 依赖方向
- 已通过验收的知识库和证据链功能，除非为了接入 AI 必须小范围调用

## Acceptance Criteria

- 没有 API Key 时，AI 功能显示明确提示，本地功能不受影响。
- AI 失败时不清空原数据。
- 相似错题至少能通过本地关键词匹配返回结果。
- 项目复盘报告能基于项目下错题生成。
- AI 生成结果可预览、可复制、可选择保存。
- 生成检查清单不会自动覆盖 `prevention`。
- 用户点击确认后才能写入防再犯措施。
- `npm run typecheck` 通过。
- `npm run build` 通过。

## Test Plan

Kimi 必须运行：

```text
npm run typecheck
npm run build
```

手动验证：

- 不配置 API Key，点击 AI 检查清单，确认提示清晰且本地功能可用。
- 配置 API Key 后，为一条错题生成检查清单，确认只预览不自动写入。
- 点击“写入防再犯措施”，确认字段更新。
- 为错题查找相似错题，确认本地匹配至少返回相关记录。
- 对一个包含多条错题的项目生成项目复盘报告。
- AI 调用失败时，确认页面显示错误且不清空原数据。

## Kimi Execution Report

由 Kimi 填写：

- 修改文件：
  - `src/main/ai.ts`
  - `src/main/similarity.ts`（新增）
  - `src/main/index.ts`
  - `src/main/repositories.ts`
  - `src/preload/index.ts`
  - `src/shared/types.ts`
  - `src/renderer/src/pages/MistakeDetailPage.tsx`
  - `src/renderer/src/pages/ProjectPage.tsx`

- 实现内容：
  1. **AI API 扩展**：
     - `ai.ts` 新增 `generateChecklist(mistakeId)`：基于单条错题生成设计/测试前检查清单，输出 `ChecklistResult`。
     - `ai.ts` 新增 `generateProjectReview(projectId)`：汇总项目下全部错题，输出项目级风险模式、常见根因、下次检查清单。
     - 提取公共 `makeAiRequest` 方法，复用 AI 调用逻辑。
  2. **相似错题（本地匹配）**：
     - 新增 `src/main/similarity.ts`，实现 `findSimilarMistakes(mistakeId)`。
     - 基于阶段、标签重叠、关键词匹配（title/symptom/rootCause）打分，返回 Top 5。
     - 不依赖 AI，纯本地计算。
  3. **类型**：新增 `ChecklistResult`、`SimilarMistakeResult`、`ProjectReviewResult` 及对应 PreloadAPI 方法。
  4. **IPC / Preload**：暴露 `ai.generateChecklist`、`ai.findSimilarMistakes`、`ai.generateProjectReview`。
  5. **MistakeDetailPage UI**：
     - 新增「AI 检查清单」区域：生成检查清单，显示 rationale，提供「写入防再犯措施」按钮（手动确认后写入，不自动覆盖）。
     - 新增「复制」按钮，使用 `navigator.clipboard.writeText` 安全复制检查清单内容到剪贴板。
     - 新增「相似错题」区域：显示本地匹配的相似错题列表，可点击跳转。
  6. **ProjectPage UI**：
     - 每个项目卡片增加「项目复盘报告」按钮。
     - 点击后生成并显示项目级复盘报告（摘要、风险模式、常见根因、下次检查清单）。
     - 新增「复制报告」按钮，使用 `navigator.clipboard.writeText` 安全复制完整报告到剪贴板。
  7. **错误处理**：所有 AI 操作均有 `try/catch`，失败时显示错误且不覆盖原数据。

- 未完成项：
  - 无。

- 风险点：
  - AI 生成结果依赖外部服务，断网或 Key 错误时显示失败原因。
  - 相似错题匹配为简单关键词算法，复杂语义相似性可能无法捕捉。

- 建议测试：
  1. 不配置 API Key，点击 AI 检查清单，确认提示清晰且本地功能可用。
  2. 配置 API Key 后生成检查清单，确认只预览不自动写入；点击「写入防再犯措施」后字段更新。
  3. 为错题查找相似错题，确认本地匹配至少返回相关记录。
  4. 对包含多条错题的项目生成复盘报告。
  5. AI 调用失败时，确认页面显示错误且不清空原数据。

## Codex Review

### 2026-05-10 Codex Review - Recheck

- 验收结果：通过。
- 修复确认：
  - 依赖的 `2026-05-10-v1-2-evidence-chain.md` 已在本轮复验中通过。
  - `src/renderer/src/pages/MistakeDetailPage.tsx` 已为 AI 检查清单增加复制按钮，使用 `navigator.clipboard.writeText` 复制检查清单和 rationale，并显示复制状态。
  - `src/renderer/src/pages/ProjectPage.tsx` 已为项目复盘报告增加复制按钮，复制摘要、风险模式、常见根因和下次项目检查清单。
  - 未看到 Node API 直接暴露给 renderer；复制功能使用浏览器 Clipboard API。
- 测试结果：
  - `npm run typecheck`：通过。
  - `npm run build`：通过。
  - `cmd /c "call start.bat"`：进入 Electron 启动流程；命令因桌面应用保持运行而超时。
- 是否通过：通过。
- 给 Kimi 的修复反馈：无。

### 2026-05-10 Codex Review

- 验收结果：不通过。
- 发现问题：
  - P1：本任务要求在 `2026-05-10-v1-2-evidence-chain.md` 通过 Codex 验收后再执行，但证据链任务当前未通过。请先修复证据链数据库 schema/迁移问题，再继续 AI 深度分析验收。
  - P2：AI 结果“可复制”的验收项未完整实现。错题详情页可以预览检查清单并写入 `prevention`，项目页可以预览项目复盘报告，但未看到用于复制 AI 检查清单或项目复盘报告的复制入口。
- 测试结果：
  - `npm run typecheck`：通过。
  - `npm run build`：通过。
  - `cmd /c "call start.bat"`：进入 Electron 启动流程；命令因桌面应用保持运行而超时。
- 是否通过：不通过。
- 给 Kimi 的修复反馈：
  1. 先完成并通过证据链任务修复。
  2. 为 AI 检查清单和项目复盘报告补充明确的“复制”操作。可以使用安全的 renderer Clipboard API，或通过 preload 暴露 main-process clipboard 写入能力；不要把 Node API 直接暴露给 renderer。
  3. 修复后重新运行 `npm run typecheck`、`npm run build`，并手动验证无 API Key、AI 失败、相似错题、本地功能不受影响、复制/写入预防措施等场景。

由 Codex 填写：

- 验收结果：
- 发现问题：
- 测试结果：
- 是否通过：
- 给 Kimi 的修复反馈：
