"use client";

import { useRef } from "react";
import { motion, useInView } from "framer-motion";
import { Gavel, Trophy, Truck, Wheat } from "lucide-react";

const STEPS = [
  { num: "01", title: "Farmer Lists Crop", desc: "Verified farmers list their harvest with quantity, quality, and minimum acceptable price.", icon: Wheat, color: "bg-sage-200", iconColor: "text-olive-400" },
  { num: "02", title: "Buyers Place Sealed Bids", desc: "Registered buyers submit confidential bids. No buyer sees another's offer — ensuring fairness.", icon: Gavel, color: "bg-rust-50", iconColor: "text-rust-400" },
  { num: "03", title: "Highest Valid Bid Wins", desc: "When bidding ends, the highest bid meeting the minimum price wins automatically.", icon: Trophy, color: "bg-farm-wheat", iconColor: "text-olive-400" },
  { num: "04", title: "Order & Delivery", desc: "Winning bid becomes an order. Transport providers handle pickup and delivery tracking.", icon: Truck, color: "bg-sage-200", iconColor: "text-olive-400" },
];

export default function HowItWorks() {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-100px" });

  return (
    <section id="how-it-works" className="relative scroll-mt-20 overflow-hidden py-20 md:py-28">
      <div className="absolute right-0 top-0 h-72 w-72 rounded-full bg-sage-200/15 blur-3xl" />
      <div className="absolute bottom-0 left-0 h-96 w-96 rounded-full bg-farm-wheat/10 blur-3xl" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="mb-16 text-center">
          <span className="mb-3 inline-block text-sm font-semibold uppercase tracking-wider text-rust-400">The Journey</span>
          <h2 className="mb-4 font-serif text-3xl text-olive-400 sm:text-4xl lg:text-5xl">How FairFarm Works</h2>
          <p className="mx-auto max-w-2xl text-olive-400/60">
            From listing to delivery — a transparent process designed to protect farmers and ensure fair market prices.
          </p>
        </motion.div>

        <div ref={ref} className="relative">
          {/* connecting line (desktop) */}
          <div className="absolute bottom-0 left-1/2 top-0 hidden w-px -translate-x-1/2 md:block">
            <motion.div
              className="w-full rounded-full bg-gradient-to-b from-sage-300 via-rust-400/30 to-sage-300"
              initial={{ height: 0 }}
              animate={inView ? { height: "100%" } : {}}
              transition={{ duration: 1.5, ease: "easeOut" }}
            />
          </div>

          <div className="space-y-12 md:space-y-0">
            {STEPS.map((s, i) => {
              const left = i % 2 === 0;
              return (
                <motion.div
                  key={s.num}
                  initial={{ opacity: 0, y: 40 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-50px" }}
                  transition={{ delay: i * 0.15, duration: 0.6 }}
                  className="relative md:grid md:grid-cols-2 md:items-center md:gap-16 md:py-12"
                >
                  <motion.div
                    className="absolute left-1/2 z-10 hidden h-12 w-12 -translate-x-1/2 items-center justify-center rounded-full border-4 border-sage-300 bg-white md:flex"
                    initial={{ scale: 0 }}
                    whileInView={{ scale: 1 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.2 + 0.3, type: "spring" }}
                  >
                    <span className="text-sm font-bold text-rust-400">{s.num}</span>
                  </motion.div>

                  <div className={left ? "md:pr-16 md:text-right" : "md:col-start-2 md:pl-16"}>
                    <div className={`ff-card max-w-md p-6 md:p-8 ${left ? "md:ml-auto" : ""}`}>
                      <div className={`mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl ${s.color}`}>
                        <s.icon size={28} className={s.iconColor} />
                      </div>
                      <span className="block text-xs font-bold uppercase tracking-wider text-rust-400">Step {s.num}</span>
                      <h3 className="mb-3 mt-1 font-serif text-xl text-olive-400 md:text-2xl">{s.title}</h3>
                      <p className="text-sm leading-relaxed text-olive-400/60">{s.desc}</p>
                    </div>
                  </div>
                  {left && <div className="hidden md:block" />}
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
