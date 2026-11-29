"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BadgeCheck, Ban, Clock, Eye, EyeOff, FileImage, Megaphone, RefreshCw, Search, ShieldCheck, Users } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useRoleGuard } from "@/lib/useRoleGuard";
import { get, post } from "@/lib/api";
import { formatPhone, maskCnic, maskPhone } from "@/lib/validation";

const TABS = [
  ["PENDING_VERIFICATION", "Pending"],
  ["VERIFIED", "Verified"],
  ["REJECTED", "Rejected"],
  ["all", "All"],
];

const STATUS_BADGE = {
  PENDING_VERIFICATION: { label: "Pending", cls: "bg-farm-wheat text-farm-soil", Icon: Clock },
  VERIFIED: { label: "Verified", cls: "bg-sage-100 text-olive-400", Icon: BadgeCheck },
  REJECTED: { label: "Rejected", cls: "bg-rust-50 text-rust-500", Icon: Ban },
};

export default function OfficerDashboard() {
  const session = useRoleGuard("officer");
  const [farmers, setFarmers] = useState(null); // all farmers, filtered locally per tab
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

        <section className="ff-card mt-8 overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-sage-100 p-5 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="font-serif text-2xl text-olive-400">Account verification</h2>
              <p className="text-sm text-olive-400/60">Check each farmer&apos;s and buyer&apos;s CNIC before they can list crops or bid.</p>
            </div>
            <div className="relative md:w-64">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-300" />
              <input
                className="ff-input !py-2 pl-9 text-sm"
                placeholder="Search name or district…"
                value={query}
                maxLength={60}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search farmers"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 px-5 pt-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-olive-400/50">Role</span>
            {[["all", "All"], ["farmer", "Farmers"], ["buyer", "Buyers"]].map(([k, label]) => (
              <button
                key={k}
                onClick={() => setRoleFilter(k)}
                className={`rounded-full border px-3 py-1 text-xs font-medium ${roleFilter === k ? "border-rust-400 bg-rust-50 text-rust-400" : "border-sage-200 text-olive-400 hover:bg-farm-sand"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 px-5 pt-4">
            {TABS.map(([k, label]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium ${tab === k ? "bg-olive-400 text-white" : "bg-farm-sand text-olive-300 hover:bg-sage-100"}`}
              >
                {label} <span className="opacity-70">({farmers ? counts[k] : "…"})</span>
              </button>
            ))}
          </div>

          <div className="overflow-x-auto p-5">
            {farmers === null ? (
              <p className="py-10 text-center text-olive-300">Loading farmers…</p>
            ) : visible.length === 0 ? (
              <p className="rounded-xl border border-dashed border-neutral-200 py-10 text-center text-olive-300">Nothing to show here.</p>
            ) : (
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-olive-400/60">
                  <tr>
                    <th className="pb-3 font-semibold">Account</th>
                    <th className="pb-3 font-semibold">Phone</th>
                    <th className="pb-3 font-semibold">CNIC</th>
                    <th className="pb-3 font-semibold">Document</th>
                    <th className="pb-3 font-semibold">Status</th>
                    <th className="pb-3 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sage-100">
                  {visible.map((f) => {
                    const show = revealed[f.id];
                    const badge = STATUS_BADGE[f.status];
                    return (
                      <tr key={f.id} className="align-middle">
                        <td className="py-3">
                          <p className="font-medium text-olive-400">{f.name}</p>
                          <p className="text-xs text-olive-400/60">
                            <span className="capitalize">{f.role}</span> · {f.district} · joined {new Date(f.created_at).toLocaleDateString("en-PK")}
                          </p>
                        </td>
                        <td className="py-3 font-mono text-olive-400">{show ? formatPhone(f.phone) : maskPhone(f.phone)}</td>
                        <td className="py-3 font-mono text-olive-400">
                          <span className="inline-flex items-center gap-2">
                            {show ? f.cnic : maskCnic(f.cnic)}
                            <button
                              onClick={() => setRevealed((r) => ({ ...r, [f.id]: !r[f.id] }))}
                              aria-label={show ? "Hide personal details" : "Reveal personal details"}
                              className="text-olive-400/50 hover:text-rust-400"
                            >
                              {show ? <EyeOff size={15} /> : <Eye size={15} />}
                            </button>
                          </span>
                        </td>
                        <td className="py-3">
                          {f.has_cnic_photo ? (
                            <a
                              href={`/api/officer/users/${f.id}/cnic-photo`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-rust-400 hover:underline"
                            >
                              <FileImage size={15} /> View CNIC
                            </a>
                          ) : (
                            <span className="text-olive-400/40">—</span>
                          )}
                        </td>
                        <td className="py-3">
                          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${badge.cls}`}>
                            <badge.Icon size={12} /> {badge.label}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          {f.status === "PENDING_VERIFICATION" ? (
                            <div className="inline-flex gap-2">
                              <button
                                onClick={() => review(f, "verify")}
                                disabled={busyId === f.id}
                                className="rounded-lg bg-olive-400 px-3 py-1.5 text-xs font-medium text-white hover:bg-olive-500 disabled:opacity-50"
                              >
                                Verify
                              </button>
                              <button
                                onClick={() => review(f, "reject")}
                                disabled={busyId === f.id}
                                className="rounded-lg border border-rust-300 px-3 py-1.5 text-xs font-medium text-rust-400 hover:bg-rust-50 disabled:opacity-50"
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-olive-400/50">Reviewed</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>

        <ListingsMonitor />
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
