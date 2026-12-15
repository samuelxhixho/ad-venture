# Builds the PWA / iOS icons from assets/icon-512.png.
# iOS paints transparent pixels black, so these are full-bleed squares (the OS rounds the corners).
# "maskable" has extra padding so Android launchers can crop it into any shape.
Add-Type -AssemblyName System.Drawing
$assets = Join-Path $PSScriptRoot '..\assets'
$src = [System.Drawing.Image]::FromFile((Join-Path $assets 'icon-512.png'))
function Make([int]$size, [string]$name, [double]$pad) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = 'HighQualityBicubic'; $g.SmoothingMode = 'AntiAlias'
  $bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush (New-Object System.Drawing.Point 0,0), (New-Object System.Drawing.Point 0,$size), ([System.Drawing.Color]::FromArgb(255,124,58,237)), ([System.Drawing.Color]::FromArgb(255,30,16,70))
  $g.FillRectangle($bg, 0, 0, $size, $size)
  # the source icon has rounded transparent corners; scale it up a bit so the artwork fills the square
  $inner = $size * (1 - 2 * $pad)
  $grow = if ($pad -gt 0) { 1.0 } else { 1.06 }
  $d = $inner * $grow; $o = ($size - $d) / 2
  $g.DrawImage($src, [float]$o, [float]$o, [float]$d, [float]$d)
  $g.Dispose()
  $bmp.Save((Join-Path $assets $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}
Make 180 'apple-touch-icon.png' 0
Make 167 'apple-touch-icon-167.png' 0
Make 152 'apple-touch-icon-152.png' 0
Make 192 'pwa-192.png' 0
Make 512 'pwa-512.png' 0
Make 512 'pwa-maskable-512.png' 0.12
$src.Dispose()
