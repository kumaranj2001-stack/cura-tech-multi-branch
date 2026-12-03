/**
 * OAuth 2.0 + PKCE + Open-Redirect Hardening Module
 *
 * Security guarantees:
 * 1. Exact Pre-Approved Redirect URLs only (zero wildcards, zero localhost in production).
 * 2. Hardcoded server-env callback URL — never accepts dynamic redirect_uri query/header overrides.
 * 3. Mandatory CSRF State token + PKCE S256 challenge bound to an HttpOnly cookie.
 * 4. Strict relative single-slash post-login destination validator (blocks //evil.com & external URLs).
 */

import crypto from "node:crypto";
import { parseCookies } from "./securityMiddleware.mjs";

const pkceStore = new Map(); // state -> { codeVerifier, provider, next, expiresAt }
const gc = setInterval(() => {
  const now = Date.now();
  for (const [k, v] of pkceStore.entries()) {
    if (now > v.expiresAt) pkceStore.delete(k);
  }
}, 60000);
if (gc.unref) gc.unref();

export function getApprovedOAuthCallbacks() {
  const isProd = process.env.NODE_ENV === "production";
  const raw =
    process.env.OAUTH_ALLOWED_CALLBACKS ||
    (isProd
      ? "https://erp.curatechpharma.com/api/auth/oauth/callback"
      : "https://erp.curatechpharma.com/api/auth/oauth/callback,http://localhost:3001/api/auth/oauth/callback");

  return raw
    .split(",")
    .map((u) => u.trim())
    .filter((u) => {
      if (!u) return false;
      if (u.includes("*")) return false; // Disallow wildcards
      if (isProd && (/localhost/i.test(u) || /127\.0\.0\.1/.test(u) || /^http:\/\//i.test(u))) {
        return false; // Disallow localhost or plain HTTP in production
      }
      return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(u);
    });
}

export function getHardcodedCallbackUrl() {
  const isProd = process.env.NODE_ENV === "production";
  const configured =
    process.env.OAUTH_CALLBACK_URL ||
    (isProd ? "https://erp.curatechpharma.com/api/auth/oauth/callback" : "http://localhost:3001/api/auth/oauth/callback");
  const allowed = getApprovedOAuthCallbacks();
  if (!allowed.includes(configured)) {
    throw new Error("Server OAUTH_CALLBACK_URL is not in exact pre-approved OAUTH_ALLOWED_CALLBACKS list.");
  }
  return configured;
}

/**
 * Validates post-login destination parameters ('next' / 'returnTo').
 * Strictly permits relative paths beginning with a single '/' (e.g. '/dashboard')
 * and blocks '//evil.com', '/\evil.com', external origins, and javascript: URIs.
 */
export function validatePostLoginRedirect(nextParam = "/dashboard") {
  if (!nextParam || typeof nextParam !== "string") return "/dashboard";
  const trimmed = nextParam.trim();
  // Decode check to catch %2f%2f or %5c bypasses
  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return "/dashboard";
  }

  for (const candidate of [trimmed, decoded]) {
    if (!candidate.startsWith("/")) return "/dashboard";
    if (candidate.startsWith("//") || candidate.startsWith("/\\")) return "/dashboard";
    if (/[\r\n\0]/.test(candidate)) return "/dashboard";
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) return "/dashboard";
  }

  return trimmed;
}

export function initiateOAuthFlow({ provider = "google", requestedRedirectUri = "", next = "/dashboard" } = {}) {
  const cleanProvider = String(provider).toLowerCase();
  if (!["google", "github"].includes(cleanProvider)) {
    const err = new Error("Unsupported OAuth provider.");
    err.statusCode = 400;
    throw err;
  }

  const hardcodedCallback = getHardcodedCallbackUrl();
  const approvedList = getApprovedOAuthCallbacks();

  // Reject any attempt to supply a dynamic/unauthorized redirect_uri
  if (requestedRedirectUri && !approvedList.includes(String(requestedRedirectUri).trim())) {
    const err = new Error("OAuth redirect_uri rejected: must match an exact pre-approved callback URL.");
    err.statusCode = 400;
    throw err;
  }

  const safeNext = validatePostLoginRedirect(next);
  const state = crypto.randomBytes(32).toString("base64url");
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");

  pkceStore.set(state, {
    codeVerifier,
    provider: cleanProvider,
    next: safeNext,
    expiresAt: Date.now() + 10 * 60 * 1000, // 10 min TTL
  });

  const cookieFlags = [
    `curatech_oauth_state=${encodeURIComponent(state)}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
    "Max-Age=600",
    process.env.NODE_ENV === "production" ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");

  const authorizeBase =
    cleanProvider === "google"
      ? "https://accounts.google.com/o/oauth2/v2/auth"
      : "https://github.com/login/oauth/authorize";

  const params = new URLSearchParams({
    client_id: process.env[`OAUTH_${cleanProvider.toUpperCase()}_CLIENT_ID`] || "unconfigured-client-id",
    redirect_uri: hardcodedCallback,
    response_type: "code",
    scope: cleanProvider === "google" ? "openid email profile" : "read:user user:email",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });

  return {
    authorizationUrl: `${authorizeBase}?${params.toString()}`,
    callbackUrl: hardcodedCallback,
    state,
    codeChallenge,
    safeNext,
    setCookieHeader: cookieFlags,
  };
}

export function verifyOAuthCallback(req, queryState = "") {
  const cookies = parseCookies(req);
  const cookieState = String(cookies.curatech_oauth_state || "");
  const providedState = String(queryState || "");

  if (!cookieState || !providedState) {
    const err = new Error("OAuth state validation failed: missing state token or HttpOnly cookie.");
    err.statusCode = 403;
    throw err;
  }

  const a = Buffer.from(cookieState);
  const b = Buffer.from(providedState);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    const err = new Error("OAuth state mismatch (possible CSRF / request tampering).");
    err.statusCode = 403;
    throw err;
  }

  const session = pkceStore.get(providedState);
  if (!session || Date.now() > session.expiresAt) {
    pkceStore.delete(providedState);
    const err = new Error("OAuth state session expired or already consumed.");
    err.statusCode = 403;
    throw err;
  }

  pkceStore.delete(providedState);
  return {
    provider: session.provider,
    codeVerifier: session.codeVerifier,
    safeNext: validatePostLoginRedirect(session.next),
  };
}
