/**
 * Security, Stability, Caching, Observability & Resilience Middleware Layer
 *
 * Implements:
 * 1. Differential Rate Limiting (Composite IP + Authenticated User ID)
 * 2. IP Redaction / Origin Anonymization (hide server & client IPs in telemetry)
 * 3. High-Speed Bounded Response Cache with prefix invalidation
 * 4. Distributed Tracing & Structured Log Stream + Automated Alerting
 * 5. Idempotent API Execution (Idempotency-Key caching)
 * 6. Circuit Breakers (OpenRouter AI, Firestore DB, Payment Verification)
 * 7. Input Sanitization (Prototype Pollution & Injection Prevention)
 * 8. Exponential Backoff with Full Jitter
 * 9. HTTP Response Compression (Gzip / Deflate)
 */

import crypto from "node:crypto";
import zlib from "node:zlib";

/* ── 1. Distributed Tracing & IP Redaction ─────────────────────────────── */
export function getOrCreateTraceId(req) {
  const existing = req.headers["x-request-id"] || req.headers["x-trace-id"] || req.headers["traceparent"];
  if (existing && typeof existing === "string") {
    return existing.trim().slice(0, 64);
  }
  return crypto.randomUUID();
}

export function maskIp(rawIp = "") {
  const clean = String(rawIp || "").trim();
  if (!clean) return "redacted";
  // Deterministic 12-char hash prefix so traffic spikes can still be correlated without storing raw IPs
  return "ip_" + crypto.createHash("sha256").update(clean).digest("hex").slice(0, 12);
}

/* ── 2. Differential Rate Limiter (IP + User Identity) ─────────────────── */
class MemoryRateLimiter {
  constructor() {
    this.buckets = new Map(); // subject:category -> { count, resetAt }
    this.gcTimer = setInterval(() => {
      const now = Date.now();
      for (const [k, v] of this.buckets.entries()) {
        if (now > v.resetAt) this.buckets.delete(k);
      }
    }, 60000);
    if (this.gcTimer.unref) this.gcTimer.unref();
  }

  check(subject, category, limit, windowMs) {
    const now = Date.now();
    const key = `${subject}:${category}`;
    let bucket = this.buckets.get(key);

    if (!bucket || now > bucket.resetAt) {
      bucket = { count: 1, resetAt: now + windowMs };
      this.buckets.set(key, bucket);
      return { allowed: true, remaining: limit - 1, resetInMs: windowMs };
    }

    if (bucket.count >= limit) {
      return { allowed: false, remaining: 0, resetInMs: Math.max(0, bucket.resetAt - now) };
    }

    bucket.count += 1;
    return { allowed: true, remaining: limit - bucket.count, resetInMs: Math.max(0, bucket.resetAt - now) };
  }
}

export const rateLimiter = new MemoryRateLimiter();

export const RATE_LIMIT_TIERS = {
  auth: { limit: 15, windowMs: 60 * 1000 },       // 15 req/min for auth/login (brute-force guard)
  payment: { limit: 30, windowMs: 60 * 1000 },    // 30 req/min for payment verification
  write: { limit: 120, windowMs: 60 * 1000 },     // 120 req/min for mutations
  read: { limit: 600, windowMs: 60 * 1000 },      // 600 req/min for reads/searches
  system: { limit: 30, windowMs: 60 * 1000 },     // 30 req/min for purge/backup
};

export function enforceRateLimit(req, res, category = "read", userSubject = null) {
  const rawIp =
    req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
    req.socket?.remoteAddress ||
    "127.0.0.1";
  const maskedSubject = userSubject ? `${maskIp(rawIp)}|u:${userSubject}` : maskIp(rawIp);

  const tier = RATE_LIMIT_TIERS[category] || RATE_LIMIT_TIERS.read;
  const result = rateLimiter.check(maskedSubject, category, tier.limit, tier.windowMs);

  res.setHeader("X-RateLimit-Limit", tier.limit);
  res.setHeader("X-RateLimit-Remaining", result.remaining);
  res.setHeader("X-RateLimit-Reset", Math.ceil(result.resetInMs / 1000));

  if (!result.allowed) {
    observability.recordAlert("RATE_LIMIT_EXCEEDED", `Throttled ${category} requests (${maskedSubject})`, "warn");
    res.writeHead(429, {
      "Content-Type": "application/json",
      "Retry-After": Math.ceil(result.resetInMs / 1000),
    });
    res.end(
      JSON.stringify({
        success: false,
        error: "Too Many Requests",
        message: `Rate limit exceeded for ${category} operations. Please retry in ${Math.ceil(result.resetInMs / 1000)}s.`,
      })
    );
    return false;
  }
  return true;
}

