$ErrorActionPreference = 'Stop'
$dir = Split-Path -Parent $PSScriptRoot
Write-Host ""
try {
  $sh = New-Object -ComObject WScript.Shell
  $places = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Startup'))
  foreach ($p in $places) {
    $lnk = Join-Path $p 'Stock Labo.lnk'
    $l = $sh.CreateShortcut($lnk)
    $l.TargetPath = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $l.Arguments = '-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + (Join-Path $dir 'outils\lancer.ps1') + '"'
    $l.WindowStyle = 7
    $l.WorkingDirectory = $dir
    $l.IconLocation = (Join-Path $dir 'public\stocklabo.ico') + ',0'
    $l.Description = 'Gestion du stock du laboratoire'
    $l.Save()
    Write-Host "  Raccourci créé : $lnk" -ForegroundColor Green
  }
  Write-Host ""
  Write-Host "  C'est fait. Stock Labo est sur le bureau et démarrera avec Windows."
} catch {
  Write-Host "  Erreur : $($_.Exception.Message)" -ForegroundColor Red
  Write-Host "  Envoyez une photo de ce message à Younes."
}
Write-Host ""
