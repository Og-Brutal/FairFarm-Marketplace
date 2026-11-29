"use client";

import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, Clock, Lock, Mail, Pencil, RefreshCw, Trophy, XCircle } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { ListingCard, ListingDetailModal, listingState as statusOf } from "@/components/ListingCard";
import AddListingModal from "./AddListingModal";
import EditListingModal from "./EditListingModal";
import { useRoleGuard } from "@/lib/useRoleGuard";
import { useClock } from "@/lib/useClock";
import { get, post } from "@/lib/api";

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
  const [selectedId, setSelectedId] = useState(null); // listing shown in the detail modal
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
  const selected = all.find((l) => l.id === selectedId) || null;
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
            <span className="text-olive-400/70">Email: <span className="font-mono">{profile.email_masked}</span></span>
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
          <>
          <p className="mt-6 text-sm text-olive-200">Showing {visible.length} of {all.length} listings</p>
          <div className="mt-3 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((l) => <ListingCard key={l.id} l={l} now={now} refPrice={refPrices[l.crop]} onOpen={(x) => setSelectedId(x.id)} />)}
          </div>
          </>
        )}
      </main>
      <Footer />
      {selected && (
        <ListingDetailModal l={selected} now={now} refPrice={refPrices[selected.crop]} onClose={() => setSelectedId(null)}>
          <FarmerActions
            l={selected}
            now={now}
            onEdit={() => { setSelectedId(null); setEditing(selected); }}
            onCancel={() => cancel(selected)}
          />
        </ListingDetailModal>
      )}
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

// Farmer-only part of the detail modal: the buyer's contact after a sale, and edit/cancel while no bid exists.
function FarmerActions({ l, now, onEdit, onCancel }) {
  const st = statusOf(l, now);
  const isOpen = st === "open" || st === "ending";
  return (
    <>
      {l.winner && (
        <div className="rounded-xl border border-sage-200 bg-sage-50 px-4 py-3 text-sm text-olive-400">
          <p className="flex items-center gap-1.5 font-semibold"><Trophy size={15} /> Sold to {l.winner.name}</p>
          <p className="mt-1 flex items-center gap-1.5 text-olive-400/80">
            <Mail size={14} /> <a href={`mailto:${l.winner.email}`} className="underline">{l.winner.email}</a> · {l.winner.district}
          </p>
          <p className="mt-1 text-xs text-olive-400/60">Contact details are shared only between you and the winning buyer.</p>
        </div>
      )}
      {!isOpen && !l.winner && (
        <p className="rounded-xl bg-farm-sand/70 px-4 py-3 text-sm text-olive-300">
          {st === "cancelled" ? "You cancelled this listing." : l.bid_count ? "Bidding closed." : "Bidding closed — no valid bid was placed."}
        </p>
      )}
      {isOpen && (l.bid_count === 0 ? (
        <div className="flex gap-3">
          <button onClick={onEdit} className="ff-btn-outline flex-1 !py-2.5 text-sm"><Pencil size={15} /> Edit listing</button>
          <button onClick={onCancel} className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 py-2.5 text-sm font-medium text-red-600 hover:bg-red-100">
            <XCircle size={15} /> Cancel listing
          </button>
        </div>
      ) : (
        <p className="flex items-center gap-1.5 text-xs text-olive-200"><Lock size={13} /> Editing is locked once a buyer has bid.</p>
      ))}
    </>
  );
}
