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
  loggedOutByUser = false;
  setUser(me);
}

// True after the user clicked Logout, so protected pages don't also redirect
// to /login a second time while the navbar is already taking them there.
let loggedOutByUser = false;
// Returns true once right after Logout, then resets, so later visits to a
// protected page while signed out still redirect to /login.
export function consumeUserLogout() {
  const v = loggedOutByUser;
  loggedOutByUser = false;
  return v;
}

export async function signOut() {
  loggedOutByUser = true;
  try {
    await post("/auth/logout");
  } catch {
    // even if the request fails, forget the user locally
  }
  setUser(null);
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

export const homeFor = (role) => (role === "officer" ? "/officer" : "/farmer");
