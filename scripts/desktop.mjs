import { resolve, dirname } from 'node:path';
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
  const home = homedir();
  const privacyFlags = [
    ...new Set([home, home.replaceAll('\\', '/'), root, root.replaceAll('\\', '/')]),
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
      command === 'build' ? 'build' : 'dev',
      ...(command === 'build' ? ['--bundles', 'nsis'] : []),
    ],
    {
      cwd: resolve(root, 'desktop'),
      stdio: 'inherit',
      env: {
        ...process.env,
        CARGO_ENCODED_RUSTFLAGS: encodedFlags,
        PATH: `${process.env.USERPROFILE}/.cargo/bin;${process.env.PATH}`,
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
        const { buildInstaller } = await import('./build-installer.mjs');
        await buildInstaller(root);
      } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
      }
    }
  });
} else throw new Error('Usage: node scripts/desktop.mjs build|dev|web-build|dev-ui');
