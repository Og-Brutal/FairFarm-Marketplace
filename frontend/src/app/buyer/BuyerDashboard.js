"use client";

import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, Clock, Gavel, Lock, Phone, RefreshCw, Search, ShoppingBasket, Trophy } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Countdown from "@/components/Countdown";
import BidModal from "./BidModal";
import { useRoleGuard } from "@/lib/useRoleGuard";
import { useClock } from "@/lib/useClock";
import { get } from "@/lib/api";
import { CROPS, DISTRICTS } from "@/lib/options";
import { formatPhone } from "@/lib/validation";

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
  const won = (bids || []).filter((b) => b.outcome === "WON").length;
  const sealed = (bids || []).filter((b) => b.outcome === "SEALED").length;

  function onSaved(updated, message) {
    setListings((list) => list.map((l) => (l.id === updated.id ? { ...l, ...updated } : l)));
    get("/market/my-bids").then(setBids).catch(() => {});
    setBidding(null);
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
              <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {visible.map((l) => (
                  <MarketCard key={l.id} l={l} now={now} ref_={refPrices[l.crop]} canBid={verified} onBid={() => setBidding(l)} />
                ))}
              </div>
            )}
          </>
        ) : (
          <MyBids bids={bids} />
        )}
      </main>
      <Footer />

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

function MarketCard({ l, now, ref_, canBid, onBid }) {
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
            <p className="text-xs text-olive-200">L-{l.id} · {l.district} · Grade {l.grade} · verified farmer</p>
          </div>
          {l.my_bid != null && <span className="rounded-full bg-rust-50 px-2.5 py-1 text-xs font-semibold text-rust-400">Your bid</span>}
        </div>
        {/* farmer-written text: rendered as plain text */}
        {l.description && <p className="mt-3 line-clamp-2 whitespace-pre-line break-words text-sm text-olive-400/70">{l.description}</p>}

        <dl className="mt-4 grid grid-cols-2 gap-y-2 text-sm">
          <dt className="text-olive-300">Quantity</dt>
          <dd className="text-right font-medium">{l.quantity} × {l.unit}</dd>
          <dt className="text-olive-300">Minimum price</dt>
          <dd className="text-right font-medium">Rs {l.min_price.toLocaleString("en-PK")}</dd>
          {ref_ && l.unit === "40kg (maund)" && (
            <>
              <dt className="text-olive-300">Mandi reference</dt>
              <dd className="text-right font-medium">Rs {ref_.price.toLocaleString("en-PK")}</dd>
            </>
          )}
          {l.my_bid != null && (
            <>
              <dt className="text-olive-300">Your sealed bid</dt>
              <dd className="text-right font-semibold text-rust-400">Rs {l.my_bid.toLocaleString("en-PK")}</dd>
            </>
          )}
        </dl>

        <div className="mt-4 flex items-center justify-between rounded-lg bg-farm-sand px-3 py-2 text-sm">
          <span className="text-olive-300">🔒 {l.bid_count} sealed bid{l.bid_count === 1 ? "" : "s"}</span>
          <Countdown endsAt={Date.parse(l.ends_at)} now={now} />
        </div>

        <button onClick={onBid} disabled={!canBid} title={canBid ? undefined : "Available once your account is verified"} className="ff-btn-primary mt-4 !py-2.5 text-sm">
          <Gavel size={16} /> {l.my_bid != null ? "Change my bid" : "Place sealed bid"}
        </button>
      </div>
    </article>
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
                  <Phone size={14} /> Contact the farmer to arrange delivery: <b>{b.farmer.name}</b> ·{" "}
                  <span className="font-mono">{formatPhone(b.farmer.phone)}</span> · {b.farmer.district}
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
