"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { LogOut, Menu, User, X } from "lucide-react";
import { homeFor, signOut, useSession } from "@/lib/session";

const ROLE_NAMES = { farmer: "Farmer", buyer: "Buyer", officer: "Market Officer" };

// Which landing section is in view (scroll-spy). Only used on "/".
function useActiveSection(enabled) {
  const [active, setActive] = useState("home");
  useEffect(() => {
    if (!enabled) return;
    const onScroll = () => {
      const how = document.getElementById("how-it-works");
      const price = document.getElementById("price-transparency");
      const y = window.scrollY;
      if (price && y >= price.offsetTop - 220) setActive("price-transparency");
      else if (how && y >= how.offsetTop - 220) setActive("how-it-works");
      else setActive("home");
    };
    const raf = requestAnimationFrame(onScroll);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
    };
  }, [enabled]);
  return active;
}

export default function Navbar() {
  const pathname = usePathname();
  const session = useSession();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const section = useActiveSection(pathname === "/");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    const raf = requestAnimationFrame(onScroll);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const active =
    pathname === "/" ? section
    : pathname === "/officer/prices" ? "prices"
    : pathname === "/officer" ? "officer"
    : pathname === "/farmer" ? "farmer"
    : pathname === "/buyer" ? "buyer"
    : "";

  // Signed-in users only see their own app links; the landing-page links are for visitors.
  const links = session
    ? session.role === "officer"
      ? [
          { id: "officer", label: "Officer Dashboard", href: "/officer" },
          { id: "prices", label: "Price Board", href: "/officer/prices" },
        ]
      : session.role === "buyer"
        ? [{ id: "buyer", label: "Marketplace", href: "/buyer" }]
        : [{ id: "farmer", label: "Farmer Dashboard", href: "/farmer" }]
    : [
        { id: "home", label: "Home", href: "/" },
        { id: "how-it-works", label: "How It Works", href: "/#how-it-works" },
        { id: "price-transparency", label: "Price Transparency", href: "/#price-transparency" },
      ];
  const homeHref = session ? homeFor(session.role) : "/";

  function handleLogout() {
    setMobileOpen(false);
    signOut(); // clears the cookie, then reloads /login so no old state survives
  }

  const linkCls = (id) =>
    `relative text-sm font-medium transition-colors hover:text-rust-400 ${
      active === id ? "font-semibold text-rust-400" : "text-olive-400"
    }`;

  return (
    <>
      <motion.nav
        initial={{ y: -100 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className={`fixed left-0 right-0 top-0 z-40 transition-[background-color,box-shadow] duration-300 ${
          scrolled ? "border-b border-sage-100 bg-white/90 shadow-sm backdrop-blur-md" : "bg-transparent"
        }`}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between md:h-20">
            <Link href={homeHref} className="group flex items-center gap-2">
              <Image src="/logo.png" alt="FairFarm" width={48} height={48} className="h-10 w-10 object-contain md:h-12 md:w-12" priority />
              <span className="font-serif text-xl text-olive-400 transition-colors group-hover:text-rust-400 md:text-2xl">
                FairFarm
              </span>
            </Link>

            <div className="hidden items-center gap-8 md:flex">
              {links.map((l) => (
                <div key={l.id} className="relative py-1">
                  <Link href={l.href} className={linkCls(l.id)}>
                    {l.label}
                    {active === l.id && (
                      <motion.div
                        layoutId="navbar-indicator"
                        className="absolute -bottom-1 left-0 right-0 h-0.5 rounded-full bg-rust-400"
                        transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      />
                    )}
                  </Link>
                </div>
              ))}
            </div>

            <div className="hidden items-center gap-3 md:flex">
              {session ? (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2 rounded-full border border-sage-200 bg-sage-200/40 px-3 py-1.5 text-sm text-olive-400">
                    <div className="flex h-6 w-6 items-center justify-center rounded-full bg-rust-400 text-white">
                      <User size={14} />
                    </div>
                    <span className="font-semibold">{session.name}</span>
                    <span className="rounded bg-white px-2 py-0.5 text-[11px] font-medium text-rust-400">{ROLE_NAMES[session.role]}</span>
                  </div>
                  <button onClick={handleLogout} className="flex items-center gap-1 text-sm font-medium text-rust-400 transition-colors hover:text-rust-500">
                    <LogOut size={16} /> Logout
                  </button>
                </div>
              ) : (
                <Link href="/login" className="ff-btn-primary !px-5 !py-2.5 text-sm">
                  Sign In (Demo Roles)
                </Link>
              )}
            </div>

            <button onClick={() => setMobileOpen((o) => !o)} aria-label="Toggle menu" className="p-2 text-olive-400 transition-colors hover:text-rust-400 md:hidden">
              {mobileOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>
      </motion.nav>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-30 bg-black/20 backdrop-blur-sm md:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 25, stiffness: 200 }}
            className="fixed bottom-0 right-0 top-0 z-50 w-72 bg-white shadow-xl md:hidden"
          >
            <div className="p-6">
              <div className="mb-8 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Image src="/logo.png" alt="FairFarm" width={32} height={32} />
                  <span className="font-serif text-lg text-olive-400">FairFarm</span>
                </div>
                <button onClick={() => setMobileOpen(false)} aria-label="Close menu" className="p-2 text-olive-400 hover:text-rust-400">
                  <X size={20} />
                </button>
              </div>

              <div className="flex flex-col gap-4">
                {links.map((l, i) => (
                  <motion.div key={l.id} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.1 }}>
                    <Link
                      href={l.href}
                      onClick={() => setMobileOpen(false)}
                      className={`block rounded-lg px-4 py-3 text-base font-medium transition-colors ${
                        active === l.id ? "bg-sage-200/30 font-semibold text-rust-400" : "text-olive-400 hover:bg-sage-200/20"
                      }`}
                    >
                      {l.label}
                    </Link>
                  </motion.div>
                ))}
              </div>

              <div className="mt-8 border-t border-sage-100 pt-6">
                {session ? (
                  <div className="space-y-4">
                    <div className="flex items-center gap-3 px-4">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-sage-200">
                        <User size={18} className="text-olive-400" />
                      </div>
                      <div>
                        <p className="font-medium text-olive-400">{session.name}</p>
                        <p className="text-xs font-medium text-rust-400">{ROLE_NAMES[session.role]}</p>
                      </div>
                    </div>
                    <button onClick={handleLogout} className="ff-btn-outline w-full text-sm">
                      <LogOut size={16} /> Logout
                    </button>
                  </div>
                ) : (
                  <Link href="/login" onClick={() => setMobileOpen(false)} className="ff-btn-primary w-full text-sm">
                    Sign In (Demo Roles)
                  </Link>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
