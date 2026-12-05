import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const config = JSON.parse(readFileSync('desktop/src-tauri/tauri.conf.json', 'utf8'));
assert.equal(config.identifier, 'app.vaultledger.public');
assert.equal(config.productName, 'VaultLedger');
assert.equal(config.version, pkg.version);
assert.equal(pkg.repository.url, 'https://github.com/JoshuaCotee/VaultLedger-release.git');
const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);
assert.ok(tracked.length, 'Stage the public source before checking it.');
const blockedPath =
  /(^|\/)(?:node_modules|artifacts|backups|secrets|target|dist|\.next|\.vercel)\/|(?:^|\/)\.env(?:\.|$)|\.(?:key|pem|vlkey|vlvault|vlshare|sqlite|bin)(?:-|$)/i;
for (const path of tracked) {
  assert.ok(!blockedPath.test(path), `Private or generated file is tracked: ${path}`);
  if (
    !/\.(?:tsx?|mjs|json|md|rs|toml|yml|css|html|cs|xaml|manifest|nsi|nsh)$/.test(path) ||
    path === 'scripts/check-public.mjs'
  )
    continue;
  const source = readFileSync(path, 'utf8');
  assert.ok(
    !source.includes(homedir()) && !source.includes(homedir().replaceAll('\\', '/')),
    `Local home path in ${path}`,
  );
  for (const link of source.matchAll(/https:\/\/github\.com\/JoshuaCotee\/([A-Za-z0-9_-]+)/g))
    assert.equal(link[1], 'VaultLedger-release', `Unexpected repository link in ${path}`);
  assert.ok(!/sb_secret_[A-Za-z0-9_-]{16,}/.test(source), `Credential-like content in ${path}`);
  if (path.startsWith('src/') || path.startsWith('desktop/src/'))
    assert.ok(
      !/\beval\s*\(|\bnew\s+Function\s*\(|dangerouslySetInnerHTML|::marker/.test(source),
      `Unsafe runtime pattern in ${path}`,
    );
}
assert.ok(
  !readFileSync('desktop/src-tauri/src/lib.rs', 'utf8').includes('export_file'),
  'Generic plaintext vault dump command is present.',
);
for (const path of process.argv.slice(2)) {
  const bytes = readFileSync(path);
  for (const home of [homedir(), homedir().replaceAll('\\', '/')])
    for (const encoding of ['utf8', 'utf16le'])
      assert.ok(
        !bytes.includes(Buffer.from(home, encoding)),
        `Local home path embedded in ${path}`,
      );
}
console.log(
  `Public release guard passed: ${tracked.length} source files; isolated app identity; no tracked vault/key files.`,
);
