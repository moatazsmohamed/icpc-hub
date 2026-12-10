#!/usr/bin/env bash
set -euo pipefail

vercel_get() {
  curl --fail --silent --show-error --max-time 15 \
    --header "Authorization: Bearer $VERCEL_TOKEN" \
    --get --data-urlencode "teamId=$VERCEL_ORG_ID" \
    "https://api.vercel.com/$1"
}

skip=false
if alias_info=$(vercel_get "v4/aliases/$PRODUCTION_HOST") &&
   deployment_id=$(jq -er --arg host "$PRODUCTION_HOST" --arg project "$VERCEL_PROJECT_ID" '
     select(.alias == $host and .projectId == $project and .redirect == null)
     | .deploymentId | strings | select(test("^dpl_[a-zA-Z0-9]+$"))
   ' <<<"$alias_info") &&
   deployment=$(vercel_get "v13/deployments/$deployment_id") &&
   current_sha=$(jq -er --arg id "$deployment_id" '
     select(.id == $id and .readyState == "READY" and .target == "production")
     | (.meta.icpcHubSourceSha // .meta.githubCommitSha)
     | strings | select(test("^[0-9a-f]{40}$"))
   ' <<<"$deployment"); then
  if [[ "$current_sha" == "$GITHUB_SHA" ]]; then
    skip=true
    echo 'The canonical site already serves this commit.'
  else
    echo 'The canonical site serves a different commit.'
  fi
else
  echo 'Could not confirm the canonical deployment commit; keeping the normal deploy path.'
fi
printf 'skip=%s\n' "$skip" >> "$GITHUB_OUTPUT"
