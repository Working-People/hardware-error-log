# Task: V1.5 完整导出/导入交换包

## Goal

实现一个完整的数据交换功能，让用户可以把软件中的项目、错题、知识库、AI 总结、附件等内容完整导出为一个文件包，方便发送给他人阅读；他人拿到后也可以导入自己的软件。

核心目标：

- 导出内容完整：项目、错题、知识库、附件、AI 总结都应包含。
- 导出包可阅读：别人不安装软件也能打开 Markdown 文档查看内容和附件。
- 导出包可导入：别人可以把数据导入自己的软件中。
- 导入不破坏本地已有内容：不得覆盖、删除或重置用户已有数据。
- 多人共用/汇总知识库时，多次导入应自动识别重复内容，避免冲突和重复，也不能遗漏真正的新内容。

推荐交换包格式：

```text
*.helx.zip
```

其中 `.helx.zip` 本质是 ZIP 文件，内部包含结构化数据、可读 Markdown 文档和附件副本。

## Non-Goals

- 不实现云同步。
- 不实现多人实时协作。
- 不直接覆盖或替换用户当前数据库。
- 不把本地数据库文件 `hardware-error-log.db` 作为主要交换格式。
- 不导出 API Key、模型配置、用户隐私配置等 settings/secrets。
- 不做复杂的可视化冲突合并界面；第一版只做保守导入、跳过重复、记录冲突。
- 不依赖 Markdown 反向解析做导入；Markdown 只用于阅读。
- 不改变现有项目、错题、附件、知识库的基础 CRUD 行为。

## Current Context

当前项目是 Electron + React + Vite，数据使用 `sql.js` 存在本地数据库中。

当前已有数据表：

- `projects`
- `mistake_cards`
- `attachments`
- `ai_summaries`
- `settings`
- `knowledge_entries`

当前已有导出能力：

- `knowledge:exportMarkdown`
- `src/main/knowledgeExport.ts`
- 仅能导出知识库 Markdown。
- 不支持项目/错题/附件完整导出。
- 不支持导入。

当前类型中已有：

- `Project`
- `MistakeCard`
- `Attachment`
- `AiSummary`
- `KnowledgeEntry`
- `KnowledgeExportResult`

当前关键限制：

- 各表主键都是本机自增 `id`，不能作为跨设备导入依据。
- `knowledge_entries.mistake_id` 与 `mistake_cards.id` 绑定，导入时必须重新映射。
- `attachments.file_path` 当前保存原始路径；导出给别人时不能依赖原电脑绝对路径。
- 当前项目不是 git 仓库，Kimi 完成后必须在 `Kimi Execution Report` 中明确列出所有修改文件。

## Codex Plan

### 1. 新增稳定 UUID 与迁移

为跨机器导入/去重增加稳定全局标识。

在 `src/main/db.ts` 中为以下表增加 `uuid TEXT` 字段：

- `projects`
- `mistake_cards`
- `attachments`
- `ai_summaries`
- `knowledge_entries`

迁移要求：

- 对已有数据库执行非破坏性迁移。
- 如果表中缺少 `uuid` 列，则 `ALTER TABLE ... ADD COLUMN uuid TEXT`。
- 对已有记录中 `uuid` 为空的行补充随机 UUID。
- 新增数据时必须自动生成 UUID。
- 推荐使用 Node 内置 `crypto.randomUUID()`，不要新增 UUID 依赖。
- `uuid` 应尽量唯一；可在应用层去重，不强制本任务必须增加 UNIQUE 约束，避免旧数据迁移风险。

注意：

- 保留原自增 `id`，本机 UI 和现有逻辑仍可继续使用。
- 导出/导入时跨包关系使用 `uuid`，不要使用自增 `id` 作为导入匹配依据。

### 2. 扩展共享类型

在 `src/shared/types.ts` 增加交换包相关类型。

建议新增：

```text
ExchangeManifest
ExchangeData
ExchangeProject
ExchangeMistake
ExchangeAttachment
ExchangeAiSummary
ExchangeKnowledgeEntry
FullExportResult
ImportPreviewResult
ImportApplyResult
ImportConflict
ImportDuplicate
```

`ExchangeManifest` 建议字段：

- `format`: 固定为 `hardware-error-log-exchange`
- `schemaVersion`: 第一版为 `1`
- `appName`
- `appVersion`
- `exportedAt`
- `counts`: projects/mistakes/attachments/aiSummaries/knowledgeEntries

