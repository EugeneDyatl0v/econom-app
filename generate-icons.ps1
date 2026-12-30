# Icon generator for the "Econom" app (Windows PowerShell + System.Drawing).
# Run:  powershell -ExecutionPolicy Bypass -File generate-icons.ps1
# Creates PNG files in the icons/ folder.

Add-Type -AssemblyName System.Drawing

function New-RoundedPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $path.AddArc($x, $y, $d, $d, 180, 90)
  $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  return $path
}

$sizes = 120, 152, 167, 180, 192, 256, 512
$dir = Join-Path $PSScriptRoot 'icons'
if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }

$c1 = [System.Drawing.ColorTranslator]::FromHtml('#6366f1')
$c2 = [System.Drawing.ColorTranslator]::FromHtml('#4338ca')
$white = [System.Drawing.Brushes]::White

foreach ($s in $sizes) {
  $bmp = New-Object System.Drawing.Bitmap([int]$s, [int]$s)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::Transparent)

  # Фон: скруглённый квадрат с вертикальным градиентом
  $bg = New-RoundedPath 0 0 ([float]$s) ([float]$s) ([float](0.235 * $s))
  $rect = New-Object System.Drawing.RectangleF(0, 0, [float]$s, [float]$s)
  $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, $c1, $c2, [System.Drawing.Drawing2D.LinearGradientMode]::Vertical)
  $g.FillPath($brush, $bg)
  $bg.Dispose()
  $brush.Dispose()

  # Три белых столбика (рост)
  $bars = @(
    @{ c = 0.30; t = 0.50 },
    @{ c = 0.50; t = 0.36 },
    @{ c = 0.70; t = 0.24 }
  )
  $bw = 0.086 * $s
  $r = 0.026 * $s
  $baseY = 0.74 * $s
  foreach ($b in $bars) {
    $x = $b.c * $s - $bw / 2
    $y = $b.t * $s
    $h = $baseY - $y
    $p = New-RoundedPath ([float]$x) ([float]$y) ([float]$bw) ([float]$h) ([float]$r)
    $g.FillPath($white, $p)
    $p.Dispose()
  }

  $g.Dispose()
  $out = Join-Path $dir ("icon-$s.png")
  $bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Write-Host "Created icons/icon-$s.png"
}
Write-Host "Done."
