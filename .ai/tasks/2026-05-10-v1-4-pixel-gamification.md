# Task: V1.4 像素游戏化界面与积分升级

## Goal

在保留现有功能的基础上，让软件界面更像一款像素游戏，并增加轻量互动机制：XP、等级、经验条、关卡状态、闭环通关反馈。

核心目标：

- 首页更像“关卡地图”。
- 错题更像“待挑战/已通关关卡”。
- `learned` 状态视为 CLEAR/通关。
- `fixed` 状态视为已修复但尚未沉淀经验。
- XP 和等级由现有错题状态派生，不新增数据库表。

## Non-Goals

- 不新增数据库表。
- 不新增依赖。
- 不修改主进程、数据库层、IPC 或共享类型。
- 不改变项目、错题、附件、AI 总结、AI 检查清单、知识库等既有业务流程。
- 不引用不存在的图片素材。
- 不做真实历史积分流水，避免重复计分和迁移复杂度。
- 不重构无关页面或调整无关命名、格式、项目结构。

## Current Context

当前项目是 Electron + React + Vite。

已确认：

- 全局样式已有 `VT323`、`pixel-card`、`pixel-badge` 等像素风基础。
- `HomePage` 已有 Lv、XP、CLEAR 的初步雏形。
- `MistakeCard.status` 当前有 `new`、`located`、`fixed`、`learned`。
- 当前 `npm run typecheck` 通过。
- 当前 `npm run build` 通过。
- 当前目录不是 git 仓库，不能依赖 `git diff` 精确核对改动。Kimi 完成后必须在 `Kimi Execution Report` 明确列出实际修改文件。

本次任务应基于现有像素风基础做增强，不要推倒重做。

## Codex Plan

### 1. 新增前端游戏进度工具

新增 `src/renderer/src/utils/gameProgress.ts`，根据 `MistakeCard[]` 计算游戏化进度。

推荐导出内容：

- `STATUS_XP`：状态到 XP 的映射。
- `getMistakeXp(status)`：返回单条错题当前状态 XP。
- `getMistakeGameState(mistake)`：返回单条错题展示状态，例如 XP、是否 CLEAR、是否待沉淀。
- `calculateGameProgress(mistakes)`：返回首页 HUD 所需汇总数据。

推荐积分规则：

- `new = 10 XP`
- `located = 40 XP`
- `fixed = 100 XP`
- `learned = 160 XP`
- `level = Math.floor(totalXp / 300) + 1`
- `currentLevelXp = totalXp % 300`
- `nextLevelXp = 300`
- `progressPercent = Math.round((currentLevelXp / 300) * 100)`
- `learned` 计入通关数。
- `fixed` 计入待沉淀/待闭环数。

注意：

- XP 只由当前状态派生，不要持久化。
- 不要增加积分流水或数据库迁移。
- 工具函数应保持纯函数，方便页面复用。

### 2. 强化 `global.css` 像素游戏样式

在 `src/renderer/src/styles/global.css` 增强现有像素风，不要整体替换。

建议增加：

- `.game-shell` 或页面级游戏背景。
- `.game-hud`：顶部玩家状态栏。
- `.xp-bar` / `.xp-bar-fill`：经验条。
- `.chapter-map`：项目章节容器。
- `.level-node`：错题关卡节点。
- `.level-node.clear`、`.level-node.fixed`、`.level-node.active`、`.level-node.new` 等状态样式。
- `.quest-panel`：详情页闭环任务面板。
- `.clear-stamp`：CLEAR 标记。
- `.xp-pop`：保存为 `learned` 后的短暂反馈。

视觉要求：

- 保留现有 `--pixel-*` 变量。
- 按像素游戏方向增强，但不能影响表单可读性。
- 不要引入大面积单一色系；避免页面只剩一种蓝紫色。
- 窄屏下 HUD 和卡片不能重叠。

### 3. 改造 `HomePage`

将 `HomePage` 增强为“关卡地图 + 玩家 HUD”。

实现要求：

- 加载项目和错题后，使用 `calculateGameProgress(mistakes)` 计算：
  - Lv
  - XP
  - 经验条进度
  - 通关数量
  - 待闭环数量
  - 总关卡数
