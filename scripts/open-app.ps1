[CmdletBinding()]
param(
    [ValidateSet('V2', 'Legacy')]
    [string]$Version = 'V2',
    [switch]$Check
)

$ErrorActionPreference = 'Stop'

function Get-AppTarget {
    param([string]$ProjectRoot, [ValidateSet('V2', 'Legacy')][string]$Version)
    $relative = if ($Version -eq 'Legacy') { '_legacy\app.html' } else { 'start.html' }
    $target = [IO.Path]::GetFullPath((Join-Path $ProjectRoot $relative))
    if (-not (Test-Path -LiteralPath $target -PathType Leaf)) {
        throw "找不到应用文件：$target。请保留完整项目文件夹，再重新启动。"
    }
    return $target
}

function Get-BrowserExecutable {
    param([string]$DefaultCommand, [string[]]$FallbackPaths)
    $candidates = @()
    if ($DefaultCommand) {
        $expanded = [Environment]::ExpandEnvironmentVariables($DefaultCommand)
        if ($expanded -match '^\s*"([^"\r\n]+\.exe)"') {
            $candidates += $matches[1]
        } elseif ($expanded -match '^\s*(.+?\.exe)(?:\s|$)') {
            $candidates += $matches[1]
        }
    }
    $candidates += $FallbackPaths
    $browserNames = @('msedge.exe', 'chrome.exe', 'firefox.exe', 'brave.exe', 'opera.exe',
        'launcher.exe', 'vivaldi.exe', 'browser.exe', 'arc.exe', '360se.exe',
        '360chrome.exe', 'qqbrowser.exe')
    foreach ($candidate in $candidates) {
        if (-not $candidate) { continue }
        $candidate = [Environment]::ExpandEnvironmentVariables($candidate)
        if ($browserNames -notcontains [IO.Path]::GetFileName($candidate)) { continue }
        if (Test-Path -LiteralPath $candidate -PathType Leaf) {
            return (Get-Item -LiteralPath $candidate).FullName
        }
    }
    throw '没有找到可用的普通浏览器。请安装 Microsoft Edge、Chrome 或 Firefox，然后重新启动。'
}

function Get-InstalledBrowser {
    $defaultCommand = ''
    try {
        $choicePath = 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\http\UserChoice'
        $progId = (Get-ItemProperty -LiteralPath $choicePath -ErrorAction Stop).ProgId
        if ($progId) {
            $commandKey = Get-Item -LiteralPath ("Registry::HKEY_CLASSES_ROOT\{0}\shell\open\command" -f $progId) -ErrorAction Stop
            $defaultCommand = [string]$commandKey.GetValue('')
        }
    } catch {
        # Missing/stale associations fall back to known installed browsers.
    }
    $fallbacks = @(
        (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'),
        (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'),
        (Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\Application\msedge.exe'),
        (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'Google\Chrome\Application\chrome.exe'),
        (Join-Path $env:LOCALAPPDATA 'Google\Chrome\Application\chrome.exe'),
        (Join-Path $env:ProgramFiles 'Mozilla Firefox\firefox.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'Mozilla Firefox\firefox.exe')
    )
    return Get-BrowserExecutable -DefaultCommand $defaultCommand -FallbackPaths $fallbacks
}

# Dot-sourcing imports discovery functions for tests and never opens a browser.
if ($MyInvocation.InvocationName -eq '.') { return }

try {
    [Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
    $projectRoot = Split-Path -Parent $PSScriptRoot
    $target = Get-AppTarget -ProjectRoot $projectRoot -Version $Version
    $browser = Get-InstalledBrowser
    $targetUri = ([Uri]$target).AbsoluteUri
    if ($Check) {
        [pscustomobject]@{
            Version = $Version
            Browser = $browser
            Target = $target
            TargetUri = $targetUri
        } | ConvertTo-Json -Compress
        exit 0
    }
    Start-Process -FilePath $browser -ArgumentList ('"' + $targetUri + '"') -WorkingDirectory $projectRoot -ErrorAction Stop | Out-Null
    Write-Host '已交给浏览器打开。请在浏览器窗口中继续创作。'
    exit 0
} catch {
    Write-Host ('启动失败：' + $_.Exception.Message) -ForegroundColor Red
    exit 1
}
