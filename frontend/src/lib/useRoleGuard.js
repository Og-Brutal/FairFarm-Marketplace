"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { consumeUserLogout, homeFor, useSession } from "./session";

// Client-side redirect for protected pages. This is only for a smooth UX —
// the real access control is the backend answering 401/403 on every request.
export function useRoleGuard(role) {
  const session = useSession();
  const router = useRouter();

  useEffect(() => {
    if (session === null) {
      // right after Logout the navbar is already sending the user to /login
      if (!consumeUserLogout()) router.replace("/login");
    } else if (session && session.role !== role) {
      router.replace(homeFor(session.role));
    }
  }, [session, role, router]);

  return session && session.role === role ? session : null;
}