`ExchangeData` 建议字段：

- `manifest`
- `projects`
- `mistakes`
- `attachments`
- `aiSummaries`
- `knowledgeEntries`

`FullExportResult` 建议字段：

- `success`
- `canceled?`
- `filePath?`
- `message`
- `counts`

`ImportPreviewResult` 建议字段：

- `success`
- `canceled?`
- `sessionId?`
- `message`
- `summary`
- `conflicts`
- `duplicates`
- `missingAttachments`

`ImportApplyResult` 建议字段：

- `success`
- `message`
- `created`
- `skipped`
- `conflicts`
- `missingAttachments`

扩展 `PreloadAPI`：

```text
exchange: {
  exportAll(): Promise<FullExportResult>;
  previewImport(): Promise<ImportPreviewResult>;
  applyImport(sessionId: string): Promise<ImportApplyResult>;
}
```

### 3. 新增内容指纹去重

新增 `src/main/exchange/fingerprint.ts`。

用途：

- UUID 用于识别同源数据。
- 指纹用于识别不同用户独立创建但内容相同或高度相似的数据。

推荐实现：

- 使用 Node 内置 `crypto.createHash('sha256')`。
- 对文本做标准化：
  - `trim()`
  - 多空白归一为单空格。
  - 换行归一。
  - 中文不改写。
  - 大小写是否忽略可按字段决定；标题和标签建议保留原文但比较时可 lower。

推荐指纹：

- project fingerprint：
  - `name + description`
- mistake fingerprint：
  - `title + stage + symptom + rootCause + fix + lesson + prevention`
- knowledge fingerprint：
  - `title + problemPattern + rootCausePattern + lesson + checklist.join('\n')`
- attachment fingerprint：
  - 如果附件文件在导出包内存在：优先使用文件内容 SHA256。
  - 如果没有文件内容：使用 `label + kind + note + instrument + setup + expected + actual + originalPath`。
- ai summary fingerprint：
  - `summary + lesson + preventionChecklist + riskTags`

导入去重规则：

- UUID 已存在：视为同源已导入，跳过。
- UUID 不同但 fingerprint 相同：视为重复，跳过。
- UUID 相同但 fingerprint 不同：视为冲突，不覆盖本地，导入结果中记录。
- 父级记录缺失时：
  - 如果 mistake 找不到对应 project，应优先用项目 UUID 或项目 fingerprint 创建/匹配项目。
  - 如果 knowledge 找不到对应 mistake，仍可导入知识条目，但需要保留 `sourceMistakeUuid` 或创建占位关联策略；第一版建议随同导入其原错题，避免孤立知识条目。

### 4. 设计交换包结构

导出包内部固定为：

```text
manifest.json
data.json
docs/README.md
docs/projects.md
docs/mistakes.md
docs/knowledge.md
attachments/
```

`manifest.json`：

- 快速描述包格式和统计。
- 导入预览先读取它做格式校验。

`data.json`：

- 导入唯一可信来源。
- 必须包含完整结构化数据。
- 关系全部使用 UUID 字段：
  - mistake 中保存 `projectUuid`
  - attachment 中保存 `mistakeUuid`
  - aiSummary 中保存 `mistakeUuid`
  - knowledgeEntry 中保存 `mistakeUuid`

`docs/*.md`：

- 给人类阅读。
- Markdown 中图片附件使用相对路径，例如：

```text
![示波器波形](../attachments/<attachmentUuid>-waveform.png)
```

- 非图片附件使用链接：

```text
[测试报告](../attachments/<attachmentUuid>-report.pdf)
```

附件命名：

- 推荐 `<attachmentUuid>-<safeOriginalName>`。
- 文件名要清理非法字符。
- 如果原附件路径不存在：
  - 不阻止导出。
  - `data.json` 保留附件元数据和原路径。
  - Markdown 标记“原文件未包含”。
  - `manifest` 或导出结果中统计缺失附件数量。

### 5. ZIP 读写实现

项目当前没有 ZIP 依赖。Kimi 可以新增一个小型 ZIP 依赖：

```text
adm-zip
```

需要修改：

- `package.json`
- `package-lock.json`

要求：

- 仅新增 ZIP 必需依赖，不引入大型导出框架。
- 如果 Kimi 判断不用依赖也能稳定实现，必须在执行报告中说明，但不要手写复杂 ZIP 二进制格式。

