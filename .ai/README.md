# Codex + Kimi AI Workspace

此目录用于管理 Codex 与 VSCode Kimi 插件之间的协作任务、执行记录和验收反馈。

## Directory Structure

```text
.ai/
  README.md
  TASK_TEMPLATE.md
  tasks/
```

## Workflow

### 1. Create a Task

新需求开始时，从 `TASK_TEMPLATE.md` 复制一份到 `tasks/`：

```text
.ai/tasks/YYYY-MM-DD-task-name.md
```

由 Codex 填写：

- `Goal`
- `Non-Goals`
- `Current Context`
- `Codex Plan`
- `Files / Modules`
- `Acceptance Criteria`
- `Test Plan`

### 2. Let Kimi Implement

把任务文件路径交给 Kimi，并使用以下提示词：

```text
请先阅读 AGENTS.md 和当前任务文件。
严格按照任务文件中的 Codex Plan 修改代码。
不要扩大范围，不要重构无关代码。
完成后请填写任务文件里的 Kimi Execution Report。
不要修改 Codex Review。
```

Kimi 完成后应填写：

- 修改文件
- 实现内容
- 未完成项
- 风险点
- 建议测试

### 3. Let Codex Review

Kimi 完成实现后，让 Codex 读取任务文件和代码差异：

```text
请读取 AGENTS.md、当前任务文件和 git diff。
根据 Acceptance Criteria 和 Test Plan 验收 Kimi 的实现。
如果有问题，请在 Codex Review 中写出明确修复反馈。
```

Codex 应检查：

- 是否实现目标。
- 是否遵守计划。
- 是否有无关改动。
- 是否存在 bug、边界遗漏或测试缺口。
- 是否需要 Kimi 继续修复。

### 4. Fix Loop

如果 Codex Review 不通过，将 `Codex Review` 中的问题反馈给 Kimi，只要求修复列出的问题。

推荐提示词：

```text
请修复 Codex Review 中列出的问题。
只修复这些问题，不要扩大范围，不要重构无关代码。
修复完成后更新 Kimi Execution Report。
```

## Recommended Conventions

- 每个任务只解决一个明确需求。
- 任务文件名使用英文短横线，方便命令行和工具读取。
- 中文需求可以写在任务内容中。
- 每轮实现和验收都保留在同一个任务文件里，形成可追溯记录。
