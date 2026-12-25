#!/usr/bin/env bash
# SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
# SPDX-License-Identifier: GPL-3.0-or-later
#
# check-newest.sh — is the commit of this workflow run still the newest one on main?
#
# Usage: GITHUB_SHA=<commit> scripts/check-newest.sh
#
# A slow or repeated run must not publish its older site over a newer one. Writes newest=true or
# newest=false to $GITHUB_OUTPUT and says why nothing is published. Fails when main cannot be read, so
# that nothing is published by mistake.

set -euo pipefail
cd "$(dirname "$0")/.."

head="$(git ls-remote --exit-code origin refs/heads/main | cut -f1)"
if [[ "$head" == "${GITHUB_SHA:?}" ]]; then
  newest=true
  echo "$GITHUB_SHA is the newest commit on main."
else
  newest=false
  echo "::notice title=Nothing published::$GITHUB_SHA is no longer the newest commit on main. The run for $head publishes the site."
fi
echo "newest=$newest" >>"${GITHUB_OUTPUT:-/dev/null}"