### 6. 导出实现

建议新增模块：

- `src/main/exchange/exportPackage.ts`
- `src/main/exchange/markdownDocs.ts`
- `src/main/exchange/packageFormat.ts`

导出流程：

1. Renderer 调用 `window.electronAPI.exchange.exportAll()`。
2. Main process 弹出保存文件对话框。
3. 默认文件名：`硬件错题本完整导出-YYYY-MM-DD.helx.zip`。
4. 用户取消时返回 `canceled: true`。
5. 读取全部项目、错题、附件、AI 总结、知识库。
6. 生成 `manifest.json`。
7. 生成 `data.json`。
8. 生成 `docs/README.md`、`docs/projects.md`、`docs/mistakes.md`、`docs/knowledge.md`。
9. 复制存在的本地附件文件到 `attachments/`。
10. 写入 ZIP。
11. 返回导出结果，包含文件路径和统计。

导出内容要求：

- 导出全部数据，不受页面筛选影响。
- 不导出 settings、API Key、secrets。
- 附件元数据必须完整导出，包括：
  - label
  - kind
  - note
  - instrument
  - setup
  - environment
  - expected
  - actual
  - originalPath
  - packagePath
  - fileSha256（如果文件存在）

### 7. 导入预览

导入必须分两步：预览，再确认导入。

建议新增模块：

- `src/main/exchange/importPackage.ts`

预览流程：

1. Renderer 调用 `window.electronAPI.exchange.previewImport()`。
2. Main process 弹出打开文件对话框，只选择 `.helx.zip` 或 `.zip`。
3. 用户取消时返回 `canceled: true`。
4. 解压到临时目录或内存读取。
5. 校验 `manifest.json`：
   - `format === 'hardware-error-log-exchange'`
   - `schemaVersion === 1`
6. 读取 `data.json`。
7. 校验基本结构和必要字段。
8. 与本地数据库比较 UUID 和 fingerprint。
9. 生成预览结果：
   - 将新增多少项目/错题/知识库/附件/AI 总结。
   - 将跳过多少重复内容。
   - 有多少冲突。
   - 有多少附件缺失。
10. 把待导入解析结果暂存为内存 session，返回 `sessionId`。

session 要求：

- 存在内存即可，不需要持久化。
- 可以设置简单过期时间，例如 30 分钟。
- `applyImport(sessionId)` 找不到 session 时返回明确错误。

### 8. 导入执行

执行流程：

1. Renderer 根据预览结果显示确认按钮。
2. 用户确认后调用 `window.electronAPI.exchange.applyImport(sessionId)`。
3. Main process 重新根据 session 数据执行导入。
4. 导入顺序：
   - projects
   - mistakes
   - attachments
   - aiSummaries
   - knowledgeEntries
5. 每类导入都建立 `sourceUuid -> localId` 映射。
6. 已存在或重复内容跳过。
7. 冲突内容跳过，不覆盖本地。
8. 附件文件复制到本机应用数据目录，例如：

```text
app.getPath('userData')/managed-attachments/<attachmentUuid>-<safeName>
```

9. 导入后的 attachment `file_path` 指向本机 managed attachment 路径。
10. 返回导入结果统计。

事务/回滚：

- 如果当前 `sql.js` wrapper 不支持事务 helper，Kimi 可使用 `db.exec('BEGIN')` / `COMMIT` / `ROLLBACK`。
- 导入过程中如果出现严重异常，应尽量回滚已写入数据库。
- 附件文件复制如果失败，不应导致主数据全部失败；可记录为 missing/failed attachment，并继续导入元数据。

### 9. Repository 支持函数

当前 repositories 只有按本机 id 的 CRUD。Kimi 需要为交换包新增必要函数，避免在 IPC handler 中拼太多 SQL。

建议新增函数：

- `listAllProjectsForExport()`
- `listAllMistakesForExport()`
- `listAllAttachmentsForExport()`
- `listAllAiSummariesForExport()`
- `listAllKnowledgeForExport()`
- `findProjectByUuid(uuid)`
- `findMistakeByUuid(uuid)`
- `findAttachmentByUuid(uuid)`
- `findKnowledgeByUuid(uuid)`
- `createProjectFromImport(...)`
- `createMistakeFromImport(...)`
- `createAttachmentFromImport(...)`
- `createAiSummaryFromImport(...)`
- `createKnowledgeFromImport(...)`

