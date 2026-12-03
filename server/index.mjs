import http from "node:http";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { parseInvoiceDocument } from "./intelligentParser.mjs";
import { calculateBillingTotals } from "./billingCalculator.mjs";
import { filterMedicines } from "./inventoryFilter.mjs";
import { validateMedicinePayload, createMedicine, createMedicineBatch, updateMedicine, deleteMedicine, updateMedicineMinStock, isAuthorizedForMinStock, searchMedicines, getInMemoryMedicines, clearInMemoryMedicines } from "./medicineHandler.mjs";
import { listApprovedGrns, updateApprovedGrn, deleteApprovedGrn, isDeveloperRole } from "./approvedGrnHandler.mjs";
import { listDoctors, createDoctor, updateDoctor, deleteDoctor } from "./doctorHandler.mjs";
import { listUsers, createUser, updateUser, deleteUser, validateUserPayload, sanitizeUserOutput } from "./userHandler.mjs";
import { createBranch, updateBranch, deleteBranch, isBranchCreatorRole } from "./branchHandler.mjs";
import {
  WHATSAPP_SUPPORT_NUMBER,
  WHATSAPP_SUPPORT_DIGITS,
  SUPPORT_KNOWLEDGE_BASE,
  queryKnowledgeBase,
  getDesktopReleases,
  buildDesktopLauncherFile,
  computeGstFilingSummary,
} from "./supportHandler.mjs";
import {
  resolveServiceForPath,
  selectUpstreamInstance,
  getGatewaySnapshot,
} from "./gatewayRegistry.mjs";
import { db, COLLECTIONS, firebaseConfig } from "./firebase.mjs";
import { collection, doc, getDoc, getDocs, setDoc, deleteDoc, writeBatch } from "firebase/firestore";
import {
  getOrCreateTraceId,
  maskIp,
  enforceRateLimit,
  rateLimiter,
  responseCache,
  idempotencyManager,
  openRouterCircuitBreaker,
  firestoreCircuitBreaker,
  paymentGatewayCircuitBreaker,
  observability,
  sanitizeInput,
  retryWithBackoff,
  sendCompressedJson,
  RATE_LIMIT_TIERS,
  hashPassword,
  verifyPassword,
  isValidDocumentId,
  createSessionToken,
  verifySessionToken,
  getCallerAuth,
  requireAuth,
  assertRecordOwnership,
  formatSafeError,
  getSafeCorsOrigin,
  escapeHtml,
  inspectFileMagicBytes,
  passwordResetManager,
  verifyStripeWebhookSignature,
  verifyCaptchaToken,
} from "./securityMiddleware.mjs";
import {
  initiateOAuthFlow,
  verifyOAuthCallback,
  validatePostLoginRedirect,
} from "./oauthSecurity.mjs";
import { config } from "./config.mjs";

const PORT = process.env.PORT || 3001;

function setCorsHeaders(res, traceId = null, req = null) {
  const origin = req ? getSafeCorsOrigin(req) : "*";
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS, PATCH");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-Requested-With, x-user-role, x-branch-id, Idempotency-Key, X-Idempotency-Key, X-Request-Id, x-session-token, x-dev-key"
  );
  res.setHeader(
    "Access-Control-Expose-Headers",
    "X-Request-Id, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, Content-Encoding, X-Cache-Lookup"
  );
  res.setHeader("Vary", "Origin");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  res.setHeader("Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'; object-src 'none';");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  if (traceId) {
    res.setHeader("X-Request-Id", traceId);
  }
}

