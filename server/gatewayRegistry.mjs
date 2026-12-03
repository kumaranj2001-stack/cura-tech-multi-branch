/**
 * API Gateway & Service Discovery Registry
 * Manages logical service endpoints, deployment slot metadata (blue/green),
 * round-robin instance selection, and gateway routing policies.
 */

const SERVICES = {
  "inventory-service": {
    routes: ["/api/inventory/*", "/api/medicines*"],
    instances: ["curatech-api-blue:3001", "curatech-api-green:3001"],
    rateTier: "read/write",
    cacheEnabled: true,
    status: "healthy",
  },
  "billing-payment-service": {
    routes: ["/api/billing/*", "/api/payments/*"],
    instances: ["curatech-api-blue:3001", "curatech-api-green:3001"],
    rateTier: "payment",
    cacheEnabled: false,
    status: "healthy",
  },
  "grn-parser-service": {
    routes: ["/api/parse-invoice", "/api/ai/*", "/api/approved-grns*"],
    instances: ["curatech-api-blue:3001", "curatech-api-green:3001"],
    rateTier: "write",
    cacheEnabled: false,
    status: "healthy",
  },
  "support-gst-service": {
    routes: ["/api/support/*", "/api/gst/*"],
    instances: ["curatech-api-blue:3001", "curatech-api-green:3001"],
    rateTier: "read",
    cacheEnabled: true,
    status: "healthy",
  },
  "backup-monitoring-service": {
    routes: ["/api/system/*", "/api/monitoring/*", "/api/gateway/*"],
    instances: ["curatech-api-blue:3001", "curatech-api-green:3001"],
    rateTier: "system",
    cacheEnabled: false,
    status: "healthy",
  },
};

const rrCounters = new Map();

export function resolveServiceForPath(pathname = "") {
  if (pathname.startsWith("/api/inventory") || pathname.startsWith("/api/medicines")) return "inventory-service";
  if (pathname.startsWith("/api/billing") || pathname.startsWith("/api/payments")) return "billing-payment-service";
  if (pathname.startsWith("/api/parse-invoice") || pathname.startsWith("/api/ai") || pathname.startsWith("/api/approved-grns")) return "grn-parser-service";
  if (pathname.startsWith("/api/support") || pathname.startsWith("/api/gst")) return "support-gst-service";
  if (pathname.startsWith("/api/system") || pathname.startsWith("/api/monitoring") || pathname.startsWith("/api/gateway")) return "backup-monitoring-service";
  return "core-gateway";
}

export function selectUpstreamInstance(serviceName) {
  const svc = SERVICES[serviceName];
  if (!svc || !svc.instances.length) return "curatech-local-primary";
  const count = rrCounters.get(serviceName) || 0;
  const picked = svc.instances[count % svc.instances.length];
  rrCounters.set(serviceName, count + 1);
  return picked;
}

export function getGatewaySnapshot() {
  return {
    activeSlot: process.env.DEPLOYMENT_SLOT || "blue",
    gatewayVersion: "1.0.0",
    services: Object.entries(SERVICES).map(([name, cfg]) => ({
      name,
      routes: cfg.routes,
      instances: cfg.instances.length,
      rateTier: cfg.rateTier,
      cacheEnabled: cfg.cacheEnabled,
      status: cfg.status,
    })),
  };
}
