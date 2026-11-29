"use client";

import { useEffect, useRef, useState } from "react";
import { Lock } from "lucide-react";
import Countdown from "@/components/Countdown";
import { del, put } from "@/lib/api";

// Place, change or withdraw one sealed bid. Every rule (minimum price, deadline,
// verified buyer) is checked again by the server; this form only gives quick feedback.
export default function BidModal({ listing, refPrice, now, onClose, onSaved }) {
  const [amount, setAmount] = useState(listing.my_bid ? String(listing.my_bid) : "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef(null);

  // focus the amount field once, on open — not on every parent re-render (the
  // shared 1-second clock re-renders the parent, which would steal focus back)
  useEffect(() => {
    input.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  const value = Number(amount.trim());
  const valid = /^\d+$/.test(amount.trim()) && value >= listing.min_price && value <= 10_000_000;
  const total = valid ? value * listing.quantity : null;

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (!/^\d+$/.test(amount.trim())) return setError("Enter your bid in whole rupees.");
    if (value < listing.min_price) return setError(`Your bid must be at least Rs ${listing.min_price.toLocaleString("en-PK")}.`);
    if (value > 10_000_000) return setError("That amount is too large.");
    if (!window.confirm(`Submit a sealed bid of Rs ${value.toLocaleString("en-PK")} per ${listing.unit}?`)) return;
    setBusy(true);
    setError("");
    try {
      const updated = await put(`/market/listings/${listing.id}/bid`, { amount: value });
      onSaved(updated, listing.my_bid ? "Your bid was updated." : "Your sealed bid was placed.");
    } catch (err) {
      setError(err.fields?.amount || err.message);
    } finally {
      setBusy(false);
    }
  }

  async function withdraw() {
    if (!window.confirm("Withdraw your bid on this listing?")) return;
    setBusy(true);
    try {
      await del(`/market/listings/${listing.id}/bid`);
      onSaved({ ...listing, my_bid: null, bid_count: Math.max(0, listing.bid_count - 1) }, "Your bid was withdrawn.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-farm-soil/50 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="bid-title" className="w-full max-w-md rounded-t-2xl bg-white p-6 shadow-xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="bid-title" className="font-serif text-3xl text-olive-400">{listing.my_bid ? "Change your bid" : "Place a sealed bid"}</h2>
            <p className="text-sm text-olive-400/60">
              {listing.crop} · {listing.quantity} × {listing.unit} · Grade {listing.grade} · {listing.district}
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-2xl leading-none text-olive-300 hover:bg-farm-sand">×</button>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-y-2 rounded-lg bg-farm-sand px-4 py-3 text-sm">
          <dt className="text-olive-400/70">Farmer&apos;s minimum</dt>
          <dd className="text-right font-semibold">Rs {listing.min_price.toLocaleString("en-PK")}</dd>
          {refPrice && listing.unit === "40kg (maund)" && (
            <>
              <dt className="text-olive-400/70">Mandi reference</dt>
              <dd className="text-right font-semibold">Rs {refPrice.price.toLocaleString("en-PK")}</dd>
            </>
          )}
          <dt className="text-olive-400/70">Bidding closes in</dt>
          <dd className="text-right"><Countdown endsAt={Date.parse(listing.ends_at)} now={now} /></dd>
        </dl>

        <form onSubmit={submit} noValidate className="mt-5 space-y-3">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-olive-400">Your price (Rs per {listing.unit})</span>
            <input
              ref={input}
              className={`ff-input text-lg ${error ? "border-red-400" : ""}`}
              inputMode="numeric"
              maxLength={8}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={String(listing.min_price)}
            />
          </label>
          {total != null && (
            <p className="text-sm text-olive-400/70">
              Total for {listing.quantity} {listing.unit}: <b className="text-olive-400">Rs {total.toLocaleString("en-PK")}</b>
            </p>
          )}
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" role="alert">{error}</p>}

          <p className="flex items-start gap-1.5 text-xs text-olive-400/60">
            <Lock size={12} className="mt-0.5 shrink-0" />
            Bids are sealed: nobody — not the farmer, other buyers or officers — sees any amount before the deadline. The highest
            bid at or above the minimum wins; the farmer&apos;s contact is then shared with the winner only.
          </p>

          <div className="flex gap-3 pt-1">
            {listing.my_bid ? (
              <button type="button" onClick={withdraw} disabled={busy} className="ff-btn-outline flex-1">Withdraw</button>
            ) : (
              <button type="button" onClick={onClose} disabled={busy} className="ff-btn-outline flex-1">Cancel</button>
            )}
            <button className="ff-btn-primary flex-1" disabled={busy}>{busy ? "Saving…" : listing.my_bid ? "Update bid" : "Place bid"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
