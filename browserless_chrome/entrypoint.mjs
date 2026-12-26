import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

export function browserEnvironment(input) {
  // URL-safe random token. Empty, placeholder and short tokens fail before listening.
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(input.TOKEN ?? '')) {
    throw new Error('Set TOKEN to a random URL-safe token of 32–128 characters.');
  }
  const bounded = (name, fallback, min, max) => {
    const raw = input[name] ?? String(fallback);
    if (!/^\d+$/.test(String(raw))) throw new Error('Invalid ' + name);
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value < min || value > max) {
      throw new Error('Invalid ' + name);
    }
    return String(value);
  };

  // Allow-list environment. Do not pass Supervisor tokens, webhook URLs,
  // proxy settings, Node injection options or arbitrary env_vars to Browserless.
  const env = {};
  for (const key of ['PATH', 'HOME', 'LANG', 'TZ', 'PLAYWRIGHT_BROWSERS_PATH']) {
    if (typeof input[key] === 'string') env[key] = input[key];
  }
  return {
    ...env,
    NODE_ENV: 'production',
    HOST: '0.0.0.0',
    PORT: '3000',
    TOKEN: input.TOKEN,
    TIMEOUT: bounded('TIMEOUT', 60000, 1000, 300000),
    CONCURRENT: bounded('CONCURRENT', 1, 1, 2),
    QUEUED: bounded('QUEUED', 2, 0, 5),
    STRICT_TOKEN_USE: 'true',
    ALLOW_UNAUTHENTICATED: 'false',
    CHROME_SANDBOX: 'true',
    ALLOW_FILE_PROTOCOL: 'false',
    ALLOW_GET: 'false',
    CORS: 'false',
    ENABLE_DEBUGGER: 'false',
    // A non-empty deny pattern avoids debug's empty-string/default namespace fallback.
    DEBUG: '-*',
    DEBUG_COLORS: 'false',
    // Session profiles/downloads and local aggregate metrics stay in container /tmp.
    // These are not host mappings. They are not claimed to be a RAM-only filesystem.
    METRICS_JSON_PATH: '/tmp/browserless-metrics.json',
  };
}

export function main(input = process.env) {
  let env;
  try {
    env = browserEnvironment(input);
    if (process.getuid?.() === 0) throw new Error('Refusing to run as root.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }
  // Start the server directly: no shell, downloaded init hooks or Xvfb.
  // This add-on supports headless Chromium sessions only.
  const child = spawn(process.execPath, ['build/index.js'], {
    cwd: '/usr/src/app',
    env,
    stdio: 'inherit',
  });
  const forward = signal => child.kill(signal);
  const onTerm = () => forward('SIGTERM');
  const onInt = () => forward('SIGINT');
  process.on('SIGTERM', onTerm);
  process.on('SIGINT', onInt);
  child.once('error', () => {
    console.error('Browserless could not start.');
    process.exitCode = 1;
  });
  child.once('exit', (code, signal) => {
    process.off('SIGTERM', onTerm);
    process.off('SIGINT', onInt);
    process.exitCode = code ?? (signal ? 1 : 0);
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
