// Small fetch wrapper for the FairFarm API (proxied to FastAPI at /api/*).
// The JWT is an httpOnly cookie the browser sends automatically — this code
// never sees or stores it.

export class ApiError extends Error {
  constructor(message, status, fields) {
    super(message);
    this.status = status;
    this.fields = fields || {};
  }
}

const OFFLINE_MESSAGE = "The FairFarm service is temporarily unavailable. Please try again in a moment.";

export async function api(path, { method = "GET", body, signal } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      signal,
      credentials: "same-origin",
      headers: body !== undefined && !(body instanceof FormData) ? { "Content-Type": "application/json" } : undefined,
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
      cache: "no-store",
    });
  } catch (e) {
    if (e?.name === "AbortError") throw e;
    throw new ApiError(OFFLINE_MESSAGE, 0);
  }

  if (res.status === 204) return null;

  let data = null;
  try {
    data = await res.json();
  } catch {
    // non-JSON (e.g. proxy error page when the backend is down)
  }

  if (!res.ok) {
    if (res.status >= 500 && !data?.detail) throw new ApiError(OFFLINE_MESSAGE, res.status);
    const detail = typeof data?.detail === "string" ? data.detail : "Request failed. Please try again.";
    throw new ApiError(detail, res.status, data?.fields);
  }
  return data;
}

export const get = (path, opts) => api(path, { ...opts, method: "GET" });
export const post = (path, body, opts) => api(path, { ...opts, method: "POST", body });
