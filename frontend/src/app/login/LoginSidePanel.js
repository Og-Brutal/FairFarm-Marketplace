"use client";

import Image from "next/image";
import { motion } from "framer-motion";

const STATS = [
  { val: "850+", label: "Farmers" },
  { val: "2.4k", label: "Listings" },
  { val: "₨12M", label: "Traded" },
];

export default function LoginSidePanel() {
  return (
    <div className="relative hidden items-center justify-center overflow-hidden bg-olive-400 lg:flex lg:w-1/2">
      <div className="absolute -left-20 -top-20 h-96 w-96 rounded-full bg-sage-200/10" />
      <div className="absolute -bottom-32 -right-32 h-[500px] w-[500px] rounded-full bg-sage-200/5" />
      <div className="absolute right-10 top-1/4 h-64 w-64 rounded-full bg-rust-400/5" />

      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.3, duration: 0.6 }}
        className="relative z-10 px-12 text-center"
      >
        <Image src="/logo.png" alt="FairFarm" width={192} height={192} priority className="mx-auto mb-8 h-48 w-48 object-contain" />
        <h2 className="mb-4 font-serif text-3xl text-sage-200">Welcome Back, Farmer</h2>
        <p className="mx-auto max-w-sm text-sage-200/60">
          Access your marketplace, manage your listings, and track your bids — all in one place.
        </p>

        <div className="mt-12 flex justify-center gap-8">
          {STATS.map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6 + i * 0.1 }}
              className="text-center"
            >
              <p className="text-2xl font-bold text-sage-200">{s.val}</p>
              <p className="text-xs text-sage-200/50">{s.label}</p>
            </motion.div>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
