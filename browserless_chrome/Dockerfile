# Build locally on Home Assistant. No third-party wrapper image or helper downloads.
# Version pin, not a digest pin: see SECURITY_REVIEW.md for the remaining trust boundary.
FROM ghcr.io/browserless/chromium:v2.68.0

ARG BUILD_ARCH
LABEL io.hass.type="addon" \
      io.hass.version="2.68.0.1" \
      io.hass.arch="${BUILD_ARCH}" \
      org.opencontainers.image.source="https://github.com/inettom/hassio-addons"

WORKDIR /usr/src/app
COPY --chown=root:root --chmod=0444 entrypoint.mjs /opt/browserless-ha/entrypoint.mjs
COPY --chown=root:root --chmod=0444 docs.html /usr/src/app/static/docs/index.html
COPY --chown=root:root --chmod=0444 tests/smoke.mjs /usr/src/app/ha-smoke.mjs

# Keep upstream's unprivileged user. No GPU, disks, USB or added capabilities.
USER blessuser
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "/opt/browserless-ha/entrypoint.mjs"]
