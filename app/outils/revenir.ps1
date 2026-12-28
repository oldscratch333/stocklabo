$dir = Split-Path -Parent $PSScriptRoot
$prev = Join-Path $dir 'ancienne-version'
if (-not (Test-Path $prev)) { Write-Host "  Aucune version précédente gardée."; exit }
& (Join-Path $PSScriptRoot 'arreter.ps1') | Out-Null
Get-ChildItem -Path $prev -Recurse -File | Where-Object { $_.Name -ne 'VERSION-PRECEDENTE.txt' } | ForEach-Object {
  $rel = $_.FullName.Substring($prev.Length + 1)
  $dst = Join-Path $dir $rel
  New-Item -ItemType Directory -Force -Path (Split-Path $dst) | Out-Null
  Copy-Item $_.FullName $dst -Force
}
Write-Host "  Version précédente remise. Relancez Stock Labo." -ForegroundColor Green
