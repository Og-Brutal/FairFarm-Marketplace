"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { TrendingDown, TrendingUp } from "lucide-react";
import { MONTHLY_PRICE_HISTORY, MONTH_LABELS } from "@/lib/mockData";

const CROPS = Object.keys(MONTHLY_PRICE_HISTORY);

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-sage-100 bg-white px-4 py-3 shadow-lg">
      <p className="text-sm font-medium text-olive-400">{label}</p>
      <p className="text-lg font-bold text-rust-400">Rs. {payload[0].value.toLocaleString("en-PK")}</p>
      <p className="text-xs text-olive-400/50">per 40kg</p>
    </div>
  );
}

export default function PriceTransparency() {
  const [crop, setCrop] = useState("Wheat");
  const data = MONTHLY_PRICE_HISTORY[crop].map((price, i) => ({ month: MONTH_LABELS[i], price }));
  const latest = data[data.length - 1].price;
  const previous = data[data.length - 2].price;
  const change = (((latest - previous) / previous) * 100).toFixed(1);
  const up = Number(change) >= 0;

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
          <p className="mt-2 text-xs text-olive-400/40">Mock data for Phase 1 prototype</p>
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
            <div className="text-right">
              <p className="text-2xl font-bold text-olive-400">Rs. {latest.toLocaleString("en-PK")}</p>
              <div className={`flex items-center justify-end gap-1 text-sm font-medium ${up ? "text-green-600" : "text-red-500"}`}>
                {up ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                {up ? "+" : ""}
                {change}% from last month
              </div>
            </div>
          </div>

          <div className="h-64 sm:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
                <defs>
                  <linearGradient id="priceGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#853D25" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#853D25" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#D1E2C4" strokeOpacity={0.5} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#555424", fontSize: 13 }} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#555424", fontSize: 12 }}
                  tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v)}
                  domain={["dataMin - 300", "dataMax + 300"]}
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
          </div>
        </motion.div>
      </div>
    </section>
  );
}
