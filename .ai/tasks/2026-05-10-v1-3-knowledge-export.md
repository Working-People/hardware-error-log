# Task: V1.3 知识库导出

## Goal

为“复盘知识库”增加导出功能，让用户可以把当前本地知识库导出为方便查询、阅读和长期保存的文件。

导出格式由 Codex 规划为：单个 UTF-8 Markdown 文件。

选择 Markdown 的原因：

- 普通用户可直接用 VSCode、Obsidian、Typora、记事本等工具打开。
- 支持全文搜索，适合后续查询经验条目。
- 标题、目录、列表、分隔线能让内容可读性较好。
- 不依赖专用软件，也不会把内容锁进二进制格式。

导出文件必须保留每条知识库记录的全部字段内容，包括：

- 知识条目 ID
- 原错题 ID
- 标题
- 阶段
- 标签
- 问题模式
- 根因模式
- 经验教训
- 完整检查清单
- 创建时间
- 更新时间

## Non-Goals

- 不做导入功能。
- 不做 PDF、Word、Excel 多格式导出。
- 不做云同步或自动备份。
- 不导出附件原文件。
- 不改知识库现有 CRUD 行为。
- 不改错题沉淀为知识条目的业务规则。
- 不改变现有数据库 schema，除非实现中发现必须新增极小的非破坏性字段；默认不需要新增表字段。

## Current Context

当前已有：

- `knowledge_entries` 数据表。
- `KnowledgeEntry`、`KnowledgeEntryInput`、`KnowledgeFilters` 类型。
- `knowledge.list/get/createFromMistake/update/delete` preload API。
- `KnowledgePage` 页面，支持关键词、阶段、标签筛选。
- 知识条目展示内容包含标题、问题模式、根因模式、经验教训、检查清单、标签、跳回原错题、删除。

当前缺少：

- 知识库导出入口。
- 保存文件对话框。
- Markdown 导出内容生成逻辑。
- 导出成功、取消、失败时的页面反馈。

项目技术约束：

- Electron main process 已可使用 `dialog`。
- Renderer 通过 preload API 访问 main process。
- 现有文件读写应放在 main process，不要在 renderer 直接使用 Node `fs`。
- 现有依赖中没有导出类库；本任务不需要新增依赖。

## Codex Plan

### 1. 导出格式规范

Kimi 实现 Markdown 导出时，文件内容建议使用以下结构：

```text
# 复盘知识库导出

- 导出时间: YYYY-MM-DD HH:mm:ss
- 条目数量: N

## 目录

1. [标题 A](#条目-1-标题-a)
2. [标题 B](#条目-2-标题-b)

---

## 条目 1: 标题 A

| 字段 | 内容 |
| --- | --- |
| 知识条目 ID | 1 |
| 原错题 ID | 3 |
| 阶段 | power_on |
| 标签 | 电源,DC-DC |
| 创建时间 | ... |
| 更新时间 | ... |

### 问题模式

完整 problemPattern 内容

### 根因模式

完整 rootCausePattern 内容

### 经验教训

完整 lesson 内容

### 检查清单

- checklist 第 1 项
- checklist 第 2 项
```

格式要求：

- 使用 UTF-8 写入，确保中文不乱码。
- 每条知识条目都完整导出，不截断、不省略。
- 空字段也要保留对应标题或表格行，可显示为空或“无”。
- 检查清单必须逐项导出；如果为空，显示“无”。
- Markdown 表格内容需要转义竖线 `|`，避免破坏表格。
- 标题用于目录锚点时需要做简单清洗，避免特殊字符导致链接不可用；即使目录锚点不完全兼容所有 Markdown 工具，也不能影响正文完整性。

### 2. 类型扩展

在 `src/shared/types.ts` 增加导出结果类型，例如：

```text
KnowledgeExportResult {
  success: boolean
  canceled?: boolean
  filePath?: string
  count: number
  message: string
}
```

扩展 `PreloadAPI.knowledge`：

```text
exportMarkdown(filters?: KnowledgeFilters): Promise<KnowledgeExportResult>
```

说明：

- `filters` 参数用于支持“导出当前筛选结果”。
- 页面上的主按钮必须是“导出全部”，调用时不传 filters，确保满足“保留全部内容”。
- 如果 Kimi 觉得当前筛选导出会增加复杂度，可以只实现 `exportMarkdown()` 导出全部；但类型和 UI 不要留下不可用入口。

### 3. Main Process 导出 API

在 main process 增加 IPC handler：

```text
knowledge:exportMarkdown
```

推荐流程：

