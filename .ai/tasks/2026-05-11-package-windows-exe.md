# Task: 打包 Windows 可运行 EXE 并补充说明文档

## Goal

为当前 Electron + React + Vite 桌面应用生成 Windows x64 可直接运行的 EXE 文件，并补充面向交付的使用说明与产品介绍。

## Non-Goals

- 不修改业务功能逻辑。
- 不重构现有 UI 或数据结构。
- 不引入安装器流程、自动更新服务或代码签名。
- 不处理商业发布所需的证书、官网、隐私协议和软件著作权材料。

## Current Context

当前项目已有 `electron-vite` 构建脚本和 `electron-builder` 开发依赖，但 `package.json` 尚未提供面向 Windows EXE 的打包脚本和 builder 配置。项目根目录已有 `out/` 构建产物，但需要重新执行类型检查、构建和打包，确保交付物来自当前源码。

## Codex Plan

1. 在 `package.json` 中增加 `productName`、`dist` 脚本和 electron-builder Windows portable 配置。
2. 新增 `docs/使用说明.md`，说明运行方式、基本工作流、数据交换、隐私和常见问题。
3. 新增 `docs/产品介绍.md`，说明产品定位、适用场景、核心能力、特点和交付物。
4. 运行 `npm run typecheck` 验证类型。
5. 运行 `npm run build` 验证 Electron/Vite 构建。
6. 运行 `npm run dist` 生成 Windows x64 portable EXE。
7. 将说明文档复制到 `release/`，方便与 EXE 一起交付。
8. 检查 `release/` 中 EXE 和文档是否存在，并记录结果。

## Files / Modules

- `package.json`
- `docs/使用说明.md`
- `docs/产品介绍.md`
- `.ai/tasks/2026-05-11-package-windows-exe.md`
- `release/` 打包输出目录

## Acceptance Criteria

- `npm run typecheck` 通过。
- `npm run build` 通过。
- `npm run dist` 生成 Windows x64 EXE。
- `release/` 中存在可交付的 EXE 文件。
- `docs/使用说明.md` 和 `docs/产品介绍.md` 存在且内容完整。
- `release/` 中附带使用说明与产品介绍副本。

## Test Plan

```text
npm run typecheck
npm run build
npm run dist
Get-ChildItem release
```

## Kimi Execution Report

本次由 Codex 直接执行用户要求，未交给 Kimi。

- 修改文件：
  - `package.json`：新增 `productName`、`dist` 脚本和 Windows x64 portable electron-builder 配置；关闭未签名便携包不必要的 `signAndEditExecutable`，避免当前 Windows 权限下解压 winCodeSign 符号链接失败。
  - `docs/使用说明.md`：新增运行方式、基本工作流、数据交换、隐私和常见问题说明。
  - `docs/产品介绍.md`：新增产品定位、适用场景、核心能力、特点和交付物说明。
  - `.ai/tasks/2026-05-11-package-windows-exe.md`：新增本次任务记录。
- 生成文件：
  - `release/硬件工程师像素错题本-1.0.0-Portable.exe`
  - `release/使用说明.md`
  - `release/产品介绍.md`
- 未完成项：
  - 未进行商业代码签名，因此 Windows 可能显示未知发布者提示。
  - 未配置自定义应用图标，electron-builder 使用默认 Electron 图标。

## Codex Review

- 验收结果：通过。
- 测试结果：
  - `npm run typecheck`：通过。
  - `npm run build`：通过。
  - `npm run dist`：通过，生成 Windows x64 portable EXE。
  - `Get-ChildItem release`：确认 EXE、使用说明、产品介绍均存在。
  - 启动检查：通过，`release/硬件工程师像素错题本-1.0.0-Portable.exe` 可启动并保持运行，测试后已关闭进程。
- 发现问题：
  - 第一次 `npm run dist` 因 electron-builder 下载的 `winCodeSign` 包含 macOS 符号链接，在当前 Windows 权限下解压失败；已通过关闭未签名包不需要的 `signAndEditExecutable` 修复。
- 是否通过：通过。
- 给 Kimi 的修复反馈：无。
