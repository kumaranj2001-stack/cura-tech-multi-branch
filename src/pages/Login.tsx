import React, { Suspense, lazy, useState } from "react";
import { useStore } from "../store/store";
import { useTheme } from "../store/theme";
import { Button, Input, Label, PasswordInput } from "../components/ui";
import { sanitizeUsername, sanitizePassword } from "../utils/security";
import { Activity, ShieldCheck, Network, UserRound, Lock, Loader2, Moon, Sun, ClipboardCheck, Phone, MessageCircle } from "lucide-react";
import logoUrl from "../assets/logo.png";

const Privacy = lazy(() => import("./Privacy"));

const Login: React.FC = () => {
  const { login, cloudReady, cloudError, cloudSyncing } = useStore();
  const { theme, toggle } = useTheme();
  const [u, setU] = useState("");
  const [p, setP] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setLoading(true);
    setTimeout(() => {
      const r = login(sanitizeUsername(u), sanitizePassword(p));
      if (!r.ok) setErr(r.message || "Login failed");
      setLoading(false);
    }, 150);
  };

  const cloudState = cloudError ? "error" : cloudSyncing ? "syncing" : cloudReady ? "ready" : "connecting";

  if (showPrivacy) {
    return (
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-100 dark:bg-slate-900 text-sm text-slate-600">Loading Privacy Policy...</div>}>
        <Privacy onBack={() => setShowPrivacy(false)} />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-100 dark:bg-slate-900 transition-colors">
      {/* Brand panel */}
      <aside className="hidden lg:flex w-[44%] xl:w-[40%] flex-col justify-between bg-slate-900 dark:bg-slate-950 text-white p-10 border-r border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center overflow-hidden">
            <img src={logoUrl} alt="CuraTech Pharmacy Management System logo" width={40} height={22} decoding="async" className="w-10 h-10 object-contain" />
          </div>
          <div>
            <div className="text-lg font-extrabold tracking-tight leading-none">
              CURA<span className="text-sky-400">TECH</span>
            </div>
            <div className="text-[11px] text-slate-300 tracking-wide mt-0.5">PHARMACY ERP</div>
          </div>
        </div>

        <div className="space-y-6">
          <h1 className="text-4xl xl:text-5xl font-extrabold tracking-tight leading-[1.08]">
            Every branch.<br />Every batch.<br />
            <span className="text-sky-400">One console.</span>
          </h1>

          {/* System vitals card */}
          <div className="rounded-lg border border-slate-700 bg-slate-800/70 p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold tracking-widest text-slate-300 mb-2">
              <span className="flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-emerald-400" /> SYSTEM VITALS
              </span>
              <span className="flex items-center gap-1.5">
                <span className={`w-1.5 h-1.5 rounded-full ${cloudState === "ready" ? "bg-emerald-400" : cloudState === "error" ? "bg-rose-400" : "bg-amber-400"}`} />
                {cloudState === "ready" ? "CLOUD LIVE" : cloudState === "error" ? "CLOUD ERROR" : "CONNECTING"}
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Real-time branch inventory synchronization, GST invoice compliance, and role-based audit controls.
            </p>
          </div>

          <ul className="space-y-2.5 text-sm text-slate-200">
            <li className="flex items-center gap-2.5">
              <Network className="w-4 h-4 text-sky-400 shrink-0" />
              <span>Multi-branch &amp; single-store live inventory sync</span>
            </li>
            <li className="flex items-center gap-2.5">
              <ClipboardCheck className="w-4 h-4 text-sky-400 shrink-0" />
              <span>Goods Receipt Note verification &amp; batch expiry control</span>
            </li>
            <li className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0" />
              <span>Signed session tokens &amp; immutable audit logging</span>
            </li>
          </ul>
        </div>

        <div className="text-xs text-slate-300">
          &copy; {new Date().getFullYear()} CuraTech Pharmacy Management System
        </div>
      </aside>

      {/* Form panel */}
      <main className="relative flex-1 flex items-center justify-center p-6">
        <button
          type="button"
          onClick={toggle}
          aria-label={theme === "light" ? "Switch to Dark Mode" : "Switch to Light Mode"}
          className="absolute top-4 right-4 w-10 h-10 rounded-lg flex items-center justify-center bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors"
          title={theme === "light" ? "Switch to Dark Mode" : "Switch to Light Mode"}
        >
          {theme === "light" ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
        </button>

        <div className="w-full max-w-sm">
          {/* Mobile brand */}
          <div className="lg:hidden flex items-center gap-3 mb-7">
            <div className="w-12 h-12 rounded-lg bg-slate-50 ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-slate-600 flex items-center justify-center overflow-hidden">
              <img src={logoUrl} alt="CuraTech Pharmacy Management System logo" width={40} height={22} decoding="async" className="w-10 h-10 object-contain" />
            </div>
            <div>
              <div className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                CURA<span className="text-sky-700 dark:text-sky-400">TECH</span>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300">Pharmacy Management System</div>
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-300 dark:border-slate-700 p-6 sm:p-7">
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Sign in</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 mb-6">Access your pharmacy console</p>

            <form onSubmit={submit} className="space-y-4">
              <div>
                <Label htmlFor="login-username">Username</Label>
                <div className="relative">
                  <UserRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
                  <Input
                    id="login-username"
                    autoComplete="username"
                    className="pl-9"
                    value={u}
                    onChange={(e) => setU(e.target.value)}
                    placeholder="Enter username"
                    autoFocus
                    required
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="login-password">Password</Label>
                <PasswordInput
                  id="login-password"
                  autoComplete="current-password"
                  leftIcon={<Lock className="w-4 h-4" />}
                  value={p}
                  onChange={(e) => setP(e.target.value)}
                  placeholder="Enter password"
                  required
                />
              </div>

              {cloudState === "connecting" && (
                <div className="text-amber-800 dark:text-amber-200 text-sm bg-amber-50 dark:bg-amber-900/30 border border-amber-300 dark:border-amber-800 rounded-lg px-3 py-2">
                  Connecting to Firebase cloud data...
                </div>
              )}
              {cloudState === "syncing" && (
                <div className="text-amber-800 dark:text-amber-200 text-sm bg-amber-50 dark:bg-amber-900/30 border border-amber-300 dark:border-amber-800 rounded-lg px-3 py-2">
                  Syncing cloud data...
                </div>
              )}
              {cloudError && (
                <div className="text-rose-700 dark:text-rose-300 text-sm bg-rose-50 dark:bg-rose-900/30 border border-rose-300 dark:border-rose-800 rounded-lg px-3 py-2">
                  Firebase connection error: {cloudError}
                </div>
              )}
              {err && (
                <div className="text-rose-700 dark:text-rose-300 text-sm bg-rose-50 dark:bg-rose-900/30 border border-rose-300 dark:border-rose-800 rounded-lg px-3 py-2">
                  {err}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={loading || (!cloudReady && !cloudError)}>
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {loading ? "Signing in..." : !cloudReady && !cloudError ? "Connecting..." : "Sign In"}
              </Button>
            </form>
          </div>

          <div className="text-center text-xs text-slate-600 dark:text-slate-300 mt-5 space-y-2">
            <p>
              Session ends automatically on window close ·{" "}
              <button
                type="button"
                onClick={() => setShowPrivacy(true)}
                className="underline underline-offset-2 font-medium text-sky-700 dark:text-sky-400 hover:text-sky-800 transition-colors"
              >
                Privacy Policy
              </button>
            </p>
            <div className="flex items-center justify-center gap-4">
              <a
                href="tel:+918940712139"
                className="inline-flex items-center gap-1 hover:text-sky-700 dark:hover:text-sky-400 underline underline-offset-2"
              >
                <Phone className="w-3.5 h-3.5" /> +91 89407 12139
              </a>
              <a
                href="https://wa.me/918940712139?text=Hello%20CuraTech%20Support%2C%20I%20need%20help%20signing%20in."
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline underline-offset-2 font-medium"
              >
                <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Support
              </a>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Login;
