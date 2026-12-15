export function fmtBytes(b: number | null | undefined, d = 1): string {
  if (b == null || Number.isNaN(b)) return "–";
  const u = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (Math.abs(b) >= 1024 && i < u.length - 1) {
    b /= 1024;
    i++;
  }
  return `${b.toFixed(i === 0 ? 0 : d)} ${u[i]}`;
}

export const fmtMiB = (m: number | null | undefined) => (m == null ? "–" : fmtBytes(m * 1048576));

export function fmtDur(s: number | null | undefined): string {
  if (s == null) return "–";
  s = Math.max(0, Math.round(s));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

export function untilText(iso?: string): string {
  if (!iso) return "–";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "–";
  const diff = (t - Date.now()) / 1000;
  if (diff > 3600 * 24 * 365) return "forever";
  if (diff < 0) return "expiring";
  return "in " + fmtDur(diff);
}

export function ago(iso?: string): string {
  const t = Date.parse(iso ?? "");
  if (Number.isNaN(t)) return "–";
  const s = (Date.now() - t) / 1000;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

export const pct = (a: number | null | undefined, b: number | null | undefined) => (a != null && b ? Math.min(100, (a / b) * 100) : 0);
export const level = (p: number, warn = 75, bad = 90) => (p >= bad ? "bad" : p >= warn ? "warn" : "");
export const fmtNum = (n: number | null | undefined) => (n == null ? "–" : Number(n).toLocaleString());

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const init: RequestInit = { method: opts.method ?? "GET", headers: {}, cache: "no-store" };
  if (opts.body !== undefined) {
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify(opts.body);
  }
  const r = await fetch(path, init);
  let data: any = null;
  try {
    data = await r.json();
  } catch {
    /* empty body */
  }
  if (!r.ok) {
    // session expired or first-login password change pending: send the browser to the right page
    if (typeof window !== "undefined" && !path.startsWith("/api/auth/")) {
      if (r.status === 401) window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
      else if (r.status === 403 && data?.code === "must_change") window.location.assign("/change-password");
    }
    throw new Error(data?.detail ?? `HTTP ${r.status}`);
  }
  return data as T;
}

export const instPath = (id: string, rest = "") => `/api/instances/${encodeURIComponent(id)}${rest}`;

/** Copy text to the clipboard. Browsers only offer the clipboard API on https:// and localhost, so
 *  plain http:// dashboards copy through a hidden text field. False if neither works. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(field);
    field.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      field.remove();
    }
  }
}

/** A duration in milliseconds: "340 ms", "2.1 s", "3m 5s". */
export function fmtMs(ms: number): string {
  if (ms < 1) return `${Math.round(ms * 1000)} µs`;
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;
}
