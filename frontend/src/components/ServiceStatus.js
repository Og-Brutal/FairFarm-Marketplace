"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { OFFLINE_MESSAGE } from "@/lib/api";

const RETRY_MS = 10_000;

// Failure handling: if the API (FastAPI) is unreachable, show one calm banner
// instead of broken pages. Public pages keep working with their own fallbacks;
// the banner checks /api/health every 10 s and disappears once it's back.
export default function ServiceStatus() {
  const [down, setDown] = useState(false);

  useEffect(() => {
    const onService = (e) => setDown(!e.detail.up);
    window.addEventListener("ff:service", onService);
    return () => window.removeEventListener("ff:service", onService);
  }, []);

  useEffect(() => {
    if (!down) return;
    const t = setInterval(async () => {
      try {
        const r = await fetch("/api/health", { cache: "no-store" });
        if (r.ok) setDown(false);
      } catch {
        // still down
      }
    }, RETRY_MS);
    return () => clearInterval(t);
  }, [down]);

  if (!down) return null;
  return (
    <div role="alert" className="fixed inset-x-0 bottom-0 z-[70] flex justify-center p-4">
      <div className="flex max-w-xl items-start gap-3 rounded-xl border border-rust-200 bg-rust-50 px-4 py-3 text-sm text-rust-600 shadow-lg">
        <WifiOff size={18} className="mt-0.5 shrink-0" />
        <p>
          {OFFLINE_MESSAGE} <span className="text-rust-500/80">We&apos;ll reconnect automatically.</span>
        </p>
      </div>
    </div>
  );
}
