"use client";

import { useEffect, useRef, useState } from "react";

const LEN = 6;
const RESEND_SECONDS = 30;

// 6-box OTP input with auto-advance and paste support. The code is generated,
// hashed, rate-limited and checked by the server; in development the API also
// returns it (dev_otp) so it can be shown here as a stand-in for the SMS.
export default function OtpStep({ challenge, onVerify, onResend, onCancel }) {
  const [digits, setDigits] = useState(Array(LEN).fill(""));
  const [cooldown, setCooldown] = useState(RESEND_SECONDS);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState(false);
  const boxes = useRef([]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  function setDigit(i, v) {
    const d = v.replace(/\D/g, "");
    if (d.length > 1) {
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

  async function verify(e) {
    e.preventDefault();
    if (locked || busy) return;
    const code = digits.join("");
    if (code.length !== LEN) return setError("Enter all 6 digits.");
    setBusy(true);
    setError("");
    try {
      await onVerify(code);
    } catch (err) {
      setError(err.message);
      if (err.status === 429 || err.status === 400 && /expired/i.test(err.message)) setLocked(true);
      setDigits(Array(LEN).fill(""));
      boxes.current[0]?.focus();
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError("");
    try {
      await onResend();
      setLocked(false);
      setDigits(Array(LEN).fill(""));
      setCooldown(RESEND_SECONDS);
      boxes.current[0]?.focus();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form onSubmit={verify} className="space-y-5">
      <div>
        <h2 className="font-serif text-3xl text-olive-400">Verify your email</h2>
        <p className="mt-1 text-sm text-olive-400/60">We sent a 6-digit code to {challenge.sent_to}. Check your inbox (and spam folder).</p>
      </div>

      {challenge.dev_otp && (
        <div className="rounded-lg border border-dashed border-olive-200 bg-olive-50 px-4 py-3 text-sm text-olive-400">
          <span className="font-semibold">Development mode:</span> your FairFarm code is{" "}
          <span className="font-mono font-bold tracking-widest">{challenge.dev_otp}</span>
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

      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}

      <button type="submit" className="ff-btn-primary w-full" disabled={locked || busy}>
        {busy ? "Checking…" : "Verify code"}
      </button>

      <div className="flex items-center justify-between text-sm">
        <button type="button" onClick={onCancel} className="text-olive-400/70 hover:text-rust-400">← Back</button>
        <button type="button" onClick={resend} disabled={cooldown > 0} className="font-medium text-rust-400 disabled:text-neutral-300">
          {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
        </button>
      </div>
    </form>
  );
}
