const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { chromium, firefox } = require('playwright');
const { source } = require('axe-core');
const { createApp } = require('../server/app');
const { openDatabase } = require('../server/database');
const { seed } = require('../server/seed');

async function audit(page, name) {
  const violations = await page.evaluate(async () => {
    const report = await window.axe.run();
    return report.violations.map(v => [v.id, v.nodes.map(n => [n.target, n.failureSummary])]);
  });
  console.log(page.viewportSize().width, name, JSON.stringify(violations));
  assert.deepEqual(violations, [], 'Accessibility violations on ' + name);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Horizontal overflow');
}

async function exercise(browser, width) {
  const db = openDatabase(':memory:');
  seed(db);
  const server = createApp(db, randomBytes(32).toString('hex')).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const click = selector => page.locator(selector).click();
  const login = async role => {
    await click('[data-role="' + role + '"]');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#logout');
  };
  try {
    await page.addInitScript(source);
    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.waitForSelector('.card');
    assert.equal(await page.locator('.card').count(), 18);
    await audit(page, 'requests');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.hash), '#report');
    await page.fill('[name="q"]', 'faucet');
    await page.selectOption('#filters [name=building]', 'Building B');
    await page.selectOption('#filters [name=status]', 'In Progress');
    await page.waitForSelector('#count:text-is("1")');
    await click('.card');
    await page.waitForSelector('#history li:nth-child(2)');
    await click('#back-link');
    await click('#clear');
    await page.waitForSelector('#count:text-is("18")');
    if (width > 760) {
      await click('#list');
      await page.selectOption('#sort', 'oldest');
      assert.equal(await page.locator('.list .card').first().getAttribute('href'), '#request/18');
      await click('#grid');
    }
    await click('.hero a');
    await page.waitForSelector('#login:not([hidden])');
    await audit(page, 'login');
    await login('student');
    await page.waitForSelector('#new-request');
    await audit(page, 'report');
    const submit = '#new-request button';
    await click(submit);
    await page.waitForSelector('#title-error:not(:empty)');
    assert.equal(await page.locator('[aria-invalid]').count(), 6);

    const title = '<img src=x onerror=alert(1)>';
    async function report() {
      await page.fill('[name=title]', title);
      await page.fill('[name=room]', 'A-123');
      await page.selectOption('#new-request [name=building]', 'Building A');
      await page.selectOption('#new-request [name=category]', 'Plumbing');
      await page.selectOption('[name=priority]', 'High');
      await page.fill('[name=description]', 'The sink is leaking again.');
      await click(submit);
      await page.waitForSelector('#cancel');
      assert.equal(await page.textContent('#details h1'), title);
      assert.equal(await page.locator('#details img').count(), 0);
      assert(!await page.isVisible('#advance'));
    }
    await report();
    await click('#cancel');
    await click('#keep');
    await click('#cancel');
    await click('#delete');
    await page.waitForSelector('#browse:not([hidden])');
    assert.equal(db.prepare('SELECT count(*) FROM requests').pluck().get(), 18);
    await click('.hero a');
    await report();
    await click('#mine-link');
    await click('.card:has-text("onerror")');
    await click('#logout');
    await click('#login-link');
    await login('staff');
    await click('.card:has-text("onerror")');
    await page.waitForSelector('#advance');
    await audit(page, 'staff details');
    assert(!await page.isVisible('#cancel'));
    await page.fill('[name=note]', 'Checking now.');
    await click('#advance button');
    await page.waitForSelector('#details [data-status="In Progress"]');
    await page.fill('[name=note]', 'short');
    await click('#advance button');
    await page.waitForSelector('#note-error:not(:empty)');
    await page.fill('[name=note]', 'Replaced the cracked pipe.');
    await click('#advance button');
    await page.waitForSelector('#details [data-status=Resolved]');
    await page.reload();
    await page.waitForSelector('#history li:nth-child(3)');
    assert.equal(await page.textContent('#history li:last-child p'), 'Replaced the cracked pipe.');
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
    server.close();
    db.close();
  }
}

async function testBrowser() {
  const type = process.env.BROWSER === 'firefox' ? firefox : chromium;
  const browser = await type.launch({
    executablePath: process.env.BROWSER_PATH, channel: process.env.BROWSER_CHANNEL
  });
  try {
    console.log(type.name(), browser.version());
    for (const width of [1280, 390]) await exercise(browser, width);
    console.log('All browser journeys passed.');
  } finally {
    await browser.close();
  }
}
testBrowser().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