/* ── 3. Bounded Response Cache (Read Optimization) ─────────────────────── */
class ResponseCache {
  constructor(maxEntries = 300) {
    this.store = new Map(); // key -> { statusCode, data, expiresAt }
    this.maxEntries = maxEntries;
    this.hits = 0;
    this.misses = 0;
    const gc = setInterval(() => {
      const now = Date.now();
      for (const [k, v] of this.store.entries()) {
        if (now > v.expiresAt) this.store.delete(k);
      }
    }, 30000);
    if (gc.unref) gc.unref();
  }

  get(key) {
    const item = this.store.get(key);
    if (!item) {
      this.misses += 1;
      return null;
    }
    if (Date.now() > item.expiresAt) {
      this.store.delete(key);
      this.misses += 1;
      return null;
    }
    this.hits += 1;
    // Refresh insertion order for LRU behavior
    this.store.delete(key);
    this.store.set(key, item);
    return item;
  }

  set(key, statusCode, data, ttlMs = 15000) {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) this.store.delete(oldestKey);
    }
    this.store.set(key, {
      statusCode,
      data,
      expiresAt: Date.now() + ttlMs,
    });
  }

  invalidatePrefix(prefix) {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) this.store.delete(key);
    }
  }

  getStats() {
    return {
      entries: this.store.size,
      maxEntries: this.maxEntries,
      hits: this.hits,
      misses: this.misses,
    };
  }
}

export const responseCache = new ResponseCache(300);

/* ── 4. Idempotency Key Store ──────────────────────────────────────────── */
class IdempotencyManager {
  constructor(ttlMs = 120000) {
    this.cache = new Map();
    this.ttlMs = ttlMs;
    const gc = setInterval(() => {
      const now = Date.now();
      for (const [k, v] of this.cache.entries()) {
        if (now - v.createdAt > this.ttlMs) this.cache.delete(k);
      }
    }, 60000);
    if (gc.unref) gc.unref();
  }

  get(key) {
    if (!key) return null;
    const cached = this.cache.get(key);
    if (!cached) return null;
    if (Date.now() - cached.createdAt > this.ttlMs) {
      this.cache.delete(key);
      return null;
    }
    return cached.response;
  }

  set(key, statusCode, data) {
    if (!key) return;
    this.cache.set(key, {
      response: { statusCode, data },
      createdAt: Date.now(),
    });
  }
}

export const idempotencyManager = new IdempotencyManager();

/* ── 5. Circuit Breakers for External & Internal Dependencies ───────────── */
export class CircuitBreaker {
  constructor(name, options = {}) {
    this.name = name;
    this.failureThreshold = options.failureThreshold || 5;
    this.resetTimeoutMs = options.resetTimeoutMs || 30000;
    this.state = "CLOSED"; // CLOSED | OPEN | HALF_OPEN
    this.failures = 0;
    this.lastStateChange = Date.now();
  }

  async execute(action, fallback = null) {
    const now = Date.now();

    if (this.state === "OPEN") {
      if (now - this.lastStateChange > this.resetTimeoutMs) {
        this.state = "HALF_OPEN";
        this.lastStateChange = now;
      } else {
        if (typeof fallback === "function") return fallback();
        throw new Error(`CircuitBreaker [${this.name}] is OPEN. Request rejected to protect upstream service.`);
      }
    }

    try {
      const result = await action();
      if (this.state === "HALF_OPEN") {
        this.state = "CLOSED";
        this.failures = 0;
        this.lastStateChange = Date.now();
      }
      return result;
    } catch (err) {
      this.failures += 1;
      if (this.failures >= this.failureThreshold || this.state === "HALF_OPEN") {
        this.state = "OPEN";
        this.lastStateChange = Date.now();
        observability.recordAlert(
          "CIRCUIT_BREAKER_OPEN",
          `CircuitBreaker [${this.name}] transitioned to OPEN after ${this.failures} failures`,
          "critical"
        );
      }
      throw err;
    }
  }

  getStatus() {
    return {
      name: this.name,
      state: this.state,
      failures: this.failures,
      lastStateChange: new Date(this.lastStateChange).toISOString(),
    };
  }
}

export const openRouterCircuitBreaker = new CircuitBreaker("OpenRouter-AI", {
  failureThreshold: 3,
  resetTimeoutMs: 20000,
});

