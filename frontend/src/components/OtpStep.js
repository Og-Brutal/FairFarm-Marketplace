"use client";

import { useEffect, useRef, useState } from "react";

const LEN = 6;
const MAX_ATTEMPTS = 3;
const RESEND_SECONDS = 30;

function newCode() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return String(n).padStart(LEN, "0");
}

// Interaction: 6-box OTP input with auto-advance, paste support,
// limited attempts and a resend cooldown. The code is generated in the
// browser and shown as a mock SMS — Phase 2 moves this to the server.
export default function OtpStep({ phone, onVerified, onCancel }) {
  // this step only renders after a user action, never on the server, so crypto is available
  const [code, setCode] = useState(newCode);
  const [digits, setDigits] = useState(Array(LEN).fill(""));
  const [attempts, setAttempts] = useState(0);
  const [cooldown, setCooldown] = useState(RESEND_SECONDS);
  const [error, setError] = useState("");
  const boxes = useRef([]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const locked = attempts >= MAX_ATTEMPTS;

  function setDigit(i, v) {
    const d = v.replace(/\D/g, "");
    if (d.length > 1) {
      // pasted full code
      const next = d.slice(0, LEN).split("");
      setDigits([...next, ...Array(LEN - next.length).fill("")]);
      boxes.current[Math.min(next.length, LEN - 1)]?.focus();
      return;
    }
    const next = [...digits];
    next[i] = d;
    setDigits(next);
    if (d && i < LEN - 1) boxes.current[i + 1]?.focus();
  }

  function onKeyDown(i, e) {
    if (e.key === "Backspace" && !digits[i] && i > 0) boxes.current[i - 1]?.focus();
  }

  function verify(e) {
    e.preventDefault();
    if (locked) return;
    const entered = digits.join("");
    if (entered.length !== LEN) return setError("Enter all 6 digits.");
    if (entered === code) return onVerified();
    const used = attempts + 1;
    setAttempts(used);
    setDigits(Array(LEN).fill(""));
    boxes.current[0]?.focus();
    setError(used >= MAX_ATTEMPTS ? "Too many wrong codes. Request a new code." : `Wrong code. ${MAX_ATTEMPTS - used} attempt(s) left.`);
  }

  function resend() {
    setCode(newCode());
    setAttempts(0);
    setDigits(Array(LEN).fill(""));
    setError("");
    setCooldown(RESEND_SECONDS);
    boxes.current[0]?.focus();
  }

  const masked = phone ? `${phone.slice(0, 4)}•••••${phone.slice(-2)}` : "";

  return (
    <form onSubmit={verify} className="space-y-5">
      <div>
        <h2 className="font-serif text-3xl">Verify your phone</h2>
        <p className="mt-1 text-sm text-olive-300">We sent a 6-digit code to {masked}.</p>
      </div>

      {code && (
        <div className="rounded-lg border border-dashed border-olive-200 bg-olive-50 px-4 py-3 text-sm text-olive-400">
          <span className="font-semibold">Mock SMS (dev only):</span> your FairFarm code is{" "}
          <span className="font-mono font-bold tracking-widest">{code}</span>
        </div>
      )}

      <div className="flex justify-between gap-2">
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => (boxes.current[i] = el)}
            value={d}
            onChange={(e) => setDigit(i, e.target.value)}
            onKeyDown={(e) => onKeyDown(i, e)}
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            maxLength={LEN}
            disabled={locked}
            autoFocus={i === 0}
            aria-label={`Digit ${i + 1}`}
            className="h-14 w-full rounded-lg border border-neutral-200 bg-white text-center text-2xl font-semibold focus:border-sage-300 focus:outline-none focus:ring-2 focus:ring-sage-200 disabled:bg-farm-sand"
          />
        ))}
      </div>

      {error && <p className="text-sm text-rust-400" role="alert">{error}</p>}

      <button type="submit" className="ff-btn-primary w-full" disabled={locked}>Verify code</button>

      <div className="flex items-center justify-between text-sm">
        <button type="button" onClick={onCancel} className="text-olive-300 hover:text-rust-400">← Back</button>
        <button type="button" onClick={resend} disabled={cooldown > 0} className="font-medium text-rust-400 disabled:text-neutral-300">
          {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
        </button>
      </div>
    </form>
  );
}
