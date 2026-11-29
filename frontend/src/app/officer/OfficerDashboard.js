"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BadgeCheck, Ban, CheckCircle2, Clock, Eye, EyeOff, FileImage, Megaphone, RefreshCw, Search, ShieldCheck, Store, Users, XCircle } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useRoleGuard } from "@/lib/useRoleGuard";
import { get, post } from "@/lib/api";
import { maskCnic, maskEmail } from "@/lib/validation";

const TABS = [
  ["PENDING_VERIFICATION", "Pending"],
  ["VERIFIED", "Verified"],
  ["REJECTED", "Rejected"],
  ["all", "All"],
];

export default function OfficerDashboard() {
  const session = useRoleGuard("officer");
  const [farmers, setFarmers] = useState(null); // all farmers, filtered locally per tab
  const [view, setView] = useState("verify"); // verify | listings
  const [tab, setTab] = useState("PENDING_VERIFICATION");
  const [roleFilter, setRoleFilter] = useState("all"); // all | farmer | buyer
  const [query, setQuery] = useState("");
  const [revealed, setRevealed] = useState({}); // id -> bool
  const [busyId, setBusyId] = useState(null);
  const [toast, setToast] = useState(null); // { kind, text }

  const load = useCallback(
    (signal) =>
      get("/officer/users?status=all", { signal })
        .then(setFarmers)
        .catch((e) => e.name !== "AbortError" && setToast({ kind: "error", text: e.message })),
    []
  );

  useEffect(() => {
    if (!session) return;
    const ctrl = new AbortController();
    get("/officer/users?status=all", { signal: ctrl.signal })
      .then(setFarmers)
      .catch((e) => e.name !== "AbortError" && setToast({ kind: "error", text: e.message }));
    return () => ctrl.abort();
  }, [session]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const byRole = useMemo(() => (farmers || []).filter((f) => roleFilter === "all" || f.role === roleFilter), [farmers, roleFilter]);

  const counts = useMemo(() => {
    const c = { PENDING_VERIFICATION: 0, VERIFIED: 0, REJECTED: 0, all: byRole.length };
    byRole.forEach((f) => (c[f.status] += 1));
    return c;
  }, [byRole]);

  const visible = useMemo(() => {
    if (!farmers) return [];
    const q = query.trim().toLowerCase();
    return byRole.filter(
      (f) => (tab === "all" || f.status === tab) && (!q || f.name.toLowerCase().includes(q) || f.district.toLowerCase().includes(q))
    );
  }, [farmers, byRole, tab, query]);

  async function review(f, action) {
    const verb = action === "verify" ? "verify" : "reject";
    if (!window.confirm(`Are you sure you want to ${verb} ${f.name}?`)) return;
    setBusyId(f.id);
    try {
      const updated = await post(`/officer/users/${f.id}/${action}`);
      setFarmers((list) => list.map((x) => (x.id === f.id ? updated : x)));
      setToast({ kind: "ok", text: `${f.name} ${action === "verify" ? "verified" : "rejected"}.` });
    } catch (e) {
      setToast({ kind: "error", text: e.message });
    } finally {
      setBusyId(null);
    }
  }

  if (!session) {
    return <div className="flex min-h-screen items-center justify-center text-olive-300">Loading your dashboard…</div>;
  }

  const stats = [
    { label: "Awaiting verification", value: counts.PENDING_VERIFICATION, Icon: Clock },
    { label: "Verified accounts", value: counts.VERIFIED, Icon: BadgeCheck },
    { label: "Rejected", value: counts.REJECTED, Icon: Ban },
    { label: "Farmers & buyers", value: counts.all, Icon: Users },
  ];

  return (
    <>
      <Navbar />
      <main className="section-padding w-full flex-1 pb-10 pt-28">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-sm text-olive-200">
              <ShieldCheck size={15} /> Market Officer · {session.district}
            </p>
            <h1 className="font-serif text-4xl text-olive-400">Assalam-o-Alaikum, {session.name.split(" ")[0]}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/officer/prices" className="ff-btn-primary !py-2 text-sm">
              <Megaphone size={16} /> Price board
            </Link>
            <button onClick={() => load()} className="ff-btn-outline !py-2 text-sm">
              <RefreshCw size={16} /> Refresh
            </button>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="ff-card flex items-center gap-4 p-5">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-sage-200/50">
                <s.Icon size={20} className="text-olive-400" />
              </div>
              <div>
                <p className="font-serif text-3xl text-rust-400">{farmers ? s.value : "–"}</p>
                <p className="text-sm text-olive-300">{s.label}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 flex gap-2" role="tablist">
          {[
            ["verify", "Verification", ShieldCheck, counts.PENDING_VERIFICATION],
            ["listings", "Marketplace listings", Store, null],
          ].map(([k, label, Icon, n]) => (
            <button
              key={k}
              role="tab"
              aria-selected={view === k}
              onClick={() => setView(k)}
              className={`flex items-center gap-2 rounded-full px-5 py-2 text-sm font-medium ${view === k ? "bg-olive-400 text-white" : "bg-farm-sand text-olive-300 hover:bg-sage-100"}`}
            >
              <Icon size={16} /> {label}
              {n ? <span className={`rounded-full px-2 text-xs ${view === k ? "bg-white/20" : "bg-rust-400 text-white"}`}>{n}</span> : null}
            </button>
          ))}
        </div>

        {view === "verify" ? (
          <section className="mt-6">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <h2 className="font-serif text-2xl text-olive-400">
                {tab === "PENDING_VERIFICATION" ? "Pending Registrations" : tab === "VERIFIED" ? "Verified Accounts" : tab === "REJECTED" ? "Rejected Accounts" : "All Registrations"}
              </h2>
              <span className="self-start rounded-full bg-sage-200/70 px-3 py-1 text-xs font-semibold text-olive-400 md:self-auto">
                {visible.length} Application{visible.length === 1 ? "" : "s"} Total
              </span>
            </div>

            <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                {TABS.map(([k, label]) => (
                  <button
                    key={k}
                    onClick={() => setTab(k)}
                    className={`rounded-full px-4 py-1.5 text-sm font-medium ${tab === k ? "bg-olive-400 text-white" : "bg-farm-sand text-olive-300 hover:bg-sage-100"}`}
                  >
                    {label} <span className="opacity-70">({farmers ? counts[k] : "…"})</span>
                  </button>
                ))}
                <span className="mx-1 hidden h-5 w-px bg-sage-200 sm:block" />
                {[["all", "All roles"], ["farmer", "Farmers"], ["buyer", "Buyers"]].map(([k, label]) => (
                  <button
                    key={k}
                    onClick={() => setRoleFilter(k)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium ${roleFilter === k ? "border-rust-400 bg-rust-50 text-rust-400" : "border-sage-200 text-olive-400 hover:bg-farm-sand"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="relative lg:w-64">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-300" />
                <input
                  className="ff-input !py-2 pl-9 text-sm"
                  placeholder="Search name or district…"
                  value={query}
                  maxLength={60}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Search accounts"
                />
              </div>
            </div>

            {farmers === null ? (
              <p className="py-10 text-center text-olive-300">Loading registrations…</p>
            ) : visible.length === 0 ? (
              <p className="mt-6 rounded-xl border border-dashed border-neutral-200 py-10 text-center text-olive-300">Nothing to show here.</p>
            ) : (
              <div className="mt-6 grid gap-6 md:grid-cols-2">
                {visible.map((f) => (
                  <VerificationCard
                    key={f.id}
                    f={f}
                    show={!!revealed[f.id]}
                    busy={busyId === f.id}
                    onToggle={() => setRevealed((r) => ({ ...r, [f.id]: !r[f.id] }))}
                    onReview={(action) => review(f, action)}
                  />
                ))}
              </div>
            )}
          </section>
        ) : (
          <ListingsMonitor />
        )}
      </main>
      <Footer />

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

const CARD_BADGE = {
  PENDING_VERIFICATION: "bg-amber-100 text-amber-800",
  VERIFIED: "bg-emerald-100 text-emerald-800",
  REJECTED: "bg-red-100 text-red-700",
};

// One registration to review. CNIC and email stay masked until the officer
// presses "reveal"; the CNIC photo opens only through the officer-only API.
function VerificationCard({ f, show, busy, onToggle, onReview }) {
  const fmt = (d) => new Date(d).toLocaleDateString("en-CA");
  return (
    <article className="flex flex-col rounded-2xl border border-sage-200 bg-white p-6 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-xl font-semibold text-olive-400">{f.name}</h3>
          <p className="truncate text-sm text-olive-200">{show ? f.email : maskEmail(f.email)} • {f.district}</p>
        </div>
        <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${CARD_BADGE[f.status]}`}>{f.status}</span>
      </div>

      <dl className="mt-4 space-y-3 rounded-xl border border-sage-100 bg-farm-cream p-4 text-sm">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-olive-200">CNIC Number:</dt>
          <dd className="flex items-center gap-2">
            <span className="rounded-md border border-sage-200 bg-white px-2 py-0.5 font-mono font-semibold text-olive-400">{show ? f.cnic : maskCnic(f.cnic)}</span>
            <button onClick={onToggle} aria-label={show ? "Hide personal details" : "Reveal personal details"} className="text-olive-300 hover:text-rust-400">
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-olive-200">Account Type:</dt>
          <dd className="rounded-md border border-sage-200 bg-white px-2 py-0.5 font-semibold capitalize text-olive-400">{f.role}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-olive-200">CNIC Document:</dt>
          <dd>
            {f.has_cnic_photo ? (
              <a href={`/api/officer/users/${f.id}/cnic-photo`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-rust-400 hover:underline">
                <FileImage size={15} /> View CNIC photo
              </a>
            ) : (
              <span className="text-olive-300/60">Not uploaded</span>
            )}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-sage-100 pt-3">
          <dt className="text-olive-200">Submitted Date:</dt>
          <dd className="text-olive-400">{fmt(f.created_at)}</dd>
        </div>
      </dl>

      {f.status === "PENDING_VERIFICATION" ? (
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            onClick={() => onReview("verify")}
            disabled={busy}
            className="flex items-center justify-center gap-2 rounded-lg bg-emerald-700 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <CheckCircle2 size={16} /> Approve Verification
          </button>
          <button
            onClick={() => onReview("reject")}
            disabled={busy}
            className="flex items-center justify-center gap-2 rounded-lg border border-red-300 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
          >
            <XCircle size={16} /> Reject Account
          </button>
        </div>
      ) : (
        <p className="mt-5 text-center text-sm text-olive-200">{f.status === "VERIFIED" ? "Approved — this account can trade." : "Rejected — this account cannot trade."}</p>
      )}
    </article>
  );
}

const LISTING_BADGE = {
  OPEN: "bg-sage-100 text-olive-400",
  SOLD: "bg-olive-400 text-white",
  EXPIRED: "bg-neutral-100 text-olive-300",
  CANCELLED: "bg-neutral-100 text-olive-300 line-through",
};

// Marketplace oversight: officers see every listing and its bid count, but bid
// amounts stay sealed (even for them) until the deadline.
function ListingsMonitor() {
  const [rows, setRows] = useState(null);
  const [status, setStatus] = useState("all");
  const [error, setError] = useState("");

  useEffect(() => {
    const ctrl = new AbortController();
    get("/officer/listings?status=all", { signal: ctrl.signal })
      .then(setRows)
      .catch((e) => e.name !== "AbortError" && setError(e.message));
    return () => ctrl.abort();
  }, []);

  const visible = (rows || []).filter((r) => status === "all" || r.status === status);

  return (
    <section className="ff-card mt-8 overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-sage-100 p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="font-serif text-2xl text-olive-400">Marketplace listings</h2>
          <p className="text-sm text-olive-400/60">Bid amounts stay sealed until each deadline — only counts are shown.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {["all", "OPEN", "SOLD", "EXPIRED", "CANCELLED"].map((k) => (
            <button
              key={k}
              onClick={() => setStatus(k)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${status === k ? "bg-olive-400 text-white" : "bg-farm-sand text-olive-300 hover:bg-sage-100"}`}
            >
              {k === "all" ? "All" : k.charAt(0) + k.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto p-5">
        {error ? (
          <p className="py-8 text-center text-red-600">{error}</p>
        ) : rows === null ? (
          <p className="py-8 text-center text-olive-300">Loading listings…</p>
        ) : visible.length === 0 ? (
          <p className="rounded-xl border border-dashed border-neutral-200 py-8 text-center text-olive-300">No listings.</p>
        ) : (
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-olive-400/60">
              <tr>
                <th className="pb-3 font-semibold">Listing</th>
                <th className="pb-3 font-semibold">Farmer</th>
                <th className="pb-3 text-right font-semibold">Minimum</th>
                <th className="pb-3 text-right font-semibold">Bids</th>
                <th className="pb-3 text-right font-semibold">Winning bid</th>
                <th className="pb-3 pl-4 font-semibold">Deadline</th>
                <th className="pb-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sage-100">
              {visible.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5">
                    <p className="font-medium text-olive-400">L-{r.id} · {r.crop}</p>
                    <p className="text-xs text-olive-400/60">{r.quantity} × {r.unit} · {r.district}</p>
                  </td>
                  <td className="py-2.5 text-olive-400">{r.farmer_name}</td>
                  <td className="py-2.5 text-right">Rs {r.min_price.toLocaleString("en-PK")}</td>
                  <td className="py-2.5 text-right">{r.bid_count}</td>
                  <td className="py-2.5 text-right font-semibold text-rust-400">
                    {r.winning_bid != null ? `Rs ${r.winning_bid.toLocaleString("en-PK")}` : <span className="font-normal text-olive-400/40">sealed / none</span>}
                  </td>
                  <td className="py-2.5 pl-4 text-olive-400/70">
                    {new Date(r.ends_at).toLocaleString("en-PK", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                  </td>
                  <td className="py-2.5">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${LISTING_BADGE[r.status]}`}>{r.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
