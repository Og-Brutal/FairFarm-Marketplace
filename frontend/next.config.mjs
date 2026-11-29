/** @type {import('next').NextConfig} */

// FastAPI backend. The browser never calls it directly: every request goes to
// /api/* on this same origin and Next forwards it, so the auth cookie can be
// httpOnly + SameSite=Strict and no CORS is needed.
const BACKEND_URL = process.env.BACKEND_URL || "http://127.0.0.1:8000";

const nextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/:path*` }];
  },
};

export default nextConfig;
