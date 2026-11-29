"use client";

// Who is signed in, as reported by the backend (GET /api/auth/me).
// Only display info { name, role, status, district } is kept, in memory —
// nothing goes to localStorage/sessionStorage and the JWT stays in an
// httpOnly cookie the page can't read. The server enforces every permission;
// this store only drives the UI.

import { useSyncExternalStore } from "react";
import { get, post } from "./api";

let user; // undefined = not loaded yet, null = signed out, object = signed in
let loading = null;
const listeners = new Set();

function emit() {
  listeners.forEach((l) => l());
}

function setUser(next) {
  user = next;
  emit();
}

export function refreshSession() {
  if (!loading) {
    loading = get("/auth/me")
      .then((me) => setUser(me))
      .catch(() => setUser(null))
      .finally(() => {
        loading = null;
      });
  }
  return loading;
}

// Called right after the backend accepted the OTP and set the cookie.
export function setSignedIn(me) {
  setUser(me);
}

// Logout: the server clears the cookie, then a full page load to /login throws
// away everything this tab still holds in memory (listings, farmer records,
// form drafts, the router cache) so nothing from the old session can show up
// for the next person using the same browser.
export async function signOut() {
  try {
    await post("/auth/logout");
  } catch {
    // even if the request fails, the reload below forgets the user locally
  }
  window.location.replace("/login");
}

// A protected request answered 401 (e.g. the 30-minute token expired):
// treat the user as signed out so the route guard sends them to /login.
if (typeof window !== "undefined") {
  window.addEventListener("ff:unauthorized", () => {
    if (user) setUser(null);
  });
}

function subscribe(cb) {
  listeners.add(cb);
  if (user === undefined) refreshSession();
  return () => listeners.delete(cb);
}

// undefined while loading (and during SSR), null when signed out, else the user.
export function useSession() {
  return useSyncExternalStore(subscribe, () => user, () => undefined);
}

export const homeFor = (role) => ({ officer: "/officer", buyer: "/buyer" })[role] || "/farmer";
