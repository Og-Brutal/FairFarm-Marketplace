"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

// Every page starts at the top. Next.js only scrolls to "the first visible page
// element"; our dashboards first render a short loading state and the navbar is
// fixed, so it could land on the footer instead.
export default function ScrollToTop() {
  const pathname = usePathname();
  useEffect(() => {
    if (!window.location.hash) window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);
  return null;
}
