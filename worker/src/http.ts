// Security headers, JSON helper, CORS, fetch with timeout and a small in-isolate rate limiter.
export const PAGE_CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:",
  "connect-src 'self'", "font-src 'self'", "base-uri 'none'", "object-src 'none'",
  "frame-ancestors 'none'", "form-action 'none'", "upgrade-insecure-requests",
].join("; ");
/** API responses and SVG badges never need to run or load anything. */
export const API_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

const BASE_HEADERS: Record<string, string> = {
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  "cross-origin-opener-policy": "same-origin",
};

/** Page/asset headers: same-origin resources only. */
export function withPageHeaders(res: Response): Response {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(BASE_HEADERS)) out.headers.set(k, v);
  out.headers.set("content-security-policy", PAGE_CSP);
  out.headers.set("cross-origin-resource-policy", "same-origin");
  return out;
}

/** Public read API headers: any site may read (no credentials) and embed the badge. */
export function withApiHeaders(res: Response): Response {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(BASE_HEADERS)) out.headers.set(k, v);
  out.headers.set("content-security-policy", API_CSP);
  out.headers.set("cross-origin-resource-policy", "cross-origin");
  out.headers.set("access-control-allow-origin", "*");
  out.headers.set("access-control-allow-methods", "GET, HEAD, OPTIONS");
  out.headers.set("access-control-allow-headers", "content-type");
  out.headers.set("access-control-expose-headers", "x-ratelimit-limit, x-ratelimit-remaining, retry-after");
  out.headers.set("access-control-max-age", "86400");
  return out;
}

export const json = (body: unknown, status = 200, extra: Record<string, string> = {}): Response =>
  withApiHeaders(new Response(JSON.stringify(body, null, 2), {
    status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra },
  }));

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export async function fetchWithTimeout(f: typeof fetch, url: string, init: RequestInit = {}, ms = 10000): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try { return await f(url, { ...init, signal: ctl.signal }); } finally { clearTimeout(t); }
}

/** Fixed-window limiter per key, per isolate. A first line of defence on the free plan. */
export class RateLimiter {
  private hits = new Map<string, { n: number; start: number }>();
  readonly limit: number;
  private windowMs: number;
  constructor(limit: number, windowMs: number) { this.limit = limit; this.windowMs = windowMs; }
  /** Returns remaining requests in the window, or -1 when over the limit. */
  take(key: string, now = Date.now()): { ok: boolean; remaining: number; retryAfter: number } {
    let h = this.hits.get(key);
    if (!h || now - h.start >= this.windowMs) {
      if (this.hits.size > 5000) this.hits.clear();
      h = { n: 0, start: now };
      this.hits.set(key, h);
    }
    h.n++;
    const retryAfter = Math.max(1, Math.ceil((h.start + this.windowMs - now) / 1000));
    return { ok: h.n <= this.limit, remaining: Math.max(0, this.limit - h.n), retryAfter };
  }
}