export const firestoreCircuitBreaker = new CircuitBreaker("Firestore-DB", {
  failureThreshold: 5,
  resetTimeoutMs: 15000,
});

export const paymentGatewayCircuitBreaker = new CircuitBreaker("Payment-Gateway", {
  failureThreshold: 3,
  resetTimeoutMs: 20000,
});

/* ── 6. Observability, Structured Logging & Automated Alerting ──────────── */
class ObservabilityMonitor {
  constructor() {
    this.logs = [];
    this.alerts = [];
    this.maxLogs = 250;
    this.maxAlerts = 100;
    this.totalRequests = 0;
    this.error5xxCount = 0;
    this.slowQueryCount = 0;
    this.recentLatencies = [];
  }

  recordRequest({ traceId, method, path, statusCode, durationMs, clientHash }) {
    this.totalRequests += 1;
    this.recentLatencies.push(durationMs);
    if (this.recentLatencies.length > 200) this.recentLatencies.shift();

    const isSlow = durationMs >= 250;
    const is5xx = statusCode >= 500;
    if (isSlow) this.slowQueryCount += 1;
    if (is5xx) this.error5xxCount += 1;

    const entry = {
      timestamp: new Date().toISOString(),
      traceId: String(traceId || "").slice(0, 12),
      method,
      path,
      statusCode,
      durationMs,
      slow: isSlow,
      clientHash,
    };

    this.logs.unshift(entry);
    if (this.logs.length > this.maxLogs) this.logs.pop();

    if (is5xx) {
      this.recordAlert("HTTP_5XX_ERROR", `${method} ${path} failed with HTTP ${statusCode} (${durationMs}ms)`, "critical");
    } else if (isSlow) {
      this.recordAlert("SLOW_ENDPOINT", `${method} ${path} exceeded 250ms latency budget (${durationMs}ms)`, "warn");
    }
  }

