"use client";

import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, Clock, Gavel, Lock, Mail, RefreshCw, Search, ShoppingBasket, Trophy } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { ListingCard, ListingDetailModal } from "@/components/ListingCard";
import BidModal from "./BidModal";
import { useRoleGuard } from "@/lib/useRoleGuard";
import { useClock } from "@/lib/useClock";
import { get } from "@/lib/api";
import { CROPS, DISTRICTS } from "@/lib/options";

const OUTCOME = {
  SEALED: { label: "Sealed — waiting for deadline", cls: "bg-sage-100 text-olive-400", Icon: Lock },
  WON: { label: "You won", cls: "bg-olive-400 text-white", Icon: Trophy },
  LOST: { label: "Not selected", cls: "bg-neutral-100 text-olive-300", Icon: Clock },
  CANCELLED: { label: "Listing cancelled", cls: "bg-neutral-100 text-olive-300", Icon: Clock },
};

export default function BuyerDashboard() {
  const session = useRoleGuard("buyer");
  const now = useClock();
  const [tab, setTab] = useState("market");
  const [listings, setListings] = useState(null);
  const [bids, setBids] = useState(null);
  const [refPrices, setRefPrices] = useState({});
  const [loadError, setLoadError] = useState("");
  const [filters, setFilters] = useState({ q: "", crop: "", district: "" });
  const [bidding, setBidding] = useState(null); // listing being bid on
  const [selectedId, setSelectedId] = useState(null); // listing shown in the detail modal
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (!session) return;
    const ctrl = new AbortController();
    const opts = { signal: ctrl.signal };
    const fail = (e) => e.name !== "AbortError" && setLoadError(e.message);
    get("/market/listings", opts).then(setListings).catch(fail);
    get("/market/my-bids", opts).then(setBids).catch(fail);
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
    get("/market/listings").then(setListings).catch((e) => setLoadError(e.message));
    get("/market/my-bids").then(setBids).catch((e) => setLoadError(e.message));
  }

  const visible = useMemo(() => {
    if (!listings || now === null) return [];
    const q = filters.q.trim().toLowerCase();
    return listings.filter(
      (l) =>
        Date.parse(l.ends_at) > now &&
        (!filters.crop || l.crop === filters.crop) &&
        (!filters.district || l.district === filters.district) &&
        (!q || l.crop.toLowerCase().includes(q) || l.district.toLowerCase().includes(q) || l.description.toLowerCase().includes(q))
    );
  }, [listings, filters, now]);

  if (!session || now === null) {
    return <div className="flex min-h-screen items-center justify-center text-olive-300">Loading the marketplace…</div>;
  }

  const verified = session.status === "VERIFIED";
  const selected = (listings || []).find((l) => l.id === selectedId) || null;
  const won = (bids || []).filter((b) => b.outcome === "WON").length;
  const sealed = (bids || []).filter((b) => b.outcome === "SEALED").length;

  function onSaved(updated, message) {
    setListings((list) => list.map((l) => (l.id === updated.id ? { ...l, ...updated } : l)));
    get("/market/my-bids").then(setBids).catch(() => {});
    setBidding(null);
    setSelectedId(null);
    setToast({ kind: "ok", text: message });
  }

  return (
    <>
      <Navbar />
      <main className="section-padding w-full flex-1 pb-10 pt-28">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-sm text-olive-200">
              <ShoppingBasket size={15} /> Buyer · {session.district}
            </p>
            <h1 className="font-serif text-4xl text-olive-400">Assalam-o-Alaikum, {session.name.split(" ")[0]}</h1>
          </div>
          <button onClick={reload} className="ff-btn-outline !py-2 text-sm"><RefreshCw size={16} /> Refresh</button>
        </div>

        {!verified && (
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-farm-wheat bg-farm-wheat/40 px-4 py-3 text-sm text-farm-soil">
            <Clock size={18} className="mt-0.5 shrink-0 text-rust-400" />
            <p>Your account is <b>pending verification</b>. You can browse the marketplace, and you can bid once a market officer verifies your CNIC.</p>
          </div>
        )}

        <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { label: "Open listings", value: listings ? visible.length : "–", Icon: ShoppingBasket },
            { label: "My sealed bids", value: bids ? sealed : "–", Icon: Lock },
            { label: "Auctions won", value: bids ? won : "–", Icon: Trophy },
            { label: "Account", value: verified ? "Verified" : "Pending", Icon: verified ? BadgeCheck : Clock },
          ].map((s) => (
            <div key={s.label} className="ff-card flex items-center gap-4 p-5">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-sage-200/50">
                <s.Icon size={20} className="text-olive-400" />
              </div>
              <div>
                <p className="font-serif text-2xl text-rust-400">{s.value}</p>
                <p className="text-sm text-olive-300">{s.label}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 flex gap-2" role="tablist">
          {[["market", "Marketplace"], ["bids", `My bids${bids ? ` (${bids.length})` : ""}`]].map(([k, label]) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`rounded-full px-5 py-2 text-sm font-medium ${tab === k ? "bg-olive-400 text-white" : "bg-farm-sand text-olive-300 hover:bg-sage-100"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {loadError && (
          <div className="mt-6 flex flex-col items-center gap-3 rounded-xl border border-dashed border-red-200 p-8 text-center text-red-600">
            <p>{loadError}</p>
            <button onClick={reload} className="ff-btn-outline !py-2 text-sm"><RefreshCw size={15} /> Try again</button>
          </div>
        )}

        {tab === "market" ? (
          <>
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <div className="relative">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-300" />
                <input className="ff-input pl-9" placeholder="Search crop, district, details…" maxLength={60} value={filters.q}
                  onChange={(e) => setFilters({ ...filters, q: e.target.value })} aria-label="Search listings" />
              </div>
              <select className="ff-input" value={filters.crop} onChange={(e) => setFilters({ ...filters, crop: e.target.value })} aria-label="Filter by crop">
                <option value="">All crops</option>
                {CROPS.map((c) => <option key={c}>{c}</option>)}
              </select>
              <select className="ff-input" value={filters.district} onChange={(e) => setFilters({ ...filters, district: e.target.value })} aria-label="Filter by district">
                <option value="">All districts</option>
                {DISTRICTS.map((d) => <option key={d}>{d}</option>)}
              </select>
            </div>

            {listings === null ? (
              <p className="mt-10 text-center text-olive-300">Loading listings…</p>
            ) : visible.length === 0 ? (
              <p className="mt-10 rounded-xl border border-dashed border-neutral-200 p-10 text-center text-olive-300">No open listings match.</p>
            ) : (
              <>
                <p className="mt-6 text-sm text-olive-200">Showing {visible.length} of {listings.length} listings</p>
                <div className="mt-3 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {visible.map((l) => (
                    <ListingCard key={l.id} l={{ ...l, status: "OPEN" }} now={now} refPrice={refPrices[l.crop]} tag={l.my_bid != null ? "Your bid" : null} onOpen={(x) => setSelectedId(x.id)} />
                  ))}
                </div>
              </>
            )}
          </>
        ) : (
          <MyBids bids={bids} />
        )}
      </main>
      <Footer />

      {selected && !bidding && (
        <ListingDetailModal l={{ ...selected, status: "OPEN" }} now={now} refPrice={refPrices[selected.crop]} onClose={() => setSelectedId(null)}>
          {selected.my_bid != null && (
            <p className="rounded-xl border border-rust-100 bg-rust-50 px-4 py-3 text-sm text-rust-500">
              <Lock size={14} className="mr-1.5 inline" /> Your sealed bid: <b>Rs. {selected.my_bid.toLocaleString("en-PK")}</b> per {selected.unit}
            </p>
          )}
          <button
            onClick={() => setBidding(selected)}
            disabled={!verified || Date.parse(selected.ends_at) <= now}
            title={verified ? undefined : "Available once your account is verified"}
            className="ff-btn-primary w-full !py-3"
          >
            <Gavel size={16} /> {selected.my_bid != null ? "Change my bid" : "Place sealed bid"}
          </button>
          {!verified && <p className="text-center text-xs text-olive-200">You can bid once a market officer verifies your account.</p>}
        </ListingDetailModal>
      )}

      {bidding && (
        <BidModal listing={bidding} refPrice={refPrices[bidding.crop]} now={now} onClose={() => setBidding(null)} onSaved={onSaved} />
      )}

      {toast && (
        <div role="status" className={`fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg px-4 py-3 text-sm font-medium shadow-lg ${toast.kind === "ok" ? "bg-olive-400 text-white" : "bg-red-600 text-white"}`}>
          {toast.text}
        </div>
      )}
    </>
  );
}

function MyBids({ bids }) {
  if (bids === null) return <p className="mt-10 text-center text-olive-300">Loading your bids…</p>;
  if (bids.length === 0) {
    return <p className="mt-10 rounded-xl border border-dashed border-neutral-200 p-10 text-center text-olive-300">You haven&apos;t placed any bids yet.</p>;
  }
  return (
    <div className="mt-6 space-y-3">
      {bids.map((b) => {
        const o = OUTCOME[b.outcome];
        return (
          <div key={b.listing_id} className="ff-card flex flex-col gap-3 p-5 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="font-semibold text-olive-400">
                {b.crop} <span className="font-normal text-olive-400/60">· L-{b.listing_id} · {b.quantity} × {b.unit} · {b.district}</span>
              </p>
              <p className="text-sm text-olive-400/70">
                Your bid: <b className="text-rust-400">Rs {b.amount.toLocaleString("en-PK")}</b> · minimum Rs {b.min_price.toLocaleString("en-PK")} · deadline{" "}
                {new Date(b.ends_at).toLocaleString("en-PK", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
              </p>
              {b.outcome === "WON" && b.farmer && (
                <p className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-sage-50 px-3 py-2 text-sm text-olive-400">
                  <Mail size={14} /> Contact the farmer to arrange delivery: <b>{b.farmer.name}</b> ·{" "}
                  <a href={`mailto:${b.farmer.email}`} className="underline">{b.farmer.email}</a> · {b.farmer.district}
                </p>
              )}
            </div>
            <span className={`inline-flex shrink-0 items-center gap-1.5 self-start rounded-full px-3 py-1 text-xs font-semibold md:self-center ${o.cls}`}>
              <o.Icon size={13} /> {o.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}
