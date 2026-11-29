"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, BarChart3, ShieldCheck, Users } from "lucide-react";
import { homeFor, useSession } from "@/lib/session";

const STATS = [
  { icon: BarChart3, label: "Active Listings", value: "2,400+" },
  { icon: Users, label: "Verified Farmers", value: "850+" },
  { icon: ShieldCheck, label: "Transparent Prices", value: "100%" },
];

export default function Hero() {
  const session = useSession();

  return (
    <section className="relative flex min-h-screen items-center overflow-hidden pt-20">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -right-40 -top-40 h-[600px] w-[600px] rounded-full bg-sage-200/30 blur-3xl" />
        <div className="absolute -bottom-60 -left-40 h-[500px] w-[500px] rounded-full bg-sage-200/20 blur-3xl" />
        <div className="absolute right-1/4 top-1/2 h-[300px] w-[300px] rounded-full bg-farm-wheat/30 blur-2xl" />
        <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-sage-200/10 to-transparent" />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 md:py-20 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <motion.div initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.8, ease: "easeOut" }}>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="mb-6 inline-flex items-center gap-2 rounded-full bg-sage-200/40 px-4 py-2 text-sm font-medium text-olive-400"
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-rust-400" />
              Pakistan&apos;s Farmer Marketplace
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.7 }}
              className="mb-6 font-serif text-4xl leading-tight text-olive-400 sm:text-5xl lg:text-6xl"
            >
              Fair Prices. <span className="text-rust-400">Direct Markets.</span> Stronger Farmers.
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5, duration: 0.7 }}
              className="mb-8 max-w-lg text-lg leading-relaxed text-olive-400/70"
            >
              FairFarm connects verified farmers directly with buyers through transparent market pricing. List your crops,
              receive sealed bids, and get fair value for your harvest.
            </motion.p>

            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }} className="flex flex-wrap gap-4">
              {session ? (
                <Link href={homeFor(session.role)} className="ff-btn-primary text-base">
                  Enter Marketplace <ArrowRight size={18} />
                </Link>
              ) : (
                <Link href="/login" className="ff-btn-primary text-base">
                  Farmer Sign In / Register <ArrowRight size={18} />
                </Link>
              )}
              <a href="#how-it-works" className="ff-btn-outline text-base">How It Works</a>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.9 }}
              className="mt-12 flex flex-wrap gap-6 border-t border-sage-200 pt-8"
            >
              {STATS.map((s) => (
                <div key={s.label} className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sage-200/50">
                    <s.icon size={20} className="text-olive-400" />
                  </div>
                  <div>
                    <p className="font-semibold text-olive-400">{s.value}</p>
                    <p className="text-xs text-olive-400/50">{s.label}</p>
                  </div>
                </div>
              ))}
            </motion.div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, delay: 0.3 }}
            className="relative hidden items-center justify-center lg:flex"
          >
            <motion.div
              animate={{ y: [-8, 8, -8] }}
              transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
              className="relative z-10 flex justify-center"
            >
              <Image src="/logo.png" alt="FairFarm" width={320} height={320} priority className="h-80 w-80 object-contain drop-shadow-xl" />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 1.0 }}
              className="absolute right-8 top-8 z-20 rounded-xl border border-sage-100 bg-white px-4 py-3 shadow-lg"
            >
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-sage-200/50">
                  <ShieldCheck size={16} className="text-olive-400" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-olive-400">Verified Farmer</p>
                  <p className="text-[10px] text-olive-400/50">Trusted Marketplace</p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
