"use client";

import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, Clock, Lock, Phone, RefreshCw, Trophy } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Countdown from "@/components/Countdown";
import AddListingModal from "./AddListingModal";
import EditListingModal from "./EditListingModal";
import { formatPhone } from "@/lib/validation";
import { useRoleGuard } from "@/lib/useRoleGuard";
import { useClock } from "@/lib/useClock";
import { get, post } from "@/lib/api";

const HOUR = 60 * 60 * 1000;

function statusOf(l, now) {
  if (l.status === "SOLD") return "sold";
  if (l.status === "CANCELLED") return "cancelled";
  if (l.status === "EXPIRED") return "ended";
  const end = Date.parse(l.ends_at);
  if (end <= now) return "ended";
  if (end - now < 2 * HOUR) return "ending";
  return "open";
}

const STATUS = {
  open: { label: "Open", cls: "bg-sage-100 text-olive-400" },
  ending: { label: "Ending soon", cls: "bg-rust-50 text-rust-400" },
  sold: { label: "Sold", cls: "bg-olive-50 text-olive-500" },
  ended: { label: "Ended — no valid bid", cls: "bg-neutral-100 text-olive-300" },
  cancelled: { label: "Cancelled", cls: "bg-neutral-100 text-olive-300 line-through" },
};

const FILTERS = [["all", "All"], ["open", "Open"], ["ending", "Ending soon"], ["sold", "Sold"], ["ended", "Ended"], ["cancelled", "Cancelled"]];

