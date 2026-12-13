import { resolve, dirname, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const command = process.argv[2];
if (command === 'web-build' || command === 'dev-ui') {
  const { build, createServer } = await import('vite');
  const configFile = resolve(root, 'desktop/vite.config.ts');
  if (command === 'web-build') await build({ configFile });
  else {
    const server = await createServer({ configFile });
    await server.listen();
    server.printUrls();
  }
} else if (['build', 'dev'].includes(command)) {
  const mac = process.platform === 'darwin';
  if (!mac && process.platform !== 'win32')
    throw new Error('Build the desktop app on macOS or Windows.');
  const home = homedir();
  const cargoHome = process.env.CARGO_HOME || resolve(home, '.cargo');
  const privacyFlags = [
    ...new Set([home, home.replaceAll('\\', '/'), cargoHome, root, root.replaceAll('\\', '/')]),
  ].map(
    (path) =>
      `--remap-path-prefix=${path}=${path === root || path === root.replaceAll('\\', '/') ? '/source' : '/build-home'}`,
  );
  const encodedFlags = [process.env.CARGO_ENCODED_RUSTFLAGS, ...privacyFlags]
    .filter(Boolean)
    .join('\x1f');
  const child = spawn(
    process.execPath,
    [
      resolve(root, 'node_modules/@tauri-apps/cli/tauri.js'),
      command,
      ...(mac && command === 'build' ? ['--target', 'universal-apple-darwin'] : []),
    ],
    {
      cwd: resolve(root, 'desktop'),
      stdio: 'inherit',
      env: {
        ...process.env,
        CARGO_ENCODED_RUSTFLAGS: encodedFlags,
        PATH: [resolve(cargoHome, 'bin'), process.env.PATH].join(delimiter),
        ...(mac && { APPLE_SIGNING_IDENTITY: process.env.APPLE_SIGNING_IDENTITY || '-' }),
      },
    },
  );
  child.on('error', (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
  child.on('exit', async (code) => {
    process.exitCode = code === 0 ? 0 : code || 1;
    if (code === 0 && command === 'build') {
      try {
        if (mac) {
          const { collectDmg } = await import('./macos.mjs');
          await collectDmg(root);
        } else {
          const { buildInstaller } = await import('./build-installer.mjs');
          await buildInstaller(root);
        }
      } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
      }
    }
  });
} else throw new Error('Usage: node scripts/desktop.mjs build|dev|web-build|dev-ui');