function sendJson(res, statusCode, data, req = null) {
  const effectiveReq = req || res.req || null;
  const traceId = res.getHeader("X-Request-Id") || (effectiveReq ? getOrCreateTraceId(effectiveReq) : null);
  setCorsHeaders(res, traceId, effectiveReq);

  // Automatic Idempotency Key caching for successful mutating operations
  if (effectiveReq && statusCode >= 200 && statusCode < 400 && (effectiveReq.method === "POST" || effectiveReq.method === "PUT")) {
    const idempKey = effectiveReq.headers["idempotency-key"] || effectiveReq.headers["x-idempotency-key"];
    if (idempKey) {
      idempotencyManager.set(idempKey, statusCode, data);
    }
  }

  if (effectiveReq) {
    return sendCompressedJson(effectiveReq, res, statusCode, data, {
      "X-Request-Id": traceId || "",
    });
  }

  res.writeHead(statusCode, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
}

function sendError(res, statusCode, err, req = null) {
  const effectiveReq = req || res.req || null;
  const traceId = res.getHeader("X-Request-Id") || (effectiveReq ? getOrCreateTraceId(effectiveReq) : crypto.randomUUID());
  if (statusCode >= 500) {
    console.error(`[Internal Error trace:${traceId.slice(0, 8)}]`, err);
  }
  const safePayload = formatSafeError(err, traceId);
  return sendJson(res, statusCode, safePayload, effectiveReq);
}

let currentStaffPlan = 5;
let customStaffPlanLimits = { superadmin: 1, admin: 2, staff: 5 };

// In-memory MFA challenge cache (challengeId -> { userId, code, expiresAt })
const mfaChallenges = new Map();

// Immutable server-side audit logger for administrative & security events
async function recordServerAudit(caller, action, details = "") {
  const entry = {
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    user: caller?.username || "system",
    actorId: caller?.uid || "system",
    role: caller?.role || "system",
    branchId: caller?.branchId || undefined,
    action: String(action || "ADMIN_EVENT"),
    details: String(details || "").slice(0, 500),
    timestamp: new Date().toISOString(),
  };
  try {
    const clean = Object.fromEntries(Object.entries(entry).filter(([, v]) => v !== undefined));
    await setDoc(doc(db, COLLECTIONS.audit, entry.id), clean);
  } catch (err) {
    console.warn("[Server Audit Warning]", err.message);
  }
}

const PUBLIC_UNAUTHENTICATED_ROUTES = new Set([
  "/",
  "/api/health",
  "/api/metrics",
  "/api/auth/verify",
  "/api/auth/login",
  "/api/auth/mfa/challenge",
  "/api/auth/mfa/verify",
  "/api/auth/password-reset/request",
  "/api/auth/password-reset/confirm",
  "/api/auth/oauth/login",
  "/api/auth/oauth/callback",
  "/api/auth/validate-redirect",
  "/api/webhooks/stripe",
  "/api/support/kb",
  "/api/support/desktop-releases",
  "/api/support/desktop-launcher",
]);

const server = http.createServer(async (req, res) => {
  res.req = req;
  const traceId = getOrCreateTraceId(req);
  res.setHeader("X-Request-Id", traceId);
  res.removeHeader("X-Powered-By");
  setCorsHeaders(res, traceId);

  const startTime = Date.now();
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  // HTTPS enforcement behind reverse proxy / production ingress (exempt local health checks)
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "").toLowerCase();
  if (config.forceHttps && forwardedProto === "http" && url.pathname !== "/api/health") {
    const targetHost = req.headers.host || new URL(config.publicDomain).host;
    res.writeHead(301, {
      Location: `https://${targetHost}${url.pathname}${url.search}`,
      "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
    });
    res.end();
    return;
  }

  // API Gateway Service Discovery routing metadata
  const targetService = resolveServiceForPath(url.pathname);
  const selectedUpstream = selectUpstreamInstance(targetService);
  res.setHeader("X-Gateway-Service", targetService);

  // Structured request logging + observability ring buffer with IP redaction
  const rawIp = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket?.remoteAddress || "";
  const clientHash = maskIp(rawIp);
  res.on("finish", () => {
    const duration = Date.now() - startTime;
    observability.recordRequest({
      traceId,
      method: req.method,
      path: url.pathname,
      statusCode: res.statusCode,
      durationMs: duration,
      clientHash,
    });
    if (url.pathname !== "/api/health" || duration > 100) {
      console.log(
        JSON.stringify({
          ts: new Date().toISOString(),
          traceId: traceId.slice(0, 8),
          service: targetService,
          upstream: selectedUpstream,
          status: res.statusCode,
          method: req.method,
          path: url.pathname,
          durationMs: duration,
          client: clientHash,
        })
      );
    }
  });

  // Preflight
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  // Differential Rate Limiting across endpoint boundaries (IP + User Subject)
  let rateCategory = "read";
  if (url.pathname.startsWith("/api/auth")) {
    rateCategory = "auth";
  } else if (url.pathname.startsWith("/api/payments")) {
    rateCategory = "payment";
  } else if (url.pathname === "/api/system/purge" || url.pathname === "/api/data/purge" || url.pathname === "/api/audit/clear" || url.pathname.startsWith("/api/system/backup")) {
    rateCategory = "system";
  } else if (req.method === "POST" || req.method === "PUT" || req.method === "DELETE" || req.method === "PATCH") {
    rateCategory = "write";
  } else {
    rateCategory = "read";
  }

  const callerAuth = getCallerAuth(req);
  const userSubject = callerAuth?.uid || null;

  // Exempt health checks so load balancers & monitoring probes are never throttled
  if (url.pathname !== "/api/health" && url.pathname !== "/") {
    if (!enforceRateLimit(req, res, rateCategory, userSubject)) {
      return;
    }
  }

  // Global Zero-Trust Authentication Gate: verify token on every non-public API route
  if (url.pathname.startsWith("/api/") && !PUBLIC_UNAUTHENTICATED_ROUTES.has(url.pathname)) {
    try {
      requireAuth(req);
    } catch (authErr) {
      return sendJson(res, authErr.statusCode || 401, {
        success: false,
        error: authErr.message,
      }, req);
    }
  }

  // Idempotent execution: if Idempotency-Key is provided on mutating request, return cached response
  const idempotencyKey = req.headers["idempotency-key"] || req.headers["x-idempotency-key"];
  if (idempotencyKey && (req.method === "POST" || req.method === "PUT")) {
    const cached = idempotencyManager.get(idempotencyKey);
    if (cached) {
      res.setHeader("X-Cache-Lookup", "HIT-IDEMPOTENT");
      return sendJson(res, cached.statusCode, cached.data, req);
    }
  }

  // Health check with active CPU, memory, uptime, database monitoring, and security observability
  if (req.method === "GET" && (url.pathname === "/api/health" || url.pathname === "/")) {
    const mem = process.memoryUsage();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const cpuUsage = process.cpuUsage();
    return sendJson(res, 200, {
      status: "ok",
      service: "CuraTech Pharma GRN Document Parsing Backend",
      version: "1.0.0",
      traceId,
      process: {
        pid: process.pid,
        uptimeSeconds: Math.round(process.uptime()),
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch,
      },
      system: {
        cpuCores: os.cpus().length,
        loadAvg: os.loadavg(),
        totalMemoryMB: Math.round(totalMem / (1024 * 1024)),
        freeMemoryMB: Math.round(freeMem / (1024 * 1024)),
        freeMemoryPercent: Math.round((freeMem / totalMem) * 100),
      },
      memory: {
        rssMB: Math.round((mem.rss / (1024 * 1024)) * 100) / 100,
        heapTotalMB: Math.round((mem.heapTotal / (1024 * 1024)) * 100) / 100,
        heapUsedMB: Math.round((mem.heapUsed / (1024 * 1024)) * 100) / 100,
        externalMB: Math.round((mem.external / (1024 * 1024)) * 100) / 100,
      },
      cpu: {
        userMicroseconds: cpuUsage.user,
        systemMicroseconds: cpuUsage.system,
      },
      security: {
        rateLimiter: {
          activeBuckets: rateLimiter.buckets.size,
          tiers: RATE_LIMIT_TIERS,
        },
        idempotency: {
          cachedEntries: idempotencyManager.cache.size,
          ttlMs: idempotencyManager.ttlMs,
        },
        circuitBreakers: {
          openRouter: openRouterCircuitBreaker.getStatus(),
          firestore: firestoreCircuitBreaker.getStatus(),
          paymentGateway: paymentGatewayCircuitBreaker.getStatus(),
        },
        cache: responseCache.getStats(),
      },
      observability: observability.getSummary(),
      environment: config.env,
      stagingIsolated: config.isStaging,
      firebase: {
        projectId: firebaseConfig.projectId,
        status: "connected",
      },
      timestamp: new Date().toISOString(),
    }, req);
  }

  // Active Metrics endpoint with security & resilience tracking
  if (req.method === "GET" && url.pathname === "/api/metrics") {
    const mem = process.memoryUsage();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    return sendJson(res, 200, {
      success: true,
      timestamp: new Date().toISOString(),
      traceId,
      uptimeSeconds: Math.round(process.uptime()),
      pid: process.pid,
      cpuCores: os.cpus().length,
      loadAvg: os.loadavg(),
      memory: {
        rssBytes: mem.rss,
        heapTotalBytes: mem.heapTotal,
        heapUsedBytes: mem.heapUsed,
        systemFreeBytes: freeMem,
        systemTotalBytes: totalMem,
      },
      inMemoryMedicinesCount: getInMemoryMedicines ? getInMemoryMedicines().length : 0,
      security: {
        activeRateLimitBuckets: rateLimiter.buckets.size,
        activeIdempotencyKeys: idempotencyManager.cache.size,
        cache: responseCache.getStats(),
        circuitBreakers: {
          openRouter: openRouterCircuitBreaker.getStatus(),
          firestore: firestoreCircuitBreaker.getStatus(),
          paymentGateway: paymentGatewayCircuitBreaker.getStatus(),
        },
      },
      observability: observability.getSummary(),
    }, req);
  }

  // Live Firebase connection status
  if (req.method === "GET" && url.pathname === "/api/firebase/status") {
    try {
      const metaSnap = await getDoc(doc(db, COLLECTIONS.meta, "app"));
      return sendJson(res, 200, {
        success: true,
        projectId: firebaseConfig.projectId,
        connected: true,
        metaExists: metaSnap.exists(),
        data: metaSnap.exists() ? metaSnap.data() : null,
      });
    } catch (err) {
      return sendJson(res, 500, {
        success: false,
        projectId: firebaseConfig.projectId,
        connected: false,
        error: err.message,
      });
    }
  }

  // Parse invoice endpoint
  if (req.method === "POST" && url.pathname === "/api/parse-invoice") {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      // Safeguard against gigantic payloads (> 30MB)
      if (body.length > 30 * 1024 * 1024) {
        req.destroy();
      }
    });

    req.on("end", async () => {
      try {
        if (!body) {
          return sendJson(res, 400, { success: false, error: "Empty request body" });
        }

        const payload = JSON.parse(body);
        const {
          fileData,
          fileName,
          mimeType,
          existingMedicines = [],
          existingSuppliers = [],
          apiKey,
        } = payload;

        if (!fileData) {
          return sendJson(res, 400, { success: false, error: "Missing fileData (base64 string expected)" });
        }

        const cleanBase64 = fileData.includes(",") ? fileData.split(",")[1] : fileData;
        const fileBuffer = Buffer.from(cleanBase64, "base64");

        // Verify actual binary magic bytes before processing upload
        inspectFileMagicBytes(fileBuffer, fileName || "invoice.pdf", mimeType || "application/pdf");

        const result = await parseInvoiceDocument({
          fileBuffer,
          fileName: fileName || "invoice.pdf",
          mimeType: mimeType || "application/pdf",
          existingMedicines,
          existingSuppliers,
          apiKey,
        });

        await recordServerAudit(callerAuth, "AI_INVOICE_PARSE_DRAFT", `Parsed invoice draft ${fileName || "invoice.pdf"} (pending human approval)`);

        return sendJson(res, 200, {
          ...result,
          requiresHumanApproval: true,
          autoCommitted: false,
        }, req);
      } catch (err) {
        return sendError(res, err.statusCode || 500, err, req);
      }
    });
    return;
  }

  // Secure AI Chat & Completion Proxy Endpoint (never expose API keys on client)
  if (req.method === "POST" && url.pathname === "/api/ai/chat") {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 5 * 1024 * 1024) req.destroy();
    });

    req.on("end", async () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" }, req);
        const payload = sanitizeInput(JSON.parse(body));
        const {
          model = "google/gemini-2.5-flash",
          messages = [],
          max_tokens = 4000,
          temperature = 0.1,
          apiKey: clientApiKey,
        } = payload;

        const effectiveKey = clientApiKey || config.openRouter.apiKey;
        if (!effectiveKey) {
          return sendJson(res, 503, {
            success: false,
            error: "Backend AI proxy not configured with OPENROUTER_API_KEY",
          }, req);
        }

        const result = await openRouterCircuitBreaker.execute(async () => {
          return retryWithBackoff(async () => {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 45000);
            try {
              const resp = await fetch("https://openrouter.ai/api/v1/chat/completions", {
                method: "POST",
                signal: controller.signal,
                headers: {
                  Authorization: `Bearer ${effectiveKey}`,
                  "Content-Type": "application/json",
                  "HTTP-Referer": "https://curatechpharma.local",
                  "X-Title": "CuraTech Pharma AI Proxy",
                },
                body: JSON.stringify({ model, messages, max_tokens, temperature }),
              });
              if (!resp.ok) {
                const t = await resp.text();
                throw new Error(`OpenRouter (${resp.status}): ${t}`);
              }
              return await resp.json();
            } finally {
              clearTimeout(timeout);
            }
          }, 3, 500);
        });

        return sendJson(res, 200, { success: true, ...result }, req);
      } catch (err) {
        console.error("[AI Proxy Error]", err.message);
        return sendJson(res, 500, { success: false, error: err.message }, req);
      }
    });
    return;
  }

  // Staff plan API endpoints (Fully Customizable Account Plan)
  if (req.method === "GET" && url.pathname === "/api/staff-plan") {
    return sendJson(res, 200, {
      success: true,
      staffPlan: currentStaffPlan,
      customStaffPlanLimits,
      options: [
        { tier: 5, label: "Fully Customizable", limits: customStaffPlanLimits },
      ],
    });
  }

  if (req.method === "POST" && url.pathname === "/api/staff-plan") {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) req.destroy();
    });

    req.on("end", () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" });
        const payload = JSON.parse(body);
        const { staffPlan, customLimits } = payload;

        if (staffPlan !== undefined) {
          currentStaffPlan = 5;
        }

        if (customLimits && typeof customLimits === "object") {
          customStaffPlanLimits = {
            superadmin: customLimits.superadmin === "unlimited" ? "unlimited" : Math.max(0, Number(customLimits.superadmin) || 0),
            admin: customLimits.admin === "unlimited" ? "unlimited" : Math.max(0, Number(customLimits.admin) || 0),
            staff: customLimits.staff === "unlimited" ? "unlimited" : Math.max(0, Number(customLimits.staff) || 0),
          };
        }

        return sendJson(res, 200, {
          success: true,
          message: "Staff plan updated successfully",
          staffPlan: currentStaffPlan,
          customStaffPlanLimits,
        });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message || "Failed to update staff plan" });
      }
    });
    return;
  }

  // Billing calculation endpoint (unit price * qty, MRP includes GST, total = subtotal - discount)
  if (req.method === "POST" && (url.pathname === "/api/billing/calculate" || url.pathname === "/api/invoices/calculate")) {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) req.destroy();
    });

    req.on("end", () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" });
        const payload = JSON.parse(body);
        const { items = [], discountType = "percent", discountValue = 0 } = payload;

        const result = calculateBillingTotals(items, discountType, discountValue);

        return sendJson(res, 200, {
          success: true,
          ...result,
        });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message || "Failed to calculate bill totals" });
      }
    });
    return;
  }

  // Inventory filter endpoints (support Narcotic Drugs & controlled substances filter)
  if (req.method === "GET" && (url.pathname === "/api/inventory/narcotic" || (url.pathname === "/api/inventory" && url.searchParams.get("filter") === "narcotic"))) {
    return sendJson(res, 200, {
      success: true,
      filter: "narcotic",
      label: "Narcotic Drugs",
      description: "Medicines categorized as narcotic or controlled substances",
      medicines: [],
    });
  }

  if (req.method === "POST" && (url.pathname === "/api/inventory/narcotic" || url.pathname === "/api/inventory/filter")) {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) req.destroy();
    });

    req.on("end", () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" });
        const payload = JSON.parse(body);
        const { filter = "narcotic", medicines = [] } = payload;

        const filtered = filterMedicines(medicines, filter);

        return sendJson(res, 200, {
          success: true,
          filter,
          count: filtered.length,
          medicines: filtered,
        });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message || "Failed to filter inventory" });
      }
    });
    return;
  }

  // Inventory Medicine Validation Endpoint
  if (req.method === "POST" && (url.pathname === "/api/inventory/medicine/validate" || url.pathname === "/api/medicines/validate")) {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) req.destroy();
    });

    req.on("end", () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" });
        const payload = JSON.parse(body);
        const medicineData = payload.medicine || payload;
        const validation = validateMedicinePayload(medicineData, {
          requirePurchaseDetails: payload.requirePurchaseDetails ?? true,
        });

        if (!validation.isValid) {
          return sendJson(res, 400, {
            success: false,
            isValid: false,
            errors: validation.errors,
            error: validation.message,
          });
        }

        return sendJson(res, 200, {
          success: true,
          isValid: true,
          cleanData: validation.cleanData,
        });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    });
    return;
  }

  // Inventory Medicine List & Search Endpoint (Indexed, Cached, Cursor-Paginated)
  if (req.method === "GET" && (url.pathname === "/api/inventory/medicines" || url.pathname === "/api/medicines" || url.pathname === "/api/inventory/search")) {
    const queryStart = Date.now();
    const q = url.searchParams.get("q") || url.searchParams.get("search") || "";
    const branchId = url.searchParams.get("branchId") || "";
    const cursor = url.searchParams.get("cursor") || "";
    const limit = url.searchParams.get("limit") || "";
    const fields = url.searchParams.get("fields") || "";
    const cacheKey = `med:${branchId}:${q}:${cursor}:${limit}:${fields}`;
    const cached = responseCache.get(cacheKey);
    if (cached) {
      res.setHeader("X-Cache-Lookup", "HIT");
      res.setHeader("X-Response-Time-Ms", String(Date.now() - queryStart));
      return sendJson(res, cached.statusCode, cached.data, req);
    }

    try {
      let firestoreDocs = [];
      try {
        firestoreDocs = await firestoreCircuitBreaker.execute(async () => {
          const snap = await Promise.race([
            getDocs(collection(db, COLLECTIONS.medicines)),
            new Promise((_, reject) => setTimeout(() => reject(new Error("Firestore fetch timeout")), 1200))
          ]);
          return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        });
      } catch (dbErr) {
        console.warn("[Firestore medicine fetch warning]", dbErr.message);
      }

      const memDocs = getInMemoryMedicines ? getInMemoryMedicines() : [];
      const combined = [...firestoreDocs];
      const existingIds = new Set(combined.map((m) => m.id));
      memDocs.forEach((m) => {
        if (!existingIds.has(m.id)) combined.push(m);
      });

      const result = searchMedicines(combined, { q, branchId, cursor, limit, fields });
      const nextCursor = result.length > 0 ? result[result.length - 1].id : null;
      const executionTimeMs = Date.now() - queryStart;
      const payload = {
        success: true,
        source: firestoreDocs.length ? "firestore" : "local",
        count: result.length,
        nextCursor,
        executionTimeMs,
        medicines: result,
      };
      responseCache.set(cacheKey, 200, payload, 10000);
      res.setHeader("X-Cache-Lookup", "MISS");
      res.setHeader("X-Response-Time-Ms", String(executionTimeMs));
      return sendJson(res, 200, payload, req);
    } catch (err) {
      return sendJson(res, 200, {
        success: true,
        source: "local",
        count: 0,
        medicines: [],
        warning: err.message,
      }, req);
    }
  }

  if (req.method === "POST" && url.pathname === "/api/inventory/search") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        const payload = body ? JSON.parse(body) : {};
        let { medicines = [], q = "", search = "", branchId = "" } = payload;
        if (!medicines || medicines.length === 0) {
          try {
            const snap = await Promise.race([
              getDocs(collection(db, COLLECTIONS.medicines)),
              new Promise((_, reject) => setTimeout(() => reject(new Error("Firestore fetch timeout")), 1200))
            ]);
            medicines = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          } catch {}
        }
        const memDocs = getInMemoryMedicines ? getInMemoryMedicines() : [];
        const combined = [...medicines];
        const existingIds = new Set(combined.map((m) => m.id));
        memDocs.forEach((m) => {
          if (!existingIds.has(m.id)) combined.push(m);
        });

        const result = searchMedicines(combined, { q: q || search, branchId });
        return sendJson(res, 200, {
          success: true,
          count: result.length,
          medicines: result,
        });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    });
    return;
  }

  // Inventory Medicine Creation Endpoint
  if (req.method === "POST" && (url.pathname === "/api/inventory/medicine" || url.pathname === "/api/medicines")) {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) req.destroy();
    });

    req.on("end", async () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" });
        const payload = JSON.parse(body);
        const { medicine, medicines = [], requirePurchaseDetails = true } = payload;
        const medicineData = medicine || payload;

        const result = createMedicine(medicineData, medicines, { requirePurchaseDetails });
        responseCache.invalidatePrefix("med:");

        // Persist without blocking the response on a slow database.
        // The in-memory store is already updated, so a following list/search sees the medicine.
        void (async () => {
          try {
            const docData = {};
            for (const [k, v] of Object.entries(result.medicine)) {
              if (v !== undefined) docData[k] = v;
            }
            await Promise.race([
              setDoc(doc(db, COLLECTIONS.medicines, result.medicine.id), docData),
              new Promise((_, reject) => setTimeout(() => reject(new Error("Firestore save timeout")), 2500))
            ]);
          } catch (dbErr) {
            console.warn("[Firebase medicine save warning]", dbErr.message);
          }
        })();

        return sendJson(res, 201, { success: true, medicine: result.medicine });
      } catch (err) {
        return sendJson(res, err.statusCode || 400, {
          success: false,
          error: err.message,
          errors: err.errors || [err.message],
        });
      }
    });
    return;
  }

  // Inventory Medicine Batch Creation Endpoint
  if (req.method === "POST" && (url.pathname === "/api/inventory/medicines/batch" || url.pathname === "/api/inventory/medicine/batch")) {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 20 * 1024 * 1024) req.destroy();
    });

    req.on("end", async () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" });
        const payload = JSON.parse(body);
        const items = payload.items || payload.medicines || (Array.isArray(payload) ? payload : []);
        const { medicines = [], requirePurchaseDetails = true, supplier = "" } = payload;

        const result = createMedicineBatch(items, medicines, { requirePurchaseDetails, supplier });
        responseCache.invalidatePrefix("med:");

        // Save batch to Firestore non-blocking with writeBatch
        void (async () => {
          try {
            const batch = writeBatch(db);
            for (const med of result.created) {
              const docData = {};
              for (const [k, v] of Object.entries(med)) {
                if (v !== undefined) docData[k] = v;
              }
              batch.set(doc(db, COLLECTIONS.medicines, med.id), docData);
            }
            await Promise.race([
              batch.commit(),
              new Promise((_, reject) => setTimeout(() => reject(new Error("Firestore batch commit timeout")), 2500))
            ]);
          } catch (dbErr) {
            console.warn("[Firebase batch medicine save warning]", dbErr.message);
          }
        })();

        return sendJson(res, 201, result);
      } catch (err) {
        return sendJson(res, err.statusCode || 400, {
          success: false,
          error: err.message,
          errors: err.errors || [err.message],
        });
      }
    });
    return;
  }

  // Inventory Medicine Update Endpoint
  if ((req.method === "PUT" && (url.pathname.startsWith("/api/inventory/medicine/") || url.pathname.startsWith("/api/medicines/"))) ||
      (req.method === "POST" && (url.pathname === "/api/inventory/medicine/update" || url.pathname === "/api/medicines/update"))) {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) req.destroy();
    });

    req.on("end", async () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" });
        const payload = JSON.parse(body);
        const pathParts = url.pathname.split("/");
        const urlId = (url.pathname.includes("/update")) ? null : pathParts[pathParts.length - 1];
        const id = payload.id || urlId;
        const role = payload.role || req.headers["x-user-role"] || "";
        const { patch, medicines = [] } = payload;
        const result = updateMedicine(id, patch || payload, medicines, role);
        responseCache.invalidatePrefix("med:");

        // Update in Firestore gp_medicines non-blocking
        (async () => {
          try {
            const docData = {};
            for (const [k, v] of Object.entries(result.medicine)) {
              if (v !== undefined) docData[k] = v;
            }
            await Promise.race([
              setDoc(doc(db, COLLECTIONS.medicines, result.medicine.id), docData, { merge: true }),
              new Promise((_, reject) => setTimeout(() => reject(new Error("Firestore update timeout")), 1200))
            ]);
          } catch (dbErr) {
            console.warn("[Firebase medicine update warning]", dbErr.message);
          }
        })().catch(() => {});

        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, err.statusCode || 400, { success: false, error: err.message });
      }
    });
    return;
  }

  // Inventory Medicine Min-Stock Patch Endpoint
  if ((req.method === "PATCH" || req.method === "POST" || req.method === "PUT") &&
      (url.pathname.includes("/min-stock") && (url.pathname.startsWith("/api/inventory/medicine/") || url.pathname.startsWith("/api/medicines/")))) {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) req.destroy();
    });

    req.on("end", async () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" });
        const payload = JSON.parse(body);
        const pathParts = url.pathname.split("/").filter(Boolean);
        // e.g. ["api", "inventory", "medicine", "m_123", "min-stock"] -> id is index 3
        const id = payload.id || pathParts[pathParts.length - 2];
        const role = payload.role || req.headers["x-user-role"] || "";
        const minStock = payload.minStock;
        const medicines = payload.medicines || [];

        const result = updateMedicineMinStock(id, minStock, role, medicines);

        // Update in Firestore gp_medicines non-blocking
        (async () => {
          try {
            await Promise.race([
              setDoc(doc(db, COLLECTIONS.medicines, id), { minStock: result.medicine.minStock }, { merge: true }),
              new Promise((_, reject) => setTimeout(() => reject(new Error("Firestore minStock timeout")), 1200))
            ]);
          } catch (dbErr) {
            console.warn("[Firebase minStock update warning]", dbErr.message);
          }
        })().catch(() => {});

        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, err.statusCode || 400, { success: false, error: err.message });
      }
    });
    return;
  }

  // Inventory Control Feature Settings
  if (req.method === "GET" && url.pathname === "/api/inventory/settings") {
    try {
      const metaSnap = await getDoc(doc(db, COLLECTIONS.meta, "app"));
      const flags = metaSnap.exists() ? metaSnap.data()?.featureFlags || {} : {};
      return sendJson(res, 200, {
        success: true,
        flags: { minStockFeature: flags.minStockFeature !== false },
      });
    } catch (err) {
      return sendJson(res, 200, {
        success: true,
        flags: { minStockFeature: true },
        warning: err.message,
      });
    }
  }

  if (req.method === "POST" && url.pathname === "/api/inventory/settings") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" });
        const auth = requireAuth(req, ["developer", "superadmin", "admin"]);
        const payload = sanitizeInput(JSON.parse(body));
        const role = auth.role;
        if (!isAuthorizedForMinStock(role)) {
          return sendJson(res, 403, {
            success: false,
            error: "Access Denied: Only Developer and Admin roles can modify Minimum Stock settings.",
          }, req);
        }

        const minStockFeature = Boolean(payload.minStockFeature);
        try {
          await setDoc(doc(db, COLLECTIONS.meta, "app"), { featureFlags: { minStockFeature } }, { merge: true });
        } catch (dbErr) {
          console.warn("[Firebase flags update warning]", dbErr.message);
        }
        await recordServerAudit(auth, "SETTINGS_MIN_STOCK", `Set minStockFeature=${minStockFeature}`);

        return sendJson(res, 200, {
          success: true,
          message: "Inventory control settings updated successfully",
          minStockFeature,
        });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    });
    return;
  }

  // Inventory Medicine Delete Endpoint
  if ((req.method === "DELETE" && (url.pathname.startsWith("/api/inventory/medicine/") || url.pathname.startsWith("/api/medicines/"))) ||
      (req.method === "POST" && (url.pathname === "/api/inventory/medicine/delete" || url.pathname === "/api/medicines/delete"))) {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) req.destroy();
    });

    req.on("end", async () => {
      try {
        const payload = body ? JSON.parse(body) : {};
        const pathParts = url.pathname.split("/");
        const urlId = (url.pathname.includes("/delete")) ? null : pathParts[pathParts.length - 1];
        const id = payload.id || urlId;
        if (!isValidDocumentId(id)) {
          return sendJson(res, 400, { success: false, error: "Invalid resource identifier format." }, req);
        }
        const { medicines = [] } = payload;
        const result = deleteMedicine(id, medicines);
        responseCache.invalidatePrefix("med:");

        // Delete from Firestore gp_medicines
        try {
          await deleteDoc(doc(db, COLLECTIONS.medicines, id));
        } catch (dbErr) {
          console.warn("[Firebase medicine delete warning]", dbErr.message);
        }

        return sendJson(res, 200, result, req);
      } catch (err) {
        return sendError(res, err.statusCode || 400, err, req);
      }
    });
    return;
  }

  // System Data Purge Endpoint (Developer / Super Admin)
  if (req.method === "POST" && (url.pathname === "/api/system/purge" || url.pathname === "/api/data/purge")) {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        const payload = body ? JSON.parse(body) : {};
        const auth = getCallerAuth(req);
        const role = (auth && auth.role) || payload.role || req.headers["x-user-role"] || "";
        if (role !== "developer") {
          return sendJson(res, 403, { success: false, error: "Access Denied: Only Developer can purge system data." }, req);
        }

        const now = new Date().toISOString();
        clearInMemoryMedicines();
        try {
          await setDoc(doc(db, COLLECTIONS.meta, "app"), {
            auditClearedAt: now,
            invoicesClearedAt: now,
            medicinesClearedAt: now,
            grnsClearedAt: now,
            returnsClearedAt: now,
            counters: { invoice: 1000, grn: 500 },
            updatedAt: now,
          }, { merge: true });
        } catch (dbErr) {
          console.warn("[Firebase purge meta update warning]", dbErr.message);
        }

        return sendJson(res, 200, {
          success: true,
          message: "All old invoices, inventory tablets, audit logs, and report records purged successfully.",
          purgedAt: now,
        }, req);
      } catch (err) {
        return sendError(res, 500, err, req);
      }
    });
    return;
  }

  // Approved GRN Management Endpoints (Developer role only)
  if (req.method === "GET" && url.pathname === "/api/grn/approved") {
    const auth = getCallerAuth(req);
    const role = (auth && auth.role) || req.headers["x-user-role"] || url.searchParams.get("role") || "";
    if (!isDeveloperRole(role)) {
      return sendJson(res, 403, {
        success: false,
        error: "Access Denied: Only Developer role can view or manage approved GRN entries.",
      }, req);
    }

    return sendJson(res, 200, {
      success: true,
      message: "Developer authorized for approved GRN management",
      role,
    }, req);
  }

  if (req.method === "POST" && (url.pathname === "/api/grn/approved/list" || url.pathname === "/api/grn/approved/filter")) {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) req.destroy();
    });

    req.on("end", () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" }, req);
        const payload = JSON.parse(body);
        const auth = getCallerAuth(req);
        const role = (auth && auth.role) || payload.role || req.headers["x-user-role"] || "";
        const { grns = [], search = "", startDate, endDate } = payload;

        const filtered = listApprovedGrns(grns, { search, startDate, endDate }, role);

        return sendJson(res, 200, {
          success: true,
          count: filtered.length,
          grns: filtered,
        }, req);
      } catch (err) {
        const statusCode = err.message?.includes("Access Denied") ? 403 : 500;
        return sendError(res, statusCode, err, req);
      }
    });
    return;
  }

  if ((req.method === "PUT" && url.pathname.startsWith("/api/grn/approved/")) || (req.method === "POST" && url.pathname === "/api/grn/approved/update")) {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) req.destroy();
    });

    req.on("end", () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" }, req);
        const payload = JSON.parse(body);
        const urlId = url.pathname.startsWith("/api/grn/approved/") && url.pathname !== "/api/grn/approved/update"
          ? url.pathname.replace("/api/grn/approved/", "")
          : null;
        const grnId = payload.grnId || urlId;
        if (!isValidDocumentId(grnId)) {
          return sendJson(res, 400, { success: false, error: "Invalid GRN identifier format." }, req);
        }
        const auth = getCallerAuth(req);
        const role = (auth && auth.role) || payload.role || req.headers["x-user-role"] || "";
        const { patchData, grns = [], medicines = [], adjustStock = true } = payload;

        const result = updateApprovedGrn(grnId, patchData || payload, grns, medicines, role, adjustStock);
        return sendJson(res, 200, result, req);
      } catch (err) {
        const statusCode = err.message?.includes("Access Denied") ? 403 : 400;
        return sendError(res, statusCode, err, req);
      }
    });
    return;
  }

  if ((req.method === "DELETE" && url.pathname.startsWith("/api/grn/approved/")) || (req.method === "POST" && url.pathname === "/api/grn/approved/delete")) {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) req.destroy();
    });

    req.on("end", () => {
      try {
        const payload = body ? JSON.parse(body) : {};
        const urlId = url.pathname.startsWith("/api/grn/approved/") && url.pathname !== "/api/grn/approved/delete"
          ? url.pathname.replace("/api/grn/approved/", "")
          : null;
        const grnId = payload.grnId || urlId;
        if (!isValidDocumentId(grnId)) {
          return sendJson(res, 400, { success: false, error: "Invalid GRN identifier format." }, req);
        }
        const auth = getCallerAuth(req);
        const role = (auth && auth.role) || payload.role || req.headers["x-user-role"] || url.searchParams.get("role") || "";
        const { grns = [], medicines = [], reverseStock = true } = payload;

        const result = deleteApprovedGrn(grnId, grns, medicines, role, reverseStock);
        return sendJson(res, 200, result, req);
      } catch (err) {
        const statusCode = err.message?.includes("Access Denied") ? 403 : 400;
        return sendError(res, statusCode, err, req);
      }
    });
    return;
  }

  // Doctor Management Endpoints
  if (req.method === "GET" && url.pathname === "/api/doctors") {
    const q = url.searchParams.get("q") || url.searchParams.get("search") || "";
    try {
      const snap = await getDocs(collection(db, COLLECTIONS.doctors));
      const firestoreDocs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const result = listDoctors(firestoreDocs, { q });
      return sendJson(res, 200, {
        success: true,
        source: "firestore",
        count: result.length,
        query: q,
        doctors: result,
      });
    } catch (err) {
      return sendJson(res, 200, {
        success: true,
        source: "local",
        count: 0,
        query: q,
        doctors: [],
        warning: err.message,
      });
    }
  }

  if (req.method === "POST" && (url.pathname === "/api/doctors/list" || url.pathname === "/api/doctors/filter")) {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) req.destroy();
    });

    req.on("end", async () => {
      try {
        const payload = body ? JSON.parse(body) : {};
        let { doctors = [], q = "", search = "" } = payload;
        if (!doctors || doctors.length === 0) {
          try {
            const snap = await getDocs(collection(db, COLLECTIONS.doctors));
            doctors = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          } catch {
            // fallback
          }
        }
        const result = listDoctors(doctors, { q: q || search });
        return sendJson(res, 200, {
          success: true,
          count: result.length,
          doctors: result,
        });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/doctors") {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) req.destroy();
    });

    req.on("end", async () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" });
        const payload = JSON.parse(body);
        const { doctor, doctors = [] } = payload;
        const result = createDoctor(doctor || payload, doctors);

        // Store to Firestore gp_doctors
        try {
          const docData = {};
          for (const [k, v] of Object.entries(result.doctor)) {
            if (v !== undefined) docData[k] = v;
          }
          await setDoc(doc(db, COLLECTIONS.doctors, result.doctor.id), docData);
        } catch (dbErr) {
          console.warn("[Firebase doctor save warning]", dbErr.message);
        }

        return sendJson(res, 201, result);
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    });
    return;
  }

  if ((req.method === "PUT" && url.pathname.startsWith("/api/doctors/")) || (req.method === "POST" && url.pathname === "/api/doctors/update")) {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) req.destroy();
    });

    req.on("end", async () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" });
        const payload = JSON.parse(body);
        const urlId = url.pathname.startsWith("/api/doctors/") && url.pathname !== "/api/doctors/update"
          ? url.pathname.replace("/api/doctors/", "")
          : null;
        const id = payload.id || urlId;
        if (!isValidDocumentId(id)) {
          return sendJson(res, 400, { success: false, error: "Invalid doctor identifier format." }, req);
        }
        const { patch, doctors = [] } = payload;
        const result = updateDoctor(id, patch || payload, doctors);

        // Update in Firestore gp_doctors
        try {
          const docData = {};
          for (const [k, v] of Object.entries(result.doctor)) {
            if (v !== undefined) docData[k] = v;
          }
          await setDoc(doc(db, COLLECTIONS.doctors, result.doctor.id), docData, { merge: true });
        } catch (dbErr) {
          console.warn("[Firebase doctor update warning]", dbErr.message);
        }

        return sendJson(res, 200, result, req);
      } catch (err) {
        return sendError(res, 400, err, req);
      }
    });
    return;
  }

  if ((req.method === "DELETE" && url.pathname.startsWith("/api/doctors/")) || (req.method === "POST" && url.pathname === "/api/doctors/delete")) {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) req.destroy();
    });

    req.on("end", async () => {
      try {
        const payload = body ? JSON.parse(body) : {};
        const urlId = url.pathname.startsWith("/api/doctors/") && url.pathname !== "/api/doctors/delete"
          ? url.pathname.replace("/api/doctors/", "")
          : null;
        const id = payload.id || urlId;
        if (!isValidDocumentId(id)) {
          return sendJson(res, 400, { success: false, error: "Invalid doctor identifier format." }, req);
        }
        const { doctors = [] } = payload;
        const result = deleteDoctor(id, doctors);

        // Delete from Firestore gp_doctors
        try {
          await deleteDoc(doc(db, COLLECTIONS.doctors, id));
        } catch (dbErr) {
          console.warn("[Firebase doctor delete warning]", dbErr.message);
        }

        return sendJson(res, 200, result, req);
      } catch (err) {
        return sendError(res, 400, err, req);
      }
    });
    return;
  }

  // Multi-Factor Authentication: Challenge Generation Endpoint
  if (req.method === "POST" && url.pathname === "/api/auth/mfa/challenge") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" }, req);
        const { userId = "", username = "" } = sanitizeInput(JSON.parse(body));
        if (!userId && !username) {
          return sendJson(res, 400, { success: false, error: "userId or username required" }, req);
        }
        const challengeId = crypto.randomUUID();
        const code = String(Math.floor(100000 + Math.random() * 900000));
        mfaChallenges.set(challengeId, {
          userId: userId || username,
          code,
          expiresAt: Date.now() + 5 * 60 * 1000,
        });
        return sendJson(res, 200, {
          success: true,
          challengeId,
          expiresInSeconds: 300,
          message: "MFA 6-digit challenge code generated successfully",
          hint: process.env.NODE_ENV === "production" ? undefined : `Demo verification code: ${code}`,
        }, req);
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message }, req);
      }
    });
    return;
  }

  // Multi-Factor Authentication: Verification Endpoint
  if (req.method === "POST" && url.pathname === "/api/auth/mfa/verify") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" }, req);
        const { challengeId, code } = sanitizeInput(JSON.parse(body));
        if (!challengeId || !code) {
          return sendJson(res, 400, { success: false, error: "challengeId and code are required" }, req);
        }
        const entry = mfaChallenges.get(challengeId);
        if (!entry || Date.now() > entry.expiresAt) {
          return sendJson(res, 400, { success: false, error: "MFA challenge expired or invalid" }, req);
        }
        if (entry.code !== String(code).trim()) {
          return sendJson(res, 401, { success: false, error: "Invalid verification code" }, req);
        }
        mfaChallenges.delete(challengeId);
        const mfaSessionToken = `mfa_sec_${crypto.randomUUID()}`;
        return sendJson(res, 200, {
          success: true,
          verified: true,
          mfaSessionToken,
          claims: {
            mfaVerified: true,
            verifiedAt: new Date().toISOString(),
          },
        }, req);
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message }, req);
      }
    });
    return;
  }

  // User Authentication Verification Endpoint
  if (req.method === "POST" && (url.pathname === "/api/auth/verify" || url.pathname === "/api/auth/login")) {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" }, req);
        const { username = "", password = "", mfaCode, challengeId } = sanitizeInput(JSON.parse(body));
        const cleanUser = String(username).trim().toLowerCase();
        if (!cleanUser || !password) {
          return sendJson(res, 400, { success: false, error: "Username and password required" }, req);
        }
        const snap = await getDocs(collection(db, COLLECTIONS.users));
        const matched = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .find((u) => String(u.username).trim().toLowerCase() === cleanUser);

        if (!matched) {
          return sendJson(res, 401, { success: false, error: "User not found" }, req);
        }
        if (!matched.active) {
          return sendJson(res, 403, { success: false, error: "Account is deactivated. Contact admin." }, req);
        }
        if (!verifyPassword(password, matched.password)) {
          return sendJson(res, 401, { success: false, error: "Incorrect password" }, req);
        }

        // Automatic legacy plaintext upgrade to cryptographic scrypt hash
        if (matched.password && !String(matched.password).startsWith("scrypt$")) {
          const upgradedHash = hashPassword(password);
          setDoc(doc(db, COLLECTIONS.users, matched.id), { password: upgradedHash }, { merge: true }).catch(() => {});
        }

        // Check if MFA is required on user account
        if (matched.mfaEnabled) {
          if (!challengeId || !mfaCode) {
            const newChallengeId = crypto.randomUUID();
            const generatedCode = String(Math.floor(100000 + Math.random() * 900000));
            mfaChallenges.set(newChallengeId, {
              userId: matched.id,
              code: generatedCode,
              expiresAt: Date.now() + 5 * 60 * 1000,
            });
            return sendJson(res, 200, {
              success: true,
              mfaRequired: true,
              challengeId: newChallengeId,
              userId: matched.id,
              message: "MFA challenge required. Please verify code.",
              hint: process.env.NODE_ENV === "production" ? undefined : `Demo verification code: ${generatedCode}`,
            }, req);
          }

          const challenge = mfaChallenges.get(challengeId);
          if (!challenge || Date.now() > challenge.expiresAt || challenge.code !== String(mfaCode).trim()) {
            return sendJson(res, 401, { success: false, error: "Invalid or expired MFA code" }, req);
          }
          mfaChallenges.delete(challengeId);
        }

        const safeUser = sanitizeUserOutput(matched);
        const sessionToken = createSessionToken(safeUser);
        const cookieFlags = [
          `curatech_session=${encodeURIComponent(sessionToken)}`,
          "HttpOnly",
          "SameSite=Strict",
          "Path=/",
          "Max-Age=86400",
          process.env.NODE_ENV === "production" ? "Secure" : "",
        ]
          .filter(Boolean)
          .join("; ");
        res.setHeader("Set-Cookie", cookieFlags);

        return sendJson(res, 200, {
          success: true,
          message: "Authentication successful",
          token: sessionToken,
          sessionToken,
          claims: {
            role: safeUser.role,
            branchId: safeUser.branchId || "br_main",
            mfaVerified: Boolean(matched.mfaEnabled),
            authTime: new Date().toISOString(),
          },
          user: safeUser,
        }, req);
      } catch (err) {
        return sendError(res, 500, err, req);
      }
    });
    return;
  }

  // Password Reset Request & Confirm (Strict 30-Minute Expiration + Captcha Check)
  if (req.method === "POST" && url.pathname === "/api/auth/password-reset/request") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        const payload = sanitizeInput(body ? JSON.parse(body) : {});
        const captchaOk = await verifyCaptchaToken(payload.captchaToken || "", clientHash);
        if (!captchaOk) {
          return sendJson(res, 400, { success: false, error: "Captcha verification failed." }, req);
        }
        const cleanUser = String(payload.username || "").trim().toLowerCase();
        if (!cleanUser) {
          return sendJson(res, 400, { success: false, error: "Username is required." }, req);
        }
        const snap = await getDocs(collection(db, COLLECTIONS.users));
        const matched = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .find((u) => String(u.username || "").trim().toLowerCase() === cleanUser);

        if (matched) {
          const issued = passwordResetManager.issue(matched.id, matched.username);
          await recordServerAudit({ uid: matched.id, username: matched.username, role: matched.role }, "PASSWORD_RESET_REQUESTED", "30-minute reset token generated");
          return sendJson(res, 200, {
            success: true,
            message: "If the account exists, a password reset link expiring in 30 minutes has been issued.",
            expiresInSeconds: issued.ttlSeconds,
            resetToken: process.env.NODE_ENV === "production" ? undefined : issued.rawToken,
          }, req);
        }
        return sendJson(res, 200, {
          success: true,
          message: "If the account exists, a password reset link expiring in 30 minutes has been issued.",
          expiresInSeconds: 1800,
        }, req);
      } catch (err) {
        return sendError(res, 400, err, req);
      }
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/auth/password-reset/confirm") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        const payload = sanitizeInput(body ? JSON.parse(body) : {});
        const { token = "", newPassword = "" } = payload;
        if (!token || String(newPassword).length < 6) {
          return sendJson(res, 400, { success: false, error: "Valid token and password (min 6 chars) required." }, req);
        }
        const consumed = passwordResetManager.consume(token);
        if (!consumed) {
          return sendJson(res, 400, { success: false, error: "Invalid or already used password reset token." }, req);
        }
        if (consumed.expired) {
          return sendJson(res, 410, { success: false, error: "Password reset token expired (30-minute limit exceeded)." }, req);
        }
        const hashed = hashPassword(String(newPassword));
        await setDoc(doc(db, COLLECTIONS.users, consumed.userId), { password: hashed }, { merge: true });
        await recordServerAudit({ uid: consumed.userId, username: consumed.username, role: "user" }, "PASSWORD_RESET_COMPLETED", "Password updated via verified 30-min reset token");
        return sendJson(res, 200, { success: true, message: "Password reset successful." }, req);
      } catch (err) {
        return sendError(res, 400, err, req);
      }
    });
    return;
  }

  // OAuth 2.0 Hardened Login, State+PKCE HttpOnly Cookie & Post-Login Redirect Validation
  if (req.method === "GET" && url.pathname === "/api/auth/oauth/login") {
    try {
      const provider = url.searchParams.get("provider") || "google";
      const requestedRedirectUri = url.searchParams.get("redirect_uri") || "";
      const next = url.searchParams.get("next") || "/dashboard";
      const flow = initiateOAuthFlow({ provider, requestedRedirectUri, next });
      res.setHeader("Set-Cookie", flow.setCookieHeader);
      return sendJson(res, 200, {
        success: true,
        provider,
        callbackUrl: flow.callbackUrl,
        authorizationUrl: flow.authorizationUrl,
        safeNext: flow.safeNext,
      }, req);
    } catch (err) {
      return sendError(res, err.statusCode || 400, err, req);
    }
  }

  if (req.method === "GET" && url.pathname === "/api/auth/oauth/callback") {
    try {
      const state = url.searchParams.get("state") || "";
      const verified = verifyOAuthCallback(req, state);
      return sendJson(res, 200, {
        success: true,
        provider: verified.provider,
        redirectTo: verified.safeNext,
        pkceVerified: true,
      }, req);
    } catch (err) {
      return sendError(res, err.statusCode || 403, err, req);
    }
  }

  if (req.method === "POST" && url.pathname === "/api/auth/validate-redirect") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      try {
        const payload = body ? JSON.parse(body) : {};
        const next = String(payload.next || "");
        const validated = validatePostLoginRedirect(next);
        const rejected = Boolean(next && validated !== next.trim());
        if (rejected) {
          return sendJson(res, 400, {
            success: false,
            rejected: true,
            error: "Invalid post-login destination. Only relative single-slash paths are permitted.",
            safeFallback: validated,
          }, req);
        }
        return sendJson(res, 200, { success: true, redirectTo: validated }, req);
      } catch (err) {
        return sendError(res, 400, err, req);
      }
    });
    return;
  }

  // Cryptographic Webhook Verification Endpoint (Stripe / Subscription Billing)
  if (req.method === "POST" && url.pathname === "/api/webhooks/stripe") {
    let rawBody = "";
    req.on("data", (chunk) => {
      rawBody += chunk;
      if (rawBody.length > 2 * 1024 * 1024) req.destroy();
    });
    req.on("end", async () => {
      try {
        const sig = req.headers["stripe-signature"];
        verifyStripeWebhookSignature(rawBody, sig);
        const event = sanitizeInput(JSON.parse(rawBody));
        await recordServerAudit({ uid: "stripe", username: "stripe_webhook", role: "system" }, "WEBHOOK_VERIFIED", `Verified Stripe event ${escapeHtml(event?.type || "unknown")}`);
        return sendJson(res, 200, { success: true, received: true, eventType: event?.type || "unknown" }, req);
      } catch (err) {
        observability.recordAlert("WEBHOOK_SIGNATURE_REJECTED", err.message, "warn");
        return sendError(res, err.statusCode || 400, err, req);
      }
    });
    return;
  }

  // Private Storage Temporary Signed URL Issuer & Verifier
  if (req.method === "POST" && url.pathname === "/api/storage/signed-url") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        const auth = requireAuth(req);
        const payload = sanitizeInput(body ? JSON.parse(body) : {});
        const objectPath = String(payload.objectPath || "").replace(/[^a-zA-Z0-9_./-]/g, "");
        if (!objectPath || objectPath.includes("..")) {
          return sendJson(res, 400, { success: false, error: "Invalid storage object path." }, req);
        }
        // Enforce branch / owner isolation on private bucket keys
        assertRecordOwnership(auth, { branchId: payload.branchId || auth.branchId, ownerId: payload.ownerId });
        const exp = Date.now() + 5 * 60 * 1000; // 5 minute temporary signed URL
        const sigToken = createSessionToken({ id: auth.uid, username: objectPath, role: auth.role, branchId: auth.branchId });
        return sendJson(res, 200, {
          success: true,
          signedUrl: `/api/storage/signed-download?path=${encodeURIComponent(objectPath)}&exp=${exp}&sig=${encodeURIComponent(sigToken)}`,
          expiresAt: new Date(exp).toISOString(),
        }, req);
      } catch (err) {
        return sendError(res, err.statusCode || 403, err, req);
      }
    });
    return;
  }

  // User Management Endpoints (Server-Side RBAC & IDOR Guard)
  if (req.method === "GET" && url.pathname === "/api/users") {
    try {
      const auth = requireAuth(req, ["developer", "superadmin", "admin"]);
      const q = url.searchParams.get("q") || url.searchParams.get("search") || "";
      const requestedBranch = url.searchParams.get("branchId") || "";
      const branchId = auth.role === "admin" ? auth.branchId : requestedBranch;
      const role = url.searchParams.get("role") || "";
      const snap = await getDocs(collection(db, COLLECTIONS.users));
      const firestoreDocs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const result = listUsers(firestoreDocs, { q, branchId, role }, auth.role);
      const sanitized = result.map((u) => sanitizeUserOutput(u));
      return sendJson(res, 200, {
        success: true,
        source: "firestore",
        count: sanitized.length,
        users: sanitized,
      }, req);
    } catch (err) {
      return sendError(res, err.statusCode || 500, err, req);
    }
  }

  if (req.method === "POST" && (url.pathname === "/api/users" || url.pathname === "/api/users/create")) {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) req.destroy();
    });

    req.on("end", async () => {
      try {
        const auth = requireAuth(req, ["developer", "admin"]);
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" }, req);
        const payload = sanitizeInput(JSON.parse(body));
        let existingUsers = payload.users || [];
        const callerRole = auth.role;
        const planLimits = payload.planLimits || null;
        if (!existingUsers || existingUsers.length === 0) {
          try {
            const snap = await getDocs(collection(db, COLLECTIONS.users));
            existingUsers = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          } catch {}
        }

        const targetUser = payload.user || payload;
        if (auth.role === "admin" && targetUser?.branchId && targetUser.branchId !== auth.branchId) {
          return sendJson(res, 403, { success: false, error: "Access Denied (RLS): Admins can only create staff within their own branch." }, req);
        }

        const result = createUser(targetUser, existingUsers, callerRole, planLimits);

        // Store to Firestore gp_users
        try {
          const docData = {};
          for (const [k, v] of Object.entries(result.user)) {
            if (v !== undefined) docData[k] = v;
          }
          await setDoc(doc(db, COLLECTIONS.users, result.user.id), docData);
        } catch (dbErr) {
          console.warn("[Firebase user save warning]", dbErr.message);
        }

        await recordServerAudit(auth, "USER_CREATE", `Created user ${result.user.username} (${result.user.role})`);
        return sendJson(res, 201, result, req);
      } catch (err) {
        return sendError(res, err.statusCode || 400, err, req);
      }
    });
    return;
  }

  if ((req.method === "PUT" && url.pathname.startsWith("/api/users/")) || (req.method === "POST" && url.pathname === "/api/users/update")) {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) req.destroy();
    });

    req.on("end", async () => {
      try {
        const auth = requireAuth(req, ["developer", "superadmin", "admin"]);
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" }, req);
        const payload = sanitizeInput(JSON.parse(body));
        const urlId = url.pathname.startsWith("/api/users/") && url.pathname !== "/api/users/update"
          ? url.pathname.replace("/api/users/", "")
          : null;
        const id = payload.id || urlId;
        if (!isValidDocumentId(id)) {
          return sendJson(res, 400, { success: false, error: "Invalid user identifier format." }, req);
        }
        const callerRole = auth.role;
        let existingUsers = payload.users || [];
        if (!existingUsers || existingUsers.length === 0) {
          try {
            const snap = await getDocs(collection(db, COLLECTIONS.users));
            existingUsers = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          } catch {}
        }

        const targetExisting = existingUsers.find((u) => u && u.id === id);
        if (targetExisting) assertRecordOwnership(auth, targetExisting);

        const result = updateUser(id, payload.patch || payload, existingUsers, callerRole);

        // Update in Firestore gp_users
        try {
          const docData = {};
          for (const [k, v] of Object.entries(result.user)) {
            if (v !== undefined) docData[k] = v;
          }
          await setDoc(doc(db, COLLECTIONS.users, result.user.id), docData, { merge: true });
        } catch (dbErr) {
          console.warn("[Firebase user update warning]", dbErr.message);
        }

        await recordServerAudit(auth, "USER_UPDATE", `Updated user ${result.user.username}`);
        return sendJson(res, 200, result, req);
      } catch (err) {
        return sendError(res, err.statusCode || 400, err, req);
      }
    });
    return;
  }

  if ((req.method === "DELETE" && url.pathname.startsWith("/api/users/")) || (req.method === "POST" && url.pathname === "/api/users/delete")) {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) req.destroy();
    });

    req.on("end", async () => {
      try {
        const auth = requireAuth(req, ["developer"]);
        const payload = body ? JSON.parse(body) : {};
        const urlId = url.pathname.startsWith("/api/users/") && url.pathname !== "/api/users/delete"
          ? url.pathname.replace("/api/users/", "")
          : null;
        const id = payload.id || urlId;
        if (!isValidDocumentId(id)) {
          return sendJson(res, 400, { success: false, error: "Invalid user identifier format." }, req);
        }
        const callerRole = auth.role;
        let existingUsers = payload.users || [];
        if (!existingUsers || existingUsers.length === 0) {
          try {
            const snap = await getDocs(collection(db, COLLECTIONS.users));
            existingUsers = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          } catch {}
        }

        const result = deleteUser(id, existingUsers, callerRole);

        // Delete from Firestore gp_users
        try {
          await deleteDoc(doc(db, COLLECTIONS.users, id));
        } catch (dbErr) {
          console.warn("[Firebase user delete warning]", dbErr.message);
        }

        await recordServerAudit(auth, "USER_DELETE", `Deleted user ${id}`);
        return sendJson(res, 200, result, req);
      } catch (err) {
        return sendError(res, err.statusCode || 400, err, req);
      }
    });
    return;
  }

  // ── INVOICES / BILLING ENDPOINTS (Strict Row-Level Security & Anti-IDOR) ──
  if (req.method === "GET" && url.pathname === "/api/invoices") {
    try {
      const auth = requireAuth(req);
      const snap = await getDocs(collection(db, COLLECTIONS.invoices));
      const requestedBranchId = url.searchParams.get("branchId");
      let invoices = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (auth.role !== "developer" && auth.role !== "superadmin") {
        // Non-overseer roles can only access invoices belonging to their assigned branch (and own records for staff)
        invoices = invoices.filter((inv) => {
          if (inv.branchId && auth.branchId && inv.branchId !== auth.branchId) return false;
          if (auth.role === "staff" && inv.ownerId && inv.ownerId !== auth.uid) return false;
          return true;
        });
      } else if (requestedBranchId) {
        invoices = invoices.filter((inv) => !inv.branchId || inv.branchId === requestedBranchId);
      }
      invoices.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
      return sendJson(res, 200, { success: true, count: invoices.length, invoices }, req);
    } catch (err) {
      return sendError(res, err.statusCode || 500, err, req);
    }
  }

  if (req.method === "POST" && (url.pathname === "/api/invoices" || url.pathname === "/api/invoices/create")) {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) req.destroy();
    });
    req.on("end", async () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" });
        const payload = JSON.parse(body);
        const invoiceData = payload.invoice || payload;
        const id = invoiceData.id || `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const cleanInvoice = {
          id,
          number: invoiceData.number || String(Date.now()).slice(-6),
          patientName: invoiceData.patientName || "Walk-in Customer",
          patientPhone: invoiceData.patientPhone || "",
          doctorId: invoiceData.doctorId || "",
          doctorName: invoiceData.doctorName || "",
          branchId: invoiceData.branchId || undefined,
          items: Array.isArray(invoiceData.items) ? invoiceData.items : [],
          subtotal: Number(invoiceData.subtotal) || 0,
          discount: Number(invoiceData.discount) || 0,
          discountType: invoiceData.discountType || "percent",
          discountValue: Number(invoiceData.discountValue) || 0,
          taxAmount: Number(invoiceData.taxAmount) || 0,
          total: Number(invoiceData.total) || 0,
          date: invoiceData.date || new Date().toISOString(),
          createdBy: invoiceData.createdBy || "Staff",
          paymentMethod: invoiceData.paymentMethod || "cash",
          hasNarcotic: Boolean(invoiceData.hasNarcotic),
        };

        const docData = {};
        for (const [k, v] of Object.entries(cleanInvoice)) {
          if (v !== undefined) docData[k] = v;
        }

        await setDoc(doc(db, COLLECTIONS.invoices, id), docData);
        return sendJson(res, 201, { success: true, invoice: cleanInvoice });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    });
    return;
  }

  if ((req.method === "DELETE" && url.pathname.startsWith("/api/invoices/")) || (req.method === "POST" && url.pathname === "/api/invoices/delete")) {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        const auth = requireAuth(req, ["developer", "superadmin", "admin"]);
        const payload = body ? JSON.parse(body) : {};
        const urlId = url.pathname.startsWith("/api/invoices/") && url.pathname !== "/api/invoices/delete"
          ? url.pathname.replace("/api/invoices/", "")
          : null;
        const id = payload.id || urlId;
        if (!id || !isValidDocumentId(id)) return sendJson(res, 400, { success: false, error: "Invalid invoice identifier format." }, req);
        const existingSnap = await getDoc(doc(db, COLLECTIONS.invoices, id));
        if (existingSnap.exists()) {
          assertRecordOwnership(auth, existingSnap.data());
        }
        await deleteDoc(doc(db, COLLECTIONS.invoices, id));
        await recordServerAudit(auth, "INVOICE_DELETED", `Deleted invoice ${id}`);
        return sendJson(res, 200, { success: true, message: `Invoice ${id} deleted successfully` }, req);
      } catch (err) {
        return sendError(res, err.statusCode || 500, err, req);
      }
    });
    return;
  }

  // ── PATIENTS ENDPOINTS (Stores to Firestore gp_patients) ──
  if (req.method === "GET" && url.pathname === "/api/patients") {
    try {
      const snap = await getDocs(collection(db, COLLECTIONS.patients));
      const branchId = url.searchParams.get("branchId");
      let patients = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (branchId) {
        patients = patients.filter((p) => !p.branchId || p.branchId === branchId);
      }
      return sendJson(res, 200, { success: true, count: patients.length, patients });
    } catch (err) {
      return sendJson(res, 500, { success: false, error: err.message });
    }
  }

  if (req.method === "POST" && (url.pathname === "/api/patients" || url.pathname === "/api/patients/create")) {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" });
        const payload = JSON.parse(body);
        const p = payload.patient || payload;
        const name = String(p.name || "").trim();
        const phone = String(p.phone || "").trim();
        if (!name || !phone) return sendJson(res, 400, { success: false, error: "Patient name and phone are required" });
        const id = p.id || `pat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const cleanPatient = {
          id,
          name,
          phone,
          address: p.address || "",
          doctorName: p.doctorName || "",
          branchId: p.branchId || undefined,
          prescriptionUrl: p.prescriptionUrl || "",
          prescriptionName: p.prescriptionName || "",
          prescriptionNumber: p.prescriptionNumber || "",
          createdAt: p.createdAt || new Date().toISOString(),
        };

        const docData = {};
        for (const [k, v] of Object.entries(cleanPatient)) {
          if (v !== undefined) docData[k] = v;
        }

        await setDoc(doc(db, COLLECTIONS.patients, id), docData);
        return sendJson(res, 201, { success: true, patient: cleanPatient });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    });
    return;
  }

  if ((req.method === "DELETE" && url.pathname.startsWith("/api/patients/")) || (req.method === "POST" && url.pathname === "/api/patients/delete")) {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        const payload = body ? JSON.parse(body) : {};
        const urlId = url.pathname.startsWith("/api/patients/") && url.pathname !== "/api/patients/delete"
          ? url.pathname.replace("/api/patients/", "")
          : null;
        const id = payload.id || urlId;
        if (!id || !isValidDocumentId(id)) return sendJson(res, 400, { success: false, error: "Invalid patient identifier format." }, req);
        await deleteDoc(doc(db, COLLECTIONS.patients, id));
        return sendJson(res, 200, { success: true, message: `Patient ${id} deleted successfully` }, req);
      } catch (err) {
        return sendError(res, 500, err, req);
      }
    });
    return;
  }

  // ── SUPPLIERS ENDPOINTS (Stores to Firestore gp_suppliers) ──
  if (req.method === "GET" && url.pathname === "/api/suppliers") {
    try {
      const snap = await getDocs(collection(db, COLLECTIONS.suppliers));
      const suppliers = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      return sendJson(res, 200, { success: true, count: suppliers.length, suppliers }, req);
    } catch (err) {
      return sendError(res, 500, err, req);
    }
  }

  if (req.method === "POST" && (url.pathname === "/api/suppliers" || url.pathname === "/api/suppliers/create")) {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" }, req);
        const payload = JSON.parse(body);
        const s = payload.supplier || payload;
        const name = String(s.name || "").trim();
        if (!name) return sendJson(res, 400, { success: false, error: "Supplier name is required" }, req);
        const id = s.id || `sup_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const cleanSupplier = {
          id,
          name,
          contact: s.contact || "",
          address: s.address || "",
          email: s.email || "",
          gstNumber: s.gstNumber || "",
          diNumber: s.diNumber || "",
          fixedDiscount: Number(s.fixedDiscount) || 0,
          branchId: s.branchId || undefined,
        };

        const docData = {};
        for (const [k, v] of Object.entries(cleanSupplier)) {
          if (v !== undefined) docData[k] = v;
        }

        await setDoc(doc(db, COLLECTIONS.suppliers, id), docData);
        return sendJson(res, 201, { success: true, supplier: cleanSupplier }, req);
      } catch (err) {
        return sendError(res, 500, err, req);
      }
    });
    return;
  }

  if ((req.method === "DELETE" && url.pathname.startsWith("/api/suppliers/")) || (req.method === "POST" && url.pathname === "/api/suppliers/delete")) {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        const payload = body ? JSON.parse(body) : {};
        const urlId = url.pathname.startsWith("/api/suppliers/") && url.pathname !== "/api/suppliers/delete"
          ? url.pathname.replace("/api/suppliers/", "")
          : null;
        const id = payload.id || urlId;
        if (!id || !isValidDocumentId(id)) return sendJson(res, 400, { success: false, error: "Invalid supplier identifier format." }, req);
        await deleteDoc(doc(db, COLLECTIONS.suppliers, id));
        return sendJson(res, 200, { success: true, message: `Supplier ${id} deleted successfully` }, req);
      } catch (err) {
        return sendError(res, 500, err, req);
      }
    });
    return;
  }

  // ── BRANCHES ENDPOINTS (Stores to Firestore gp_branches) ──
  // Branch creation is strictly restricted to Developer role only.
  // Super Admin, Admin, and Staff are completely blocked from adding branches.
  if (req.method === "GET" && url.pathname === "/api/branches") {
    try {
      const snap = await getDocs(collection(db, COLLECTIONS.branches));
      const branches = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      return sendJson(res, 200, { success: true, count: branches.length, branches });
    } catch (err) {
      return sendJson(res, 500, { success: false, error: err.message });
    }
  }

  if (req.method === "POST" && (url.pathname === "/api/branches" || url.pathname === "/api/branches/create")) {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        const auth = requireAuth(req, ["developer"]);
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" }, req);
        const payload = sanitizeInput(JSON.parse(body));
        const role = auth.role;

        // Query existing branches from Firestore to check uniqueness
        let existingBranches = [];
        try {
          const snap = await getDocs(collection(db, COLLECTIONS.branches));
          existingBranches = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        } catch (dbErr) {
          console.warn("[Branches query warning]", dbErr.message);
        }

        const b = payload.branch || payload;
        const result = createBranch(b, existingBranches, role);

        const docData = {};
        for (const [k, v] of Object.entries(result.branch)) {
          if (v !== undefined) docData[k] = v;
        }

        await setDoc(doc(db, COLLECTIONS.branches, result.branch.id), docData);
        await recordServerAudit(auth, "BRANCH_CREATE", `Created branch ${result.branch.name}`);
        return sendJson(res, 201, result, req);
      } catch (err) {
        return sendError(res, err.statusCode || 400, err, req);
      }
    });
    return;
  }

  if ((req.method === "PUT" || req.method === "PATCH") && url.pathname.startsWith("/api/branches")) {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" });
        const payload = JSON.parse(body);
        const pathParts = url.pathname.split("/").filter(Boolean);
        const urlId = pathParts[pathParts.length - 1];
        const id = payload.id || (urlId !== "branches" && urlId !== "update" ? urlId : null);
        if (!id || !isValidDocumentId(id)) {
          return sendJson(res, 400, { success: false, error: "Invalid branch identifier format." }, req);
        }

        const auth = getCallerAuth(req);
        const role = (auth && auth.role) || payload.role || req.headers["x-user-role"] || url.searchParams.get("role") || "";
        let existingBranches = [];
        try {
          const snap = await getDocs(collection(db, COLLECTIONS.branches));
          existingBranches = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        } catch (dbErr) {
          console.warn("[Branches query warning]", dbErr.message);
        }

        const result = updateBranch(id, payload.patch || payload, existingBranches, role);
        const docData = {};
        for (const [k, v] of Object.entries(result.branch)) {
          if (v !== undefined) docData[k] = v;
        }
        await setDoc(doc(db, COLLECTIONS.branches, id), docData, { merge: true });
        return sendJson(res, 200, result, req);
      } catch (err) {
        return sendError(res, err.statusCode || 400, err, req);
      }
    });
    return;
  }

  if (req.method === "DELETE" && url.pathname.startsWith("/api/branches")) {
    const pathParts = url.pathname.split("/").filter(Boolean);
    const id = pathParts[pathParts.length - 1];
    if (!id || id === "branches" || !isValidDocumentId(id)) {
      return sendJson(res, 400, { success: false, error: "Invalid branch identifier format." }, req);
    }

    const auth = getCallerAuth(req);
    const role = (auth && auth.role) || req.headers["x-user-role"] || url.searchParams.get("role") || "";

    try {
      let existingBranches = [];
      let existingUsers = [];
      try {
        const [bSnap, uSnap] = await Promise.all([
          getDocs(collection(db, COLLECTIONS.branches)),
          getDocs(collection(db, COLLECTIONS.users)),
        ]);
        existingBranches = bSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
        existingUsers = uSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
      } catch (dbErr) {
        console.warn("[Branches query warning]", dbErr.message);
      }

      const result = deleteBranch(id, existingBranches, existingUsers, role);
      await deleteDoc(doc(db, COLLECTIONS.branches, id));
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, err.statusCode || 400, { success: false, error: err.message });
    }
  }

  // ── AUDIT LOG ENDPOINTS (Strict Overseer RBAC + Immutable Firestore gp_audit) ──
  if (req.method === "GET" && url.pathname === "/api/audit") {
    try {
      requireAuth(req, ["developer", "superadmin"]);
      const snap = await getDocs(collection(db, COLLECTIONS.audit));
      let audit = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      audit.sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
      return sendJson(res, 200, { success: true, count: audit.length, audit: audit.slice(0, 500) }, req);
    } catch (err) {
      return sendError(res, err.statusCode || 500, err, req);
    }
  }

  if (req.method === "POST" && (url.pathname === "/api/audit" || url.pathname === "/api/audit/log")) {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        if (!body) return sendJson(res, 400, { success: false, error: "Empty request body" });
        const payload = JSON.parse(body);
        const entry = payload.entry || payload;
        const id = entry.id || `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const cleanLog = {
          id,
          user: entry.user || "System",
          action: entry.action || "EVENT",
          details: entry.details || "",
          timestamp: entry.timestamp || new Date().toISOString(),
          branchId: entry.branchId || undefined,
        };

        const docData = {};
        for (const [k, v] of Object.entries(cleanLog)) {
          if (v !== undefined) docData[k] = v;
        }

        await setDoc(doc(db, COLLECTIONS.audit, id), docData);
        return sendJson(res, 201, { success: true, entry: cleanLog });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    });
    return;
  }

  // Clear Audit Log (Verified Developer Token Only)
  if ((req.method === "DELETE" && url.pathname === "/api/audit") || (req.method === "POST" && url.pathname === "/api/audit/clear")) {
    try {
      const auth = requireAuth(req, ["developer"]);
      const now = new Date().toISOString();
      await setDoc(doc(db, COLLECTIONS.meta, "app"), { auditClearedAt: now, updatedAt: now }, { merge: true });
      await recordServerAudit(auth, "AUDIT_CLEARED", "Developer reset visible audit watermark");
      return sendJson(res, 200, { success: true, message: "Audit log cleared successfully", auditClearedAt: now }, req);
    } catch (err) {
      return sendError(res, err.statusCode || 500, err, req);
    }
  }

  // ── SUPPORT, KNOWLEDGE BASE, DESKTOP PORTAL & GST FILING ENDPOINTS ──
  if (req.method === "GET" && url.pathname === "/api/support/kb") {
    return sendJson(res, 200, {
      success: true,
      whatsapp: {
        number: WHATSAPP_SUPPORT_NUMBER,
        digits: WHATSAPP_SUPPORT_DIGITS,
        url: `https://wa.me/${WHATSAPP_SUPPORT_DIGITS}`,
      },
      articles: SUPPORT_KNOWLEDGE_BASE,
    }, req);
  }

  if (req.method === "POST" && url.pathname === "/api/support/chat") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      try {
        const payload = body ? JSON.parse(body) : {};
        const message = sanitizeInput(String(payload.message || ""));
        const result = queryKnowledgeBase(message);
        return sendJson(res, 200, {
          success: true,
          whatsappNumber: WHATSAPP_SUPPORT_NUMBER,
          whatsappUrl: `https://wa.me/${WHATSAPP_SUPPORT_DIGITS}`,
          ...result,
        }, req);
      } catch (err) {
        return sendError(res, 400, err, req);
      }
    });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/support/desktop-releases") {
    const reqProto = req.headers["x-forwarded-proto"] || "http";
    const reqHost = req.headers.host || `localhost:${PORT}`;
    const origin = url.searchParams.get("origin") || `${reqProto}://${reqHost}`;
    return sendJson(res, 200, { success: true, ...getDesktopReleases(origin) }, req);
  }

  if (req.method === "GET" && url.pathname === "/api/support/desktop-launcher") {
    const platform = url.searchParams.get("platform") || "windows";
    const reqProto = req.headers["x-forwarded-proto"] || "http";
    const reqHost = req.headers.host || `localhost:${PORT}`;
    const origin = url.searchParams.get("origin") || `${reqProto}://${reqHost}`;
    const file = buildDesktopLauncherFile(platform, origin);
    setCorsHeaders(res, traceId, req);
    res.writeHead(200, {
      "Content-Type": file.contentType,
      "Content-Disposition": `attachment; filename="${file.filename}"`,
      "Cache-Control": "no-store",
    });
    res.end(file.content);
    return;
  }

  if ((req.method === "GET" || req.method === "POST") && url.pathname === "/api/gst/summary") {
    if (req.method === "GET") {
      try {
        const [invSnap, grnSnap] = await Promise.all([
          getDocs(collection(db, COLLECTIONS.invoices)),
          getDocs(collection(db, COLLECTIONS.grns)),
        ]);
        const invoices = invSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const grns = grnSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const from = url.searchParams.get("from") || "";
        const to = url.searchParams.get("to") || "";
        const branchId = url.searchParams.get("branchId") || "";
        const summary = computeGstFilingSummary({ invoices, grns, from, to, branchId });
        return sendJson(res, 200, { success: true, ...summary }, req);
      } catch (err) {
        return sendError(res, 500, err, req);
      }
    }

    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        const payload = body ? JSON.parse(body) : {};
        let invoices = Array.isArray(payload.invoices) ? payload.invoices : null;
        let grns = Array.isArray(payload.grns) ? payload.grns : null;
        if (!invoices || !grns) {
          const [invSnap, grnSnap] = await Promise.all([
            getDocs(collection(db, COLLECTIONS.invoices)),
            getDocs(collection(db, COLLECTIONS.grns)),
          ]);
          if (!invoices) invoices = invSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
          if (!grns) grns = grnSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
        }
        const summary = computeGstFilingSummary({
          invoices,
          grns,
          from: payload.from || "",
          to: payload.to || "",
          branchId: payload.branchId || "",
        });
        return sendJson(res, 200, { success: true, ...summary }, req);
      } catch (err) {
        return sendError(res, 400, err, req);
      }
    });
    return;
  }

  // ── API GATEWAY, OBSERVABILITY, PAYMENT VERIFICATION & AUTOMATED BACKUPS ──
  if (req.method === "GET" && url.pathname === "/api/gateway/services") {
    return sendJson(res, 200, { success: true, ...getGatewaySnapshot() }, req);
  }

  if (req.method === "GET" && url.pathname === "/api/monitoring/logs") {
    try {
      requireAuth(req, ["developer", "superadmin", "admin"]);
      const limit = Math.min(250, Math.max(1, parseInt(url.searchParams.get("limit") || "50", 10) || 50));
      return sendJson(res, 200, {
        success: true,
        summary: observability.getSummary(),
        logs: observability.logs.slice(0, limit),
      }, req);
    } catch (err) {
      return sendError(res, err.statusCode || 403, err, req);
    }
  }

  if (req.method === "GET" && url.pathname === "/api/monitoring/alerts") {
    try {
      requireAuth(req, ["developer", "superadmin", "admin"]);
      return sendJson(res, 200, {
        success: true,
        alerts: observability.alerts.slice(0, 50),
        summary: observability.getSummary(),
      }, req);
    } catch (err) {
      return sendError(res, err.statusCode || 403, err, req);
    }
  }

  if (req.method === "POST" && url.pathname === "/api/payments/verify") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", async () => {
      try {
        const payload = sanitizeInput(body ? JSON.parse(body) : {});
        const method = String(payload.paymentMethod || "cash").toLowerCase();
        if (!["cash", "card", "upi"].includes(method)) {
          return sendJson(res, 400, { success: false, error: "Unsupported payment method" }, req);
        }
        const items = Array.isArray(payload.items) ? payload.items : [];
        const calc = calculateBillingTotals(items, payload.discountType || "fixed", payload.discountValue || 0);
        const claimedTotal = Number(payload.claimedTotal);
        if (!Number.isFinite(calc.total) || calc.total <= 0) {
          return sendJson(res, 400, { success: false, error: "Payment total must be greater than zero." }, req);
        }
        if (Number.isFinite(claimedTotal) && Math.abs(claimedTotal - calc.total) > 1.0) {
          observability.recordAlert("PAYMENT_TAMPER_ATTEMPT", `Claimed total ${claimedTotal} mismatch with calculated ${calc.total}`, "critical");
          return sendJson(res, 400, {
            success: false,
            error: "Payment amount verification mismatch against line items.",
            expectedTotal: calc.total,
          }, req);
        }
        const verified = await paymentGatewayCircuitBreaker.execute(async () => ({
          verified: true,
          transactionRef: payload.posRef || `PAY-${method.toUpperCase()}-${Date.now().toString(36).toUpperCase()}`,
          method,
          verifiedTotal: calc.total,
          subtotal: calc.subtotal,
          taxAmount: calc.taxAmount,
          discount: calc.discount,
          verifiedAt: new Date().toISOString(),
        }));
        return sendJson(res, 200, { success: true, ...verified }, req);
      } catch (err) {
        return sendError(res, err.statusCode || 400, err, req);
      }
    });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/system/backups") {
    try {
      requireAuth(req, ["developer", "superadmin"]);
      fs.mkdirSync(config.backup.dir, { recursive: true });
      const files = fs.readdirSync(config.backup.dir)
        .filter((f) => f.endsWith(".json"))
        .sort()
        .reverse()
        .map((f) => {
          const st = fs.statSync(path.join(config.backup.dir, f));
          return { filename: f, bytes: st.size, createdAt: st.mtime.toISOString() };
        });
      return sendJson(res, 200, {
        success: true,
        retentionCount: config.backup.retentionCount,
        intervalHours: config.backup.intervalHours,
        backups: files,
      }, req);
    } catch (err) {
      return sendError(res, err.statusCode || 500, err, req);
    }
  }

  if (req.method === "POST" && url.pathname === "/api/system/backup/auto") {
    try {
      const auth = requireAuth(req, ["developer", "superadmin"]);
      const result = await runAutomatedBackup("manual");
      await recordServerAudit(auth, "SYSTEM_BACKUP_TRIGGERED", `Created backup ${result.filename} (${result.totalRecords} records)`);
      return sendJson(res, 200, { success: true, ...result }, req);
    } catch (err) {
      return sendError(res, err.statusCode || 500, err, req);
    }
  }

  // Not found
  sendJson(res, 404, { success: false, error: `Route not found: ${req.method} ${url.pathname}` });
});

