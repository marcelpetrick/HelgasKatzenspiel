#!/usr/bin/env bash
# SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
# SPDX-License-Identifier: GPL-3.0-or-later
#
# fetch-mutation-summary.sh — get the score of the newest completed Mutation run on main.
#
# Usage: GITHUB_REPOSITORY=<owner/name> scripts/fetch-mutation-summary.sh
#
# Puts it into reports/mutation-summary.json for scripts/coverage-badges.mjs. When the newest completed run
# ended without a score, there is no file afterwards, and never one from an older run. Fails when GitHub
# cannot be asked, so that a failed download does not pass for "no score".

set -euo pipefail
cd "$(dirname "$0")/.."

rm -f reports/mutation-summary.json
run="$(gh run list --repo "${GITHUB_REPOSITORY:?}" --workflow mutation.yml --branch main --status completed --limit 1 \
  --json databaseId --jq '.[].databaseId')"
summary=""
if [[ -n "$run" ]]; then
  summary="$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$run/artifacts?name=mutation-summary" \
    --jq '.artifacts[] | select(.expired | not) | .name')"
fi
if [[ -z "$summary" ]]; then
  echo "::warning title=Mutation score unknown::The newest completed Mutation run on main (${run:-there is none}) has no score."
  exit 0
fi
gh run download "$run" --repo "$GITHUB_REPOSITORY" --name mutation-summary --dir reports
echo "Mutation score from run $run."
