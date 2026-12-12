const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');

function powershellPath(value) {
  return `'${value.replace(/'/g, "''")}'`;
}

async function buildIcon() {
  const projectRoot = path.resolve(__dirname, '..');
  const pngPath = path.join(os.tmpdir(), `printdesk-${randomUUID()}.png`);
  const script = [
    "$ErrorActionPreference = 'Stop'",
    'Add-Type -AssemblyName System.Drawing',
    `$source = [System.Drawing.Image]::FromFile(${powershellPath(path.join(projectRoot, 'icon-512.png'))})`,
    '$bitmap = New-Object System.Drawing.Bitmap(256, 256)',
    '$graphics = [System.Drawing.Graphics]::FromImage($bitmap)',
    '$graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic',
    '$graphics.DrawImage($source, 0, 0, 256, 256)',
    `$bitmap.Save(${powershellPath(pngPath)}, [System.Drawing.Imaging.ImageFormat]::Png)`,
    '$graphics.Dispose()',
    '$bitmap.Dispose()',
    '$source.Dispose()'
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

buildIcon().catch(error => {
  console.error('Could not generate the PrintDesk Windows icon:', error);
  process.exitCode = 1;
});
