#!/usr/bin/env bash
# SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
# SPDX-License-Identifier: GPL-3.0-or-later
#
# check-mutation-run.sh — did the mutation tests of a commit pass? The release workflow asks this first.
#
# Usage: GITHUB_REPOSITORY=<owner/name> scripts/check-mutation-run.sh <commit>
#
# Looks at the newest run of mutation.yml for exactly this commit. Exit code 0 means it is green.

set -euo pipefail

commit="${1:?Usage: check-mutation-run.sh <commit>}"
run="$(gh run list --repo "${GITHUB_REPOSITORY:?}" --workflow mutation.yml --commit "$commit" --limit 1 \
  --json status,conclusion,url --jq '.[] | "\(.status) \(.conclusion) \(.url)"')"

if [[ -z "$run" ]]; then
  echo "::error title=No mutation tests::There is no Mutation run for commit $commit. Start one for this commit, wait until it is green, then run this job again."
  exit 1
fi
status="${run%% *}"
url="${run##* }"
conclusion="${run#* }"
conclusion="${conclusion% *}"
if [[ "$status" != completed ]]; then
  echo "::error title=Mutation tests still running::The Mutation run for commit $commit is not finished ($status): $url Wait until it is green, then run this job again."
  exit 1
fi
if [[ "$conclusion" != success ]]; then
  echo "::error title=Mutation tests not passed::The Mutation run for commit $commit ended with \"$conclusion\": $url"
  exit 1
fi
echo "The Mutation run for commit $commit is green: $url"
