const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');

function powershellPath(value) {
  return `'${value.replace(/'/g, "''")}'`;
}

async function buildIcons() {
  const projectRoot = path.resolve(__dirname, '..');
  const pngPath = path.join(os.tmpdir(), `printdesk-${randomUUID()}.png`);
  const script = [
    "$ErrorActionPreference = 'Stop'",
    'Add-Type -AssemblyName System.Drawing',
    'function New-RoundRectPath([single]$x,[single]$y,[single]$w,[single]$h,[single]$r) {',
    '  $d = $r * 2',
    '  $p = New-Object System.Drawing.Drawing2D.GraphicsPath',
    '  $p.AddArc($x + $w - $d,$y,$d,$d,270,90)',
    '  $p.AddArc($x + $w - $d,$y + $h - $d,$d,$d,0,90)',
    '  $p.AddArc($x,$y + $h - $d,$d,$d,90,90)',
    '  $p.AddArc($x,$y,$d,$d,180,90)',
    '  $p.CloseFigure()',
    '  return $p',
    '}',
    '$bitmap = New-Object System.Drawing.Bitmap(512,512,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)',
    '$g = [System.Drawing.Graphics]::FromImage($bitmap)',
    '$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias',
    '$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic',
    '$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality',
    '$background = New-RoundRectPath 0 0 512 512 116',
    '$brand = New-Object System.Drawing.Drawing2D.LinearGradientBrush((New-Object System.Drawing.Rectangle(0,0,512,512)),[System.Drawing.Color]::FromArgb(119,123,232),[System.Drawing.Color]::FromArgb(41,47,118),45)',
    '$g.FillPath($brand,$background)',
    '$ring1 = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(24,255,255,255),2)',
    '$ring2 = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(18,255,255,255),2)',
    '$g.DrawEllipse($ring1,289,-7,236,236)',
    '$g.DrawEllipse($ring2,329,33,156,156)',
    '$paperBack = New-RoundRectPath 168 52 184 282 15',
    '$paperBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)',
    '$g.FillPath($paperBrush,$paperBack)',
    '$fold = New-Object System.Drawing.Drawing2D.GraphicsPath',
    '$fold.AddPolygon([System.Drawing.Point[]]@([System.Drawing.Point]::new(293,53),[System.Drawing.Point]::new(352,112),[System.Drawing.Point]::new(293,112)))',
    '$foldBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush((New-Object System.Drawing.Rectangle(293,53,59,59)),[System.Drawing.Color]::FromArgb(244,244,255),[System.Drawing.Color]::FromArgb(207,209,255),45)',
    '$g.FillPath($foldBrush,$fold)',
    '$printer = New-RoundRectPath 43 172 426 192 44',
    '$g.FillPath($paperBrush,$printer)',
    '$slot = New-RoundRectPath 156 203 200 18 9',
    '$slotBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(52,59,145))',
    '$g.FillPath($slotBrush,$slot)',
    '$sheet = New-RoundRectPath 144 293 224 164 18',
    '$sheetBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush((New-Object System.Drawing.Rectangle(144,293,224,164)),[System.Drawing.Color]::White,[System.Drawing.Color]::FromArgb(230,249,245),45)',
    '$g.FillPath($sheetBrush,$sheet)',
    '$linePen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(184,105,110,208),12)',
    '$linePen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round',
    '$linePen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round',
    '$g.DrawLine($linePen,185,344,327,344)',
    '$g.DrawLine($linePen,185,377,310,377)',
    '$g.DrawLine($linePen,185,410,276,410)',
    '$ledBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(37,195,168))',
    '$g.FillEllipse($ledBrush,375,235,30,30)',
    '$ledRing = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(51,37,195,168),8)',
    '$g.DrawEllipse($ledRing,367,227,46,46)',
    `$bitmap.Save(${powershellPath(path.join(projectRoot, 'icon-512.png'))},[System.Drawing.Imaging.ImageFormat]::Png)`,
    '$small = New-Object System.Drawing.Bitmap(192,192,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)',
    '$smallGraphics = [System.Drawing.Graphics]::FromImage($small)',
    '$smallGraphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic',
    '$smallGraphics.DrawImage($bitmap,0,0,192,192)',
    `$small.Save(${powershellPath(path.join(projectRoot, 'icon-192.png'))},[System.Drawing.Imaging.ImageFormat]::Png)`,
    '$icon = New-Object System.Drawing.Bitmap(256,256,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)',
    '$iconGraphics = [System.Drawing.Graphics]::FromImage($icon)',
    '$iconGraphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic',
    '$iconGraphics.DrawImage($bitmap,0,0,256,256)',
    `$icon.Save(${powershellPath(pngPath)},[System.Drawing.Imaging.ImageFormat]::Png)`,
    '$iconGraphics.Dispose(); $icon.Dispose(); $smallGraphics.Dispose(); $small.Dispose()',
    '$linePen.Dispose(); $ledBrush.Dispose(); $ledRing.Dispose(); $sheetBrush.Dispose(); $sheet.Dispose()',
    '$slotBrush.Dispose(); $slot.Dispose(); $printer.Dispose(); $paperBrush.Dispose(); $paperBack.Dispose()',
    '$foldBrush.Dispose(); $fold.Dispose(); $brand.Dispose(); $background.Dispose(); $ring1.Dispose(); $ring2.Dispose()',
    '$g.Dispose(); $bitmap.Dispose()'
  ].join('; ');

  try {
    execFileSync('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script], { stdio: 'inherit' });
    const png = await fs.readFile(pngPath);
    const header = Buffer.alloc(22);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(1, 4);
    header.writeUInt16LE(1, 10);
    header.writeUInt16LE(32, 12);
    header.writeUInt32LE(png.length, 14);
    header.writeUInt32LE(header.length, 18);
    await fs.writeFile(path.join(projectRoot, 'icon.ico'), Buffer.concat([header, png]));
  } finally {
    await fs.rm(pngPath, { force: true });
  }
}

buildIcons().catch(error => {
  console.error('Could not generate the PrintDesk brand icons:', error);
  process.exitCode = 1;
});
