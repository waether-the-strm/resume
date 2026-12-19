# The self-hosted runner for the e2e job (ADR 0023): the Playwright image, which carries
# Chromium and its system libraries, plus the GitHub Actions runner. No Docker inside, no
# sudo: the job runs as pwuser, and the container is thrown away after one job.
#
# Keep PLAYWRIGHT_VERSION equal to @playwright/test in tests/package.json. When they differ the
# job still works: its "Install Chromium" step downloads the matching browser, which costs time.
ARG PLAYWRIGHT_VERSION=1.65.1
FROM mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble

# The runner release: https://github.com/actions/runner/releases. Runners older than the
# latest release stop receiving jobs after a grace period, so rebuild the image monthly.
# Raise both together; the SHA-256 is listed under the release's assets. This one was taken
# from the download on 19 Dec 2026, over TLS from github.com; compare it with the release page.
ARG RUNNER_VERSION=2.339.0
ARG RUNNER_SHA256=f0838d46be1acab720e7d01fdb60ff7b3b5b6c763c3de9d045aadfcbbb4a1599

USER root
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl git jq tini \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /home/pwuser/runner
RUN curl -fsSL -o runner.tar.gz \
    "https://github.com/actions/runner/releases/download/v${RUNNER_VERSION}/actions-runner-linux-x64-${RUNNER_VERSION}.tar.gz" \
  && echo "${RUNNER_SHA256}  runner.tar.gz" | sha256sum -c - \
  && tar xzf runner.tar.gz \
  && rm runner.tar.gz \
  && ./bin/installdependencies.sh \
  && rm -rf /var/lib/apt/lists/* \
  && chown -R pwuser:pwuser /home/pwuser/runner

USER pwuser
ENV RUNNER_ALLOW_RUNASROOT=0
COPY --chown=pwuser:pwuser entrypoint.sh /home/pwuser/entrypoint.sh
ENTRYPOINT ["/usr/bin/tini", "--", "/home/pwuser/entrypoint.sh"]
