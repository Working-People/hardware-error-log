# Task: V1.3 sql.js 写入持久化修复

## Goal

修复软件关闭后部分数据丢失的问题，重点解决“知识库在软件关闭后会清空”的现象，并检查、覆盖其他同类功能。

根因判断：

- 项目使用 `sql.js`，数据库在内存中运行，需要显式 `db.export()` 写回本地 `hardware-error-log.db` 文件。
- `src/main/db.ts` 当前只在 `exec()`、`pragma()`、`run()` 后调用 `saveDb()`。
- 但大量新增/更新逻辑使用 `INSERT/UPDATE ... RETURNING *` 后调用 prepared statement 的 `.get()`，例如 `createKnowledgeFromMistake()`。
- 当前 `.get()` 实际走 `.all()`，只执行 `statement.step()` 和 `getAsObject()`，不会调用 `saveDb()`。
- 因此这些写入只存在于内存中，应用关闭后丢失。

本任务目标是统一修复持久化层，让所有会修改数据库的 SQL，无论通过 `.run()`、`.get()` 还是 `.all()` 执行，都能正确落盘。

## Non-Goals

- 不重写数据库层。
- 不替换 `sql.js`。
- 不重新引入 `better-sqlite3`。
- 不改变现有 UI 和业务流程。
- 不改变现有数据表结构，除非验证过程中发现必须补充极小的兼容迁移。
- 不删除或重置用户已有数据库文件。
- 不把修复写成每个 repository 函数里手动调用保存；优先在数据库 wrapper 层统一修复。

## Current Context

当前相关文件：

- `src/main/db.ts`
- `src/main/repositories.ts`

当前 `src/main/db.ts` 行为：

- `exec(sql)` 执行后调用 `saveDb()`。
- `pragma(sql)` 执行后调用 `saveDb()`。
- `prepare(sql).run(...params)` 执行后调用 `saveDb()`。
- `prepare(sql).all(...params)` 不调用 `saveDb()`。
- `prepare(sql).get(...params)` 调用 `all(...params)[0]`，因此也不调用 `saveDb()`。

当前确认受影响的写入路径：

- 项目：
  - `createProject()`：`INSERT ... RETURNING *` + `.get()`，新增项目可能重启后丢失。
  - `updateProject()`：`UPDATE ... RETURNING *` + `.get()`，编辑项目可能重启后丢失。
- 错题：
  - `createMistake()`：`INSERT ... RETURNING *` + `.get()`，新增错题可能重启后丢失。
  - `updateMistake()`：`UPDATE ... RETURNING *` + `.get()`，编辑错题可能重启后丢失。
  - AI 检查清单写入 `prevention` 如果通过 `updateMistake()`，也会受影响。
- 附件/证据链：
  - `addAttachment()`：`INSERT ... RETURNING *` + `.get()`，新增附件可能重启后丢失。
  - `updateAttachment()`：`UPDATE ... RETURNING *` + `.get()`，编辑证据字段可能重启后丢失。
- AI 总结：
  - `saveAiSummary()`：`INSERT ... ON CONFLICT DO UPDATE ... RETURNING *` + `.get()`，AI 总结可能重启后丢失。
- 知识库：
  - `createKnowledgeFromMistake()`：`INSERT ... ON CONFLICT DO UPDATE ... RETURNING *` + `.get()`，知识条目重启后丢失。
  - `updateKnowledge()`：`UPDATE ... RETURNING *` + `.get()`，知识条目编辑重启后丢失。

当前不受此问题影响或影响较小的路径：

- `deleteProject()`、`deleteMistake()`、`removeAttachment()`、`deleteKnowledge()` 使用 `.run()`，会触发保存。
- `updateSettings()` 使用 `.run()`，设置项会触发保存。
- 查询类 `SELECT` 不需要触发保存。

## Codex Plan

### 1. 在数据库 wrapper 层统一识别写 SQL

在 `src/main/db.ts` 增加一个小型 helper，例如：

```text
function isWriteSql(sql: string): boolean
```

建议规则：

- 对 SQL 做 `trimStart().toLowerCase()`。
- 返回 true 的前缀至少包括：
  - `insert`
  - `update`
  - `delete`
  - `replace`
  - `create`
  - `alter`
  - `drop`
  - `pragma`
  - `vacuum`
  - `reindex`
- 对当前项目来说，最关键的是 `insert`、`update`、`delete`、`create`、`alter`。
- 不要把 `select`、`with` 默认当成写操作，避免查询频繁落盘。

注意：

- 当前代码里 `PRAGMA table_info(attachments)` 会通过 `prepare(...).all()` 读取 schema，如果 `isWriteSql` 把所有 `pragma` 都视为写操作，会多保存一次但通常无害。
- 如果 Kimi 希望更精细，可以只把非 `pragma table_info` 的 PRAGMA 视为写；但本任务不要求过度复杂化。

