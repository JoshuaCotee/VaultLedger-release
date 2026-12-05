import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';

export async function buildInstaller(root) {
  if (process.platform !== 'win32') throw new Error('Build the installer on Windows.');
  const config = JSON.parse(
    await readFile(join(root, 'desktop/src-tauri/tauri.conf.json'), 'utf8'),
  );
  const cargo = await readFile(join(root, 'desktop/src-tauri/Cargo.toml'), 'utf8');
  const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  const displayName = pkg.installer?.displayName || config.productName;
  const defaultFolder = pkg.installer?.defaultDirectory || config.productName;
  const registryKey = pkg.installer?.registryKey || config.productName;
  const legacyRegistryKey = pkg.installer?.legacyRegistryKey || '';
  const binary = /^name = "([^"]+)"/m.exec(cargo)?.[1];
  if (!binary || !/^\d+\.\d+\.\d+$/.test(config.version))
    throw new Error('Invalid installer metadata.');
  const payload = join(
    root,
    `desktop/src-tauri/target/release/bundle/nsis/${config.productName}_${config.version}_x64-setup.exe`,
  );
  const hash = createHash('sha256')
    .update(await readFile(payload))
    .digest('hex');
  const output = join(root, 'artifacts');
  const generated = join(output, 'installer-build');
  await mkdir(generated, { recursive: true });
  const info = `using System.Reflection;\n[assembly: AssemblyTitle(${JSON.stringify(displayName + ' Setup')})]\n[assembly: AssemblyVersion("${config.version}.0")]\n[assembly: AssemblyFileVersion("${config.version}.0")]\nnamespace VaultLedger.Setup { internal static class BuildInfo { public const string Product = ${JSON.stringify(config.productName)}, DisplayName = ${JSON.stringify(displayName)}, RegistryKey = ${JSON.stringify(registryKey)}, LegacyRegistryKey = ${JSON.stringify(legacyRegistryKey)}, DefaultFolder = ${JSON.stringify(defaultFolder)}, Version = "${config.version}", Binary = "${binary}.exe", PayloadHash = "${hash}"; } }\n`;
  const infoPath = join(generated, 'BuildInfo.cs');
  await writeFile(infoPath, info);
  const framework = join(
    process.env.WINDIR || 'C:\\Windows',
    'Microsoft.NET/Framework64/v4.0.30319',
  );
  const target = join(output, 'VaultLedger-Windows-x64-Setup.exe');
  const sources = (await readdir(join(root, 'installer')))
    .filter((p) => p.endsWith('.cs'))
    .map((p) => join(root, 'installer', p));
  const args = [
    '/nologo',
    '/target:winexe',
    '/platform:x64',
    '/optimize+',
    '/debug-',
    `/out:${target}`,
    `/win32manifest:${join(root, 'installer/app.manifest')}`,
    `/win32icon:${join(root, 'desktop/src-tauri/icons/icon.ico')}`,
    `/resource:${payload},Payload`,
    `/resource:${join(root, 'installer/Setup.xaml')},Interface`,
    ...[
      'System',
      'System.Core',
      'System.Xaml',
      'WPF/WindowsBase',
      'WPF/PresentationCore',
      'WPF/PresentationFramework',
    ].map((a) => `/reference:${join(framework, a + '.dll')}`),
    ...sources,
    infoPath,
  ];
  await new Promise((done, fail) => {
    const child = spawn(join(framework, 'csc.exe'), args, { stdio: 'inherit' });
    child.on('error', fail);
    child.on('exit', (code) =>
      code === 0 ? done() : fail(new Error(`Installer compilation failed (${code}).`)),
    );
  });
  const checksum = createHash('sha256')
    .update(await readFile(target))
    .digest('hex');
  await writeFile(
    join(output, 'SHA256SUMS.txt'),
    `${checksum}  VaultLedger-Windows-x64-Setup.exe\n`,
  );
  console.log(`Branded installer built: ${target}`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await buildInstaller(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
