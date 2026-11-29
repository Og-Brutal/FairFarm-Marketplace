"use client";

import { useEffect, useMemo, useState } from "react";
import { History, Lock, Megaphone, Search } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useRoleGuard } from "@/lib/useRoleGuard";
import { get, post } from "@/lib/api";
import { CROPS, DISTRICTS } from "@/lib/options";

const NOTE_MAX = 200;

export default function PriceBoard() {
  const session = useRoleGuard("officer");
  const [history, setHistory] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [toast, setToast] = useState(null);
  const [filters, setFilters] = useState({ crop: "", district: "", q: "" });

  useEffect(() => {
    if (!session) return;
    const ctrl = new AbortController();
    get("/prices/history?limit=500", { signal: ctrl.signal })
      .then(setHistory)
      .catch((e) => e.name !== "AbortError" && setLoadError(e.message));
    return () => ctrl.abort();
  }, [session]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const visible = useMemo(() => {
    if (!history) return [];
    const q = filters.q.trim().toLowerCase();
    return history.filter(
      (p) =>
        (!filters.crop || p.crop === filters.crop) &&
        (!filters.district || p.district === filters.district) &&
        (!q || p.note.toLowerCase().includes(q) || p.published_by.toLowerCase().includes(q))
    );
  }, [history, filters]);

  if (!session) {
    return <div className="flex min-h-screen items-center justify-center text-olive-300">Loading…</div>;
  }

  function onPublished(entry) {
    setHistory((h) => [entry, ...(h || [])]);
    setToast({ kind: "ok", text: `${entry.crop} price published for ${entry.district}.` });
  }

  return (
    <>
      <Navbar />
      <main className="section-padding w-full flex-1 pb-10 pt-28">
        <p className="flex items-center gap-1.5 text-sm text-olive-200">
          <Megaphone size={15} /> Market Officer · Price Transparency
        </p>
        <h1 className="font-serif text-4xl text-olive-400">Reference price board</h1>
        <p className="mt-2 max-w-2xl text-olive-400/60">
          Publish today&apos;s mandi rates. Farmers see them on their listings and everyone sees them on the public price chart.
        </p>

        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,380px)_1fr]">
          <PublishForm history={history} onPublished={onPublished} />

          <section className="ff-card overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-sage-100 p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 font-serif text-2xl text-olive-400">
                  <History size={20} /> Price history
                </h2>
                <span className="flex items-center gap-1 text-xs text-olive-400/60">
                  <Lock size={12} /> Append-only
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <select className="ff-input !py-2 text-sm" value={filters.crop} onChange={(e) => setFilters({ ...filters, crop: e.target.value })} aria-label="Filter by crop">
                  <option value="">All crops</option>
                  {CROPS.map((c) => <option key={c}>{c}</option>)}
                </select>
                <select className="ff-input !py-2 text-sm" value={filters.district} onChange={(e) => setFilters({ ...filters, district: e.target.value })} aria-label="Filter by district">
                  <option value="">All districts</option>
                  {DISTRICTS.map((d) => <option key={d}>{d}</option>)}
                </select>
                <div className="relative">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-300" />
                  <input
                    className="ff-input !py-2 pl-9 text-sm"
                    placeholder="Search note or officer…"
                    maxLength={60}
                    value={filters.q}
                    onChange={(e) => setFilters({ ...filters, q: e.target.value })}
                    aria-label="Search history"
                  />
                </div>
              </div>
            </div>

            <div className="max-h-[560px] overflow-auto p-5">
              {loadError ? (
                <p className="py-10 text-center text-red-600">{loadError}</p>
              ) : history === null ? (
                <p className="py-10 text-center text-olive-300">Loading history…</p>
              ) : visible.length === 0 ? (
                <p className="rounded-xl border border-dashed border-neutral-200 py-10 text-center text-olive-300">No entries match.</p>
              ) : (
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead className="sticky top-0 bg-white text-xs uppercase tracking-wider text-olive-400/60">
                    <tr>
                      <th className="pb-3 font-semibold">Published</th>
                      <th className="pb-3 font-semibold">Crop</th>
                      <th className="pb-3 font-semibold">District</th>
                      <th className="pb-3 text-right font-semibold">Rs / 40kg</th>
                      <th className="pb-3 pl-4 font-semibold">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sage-100">
                    {visible.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 text-olive-400/70">
                          {new Date(p.published_at).toLocaleString("en-PK", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                          <span className="block text-xs text-olive-400/50">{p.published_by}</span>
                        </td>
                        <td className="py-2.5 font-medium text-olive-400">{p.crop}</td>
                        <td className="py-2.5 text-olive-400">{p.district}</td>
                        <td className="py-2.5 text-right font-semibold text-rust-400">{p.price.toLocaleString("en-PK")}</td>
                        {/* officer-written note: plain text, React escapes it */}
                        <td className="max-w-[220px] break-words py-2.5 pl-4 text-olive-400/70">{p.note || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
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

function PublishForm({ history, onPublished }) {
  const [f, setF] = useState({ crop: "", district: "", price: "", note: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  // Last published price for the chosen crop + district (history is newest first)
  const last = history?.find((p) => p.crop === f.crop && p.district === f.district);
  const price = Number(f.price);
  const bigJump = last && price > 0 && Math.abs(price - last.price) / last.price > 0.2;

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const er = {};
    const note = f.note.trim();
    if (!CROPS.includes(f.crop)) er.crop = "Choose a crop.";
    if (!DISTRICTS.includes(f.district)) er.district = "Choose a district.";
    if (!/^\d+$/.test(f.price.trim()) || price < 50 || price > 1_000_000) er.price = "Whole rupees between 50 and 1,000,000.";
    if (note.length > NOTE_MAX) er.note = `Keep the note under ${NOTE_MAX} characters.`;
    setErrors(er);
    if (Object.keys(er).length) return;
    if (bigJump && !window.confirm(`This is more than 20% away from the last price (Rs ${last.price.toLocaleString("en-PK")}). Publish anyway?`)) return;
    if (!window.confirm("Published prices are permanent and cannot be edited. Publish now?")) return;

    setBusy(true);
    try {
      onPublished(await post("/prices", { crop: f.crop, district: f.district, price, note }));
      setF({ ...f, price: "", note: "" });
    } catch (err) {
      setErrors({ ...err.fields, form: err.message });
    } finally {
      setBusy(false);
    }
  }

  const err = (k) => errors[k] && <span className="mt-1 block text-xs text-rust-400">{errors[k]}</span>;

  return (
    <form onSubmit={submit} noValidate className="ff-card h-fit space-y-4 p-6">
      <h2 className="font-serif text-2xl text-olive-400">Publish a price</h2>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-olive-400">Crop</span>
        <select className="ff-input" value={f.crop} onChange={set("crop")}>
          <option value="">Select crop</option>
          {CROPS.map((c) => <option key={c}>{c}</option>)}
        </select>
        {err("crop")}
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-olive-400">District / mandi</span>
        <select className="ff-input" value={f.district} onChange={set("district")}>
          <option value="">Select district</option>
          {DISTRICTS.map((d) => <option key={d}>{d}</option>)}
        </select>
        {err("district")}
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-olive-400">Price (Rs per 40kg)</span>
        <input className="ff-input" inputMode="numeric" maxLength={7} value={f.price} onChange={set("price")} placeholder="e.g. 3950" />
        {err("price")}
        {last && (
          <span className={`mt-1 block text-xs ${bigJump ? "text-rust-400" : "text-olive-400/60"}`}>
            Last published: Rs {last.price.toLocaleString("en-PK")} on {new Date(last.published_at).toLocaleDateString("en-PK")}
            {bigJump && " — more than 20% difference"}
          </span>
        )}
      </label>
      <label className="block">
        <span className="mb-1 flex justify-between text-sm font-medium text-olive-400">
          Note (optional)
          <span className={`text-xs font-normal ${f.note.length > NOTE_MAX ? "text-rust-400" : "text-olive-200"}`}>{f.note.length}/{NOTE_MAX}</span>
        </span>
        <input className="ff-input" maxLength={NOTE_MAX + 20} value={f.note} onChange={set("note")} placeholder="e.g. Morning auction rate" />
        {err("note")}
      </label>
      {errors.form && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" role="alert">{errors.form}</p>}
      <button className="ff-btn-primary w-full" disabled={busy}>{busy ? "Publishing…" : "Publish price"}</button>
      <p className="flex items-start gap-1.5 text-xs text-olive-400/60">
        <Lock size={12} className="mt-0.5 shrink-0" /> Prices cannot be edited or deleted. To correct a mistake, publish a new price.
      </p>
    </form>
  );
}