async function runAutomatedBackup(trigger = "scheduled") {
  fs.mkdirSync(config.backup.dir, { recursive: true });
  const collectionsToDump = ["branches", "medicines", "patients", "doctors", "invoices", "suppliers", "grns", "returns"];
  const snapshot = {};
  let totalRecords = 0;

  for (const key of collectionsToDump) {
    try {
      const snap = await getDocs(collection(db, COLLECTIONS[key]));
      snapshot[key] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      totalRecords += snapshot[key].length;
    } catch {
      snapshot[key] = [];
    }
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = `curatech-backup-${trigger}-${stamp}.json`;
  const filePath = path.join(config.backup.dir, filename);
  fs.writeFileSync(
    filePath,
    JSON.stringify({ kind: "curatech-automated-backup", trigger, createdAt: new Date().toISOString(), totalRecords, snapshot }, null, 2),
    "utf8"
  );

  // Enforce retention policy
  const existing = fs.readdirSync(config.backup.dir).filter((f) => f.endsWith(".json")).sort();
  while (existing.length > config.backup.retentionCount) {
    const oldest = existing.shift();
    if (oldest) {
      try { fs.unlinkSync(path.join(config.backup.dir, oldest)); } catch {}
    }
  }
  return { filename, totalRecords, trigger, createdAt: new Date().toISOString() };
}

if (config.env === "production") {
  const backupIntervalMs = config.backup.intervalHours * 60 * 60 * 1000;
  const backupTimer = setInterval(() => {
    runAutomatedBackup("scheduled").catch((e) =>
      observability.recordAlert("AUTOMATED_BACKUP_FAILED", e.message, "critical")
    );
  }, backupIntervalMs);
  if (backupTimer.unref) backupTimer.unref();
}

// Process stability handlers
process.on("uncaughtException", (err) => {
  console.error(`[${new Date().toISOString()}] [Server UncaughtException]`, err);
});

process.on("unhandledRejection", (reason) => {
  console.error(`[${new Date().toISOString()}] [Server UnhandledRejection]`, reason);
});

server.listen(PORT, () => {
  console.log(`[GRN Parser Backend] Server running on http://localhost:${PORT}`);
  console.log(`[GRN Parser Backend] Health check: http://localhost:${PORT}/api/health`);
  console.log(`[GRN Parser Backend] Metrics: http://localhost:${PORT}/api/metrics`);
  console.log(`[GRN Parser Backend] Parse endpoint: http://localhost:${PORT}/api/parse-invoice`);
});
