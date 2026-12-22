#!/bin/bash
# Serialized static build + local preview at http://localhost:8765/finverse-ai/
exec 9>/tmp/fvbuild.lock; flock 9
cd /workspace/work/finverse-ai/frontend
rm -rf out .next
NEXT_PUBLIC_ACCOUNTS_URL=https://finverse-60091755909.catalystserverless.in/server/finverse_accounts/ NEXT_PUBLIC_ANALYST_URL=https://finverse-60091755909.catalystserverless.in/server/finverse_analyst/ STATIC_EXPORT=1 NEXT_PUBLIC_DEMO_ONLY=1 NEXT_PUBLIC_BASE_PATH=/finverse-ai npx next build 2>&1 | grep -iE "error|warn|failed|✓ Generating|Type error" 
rc=${PIPESTATUS[0]}
rm -rf /tmp/fvroot/finverse-ai && mkdir -p /tmp/fvroot && cp -r out /tmp/fvroot/finverse-ai
true
exit $rc
