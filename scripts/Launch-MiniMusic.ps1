param(
  [int]$Port = 3001
)

$ErrorActionPreference = "Stop"
$global:LogFile = $null

function Write-Log {
  param([string]$Message)
  $line = "[{0}] {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $Message
  Write-Host $line
  if (-not [string]::IsNullOrWhiteSpace($global:LogFile)) {
    Add-Content -Path $global:LogFile -Value $line -Encoding UTF8
  }
}

function Resolve-LauncherDir {
  if (-not [string]::IsNullOrWhiteSpace($PSScriptRoot)) { return $PSScriptRoot }
  try {
    $baseDir = [System.AppDomain]::CurrentDomain.BaseDirectory
    if (-not [string]::IsNullOrWhiteSpace($baseDir)) { return $baseDir.TrimEnd('\') }
  } catch {}
  try {
    $exePath = [System.Diagnostics.Process]::GetCurrentProcess().MainModule.FileName
    if (-not [string]::IsNullOrWhiteSpace($exePath)) {
      $exeDir = Split-Path -Parent $exePath
      if (-not [string]::IsNullOrWhiteSpace($exeDir)) { return $exeDir }
    }
  } catch {}
  try {
    if (-not [string]::IsNullOrWhiteSpace((Get-Location).Path)) { return (Get-Location).Path }
  } catch {
    # ignored
  }
  throw "无法解析启动器所在目录。"
}

function Resolve-ProjectRoot {
  param([string]$LauncherDir)
  $candidate1 = Split-Path -Parent $LauncherDir
  if (Test-Path (Join-Path $candidate1 "package.json")) { return $candidate1 }
  if (Test-Path (Join-Path $LauncherDir "package.json")) { return $LauncherDir }
  throw "无法定位项目目录。请将 EXE 放在 web\dist-launcher 下。"
}

function Get-NpmCommand {
  $cmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $fallback = "$env:ProgramFiles\nodejs\npm.cmd"
  if (Test-Path $fallback) { return $fallback }
  $fallbackX86 = "${env:ProgramFiles(x86)}\nodejs\npm.cmd"
  if (Test-Path $fallbackX86) { return $fallbackX86 }
  throw "未找到 npm.cmd，请先安装 Node.js 并确保 npm 可用。"
}

function Test-PortOpen {
  param([int]$PortToCheck)
  $client = $null
  try {
    $client = New-Object System.Net.Sockets.TcpClient
    $iar = $client.BeginConnect("127.0.0.1", $PortToCheck, $null, $null)
    $ok = $iar.AsyncWaitHandle.WaitOne(250)
    if (-not $ok) { return $false }
    $client.EndConnect($iar) | Out-Null
    return $true
  } catch {
    return $false
  } finally {
    if ($client) { $client.Dispose() }
  }
}

function Wait-ForServer {
  param([int]$PortToCheck, [int]$TimeoutSeconds = 40)
  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    if (Test-PortOpen -PortToCheck $PortToCheck) { return $true }
    Start-Sleep -Milliseconds 500
  }
  return $false
}

function Open-Chrome {
  param([string]$Url)
  $candidates = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LocalAppData\Google\Chrome\Application\chrome.exe"
  )
  foreach ($path in $candidates) {
    if (Test-Path $path) {
      Start-Process -FilePath $path -ArgumentList $Url | Out-Null
      return
    }
  }

  try {
    Start-Process -FilePath "chrome.exe" -ArgumentList $Url | Out-Null
  } catch {
    Start-Process $Url | Out-Null
  }
}

try {
  $launcherDir = Resolve-LauncherDir
  $global:LogFile = Join-Path $launcherDir "launcher.log"
  Write-Log "启动器目录: $launcherDir"

  $projectRoot = Resolve-ProjectRoot -LauncherDir $launcherDir
  Write-Log "项目目录: $projectRoot"

  $npmCmd = Get-NpmCommand
  Write-Log "npm 路径: $npmCmd"

  $buildIdPath = Join-Path $projectRoot ".next\BUILD_ID"
  $url = "http://localhost:$Port/player"

  if (-not (Test-Path $buildIdPath)) {
    Write-Log "首次启动：正在构建生产包..."
    & $npmCmd run build --prefix $projectRoot | Out-Null
  }

  if (-not (Test-PortOpen -PortToCheck $Port)) {
    Write-Log "正在启动服务 (port=$Port)..."
    Start-Process `
      -FilePath "cmd.exe" `
      -ArgumentList "/c", "`"$npmCmd`" run start -- --port $Port" `
      -WorkingDirectory $projectRoot `
      -WindowStyle Minimized | Out-Null

    if (-not (Wait-ForServer -PortToCheck $Port -TimeoutSeconds 60)) {
      throw "服务启动超时，请在项目目录手动执行 npm run start -- --port $Port 检查报错。"
    }
  }

  Open-Chrome -Url $url
  Write-Log "已打开: $url"
} catch {
  Write-Log "启动失败: $($_.Exception.Message)"
  Start-Sleep -Seconds 8
  exit 1
}