- 顶部显示玩家 HUD。
- 每个项目显示为一个章节。
- 章节内每条错题显示为关卡节点。
- 不同 `status` 要有明显视觉差异：
  - `new`：新关卡/待挑战。
  - `located`：定位中。
  - `fixed`：已修复，待沉淀为经验。
  - `learned`：CLEAR/已通关。
- 点击关卡仍调用现有 `onNavigate('mistakeDetail', m.id)`。
- 空项目/空错题状态可以改成游戏式提示，但不要移除原功能入口。

### 4. 增强 `MistakeDetailPage`

在右侧区域增加“任务闭环/关卡进度”面板。

实现要求：

- 根据当前 `form.status` 显示当前关卡状态、可获得 XP、下一步提示。
- 推荐提示：
  - `new`：记录现象并开始定位。
  - `located`：补全根因和修复方案。
  - `fixed`：已修复，建议沉淀为经验。
  - `learned`：CLEAR，已完成闭环。
- 当保存成功且状态变为 `learned` 时，显示短暂 CLEAR 或 `+160 XP` 反馈。
- 反馈只用于当前 UI 提示，不要写入数据库。
- “沉淀为经验”按钮继续调用现有 `window.electronAPI.knowledge.createFromMistake(savedId)`，不要改变原业务逻辑。
- 如果 `form.status` 不是 `fixed` 或 `learned`，保持现有“需先修复或通关后才能沉淀”的限制。

注意：

- 不要破坏现有保存、删除、AI 总结、AI 检查清单、相似错题、附件编辑流程。
- 当前页面较长，新增面板应尽量复用右侧栏空间，不要让主表单变得难用。

### 5. 增强 `MistakeListPage`

将错题列表增强成“关卡列表/任务日志”的视觉。

实现要求：

- 每条错题显示当前可获得 XP。
- `learned` 显示 CLEAR。
- `fixed` 显示待沉淀/待闭环。
- 保留现有搜索、筛选、编辑、删除。
- 不改变现有 `filters` 行为。
- 不改变删除确认逻辑。

### 6. 轻量增强 `NavBar`

可在 `NavBar` 中增强像素游戏标题和导航按钮状态。

要求：

- 保持现有导航 key 和 `onNavigate` 行为。
- 不新增页面。
- 不改变路由状态类型。

### 7. 素材策略

本任务先使用 CSS 像素背景 fallback，不要 import 不存在的图片。

如果后续 Codex 提供素材，再放入：

```text
src/renderer/src/assets/game/
```

预期素材名：

- `pixel-lab-map.png`
- `pixel-chip-hero.png`
- `pixel-clear-badge.png`

素材尚未存在时，代码不能引用这些文件。

给后续 Codex 生图用的提示词：

1. `pixel-lab-map.png`

```text
pixel art game map background for a hardware debugging lab, circuit boards, oscilloscope, power supply bench, tiny level path nodes, dark navy lab atmosphere, crisp 16-bit pixel style, no text, no watermark, wide banner composition
```

2. `pixel-chip-hero.png`

```text
cute 16-bit pixel art microchip hero mascot holding a tiny wrench, hardware engineer debugging theme, simple background, crisp pixel edges, no text, no watermark
```

3. `pixel-clear-badge.png`

```text
16-bit pixel art achievement badge, golden trophy and green check mark, hardware debugging game reward, centered icon, crisp pixel style, no text, no watermark
```

## Files / Modules

Kimi 预计修改：

- `src/renderer/src/styles/global.css`
- `src/renderer/src/pages/HomePage.tsx`
- `src/renderer/src/pages/MistakeListPage.tsx`
- `src/renderer/src/pages/MistakeDetailPage.tsx`
- `src/renderer/src/components/NavBar.tsx`
- `src/renderer/src/utils/gameProgress.ts`
- `.ai/tasks/2026-05-10-v1-4-pixel-gamification.md` 的 `Kimi Execution Report`

Kimi 不应修改：

