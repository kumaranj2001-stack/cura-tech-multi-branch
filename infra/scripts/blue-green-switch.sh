#!/usr/bin/env bash
set -euo pipefail

# Blue-Green Deployment Switch & Instant Rollback Script
# Usage: ./blue-green-switch.sh [blue|green]

TARGET_SLOT="${1:-}"
if [[ "$TARGET_SLOT" != "blue" && "$TARGET_SLOT" != "green" ]]; then
  echo "Usage: $0 <blue|green>"
  exit 1
fi

PREVIOUS_SLOT=$(kubectl get svc curatech-erp-live -o jsonpath='{.spec.selector.slot}')
echo "Current live slot: ${PREVIOUS_SLOT}. Preparing rollout to: ${TARGET_SLOT}"

kubectl rollout status "deployment/curatech-erp-${TARGET_SLOT}" --timeout=120s
kubectl patch svc curatech-erp-live -p "{\"spec\":{\"selector\":{\"app\":\"curatech-erp\",\"slot\":\"${TARGET_SLOT}\"}}}"

echo "Verifying live /api/health after switch..."
if ! kubectl exec "deploy/curatech-erp-${TARGET_SLOT}" -- wget -qO- http://127.0.0.1:3001/api/health >/dev/null 2>&1; then
  echo "CRITICAL: Health verification failed on ${TARGET_SLOT}. Rolling back immediately to ${PREVIOUS_SLOT}!"
  kubectl patch svc curatech-erp-live -p "{\"spec\":{\"selector\":{\"app\":\"curatech-erp\",\"slot\":\"${PREVIOUS_SLOT}\"}}}"
  exit 1
fi

echo "SUCCESS: Live traffic switched to ${TARGET_SLOT}."
