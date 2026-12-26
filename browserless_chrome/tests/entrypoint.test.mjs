import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { browserEnvironment } from '../entrypoint.mjs';

const TOKEN = 'unit-test-only-token-' + 'x'.repeat(32);

test('rejects missing, short and non URL-safe tokens without echoing them', () => {
  for (const value of [undefined, '', 'short-secret', 'x'.repeat(129), 'x'.repeat(31) + ' ', '$'.repeat(40)]) {
    assert.throws(() => browserEnvironment({ TOKEN: value }), /Set TOKEN/);
  }
  const child = spawnSync(process.execPath, [new URL('../entrypoint.mjs', import.meta.url).pathname], {
    env: { TOKEN: 'short-secret' }, encoding: 'utf8',
  });
  assert.equal(child.status, 1);
  assert.doesNotMatch(child.stdout + child.stderr, /short-secret/);
});

test('enforces bounded sessions and rejects coercion and infinite timeouts', () => {
  for (const options of [{ TIMEOUT: '-1' }, { TIMEOUT: '1e5' }, { TIMEOUT: '300001' },
    { CONCURRENT: '3' }, { CONCURRENT: '' }, { QUEUED: '6' }, { QUEUED: '-1' }]) {
    assert.throws(() => browserEnvironment({ TOKEN, ...options }), /Invalid/);
  }
  assert.equal(browserEnvironment({ TOKEN, QUEUED: '0' }).QUEUED, '0');
});

test('drops inherited secrets, webhooks, shell and Node hooks and forced overrides', () => {
  const env = browserEnvironment({
    TOKEN, PATH: '/usr/bin', HOME: '/home/blessuser',
    SUPERVISOR_TOKEN: 'must-not-pass', HASSIO_TOKEN: 'must-not-pass',
    NODE_OPTIONS: '--import=evil.mjs', LD_PRELOAD: '/evil.so',
    ERROR_ALERT_URL: 'https://example.invalid/report', HTTP_PROXY: 'http://example.invalid',
    CHROME_SANDBOX: 'false', STRICT_TOKEN_USE: 'false', DEBUG: '*', ROUTES: '/custom',
  });
  for (const key of ['SUPERVISOR_TOKEN', 'HASSIO_TOKEN', 'NODE_OPTIONS', 'LD_PRELOAD',
    'ERROR_ALERT_URL', 'HTTP_PROXY', 'ROUTES']) assert.equal(key in env, false, key);
  assert.equal(env.CHROME_SANDBOX, 'true');
  assert.equal(env.STRICT_TOKEN_USE, 'true');
  assert.equal(env.ALLOW_FILE_PROTOCOL, 'false');
  assert.equal(env.DEBUG, '-*');
  assert.equal(env.CONCURRENT, '1');
  assert.equal(env.TOKEN, TOKEN);
});
