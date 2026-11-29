"use client";

import { useSyncExternalStore } from "react";

// One shared 1-second clock for the whole app. Returns null on the server and
// during hydration so server HTML never contains a timestamp that would differ
// from the browser's (hydration mismatch). See docs/PHASE1.md → Testing & Debugging.

let now = null;
let startedAt = null;
let timer = null;
const listeners = new Set();

function subscribe(cb) {
  listeners.add(cb);
  if (!timer) {
    timer = setInterval(() => {
      now = Date.now();
      listeners.forEach((l) => l());
    }, 1000);
  }
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0) {
      clearInterval(timer);
      timer = null;
    }
  };
}

function getSnapshot() {
  if (now === null) {
    now = Date.now();
    startedAt = now;
  }
  return now;
}

export function useClock() {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

// Time the clock first started in this tab — used as the base for sample deadlines.
export function clockStart() {
  return startedAt;
}