  recordAlert(code, message, severity = "warn") {
    const alert = {
      id: `alt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      code,
      severity,
      message,
    };
    this.alerts.unshift(alert);
    if (this.alerts.length > this.maxAlerts) this.alerts.pop();

    if (severity === "critical") {
      console.error(`[ALERT CRITICAL][${code}] ${message}`);
      const webhookUrl = process.env.ALERT_WEBHOOK_URL;
      if (webhookUrl && /^https?:\/\//.test(webhookUrl)) {
        fetch(webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: `[CuraTech CRITICAL] ${code}: ${message}`, alert }),
        }).catch(() => {});
      }
    }
  }

  getSummary() {
    const sorted = [...this.recentLatencies].sort((a, b) => a - b);
    const avgMs = sorted.length ? Math.round((sorted.reduce((s, n) => s + n, 0) / sorted.length) * 100) / 100 : 0;
    const p95Ms = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0;
    return {
      totalRequests: this.totalRequests,
      error5xxCount: this.error5xxCount,
      slowQueryCount: this.slowQueryCount,
      avgLatencyMs: avgMs,
      p95LatencyMs: p95Ms,
      recentAlerts: this.alerts.slice(0, 20),
    };
  }
}

export const observability = new ObservabilityMonitor();

/* ── 7. Input Sanitization & Payload Protection ────────────────────────── */
const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export function sanitizeInput(val, depth = 0) {
  if (depth > 12) return null;
  if (val === null || val === undefined) return val;

  if (typeof val === "string") {
    let s = val.replace(/\0/g, "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
    s = s.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "");
    return s;
  }

  if (Array.isArray(val)) {
    return val.map((item) => sanitizeInput(item, depth + 1));
  }

  if (typeof val === "object") {
    const clean = {};
    for (const [k, v] of Object.entries(val)) {
      if (DANGEROUS_KEYS.has(k)) continue;
      clean[k] = sanitizeInput(v, depth + 1);
    }
    return clean;
  }

  return val;
}

/* ── 8. Exponential Backoff with Jitter ────────────────────────────────── */
export async function retryWithBackoff(operation, maxRetries = 3, initialDelayMs = 200) {
  let attempt = 0;
  while (attempt < maxRetries) {
    try {
      return await operation(attempt);
    } catch (err) {
      attempt++;
      if (attempt >= maxRetries) throw err;
      const maxDelay = initialDelayMs * Math.pow(2, attempt);
      const jitterDelay = Math.floor(Math.random() * maxDelay);
      await new Promise((r) => setTimeout(r, jitterDelay));
    }
  }
}

/* ── 9. HTTP Payload Compression Helper ───────────────────────────────── */
export function sendCompressedJson(req, res, statusCode, data, headers = {}) {
  const jsonStr = JSON.stringify(data);
  const acceptEncoding = String(req.headers["accept-encoding"] || "");

  for (const [k, v] of Object.entries(headers)) {
    res.setHeader(k, v);
  }
  res.setHeader("Content-Type", "application/json");
  // Never reveal framework or host server fingerprint
  res.removeHeader("X-Powered-By");

  if (jsonStr.length > 1024) {
    if (acceptEncoding.includes("gzip")) {
      res.setHeader("Content-Encoding", "gzip");
      res.writeHead(statusCode);
      return zlib.gzip(Buffer.from(jsonStr), (err, compressed) => {
        if (err) return res.end(jsonStr);
        res.end(compressed);
      });
    } else if (acceptEncoding.includes("deflate")) {
      res.setHeader("Content-Encoding", "deflate");
      res.writeHead(statusCode);
      return zlib.deflate(Buffer.from(jsonStr), (err, compressed) => {
        if (err) return res.end(jsonStr);
        res.end(compressed);
      });
    }
  }

  res.writeHead(statusCode);
  res.end(jsonStr);
}

/* ── 10. Cryptographic Password Hashing & Timing-Safe Verification ─────── */
export function hashPassword(plainPassword) {
  if (!plainPassword) return "";
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(plainPassword, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(plainPassword, storedPassword) {
  if (!storedPassword || !plainPassword) return false;
  if (typeof storedPassword !== "string") return false;
  if (storedPassword.startsWith("scrypt$")) {
    const parts = storedPassword.split("$");
    if (parts.length !== 3) return false;
    const [, salt, expectedHash] = parts;
    const actualHash = crypto.scryptSync(plainPassword, salt, 64).toString("hex");
    return crypto.timingSafeEqual(Buffer.from(actualHash, "hex"), Buffer.from(expectedHash, "hex"));
  }
  const a = Buffer.from(plainPassword);
  const b = Buffer.from(storedPassword);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/* ── 11. Document Identifier Sanitization ──────────────────────────────── */
export function isValidDocumentId(id) {
  if (typeof id !== "string") return false;
  const clean = id.trim();
  return /^[a-zA-Z0-9_-]{1,128}$/.test(clean);
}

/* ── 12. Cryptographic Session Token & RBAC Claims Engine ───────────────── */
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");

export function createSessionToken(user) {
  const payload = {
    uid: user.id || user.username,
    username: user.username,
    role: user.role || "staff",
    branchId: user.branchId || "br_main",
    exp: Date.now() + 24 * 60 * 60 * 1000,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto.createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");
  return `${body}.${signature}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, signature] = parts;
  const expectedSig = crypto.createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");
  try {
    const sigA = Buffer.from(signature);
    const sigB = Buffer.from(expectedSig);
    if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function parseCookies(req) {
  const header = String(req?.headers?.cookie || "");
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = decodeURIComponent(part.slice(idx + 1).trim());
    if (k) out[k] = v;
  }
  return out;
}

export function getCallerAuth(req) {
  const authHeader = req.headers["authorization"] || "";
  if (authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    const verified = verifySessionToken(token);
    if (verified) return verified;
  }
  const sessionToken = req.headers["x-session-token"];
  if (sessionToken) {
    const verified = verifySessionToken(sessionToken);
    if (verified) return verified;
  }
  const cookies = parseCookies(req);
  if (cookies.curatech_session) {
    const verified = verifySessionToken(cookies.curatech_session);
    if (verified) return verified;
  }
  return null;
}

/* ── 12b. Strict Server-Side RBAC & Anti-IDOR Ownership Verification ──── */
export function requireAuth(req, allowedRoles = null) {
  const auth = getCallerAuth(req);
  if (!auth) {
    const err = new Error("Authentication required. Valid session token missing or expired.");
    err.statusCode = 401;
    throw err;
  }
  if (Array.isArray(allowedRoles) && allowedRoles.length > 0) {
    const role = String(auth.role || "").toLowerCase();
    if (!allowedRoles.includes(role)) {
      const err = new Error("Access Denied: Insufficient permissions for this resource.");
      err.statusCode = 403;
      throw err;
    }
  }
  return auth;
}

export function assertRecordOwnership(caller, record) {
  if (!caller || !record) return;
  const role = String(caller.role || "").toLowerCase();
  if (role === "developer" || role === "superadmin") return; // Overseer span

  // Enforce branch-level Row-Level Security & User Ownership (Anti-IDOR)
  if (record.branchId && caller.branchId && record.branchId !== caller.branchId) {
    const err = new Error("Access Denied (IDOR Guard): Record belongs to another branch.");
    err.statusCode = 403;
    throw err;
  }
  if (record.ownerId && caller.uid && record.ownerId !== caller.uid && role === "staff") {
    const err = new Error("Access Denied (IDOR Guard): You do not own this record.");
    err.statusCode = 403;
    throw err;
  }
}

/* ── 13. Safe Error Formatter (Prevent Information & Stack Leaks) ──────── */
export function formatSafeError(err, traceId, isProd = process.env.NODE_ENV === "production") {
  if (!err) return { success: false, error: "An unexpected error occurred", traceId };
  if (err.statusCode && err.statusCode < 500) {
    return { success: false, error: err.message, traceId };
  }
  if (isProd) {
    return {
      success: false,
      error: "Internal Server Error. Please contact system administrator.",
      traceId,
    };
  }
  return {
    success: false,
    error: err.message || "Internal Server Error",
    traceId,
  };
}

/* ── 14. Strict CORS Origin Validator ──────────────────────────────────── */
export function getSafeCorsOrigin(req) {
  const origin = req.headers["origin"];
  const isProd = process.env.NODE_ENV === "production";
  const configuredAllowed = (process.env.ALLOWED_ORIGINS || "https://erp.curatechpharma.com,https://curatechpharma.com")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (!origin) {
    // Non-browser curl/server calls do not send Origin; lock CORS header in prod
    return isProd ? configuredAllowed[0] : "*";
  }
  if (!isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    return origin;
  }
  if (configuredAllowed.includes(origin)) {
    return origin;
  }
  return null;
}

/* ── 15. Output Encoding & XSS Prevention ──────────────────────────────── */
export function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

/* ── 16. Binary Magic-Byte File Upload Verification ────────────────────── */
export function inspectFileMagicBytes(buffer, fileName = "", mimeType = "") {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
    const err = new Error("Uploaded file is empty or corrupted.");
    err.statusCode = 400;
    throw err;
  }

  const headHex = buffer.subarray(0, 8).toString("hex").toLowerCase();
  const asciiStart = buffer.subarray(0, 128).toString("utf8").trimStart().toLowerCase();

  // Block dangerous executable signatures immediately (Windows PE/EXE, ELF, Mach-O, Shell scripts)
  if (
    headHex.startsWith("4d5a") || // MZ (EXE/DLL)
    headHex.startsWith("7f454c46") || // ELF Linux binary
    headHex.startsWith("cafebabe") ||
    headHex.startsWith("feedface") ||
    asciiStart.startsWith("#!") ||
    asciiStart.startsWith("<script") ||
    asciiStart.startsWith("<!doctype html") ||
    asciiStart.startsWith("<html")
  ) {
    const err = new Error("Security Reject (415): Executable or script payload detected in uploaded file header.");
    err.statusCode = 415;
    throw err;
  }

  const lowerName = String(fileName || "").toLowerCase();
  const isPdf = headHex.startsWith("255044462d"); // %PDF-
  const isPng = headHex.startsWith("89504e470d0a1a0a");
  const isJpg = headHex.startsWith("ffd8ff");
  const isZipXlsx = headHex.startsWith("504b0304"); // ZIP/XLSX container
  const isLegacyXls = headHex.startsWith("d0cf11e0a1b11ae1"); // OLE2 .xls

  if (lowerName.endsWith(".pdf") || mimeType === "application/pdf") {
    if (!isPdf) {
      const err = new Error("Security Reject (415): File extension/MIME claims PDF, but binary header is invalid.");
      err.statusCode = 415;
      throw err;
    }
    return { verifiedType: "pdf" };
  }

  if (lowerName.endsWith(".png") || mimeType === "image/png") {
    if (!isPng) {
      const err = new Error("Security Reject (415): Invalid PNG binary signature.");
      err.statusCode = 415;
      throw err;
    }
    return { verifiedType: "png" };
  }

  if (lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg") || mimeType === "image/jpeg") {
    if (!isJpg) {
      const err = new Error("Security Reject (415): Invalid JPEG binary signature.");
      err.statusCode = 415;
      throw err;
    }
    return { verifiedType: "jpeg" };
  }

  if (lowerName.endsWith(".xlsx") || mimeType.includes("spreadsheetml")) {
    if (!isZipXlsx) {
      const err = new Error("Security Reject (415): Invalid XLSX binary header.");
      err.statusCode = 415;
      throw err;
    }
    return { verifiedType: "xlsx" };
  }

  if (lowerName.endsWith(".xls") && isLegacyXls) {
    return { verifiedType: "xls" };
  }

  if (lowerName.endsWith(".csv") || mimeType === "text/csv") {
    return { verifiedType: "csv" };
  }

  if (isPdf || isPng || isJpg || isZipXlsx) {
    return { verifiedType: "binary-verified" };
  }

  const err = new Error("Security Reject (415): Unsupported or unrecognized file signature.");
  err.statusCode = 415;
  throw err;
}

/* ── 17. Password Reset Token Manager (Strict 30-Minute Expiration) ─────── */
class PasswordResetManager {
  constructor() {
    this.tokens = new Map(); // sha256(rawToken) -> { userId, username, expiresAt, used }
    this.ttlMs = 30 * 60 * 1000; // 30 minutes strict maximum lifetime
    const gc = setInterval(() => {
      const now = Date.now();
      for (const [k, v] of this.tokens.entries()) {
        if (now > v.expiresAt || v.used) this.tokens.delete(k);
      }
    }, 60000);
    if (gc.unref) gc.unref();
  }

