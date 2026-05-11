# 硬件工程师像素错题本 - 一键启动脚本
$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot
$Host.UI.RawUI.WindowTitle = "硬件工程师像素错题本"

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  硬件工程师像素错题本 - 一键启动" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

if (-not (Test-Path "node_modules")) {
    Write-Host "[提示] 检测到 node_modules 不存在，正在安装依赖..." -ForegroundColor Yellow
    Write-Host "这可能需要几分钟，请耐心等待..." -ForegroundColor Yellow
    npm install
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[错误] 依赖安装失败，请检查网络或 Node.js 环境。" -ForegroundColor Red
        Read-Host "按 Enter 键退出"
        exit 1
    }
}

Write-Host "[启动] 正在启动应用..." -ForegroundColor Green
npm run dev

if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Host "[错误] 启动失败，请检查上方错误信息。" -ForegroundColor Red
    Read-Host "按 Enter 键退出"
}
