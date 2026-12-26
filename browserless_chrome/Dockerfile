# Build locally on Home Assistant. No third-party wrapper image or helper downloads.
# Exact registry digest resolved by the Docker build in GitHub Actions.
FROM ghcr.io/browserless/chromium:v2.68.0@sha256:73ac8ef8dad161361ca3c4f1087db845670690b593861e7147f0d9b8ab02ceb4

ARG BUILD_ARCH
LABEL io.hass.type="addon" \
      io.hass.version="2.68.0.2" \
      io.hass.arch="${BUILD_ARCH}" \
      org.opencontainers.image.source="https://github.com/inettom/hassio-addons"

WORKDIR /usr/src/app
# Use an existing traversable directory: COPY --chmod can affect new parents.
COPY --chown=root:root --chmod=0444 entrypoint.mjs /usr/local/bin/browserless-ha-entrypoint.mjs
COPY --chown=root:root --chmod=0444 docs.html /usr/src/app/static/docs/index.html
COPY --chown=root:root --chmod=0444 tests/smoke.mjs /usr/src/app/ha-smoke.mjs

# Keep upstream's unprivileged user. No GPU, disks, USB or added capabilities.
# Use the upstream account rather than assume its numeric UID.
# hadolint ignore=DL3066
USER blessuser
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "/usr/local/bin/browserless-ha-entrypoint.mjs"]
