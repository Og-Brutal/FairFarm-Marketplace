"use client";

import { useEffect, useRef, useState } from "react";
import { CROPS, DISTRICTS, QUALITY_GRADES, REFERENCE_PRICES, UNITS } from "@/lib/mockData";
import { checkImage } from "@/lib/validation";

const DURATIONS = [6, 12, 24, 48, 72]; // hours

export default function AddListingModal({ onClose, onCreate }) {
  const [f, setF] = useState({ crop: "", quantity: "", unit: UNITS[0], grade: "A", minPrice: "", district: "", hours: 24 });
  const [photo, setPhoto] = useState(null);
  const [errors, setErrors] = useState({});
  const first = useRef(null);

  // focus first field, close on Escape
  useEffect(() => {
    first.current?.focus();
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const ref = REFERENCE_PRICES.find((p) => p.crop === f.crop);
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
    setPhoto(URL.createObjectURL(file));
  }

  function submit(e) {
    e.preventDefault();
    const er = {};
    const qty = Number(f.quantity);
    if (!CROPS.includes(f.crop)) er.crop = "Choose a crop.";
    if (!Number.isInteger(qty) || qty < 1 || qty > 100000) er.quantity = "Whole number between 1 and 100,000.";
    if (!Number.isFinite(price) || price < 1 || price > 10_000_000) er.minPrice = "Enter a price between 1 and 10,000,000.";
    if (!DISTRICTS.includes(f.district)) er.district = "Choose a district.";
    if (!DURATIONS.includes(Number(f.hours))) er.hours = "Choose a duration.";
    setErrors(er);
    if (Object.keys(er).length) return;
    onCreate({
      crop: f.crop, quantity: qty, unit: f.unit, grade: f.grade, minPrice: Math.round(price),
      district: f.district, photo, endsAt: Date.now() + Number(f.hours) * 3600 * 1000,
    });
  }

  const err = (k) => errors[k] && <span className="mt-1 block text-xs text-rust-400">{errors[k]}</span>;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-farm-soil/50 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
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
              <input className="ff-input" inputMode="numeric" value={f.quantity} onChange={set("quantity")} placeholder="e.g. 100" />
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
              <input className="ff-input" inputMode="numeric" value={f.minPrice} onChange={set("minPrice")} placeholder="e.g. 3800" />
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
              Today&apos;s mandi reference for {ref.crop}: <b>Rs {ref.price.toLocaleString("en-PK")}</b> / 40kg.
              {belowRef && " Your minimum is more than 10% below the market rate."}
            </p>
          )}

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
            <img src={photo} alt="Crop preview" className="h-36 w-full rounded-lg object-cover" />
          )}

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="ff-btn-outline flex-1">Cancel</button>
            <button className="ff-btn-primary flex-1">Publish listing</button>
          </div>
        </form>
      </div>
    </div>
  );
}
