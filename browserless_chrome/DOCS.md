# Browserless Chromium (restricted)

A restricted Home Assistant add-on for headless browser monitoring with Uptime Kuma.
This fork changes the packaging of Browserless Chromium 2.68.0.

Status: experimental and blocked for routine installation.
The image builds and the policy/launcher checks pass, but Chromium fails with
"No usable sandbox!" on the stock Ubuntu 24.04 GitHub Docker runner.
Home Assistant OS has not been tested. This branch is a review candidate, not an installation recommendation.
Do not treat a running HTTP endpoint as proof that Chromium can launch.

Repository: https://github.com/inettom/hassio-addons

## What changed

- No disk, partition, GPU, USB, serial or FUSE device mappings.
- No shared host folders, Home Assistant configuration, certificates or backups.
- No Docker socket, administrative APIs, host network/PID namespace or extra capabilities.
- Default Docker AppArmor profile and Home Assistant Protection mode remain enabled.
- Browserless runs as the upstream non-root user, `blessuser`.
- Chromium's sandbox is required. There is no automatic insecure fallback.
- A random token is required on every API endpoint. Static documentation stays public. Missing or short tokens stop startup.
- The API port is not published to your LAN by default.
- One active browser session, two queued requests and a 60-second timeout by default.
- No arbitrary environment variables or custom startup scripts.
- The image builds from this fork with an upstream base pinned by release and digest.
- The local documentation page has no external assets or scripts.

Read [the security and privacy review](SECURITY_REVIEW.md) for what was checked and what remains unverified.

## Installation from this fork

These steps apply once the restricted change is on the default branch.
While it is under review, use the local installation below with the review branch's files.

1. Open Settings → Add-ons → Add-on Store. Newer Home Assistant versions call this Settings → Apps → Install app.
2. Open the three-dot menu → Repositories.
3. Add `https://github.com/inettom/hassio-addons`.
4. Refresh the store.
5. Find Browserless Chromium (restricted) under the inettom repository.
6. Install it. Home Assistant builds the thin wrapper locally and pulls the upstream base from GitHub Container Registry.
7. Keep Protection mode enabled. Leave the optional network port blank.
8. Set the token and save before starting.

This fork has a different repository identifier from Alexbelgium's.
An installation from the original repository is a separate add-on and does not migrate automatically.
Other add-ons inherited by this repository have not been hardened or audited by this change.

## Local installation while the change is under review

1. Download the `harden/browserless-minimal-permissions` branch using GitHub's Code → Download ZIP.
2. Copy only its `browserless_chrome` directory to `/addons/browserless_chrome_restricted` on Home Assistant.
   Use your existing Samba/SSH file access. This is the `addons` share, not the Home Assistant configuration directory.
3. In the Add-on Store, use the three-dot menu → Check for updates.
4. Look under Local add-ons for Browserless Chromium (restricted), then install.
5. Configure the token as below. Keep Protection mode enabled and the host port blank.

If Local add-ons is hidden, enable Advanced mode in your Home Assistant user profile.

## Token and options

Generate a token on your computer:

```sh
python3 -c 'import secrets; print(secrets.token_urlsafe(32))'
```

Paste the generated value into the add-on's TOKEN field.
Do not commit it to GitHub or include it in screenshots.

| Option | Default | Accepted values |
| --- | --- | --- |
| TOKEN | Empty, startup refused | 32–128 URL-safe characters: letters, digits, underscore or hyphen |
| TIMEOUT | 60000 | 1000–300000 milliseconds |
| CONCURRENT | 1 | 1–2 active sessions |
| QUEUED | 2 | 0–5 waiting requests |

`legacy: true` in the manifest is Home Assistant's option-to-environment mechanism.
It avoids a root-owned options-file reader and third-party init scripts.
Only the four named options are accepted.
The launcher forwards an allow-list of environment settings to Browserless and does not log the token.

## Connect Uptime Kuma

1. Start the add-on and check its logs for startup errors.
2. Get its actual internal hostname from Home Assistant's add-on information or your existing Supervisor CLI.
   For example, `ha addons info <full_addon_slug>` on versions exposing the add-on CLI.
   Repository and local installation identifiers differ. Do not copy Alexbelgium's hostname.
