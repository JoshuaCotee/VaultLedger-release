// Render the shared app artwork for Windows and macOS.
// Sizes of 32px and below use the simplified artwork so they stay crisp.
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
const dir = resolve('desktop/src-tauri/icons');
const full = await readFile(resolve(dir, 'source/app-icon.svg'));
const small = await readFile(resolve(dir, 'source/app-icon-small.svg'));
const render = (size) =>
  sharp(size <= 32 ? small : full, { density: Math.max(72, (size / 1024) * 72 * 4) })
    .resize(size, size)
    .png()
    .toBuffer();
const files = {
  '32x32.png': 32,
  '64x64.png': 64,
  '128x128.png': 128,
  '128x128@2x.png': 256,
  'icon.png': 512,
  'Square30x30Logo.png': 30,
  'Square44x44Logo.png': 44,
  'Square71x71Logo.png': 71,
  'Square89x89Logo.png': 89,
  'Square107x107Logo.png': 107,
  'Square142x142Logo.png': 142,
  'Square150x150Logo.png': 150,
  'Square284x284Logo.png': 284,
  'Square310x310Logo.png': 310,
  'StoreLogo.png': 50,
};
for (const [name, size] of Object.entries(files))
  await writeFile(resolve(dir, name), await render(size));
// ICO with PNG frames.
const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];
const frames = await Promise.all(sizes.map(render));
const header = Buffer.alloc(6 + 16 * frames.length);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(frames.length, 4);
let offset = header.length;
frames.forEach((png, i) => {
  const at = 6 + i * 16,
    size = sizes[i];
  header.writeUInt8(size >= 256 ? 0 : size, at);
  header.writeUInt8(size >= 256 ? 0 : size, at + 1);
  header.writeUInt8(0, at + 2);
  header.writeUInt8(0, at + 3);
  header.writeUInt16LE(1, at + 4);
  header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(png.length, at + 8);
  header.writeUInt32LE(offset, at + 12);
  offset += png.length;
});
await writeFile(resolve(dir, 'icon.ico'), Buffer.concat([header, ...frames]));

// ICNS stores PNG frames with a four-character type and a big-endian length.
function chunk(type, bytes) {
  const header = Buffer.alloc(8);
  header.write(type, 'ascii');
  header.writeUInt32BE(bytes.length + header.length, 4);
  return Buffer.concat([header, bytes]);
}
const macFrames = [];
for (const [type, size] of Object.entries({
  icp4: 16,
  icp5: 32,
  icp6: 64,
  ic07: 128,
  ic08: 256,
  ic09: 512,
  ic10: 1024,
  ic11: 32,
  ic12: 64,
  ic13: 256,
  ic14: 512,
})) {
  // Leave room around the tile to match the other icons in the Dock.
  const padding = Math.round(size * 0.07);
  const tile = await render(size - 2 * padding);
  const png = await sharp(tile)
    .extend({ top: padding, bottom: padding, left: padding, right: padding, background: '#0000' })
    .png()
    .toBuffer();
  macFrames.push(chunk(type, png));
}
await writeFile(resolve(dir, 'icon.icns'), chunk('icns', Buffer.concat(macFrames)));
console.log('Icons written to', dir);
