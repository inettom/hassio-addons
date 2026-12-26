"""Check the install manifest and build boundary using the standard library."""

import json
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
config = json.loads((root / "config.json").read_text())
for key in ("devices", "privileged", "map"):
    assert config[key] == [], key
for key in (
    "host_network",
    "host_pid",
    "host_dbus",
    "host_ipc",
    "host_uts",
    "hassio_api",
    "homeassistant_api",
    "auth_api",
    "docker_api",
    "full_access",
    "udev",
    "usb",
    "uart",
    "gpio",
    "video",
    "audio",
    "kernel_modules",
):
    assert config[key] is False, key
assert config["apparmor"] is True
assert config["ports"] == {"3000/tcp": None}
assert config["legacy"] is True
assert config["options"]["TOKEN"] == ""
assert "image" not in config, "Must build this fork's source"
assert not (root / "config.yaml").exists()
assert not (root / "build.json").exists()
assert not (root / "apparmor.txt").exists()
dockerfile = (root / "Dockerfile").read_text()
assert "FROM ghcr.io/browserless/chromium:v2.68.0@sha256:" in dockerfile
assert re.search(r"^FROM .*@sha256:[a-f0-9]{64}$", dockerfile, re.MULTILINE)
assert 'COPY --chown=root:root --chmod=0444 entrypoint.mjs /usr/local/bin/browserless-ha-entrypoint.mjs' in dockerfile
assert 'CMD ["node", "/usr/local/bin/browserless-ha-entrypoint.mjs"]' in dockerfile
assert f'io.hass.version="{config["version"]}"' in dockerfile
assert "USER blessuser" in dockerfile
assert not re.search(
    r"^RUN |latest|USER root|ha_auto|ha_entrypoint|bashio", dockerfile, re.MULTILINE
)
assert not re.search(
    r"<script|<link|<img|https?://", (root / "docs.html").read_text(), re.IGNORECASE
)
print("PASS: manifest permissions, internal-only default and build policy")