1. 使用 `dialog.showSaveDialog` 打开保存对话框。
2. 默认文件名建议为 `复盘知识库-YYYY-MM-DD.md`。
3. 文件类型过滤：
   - Markdown: `md`
   - All Files: `*`
4. 用户取消时返回：
   - `success: false`
   - `canceled: true`
   - `count: 0`
   - `message: '已取消导出'`
5. 用户确认后调用 `listKnowledge(filters)` 获取条目。
6. 如果条目为空，返回或抛出页面可见的明确提示，例如“知识库为空，无可导出条目”。
7. 生成 Markdown 字符串。
8. 使用 Node `fs` 在 main process 写入文件。
9. 返回：
   - `success: true`
   - `filePath`
   - `count`
   - `message: '已导出 N 条知识条目'`

实现位置建议：

- 简单实现可放在 `src/main/index.ts` 内部小函数中。
- 更清晰的实现可新增 `src/main/knowledgeExport.ts`：
  - `formatKnowledgeMarkdown(entries: KnowledgeEntry[], exportedAt: Date): string`
  - `writeKnowledgeMarkdown(filePath: string, entries: KnowledgeEntry[]): void`

如果新增文件，注意保持范围小，不要引入新依赖。

### 4. Preload API

在 `src/preload/index.ts` 的 `knowledge` 对象中暴露：

```text
exportMarkdown: (filters) => ipcRenderer.invoke('knowledge:exportMarkdown', filters)
```

不要把 Node `fs`、`path`、`dialog` 直接暴露给 renderer。

### 5. KnowledgePage UI

在 `src/renderer/src/pages/KnowledgePage.tsx` 增加导出入口：

- 页面标题区域或搜索卡片右侧增加“导出全部”按钮。
- 按钮点击后调用 `window.electronAPI.knowledge.exportMarkdown()`。
- 导出过程中按钮显示 loading 状态，例如“导出中...”并禁用重复点击。
- 成功后显示页面可见成功消息，包含导出条数和文件路径。
- 用户取消保存对话框时不要显示错误，可显示轻量提示或不提示。
- 失败时显示现有 `error` 区域。

可选增强：

- 如果实现了按当前筛选导出，可再加一个次级按钮“导出筛选结果”，调用 `exportMarkdown(filters)`。
- 该增强不是必需项；若做，必须保证“导出全部”始终存在且不受筛选影响。

UI 约束：

- 复用现有 `pixel-card`、按钮、错误提示风格。
- 可使用现有 `lucide-react` 图标，例如 `Download`。
- 不新增复杂弹窗。
- 不使用浏览器下载 API。

### 6. 内容完整性与安全细节

Kimi 需要处理：

- Markdown 中 `|` 转义为 `\|`，避免表格损坏。
- Markdown 正文中的多行内容必须完整保留。
- checklist 每一项完整输出。
- 文件写入失败、权限不足、路径不可写时，要让页面显示错误。
- 导出全部时必须包含数据库中的全部知识条目，不受当前搜索、阶段、标签筛选影响。

## Files / Modules

Kimi 预计修改：

- `src/shared/types.ts`
- `src/main/index.ts`
- `src/preload/index.ts`
- `src/renderer/src/pages/KnowledgePage.tsx`
- 可选新增 `src/main/knowledgeExport.ts`
- `.ai/tasks/2026-05-10-v1-3-knowledge-export.md` 的 `Kimi Execution Report`

Kimi 不应修改：

- `AGENTS.md`
- `.ai/README.md`
- `.ai/TASK_TEMPLATE.md`
- 既有任务文件的 `Codex Review`
- `package.json` / `package-lock.json`，除非先说明为什么必须新增依赖；本任务默认不需要新增依赖
- 知识库 CRUD、错题 CRUD、附件证据链、AI 分析等无关业务逻辑

## Acceptance Criteria

- 知识库页面存在明确的“导出全部”入口。
- 点击“导出全部”会弹出系统保存文件对话框。
- 用户确认保存后生成 UTF-8 Markdown 文件。
- 导出的 Markdown 文件包含全部知识库条目，不受当前页面筛选条件影响。
- 每条导出内容保留知识条目 ID、原错题 ID、标题、阶段、标签、问题模式、根因模式、经验教训、完整检查清单、创建时间、更新时间。
- 多行文本、中文、标签、检查清单内容不会丢失。
- 竖线等会破坏 Markdown 表格的字符被合理转义。
- 知识库为空时有页面可见提示，不生成误导性空文件。
- 用户取消保存对话框时不显示错误。
- 文件写入失败时有页面可见错误提示。
- `npm run typecheck` 通过。
- `npm run build` 通过。

