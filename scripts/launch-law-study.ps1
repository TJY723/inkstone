$ErrorActionPreference = "Stop"

$projectPath = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$url = "http://localhost:3000/"

function Test-LawStudyServer {
  try {
    $client = [System.Net.Sockets.TcpClient]::new()
    $task = $client.ConnectAsync("127.0.0.1", 3000)
    if (-not $task.Wait(300)) {
      $client.Dispose()
      return $false
    }
    $connected = $client.Connected
    $client.Dispose()
    return $connected
  } catch {
    return $false
  }
}

if (-not (Test-LawStudyServer)) {
  $command = "Set-Location -LiteralPath '$($projectPath.Replace("'", "''"))'; npm run dev"
  Start-Process `
    -FilePath "powershell.exe" `
    -ArgumentList "-NoProfile", "-NoExit", "-Command", $command `
    -WorkingDirectory $projectPath

  for ($attempt = 0; $attempt -lt 60; $attempt++) {
    Start-Sleep -Milliseconds 500
    if (Test-LawStudyServer) {
      break
    }
  }
}

Start-Process $url