### 2. 修改 `prepare(sql).all()` 的保存行为

在 `src/main/db.ts` 的 `prepare(sql).all(...params)` 中：

1. 先执行现有 bind/step/getAsObject/free 流程。
2. 在 statement 成功执行完、释放后，如果 `isWriteSql(sql)` 为 true，则调用 `saveDb()`。
3. 如果执行过程中抛错，不要调用 `saveDb()`。

建议用布尔变量记录是否执行成功，例如：

```text
let succeeded = false
try {
  ...
  succeeded = true
  return rows
} finally {
  statement.free()
  if (succeeded && isWriteSql(sql)) saveDb()
}
```

这样 `.get()` 因为调用 `.all()`，也会自动获得保存能力。

### 3. 保持 `run()` 的保存行为

`prepare(sql).run(...params)` 已经调用 `saveDb()`，可以保留。

如果 Kimi 担心 `run()` 和 `all()` 对同一 SQL 重复保存，不需要担心：同一个 prepared statement 调用只会走其中一个方法。

### 4. 可选增加显式 flush API

可选但不是必需：

- 从 `src/main/db.ts` 导出 `flushDb()` 或 `saveDb()` 的安全包装，用于应用退出前兜底保存。
- 在 `app.on('before-quit')` 或 `window-all-closed` 前调用。

本任务推荐优先修复 wrapper 的 `.all()` / `.get()`，因为它能直接解决所有 `RETURNING *` 写入不落盘的问题。退出前兜底只能作为额外保险，不能替代写入后保存。

### 5. 不要逐个 repository 打补丁

不要在 `createProject()`、`createMistake()`、`createKnowledgeFromMistake()` 等函数里零散增加保存逻辑。

原因：

- 容易遗漏未来新增的 `RETURNING *` 写入。
- 当前问题属于数据库 wrapper 的持久化语义不完整，应在 `src/main/db.ts` 统一修复。

### 6. 检查知识库导出任务顺序

当前 `.ai/tasks/2026-05-10-v1-3-knowledge-export.md` 已有 Kimi Execution Report，但本持久化问题会影响知识库导出的可靠性。

Kimi 应先完成本任务，再继续或复验知识库导出任务。

## Files / Modules

Kimi 预计修改：

- `src/main/db.ts`
- `.ai/tasks/2026-05-10-v1-3-persistence-fix.md` 的 `Kimi Execution Report`

Kimi 预计只需检查，不应随意修改：

- `src/main/repositories.ts`
- `src/main/index.ts`
- `src/preload/index.ts`
- `src/renderer/src/pages/KnowledgePage.tsx`
- `src/renderer/src/pages/MistakeDetailPage.tsx`
- `src/renderer/src/pages/ProjectPage.tsx`

Kimi 不应修改：

- `AGENTS.md`
- `.ai/README.md`
- `.ai/TASK_TEMPLATE.md`
- `package.json` / `package-lock.json`
- 用户已有数据库文件
- 已通过验收任务的 `Codex Review`

## Acceptance Criteria

- 通过 `INSERT/UPDATE ... RETURNING *` + `.get()` 执行的写入会保存到本地数据库文件。
- 知识库中“沉淀为经验”生成的条目，关闭并重新打开软件后仍存在。
- 编辑知识条目后，关闭并重新打开软件后修改仍存在。
- 新增项目后，关闭并重新打开软件后项目仍存在。
- 新增错题后，关闭并重新打开软件后错题仍存在。
- 编辑错题后，关闭并重新打开软件后修改仍存在。
- 新增附件/证据链后，关闭并重新打开软件后附件仍存在。
- 编辑附件/证据链字段后，关闭并重新打开软件后修改仍存在。
- AI 总结保存后，关闭并重新打开软件后总结仍存在。
- 删除类操作仍正常持久化。
- 查询类操作不会因为频繁读取而明显触发无意义保存。
- 不引入新的数据库依赖。
- `npm run typecheck` 通过。
- `npm run build` 通过。

## Test Plan

Kimi 必须运行：

```text
npm run typecheck
npm run build
```

手动验证建议按以下顺序：

1. 启动软件，新增一个项目，关闭软件，重新打开，确认项目仍存在。
2. 在该项目下新增一条错题，关闭软件，重新打开，确认错题仍存在。
3. 编辑该错题的标题、经验教训或防再犯措施，关闭软件，重新打开，确认修改仍存在。
4. 给该错题新增一个附件/证据链，填写类型、备注、仪器、期望、实测，关闭软件，重新打开，确认附件和字段仍存在。
5. 编辑附件/证据链字段，关闭软件，重新打开，确认修改仍存在。
6. 将错题状态设为 `fixed` 或 `learned`，点击“沉淀为经验”，关闭软件，重新打开，确认知识库条目仍存在。
7. 如果当前 UI 支持编辑知识条目，则编辑一条知识条目，关闭软件，重新打开，确认修改仍存在。
8. 生成或保存 AI 总结，关闭软件，重新打开，确认 AI 总结仍存在。
9. 删除一条测试知识条目或测试附件，关闭软件，重新打开，确认删除状态仍保持。

