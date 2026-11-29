"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Activity, Minus, TrendingDown, TrendingUp } from "lucide-react";
import { get } from "@/lib/api";
import { CROP_ICONS } from "@/lib/options";

export default function MarketActivity() {
  const [prices, setPrices] = useState(null); // null = loading
  const [error, setError] = useState(false);

  // Latest reference prices published by market officers (public endpoint)
  useEffect(() => {
    const ctrl = new AbortController();
    get("/prices/latest", { signal: ctrl.signal })
      .then(setPrices)
      .catch((e) => e.name !== "AbortError" && setError(true));
    return () => ctrl.abort();
  }, []);

  const updated = prices?.length ? new Date(Math.max(...prices.map((p) => Date.parse(p.updated_at)))) : null;

  return (
    <section className="bg-olive-400/5 py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="mb-6 flex flex-wrap items-center gap-3">
          <Activity size={20} className="text-rust-400" />
          <h3 className="text-sm font-semibold uppercase tracking-wider text-olive-400">Market Activity</h3>
          <span className="text-xs text-olive-400/50">
            {updated
              ? `Official reference prices · updated ${updated.toLocaleDateString("en-PK", { day: "numeric", month: "short" })}`
              : "Official reference prices"}
          </span>
        </motion.div>

        {error ? (
          <p className="rounded-xl border border-dashed border-neutral-200 bg-white p-6 text-center text-sm text-olive-400/60">
            Live prices are unavailable right now. Please check back shortly.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {(prices || Array.from({ length: 6 }, () => null)).map((item, i) =>
              item ? (
                <motion.div
                  key={item.crop}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.08 }}
                  whileHover={{ y: -4, boxShadow: "0 8px 25px rgba(85,84,36,0.1)" }}
                  className="cursor-default rounded-xl border border-sage-100 bg-white p-4"
                >
                  <div className="mb-2 flex items-center gap-2">
                    <span className="text-2xl">{CROP_ICONS[item.crop] || "🌱"}</span>
                    <span className="truncate text-sm font-semibold text-olive-400">{item.crop}</span>
                  </div>
                  <p className="text-lg font-bold text-olive-400">Rs. {item.price.toLocaleString("en-PK")}</p>
                  <p className="text-xs text-olive-400/50">per 40kg · {item.districts} district{item.districts === 1 ? "" : "s"}</p>
                  <Change pct={item.change_pct} />
                </motion.div>
              ) : (
                <div key={i} className="h-[132px] animate-pulse rounded-xl border border-sage-100 bg-white/70" />
              )
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function Change({ pct }) {
  if (pct == null || pct === 0) {
    return (
      <div className="mt-2 flex items-center gap-1 text-xs font-medium text-olive-400/50">
        <Minus size={12} /> no change
      </div>
    );
  }
  const up = pct > 0;
  return (
    <div className={`mt-2 flex items-center gap-1 text-xs font-medium ${up ? "text-green-600" : "text-red-500"}`}>
      {up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
      {up ? "+" : ""}
      {pct}%
    </div>
  );
}
