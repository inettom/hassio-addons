#!/bin/sh
# A disposable, offline smoke test. Never use your real Browserless token here.
set -eu
cd "$(dirname "$0")/.."
docker build --build-arg BUILD_ARCH=amd64 -t browserless-ha-restricted-test .
test_token="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
container="$(docker run -d --network none --memory 1g --pids-limit 512 \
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
# Also prove an unconfigured container exits instead of exposing an unauthenticated API.
if docker run --rm --network none browserless-ha-restricted-test; then
    echo 'An empty token unexpectedly started Browserless.' >&2
    exit 1
fi
echo 'PASS: offline smoke test, second start and unconfigured startup rejection'
