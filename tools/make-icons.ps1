# Draws the AD-VENTURE app icon at several sizes (PNG) and builds a multi-size .ico.
Add-Type -AssemblyName System.Drawing
$out = Join-Path $PSScriptRoot '..\assets'
function Draw-Icon([int]$size, [string]$path) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.TextRenderingHint = 'AntiAliasGridFit'
  $s = $size / 512.0
  # rounded purple background
  $r = 110 * $s
  $gp = New-Object System.Drawing.Drawing2D.GraphicsPath
  $gp.AddArc(0, 0, 2*$r, 2*$r, 180, 90); $gp.AddArc($size-2*$r, 0, 2*$r, 2*$r, 270, 90)
  $gp.AddArc($size-2*$r, $size-2*$r, 2*$r, 2*$r, 0, 90); $gp.AddArc(0, $size-2*$r, 2*$r, 2*$r, 90, 90); $gp.CloseFigure()
  $bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush (New-Object System.Drawing.Point 0,0), (New-Object System.Drawing.Point 0,$size), ([System.Drawing.Color]::FromArgb(255,124,58,237)), ([System.Drawing.Color]::FromArgb(255,30,16,70))
  $g.FillPath($bg, $gp)
  # gold coins pile
  $dark = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255,180,83,9))
  $gold = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255,251,191,36))
  foreach ($c in @(@(150,330),@(220,330),@(290,330),@(360,330),@(185,275),@(255,275),@(325,275),@(220,220),@(290,220))) {
    $cx = $c[0]*$s; $cy = $c[1]*$s; $cr = 38*$s
    $g.FillEllipse($dark, $cx-$cr, $cy-$cr, 2*$cr, 2*$cr)
    $g.FillEllipse($gold, $cx-$cr+5*$s, $cy-$cr+3*$s, 2*$cr-10*$s, 2*$cr-10*$s)
  }
  # pin across with ring handle
  $pinPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255,228,228,231)), (26*$s)
  $pinPen.StartCap = 'Round'; $pinPen.EndCap = 'Round'
  $g.DrawLine($pinPen, 70*$s, 390*$s, 400*$s, 390*$s)
  $ring = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255,250,204,21)), (18*$s)
  $g.DrawEllipse($ring, 400*$s, 350*$s, 80*$s, 80*$s)
  # title text
  $font = New-Object System.Drawing.Font 'Arial Black', (92*$s), ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
  $fmt = New-Object System.Drawing.StringFormat; $fmt.Alignment = 'Center'
  $tp = New-Object System.Drawing.Drawing2D.GraphicsPath
  $tp.AddString('AD', $font.FontFamily, 1, 120*$s, (New-Object System.Drawing.PointF ($size/2), (30*$s)), $fmt)
  $outline = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255,59,7,100)), (22*$s); $outline.LineJoin = 'Round'
  $g.DrawPath($outline, $tp)
  $g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255,255,210,63))), $tp)
  $g.Dispose()
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}
$sizes = @(16, 24, 32, 48, 64, 72, 96, 128, 144, 192, 256, 512)
foreach ($z in $sizes) { Draw-Icon $z (Join-Path $out "icon-$z.png") }
# .ico with embedded PNGs (16..256)
$icoSizes = @(16, 24, 32, 48, 64, 128, 256)
$ms = New-Object System.IO.MemoryStream
$bw = New-Object System.IO.BinaryWriter $ms
$bw.Write([UInt16]0); $bw.Write([UInt16]1); $bw.Write([UInt16]$icoSizes.Count)
$datas = @(); foreach ($z in $icoSizes) { $datas += ,[System.IO.File]::ReadAllBytes((Join-Path $out "icon-$z.png")) }
$offset = 6 + 16 * $icoSizes.Count
for ($i = 0; $i -lt $icoSizes.Count; $i++) {
  $z = $icoSizes[$i]; $d = $datas[$i]
  $bw.Write([byte]($z % 256)); $bw.Write([byte]($z % 256)); $bw.Write([byte]0); $bw.Write([byte]0)
  $bw.Write([UInt16]1); $bw.Write([UInt16]32); $bw.Write([UInt32]$d.Length); $bw.Write([UInt32]$offset)
  $offset += $d.Length
}
foreach ($d in $datas) { $bw.Write($d) }
[System.IO.File]::WriteAllBytes((Join-Path $out 'icon.ico'), $ms.ToArray())
Write-Output "icons done"
