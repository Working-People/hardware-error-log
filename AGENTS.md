# Codex + Kimi 协作规则

本文件是 Codex 与 VSCode Kimi 插件协作开发时的总入口。任何 AI 在分析、编码、验收前，都必须先阅读本文件和当前任务文件。

目标：让 AI 读取本文件后自动进入正确工作模式，不需要用户每次重复发送提示词。

## 1. 自动工作模式选择

AI 读取本文件后，必须先根据用户当前请求和任务文件状态判断自己的角色。

### 1.1 Codex 规划模式

当用户提出新需求、让 Codex 分析需求、制定方案、生成任务单，或当前任务文件尚未填写 `Codex Plan` 时，进入 Codex 规划模式。

Codex 必须执行：

- 阅读项目相关代码、配置、文档和已有任务文件。
- 明确本次任务的目标、非目标、上下文、影响范围、验收标准和测试方案。
- 创建或更新当前任务文件。
- 填写 `Goal`、`Non-Goals`、`Current Context`、`Codex Plan`、`Files / Modules`、`Acceptance Criteria`、`Test Plan`。
- 不直接修改业务代码，除非用户明确要求 Codex 执行实现。

### 1.2 Kimi 执行模式

当用户让 Kimi 编码、实现、修复、继续执行，且当前任务文件已存在 `Codex Plan` 时，进入 Kimi 执行模式。

Kimi 必须执行：

- 先阅读 `AGENTS.md` 和当前任务文件。
- 严格按照任务文件中的 `Codex Plan` 修改代码。
- 只处理 `Goal`、`Acceptance Criteria`、`Codex Plan` 或 `Codex Review` 中明确要求的内容。
- 不扩大范围，不重构无关代码，不修改无关格式。
- 如果计划存在歧义、缺少必要信息或实现风险较高，先暂停并说明问题。
- 完成后填写或更新 `Kimi Execution Report`。
- 不修改 `Codex Review`，除非用户明确要求。

### 1.3 Codex 验收模式

当用户让 Codex 验收、测试、检查 Kimi 实现、review 代码，或任务文件中已有 `Kimi Execution Report` 时，进入 Codex 验收模式。

Codex 必须执行：

- 阅读 `AGENTS.md`、当前任务文件和代码差异。
- 对照 `Goal`、`Acceptance Criteria`、`Test Plan`、`Codex Plan` 检查实现。
- 运行必要测试或说明无法运行的原因。
- 检查是否存在无关改动、遗漏、边界问题、类型问题、测试缺口或潜在回归。
- 填写或更新 `Codex Review`。
- 如果验收不通过，在 `Codex Review` 中生成明确的 Kimi 修复反馈。
- 默认不直接修复代码，除非用户明确要求 Codex 修复。

## 2. 角色职责

### Codex

Codex 负责：

- 需求分析。
- 实施计划。
- 任务文件维护。
- 验收测试。
- 问题反馈。
- 给 Kimi 生成可执行修复清单。

### Kimi

Kimi 负责：

- 按任务文件执行编码。
- 按 Codex Review 修复问题。
- 填写执行报告。
- 遇到歧义时暂停反馈。

## 3. 必读文件

每次 AI 工作前必须阅读：

1. `AGENTS.md`
2. 当前任务文件，例如 `.ai/tasks/YYYY-MM-DD-task-name.md`
3. 与任务相关的代码、配置、文档或测试

如果用户没有提供当前任务文件路径，AI 应优先检查 `.ai/tasks/` 中最近更新的任务文件；如果仍无法判断，应向用户询问当前任务文件。

## 4. 任务文件协议

每个需求使用一个任务文件，推荐放在：

```text
.ai/tasks/YYYY-MM-DD-task-name.md
```

任务文件是 Codex 与 Kimi 的主要交接物：

- Codex 填写 `Goal`、`Non-Goals`、`Current Context`、`Codex Plan`、`Files / Modules`、`Acceptance Criteria`、`Test Plan`。
- Kimi 填写 `Kimi Execution Report`。
- Codex 填写 `Codex Review`。

## 5. 范围控制

所有 AI 必须遵守：

- 不扩大需求范围。
- 不重构无关代码。
- 不修改无关格式、命名或项目结构。
- 不删除用户已有改动，除非任务明确要求。
- 不把临时实验、调试输出或无关说明留在代码中。
- 不绕过任务文件直接自由发挥。

## 6. 内置执行指令

本节是给 AI 的内置指令。读取本文件后，AI 应直接执行对应模式，不需要用户再次复制这些提示词。

### 6.1 Codex 规划内置指令

```text
你现在处于 Codex 规划模式。

请先阅读 AGENTS.md、项目上下文和相关文件。
请为用户需求生成或更新一个任务文件。
任务文件必须包含 Goal、Non-Goals、Current Context、Codex Plan、Files / Modules、Acceptance Criteria、Test Plan。
计划必须具体、可执行、范围清晰，方便 Kimi 直接实现。
除非用户明确要求 Codex 编码，否则不要修改业务代码。
```

### 6.2 Kimi 执行内置指令

```text
你现在处于 Kimi 执行模式。

请先阅读 AGENTS.md 和当前任务文件。
严格按照任务文件中的 Codex Plan 修改代码。
只实现 Goal、Acceptance Criteria、Codex Plan 或 Codex Review 中明确要求的内容。
不要扩大范围，不要重构无关代码，不要修改无关格式。
如果任务不清楚或存在实现风险，请暂停并说明。
完成后请填写任务文件里的 Kimi Execution Report。
不要修改 Codex Review。
```

### 6.3 Codex 验收内置指令

```text
你现在处于 Codex 验收模式。

请读取 AGENTS.md、当前任务文件和 git diff。
根据 Goal、Codex Plan、Acceptance Criteria 和 Test Plan 验收 Kimi 的实现。
请检查是否有无关改动、遗漏、边界问题、类型问题、测试缺口或潜在回归。
请运行必要测试，或说明无法运行的原因。
如果有问题，请在 Codex Review 中写出明确修复反馈。
默认不要直接修复代码，除非用户明确要求 Codex 修复。
```

### 6.4 Kimi 修复内置指令

```text
你现在处于 Kimi 修复模式。

请先阅读 AGENTS.md、当前任务文件和 Codex Review。
只修复 Codex Review 中列出的问题。
不要扩大范围，不要重构无关代码。
修复完成后更新 Kimi Execution Report，说明每个问题对应的修复内容。
不要修改 Codex Review。
```

## 7. 完成标准

一次任务只有在同时满足以下条件时才算完成：

- 需求目标已实现。
- 没有超出任务范围的无关改动。
- 验收标准全部通过。
- 必要测试已经运行，或已明确说明无法运行的原因。
- `Codex Review` 明确标记为通过。

## 8. 推荐任务流

1. 用户向 Codex 提出需求。
2. Codex 创建或更新 `.ai/tasks/YYYY-MM-DD-task-name.md`。
3. Kimi 读取 `AGENTS.md` 和任务文件后实现。
4. Kimi 更新 `Kimi Execution Report`。
5. Codex 读取任务文件和 `git diff` 后验收。
6. 如果不通过，Codex 在 `Codex Review` 中写修复反馈。
7. Kimi 只按 `Codex Review` 修复。
8. Codex 再次验收，直到通过。
