"use client";

import { useEffect, useRef, useState } from "react";
import { CROPS, DISTRICTS, DURATIONS, QUALITY_GRADES, UNITS } from "@/lib/options";
import { checkImage } from "@/lib/validation";
import { post } from "@/lib/api";

const DESC_MAX = 500;

// Server field names → this form's field names (for showing server-side validation errors)
const FIELD_MAP = { min_price: "minPrice", duration_hours: "hours" };

export default function AddListingModal({ refPrices, defaultDistrict, onClose, onCreated }) {
  const [f, setF] = useState({
    crop: "", quantity: "", unit: UNITS[0], grade: "A", minPrice: "",
    district: DISTRICTS.includes(defaultDistrict) ? defaultDistrict : "", hours: 24, description: "",
  });
  const [photo, setPhoto] = useState(null); // { url, file }
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const first = useRef(null);

  // focus the first field once, on open (not on every parent re-render, or it
  // would keep yanking focus back here while you fill the form)
  useEffect(() => {
    first.current?.focus();
  }, []);

  // close on Escape
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  // free the preview URL when it changes or the modal closes
  useEffect(() => () => photo && URL.revokeObjectURL(photo.url), [photo]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const ref = refPrices?.[f.crop];
  const price = Number(f.minPrice);
  const belowRef = ref && f.unit === UNITS[0] && price > 0 && price < ref.price * 0.9;

  function onPhoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = checkImage(file);
    if (err) {
      setErrors((x) => ({ ...x, photo: err }));
      setPhoto(null);
      e.target.value = "";
      return;
    }
    setErrors((x) => ({ ...x, photo: undefined }));
    setPhoto({ url: URL.createObjectURL(file), file });
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const er = {};
    const qty = Number(f.quantity.trim());
    const minPrice = Number(f.minPrice.trim());
    const description = f.description.trim();
    if (!CROPS.includes(f.crop)) er.crop = "Choose a crop.";
    if (!/^\d+$/.test(f.quantity.trim()) || qty < 1 || qty > 100000) er.quantity = "Whole number between 1 and 100,000.";
    if (!/^\d+$/.test(f.minPrice.trim()) || minPrice < 1 || minPrice > 10_000_000) er.minPrice = "Whole rupees between 1 and 10,000,000.";
    if (!DISTRICTS.includes(f.district)) er.district = "Choose a district.";
    if (!DURATIONS.includes(Number(f.hours))) er.hours = "Choose a duration.";
    if (description.length > DESC_MAX) er.description = `Keep it under ${DESC_MAX} characters.`;
    if (Object.keys(er).length) {
      // the form scrolls inside the modal, so also say it right above the button
      setErrors({ ...er, form: "Please fix the highlighted fields above." });
      return;
    }
    setErrors({});

    const fd = new FormData();
    fd.append("crop", f.crop);
    fd.append("quantity", String(qty));
    fd.append("unit", f.unit);
    fd.append("grade", f.grade);
    fd.append("min_price", String(minPrice));
    fd.append("district", f.district);
    fd.append("duration_hours", String(f.hours)); // the server sets the actual deadline
    fd.append("description", description);
    if (photo) fd.append("photo", photo.file);

    setBusy(true);
    try {
      onCreated(await post("/listings", fd));
    } catch (err) {
      const mapped = Object.fromEntries(Object.entries(err.fields || {}).map(([k, v]) => [FIELD_MAP[k] || k, v]));
      setErrors({ ...mapped, form: err.message });
    } finally {
      setBusy(false);
    }
  }

  const err = (k) => errors[k] && <span className="mt-1 block text-xs text-rust-400">{errors[k]}</span>;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-farm-soil/50 p-0 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="add-title" className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-6 shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between">
          <h2 id="add-title" className="font-serif text-3xl">New crop listing</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-2xl leading-none text-olive-300 hover:bg-farm-sand">×</button>
        </div>

        <form onSubmit={submit} noValidate className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-olive-400">Crop</span>
              <select ref={first} className="ff-input" value={f.crop} onChange={set("crop")}>
                <option value="">Select crop</option>
                {CROPS.map((c) => <option key={c}>{c}</option>)}
              </select>
              {err("crop")}
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-olive-400">Quality grade</span>
              <select className="ff-input" value={f.grade} onChange={set("grade")}>
                {QUALITY_GRADES.map((g) => <option key={g}>{g}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-olive-400">Quantity</span>
              <input className="ff-input" inputMode="numeric" maxLength={6} value={f.quantity} onChange={set("quantity")} placeholder="e.g. 100" />
              {err("quantity")}
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-olive-400">Unit</span>
              <select className="ff-input" value={f.unit} onChange={set("unit")}>
                {UNITS.map((u) => <option key={u}>{u}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-olive-400">Minimum price (Rs / unit)</span>
              <input className="ff-input" inputMode="numeric" maxLength={8} value={f.minPrice} onChange={set("minPrice")} placeholder="e.g. 3800" />
              {err("minPrice")}
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-olive-400">District</span>
              <select className="ff-input" value={f.district} onChange={set("district")}>
                <option value="">Select district</option>
                {DISTRICTS.map((d) => <option key={d}>{d}</option>)}
              </select>
              {err("district")}
            </label>
          </div>

          {ref && f.unit === UNITS[0] && (
            <p className={`rounded-lg px-3 py-2 text-sm ${belowRef ? "bg-rust-50 text-rust-500" : "bg-sage-50 text-olive-400"}`}>
              Today&apos;s mandi reference for {f.crop}: <b>Rs {ref.price.toLocaleString("en-PK")}</b> / 40kg.
              {belowRef && " Your minimum is more than 10% below the market rate."}
            </p>
          )}

          <label className="block">
            <span className="mb-1 flex justify-between text-sm font-medium text-olive-400">
              Description (optional)
              <span className={`text-xs font-normal ${f.description.length > DESC_MAX ? "text-rust-400" : "text-olive-200"}`}>
                {f.description.length}/{DESC_MAX}
              </span>
            </span>
            <textarea
              className="ff-input min-h-20 resize-y"
              value={f.description}
              onChange={set("description")}
              maxLength={DESC_MAX + 50}
              placeholder="Variety, moisture, storage, pickup details…"
            />
            {err("description")}
          </label>

          <fieldset>
            <legend className="mb-1 text-sm font-medium text-olive-400">Bidding stays open for</legend>
            <div className="flex flex-wrap gap-2">
              {DURATIONS.map((h) => (
                <button type="button" key={h} onClick={() => setF({ ...f, hours: h })}
                  className={`rounded-full px-3 py-1 text-sm ${Number(f.hours) === h ? "bg-olive-400 text-white" : "bg-farm-sand text-olive-300"}`}>
                  {h < 24 ? `${h}h` : `${h / 24}d`}
                </button>
              ))}
            </div>
            {err("hours")}
          </fieldset>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-olive-400">Crop photo (optional)</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onPhoto}
              className="block w-full text-sm text-olive-300 file:mr-3 file:rounded-md file:border-0 file:bg-olive-400 file:px-4 file:py-2 file:text-white" />
            <span className="mt-1 block text-xs text-olive-200">JPG, PNG or WebP · max 2 MB</span>
            {err("photo")}
          </label>
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element -- local blob preview
            <img src={photo.url} alt="Crop preview" className="h-36 w-full rounded-lg object-cover" />
          )}

          {errors.form && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" role="alert">{errors.form}</p>}

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} disabled={busy} className="ff-btn-outline flex-1">Cancel</button>
            <button className="ff-btn-primary flex-1" disabled={busy}>{busy ? "Publishing…" : "Publish listing"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
