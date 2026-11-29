"use client";

import { useEffect } from "react";
import { CalendarDays, Clock, Gavel, MapPin, Scale, Tag, X } from "lucide-react";
import Countdown from "@/components/Countdown";
import { CROP_ICONS } from "@/lib/options";

const HOUR = 60 * 60 * 1000;

// open | ending | sold | ended | cancelled — computed from the server's status and deadline
export function listingState(l, now) {
  if (l.status === "SOLD") return "sold";
  if (l.status === "CANCELLED") return "cancelled";
  if (l.status === "EXPIRED") return "ended";
  const end = Date.parse(l.ends_at);
  if (end <= now) return "ended";
  if (end - now < 2 * HOUR) return "ending";
  return "open";
}

export const STATE_BADGE = {
  open: { label: "Open", cls: "bg-emerald-50 text-emerald-700" },
  ending: { label: "Ending soon", cls: "bg-amber-50 text-amber-700" },
  sold: { label: "Sold", cls: "bg-olive-400 text-white" },
  ended: { label: "Ended", cls: "bg-neutral-100 text-olive-300" },
  cancelled: { label: "Cancelled", cls: "bg-neutral-100 text-olive-300 line-through" },
};

const UNIT_SHORT = { "40kg (maund)": "40kg", "100kg bag": "100kg bag", tonne: "tonne" };
const rs = (n) => `Rs. ${n.toLocaleString("en-PK")}`;

function CropIcon({ l, size }) {
  const box = size === "lg" ? "h-14 w-14 text-4xl" : "h-12 w-12 text-3xl";
  if (l.has_photo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- served by our API with an access check
      <img src={`/api/listings/${l.id}/photo`} alt="" className={`${box} shrink-0 rounded-xl object-cover`} />
    );
  }
  return (
    <span className={`${box} flex shrink-0 items-center justify-center`} aria-hidden="true">
      {CROP_ICONS[l.crop] || "🌱"}
    </span>
  );
}