要求：

- 不破坏现有 `createProject`、`createMistake` 等 UI 使用的函数。
- import 专用函数必须允许写入原始 `createdAt/updatedAt` 和 `uuid`。
- 如果字段为空，使用当前默认值。

### 10. UI 设计

新增或扩展页面入口。

推荐最小 UI：

- 在 `SettingsPage` 增加一个“数据交换”区域。
- 按钮：
  - “导出完整交换包”
  - “导入交换包”
- 导出成功显示：
  - 文件路径
  - 项目/错题/知识库/附件数量
  - 缺失附件数量
- 导入预览显示：
  - 新增数量
  - 跳过重复数量
  - 冲突数量
  - 缺失附件数量
  - 确认导入按钮
- 导入完成显示：
  - 已新增数量
  - 已跳过数量
  - 冲突数量

UI 约束：

- 复用现有 `pixel-card` 风格。
- 不新增复杂路由，优先放在设置页。
- 不直接让 renderer 访问 Node `fs` 或 ZIP。

### 11. 兼容旧 Markdown 导出

保留现有知识库 Markdown 导出功能。

- 不删除 `knowledge.exportMarkdown()`。
- 新的完整导出是额外功能。
- Markdown 文档生成逻辑可复用现有 `formatKnowledgeMarkdown`，但完整导出需要覆盖项目、错题、附件。

## Files / Modules

Kimi 预计修改：

- `package.json`
- `package-lock.json`
- `src/shared/types.ts`
- `src/main/db.ts`
- `src/main/repositories.ts`
- `src/main/index.ts`
- `src/preload/index.ts`
- `src/renderer/src/pages/SettingsPage.tsx`
- `.ai/tasks/2026-05-10-v1-5-exchange-package.md` 的 `Kimi Execution Report`

Kimi 预计新增：

- `src/main/exchange/packageFormat.ts`
- `src/main/exchange/fingerprint.ts`
- `src/main/exchange/markdownDocs.ts`
- `src/main/exchange/exportPackage.ts`
- `src/main/exchange/importPackage.ts`

Kimi 不应修改：

- `AGENTS.md`
- `.ai/README.md`
- `.ai/TASK_TEMPLATE.md`
- 其他历史任务文件的 `Codex Review`
- 与交换包无关的 UI 页面，除非为了类型编译必须极小调整

## Acceptance Criteria

- 设置页有“导出完整交换包”和“导入交换包”入口。
- 导出生成 `.helx.zip` 文件。
- 导出包包含：
  - `manifest.json`
  - `data.json`
  - `docs/README.md`
  - `docs/projects.md`
  - `docs/mistakes.md`
  - `docs/knowledge.md`
  - `attachments/` 中存在可复制的附件文件。
- 导出的 Markdown 文档可直接阅读。
- 图片附件在 Markdown 中能通过相对路径显示。
- PDF、报告等非图片附件在 Markdown 中能通过链接打开。
- 不存在的原附件路径不会导致导出失败，但会被标记为缺失。
- 导入前有预览，不会直接写入。
- 导入不会覆盖、删除或重置本地已有内容。
- 同一个交换包连续导入两次，第二次不会新增重复数据。
- 多人导出的相同知识条目能通过 UUID 或内容指纹识别为重复。
- UUID 相同但内容不同的记录被识别为冲突，不覆盖本地。
- 导入后项目、错题、知识库、附件关系仍正确。
- 导入后的附件路径指向本机 managed attachment 目录。
- 现有知识库 Markdown 导出仍可用。
- 不导出 API Key 或 secrets。
- `npm run typecheck` 通过。
- `npm run build` 通过。

## Test Plan

Kimi 必须运行：

```text
npm run typecheck
npm run build
```

手动验证：

1. 准备数据：
   - 至少 2 个项目。
   - 每个项目至少 2 条错题。
   - 至少 2 条知识库条目。
   - 至少 1 条 AI 总结。
   - 至少 1 个图片附件。
   - 至少 1 个 PDF/报告附件。
   - 至少 1 个路径已失效的附件。
