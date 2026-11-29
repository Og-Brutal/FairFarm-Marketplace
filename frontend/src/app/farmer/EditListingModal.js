"use client";

import { useEffect, useRef, useState } from "react";
import { QUALITY_GRADES } from "@/lib/options";
import { patch } from "@/lib/api";

const DESC_MAX = 500;

// Edit an open listing that has no bids yet. The server refuses edits once a
// buyer has bid, so terms can't change under someone's sealed bid.
export default function EditListingModal({ listing, onClose, onSaved }) {
  const [f, setF] = useState({
    quantity: String(listing.quantity),
    minPrice: String(listing.min_price),
    grade: listing.grade,
    description: listing.description || "",
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const first = useRef(null);

  // focus the first field once, on open — not on every parent re-render
  useEffect(() => {
    first.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const er = {};
    const qty = Number(f.quantity.trim());
    const price = Number(f.minPrice.trim());
    const description = f.description.trim();
    if (!/^\d+$/.test(f.quantity.trim()) || qty < 1 || qty > 100000) er.quantity = "Whole number between 1 and 100,000.";
    if (!/^\d+$/.test(f.minPrice.trim()) || price < 1 || price > 10_000_000) er.min_price = "Whole rupees between 1 and 10,000,000.";
    if (description.length > DESC_MAX) er.description = `Keep it under ${DESC_MAX} characters.`;
    setErrors(er);
    if (Object.keys(er).length) return;

    // send only what changed
    const changes = {};
    if (qty !== listing.quantity) changes.quantity = qty;
    if (price !== listing.min_price) changes.min_price = price;
    if (f.grade !== listing.grade) changes.grade = f.grade;
    if (description !== (listing.description || "")) changes.description = description;
    if (!Object.keys(changes).length) return onClose();

    setBusy(true);
    try {
      onSaved(await patch(`/listings/${listing.id}`, changes));
    } catch (err) {
      setErrors({ ...err.fields, form: err.message });
    } finally {
      setBusy(false);
    }
  }

  const err = (k) => errors[k] && <span className="mt-1 block text-xs text-rust-400">{errors[k]}</span>;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-farm-soil/50 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="edit-title" className="w-full max-w-lg rounded-t-2xl bg-white p-6 shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between">
          <h2 id="edit-title" className="font-serif text-3xl">Edit {listing.crop} listing</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-2xl leading-none text-olive-300 hover:bg-farm-sand">×</button>
        </div>
        <p className="mt-1 text-sm text-olive-400/60">L-{listing.id} · {listing.unit} · {listing.district}. You can edit until the first bid arrives.</p>

        <form onSubmit={submit} noValidate className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-olive-400">Quantity</span>
              <input ref={first} className="ff-input" inputMode="numeric" maxLength={6} value={f.quantity} onChange={set("quantity")} />
              {err("quantity")}
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-olive-400">Minimum (Rs)</span>
              <input className="ff-input" inputMode="numeric" maxLength={8} value={f.minPrice} onChange={set("minPrice")} />
              {err("min_price")}
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-olive-400">Grade</span>
              <select className="ff-input" value={f.grade} onChange={set("grade")}>
                {QUALITY_GRADES.map((g) => <option key={g}>{g}</option>)}
              </select>
            </label>
          </div>
          <label className="block">
            <span className="mb-1 flex justify-between text-sm font-medium text-olive-400">
              Description
              <span className={`text-xs font-normal ${f.description.length > DESC_MAX ? "text-rust-400" : "text-olive-200"}`}>{f.description.length}/{DESC_MAX}</span>
            </span>
            <textarea className="ff-input min-h-20 resize-y" maxLength={DESC_MAX + 50} value={f.description} onChange={set("description")} />
            {err("description")}
          </label>
          {errors.form && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" role="alert">{errors.form}</p>}
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} disabled={busy} className="ff-btn-outline flex-1">Cancel</button>
            <button className="ff-btn-primary flex-1" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