export default function FarmerDashboard() {
  const session = useRoleGuard("farmer");
  const now = useClock();
  const [profile, setProfile] = useState(null);
  const [listings, setListings] = useState(null); // null = loading
  const [refPrices, setRefPrices] = useState({}); // crop -> latest reference price
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const [toast, setToast] = useState(null);

  // Profile (masked), own listings and reference prices all come from the API.
  useEffect(() => {
    if (!session) return;
    const ctrl = new AbortController();
    const opts = { signal: ctrl.signal };
    get("/users/me", opts).then(setProfile).catch(() => {});
    get("/listings/mine", opts)
      .then(setListings)
      .catch((e) => e.name !== "AbortError" && setLoadError(e.message));
    get("/prices/latest", opts)
      .then((rows) => setRefPrices(Object.fromEntries(rows.map((r) => [r.crop, r]))))
      .catch(() => {});
    return () => ctrl.abort();
  }, [session]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  function reload() {
    setLoadError("");
    get("/listings/mine").then(setListings).catch((e) => setLoadError(e.message));
  }

  const visible = useMemo(() => {
    if (now === null || !listings) return [];
    const q = query.trim().toLowerCase();
    return listings.filter((l) => {
      const st = statusOf(l, now);
      const matchQ = !q || l.crop.toLowerCase().includes(q) || l.district.toLowerCase().includes(q) || `l-${l.id}`.includes(q);
      return matchQ && (filter === "all" || st === filter);
    });
  }, [listings, query, filter, now]);

  if (!session || now === null) {
    return <div className="flex min-h-screen items-center justify-center text-olive-300">Loading your dashboard…</div>;
  }

  const all = listings || [];
  const active = all.filter((l) => ["open", "ending"].includes(statusOf(l, now)));
  const stats = [
    { label: "Active listings", value: active.length },
    { label: "Sealed bids received", value: active.reduce((s, l) => s + l.bid_count, 0) },
    { label: "Sold", value: all.filter((l) => l.status === "SOLD").length },
    { label: "Ending in < 2h", value: all.filter((l) => statusOf(l, now) === "ending").length },
  ];

  function onCreated(listing) {
    setListings((prev) => [listing, ...(prev || [])]);
    setAdding(false);
    setToast({ kind: "ok", text: `${listing.crop} listing published.` });
  }

  async function cancel(l) {
    if (!window.confirm(`Cancel your ${l.crop} listing (L-${l.id})? This cannot be undone.`)) return;
    try {
      const updated = await post(`/listings/${l.id}/cancel`);
      setListings((prev) => prev.map((x) => (x.id === l.id ? updated : x)));
      setToast({ kind: "ok", text: "Listing cancelled." });
    } catch (e) {
      setToast({ kind: "error", text: e.message });
    }
  }

  return (
    <>
      <Navbar />
      <main className="section-padding w-full flex-1 pb-10 pt-28">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-olive-200">Farmer · {session.district}</p>
            <h1 className="font-serif text-4xl">Assalam-o-Alaikum, {session.name.split(" ")[0]}</h1>
          </div>
          <button
            onClick={() => setAdding(true)}
            disabled={session.status !== "VERIFIED"}
            title={session.status !== "VERIFIED" ? "Available once a market officer verifies your account" : undefined}
            className="ff-btn-primary"
          >
            + New crop listing
          </button>
        </div>

        {session.status !== "VERIFIED" && (
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-farm-wheat bg-farm-wheat/40 px-4 py-3 text-sm text-farm-soil">
            <Clock size={18} className="mt-0.5 shrink-0 text-rust-400" />
            <p>
              Your account is <b>pending verification</b>. A market officer is checking your CNIC — you can list crops once
              you are verified.
            </p>
          </div>
        )}

        {profile && (
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-sage-100 bg-white px-5 py-3 text-sm">
            <span className="flex items-center gap-1.5 font-medium text-olive-400">
              {profile.status === "VERIFIED" ? <BadgeCheck size={16} className="text-sage-500" /> : <Clock size={16} className="text-rust-400" />}
              {profile.status === "VERIFIED" ? "Verified farmer" : "Pending verification"}
            </span>
            <span className="text-olive-400/70">Phone: <span className="font-mono">{profile.phone_masked}</span></span>
            <span className="text-olive-400/70">CNIC: <span className="font-mono">{profile.cnic_masked}</span></span>
            <span className="flex items-center gap-1 text-xs text-olive-400/50">
              <Lock size={12} /> Shown masked. Buyers see your contact only after an order is confirmed.
            </span>
          </div>
        )}

        <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="ff-card p-5">
              <p className="font-serif text-3xl text-rust-400">{listings ? s.value : "–"}</p>
              <p className="text-sm text-olive-300">{s.label}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <input
            className="ff-input md:max-w-xs"
            placeholder="Search crop, district or ID…"
            value={query}
            maxLength={60}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search listings"
          />
          <div className="flex flex-wrap gap-2">
            {FILTERS.map(([k, label]) => (
              <button
                key={k}
                onClick={() => setFilter(k)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium ${filter === k ? "bg-olive-400 text-white" : "bg-farm-sand text-olive-300 hover:bg-sage-100"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loadError ? (
          <div className="mt-10 flex flex-col items-center gap-3 rounded-xl border border-dashed border-red-200 p-10 text-center text-red-600">
            <p>{loadError}</p>
            <button onClick={reload} className="ff-btn-outline !py-2 text-sm"><RefreshCw size={15} /> Try again</button>
          </div>
        ) : listings === null ? (
          <p className="mt-10 text-center text-olive-300">Loading your listings…</p>
        ) : visible.length === 0 ? (
          <p className="mt-10 rounded-xl border border-dashed border-neutral-200 p-10 text-center text-olive-300">
            {all.length === 0 ? "You have no listings yet. Create your first one!" : "No listings match your search."}
          </p>
        ) : (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((l) => <ListingCard key={l.id} l={l} now={now} ref_={refPrices[l.crop]} onCancel={cancel} onEdit={setEditing} />)}
          </div>
        )}
      </main>
      <Footer />
      {editing && (
        <EditListingModal
          listing={editing}
          onClose={() => setEditing(null)}
          onSaved={(updated) => {
            setListings((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
            setEditing(null);
            setToast({ kind: "ok", text: "Listing updated." });
          }}
        />
      )}
      {adding && <AddListingModal refPrices={refPrices} defaultDistrict={session.district} onClose={() => setAdding(false)} onCreated={onCreated} />}

      {toast && (
        <div
          role="status"
          className={`fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg px-4 py-3 text-sm font-medium shadow-lg ${
            toast.kind === "ok" ? "bg-olive-400 text-white" : "bg-red-600 text-white"
          }`}
        >
          {toast.text}
        </div>
      )}
    </>
  );
}

function ListingCard({ l, now, ref_, onCancel, onEdit }) {
  const st = statusOf(l, now);
  const isOpen = st === "open" || st === "ending";

  return (
    <article className="ff-card flex flex-col overflow-hidden">
      {l.has_photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- served by our API with an access check
        <img src={`/api/listings/${l.id}/photo`} alt={`${l.crop} photo`} className="h-36 w-full object-cover" />
      ) : (
        <div className="bg-field-pattern flex h-36 items-center justify-center bg-sage-50 font-serif text-2xl text-olive-300">{l.crop}</div>
      )}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-lg font-semibold">{l.crop}</h3>
            <p className="text-xs text-olive-200">L-{l.id} · {l.district} · Grade {l.grade}</p>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS[st].cls}`}>{STATUS[st].label}</span>
        </div>

        {/* user-written text is rendered as plain text (React escapes it) — never as HTML */}
        {l.description && <p className="mt-3 line-clamp-2 whitespace-pre-line break-words text-sm text-olive-400/70">{l.description}</p>}

        <dl className="mt-4 grid grid-cols-2 gap-y-2 text-sm">
          <dt className="text-olive-300">Quantity</dt>
          <dd className="text-right font-medium">{l.quantity} × {l.unit}</dd>
          <dt className="text-olive-300">Your minimum</dt>
          <dd className="text-right font-medium">Rs {l.min_price.toLocaleString("en-PK")}</dd>
          {ref_ && l.unit === "40kg (maund)" && (
            <>
              <dt className="text-olive-300">Mandi reference</dt>
              <dd className="text-right font-medium">Rs {ref_.price.toLocaleString("en-PK")}</dd>
            </>
          )}
          {l.highest_bid != null && (
            <>
              <dt className="text-olive-300">{l.status === "SOLD" ? "Winning bid" : "Highest bid"}</dt>
              <dd className="text-right font-semibold text-rust-400">Rs {l.highest_bid.toLocaleString("en-PK")}</dd>
            </>
          )}
        </dl>

        {l.winner && (
          <div className="mt-3 rounded-lg border border-sage-200 bg-sage-50 px-3 py-2 text-sm text-olive-400">
            <p className="flex items-center gap-1.5 font-semibold"><Trophy size={14} /> Sold to {l.winner.name}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-olive-400/80">
              <Phone size={13} /> <span className="font-mono">{formatPhone(l.winner.phone)}</span> · {l.winner.district}
            </p>
            <p className="mt-1 text-xs text-olive-400/60">Contact details are shared only between you and the winning buyer.</p>
          </div>
        )}

        <div className="mt-4 rounded-lg bg-farm-sand px-3 py-2 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-olive-300">🔒 {l.bid_count} sealed bid{l.bid_count === 1 ? "" : "s"}</span>
            {isOpen ? <Countdown endsAt={Date.parse(l.ends_at)} now={now} /> : <span className="text-olive-300">{STATUS[st].label}</span>}
          </div>
          <p className="mt-1 text-xs text-olive-200">
            {isOpen
              ? "Bid amounts stay hidden until the deadline."
              : st === "cancelled"
                ? "You cancelled this listing."
                : l.bid_count
                  ? "Bidding closed — bids are now revealed."
                  : "No bids were placed."}
          </p>
        </div>

        {isOpen && l.bid_count === 0 && (
          <div className="mt-3 flex justify-end gap-4 text-xs font-medium">
            <button onClick={() => onEdit(l)} className="text-olive-400 hover:underline">Edit</button>
            <button onClick={() => onCancel(l)} className="text-rust-400 hover:underline">Cancel listing</button>
          </div>
        )}
      </div>
    </article>
  );
}