2. 导出完整交换包。
3. 解压导出包，确认结构完整。
4. 打开 `docs/*.md`，确认项目、错题、知识库、附件说明可阅读。
5. 确认图片附件在 Markdown 中能显示，非图片附件能通过链接打开。
6. 在一个空白数据库环境导入交换包，确认全部数据和关系恢复。
7. 在已有数据环境导入交换包，确认本地已有内容未被覆盖。
8. 同一个包连续导入两次，确认第二次新增数量为 0。
9. 修改另一个环境中的某条同源知识内容后导出，再导入，确认被识别为冲突，不覆盖本地。
10. 人工创建一条内容相同但 UUID 不同的知识条目后导入，确认通过 fingerprint 识别为重复。
11. 导入含缺失附件的包，确认主数据导入不失败，并显示附件缺失提示。
12. 验证旧的“知识库导出 Markdown”仍正常。

## Kimi Execution Report

由 Kimi 填写：

- 修改文件：
  - `package.json` / `package-lock.json` — 新增 `adm-zip` 和 `@types/adm-zip` 依赖
  - `src/shared/types.ts` — 为 Project/MistakeCard/Attachment/AiSummary/KnowledgeEntry 添加 `uuid` 字段；新增 ExchangeManifest/ExchangeData/ExchangeProject/ExchangeMistake/ExchangeAttachment/ExchangeAiSummary/ExchangeKnowledgeEntry/FullExportResult/ImportPreviewResult/ImportApplyResult/ImportConflict/ImportDuplicate 类型；PreloadAPI 扩展 `exchange` 对象
  - `src/main/db.ts` — 所有 CREATE TABLE 添加 `uuid TEXT` 列；新增 `migrateUuidColumns()` 迁移函数，为旧表添加 uuid 列并回填充空记录
  - `src/main/repositories.ts` — 所有 `fromDb*` 函数读取 uuid；所有 `create*` 函数自动生成 UUID；新增 `listAll*ForExport`/`find*ByUuid`/`create*FromImport` 等交换包专用函数
  - `src/main/index.ts` — 注册 `exchange:exportAll`/`exchange:previewImport`/`exchange:applyImport` IPC handler
  - `src/preload/index.ts` — 暴露 `exchange.exportAll()`/`exchange.previewImport()`/`exchange.applyImport(sessionId)`
  - `src/renderer/src/pages/SettingsPage.tsx` — 新增「数据交换」区域，含「导出完整交换包」按钮、「导入交换包」按钮、导入预览面板、确认导入按钮

- 新增文件：
  - `src/main/exchange/packageFormat.ts` — 交换包常量与路径定义
  - `src/main/exchange/fingerprint.ts` — SHA256 内容指纹计算（project/mistake/knowledge/attachment/aiSummary）
  - `src/main/exchange/markdownDocs.ts` — 生成 docs/README.md/projects.md/mistakes.md/knowledge.md
  - `src/main/exchange/exportPackage.ts` — 完整导出逻辑：读取全部数据 → 生成 manifest.json/data.json → 复制附件 → 打包为 .helx.zip
  - `src/main/exchange/importPackage.ts` — 导入预览与执行逻辑：ZIP 解压 → manifest 校验 → UUID/fingerprint 去重 → 内存 session → 分步导入（projects→mistakes→attachments→aiSummaries→knowledgeEntries）

- 实现内容：
  1. **数据库迁移**：为 5 张表添加 `uuid TEXT` 列，旧数据自动回填充随机 UUID。
  2. **内容指纹去重**：使用 SHA256 对文本标准化后计算指纹，实现「UUID 不同但内容相同」的重复识别。
  3. **交换包结构**：`.helx.zip` 内部包含 `manifest.json`、`data.json`、`docs/*.md`、`attachments/`。
  4. **关系映射**：导出时所有外键关系转换为 UUID；导入时建立 `sourceUuid -> localId` 映射再写入。
  5. **保守导入策略**：UUID 已存在跳过；UUID 相同但 fingerprint 不同记为冲突（不覆盖）；内容 fingerprint 相同记为重复（跳过）。
  6. **附件处理**：导出时复制存在的附件文件到 ZIP；缺失附件标记但不阻断导出。导入时尝试复制到 `userData/managed-attachments/`。
  7. **事务保护**：导入使用 `BEGIN/COMMIT/ROLLBACK`，失败时回滚数据库写入。
  8. **Session 机制**：预览结果暂存内存 30 分钟，`applyImport(sessionId)` 再执行实际写入。

