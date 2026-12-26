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

## Sandbox diagnosis and validation

The original generic Docker test failed with Chromium's "No usable sandbox!".
That harness used Docker's default seccomp profile, which blocks namespace syscalls Chromium needs.
It did not match Home Assistant's baseline.

Home Assistant Supervisor 2026.12.4, matching the connected installation, returns
`["seccomp=unconfined"]` in DockerInterface.security_opt.
The corrected harness mirrors that existing policy and keeps Docker's default AppArmor profile enforced.
The add-on does not modify host configuration or request additional privileges.

Source: [Supervisor 2026.12.4 runtime policy](https://github.com/home-assistant/supervisor/blob/2026.12.4/supervisor/docker/interface.py#L203).

Passed on native AMD64 and ARM64 GitHub runners:
- Local launcher tests and permission policy checks.
- Docker build from the pinned base digest.
- API rejects missing and wrong tokens; static local documentation remains available.
- Real CDP and Playwright browser sessions, page content and screenshots.
- Renderer `Seccomp: 2`, `NoNewPrivs: 1` and zero effective capabilities,
  while the outer test container has `Seccomp: 0`.
- File-URL blocking, a second container start and refusal to start without a token.

Evidence: [two-architecture smoke test](https://github.com/inettom/hassio-addons/actions/runs/51925677996).

The final harness also checks AppArmor enforcement and logs for the disposable token and unwanted debug output.
See the latest PR check for the final revision's result.

The upstream DEBUG empty-string fallback had enabled logs.
The launcher now uses the explicit non-empty deny pattern `-*`.

Not performed:
- Installation into the user's actual Home Assistant Supervisor.
- Connection from the user's installed Uptime Kuma version.
- Network capture or a whole-dependency/binary audit.
- Independent Codex CLI review, since that CLI is unavailable locally.

The connected Home Assistant reports OS 18.4, Supervisor 2026.12.4 and aarch64.
That informed native ARM64 testing; it is not evidence that the add-on was installed there.
No Home Assistant changes were made.

The default Home Assistant API-server process has no outer Docker seccomp filter under Supervisor's policy.
Chromium's renderer sandbox supplies its own filter; these are different security layers.
Keep this distinction when assessing isolation beside a password manager.
