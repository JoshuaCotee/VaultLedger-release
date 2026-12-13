import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join, dirname, basename, extname, sep } from 'node:path';
import { build } from 'vite';
import { chromium, webkit } from 'playwright-core';
const mac = process.platform === 'darwin';
const output = await mkdtemp(join(tmpdir(), 'vaultledger-ui-'));
let browser, server, page;
const errors = [];
try {
  await build({
    configFile: resolve('desktop/vite.config.ts'),
    root: resolve('tests/desktop'),
    logLevel: 'error',
    build: { outDir: output, rolldownOptions: { input: resolve('tests/desktop/index.html') } },
  });
  server = createServer(async (req, res) => {
    try {
      const path = resolve(output, '.' + new URL(req.url, 'http://localhost').pathname);
      if (!path.startsWith(output + sep)) throw new Error('Outside fixture');
      const types = {
        '.js': 'application/javascript',
        '.css': 'text/css',
        '.woff2': 'font/woff2',
        '.html': 'text/html',
      };
      res.setHeader('Content-Type', types[extname(path)] || 'application/octet-stream');
      res.end(await readFile(path));
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  browser = mac
    ? await webkit.launch({ headless: true })
    : await chromium.launch({ channel: 'msedge', headless: true });
  page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value) => {
          window.__copiedDonationAddress = value;
        },
      },
    });
  });
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: new Date('2026-12-03T12:00:00Z') });
  const pinInput = (label) => page.getByLabel(label, { exact: true });
  const pinToggle = (label, visible = false) =>
    page.getByRole('button', { name: `${visible ? 'Hide' : 'Show'} ${label}`, exact: true });
  const checkPinToggle = async (label) => {
    const input = pinInput(label);
    const value = await input.inputValue();
    assert.equal(await input.getAttribute('type'), 'password');
    await pinToggle(label).click();
    assert.equal(await input.getAttribute('type'), 'text');
    assert.equal(await input.inputValue(), value);
    await pinToggle(label, true).press('Space');
    assert.equal(await input.getAttribute('type'), 'password');
    assert.equal(await input.inputValue(), value);
  };
  const prompts = () => page.evaluate(() => Number(localStorage.getItem('fixture.prompts') || '0'));
  const cancelNextUnlock = async () => {
    await page.evaluate(() => {
      localStorage.setItem('fixture.cancel', '1');
      localStorage.setItem('fixture.prompts', '0');
    });
    await page.reload();
    await page.waitForFunction(() => localStorage.getItem('fixture.prompts') === '1');
    await page.evaluate(() => {
      localStorage.removeItem('fixture.cancel');
      window.dispatchEvent(new Event('blur'));
      window.dispatchEvent(new Event('focus'));
    });
    assert.equal(
      await prompts(),
      1,
      'Returning from the biometric sheet must not open another one',
    );
  };
  const unlock = async (pin = '654321') => {
    await page.getByLabel('Vault PIN', { exact: true }).fill(pin);
    await page.getByRole('button', { name: 'Unlock vault', exact: true }).click();
  };
  const nav = async (name) =>
    page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('link', { name, exact: true })
      .click();
  const currency = async (label, code) => {
    await page.getByRole('combobox', { name: label, exact: true }).click();
    await page.getByLabel('Search currencies', { exact: true }).fill(code);
    await page.getByLabel('Search currencies', { exact: true }).press('Enter');
  };
  const origin = `http://127.0.0.1:${server.address().port}`;
  const external = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(origin) && !r.url().startsWith('data:')) external.push(r.url());
  });
  await page.goto(`${origin}/index.html`);
  await page.getByRole('button', { name: 'Choose a drive or folder', exact: true }).waitFor();
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 1),
    false,
    'First launch fits the window',
  );
  if (mac) {
    assert.equal(await page.locator('.desktop-titlebar').count(), 0);
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).paddingTop), '0px');
    await page.getByRole('button', { name: 'Use default folder', exact: true }).waitFor();
    assert.doesNotMatch(await page.locator('body').innerText(), /Windows/);
  } else {
    await page.getByRole('button', { name: 'Maximize window', exact: true }).click();
    await page.getByRole('button', { name: 'Restore window', exact: true }).click();
    await page.getByRole('button', { name: 'Maximize window', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Minimize window', exact: true }).click();
    await page.waitForFunction(
      () => localStorage.getItem('fixture.window-action') === 'plugin:window|minimize',
    );
  }
  await page.getByRole('button', { name: 'Choose a drive or folder', exact: true }).click();
  await page.getByRole('heading', { name: 'Create your private vault.', exact: true }).waitFor();
  assert.equal(
    await page.evaluate(() => localStorage.getItem('vaultledger.fixture-folder')),
    'E:\\VaultLedger Data',
  );
  await page.getByLabel('Vault PIN', { exact: true }).fill('654321');
  await page.getByLabel('Confirm PIN', { exact: true }).fill('654321');
  await checkPinToggle('Vault PIN');
  await pinToggle('Confirm PIN').click();
  assert.equal(await pinInput('Vault PIN').getAttribute('type'), 'password');
  assert.equal(await pinInput('Confirm PIN').getAttribute('type'), 'text');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await pinToggle('Confirm PIN').waitFor();
  await page.getByRole('button', { name: 'Save key and continue', exact: true }).click();
  assert.equal(await page.getByLabel('What should we call you?', { exact: true }).inputValue(), '');
  assert.match(
    await page.getByRole('combobox', { name: 'Default currency', exact: true }).textContent(),
    /USD/,
  );
  await page.getByLabel('What should we call you?', { exact: true }).fill('Alex');
  await currency('Default currency', 'KWD');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('heading', { name: 'People', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Just me', exact: true }).waitFor();
  await page.getByLabel("Person's name", { exact: true }).fill('Sara');
  await page
    .getByRole('radiogroup', { name: 'Colour for the new person', exact: true })
    .getByRole('radio', { name: '#ff8fc7', exact: true })
    .click();
  await page.getByRole('button', { name: 'Add person', exact: true }).click();
  await page.getByRole('list', { name: 'People', exact: true }).getByText('Sara').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Just me', exact: true }).count(), 0);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('heading', { name: 'Your accounts', exact: true }).waitFor();
  await page.getByLabel('Account name', { exact: true }).fill('Sara cash');
  await page.locator('input[name="opening"]').fill('600');
  await page.getByRole('combobox', { name: 'Whose money is it?', exact: true }).click();
  await page.getByRole('option', { name: 'Sara', exact: true }).click();
  await page.getByRole('button', { name: 'Add this account', exact: true }).click();
  await page
    .getByRole('list', { name: 'Accounts added', exact: true })
    .getByText('Sara cash')
    .waitFor();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await page.getByRole('button', { name: 'Open my workspace', exact: true }).click();
  await page.getByRole('heading', { name: /^Good (morning|afternoon|evening)/ }).waitFor();
  {
    const store = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('vaultledger.disposable-fixture')),
    );
    assert.equal(
      store.payload.records.accounts.length,
      1,
      'Setup adds only the accounts the person entered',
    );
  }
  await nav('Settings');
  assert.equal(
    await page
      .getByRole('radiogroup', { name: 'Colour for Sara', exact: true })
      .getByRole('radio', { name: '#ff8fc7', exact: true })
      .getAttribute('aria-checked'),
    'true',
    'The colour picked during setup is kept',
  );
  await nav('Accounts');
  await page.locator('.account-card').getByText('Sara cash').waitFor();
  await page
    .locator('.account-card')
    .getByRole('link', { name: 'Open account ledger', exact: true })
    .click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm', exact: true }).click();
  await page.getByRole('heading', { name: 'Accounts', exact: true }).waitFor();
  await nav('Overview');
  await page.getByRole('button', { name: 'Add an account', exact: true }).click();
  await page.getByRole('dialog', { name: 'New account', exact: true }).waitFor();
  await page.keyboard.press('Escape');
  const discardAccount = page.getByRole('button', { name: 'Discard changes', exact: true });
  if (await discardAccount.isVisible().catch(() => false)) await discardAccount.click();
  await page.getByRole('dialog', { name: 'New account', exact: true }).waitFor({ state: 'hidden' });
  assert.equal(await page.getByText('Vault unlocked', { exact: true }).count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Refresh', exact: true }).count(), 0);
  await page.getByRole('button', { name: 'Buy me a coffee', exact: true }).click();
  const supportDialog = page.getByRole('dialog', { name: 'Buy me a coffee', exact: true });
  await supportDialog.waitFor();
  for (const [code, address] of [
    ['LTC', 'Lc8tHBWm9iTCLBECWnKKsEDzZv4TwQ5F2x'],
    ['BTC', '1jAQNepKYCXLbG8j9QRutMvbSpvwJiH2K'],
  ]) {
    await supportDialog.getByText(address, { exact: true }).waitFor();
    await supportDialog.getByRole('button', { name: `Copy ${code} address`, exact: true }).click();
    assert.equal(await page.evaluate(() => window.__copiedDonationAddress), address);
  }
  assert.equal(
    await supportDialog
      .getByRole('link', { name: 'Open Cash App', exact: true })
      .getAttribute('href'),
    'https://cash.app/$payJoshuaC',
  );
  await supportDialog.getByRole('link', { name: 'Open Cash App', exact: true }).click();
  await page.waitForFunction(
    () => localStorage.getItem('fixture.external-url') === 'https://cash.app/$payJoshuaC',
  );
  await page.screenshot({ path: resolve('artifacts/support-desktop.png') });
  await supportDialog.getByRole('button', { name: 'Close dialog', exact: true }).click();
  const developer = page.getByRole('link', { name: 'Developer', exact: true });
  assert.equal(await developer.getAttribute('href'), 'https://joshuacote.net');
  await developer.click();
  await page.waitForFunction(
    () => localStorage.getItem('fixture.external-url') === 'https://joshuacote.net',
  );
  await nav('Accounts');
  await page.getByRole('button', { name: 'Create account', exact: true }).first().click();
  await page.getByRole('button', { name: 'Cash App', exact: true }).click();
  await page.getByLabel('Account name', { exact: true }).fill('Everyday wallet');
  await page.getByRole('button', { name: 'Open calculator', exact: true }).click();
  await page.getByLabel('Calculation', { exact: true }).fill('(100-20)/4');
  await page.getByRole('button', { name: 'Use result', exact: true }).click();
  assert.equal(
    await page.getByLabel('Opening balance (KWD)', { exact: true }).inputValue(),
    '20.000',
  );
  await page.locator('input[type=file]').setInputFiles({
    name: 'logo.png',
    mimeType: 'image/png',
    buffer: await readFile(resolve('desktop/src-tauri/icons/32x32.png')),
  });
  await page.getByRole('img', { name: 'Account logo', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Details', exact: true }).click();
  await page.getByLabel('Cashtag', { exact: true }).fill('$disposable');
  assert.equal(await page.getByLabel('IBAN', { exact: true }).count(), 0);
  await page.getByRole('button', { name: 'Save account', exact: true }).click();
  const card = page
    .locator('.account-card')
    .filter({ has: page.getByRole('heading', { name: 'Everyday wallet', exact: true }) });
  await card.getByRole('link', { name: 'Open account ledger', exact: true }).click();
  const balance = async (value) =>
    page.waitForFunction(
      (value) =>
        document.querySelector('.account-hero-identity strong')?.textContent?.endsWith(value),
      value,
    );
  await balance('20.000');
  await page.getByRole('button', { name: 'New entry', exact: true }).click();
  await page.getByLabel('Amount for entry 1', { exact: true }).fill('2.345');
  await page.getByLabel('Description for entry 1', { exact: true }).fill('First credit');
  await page.getByLabel('Description for entry 1', { exact: true }).press('Enter');
  await page.waitForFunction(
    () => document.activeElement?.getAttribute('aria-label') === 'Amount for entry 2',
    undefined,
    { timeout: 2000 },
  );
  await page.getByLabel('Amount for entry 2', { exact: true }).fill('0.111');
  await page
    .getByRole('group', { name: 'Type for entry 2', exact: true })
    .getByRole('button', { name: 'Debit', exact: true })
    .click();
  await page.getByLabel('Description for entry 2', { exact: true }).fill('Second debit');
  await page.getByRole('button', { name: 'Save 2 entries', exact: true }).click();
  await balance('22.234');
  await page.getByRole('button', { name: 'Edit First credit', exact: true }).click();
  await page.getByLabel('Amount for entry 1', { exact: true }).fill('3.001');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await balance('22.890');
  await page.getByRole('button', { name: 'Delete Second debit', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel', exact: true }).click();
  await balance('22.890');
  await page.getByRole('button', { name: 'Delete Second debit', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm', exact: true }).click();
  await balance('23.001');
  await nav('All entries');
  await page.getByRole('button', { name: 'New entry', exact: true }).click();
  await page.getByRole('button', { name: 'Paste rows', exact: true }).click();
  await page
    .getByLabel('Paste from a spreadsheet', { exact: true })
    .fill('2026-12-01\tcredit\t2.000\tBulk one\n2026-12-02\tdebit\t0.001\tBulk two');
  await page.getByRole('button', { name: 'Add pasted rows', exact: true }).click();
  await page.getByRole('button', { name: 'Duplicate entry 1', exact: true }).click();
  await page.getByLabel('Date for entry 2', { exact: true }).fill('2026-12-03');
  await page.evaluate(() => localStorage.setItem('fixture.failWrite', '1'));
  await page.getByRole('button', { name: 'Save 3 entries', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'Simulated disk failure' }).waitFor();
  assert.equal(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('vaultledger.disposable-fixture')).payload.records
          .transactions.length,
    ),
    1,
    'Failed bulk writes are atomic',
  );
  await page.evaluate(() => localStorage.removeItem('fixture.failWrite'));
  await page.getByRole('button', { name: 'Save 3 entries', exact: true }).click();
  await page.getByRole('dialog', { name: 'New entries', exact: true }).waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'CSV import / export', exact: true }).click();
  const csvDialog = page.getByRole('dialog', { name: 'Import and export CSV', exact: true });
  const csvFile = csvDialog.getByLabel('CSV file', { exact: true });
  const fixtureCsv =
    'date,type,amount,description,currency\n2026-12-01,credit,2.000,Bulk one,KWD\n2026-12-02,debit,0.001,Bulk two,KWD';
  await csvFile.setInputFiles({
    name: 'invalid.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(fixtureCsv.replace('0.001', '0')),
  });
  await csvDialog.getByRole('alert').filter({ hasText: 'Row 3' }).waitFor();
  assert.equal(await csvDialog.getByRole('button', { name: /Import \d+ transactions/ }).count(), 0);
  await csvFile.setInputFiles({
    name: 'transactions.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(fixtureCsv),
  });
  await csvDialog.getByText('0 to import · 2 matches skipped', { exact: true }).waitFor();
  await csvDialog.getByRole('button', { name: 'Guide', exact: true }).click();
  await csvDialog.getByRole('button', { name: 'Save CSV template', exact: true }).click();
  await page.waitForFunction(() => localStorage.getItem('fixture.csv')?.includes('Groceries'));
  await csvDialog.getByRole('button', { name: 'Export', exact: true }).click();
  await csvDialog.getByRole('button', { name: 'Export transactions', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel', exact: true }).click();
  assert.ok(
    await page.evaluate(() => localStorage.getItem('fixture.csv').includes('Groceries')),
    'Cancel does not write an export',
  );
  await csvDialog.getByRole('button', { name: 'Export transactions', exact: true }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Save CSV', exact: true })
    .click();
  await page.waitForFunction(() => localStorage.getItem('fixture.csv')?.includes('First credit'));
  const exportedCsv = await page.evaluate(() => localStorage.getItem('fixture.csv'));
  assert.ok(!exportedCsv.includes('$disposable'));
  await csvDialog.getByRole('button', { name: 'Import', exact: true }).click();
  await csvFile.setInputFiles({
    name: 'export.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(exportedCsv),
  });
  await csvDialog.getByText('0 to import · 4 matches skipped', { exact: true }).waitFor();
  await csvFile.setInputFiles({
    name: 'new.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'date,type,amount,description\n2026-12-04,credit,0.001,CSV test credit\n2026-12-04,debit,0.001,CSV test debit',
    ),
  });
  await csvDialog.getByText('2 to import · 0 matches skipped', { exact: true }).waitFor();
  await page.setViewportSize({ width: 430, height: 860 });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
    false,
    'CSV preview fits a narrow window',
  );
  await page.screenshot({ path: resolve('artifacts/csv-preview-mobile.png') });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: resolve('artifacts/csv-preview-desktop.png') });
  await page.evaluate(() => localStorage.setItem('fixture.failWrite', '1'));
  await csvDialog.getByRole('button', { name: 'Import 2 transactions', exact: true }).click();
  await csvDialog.getByRole('alert').filter({ hasText: 'Simulated disk failure' }).waitFor();
  assert.equal(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('vaultledger.disposable-fixture')).payload.records
          .transactions.length,
    ),
    4,
  );
  await page.evaluate(() => localStorage.removeItem('fixture.failWrite'));
  await csvDialog.getByRole('button', { name: 'Import 2 transactions', exact: true }).click();
  await csvDialog.waitFor({ state: 'hidden' });
  assert.equal(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('vaultledger.disposable-fixture')).payload.records
          .transactions.length,
    ),
    6,
  );
  await page.getByRole('checkbox', { name: 'Select CSV test credit', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Select CSV test debit', exact: true }).click();
  await page.getByRole('button', { name: 'Edit 2 entries', exact: true }).click();
  const debitRow = await page
    .locator('.entry-description')
    .evaluateAll((inputs) => inputs.findIndex((input) => input.value === 'CSV test debit'));
  await page
    .getByLabel(`Description for entry ${debitRow + 1}`, { exact: true })
    .fill('CSV test debit fixed');
  await page.getByRole('button', { name: 'Save 2 entries', exact: true }).click();
  await page.getByText('CSV test debit fixed', { exact: true }).waitFor();
  const sidebar = page.locator('aside.sidebar');
  for (const [link, heading] of [
    ['Overview', /^Good (morning|afternoon|evening)/],
    ['All entries', 'All entries'],
    ['Accounts', 'Accounts'],
    ['Monthly reports', 'Monthly reports'],
    ['Share files', 'Share files'],
    ['Settings', 'Settings'],
  ]) {
    await sidebar.getByRole('link', { name: link, exact: true }).click();
    await page
      .getByRole('heading', { level: 1, name: heading, exact: typeof heading === 'string' })
      .waitFor();
  }
  await sidebar.getByRole('link', { name: /Everyday wallet/ }).click();
  await page.getByRole('heading', { level: 1, name: 'Everyday wallet', exact: true }).waitFor();
  await sidebar.getByRole('link', { name: 'VaultLedger', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor();
  {
    await page.setViewportSize({ width: 1280, height: 600 });
    await page.evaluate(() => window.scrollTo(0, 120));
    const where = () =>
      page.evaluate(() => [
        Math.round(scrollY),
        Math.round(document.querySelector('.workspace').getBoundingClientRect().top),
      ]);
    const before = await where();
    await page.getByRole('button', { name: 'New entry', exact: true }).dispatchEvent('click');
    await page.getByRole('dialog', { name: 'New entries', exact: true }).waitFor();
    await page.waitForTimeout(250);
    assert.deepEqual(await where(), before, 'Opening a dialog does not move the page');
    await page.keyboard.press('Escape');
    await page
      .getByRole('dialog', { name: 'New entries', exact: true })
      .waitFor({ state: 'hidden' });
    assert.deepEqual(await where(), before, 'Closing a dialog does not move the page');
    await page.setViewportSize({ width: 1280, height: 900 });
  }
  await sidebar.getByRole('button', { name: 'Lock vault', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel', exact: true }).click();
  assert.equal(
    await page.evaluate(() => {
      const card = document.querySelector('.sidebar-identity').getBoundingClientRect();
      return card.bottom <= innerHeight && card.top >= 0;
    }),
    true,
    'The vault card stays in view',
  );
  await page.mouse.wheel(0, 4000);
  assert.equal(
    await page.evaluate(
      () =>
        document.querySelector('.sidebar-identity').getBoundingClientRect().bottom <= innerHeight,
    ),
    true,
    'The vault card stays in view after scrolling the page',
  );
  await nav('Overview');
  await page.getByRole('button', { name: 'New entry', exact: true }).click();
  assert.equal(
    await page
      .getByRole('group', { name: 'Type for entry 1', exact: true })
      .getByRole('button', { name: 'Credit', exact: true })
      .getAttribute('aria-pressed'),
    'true',
  );
  await page.getByRole('button', { name: 'Close dialog', exact: true }).click();
  await page.getByRole('dialog', { name: 'New entries', exact: true }).waitFor({ state: 'hidden' });
  await page.keyboard.press(mac ? 'Meta+k' : 'Control+k');
  await page.waitForFunction(
    () => document.activeElement?.getAttribute('aria-label') === 'Search entries',
  );
  await page.getByRole('searchbox', { name: 'Search entries', exact: true }).fill('First credit');
  await page.getByRole('searchbox', { name: 'Search entries', exact: true }).press('Enter');
  await page.waitForFunction(
    () =>
      document.querySelector('input[aria-label="Search transactions"]')?.value === 'First credit',
  );
  assert.equal(await page.locator('.ledger-table tbody tr').count(), 1);
  await page.getByRole('searchbox', { name: 'Search entries', exact: true }).fill('CSV test');
  await page.getByRole('searchbox', { name: 'Search entries', exact: true }).press('Enter');
  await page.waitForFunction(
    () => document.querySelectorAll('.ledger-table tbody tr').length === 2,
  );
  await page.getByRole('searchbox', { name: 'Search entries', exact: true }).press('Enter');
  await page.waitForFunction(
    () => document.querySelectorAll('.ledger-table tbody tr').length === 6,
  );
  await nav('Overview');
  await page.getByRole('button', { name: 'Add something to pay or receive', exact: true }).click();
  await page.getByLabel('Amount for entry 1', { exact: true }).fill('1.250');
  await page.getByLabel('Description for entry 1', { exact: true }).fill('Upcoming QA bill');
  await page.getByLabel('Due date for entry 1', { exact: true }).fill('2026-12-20');
  await page.getByRole('button', { name: 'Save 1 entry', exact: true }).click();
  await page.getByRole('button', { name: 'Mark as paid: Upcoming QA bill', exact: true }).waitFor();
  assert.match(await page.locator('.ov-balance-value').textContent(), /27\.000/);
  await page.reload();
  await unlock();
  await page.getByRole('button', { name: 'Mark as paid: Upcoming QA bill', exact: true }).waitFor();
  assert.match(await page.locator('.ov-balance-value').textContent(), /27\.000/);
  for (const viewport of [
    { width: 1600, height: 1000 },
    { width: 1440, height: 900 },
    { width: 1280, height: 900 },
    { width: 1100, height: 900 },
    { width: 900, height: 900 },
    { width: 430, height: 860 },
    { width: 400, height: 600 },
  ]) {
    await page.setViewportSize(viewport);
    for (const panel of ['#ov-recent', '#ov-upcoming']) {
      const sizes = await page
        .locator(`section[aria-labelledby="${panel.slice(1)}"]`)
        .evaluate((section) =>
          [section, ...section.querySelectorAll('*')].map((el) => [
            el.scrollWidth,
            el.clientWidth,
            getComputedStyle(el).overflowX,
          ]),
        );
      assert.ok(
        sizes.every(
          ([scroll, client, overflow]) =>
            !['auto', 'scroll'].includes(overflow) || scroll <= client + 1,
        ),
        `${panel} does not scroll sideways at ${viewport.width}px`,
      );
      assert.ok(sizes[0][0] <= sizes[0][1] + 1, `${panel} fits its card at ${viewport.width}px`);
    }
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
      false,
      `Redesigned dashboard fits ${viewport.width}px`,
    );
    assert.ok(
      await page.locator('.ov-rule').evaluateAll((rules) =>
        rules.every((rule) => {
          const row = rule.getBoundingClientRect();
          const panel = rule.parentElement.getBoundingClientRect();
          return (
            Math.abs(row.left - panel.left - 1) <= 1 && Math.abs(panel.right - row.right - 1) <= 1
          );
        }),
      ),
      'Overview section dividers meet the panel edges',
    );
    await page.screenshot({
      path: resolve(`artifacts/redesign-${viewport.width}x${viewport.height}.png`),
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole('button', { name: 'Mark as paid: Upcoming QA bill', exact: true }).click();
  await page.waitForFunction(() =>
    document.querySelector('.ov-balance-value')?.textContent?.includes('25.750'),
  );
  await nav('All entries');
  await page.getByRole('button', { name: 'Delete Upcoming QA bill', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm', exact: true }).click();
  await nav('Settings');
  assert.equal(
    await page.getByText('Readable export', { exact: true }).count(),
    0,
    'Public builds have no generic plaintext vault dump',
  );
  await page.getByRole('checkbox', { name: 'Lock warning sound', exact: true }).waitFor();
  assert.equal(
    await page.getByRole('checkbox', { name: 'Lock warning sound', exact: true }).count(),
    1,
  );
  await page.getByRole('checkbox', { name: 'Lock warning sound', exact: true }).uncheck();
  assert.equal(await page.evaluate(() => localStorage.getItem('vaultledger.lockSound')), 'off');
  await page.getByRole('button', { name: 'Preview sound', exact: true }).click();
  await page.getByRole('button', { name: 'Save backup', exact: true }).click();
  const backupDialog = page.getByRole('dialog', { name: 'Save encrypted backup' });
  const exportWith = async (pin, confirmation) => {
    await backupDialog.getByLabel('Backup PIN', { exact: true }).fill(pin);
    await backupDialog.getByLabel('Confirm backup PIN', { exact: true }).fill(confirmation);
    await pinToggle('Backup PIN').click();
    assert.equal(await pinInput('Confirm backup PIN').getAttribute('type'), 'password');
    await backupDialog.getByRole('button', { name: 'Save encrypted backup' }).click();
  };
  for (const [pin, confirmation] of [
    ['123', '123'],
    ['0042', '0043'],
  ]) {
    await exportWith(pin, confirmation);
    await pinToggle('Backup PIN').waitFor();
    await backupDialog.getByRole('alert').filter({ hasText: '4–12' }).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('fixture.exported')), null);
  }
  await exportWith('0042', '0042');
  await backupDialog.waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => localStorage.getItem('fixture.exported')), '1');
  await page.getByRole('button', { name: 'Change', exact: true }).click();
  await page.getByLabel('Current PIN', { exact: true }).fill('111111');
  await checkPinToggle('Current PIN');
  await page.getByLabel('New PIN', { exact: true }).fill('765432');
  await checkPinToggle('New PIN');
  await page.getByLabel('Confirm PIN', { exact: true }).fill('765432');
  await page.getByRole('button', { name: 'Save unlock method', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'Incorrect PIN' }).waitFor();
  await page.getByLabel('Current PIN', { exact: true }).fill('654321');
  await page.getByLabel('New PIN', { exact: true }).fill('765432');
  await page.getByLabel('Confirm PIN', { exact: true }).fill('765432');
  await page.getByRole('button', { name: 'Save unlock method', exact: true }).click();
  await page.getByRole('button', { name: 'Lock vault', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
  await page.reload();
  await unlock('765432');
  await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
  await nav('Accounts');
  await page
    .locator('.account-card')
    .getByRole('link', { name: 'Open account ledger', exact: true })
    .click();
  await balance('27.000');
  await page.getByRole('button', { name: 'Reconcile balance', exact: true }).click();
  await page.getByLabel('Actual balance (KWD)', { exact: true }).fill('30.000');
  await page.getByLabel('Reason for adjustment', { exact: true }).fill('Statement check');
  await page.getByRole('button', { name: 'Record adjustment', exact: true }).click();
  await balance('30.000');
  await nav('Monthly reports');
  await page.getByRole('heading', { name: 'Monthly statement', exact: true }).waitFor();
  await nav('Share files');
  await page.getByRole('button', { name: 'Save statement', exact: true }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Save files', exact: true })
    .click();
  await page.waitForFunction(() => !!localStorage.getItem('fixture.statement'));
  assert.equal(
    await page.evaluate(() =>
      JSON.stringify(JSON.parse(localStorage.getItem('fixture.statement'))).includes('$disposable'),
    ),
    false,
    'Bank and wallet identifiers are excluded',
  );
  await page.getByRole('button', { name: 'Open statement', exact: true }).click();
  await page.getByRole('button', { name: 'Close statement', exact: true }).waitFor();
  assert.equal(
    await page.getByRole('button', { name: 'Edit First credit', exact: true }).count(),
    0,
    'Imported statement is read-only',
  );
  await nav('Accounts');
  await page
    .locator('.account-card')
    .getByRole('link', { name: 'Open account ledger', exact: true })
    .click();
  await balance('30.000');
  await page.getByRole('button', { name: 'New entry', exact: true }).click();
  await page.getByLabel('Description for entry 1', { exact: true }).fill('Unsaved');
  await page.keyboard.press('Escape');
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Discard changes', exact: true })
    .click();
  await page.getByRole('dialog', { name: 'New entries', exact: true }).waitFor({ state: 'hidden' });
  await page.screenshot({ path: resolve('artifacts/local-vault-desktop.png') });
  await page.setViewportSize({ width: 430, height: 860 });
  await page.getByRole('button', { name: 'Open navigation', exact: true }).click();
  const drawer = page.getByRole('dialog', { name: 'VaultLedger', exact: true });
  await drawer.waitFor();
  await page.waitForFunction(
    () => Math.abs(document.querySelector('.navigation-drawer').getBoundingClientRect().left) < 0.1,
  );
  const box = await drawer.boundingBox();
  assert.ok(Math.abs(box.x) < 0.1);
  assert.ok(box.height >= 819);
  assert.ok(Math.abs(box.y - (mac ? 0 : 40)) < 0.1);
  assert.ok(box.width < 430);
  await page.screenshot({ path: resolve('artifacts/local-vault-drawer.png') });
  await drawer.getByRole('button', { name: 'Buy me a coffee', exact: true }).click();
  await drawer.waitFor({ state: 'hidden' });
  await supportDialog.waitFor();
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
    false,
    'Donation modal fits a narrow window',
  );
  await page.screenshot({ path: resolve('artifacts/support-mobile.png') });
  await supportDialog.getByRole('button', { name: 'Close dialog', exact: true }).click();
  await page.getByRole('button', { name: 'Open navigation', exact: true }).click();
  await drawer.waitFor();
  await drawer.getByRole('link', { name: 'Settings', exact: true }).click();
  await drawer.waitFor({ state: 'hidden' });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
    false,
    'No mobile page overflow',
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.clock.fastForward(285000);
  await page
    .getByText('Vault locks in 15 seconds. Return to keep it open.', { exact: true })
    .waitFor();
  await page.clock.fastForward(15000);
  await page.getByRole('heading', { name: 'Welcome back.', exact: true }).waitFor();
  await unlock('765432');
  await nav('Accounts');
  await page
    .locator('.account-card')
    .getByRole('link', { name: 'Open account ledger', exact: true })
    .click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm', exact: true }).click();
  await page.getByRole('heading', { name: 'Accounts', exact: true }).waitFor();
  const counts = await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('vaultledger.disposable-fixture'));
    return [s.payload.records.accounts.length, s.payload.records.transactions.length];
  });
  assert.deepEqual(counts, [0, 0]);
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
  if (mac) {
    const pinOnly = await page.evaluate(() =>
      localStorage.getItem('vaultledger.disposable-fixture'),
    );
    await page.evaluate(() => localStorage.setItem('fixture.biometry', 'Touch ID'));
    await page.reload();
    await page.getByRole('button', { name: 'Set up Touch ID' }).click();
    const upgrade = page.getByRole('button', { name: 'Enable Touch ID and unlock' });
    await pinInput('Vault PIN').fill('0000');
    await upgrade.click();
    await page.getByRole('alert').filter({ hasText: 'Incorrect PIN' }).waitFor();
    await page.evaluate(() => localStorage.setItem('fixture.cancel', '1'));
    await pinInput('Vault PIN').fill('765432');
    await upgrade.click();
    await page.getByRole('alert').filter({ hasText: 'cancelled' }).waitFor();
    assert.equal(
      await page.evaluate(() => localStorage.getItem('vaultledger.disposable-fixture')),
      pinOnly,
    );
    assert.equal(await page.getByRole('navigation').count(), 0);
    await page.evaluate(() => localStorage.removeItem('fixture.cancel'));
    await pinInput('Vault PIN').fill('765432');
    await upgrade.click();
    await page.getByRole('heading', { name: 'Accounts', exact: true }).waitFor();
    // A fresh launch automatically asks for biometrics without clicking anything.
    await page.reload();
    await page.getByRole('heading', { name: 'Accounts', exact: true }).waitFor();
    assert.equal(await prompts(), 1);
    await page.getByRole('button', { name: 'Lock vault', exact: true }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Lock vault', exact: true })
      .click();
    await pinInput('Fallback PIN').waitFor();
    await page.clock.fastForward(1000);
    assert.equal(await prompts(), 1, 'Manual lock must stay locked');
    await page.evaluate(() => {
      window.dispatchEvent(new Event('blur'));
      window.dispatchEvent(new Event('focus'));
    });
    await page.getByRole('heading', { name: 'Accounts', exact: true }).waitFor();
    assert.equal(await prompts(), 2, 'Returning to a locked window prompts once');
    // On the next lock, entering a PIN takes precedence over an automatic prompt.
    await page.getByRole('button', { name: 'Lock vault', exact: true }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Lock vault', exact: true })
      .click();
    await pinInput('Fallback PIN').fill('765432');
    await pinToggle('Fallback PIN').click();
    await page.evaluate(() => {
      window.dispatchEvent(new Event('blur'));
      window.dispatchEvent(new Event('focus'));
    });
    await pinToggle('Fallback PIN').waitFor();
    assert.equal(await prompts(), 2, 'Resuming PIN entry must not trigger biometrics');
    assert.equal(await pinInput('Fallback PIN').inputValue(), '765432');
    await pinInput('Fallback PIN').press('Enter');
    await page.getByRole('heading', { name: 'Accounts', exact: true }).waitFor();
    await cancelNextUnlock();
    await pinInput('Fallback PIN').fill('765432');
    await checkPinToggle('Fallback PIN');
    await page.getByRole('button', { name: 'Unlock vault' }).click();
    await page.getByRole('heading', { name: 'Accounts', exact: true }).waitFor();
    // Restore the disposable PIN fixture to check the opt-out path independently.
    await page.evaluate((snapshot) => {
      localStorage.setItem('vaultledger.disposable-fixture', snapshot);
      localStorage.removeItem('vaultledger.biometricOfferSeen');
    }, pinOnly);
    await page.reload();
    await page.getByRole('button', { name: 'Keep using my PIN' }).click();
    await pinInput('Vault PIN').waitFor();
    await page.reload();
    await unlock('765432');
    await page.getByRole('heading', { name: 'Accounts', exact: true }).waitFor();
    await nav('Settings');
    await page.getByRole('button', { name: 'Change', exact: true }).click();
    await page.getByRole('combobox', { name: 'Unlock with' }).click();
    await page.getByRole('option', { name: 'Touch ID' }).click();
    await page.getByLabel('Current PIN', { exact: true }).fill('765432');
    assert.equal(await page.getByLabel('New PIN', { exact: true }).count(), 0);
    await page.getByRole('button', { name: 'Save unlock method' }).click();
    await page.getByRole('dialog', { name: 'Device unlock' }).waitFor({ state: 'hidden' });
    await cancelNextUnlock();
  } else {
    await page.evaluate(() => localStorage.setItem('fixture.hello', '1'));
    await page.reload();
  }
  await page
    .getByRole('button', {
      name: mac ? 'Try Touch ID again' : 'Unlock with Windows Hello',
      exact: true,
    })
    .waitFor();
  for (const viewport of [
    { width: 1280, height: 900 },
    { width: 1920, height: 1080 },
    { width: 430, height: 860 },
    { width: 400, height: 600 },
  ]) {
    await page.setViewportSize(viewport);
    const metrics = await page.evaluate(() => ({
      height: document.documentElement.scrollHeight,
      width: document.documentElement.scrollWidth,
      viewportHeight: innerHeight,
      viewportWidth: innerWidth,
    }));
    assert.ok(
      metrics.height <= metrics.viewportHeight + 1,
      `Unlock fits at ${viewport.width}x${viewport.height}: ${JSON.stringify(metrics)}`,
    );
    assert.ok(metrics.width <= metrics.viewportWidth + 1, 'Unlock has no horizontal overflow');
    await page.screenshot({
      path: resolve(`artifacts/unlock-${viewport.width}x${viewport.height}.png`),
    });
  }
  if (mac) {
    assert.equal(await page.locator('input[type=password]').count(), 0);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.getByRole('alert').filter({ hasText: 'cancelled' }).waitFor();
    assert.equal(await page.getByRole('navigation').count(), 0);
    await page.getByRole('button', { name: 'Try Touch ID again' }).click();
    await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
    await page.evaluate(() => {
      localStorage.removeItem('fixture.biometry');
      localStorage.setItem('fixture.recovery', '1');
    });
    await page.reload();
    await page.getByText(/Biometrics are unavailable/).waitFor();
    assert.equal(await page.locator('input[type=password]').count(), 0);
    await page.getByRole('button', { name: 'Use recovery key' }).click();
    await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
    await page.evaluate(() => localStorage.setItem('fixture.biometry', 'Touch ID'));
    await page.reload();
    await page.getByRole('button', { name: 'Change', exact: true }).click();
    await page.getByRole('button', { name: 'Add fallback PIN' }).click();
    await page.getByLabel('New fallback PIN', { exact: true }).fill('0099');
    await page.getByLabel('Confirm fallback PIN', { exact: true }).fill('0099');
    await page.getByRole('button', { name: 'Save unlock method' }).click();
    await page.getByRole('dialog', { name: 'Device unlock' }).waitFor({ state: 'hidden' });
    await cancelNextUnlock();
    await page.getByLabel('Fallback PIN', { exact: true }).fill('9999');
    await page.getByRole('button', { name: 'Unlock vault' }).click();
    await page.getByRole('alert').filter({ hasText: 'Incorrect PIN' }).waitFor();
    await page.getByLabel('Fallback PIN', { exact: true }).fill('0099');
    await page.getByRole('button', { name: 'Unlock vault' }).click();
    await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Change', exact: true }).click();
    await page.getByRole('button', { name: 'Remove fallback PIN' }).click();
    await page.getByRole('button', { name: 'Save unlock method' }).click();
    await page.getByRole('dialog', { name: 'Device unlock' }).waitFor({ state: 'hidden' });
    await cancelNextUnlock();
    await page.getByRole('button', { name: 'Try Touch ID again' }).waitFor();
    assert.equal(await pinInput('Fallback PIN').count(), 0);
    for (const sensor of ['Face ID', 'Touch ID']) {
      await page.evaluate((sensor) => {
        localStorage.removeItem('vaultledger.disposable-fixture');
        localStorage.setItem('fixture.biometry', sensor);
      }, sensor);
      await page.reload();
      const submit = page.getByRole('button', { name: `Continue with ${sensor}` });
      await submit.waitFor();
      assert.equal(await page.locator('input[type=password]').count(), 0);
      const sensorChoice = page.getByRole('button', { name: sensor, exact: true });
      assert.equal(await sensorChoice.getAttribute('aria-pressed'), 'true');
      await page.getByRole('button', { name: 'Vault PIN', exact: true }).click();
      await pinInput('Vault PIN').fill('0023');
      await pinToggle('Vault PIN').click();
      await page.clock.fastForward(31000);
      await pinToggle('Vault PIN').waitFor();
      await sensorChoice.click();
      assert.equal(await page.locator('input[type=password]').count(), 0);
      await page.evaluate(() => localStorage.setItem('fixture.cancel', '1'));
      await submit.click();
      await page.getByRole('alert').filter({ hasText: 'cancelled' }).waitFor();
      assert.equal(
        await page.evaluate(() => localStorage.getItem('vaultledger.disposable-fixture')),
        null,
      );
      await page.evaluate(() => localStorage.removeItem('fixture.cancel'));
      await submit.click();
      await page.getByLabel('What should we call you?', { exact: true }).waitFor();
      const before = await prompts();
      await page.reload();
      await page.getByLabel('What should we call you?', { exact: true }).waitFor();
      assert.equal(await prompts(), before + 1, `Automatic ${sensor} without a fallback`);
    }
    for (const legacy of [false, true]) {
      await page.evaluate((legacy) => {
        localStorage.removeItem('vaultledger.disposable-fixture');
        if (legacy) localStorage.setItem('fixture.legacy', '1');
      }, legacy);
      await page.reload();
      await page.getByRole('button', { name: 'Restore a backup' }).click();
      if (!legacy) {
        await page.getByRole('button', { name: 'Add fallback PIN' }).click();
        await page.getByLabel('Backup PIN', { exact: true }).fill('0042');
        await page.getByLabel('Fallback PIN', { exact: true }).fill('0012');
        await page.getByLabel('Confirm fallback PIN', { exact: true }).fill('0012');
        await checkPinToggle('Backup PIN');
        await checkPinToggle('Confirm fallback PIN');
      }
      await page.getByRole('button', { name: 'Choose backup file' }).click();
      await page.getByLabel('What should we call you?', { exact: true }).waitFor();
      if (!legacy) {
        await page.evaluate(() => localStorage.removeItem('fixture.biometry'));
        await page.reload();
        await page.getByLabel('Fallback PIN', { exact: true }).fill('0012');
        await page.getByRole('button', { name: 'Unlock vault' }).click();
        await page.getByLabel('What should we call you?', { exact: true }).waitFor();
        await page.evaluate(() => localStorage.setItem('fixture.biometry', 'Touch ID'));
      }
    }
  }
  await page.evaluate(() => localStorage.clear());
  assert.deepEqual(errors, []);
  console.log(
    'Desktop UI passed: local setup, onboarding, provider logos, calculator, repeat and atomic bulk entry, edit/delete confirmations, PIN visibility, PIN change, automatic biometric unlock, onboarding and fallback, backup PINs, offline restart, drawer, lock warning and fixture cleanup.',
  );
} catch (error) {
  if (page)
    console.error(
      'Fixture diagnostic:',
      JSON.stringify({
        errors,
        text: (
          await page
            .locator('body')
            .innerText()
            .catch(() => '')
        ).slice(-3200),
      }),
    );
  throw error;
} finally {
  await browser?.close();
  if (server) await new Promise((done) => server.close(done));
  if (
    dirname(resolve(output)) !== resolve(tmpdir()) ||
    !basename(output).startsWith('vaultledger-ui-')
  )
    throw new Error('Unexpected fixture output path');
  await rm(output, { recursive: true, force: true });
}