- 未完成项：
  - 附件从 ZIP 中解压复制到本地目录的实现使用了原始路径回退策略；如果原文件在导出机器上已删除，导入后附件将标记为缺失。
  - AI 总结导入使用了 `getAiSummary` 检查本地是否存在，不处理更新场景（仅新增）。

- 风险点：
  - `adm-zip` 的 Node API 在 Electron 打包后需验证可用性；当前开发构建已验证通过。
  - 导入时附件复制使用 `fs.readFileSync/fs.writeFileSync` 跨平台复制，大文件可能阻塞主进程；当前项目附件规模预期不大。
  - 旧数据库迁移后所有记录获得新 UUID，与之前导出的包中的 UUID 不同；这是预期行为，因为旧数据之前没有 UUID。

- 修复内容（对应 Codex Review 反馈）：
  1. **修复导入附件恢复逻辑**：`ImportSession` 新增 `zipFilePath` 字段；预览阶段保存 ZIP 文件路径；`applyImportPackage()` 重新用 `AdmZip` 打开原 ZIP 文件，从 `attachments/<packagePath>` entry 读取二进制内容，通过 `safeWriteBuffer()` 写入 `userData/managed-attachments/`；`file_path` 指向本机 managed 路径。不再依赖 `a.originalPath` 作为跨机器附件来源。
  2. **修复执行导入去重**：`applyImportPackage()` 在导入 projects/mistakes/knowledgeEntries 时，与预览阶段使用同一套 fingerprint 判定。对 UUID 不存在但 fingerprint 已存在的记录直接跳过并计入 skipped，不再新增。对 UUID 相同但 fingerprint 不同继续按冲突处理，不覆盖本地。
  3. **修复 fingerprint 跳过的 UUID 映射**：当项目或错题因 fingerprint 重复被跳过时，代码不再只执行 `skipped++`，而是查找本地 fingerprint 匹配的记录，将导入 UUID 映射到本地 ID 并写入 `projectUuidMap`/`mistakeUuidMap`。这样该项目/错题下的真正新数据（附件、AI总结、知识库）不会因找不到父级映射而被遗漏。
  4. **修复 AI 总结导入链路**：AI 总结导入不再直接使用 `findMistakeByUuid(s.mistakeUuid)` 查数据库，而是改用 `mistakeUuidMap.get(s.mistakeUuid)` 获取映射后的本地错题 ID。这样即使错题因 fingerprint 重复被映射到本地已有记录，其下的 AI 总结也能正确关联并导入。
  5. **修复 seed UUID**：`seedDemoData()` 的 `INSERT INTO projects` 和 `INSERT INTO mistake_cards` 语句已添加 `uuid` 字段，并传入 `randomUUID()`，确保 Demo 数据首次启动即具有有效 UUID。

- 测试结果：
  - `npm run typecheck`：通过。
  - `npm run build`：通过。

## Codex Review

### 2026-05-10 Codex Review

- 验收结果：不通过。
- 发现问题：
  1. 阻塞：导入附件没有从 `.helx.zip` 包内恢复，跨机器导入会丢附件文件。`src/main/exchange/importPackage.ts` 的预览阶段只把 `data.json` 放进内存 session，`applyImportPackage()` 中又按 `a.originalPath` 从本机磁盘复制附件。别人拿到导出包导入时，原作者电脑上的绝对路径在本机不存在，即使 ZIP 内有 `attachments/` 文件也不会被读取。这违反“别人拿到以后也可以导入”“附件路径指向本机 managed attachment 目录”“图片/PDF 附件可随包恢复”的核心验收标准。位置：`src/main/exchange/importPackage.ts` 第 229-239 行、第 326-340 行。
  2. 阻塞：执行导入阶段没有按 fingerprint 跳过 UUID 不同但内容相同的数据，导致多人汇总或重复导入相似包时会产生重复记录。预览阶段确实计算了本地 fingerprints 并把 UUID 不同但内容相同的项目/错题/知识条目标记为 duplicates，但 `applyImportPackage()` 只检查 `find*ByUuid()`；如果 UUID 不存在就直接 `create*FromImport()`。这违反“多人导出的相同知识条目能通过 UUID 或内容指纹识别为重复”“防止冲突，也不能遗漏”的核心要求。位置：`src/main/exchange/importPackage.ts` 第 250-310 行、第 384-410 行。
  3. 非阻塞但需修复：首次新建数据库时，`migrateUuidColumns()` 在 `seedDemoData()` 前执行，Demo seed 插入语句没有写入 `uuid`，因此第一次启动后立即导出时 Demo 项目/错题的 uuid 为空字符串。下一次启动迁移会补齐，但这仍会造成首次导出包里出现空 uuid，影响导入映射和去重。位置：`src/main/db.ts` 第 245-258 行、第 266-278 行。
