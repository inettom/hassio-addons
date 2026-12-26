// Execute inside the built container after it has started. Uses no external website.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { chromium } from 'playwright-core';

assert.notEqual(process.getuid(), 0, 'Image must run as non-root');
const token = process.env.TOKEN;
assert.ok(token, 'Supply the disposable test token');
const base = 'http://127.0.0.1:3000';
const headers = { Authorization: 'Bearer ' + token };
for (const path of ['/json/version', '/metrics']) {
  const denied = await fetch(base + path);
  assert.ok([401, 403].includes(denied.status), path + ' must require authentication');
  const wrong = await fetch(base + path, { headers: { Authorization: 'Bearer wrong-token' } });
  assert.ok([401, 403].includes(wrong.status), path + ' must reject the wrong token');
}
const version = await fetch(base + '/json/version', { headers });
assert.equal(version.status, 200, await version.text());
// Upstream intentionally exempts static files from token checking.
const docs = await fetch(base + '/docs');
assert.equal(docs.status, 200);
assert.doesNotMatch(await docs.text(), /https?:\/\/|<script|<link|<img/i);

// A real browser launch is required: HTTP health checks alone miss sandbox failures.
const browser = await puppeteer.connect({
  browserWSEndpoint: 'ws://127.0.0.1:3000?token=' + encodeURIComponent(token),
});
try {
  const page = await browser.newPage();
  await page.setContent('<title>HA browser smoke test</title><p>Local content</p>');
  assert.equal(await page.title(), 'HA browser smoke test');
  assert.ok((await page.screenshot()).length > 100);
  await assert.rejects(() => page.goto('file:///etc/hostname'));
} finally {
  await browser.close();
}
// Uptime Kuma uses Playwright's protocol, not the root CDP endpoint.
const playwright = await chromium.connect(
  'ws://127.0.0.1:3000/chromium/playwright?token=' + encodeURIComponent(token),
);
try {
  const page = await playwright.newPage();
  await page.setContent('<title>Kuma protocol test</title>');
  assert.equal(await page.title(), 'Kuma protocol test');
  assert.ok((await page.screenshot()).length > 100);
} finally {
  await playwright.close();
}
console.log('PASS: non-root, authentication, local docs, browser launch, screenshot and file URL policy');
