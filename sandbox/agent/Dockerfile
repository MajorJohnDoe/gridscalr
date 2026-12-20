# Reproducible sandbox image for one GridScalr agent phase.
# Build from a context containing the pinned host binaries, for example:
#   mkdir -p /tmp/gridscalr-sandbox-context
#   cp "$(command -v opencode)" /tmp/gridscalr-sandbox-context/opencode
#   cp "$(command -v gh)" /tmp/gridscalr-sandbox-context/gh
#   docker build -f sandbox/agent/Dockerfile \
#     --build-arg OPENCODE_SHA256="$(sha256sum /tmp/gridscalr-sandbox-context/opencode | cut -d' ' -f1)" \
#     --build-arg GH_SHA256="$(sha256sum /tmp/gridscalr-sandbox-context/gh | cut -d' ' -f1)" \
#     -t gridscalr-agent-sandbox:opencode-2.1.4 /tmp/gridscalr-sandbox-context
# The image contains no host credentials; the launcher never mounts home,
# SSH, gh configuration or the Docker socket. See docs/agent-security.md.
FROM node:24.11.0-bookworm-slim
ARG OPENCODE_SHA256
ARG GH_SHA256
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates git ripgrep \
    && rm -rf /var/lib/apt/lists/*
COPY opencode /usr/local/bin/opencode
COPY gh /usr/local/bin/gh
RUN test -n "$OPENCODE_SHA256" && echo "$OPENCODE_SHA256  /usr/local/bin/opencode" | sha256sum -c - \
    && test -n "$GH_SHA256" && echo "$GH_SHA256  /usr/local/bin/gh" | sha256sum -c - \
    && chmod 0755 /usr/local/bin/opencode /usr/local/bin/gh \
    && useradd --create-home --uid 1000 agent
ENV HOME=/home/agent XDG_CONFIG_HOME=/home/agent/.config XDG_CACHE_HOME=/home/agent/.cache
USER 1000:1000
WORKDIR /worktree
CMD ["opencode"]