function Badge({ state }) {
  const b = STATE_BADGE[state];
  return <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${b.cls}`}>{b.label}</span>;
}

// Compact card used in the farmer dashboard and the buyer marketplace.
// Clicking it opens ListingDetailModal.
export function ListingCard({ l, now, refPrice, onOpen, tag }) {
  const state = listingState(l, now);
  const live = state === "open" || state === "ending";
  const ref = refPrice && l.unit === "40kg (maund)" ? refPrice.price : null;

  return (
    <button
      type="button"
      onClick={() => onOpen(l)}
      className="group flex w-full flex-col rounded-2xl border border-sage-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-sage-300 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-rust-400"
      aria-label={`${l.crop} listing L-${l.id}, view details`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <CropIcon l={l} />
          <div className="min-w-0">
            <h3 className="truncate font-serif text-xl text-olive-400">{l.crop}</h3>
            <p className="text-sm text-olive-200">{l.district}-{l.id}</p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Badge state={state} />
          {tag && <span className="rounded-full bg-rust-50 px-2.5 py-0.5 text-[11px] font-semibold text-rust-400">{tag}</span>}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 text-sm text-olive-300">
        <div className="flex items-center gap-2"><Scale size={15} className="shrink-0" /><span>{l.quantity} × {UNIT_SHORT[l.unit] || l.unit}</span></div>
        <div className="flex items-center gap-2"><MapPin size={15} className="shrink-0" /><span>{l.district}</span></div>
        <div className="flex items-center gap-2"><Tag size={15} className="shrink-0" /><span>Grade {l.grade}</span></div>
        <div className="flex items-center gap-2"><Gavel size={15} className="shrink-0" /><span>{l.bid_count} bid{l.bid_count === 1 ? "" : "s"}</span></div>
      </div>

      <div className="mt-4 flex items-end justify-between border-t border-sage-100 pt-4">
        <div>
          <p className="text-xs text-olive-200">Min Price</p>
          <p className="font-serif text-2xl text-olive-400">
            {rs(l.min_price)} <span className="font-sans text-sm text-olive-200">/{UNIT_SHORT[l.unit] || l.unit}</span>
          </p>
        </div>
        {ref != null && (
          <div className="text-right">
            <p className="text-xs text-olive-200">Ref. Price</p>
            <p className="font-semibold text-rust-400">{rs(ref)}</p>
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between text-sm">
        <span className="text-olive-200">{live ? "Ends in" : "Status"}</span>
        {live ? (
          <span className="flex items-center gap-1.5">
            <Clock size={15} className="text-rust-400" />
            <Countdown endsAt={Date.parse(l.ends_at)} now={now} units />
          </span>
        ) : (
          <span className="font-medium text-olive-300">{state === "sold" ? "Sold" : state === "cancelled" ? "Cancelled" : "Bidding closed"}</span>
        )}
      </div>
    </button>
  );
}

function Tile({ Icon, label, children }) {
  return (
    <div className="rounded-xl bg-farm-sand/70 p-4">
      <p className="flex items-center gap-1.5 text-xs text-olive-200"><Icon size={14} /> {label}</p>
      <p className="mt-1 font-semibold text-olive-400">{children}</p>
    </div>
  );
}

// Full details of one listing. `children` holds the role-specific part
// (bid button for buyers, winner / edit / cancel for farmers).
export function ListingDetailModal({ l, now, refPrice, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const state = listingState(l, now);
  const live = state === "open" || state === "ending";
  const ref = refPrice && l.unit === "40kg (maund)" ? refPrice.price : null;
  const fmtDate = (d) => new Date(d).toLocaleDateString("en-CA"); // 2026-09-29

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-farm-soil/50 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="listing-title" className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white shadow-xl sm:rounded-3xl">
        <div className="flex items-center justify-between gap-3 border-b border-sage-100 px-6 py-5">
          <div className="flex items-center gap-4">
            <CropIcon l={l} size="lg" />
            <div>
              <h2 id="listing-title" className="font-serif text-2xl text-olive-400">{l.crop}</h2>
              <p className="text-sm text-olive-200">L-{l.id}</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-olive-300 hover:bg-farm-sand"><X size={20} /></button>
        </div>

        <div className="space-y-4 p-6">
          <div className="flex items-center justify-between">
            <Badge state={state} />
            {live ? (
              <span className="flex items-center gap-1.5"><Clock size={15} className="text-rust-400" /><Countdown endsAt={Date.parse(l.ends_at)} now={now} units /></span>
            ) : (
              <span className="text-sm text-olive-300">Bidding closed</span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Tile Icon={Scale} label="Quantity">{l.quantity} × {l.unit}</Tile>
            <Tile Icon={Tag} label="Quality">Grade {l.grade}</Tile>
            <Tile Icon={MapPin} label="District">{l.district}</Tile>
            <Tile Icon={Gavel} label="Total Bids">{l.bid_count}</Tile>
          </div>

          <div className="rounded-xl bg-farm-sand/70 p-5">
            <p className="font-semibold text-olive-400">Pricing</p>
            <div className="mt-3 flex items-end justify-between">
              <div>
                <p className="text-xs text-olive-200">Minimum Price</p>
                <p className="font-serif text-3xl text-olive-400">
                  {rs(l.min_price)} <span className="font-sans text-sm text-olive-200">/{UNIT_SHORT[l.unit] || l.unit}</span>
                </p>
              </div>
              {ref != null && (
                <div className="text-right">
                  <p className="text-xs text-olive-200">Reference Price</p>
                  <p className="text-xl font-bold text-rust-400">{rs(ref)}</p>
                </div>
              )}
            </div>
            {l.highest_bid != null && (
              <p className="mt-3 border-t border-sage-200 pt-3 text-sm text-olive-400">
                {l.status === "SOLD" ? "Winning bid" : "Highest bid"}: <b className="text-rust-400">{rs(l.highest_bid)}</b>
              </p>
            )}
            {live && <p className="mt-3 text-xs text-olive-200">🔒 Bid amounts stay sealed until the deadline.</p>}
          </div>

          {/* farmer-written text: rendered as plain text, never as HTML */}
          {l.description && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-olive-200">Description</p>
              <p className="mt-1 whitespace-pre-line break-words text-sm text-olive-400/80">{l.description}</p>
            </div>
          )}

          {children}

          <p className="flex items-center gap-2 text-sm text-olive-200">
            <CalendarDays size={15} />
            {l.created_at ? `Listed on ${fmtDate(l.created_at)}` : `Bidding closes on ${fmtDate(l.ends_at)}`}
          </p>
        </div>
      </div>
    </div>
  );
}
