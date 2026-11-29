"use client";

import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, Clock, Lock } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Countdown from "@/components/Countdown";
import AddListingModal from "./AddListingModal";
import { useRoleGuard } from "@/lib/useRoleGuard";
import { get } from "@/lib/api";
import { clockStart, useClock } from "@/lib/useClock";
import { REFERENCE_PRICES, SEED_LISTINGS } from "@/lib/mockData";

const HOUR = 60 * 60 * 1000;

function statusOf(l, now) {
  if (l.sold) return "sold";
  if (l.endsAt <= now) return "ended";
  if (l.endsAt - now < 2 * HOUR) return "ending";
  return "open";
}

const STATUS = {
  open: { label: "Open", cls: "bg-sage-100 text-olive-400" },
  ending: { label: "Ending soon", cls: "bg-rust-50 text-rust-400" },
  sold: { label: "Sold", cls: "bg-olive-50 text-olive-500" },
  ended: { label: "Ended", cls: "bg-neutral-100 text-olive-300" },
};

const FILTERS = [["all", "All"], ["open", "Open"], ["ending", "Ending soon"], ["sold", "Sold"], ["ended", "Ended"]];

export default function FarmerDashboard() {
  const session = useRoleGuard("farmer");
  const [profile, setProfile] = useState(null);
  const now = useClock();
  // seed deadlines are stored relative and resolved against the clock start
  const [rawListings, setListings] = useState(SEED_LISTINGS);
  const ready = now !== null;
  const listings = useMemo(
    () => (ready ? rawListings.map((l) => (l.endsAt ? l : { ...l, endsAt: clockStart() + l.endsInMs })) : []),
    [rawListings, ready]
  );
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [adding, setAdding] = useState(false);

  // The farmer's own profile comes back from the API with phone/CNIC already masked.
  useEffect(() => {
    if (!session) return;
    const ctrl = new AbortController();
    get("/users/me", { signal: ctrl.signal }).then(setProfile).catch(() => {});
    return () => ctrl.abort();
  }, [session]);

  const visible = useMemo(() => {
    if (now === null) return [];
    const q = query.trim().toLowerCase();
    return listings.filter((l) => {
      const st = statusOf(l, now);
      const matchQ = !q || l.crop.toLowerCase().includes(q) || l.district.toLowerCase().includes(q) || l.id.toLowerCase().includes(q);
      return matchQ && (filter === "all" || st === filter);
    });
  }, [listings, query, filter, now]);

  if (!session || now === null) {
    return <div className="flex min-h-screen items-center justify-center text-olive-300">Loading your dashboard…</div>;
  }

  const active = listings.filter((l) => ["open", "ending"].includes(statusOf(l, now)));
  const stats = [
    { label: "Active listings", value: active.length },
    { label: "Sealed bids received", value: active.reduce((s, l) => s + l.bids, 0) },
    { label: "Sold", value: listings.filter((l) => l.sold).length },
    { label: "Ending in < 2h", value: listings.filter((l) => statusOf(l, now) === "ending").length },
  ];

  function addListing(l) {
    const id = `L-${1000 + listings.length + 1}`;
    setListings((prev) => [{ ...l, id, bids: 0, sold: false }, ...prev]);
    setAdding(false);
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
              <p className="font-serif text-3xl text-rust-400">{s.value}</p>
              <p className="text-sm text-olive-300">{s.label}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <input
            className="ff-input md:max-w-xs"
            placeholder="Search crop, district or ID…"
            value={query}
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

        {visible.length === 0 ? (
          <p className="mt-10 rounded-xl border border-dashed border-neutral-200 p-10 text-center text-olive-300">
            No listings match your search.
          </p>
        ) : (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((l) => <ListingCard key={l.id} l={l} now={now} />)}
          </div>
        )}
      </main>
      <Footer />
      {adding && <AddListingModal onClose={() => setAdding(false)} onCreate={addListing} />}
    </>
  );
}

function ListingCard({ l, now }) {
  const st = statusOf(l, now);
  const ref = REFERENCE_PRICES.find((p) => p.crop === l.crop);
  const isOpen = st === "open" || st === "ending";

  return (
    <article className="ff-card flex flex-col overflow-hidden">
      {l.photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- local blob preview
        <img src={l.photo} alt={`${l.crop} photo`} className="h-36 w-full object-cover" />
      ) : (
        <div className="bg-field-pattern flex h-36 items-center justify-center bg-sage-50 font-serif text-2xl text-olive-300">{l.crop}</div>
      )}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-lg font-semibold">{l.crop}</h3>
            <p className="text-xs text-olive-200">{l.id} · {l.district} · Grade {l.grade}</p>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS[st].cls}`}>{STATUS[st].label}</span>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-y-2 text-sm">
          <dt className="text-olive-300">Quantity</dt>
          <dd className="text-right font-medium">{l.quantity} × {l.unit}</dd>
          <dt className="text-olive-300">Your minimum</dt>
          <dd className="text-right font-medium">Rs {l.minPrice.toLocaleString("en-PK")}</dd>
          {ref && l.unit === "40kg (maund)" && (
            <>
              <dt className="text-olive-300">Mandi reference</dt>
              <dd className="text-right font-medium">Rs {ref.price.toLocaleString("en-PK")}</dd>
            </>
          )}
        </dl>

        <div className="mt-4 rounded-lg bg-farm-sand px-3 py-2 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-olive-300">🔒 {l.bids} sealed bid{l.bids === 1 ? "" : "s"}</span>
            {isOpen ? <Countdown endsAt={l.endsAt} now={now} /> : <span className="text-olive-300">{STATUS[st].label}</span>}
          </div>
          <p className="mt-1 text-xs text-olive-200">
            {isOpen ? "Bid amounts stay hidden until the deadline." : l.bids ? "Bids revealed — winner selection in Phase 3." : "No bids were placed."}
          </p>
        </div>
      </div>
    </article>
  );
}