  issue(userId, username) {
    const rawToken = crypto.randomBytes(32).toString("base64url");
    const hash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = Date.now() + this.ttlMs;
    this.tokens.set(hash, { userId, username, expiresAt, used: false });
    return { rawToken, expiresAt, ttlSeconds: 1800 };
  }

  consume(rawToken) {
    if (!rawToken || typeof rawToken !== "string") return null;
    const hash = crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
    const entry = this.tokens.get(hash);
    if (!entry || entry.used) return null;
    if (Date.now() > entry.expiresAt) {
      this.tokens.delete(hash);
      return { expired: true };
    }
    entry.used = true;
    this.tokens.delete(hash);
    return { expired: false, userId: entry.userId, username: entry.username };
  }
}

export const passwordResetManager = new PasswordResetManager();

/* ── 18. Cryptographic Stripe / Webhook Signature Verification ──────────── */
export function verifyStripeWebhookSignature(rawBody, signatureHeader, secret = process.env.STRIPE_WEBHOOK_SECRET || "") {
  if (!secret) {
    const err = new Error("Webhook secret not configured on server.");
    err.statusCode = 503;
    throw err;
  }
  if (!signatureHeader || typeof signatureHeader !== "string") {
    const err = new Error("Missing webhook cryptographic signature header.");
    err.statusCode = 400;
    throw err;
  }

  const parts = Object.fromEntries(
    signatureHeader.split(",").map((kv) => {
      const idx = kv.indexOf("=");
      return idx > 0 ? [kv.slice(0, idx).trim(), kv.slice(idx + 1).trim()] : ["", ""];
    })
  );
  const timestamp = parseInt(parts.t || "", 10);
  const v1Sig = parts.v1 || "";
  if (!timestamp || !v1Sig) {
    const err = new Error("Malformed Stripe-Signature header.");
    err.statusCode = 400;
    throw err;
  }

  // Enforce 5-minute replay-attack window
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - timestamp) > 300) {
    const err = new Error("Webhook timestamp outside acceptable 5-minute tolerance window.");
    err.statusCode = 400;
    throw err;
  }

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");

  const sigBuf = Buffer.from(v1Sig, "hex");
  const expBuf = Buffer.from(expected, "hex");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    const err = new Error("Webhook cryptographic signature verification failed.");
    err.statusCode = 401;
    throw err;
  }
  return true;
}

/* ── 19. Captcha Challenge Verification (Turnstile / Server Challenge) ─── */
export async function verifyCaptchaToken(token = "", remoteIp = "") {
  const turnstileSecret = process.env.TURNSTILE_SECRET_KEY;
  if (turnstileSecret) {
    if (!token) return false;
    const resp = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret: turnstileSecret, response: String(token), remoteip: remoteIp }),
    });
    if (!resp.ok) return false;
    const json = await resp.json();
    return Boolean(json.success);
  }
  // Built-in HMAC anti-bot challenge verification when Turnstile is unconfigured
  if (process.env.REQUIRE_CAPTCHA === "true") {
    return Boolean(token && verifySessionToken(String(token)));
  }
  return true;
}

