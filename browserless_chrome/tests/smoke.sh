#!/bin/sh
# A disposable, offline smoke test. Never use your real Browserless token here.
set -eu
cd "$(dirname "$0")/.."
case "$(uname -m)" in
    x86_64) build_arch=amd64 ;;
    aarch64|arm64) build_arch=aarch64 ;;
    *) echo 'Unsupported smoke-test architecture' >&2; exit 1 ;;
esac
case "${BUILDX_DRIVER:-docker}" in
    docker) builder=default ;;
    docker-container)
        builder=browserless-smoke-builder
        docker buildx create --name "$builder" --driver docker-container
        ;;
    *) echo 'Unsupported build driver' >&2; exit 1 ;;
esac
docker buildx build --builder "$builder" --load --build-arg BUILD_ARCH="$build_arch" -t browserless-ha-restricted-test .
# Validate the actual image as its runtime user before trying the service.
docker run --rm --network none --entrypoint node browserless-ha-restricted-test -e '
const fs = require("node:fs");
const assert = require("node:assert/strict");
assert.notEqual(process.getuid(), 0);
for (const path of ["/", "/usr", "/usr/local", "/usr/local/bin"]) {
    fs.accessSync(path, fs.constants.X_OK);
    const stat = fs.statSync(path);
    assert.equal(stat.uid, 0, path);
    assert.equal(stat.mode & 0o022, 0, path);
}
const path = "/usr/local/bin/browserless-ha-entrypoint.mjs";
fs.accessSync(path, fs.constants.R_OK);
const stat = fs.statSync(path);
assert.equal(stat.uid, 0);
assert.equal(stat.mode & 0o777, 0o444);
assert.ok(fs.readFileSync(path).length > 0);
console.log("PASS: launcher readable by runtime user; root-owned parents traversable");
'
test_token="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
# Match Supervisor 2026.12.4 DockerInterface.security_opt, not generic Docker defaults.
# Production host policy is unchanged. AppArmor stays docker-default.
container="$(docker run -d --network none --memory 1g --pids-limit 512 \
    --security-opt seccomp=unconfined \
    -e TOKEN="$test_token" browserless-ha-restricted-test)"
cleanup() {
    result=$?
    if [ "$result" -ne 0 ]; then docker logs "$container" || true; fi
    docker rm -f "$container" >/dev/null 2>&1 || true
    exit "$result"
}
trap cleanup EXIT
attempt=0
until docker exec "$container" node -e \
    "fetch('http://127.0.0.1:3000/json/version').then(()=>process.exit(0)).catch(()=>process.exit(1))" \
    >/dev/null 2>&1; do
    attempt=$((attempt + 1))
    if [ "$attempt" -ge 60 ]; then
        docker logs "$container"
        echo 'Browserless did not start.' >&2
        exit 1
    fi
    sleep 1
done
docker exec "$container" node ha-smoke.mjs
docker restart "$container" >/dev/null
attempt=0
until docker exec "$container" node -e \
    "fetch('http://127.0.0.1:3000/json/version').then(()=>process.exit(0)).catch(()=>process.exit(1))" \
    >/dev/null 2>&1; do
    attempt=$((attempt + 1))
    if [ "$attempt" -ge 60 ]; then
        docker logs "$container"
        echo 'Browserless did not restart.' >&2
        exit 1
    fi
    sleep 1
done
docker exec "$container" node ha-smoke.mjs
# Authentication attempts and browser requests must not expose the test token or debug traces.
logs="$(docker logs "$container" 2>&1)"
if printf '%s' "$logs" | grep -Fq "$test_token"; then
    echo 'Token appeared in container logs.' >&2
    exit 1
fi
if printf '%s' "$logs" | grep -Eq 'browserless[.]io:.*:(trace|debug)'; then
    echo 'Unexpected debug logging.' >&2
    exit 1
fi
echo 'PASS: token absent from logs and debug namespaces suppressed'
# Also prove an unconfigured container exits instead of exposing an unauthenticated API.
if docker run --rm --network none browserless-ha-restricted-test; then
    echo 'An empty token unexpectedly started Browserless.' >&2
    exit 1
fi
echo 'PASS: offline smoke test, second start and unconfigured startup rejection'
