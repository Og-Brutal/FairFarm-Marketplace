"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Activity, TrendingDown, TrendingUp } from "lucide-react";
import { MARKET_ACTIVITY } from "@/lib/mockData";

export default function MarketActivity() {
  const [prices, setPrices] = useState(MARKET_ACTIVITY);

  // Simulated small price movements every 4s (mock data for the prototype)
  useEffect(() => {
    const t = setInterval(() => {
      setPrices((prev) =>
        prev.map((item) => {
          const next = Math.max(1, Math.round(item.price + (Math.random() - 0.5) * item.price * 0.01));
          const change = +(((next - item.price) / item.price) * 100 + item.change).toFixed(1);
          return { ...item, price: next, change };
        })
      );
    }, 4000);
    return () => clearInterval(t);
  }, []);

  return (
    <section className="bg-olive-400/5 py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="mb-6 flex items-center gap-3">
          <Activity size={20} className="text-rust-400" />
          <h3 className="text-sm font-semibold uppercase tracking-wider text-olive-400">Market Activity</h3>
          <span className="text-xs text-olive-400/40">Mock data for prototype</span>
        </motion.div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
          {prices.map((item, i) => (
            <motion.div
              key={item.crop}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.1 }}
              whileHover={{ y: -4, boxShadow: "0 8px 25px rgba(85,84,36,0.1)" }}
              className="cursor-default rounded-xl border border-sage-100 bg-white p-4"
            >
              <div className="mb-2 flex items-center gap-2">
                <span className="text-2xl">{item.icon}</span>
                <span className="text-sm font-semibold text-olive-400">{item.crop}</span>
              </div>
              <motion.p key={item.price} initial={{ opacity: 0.5 }} animate={{ opacity: 1 }} className="text-lg font-bold text-olive-400">
                Rs. {item.price.toLocaleString("en-PK")}
              </motion.p>
              <p className="text-xs text-olive-400/50">per {item.unit}</p>
              <div className={`mt-2 flex items-center gap-1 text-xs font-medium ${item.change >= 0 ? "text-green-600" : "text-red-500"}`}>
                {item.change >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                {item.change >= 0 ? "+" : ""}
                {item.change}%
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
