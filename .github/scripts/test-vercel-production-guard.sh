#!/usr/bin/env bash
set -euo pipefail

root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
fixture_dir=$(mktemp -d)
trap 'rm -rf "$fixture_dir"' EXIT
export PATH="$fixture_dir:$PATH"
export GITHUB_OUTPUT="$fixture_dir/output"
export VERCEL_TOKEN=fixture VERCEL_ORG_ID=team_fixture VERCEL_PROJECT_ID=prj_fixture
export PRODUCTION_HOST=icpc-hub.vercel.app
export GITHUB_SHA=1111111111111111111111111111111111111111
export OTHER_SHA=2222222222222222222222222222222222222222
cat > "$fixture_dir/curl" <<'MOCK'
#!/usr/bin/env bash
set -eu
case "${!#}" in
  "https://api.vercel.com/v4/aliases/$PRODUCTION_HOST")
    case "$GUARD_CASE" in
      unavailable) exit 22 ;;
      wrong-project) project=prj_other ;;
      *) project=$VERCEL_PROJECT_ID ;;
    esac
    jq -n --arg alias "$PRODUCTION_HOST" --arg project "$project" \
      '{alias:$alias,projectId:$project,deploymentId:"dpl_fixture"}' ;;
  https://api.vercel.com/v13/deployments/dpl_fixture)
    case "$GUARD_CASE" in
      malformed) printf '{broken'; exit 0 ;;
      legacy) jq -n --arg sha "$GITHUB_SHA" '{id:"dpl_fixture",readyState:"READY",target:"production",meta:{githubCommitSha:$sha}}'; exit 0 ;;
      old) sha=$OTHER_SHA; ready=READY ;;
      blocked) sha=$GITHUB_SHA; ready=BLOCKED ;;
      *) sha=$GITHUB_SHA; ready=READY ;;
    esac
    jq -n --arg sha "$sha" --arg other "$OTHER_SHA" --arg ready "$ready" \
      '{id:"dpl_fixture",readyState:$ready,target:"production",meta:{icpcHubSourceSha:$sha,githubCommitSha:$other}}' ;;
  *) printf 'Unexpected endpoint\n' >&2; exit 90 ;;
esac
MOCK
chmod +x "$fixture_dir/curl"
for test_case in match legacy old blocked wrong-project unavailable malformed; do
  case "$test_case" in match|legacy) expected=true ;; *) expected=false ;; esac
  : > "$GITHUB_OUTPUT"
  GUARD_CASE=$test_case bash "$root/vercel-production-guard.sh"
  if [[ "$(cat "$GITHUB_OUTPUT")" != "skip=$expected" ]]; then
    printf 'Guard failed scenario: %s\n' "$test_case" >&2
    exit 1
  fi
done
printf 'All 7 deploy guard scenarios passed.\n'