## Test Plan

Kimi 必须运行：

```text
npm run typecheck
npm run build
```

手动验证：

1. 确保知识库中至少有 2 条知识条目，且包含中文、多行内容、多个检查清单项。
2. 在知识库页面设置关键词或阶段筛选，让页面只显示部分条目。
3. 点击“导出全部”，保存为 `.md` 文件。
4. 打开导出的 Markdown，确认仍包含全部知识条目，而不是只包含筛选结果。
5. 检查每条条目的 ID、原错题 ID、标题、阶段、标签、问题模式、根因模式、经验教训、检查清单、创建时间、更新时间都存在。
6. 检查中文不乱码，多行文本和检查清单没有被截断。
7. 在保存对话框中取消，确认页面不报错。
8. 知识库为空时点击导出，确认页面提示“无可导出条目”一类信息。

## Kimi Execution Report

由 Kimi 填写：

- 修改文件：
  - `src/shared/types.ts`
  - `src/main/knowledgeExport.ts`（新增）
  - `src/main/index.ts`
  - `src/preload/index.ts`
  - `src/renderer/src/pages/KnowledgePage.tsx`

- 实现内容：
  1. **类型扩展**：`src/shared/types.ts` 新增 `KnowledgeExportResult` 接口；`PreloadAPI.knowledge` 扩展 `exportMarkdown(filters?)` 方法。
  2. **Markdown 格式化**：新增 `src/main/knowledgeExport.ts`：
     - `formatKnowledgeMarkdown(entries, exportedAt)`：生成 UTF-8 Markdown 字符串，包含标题、导出时间、条目数量、目录锚点、条目表格（ID/原错题ID/阶段/标签/创建更新时间）、问题模式、根因模式、经验教训、检查清单。
     - `escapeTableCell`：转义 `|` 为 `\|`，换行转 `<br>`，避免破坏 Markdown 表格。
     - `slugify`：清洗锚点中的特殊字符。
     - `writeKnowledgeMarkdown(filePath, content)`：用 Node `fs.writeFileSync` 以 UTF-8 写入。
  3. **Main Process IPC**：`src/main/index.ts` 注册 `knowledge:exportMarkdown` handler：
     - 使用 `dialog.showSaveDialog` 打开保存对话框，默认文件名 `复盘知识库-YYYY-MM-DD.md`。
     - 文件类型过滤支持 `.md` 和 `*`。
     - 用户取消返回 `{ success: false, canceled: true }`。
     - 知识库为空返回 `{ success: false, message: '知识库为空，无可导出条目' }`。
     - 成功写入后返回 `{ success: true, filePath, count, message }`。
     - 捕获异常返回错误信息。
  4. **Preload**：`src/preload/index.ts` 暴露 `knowledge.exportMarkdown(filters?)`。
  5. **Renderer UI**：`src/renderer/src/pages/KnowledgePage.tsx`：
     - 页面标题右侧新增「导出全部」按钮（`Download` 图标），使用 `primary` 样式。
     - 导出过程中按钮显示「导出中...」并禁用。
     - 成功后在页面顶部显示绿色成功消息（包含导出条数和文件路径）。
     - 取消保存对话框时不显示任何提示。
     - 失败或知识库为空时显示现有 `error` 区域。

- 未完成项：
  - 无。

- 风险点：
  - 目录锚点采用简单清洗（去除非中英文/数字/空格/连字符字符），在某些 Markdown 阅读器中可能不完全兼容；但不影响正文完整性。
  - Markdown 表格中的换行被替换为 `<br>`，纯文本阅读器可能显示标签字符；这是保证表格结构不损坏的折中方案。

- 建议测试：
  1. 确保知识库中至少有 2 条知识条目，且包含中文、多行内容、多个检查清单项。
  2. 在知识库页面设置关键词或阶段筛选，让页面只显示部分条目。
  3. 点击「导出全部」，保存为 `.md` 文件。
  4. 打开导出的 Markdown，确认仍包含全部知识条目，而不是只包含筛选结果。
  5. 检查每条条目的 ID、原错题 ID、标题、阶段、标签、问题模式、根因模式、经验教训、检查清单、创建时间、更新时间都存在。
  6. 检查中文不乱码，多行文本和检查清单没有被截断。
  7. 在保存对话框中取消，确认页面不报错。
  8. 知识库为空时点击导出，确认页面提示「知识库为空，无可导出条目」。

## Codex Review

由 Codex 填写：

- 验收结果：
- 发现问题：
- 测试结果：
- 是否通过：
- 给 Kimi 的修复反馈：
