param(
  [string]$OutDir = "dist-launcher"
)

$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$launcherScript = Join-Path $PSScriptRoot "Launch-MiniMusic.ps1"
$outputDir = Join-Path $projectRoot $OutDir
$outputExe = Join-Path $outputDir "MiniMusicLauncher.exe"

if (-not (Test-Path $launcherScript)) {
  throw "找不到启动脚本: $launcherScript"
}

if (-not (Get-Command Invoke-ps2exe -ErrorAction SilentlyContinue)) {
  Write-Host "正在安装 ps2exe 模块（仅当前用户）..."
  Install-PackageProvider -Name NuGet -MinimumVersion 2.8.5.201 -Force | Out-Null
  Set-PSRepository -Name "PSGallery" -InstallationPolicy Trusted
  Install-Module -Name ps2exe -Scope CurrentUser -Force
}

Import-Module ps2exe -Force

New-Item -ItemType Directory -Path $outputDir -Force | Out-Null

Invoke-ps2exe `
  -inputFile $launcherScript `
  -outputFile $outputExe `
  -title "Mini Music Launcher" `
  -description "One-click start Mini Music and open Chrome." `
  -company "Mini Music" `
  -product "Mini Music Launcher" `
  -version "1.0.0.0"

Write-Host "已生成 EXE: $outputExe"
