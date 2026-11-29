"use client";

import Image from "next/image";
import { useEffect } from "react";
import { motion } from "framer-motion";

// Shown once per full page load (not on client-side navigation back to "/").
let shown = false;

export default function SplashScreen() {
  useEffect(() => {
    shown = true;
  }, []);
  if (shown) return null;

  return (
    <motion.div
      className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center overflow-hidden bg-farm-cream"
      initial={{ opacity: 1 }}
      animate={{ opacity: 0 }}
      transition={{ duration: 0.5, delay: 2.2 }}
      aria-hidden="true"
    >
      <div className="absolute inset-0">
        <motion.div
          className="absolute -right-20 -top-20 h-96 w-96 rounded-full bg-sage-200/20"
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 1.2, ease: "easeOut" }}
        />
        <motion.div
          className="absolute -bottom-32 -left-32 h-[500px] w-[500px] rounded-full bg-sage-200/15"
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 1.4, ease: "easeOut", delay: 0.2 }}
        />
      </div>

      <div className="relative flex flex-col items-center">
        <motion.div
          className="absolute inset-0 flex items-center justify-center"
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: [0, 0.3, 0.1], scale: [0.8, 1.2, 1.15] }}
          transition={{ duration: 1.5, delay: 0.8, ease: "easeOut" }}
        >
          <div className="h-72 w-72 rounded-full bg-sage-200/30 blur-xl md:h-80 md:w-80" />
        </motion.div>
        <motion.div
          className="relative z-10"
          initial={{ opacity: 0, scale: 0.7, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.3, ease: [0.25, 0.46, 0.45, 0.94] }}
        >
          <Image src="/logo.png" alt="" width={256} height={256} priority className="h-56 w-56 object-contain md:h-64 md:w-64" />
        </motion.div>
        <motion.div
          className="mt-6 h-0.5 bg-gradient-to-r from-transparent via-olive-400/40 to-transparent"
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 120, opacity: 1 }}
          transition={{ duration: 0.6, delay: 1.2 }}
        />
      </div>
    </motion.div>
  );
}