3. In Kuma's remote browser settings, add this Playwright endpoint:

```text
ws://ADDON-HOSTNAME:3000/chromium/playwright?token=YOUR_TOKEN
```

Test the remote browser connection in Kuma, then select it for a Real Browser monitor.

Kuma versions differ in the location of remote browser settings.
Its remote browser feature uses Playwright's protocol, so use `/chromium/playwright`.
The root WebSocket endpoint is for CDP/Puppeteer clients.
Playwright client/server minor versions must be compatible.
The selected upstream image includes multiple Playwright versions, but support for your installed Kuma version still needs a real connection test.

Leave the optional `3000/tcp` host port disabled when both services are add-ons on the same host.
The internal endpoint uses plain WebSocket and token authentication.
Do not expose it through your internet-facing reverse proxy or port forwarding.
For a client on another machine, use a trusted encrypted connection and restrict access before publishing a port.

Browserless does not fix a DNS, NAT loopback or TLS problem with the Bitwarden URL.
An HTTP(S) monitor is sufficient if you only need service availability.

## Upgrade from the original packaging

- Back up your existing configuration first.
- Remove old `env_vars` options when upgrading an existing installation of this fork.
- Set a new TOKEN and update Kuma's remote browser URL.
- Custom scripts, external profile folders and arbitrary environment variables are intentionally unsupported.
- The old shared configuration is not deleted or migrated.
- The published host port default is off. Review any previously saved port mapping.
- Recheck Protection mode if an older installation had it disabled.
- Existing browser sessions will disconnect during an update.

## Sandbox compatibility

The GitHub runtime test currently fails here: Chromium cannot obtain a usable sandbox under the runner's default host policy.
That result does not prove the same failure on every Home Assistant host, but it blocks recommending this build for routine use.

The default Home Assistant AppArmor profile, Docker seccomp policy and host kernel must allow Chromium's sandbox.
Some hosts restrict unprivileged user namespaces, so the server may start while browser launches fail.

If Kuma reports a sandbox, namespace or AppArmor error, stop this add-on.
Do not disable Protection mode, AppArmor or the Chromium sandbox and do not add SYS_ADMIN.
Use a separate VM for Browserless if a narrow, verified host-compatible policy is unavailable.
No custom host policy is supplied or claimed to have been tested here.

## Privacy and outbound traffic

The wrapper contains no reporting client or outbound HTTP code.
It excludes alert webhook URLs and inherited Supervisor tokens from Browserless's environment.
The replacement documentation page loads no Google Fonts, CDN scripts or external images.
Browserless usage metrics remain local in the container.

This is not a network egress allow-list.
A monitored page can still load third-party scripts, analytics, fonts and other resources.
DNS resolvers and visited sites see normal connection information.
A holder of the Browserless token can use its browser APIs and should be treated as trusted.
Debug logging is disabled, but exceptional errors may still include URLs in local logs.

Do not enter your password vault's master password into an automated availability check.
Browserless does not need vault credentials to check that the login page renders.

## Validation

Run from the repository root:

```sh
node --test browserless_chrome/tests/entrypoint.test.mjs
python3 browserless_chrome/tests/check_policy.py
```

On a separate Linux Docker test machine:

```sh
sh browserless_chrome/tests/smoke.sh
```

The smoke test uses a disposable token, no published ports and `--network none`.
It tests authentication, a real browser launch, screenshots, the Kuma Playwright endpoint,
file URL blocking, a second start and refusal to start without a token.
It runs in GitHub Actions. See the latest PR check for its result. Docker is unavailable in the local development environment.
Even a passing generic Docker smoke test does not verify Home Assistant's AppArmor/seccomp policy or aarch64.

Updates are manual in this fork. Review the upstream source and base image before changing versions.
The base is pinned to an immutable registry digest as well as a release tag.
The published image and its full dependency tree have not been independently audited.

Original Home Assistant packaging: [alexbelgium/hassio-addons](https://github.com/alexbelgium/hassio-addons).
Browser engine and service: [browserless/browserless](https://github.com/browserless/browserless).