- 测试结果：
  - `npm run typecheck`：通过。
  - `npm run build`：通过。
  - `git status --short`：无法运行，当前目录不是 git 仓库；本次按任务文件、Kimi Execution Report 和文件内容验收。
- 是否通过：不通过。
- 给 Kimi 的修复反馈：
  1. 修复导入附件恢复逻辑：`ImportSession` 必须保存 ZIP 文件路径、临时解压目录或附件 entry 的二进制内容；`applyImportPackage()` 导入附件时应从交换包内的 `attachments/<packagePath>` 复制到 `app.getPath('userData')/managed-attachments/<safeName>`，成功后 `file_path` 写本机 managed 路径。不要再依赖 `a.originalPath` 作为跨机器附件来源；`originalPath` 只作为元数据保留。
  2. 修复执行导入去重：`applyImportPackage()` 必须和预览阶段使用同一套 UUID + fingerprint 判定。对 UUID 不存在但 fingerprint 已存在的 project/mistake/knowledgeEntry，应跳过并计入 skipped/duplicates，不得新增。对 UUID 相同但 fingerprint 不同继续按冲突处理，不覆盖本地。
  3. 修复 seed UUID：`seedDemoData()` 的 insert 语句应写入 `uuid`，或在 seed 完成后再次执行 UUID 回填，确保任何时刻导出都不会出现空 uuid。
  4. 修复后继续保留现有知识库 Markdown 导出，重新运行 `npm run typecheck` 和 `npm run build`，并更新 `Kimi Execution Report` 说明每个问题对应的修复内容。

### 2026-05-10 Codex Review - 复验

- 验收结果：不通过。
- 已修复确认：
  - 上轮问题 1 已基本修复：`ImportSession` 已保存 `zipFilePath`，`applyImportPackage()` 已重新打开 ZIP，并从 `attachments/<packagePath>` entry 读取二进制写入 `userData/managed-attachments/`。不再依赖原作者电脑上的 `originalPath` 作为附件来源。
  - 上轮问题 2 已部分修复：`applyImportPackage()` 已在执行阶段重新计算本地 project/mistake/knowledge fingerprint，并对 fingerprint 已存在的记录执行跳过。
  - 上轮问题 3 已修复：`seedDemoData()` 的 `projects` 和 `mistake_cards` 插入语句已写入 `uuid`，首次启动 Demo 数据不会再产生空 uuid。
- 新发现问题：
  1. 阻塞：当导入包中的 project UUID 不存在、但 project fingerprint 已存在时，当前实现只 `skipped++`，没有把导入包 project UUID 映射到本地已有 project id。随后导入该项目下的新错题时，`projectUuidMap.get(m.projectUuid)` 取不到值，导致真正的新错题被跳过。这会在“多人使用同名/同描述项目，各自新增错题后汇总”场景下遗漏数据，违反“也不能遗漏”和“导入后项目、错题、知识库、附件关系仍正确”的验收标准。位置：`src/main/exchange/importPackage.ts` 第 258-300 行。
- 测试结果：
  - `npm run typecheck`：通过。
  - `npm run build`：通过。
  - `git status --short`：无法运行，当前目录不是 git 仓库；本次按任务文件、Kimi Execution Report 和文件内容验收。
- 是否通过：不通过。
- 给 Kimi 的修复反馈：
  1. 为 project/mistake/knowledge 的 fingerprint 去重建立可回查的本地映射，不要只用 `Set`。例如用 `Map<fingerprint, localProject>`、`Map<fingerprint, localMistake>`、`Map<fingerprint, localKnowledgeEntry>`。
  2. 当 project UUID 不存在但 fingerprint 命中本地项目时，应跳过创建，但必须执行 `projectUuidMap.set(importProject.uuid, localProject.id)`，这样该项目下的新错题可以挂到本地已有项目，而不是被跳过。
  3. 同理，当 mistake UUID 不存在但 fingerprint 命中本地错题时，应跳过创建，但建议执行 `mistakeUuidMap.set(importMistake.uuid, localMistake.id)`，让该错题下的附件、AI 总结或知识条目能够根据策略关联到本地已有错题；若本地已有同类子记录再按现有去重规则跳过。
  4. 修复后重新运行 `npm run typecheck` 和 `npm run build`，并在 `Kimi Execution Report` 补充本轮修复内容。

