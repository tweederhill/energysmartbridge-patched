# Source files come from the upstream repo, fetched on the build machine (not the Pi).
FROM --platform=$BUILDPLATFORM alpine/git AS src
RUN git clone --depth 1 https://github.com/starsoccer/energysmartbridge.git /src

FROM ghcr.io/starsoccer/energysmartbridge/aarch64:1.0.13
COPY --from=src /src/energysmartbridge/src /bridge/src
COPY --from=src /src/energysmartbridge/package.json /bridge/package.json
COPY index.js /bridge/index.js
COPY run.sh /run-patched.sh
CMD [ "sh", "/run-patched.sh" ]
