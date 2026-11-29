"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { get } from "@/lib/api";
import { CROPS } from "@/lib/options";

const POINTS = 8;

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-sage-100 bg-white px-4 py-3 shadow-lg">
      <p className="text-sm font-medium text-olive-400">{label}</p>
      <p className="text-lg font-bold text-rust-400">Rs. {payload[0].value.toLocaleString("en-PK")}</p>
      <p className="text-xs text-olive-400/50">avg. of {payload[0].payload.n} district{payload[0].payload.n === 1 ? "" : "s"} · per 40kg</p>
    </div>
  );
}

// Group published entries by day and average across districts → one point per day.
function toSeries(entries) {
  const byDay = new Map();
  for (const e of entries) {
    const day = e.published_at.slice(0, 10);
    const bucket = byDay.get(day) || [];
    bucket.push(e.price);
    byDay.set(day, bucket);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .slice(-POINTS)
    .map(([day, prices]) => ({
      label: new Date(`${day}T00:00:00Z`).toLocaleDateString("en-PK", { day: "numeric", month: "short", timeZone: "UTC" }),
      price: Math.round(prices.reduce((s, p) => s + p, 0) / prices.length),
      n: prices.length,
    }));
}

export default function PriceTransparency() {
  const [crop, setCrop] = useState("Wheat");
  const [history, setHistory] = useState({}); // crop -> entries | "error"

  useEffect(() => {
    if (history[crop]) return;
    const ctrl = new AbortController();
    get(`/prices/history?crop=${encodeURIComponent(crop)}&limit=200`, { signal: ctrl.signal })
      .then((rows) => setHistory((h) => ({ ...h, [crop]: rows })))
      .catch((e) => e.name !== "AbortError" && setHistory((h) => ({ ...h, [crop]: "error" })));
    return () => ctrl.abort();
  }, [crop, history]);

  const entries = history[crop];
  const data = useMemo(() => (Array.isArray(entries) ? toSeries(entries) : []), [entries]);
  const latest = data.at(-1)?.price;
  const previous = data.at(-2)?.price;
  const change = latest && previous ? (((latest - previous) / previous) * 100).toFixed(1) : null;
  const up = Number(change) > 0;

  return (
    <section id="price-transparency" className="relative scroll-mt-20 overflow-hidden bg-farm-cream py-20 md:py-28">
      <div className="absolute -left-20 -top-20 h-80 w-80 rounded-full bg-sage-200/20 blur-3xl" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="mb-12 text-center">
          <span className="mb-3 inline-block text-sm font-semibold uppercase tracking-wider text-rust-400">Transparency</span>
          <h2 className="mb-4 font-serif text-3xl text-olive-400 sm:text-4xl lg:text-5xl">Price History &amp; Trends</h2>
          <p className="mx-auto max-w-2xl text-olive-400/60">
            Track reference prices across major crops. Market officers publish verified prices to help farmers make informed decisions.
          </p>
          <p className="mt-2 text-xs text-olive-400/50">Published history is append-only — past prices can never be edited.</p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.2 }}
          className="rounded-2xl border border-sage-100 bg-white p-6 shadow-sm md:p-8"
        >
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Choose crop">
              {CROPS.map((c) => (
                <motion.button
                  key={c}
                  role="tab"
                  aria-selected={crop === c}
                  onClick={() => setCrop(c)}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                    crop === c ? "bg-olive-400 text-white shadow-md" : "bg-sage-200/30 text-olive-400 hover:bg-sage-200/50"
                  }`}
                >
                  {c}
                </motion.button>
              ))}
            </div>
            {latest != null && (
              <div className="text-right">
                <p className="text-2xl font-bold text-olive-400">Rs. {latest.toLocaleString("en-PK")}</p>
                <div
                  className={`flex items-center justify-end gap-1 text-sm font-medium ${
                    change == null || Number(change) === 0 ? "text-olive-400/50" : up ? "text-green-600" : "text-red-500"
                  }`}
                >
                  {change == null || Number(change) === 0 ? <Minus size={14} /> : up ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                  {change == null ? "first published price" : `${up ? "+" : ""}${change}% since last update`}
                </div>
              </div>
            )}
          </div>

          <div className="h-64 sm:h-80">
            {entries === "error" ? (
              <p className="flex h-full items-center justify-center text-sm text-olive-400/60">Price history is unavailable right now.</p>
            ) : !entries ? (
              <div className="h-full animate-pulse rounded-xl bg-farm-sand" />
            ) : data.length === 0 ? (
              <p className="flex h-full items-center justify-center text-sm text-olive-400/60">No prices published for {crop} yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
                  <defs>
                    <linearGradient id="priceGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#853D25" stopOpacity={0.15} />
                      <stop offset="95%" stopColor="#853D25" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D1E2C4" strokeOpacity={0.5} />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#555424", fontSize: 13 }} />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#555424", fontSize: 12 }}
                    tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v)}
                    domain={[(min) => Math.floor(min * 0.97), (max) => Math.ceil(max * 1.03)]}
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="price"
                    stroke="#853D25"
                    strokeWidth={3}
                    fill="url(#priceGradient)"
                    dot={{ fill: "#853D25", strokeWidth: 2, r: 5, stroke: "#fff" }}
                    activeDot={{ r: 7, fill: "#853D25", stroke: "#fff", strokeWidth: 3 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
