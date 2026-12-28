$dir = Split-Path -Parent $PSScriptRoot
$node = Join-Path $dir 'runtime\node.exe'
$server = Join-Path $dir 'server.js'
Start-Process -FilePath $node -ArgumentList @('--no-warnings', ('"' + $server + '"')) -WorkingDirectory $dir -WindowStyle Hidden