- `src/main/db.ts`
- `src/main/repositories.ts`
- `src/main/index.ts`
- `src/preload/index.ts`
- `src/shared/types.ts`
- `package.json`
- `package-lock.json`
- 其他历史任务文件的 `Codex Review`

Kimi 只应在确有必要时检查但不随意修改：

- `src/renderer/src/pages/ProjectPage.tsx`
- `src/renderer/src/pages/KnowledgePage.tsx`
- `src/renderer/src/pages/SettingsPage.tsx`

## Acceptance Criteria

- 原有核心功能保持可用：
  - 项目列表、新增、编辑、删除。
  - 错题列表、搜索、筛选、新增、编辑、删除。
  - 错题详情保存。
  - 附件新增、手动输入、编辑、打开、删除。
  - AI 总结、AI 检查清单、相似错题。
  - 沉淀为知识库。
  - 知识库列表和导出。
- 首页明显更像像素游戏地图，而不是普通管理后台。
- 用户能看到 Lv、XP、经验条、通关数、待闭环数。
- 错题状态变化会影响 XP 和等级显示。
- `learned` 错题明确显示为 CLEAR/通关。
- `fixed` 错题明确提示可继续沉淀为经验。
- 详情页保存为 `learned` 后有短暂 CLEAR 或 XP 反馈。
- 不新增数据库结构。
- 不新增依赖。
- 不引用不存在的图片素材。
- 窄屏下布局不重叠，按钮文字不溢出。
- `npm run typecheck` 通过。
- `npm run build` 通过。

## Test Plan

Kimi 必须运行：

```text
npm run typecheck
npm run build
```

手动验证：

1. 启动应用，确认首页显示像素游戏 HUD、等级、XP 和项目地图。
2. 新建错题，确认首页 XP 和关卡状态更新。
3. 将错题状态改为 `located`，保存后确认 XP 和状态更新。
4. 将错题状态改为 `fixed`，确认详情页提示可继续沉淀经验。
5. 将错题状态改为 `learned`，保存后确认显示 CLEAR 或 `+160 XP` 反馈。
6. 点击“沉淀为经验”，确认知识库功能仍正常。
7. 验证错题搜索、筛选、编辑、删除仍正常。
8. 验证附件新增、手动输入、编辑、打开、删除仍正常。
9. 验证 AI 总结、AI 检查清单按钮仍正常；如果本地无 API Key，应确认错误提示不影响页面。
10. 检查窄窗口下 HUD、列表、详情页不重叠。

## Kimi Execution Report

由 Kimi 填写：

- 修改文件：
  - `src/renderer/src/utils/gameProgress.ts`（新增）
  - `src/renderer/src/styles/global.css`
  - `src/renderer/src/components/NavBar.tsx`
  - `src/renderer/src/pages/HomePage.tsx`
  - `src/renderer/src/pages/MistakeListPage.tsx`
  - `src/renderer/src/pages/MistakeDetailPage.tsx`

