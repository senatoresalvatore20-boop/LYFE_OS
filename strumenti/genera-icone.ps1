# Genera le icone PNG di LifeOS (stesso disegno di app/icons/icon.svg).
# Uso:  powershell -ExecutionPolicy Bypass -File strumenti\genera-icone.ps1

Add-Type -AssemblyName System.Drawing

$cartella = Join-Path $PSScriptRoot '..\app\icons'
$sfondo = [System.Drawing.ColorTranslator]::FromHtml('#0A0A0B')
$accento = [System.Drawing.ColorTranslator]::FromHtml('#FF5A1F')

# barre: x, y, larghezza, altezza, opacità (su una tela 512x512)
$barre = @(
  @(112, 266, 72, 140, 0.45),
  @(220, 186, 72, 220, 0.72),
  @(328, 106, 72, 300, 1.0)
)

function New-Rettangolo([single]$x, [single]$y, [single]$w, [single]$h, [single]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = [Math]::Min($r * 2, [Math]::Min($w, $h))
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

function New-Icona([int]$lato, [string]$nome, [double]$scala, [bool]$arrotondata) {
  $bmp = New-Object System.Drawing.Bitmap $lato, $lato
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::Transparent)
  $k = $lato / 512.0
  if ($arrotondata) {
    $p = New-Rettangolo 0 0 $lato $lato (112 * $k)
    $g.FillPath((New-Object System.Drawing.SolidBrush $sfondo), $p)
  } else {
    $g.Clear($sfondo)
  }
  foreach ($b in $barre) {
    $x = (256 + ($b[0] - 256) * $scala) * $k
    $y = (256 + ($b[1] - 256) * $scala) * $k
    $w = $b[2] * $scala * $k
    $h = $b[3] * $scala * $k
    $col = [System.Drawing.Color]::FromArgb([int](255 * $b[4]), $accento)
    $p = New-Rettangolo $x $y $w $h ($w / 2)
    $g.FillPath((New-Object System.Drawing.SolidBrush $col), $p)
  }
  $g.Dispose()
  $file = Join-Path $cartella $nome
  $bmp.Save($file, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Write-Output "creata $nome"
}

New-Icona 32 'favicon-32.png' 1.0 $true
New-Icona 180 'apple-touch-icon.png' 1.0 $false   # iOS arrotonda da solo: serve un quadrato pieno
New-Icona 192 'icon-192.png' 1.0 $true
New-Icona 512 'icon-512.png' 1.0 $true
New-Icona 512 'icon-maskable-512.png' 0.78 $false # area sicura per le icone "maskable"
