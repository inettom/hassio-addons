// Execute inside the built container after it has started. Uses no external website.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { chromium } from 'playwright-core';

assert.notEqual(process.getuid(), 0, 'Image must run as non-root');
// The outer test container mirrors HA Supervisor (no Docker seccomp filter).
// Renderer Seccomp=2 below must therefore come from Chromium's own sandbox.
const outerStatus = await readFile('/proc/self/status', 'utf8');
assert.match(outerStatus, /^Seccomp:\s+0$/m);
const outerAppArmor = await readFile('/proc/self/attr/current', 'utf8');
assert.match(outerAppArmor.trim(), /^docker-default \(enforce\)$/);
async function checkRendererSandbox() {
  const processes = await readdir('/proc');
  const renderers = [];
  for (const pid of processes.filter(name => /^\d+$/.test(name))) {
    try {
      const command = await readFile('/proc/' + pid + '/cmdline', 'utf8');
      if (!command.includes('--type=renderer')) continue;
      const status = await readFile('/proc/' + pid + '/status', 'utf8');
      assert.match(status, /^Seccomp:\s+2$/m, 'Renderer needs its own seccomp sandbox');
      assert.match(status, /^NoNewPrivs:\s+1$/m);
      assert.match(status, /^CapEff:\s+0+$/m, 'Renderer must have no effective capabilities');
      assert.doesNotMatch(command, /--no-sandbox(?:\x00|\s|$)/);
      renderers.push(pid);
    } catch (error) {
      if (['ENOENT', 'ESRCH'].includes(error.code)) continue;
      throw error;
    }
  }
  assert.ok(renderers.length > 0, 'Must inspect at least one live renderer');
  console.log('PASS: renderer seccomp sandbox active, no effective capabilities');
}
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
  await checkRendererSandbox();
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