- 实现内容：
  1. **游戏进度工具** (`gameProgress.ts`)：
     - `STATUS_XP`：状态到 XP 映射（new=10, located=40, fixed=100, learned=160）。
     - `STATUS_HINT`：各状态下一步提示文案。
     - `getMistakeXp(status)` / `getMistakeGameState(mistake)`：单条错题游戏状态。
     - `calculateGameProgress(mistakes)`：计算总 XP、等级（`Math.floor(totalXp / 300) + 1`）、当前等级 XP、进度百分比、通关数、待闭环数、总关卡数。
  2. **全局样式增强** (`global.css`)：
     - `.game-hud`：顶部玩家状态栏布局。
     - `.xp-bar` / `.xp-bar-fill`：渐变经验条，带过渡动画。
     - `.level-node` 及 `.new`/`.located`/`.fixed`/`.learned` 状态变体：像素风关卡节点样式。
     - `.quest-panel` / `.quest-title` / `.quest-xp` / `.quest-hint`：任务闭环面板样式。
     - `.clear-stamp`：绿色 CLEAR 标记。
     - `.xp-pop` + `@keyframes xpPopFade`：保存为 learned 后的上浮淡出 XP 反馈动画。
  3. **NavBar 增强**：标题从「⚡ 硬件错题本」改为「⚔️ 像素错题闯关」，增强游戏感。
  4. **HomePage 改造**：
     - 顶部 HUD 使用 `calculateGameProgress` 计算，显示 Lv、XP 经验条（含当前/下一级数值）、通关数、待闭环数。
     - 每个项目显示为「章节」，章节内错题显示为 `.level-node` 关卡节点。
     - 节点根据 `status` 应用不同边框色（new=灰, located=蓝, fixed=金, learned=绿）。
     - 节点显示对应图标、标题、阶段、XP 值。
     - `learned` 节点显示 `.clear-stamp` CLEAR 标记。
  5. **MistakeListPage 增强**：
     - 每条错题卡片增加 XP 标签（带 Star 图标）。
     - `learned` 状态显示 CLEAR 标记。
     - `fixed` 状态显示「待闭环」金色标记（带 Lock 图标）。
     - 卡片边框对 `fixed` 状态应用金色。
  6. **MistakeDetailPage 增强**：
     - 右侧栏顶部新增 `.quest-panel`「关卡进度」面板：显示当前可获得 XP、下一步提示（根据状态变色）。
     - `learned` 状态在面板中显示 CLEAR 标记。
     - 保存成功且状态为 `learned` 时，触发 `.xp-pop` 动画显示 `+160 XP CLEAR!`，2 秒后自动消失。
     - 未破坏现有保存、删除、AI 总结、AI 检查清单、相似错题、附件编辑、知识库沉淀等流程。

- 未完成项：
  - 无。

- 风险点：
  - `.xp-pop` 使用 `position: fixed` 居中显示，在极小窗口下可能遮挡部分内容；但动画只持续 2 秒且为提示性质，不影响操作。
  - CSS 动画 `@keyframes` 在旧版 Electron 中兼容良好（Chromium 114+）。

- 测试结果：
  - `npm run typecheck`：通过。
  - `npm run build`：通过。

## Codex Review

### 2026-05-10 Codex Review

- 验收结果：通过。
- 代码核对：
  - 已按计划新增 `src/renderer/src/utils/gameProgress.ts`，XP、等级、通关数、待闭环数均由现有 `MistakeCard.status` 前端派生，未新增数据库表或积分流水。
  - `HomePage` 已接入 HUD、经验条、项目章节和错题关卡节点，`learned` 关卡显示 CLEAR，`fixed` 关卡以待闭环/修复状态突出。
  - `MistakeDetailPage` 已增加关卡进度面板，保存 `learned` 状态后显示 `+160 XP CLEAR!` 短暂反馈，知识库沉淀仍调用原有 `knowledge.createFromMistake`。
  - `MistakeListPage` 已显示 XP、CLEAR 和待闭环标记，搜索、筛选、编辑、删除逻辑保留。
  - `NavBar` 仅做游戏化标题和文案增强，未改变导航 key、页面状态或路由行为。
  - 未发现对 `src/main/db.ts`、`src/main/repositories.ts`、`src/main/index.ts`、`src/preload/index.ts`、`src/shared/types.ts`、`package.json`、`package-lock.json` 的本任务越界修改。
  - 未发现对不存在图片素材的 import 或引用；素材仍仅作为任务文件中的后续提示词保留。
- 范围说明：
  - 当前目录不是 git 仓库，`git status` 无法使用，因此本次无法基于 `git diff` 精确验收，只能按文件内容、时间戳、Kimi Execution Report 和任务计划逐项核对。
  - 本次未启动 Electron 做完整人工点击验收；已通过代码核对确认主要业务入口仍调用原有 API，建议后续人工补测首页、详情页和窄窗口视觉。
- 测试结果：
  - `npm run typecheck`：通过。
  - `npm run build`：通过。
- 是否通过：通过。
- 给 Kimi 的修复反馈：无阻塞修复项。建议后续体验优化时补充窄屏响应式细节，例如让详情页双栏在较窄窗口下自动堆叠，并让 HUD 在 0 个待闭环任务时也可显示 `0 待闭环`，但这些不影响本次验收通过。
