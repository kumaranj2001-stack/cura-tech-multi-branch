/**
 * Native Desktop Bridge (Tauri 2.0)
 * Communicates with the Rust WebView container when CuraTech runs inside
 * the installed native desktop client, while degrading cleanly in web browsers.
 */

export interface DesktopRuntimeInfo {
  platform: string;
  arch: string;
  version: string;
  native_print_supported: boolean;
}

type TauriInvokeFn = <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;

declare global {
  interface Window {
    __TAURI__?: {
      core?: {
        invoke?: TauriInvokeFn;
      };
    };
    __TAURI_INTERNALS__?: unknown;
  }
}

function getTauriInvoke(): TauriInvokeFn | null {
  if (typeof window === "undefined") return null;
  const invoke = window.__TAURI__?.core?.invoke;
  return typeof invoke === "function" ? invoke : null;
}

/** True when running inside the compiled Tauri native desktop WebView. */
export function isNativeDesktop(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.__TAURI_INTERNALS__ || getTauriInvoke());
}

/** Fetches OS, CPU architecture, and installed desktop version from Rust. */
export async function getDesktopRuntimeInfo(): Promise<DesktopRuntimeInfo | null> {
  const invoke = getTauriInvoke();
  if (!invoke) return null;
  try {
    return await invoke<DesktopRuntimeInfo>("get_desktop_info");
  } catch {
    return null;
  }
}

/**
 * Triggers native WebView OS print spooling when running inside the desktop client,
 * falling back cleanly to `window.print()` on browsers or if native print rejects.
 */
export async function nativeSilentPrint(): Promise<{
  ok: boolean;
  mode: "tauri" | "browser";
  message: string;
}> {
  const invoke = getTauriInvoke();
  if (invoke) {
    try {
      const result = await invoke<string>("silent_print");
      return {
        ok: true,
        mode: "tauri",
        message: result || "Dispatched to OS print spooler",
      };
    } catch {
      window.print();
      return {
        ok: true,
        mode: "browser",
        message: "Opened fallback print dialog",
      };
    }
  }

  window.print();
  return {
    ok: true,
    mode: "browser",
    message: "Opened print dialog",
  };
}