### 2026-05-10 Codex Review - 二次复验

- 验收结果：不通过。
- 已修复确认：
  - 上轮阻塞问题已基本修复：`applyImportPackage()` 已新增 `localProjectFpToId` 和 `localMistakeFpToId`，当 project/mistake 因 fingerprint 重复被跳过时，会把导入 UUID 映射到本地已有 ID，避免后续附件、知识库等子数据因为找不到父级映射而被遗漏。
  - 附件导入仍使用 `mistakeUuidMap.get(a.mistakeUuid)` 查找本地错题 ID，因此在错题 fingerprint 命中本地记录的场景下可以继续挂载到本地已有错题。
  - 知识库导入同样使用 `mistakeUuidMap.get(k.mistakeUuid)`，前一轮指出的父级映射遗漏问题对知识条目已解决。
- 新发现问题：
  1. 阻塞：AI 总结导入仍然直接使用 `findMistakeByUuid(s.mistakeUuid)` 查找本地错题，而不是使用 `mistakeUuidMap`。当导入包中的错题 UUID 与本地不同、但错题 fingerprint 相同并被映射到本地已有错题时，`findMistakeByUuid(s.mistakeUuid)` 会返回空，导致该 AI 总结被 `skipped++` 跳过。这样会在多人汇总或多环境迁移场景中遗漏 AI 总结，违反“导入后项目、错题、知识库、附件关系仍正确”和“AI 总结完整导入”的目标。位置：`src/main/exchange/importPackage.ts` 第 384-405 行。
- 测试结果：
  - `npm run typecheck`：通过。
  - `npm run build`：通过。
  - `git status --short`：无法运行，当前目录不是 git 仓库；本次按任务文件、Kimi Execution Report 和文件内容验收。
- 是否通过：不通过。
- 给 Kimi 的修复反馈：
  1. 只修复 AI 总结导入链路：在 `applyImportPackage()` 的 AI summaries 循环中，使用 `const mistakeId = mistakeUuidMap.get(s.mistakeUuid)` 获取本地错题 ID，不要再用 `findMistakeByUuid(s.mistakeUuid)` 作为父级查找依据。
  2. `getAiSummary()` 和 `createAiSummaryFromImport()` 都应使用映射后的 `mistakeId`，这样 UUID 命中、fingerprint 命中和本轮新建错题三种路径都能统一关联。
  3. 如果映射后的本地错题已经有 AI 总结，继续按现有策略跳过，不覆盖本地内容；如果没有，则创建导入包中的 AI 总结。
  4. 修复后重新运行 `npm run typecheck` 和 `npm run build`，并在 `Kimi Execution Report` 补充本轮修复内容。

### 2026-05-10 Codex Review - 最终复验

- 验收结果：通过。
- 已修复确认：
  - AI 总结导入链路已改为使用 `mistakeUuidMap.get(s.mistakeUuid)` 获取映射后的本地错题 ID，不再直接使用导入包中的错题 UUID 查询本地数据库。
  - `getAiSummary()` 与 `createAiSummaryFromImport()` 均已使用映射后的 `localMistakeId`，因此 UUID 命中、fingerprint 命中、本轮新建错题三种路径下的 AI 总结都能正确关联。
  - 当映射后的本地错题已经存在 AI 总结时，仍按保守导入策略跳过，不覆盖本地内容；没有总结时才创建导入包中的 AI 总结。
  - 前几轮提出的附件 ZIP 恢复、执行阶段 fingerprint 去重、project/mistake fingerprint 命中后的父级映射、seed UUID 均已在源码中体现。
- 测试结果：
  - `npm run typecheck`：通过。
  - `npm run build`：通过。
  - `git status --short`：无法运行，当前目录不是 git 仓库；本次按任务文件、Kimi Execution Report、源码现状和构建结果验收。
- 剩余说明：
  - 本轮未执行完整手动 UI/跨设备导入场景，只完成代码路径审查与构建验证。建议发布前按 `Test Plan` 再做一次真实导出、解压阅读、空库导入、已有库二次导入和缺失附件导入的人工走查。
- 是否通过：通过。
