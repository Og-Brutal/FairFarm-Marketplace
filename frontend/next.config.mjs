/** @type {import('next').NextConfig} */

// FastAPI backend. The browser never calls it directly: every request goes to
// /api/* on this same origin and Next forwards it, so the auth cookie can be
// httpOnly + SameSite=Strict and no CORS is needed.
const BACKEND_URL = process.env.BACKEND_URL || "http://127.0.0.1:8000";
const isDev = process.env.NODE_ENV === "development";
// Set HTTPS=true when the site is served over HTTPS (e.g. a real domain). It turns on
// HSTS and upgrade-insecure-requests, which would break plain http://localhost.
const isHttps = process.env.HTTPS === "true";

// Content Security Policy. Pages are statically prerendered, so a per-request
// nonce isn't possible; Next's documented "without nonces" policy is used
// instead. It still blocks scripts/styles from other sites, plugins (<object>),
// <base> hijacking, posting forms elsewhere and being framed (clickjacking).
// The main XSS defence is that React escapes all user text and the app never
// uses dangerouslySetInnerHTML.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isHttps ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  ...(isHttps ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
];

const nextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/:path*` }];
  },
};

export default nextConfig;
