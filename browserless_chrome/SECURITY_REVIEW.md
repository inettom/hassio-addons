# Browserless source and permission review

Reviewed on 26 December 2026.

This is a scoped source review and packaging change, not a penetration test, binary audit
or certification that the service cannot leak information.

## Reviewed versions and files

- Original fork base: `f1a81ba08294d29a5e4c6590ed8ac77768919215`.
- Browserless release `v2.68.0`: `44f978b072ff732c1b69d72a055ac0c8265d61c8`.
- Original add-on config.yaml, Dockerfile, build.json, apparmor.txt and README.
- Shared helpers: ha_autoapps.sh, ha_automodules.sh, ha_entrypoint.sh,
  00-banner.sh, 00-global_var.sh and 01-config_yaml.sh.
- Browserless config, metrics, webhooks, logger, monitoring, browser manager,
  CDP and Playwright launch code, sandbox policy, server, token, router,
  limiter, HTTP helpers, utility helpers, startup and documentation HTML.
- Home Assistant Supervisor's option-to-environment implementation.
- Uptime Kuma's Real Browser monitor implementation and its Playwright connection path.

Source references:

- [Original add-on](https://github.com/inettom/hassio-addons/tree/f1a81ba08294d29a5e4c6590ed8ac77768919215/browserless_chrome)
- [Browserless release source](https://github.com/browserless/browserless/tree/44f978b072ff732c1b69d72a055ac0c8265d61c8)
- [Supervisor app environment](https://github.com/home-assistant/supervisor/blob/main/supervisor/docker/app.py)
- [Supervisor app manifest reference](https://contributors.home-assistant.io/apps/reference/configuration/)

## Findings and changes

| Finding | Original behaviour | Restricted packaging |
| --- | --- | --- |
| Raw disk and device access | Many disks, partitions, graphics, serial and FUSE mappings | All removed |
| Broad AppArmor profile | General file and mount permissions, broad device paths | Removed custom profile, use Docker's default AppArmor profile |
| Shared configuration | Own public config folder mapped read/write | No shared host folder mappings |
| Container user | Wrapper changes upstream user to root | Explicit upstream blessuser |
| API authentication | No token in default options | Strong-format token checked before startup, STRICT_TOKEN_USE enabled for APIs; static docs public |
| Host port | 3000 published by default | Unpublished by default, internal container endpoint remains available |
| Build provenance | Other maintainer's image, latest upstream base, helpers downloaded from master | Build this fork, fixed upstream release and registry digest, no helper downloads |
| Startup customisation | Custom scripts and arbitrary env_vars | Removed |
| Documentation resources | Google Fonts stylesheet and jsDelivr Redoc script | Replace with local static HTML and restrictive CSP |
| Logs | Upstream debug namespace enabled by default | DEBUG=-* to suppress debug namespaces; do not print the token or configured options |
| Chromium sandbox | Upstream defaults it off | Required, including upstream's filtering of sandbox-disabling launch flags |
| Updater | Automatic upstream tracking file | Removed for this fork's manually reviewed version pin |

These findings do not establish that the original maintainer collected secrets or acted maliciously.
Several permissions appear inherited from generic packaging rather than required by Browserless.

## Reporting and data destinations

No vendor reporting destination was found in the reviewed Browserless metrics, monitoring,
logging or startup paths. Metrics are aggregate in-memory counters and a local JSON file.
The reviewed WebHooks implementation performs outbound GET requests only for configured alert URLs.
This wrapper does not forward those variables or an Enterprise licence key.

The original documentation HTML loads a Google Fonts stylesheet and a CDN-hosted JavaScript bundle.
Those are real external requests from the person viewing the docs. The replacement page does not load them.
The original build downloads helper scripts from GitHub. Those are build dependencies,
not evidence that vault content is reported.

Browserless's own browser-to-server control traffic includes local loopback connections.
Pages visited for monitoring can load resources from any reachable site.
That traffic can disclose the server's IP address, requested URLs, page data and any credentials
you deliberately give to the browser. The wrapper does not implement a domain/IP allow-list.

No packet capture was performed. Chromium's native networking, every dependency and the
published image layers were not comprehensively audited.
The base is pinned to `sha256:73ac8ef8dad161361ca3c4f1087db845670690b593861e7147f0d9b8ab02ceb4`, resolved independently by both initial GitHub Actions Docker builds for v2.68.0.
A digest fixes the image bytes; it does not establish that the image is free of vulnerabilities.

## Isolation limits

- Home Assistant add-ons share a host kernel and an internal network.
- Removing filesystem mappings does not prevent network access to other add-ons or LAN services.
- UniFi VLAN rules cannot separate processes that communicate entirely on the same Home Assistant host.
- A token authenticates a powerful browser API, not a restricted monitoring-only role.
- The token exists in Supervisor-managed configuration/backups and the container environment.
  Keep those private. The wrapper does not print it, but a full local error/log audit was not performed.
- Session profiles, downloads and metrics can exist in the container writable layer under /tmp.
  /tmp is not claimed to be RAM-only. Container recreation clears that layer, an ordinary process restart may not.
- Reducing concurrency is not a hard CPU or memory quota.
- The Chromium sandbox may be incompatible with the stock host policy.
  Browser launches must be tested without disabling protections.
- Keeping Bitwarden/Vaultwarden in another VM remains stronger isolation than this add-on.

## Validation status

Runtime result: blocked. The amd64 image starts its API, correctly denies missing/incorrect tokens,
then returns HTTP 500 when a browser is requested. The container log identifies the cause:
`No usable sandbox!` from Chromium under the stock Ubuntu 24.04 GitHub Docker runner.
No extra privileges or sandbox bypass have been added to make the test pass.
This does not establish whether the same failure occurs on the user's Home Assistant host.

The runtime logs also showed that an empty DEBUG value did not suppress upstream logging.
The launcher now uses the explicit non-empty deny pattern `-*`.
The unit test checks that inherited DEBUG values cannot override it.
The final deny-pattern behaviour still needs a container log check.

Evidence: [runtime test](https://github.com/inettom/hassio-addons/actions/runs/51924798555).

The amd64 Docker image built successfully in GitHub Actions.
The first smoke test exposed an incorrect expectation that static documentation required authentication.
Upstream explicitly exempts static files. The test now checks API authentication and verifies the local static page separately.

Passed locally:

- Node tests reject invalid tokens and unbounded/malformed options.
- Node tests verify inherited tokens, webhook URLs, proxy settings and Node injection variables are dropped.
- Node tests verify security settings cannot be overridden through forwarded options.
- Policy checks verify empty device/capability/folder lists, disabled administrative APIs,
  no default LAN port and no third-party wrapper image or helper download commands.
- JavaScript syntax and shell syntax checks.

Not performed:

- A successful Chromium launch under the final image and Home Assistant policy (the generic runner launch failed).
- Home Assistant Supervisor install and aarch64 runtime.
- Chromium sandbox operation under Home Assistant's actual AppArmor and seccomp policies.
- Connection from the user's installed Uptime Kuma version.
- Network capture or a whole-dependency audit.
- Independent Codex CLI review, since that CLI is unavailable in this environment.

A disposable offline Docker smoke test is included. It must pass, followed by a real
Home Assistant/Kuma connection test, before treating this version as suitable for routine use.
