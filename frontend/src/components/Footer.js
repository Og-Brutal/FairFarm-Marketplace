"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { Shield, ShoppingBasket, Users } from "lucide-react";

export default function Footer() {
  return (
    <footer className="relative mt-20">
      {/* organic wave on top */}
      <div className="absolute left-0 right-0 top-0 -translate-y-[99%] overflow-hidden">
        <svg viewBox="0 0 1440 120" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-auto w-full" preserveAspectRatio="none">
          <path
            d="M0 120L48 108C96 96 192 72 288 60C384 48 480 48 576 54C672 60 768 72 864 78C960 84 1056 84 1152 78C1248 72 1344 60 1392 54L1440 48V120H1392C1344 120 1248 120 1152 120C1056 120 960 120 864 120C768 120 672 120 576 120C480 120 384 120 288 120C192 120 96 120 48 120H0Z"
            fill="#555424"
          />
        </svg>
      </div>

      <div className="bg-olive-400 text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="grid grid-cols-1 gap-12 md:grid-cols-2 lg:grid-cols-4"
          >
            <div>
              <div className="mb-4 flex items-center gap-3">
                <Image src="/logo.png" alt="FairFarm" width={48} height={48} className="object-contain" />
                <span className="font-serif text-2xl text-sage-200">FairFarm</span>
              </div>
              <p className="text-sm leading-relaxed text-sage-200/70">
                Farmer Marketplace with Price Transparency. Connecting verified farmers directly with buyers for fair, transparent trade.
              </p>
            </div>

            <div>
              <h4 className="mb-4 flex items-center gap-2 font-semibold text-sage-200">
                <ShoppingBasket size={16} /> Platform
              </h4>
              <ul className="space-y-3 text-sm">
                <li><Link href="/farmer" className="text-sage-200/60 transition-colors hover:text-sage-200">Marketplace</Link></li>
                <li><Link href="/#how-it-works" className="text-sage-200/60 transition-colors hover:text-sage-200">How It Works</Link></li>
                <li><Link href="/#price-transparency" className="text-sage-200/60 transition-colors hover:text-sage-200">Price Transparency</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="mb-4 flex items-center gap-2 font-semibold text-sage-200">
                <Users size={16} /> For Users
              </h4>
              <ul className="space-y-3 text-sm text-sage-200/60">
                <li>For Farmers</li>
                <li>For Buyers</li>
                <li>Market Officers</li>
              </ul>
            </div>

            <div>
              <h4 className="mb-4 flex items-center gap-2 font-semibold text-sage-200">
                <Shield size={16} /> Trust &amp; Safety
              </h4>
              <ul className="space-y-3 text-sm text-sage-200/60">
                <li>Security</li>
                <li>Privacy Policy</li>
                <li>Terms of Service</li>
              </ul>
            </div>
          </motion.div>

          <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-sage-200/20 pt-8 sm:flex-row">
            <p className="text-sm text-sage-200/50">© 2026 FairFarm. All rights reserved.</p>
            <p className="text-xs text-sage-200/40">Phase 1 — Frontend Prototype</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
