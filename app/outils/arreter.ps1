$dir = Split-Path -Parent $PSScriptRoot
$exe = Join-Path $dir 'runtime\node.exe'
$n = 0
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.ExecutablePath -eq $exe } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force; $n++ }
if ($n) { Write-Host "  Stock Labo est arrêté." } else { Write-Host "  Stock Labo ne tournait pas." }
