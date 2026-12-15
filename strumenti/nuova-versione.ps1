# Cambia il numero di versione di LifeOS in un colpo solo (js/versione.js e sw.js)
# e controlla che sw.js metta in cache tutti i file dell'app.
#
# Uso:  powershell -ExecutionPolicy Bypass -File strumenti\nuova-versione.ps1 1.0.1

param([Parameter(Mandatory = $true)][string]$Versione)

if ($Versione -notmatch '^\d+\.\d+\.\d+$') { throw "Scrivi la versione nel formato 1.0.1" }

$app = Resolve-Path (Join-Path $PSScriptRoot '..\app')
$utf8 = New-Object System.Text.UTF8Encoding($false)

foreach ($rel in @('js\versione.js', 'sw.js')) {
  $file = Join-Path $app $rel
  $testo = [IO.File]::ReadAllText($file, $utf8)
  $nuovo = [regex]::Replace($testo, "VERSIONE = '[^']+'", "VERSIONE = '$Versione'")
  [IO.File]::WriteAllText($file, $nuovo, $utf8)
  Write-Output "$rel -> $Versione"
}

# Controllo: ogni file dell'app deve essere nell'elenco FILE di sw.js
$sw = [IO.File]::ReadAllText((Join-Path $app 'sw.js'), $utf8)
$mancanti = Get-ChildItem $app -Recurse -File |
  ForEach-Object { $_.FullName.Substring($app.Path.Length + 1).Replace('\', '/') } |
  Where-Object { $_ -ne 'sw.js' -and $sw -notmatch [regex]::Escape("'$_'") }
if ($mancanti) {
  Write-Warning "Questi file non sono nell'elenco FILE di sw.js (offline non funzionerebbero):"
  $mancanti | ForEach-Object { Write-Warning "  $_" }
} else {
  Write-Output "OK: sw.js mette in cache tutti i file dell'app."
}