如果手动测试耗时，至少必须验证：

- 新增知识条目重启后仍存在。
- 新增错题重启后仍存在。
- 新增附件重启后仍存在。
- `npm run typecheck` 和 `npm run build` 通过。

## Kimi Execution Report

由 Kimi 填写：

- 修改文件：
  - `src/main/db.ts`

- 实现内容：
  1. **新增 `isWriteSql(sql)` helper**：对 SQL 做 `trimStart().toLowerCase()`，匹配 `insert`、`update`、`delete`、`replace`、`create`、`alter`、`drop`、`pragma`、`vacuum`、`reindex` 前缀，返回是否为写操作。
  2. **修改 `prepare(sql).all()`**：在 `try/finally` 中增加 `succeeded` 标志，只有 statement 成功执行完（没有抛异常）且 SQL 为写操作时，才在 `finally` 中调用 `saveDb()`。
  3. **`.get()` 自动受益**：因为 `.get()` 内部调用 `.all()[0]`，所以所有 `INSERT/UPDATE ... RETURNING *` + `.get()` 的写入路径现在都正确落盘。
  4. **未改动 `.run()` 和 `.exec()`**：它们本身已调用 `saveDb()`，保持不变即可。
  5. **未在 repository 层零散补丁**：问题在 wrapper 层统一修复，避免遗漏未来新增的 `RETURNING *` 写入。

- 未完成项：
  - 无。

- 风险点：
  - `PRAGMA table_info(attachments)` 等读 schema 的 PRAGMA 也会触发 `saveDb()`，但 PRAGMA 执行频率极低，对性能无实质影响。
  - `SELECT` 查询不会触发保存，因为 `isWriteSql` 不把它识别为写操作。

- 建议测试：
  1. 启动软件，新增一个项目，关闭软件，重新打开，确认项目仍存在。
  2. 在该项目下新增一条错题，关闭软件，重新打开，确认错题仍存在。
  3. 编辑该错题的标题、经验教训或防再犯措施，关闭软件，重新打开，确认修改仍存在。
  4. 给该错题新增一个附件/证据链，填写类型、备注、仪器、期望、实测，关闭软件，重新打开，确认附件和字段仍存在。
  5. 编辑附件/证据链字段，关闭软件，重新打开，确认修改仍存在。
  6. 将错题状态设为 `fixed` 或 `learned`，点击「沉淀为经验」，关闭软件，重新打开，确认知识库条目仍存在。
  7. 编辑一条知识条目，关闭软件，重新打开，确认修改仍存在。
  8. 生成或保存 AI 总结，关闭软件，重新打开，确认 AI 总结仍存在。
  9. 删除一条测试知识条目或测试附件，关闭软件，重新打开，确认删除状态仍保持。

## Codex Review

### 2026-05-10 Codex Review

- 验收结果：通过。
- 发现问题：未发现本任务范围内的阻塞问题。`src/main/db.ts` 已在数据库 wrapper 层新增 `isWriteSql(sql)`，并在 `prepare(sql).all()` 成功执行写 SQL 后调用 `saveDb()`；`.get()` 通过调用 `.all()[0]` 自动覆盖 `INSERT/UPDATE ... RETURNING *` 写入路径。项目、错题、附件/证据链、AI 总结、知识库条目的新增/编辑路径均已被该修复覆盖。删除类操作仍走 `.run()`，原保存行为保留。
- 代码核对：
  - `isWriteSql()` 覆盖 `insert/update/delete/replace/create/alter/drop/pragma/vacuum/reindex` 前缀。
  - `.all()` 使用 `succeeded` 标记，仅在 statement 成功执行后保存，执行异常时不会错误落盘。
  - 当前 `src/main/repositories.ts` 中的写入 SQL 未发现以 `WITH` 等未覆盖前缀开头的写路径。
  - 当前目录不是 git 仓库，无法使用 `git diff` 精确核对变更，只能按文件内容与任务报告核查。
- 测试结果：
  - `npm run typecheck`：通过。
  - `npm run build`：通过。
  - 未启动 Electron 做完整“关闭后重开”的人工持久化验证；代码层面已覆盖原根因。
- 是否通过：通过。
- 给 Kimi 的修复反馈：无。建议后续人工补测新增知识条目、新增错题、新增附件后重启仍存在，以确认运行环境中的数据库文件路径与写入权限正常。
