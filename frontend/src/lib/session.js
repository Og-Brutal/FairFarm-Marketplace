"use client";

// Phase 1 mock session kept in sessionStorage (cleared when the tab closes).
// It holds no secrets — only display info. Real JWT/OTP auth arrives in Phase 2,
// and route protection will then be enforced by the backend, not the browser.

import { useSyncExternalStore } from "react";

const KEY = "ff_session";
const listeners = new Set();

// Demo accounts for the prototype (test values only, no real people).
export const DEMO_USERS = [
  {
    id: "farmer",
    name: "Ahmed Khan",
    email: "farmer@fairfarm.pk",
    phone: "03001234567",
    password: "Farmer@2026",
    role: "farmer",
    roleLabel: "Farmer",
    district: "Faisalabad",
    emoji: "👨‍🌾",
    available: true,
  },
  {
    id: "officer",
    name: "Tariq Mahmood",
    email: "officer@fairfarm.pk",
    phone: "03219988776",
    password: "Officer@2026",
    role: "officer",
    roleLabel: "Market Officer",
    district: "Faisalabad Market Board",
    emoji: "🛡️",
    available: false, // officer dashboard arrives in Phase 2
  },
];

function read() {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function emit() {
  listeners.forEach((l) => l());
}

// True after the user clicked Logout, so protected pages don't also redirect
// to /login while the navbar is already taking them to the home page.
let loggedOutByUser = false;
// Returns true once right after Logout, then resets, so later visits to a
// protected page while signed out still redirect to /login.
export function consumeUserLogout() {
  const v = loggedOutByUser;
  loggedOutByUser = false;
  return v;
}

export function signIn(user) {
  loggedOutByUser = false;
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ name: user.name, role: user.role, district: user.district }));
  } catch {}
  emit();
}

export function signOut() {
  loggedOutByUser = true;
  try {
    sessionStorage.removeItem(KEY);
  } catch {}
  emit();
}

function subscribe(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

// Returns undefined during SSR / before hydration, null when signed out,
// or the session object when signed in.
export function useSession() {
  const raw = useSyncExternalStore(subscribe, read, () => undefined);
  if (raw === undefined) return undefined;
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
