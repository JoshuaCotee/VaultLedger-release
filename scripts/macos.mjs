import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, readlink, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Check the app users will copy out of the image, including its Finder shortcut.
async function verifyDmg(dmg, productName) {
  execFileSync('hdiutil', ['verify', '-quiet', dmg], { stdio: 'inherit' });
  const temp = await mkdtemp(join(tmpdir(), 'vaultledger-dmg-'));
  const volume = join(temp, 'volume');
  try {
    execFileSync('hdiutil', ['attach', '-readonly', '-nobrowse', '-mountpoint', volume, dmg]);
    try {
      const app = join(volume, `${productName}.app`);
      execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
      const archs = execFileSync('lipo', ['-archs', join(app, 'Contents/MacOS/vaultledger')], {
        encoding: 'utf8',
      })
        .trim()
        .split(/\s+/);
      if (!archs.includes('arm64') || !archs.includes('x86_64'))
        throw new Error(`Expected a universal app, found ${archs.join(', ')}.`);
      if ((await readlink(join(volume, 'Applications'))) !== '/Applications')
        throw new Error('Invalid Applications link in the disk image.');
    } finally {
      execFileSync('hdiutil', ['detach', volume]);
    }
  } finally {
    await rmdir(temp);
  }
}

export async function collectDmg(root) {
  const native = join(root, 'desktop/src-tauri');
  const { productName, version } = JSON.parse(await readFile(join(native, 'tauri.conf.json')));
  const target = resolve(native, process.env.CARGO_TARGET_DIR || 'target');
  const bundle = join(target, 'universal-apple-darwin/release/bundle');
  const dmg = join(bundle, 'dmg', `${productName}_${version}_universal.dmg`);
  const name = `${productName}-macOS-Universal.dmg`;
  const output = join(root, 'artifacts');
  await verifyDmg(dmg, productName);
  await mkdir(output, { recursive: true });
  await copyFile(dmg, join(output, name));
  const hash = createHash('sha256')
    .update(await readFile(join(output, name)))
    .digest('hex');
  await writeFile(join(output, `${name}.sha256`), `${hash}  ${name}\n`);
  console.log(`Verified universal disk image: ${join(output, name)}`);
}
