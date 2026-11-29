// Small fetch wrapper for the FairFarm API (proxied to FastAPI at /api/*).
// The JWT is an httpOnly cookie the browser sends automatically — this code
// never sees or stores it.
//
// It also broadcasts two app-wide signals as DOM events:
//   "ff:service"       { up: boolean }  — backend reachable or not (drives the outage banner)
//   "ff:unauthorized"                   — a protected call got 401 (session expired → sign in again)

export class ApiError extends Error {
  constructor(message, status, fields) {
    super(message);
    this.status = status;
    this.fields = fields || {};
  }
}

export const OFFLINE_MESSAGE = "The FairFarm service is temporarily unavailable. Please try again in a moment.";

function signal(name, detail) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(name, { detail }));
}

// Endpoints where 401 is an expected answer, not an expired session.
const AUTH_PATHS = ["/auth/login", "/auth/verify-otp", "/auth/resend-otp", "/auth/register", "/auth/me"];

export async function api(path, { method = "GET", body, signal: abort } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      signal: abort,
      credentials: "same-origin",
      headers: body !== undefined && !(body instanceof FormData) ? { "Content-Type": "application/json" } : undefined,
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
      cache: "no-store",
    });
  } catch (e) {
    if (e?.name === "AbortError") throw e;
    signal("ff:service", { up: false });
    throw new ApiError(OFFLINE_MESSAGE, 0);
  }

  let data = null;
  if (res.status !== 204) {
    try {
      data = await res.json();
    } catch {
      // non-JSON body (e.g. the proxy's error page when the backend is down)
    }
  }

  // The Next proxy answers 500/502/503/504 without our JSON when FastAPI is unreachable.
  if (res.status >= 500 && !data?.detail) {
    signal("ff:service", { up: false });
    throw new ApiError(OFFLINE_MESSAGE, res.status);
  }
  signal("ff:service", { up: true });

  if (res.status === 401 && !AUTH_PATHS.includes(path)) signal("ff:unauthorized");

  if (!res.ok) {
    const detail = typeof data?.detail === "string" ? data.detail : "Request failed. Please try again.";
    throw new ApiError(detail, res.status, data?.fields);
  }
  return data;
}

export const get = (path, opts) => api(path, { ...opts, method: "GET" });
export const post = (path, body, opts) => api(path, { ...opts, method: "POST", body });
export const put = (path, body, opts) => api(path, { ...opts, method: "PUT", body });
export const patch = (path, body, opts) => api(path, { ...opts, method: "PATCH", body });
export const del = (path, opts) => api(path, { ...opts, method: "DELETE" });
