"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check, Clock, Eye, EyeOff, IdCard, ImageUp, Lock, Mail, MapPin, Phone, ShieldAlert, ShieldCheck, Sprout, User,
} from "lucide-react";
import OtpStep from "@/components/OtpStep";
import { DEMO_USERS, signIn, useSession } from "@/lib/session";
import { DISTRICTS } from "@/lib/mockData";
import {
  CNIC_RE, NAME_RE, PHONE_RE, checkImage, formatCnic, normalizePhone, passwordChecks, passwordScore,
} from "@/lib/validation";

const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_SECONDS = 60;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function IconInput({ icon: Icon, error, className = "", ...props }) {
  return (
    <div className="relative">
      <Icon size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-300" />
      <input {...props} className={`ff-input pl-11 ${error ? "border-red-400" : ""} ${className}`} />
    </div>
  );
}

function Label({ children, className = "" }) {
  return <label className={`mb-1 block text-sm font-medium text-olive-400 ${className}`}>{children}</label>;
}

function FieldError({ children }) {
  return children ? <p className="mt-1 text-xs text-red-500">{children}</p> : null;
}

export default function AuthPanel() {
  const params = useSearchParams();
  const router = useRouter();
  const [mode, setMode] = useState(params.get("mode") === "register" ? "register" : "login");
  const [step, setStep] = useState("form"); // form | otp | success | pending
  const [pendingUser, setPendingUser] = useState(null);
  const session = useSession();

  // Next keeps this page's state alive in the client router cache. After the
  // user logs out and comes back, reset the old "Welcome" screen to the form.
  if (step === "success" && session === null) {
    setStep("form");
    setPendingUser(null);
  }

  // Someone already signed in has no reason to be on /login.
  useEffect(() => {
    if (session && step !== "success") router.replace("/farmer");
  }, [session, step, router]);

  function switchMode(m) {
    setMode(m);
    setStep("form");
  }

  function onVerified() {
    if (mode === "login") {
      setStep("success");
      signIn(pendingUser);
      setTimeout(() => router.push("/farmer"), 1000);
    } else {
      setStep("pending");
    }
  }

  const heading =
    mode === "login"
      ? { title: "Sign In", sub: "Access your FairFarm marketplace account" }
      : { title: "Join FairFarm", sub: "Register as a farmer and start selling directly to buyers" };

  return (
    <div className="w-full max-w-md">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="mb-8">
        <h1 className="mb-2 font-serif text-3xl text-olive-400">{heading.title}</h1>
        <p className="text-olive-400/60">{heading.sub}</p>
      </motion.div>

      {step === "form" && (
        <div className="mb-6 flex rounded-xl border border-sage-200 bg-sage-200/40 p-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            onClick={() => switchMode("login")}
            className={`flex-1 rounded-lg py-2.5 text-sm font-medium transition-colors ${
              mode === "login" ? "bg-white font-semibold text-olive-400 shadow-sm" : "text-olive-400/70 hover:text-olive-400"
            }`}
          >
            Demo Sign In (Role-Based)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            onClick={() => switchMode("register")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-medium transition-colors ${
              mode === "register" ? "bg-white font-semibold text-rust-400 shadow-sm" : "text-olive-400/70 hover:text-olive-400"
            }`}
          >
            <Sprout size={15} /> New Farmer Registration
          </button>
        </div>
      )}

      <AnimatePresence mode="wait">
        {step === "otp" && (
          <motion.div key="otp" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}>
            <OtpStep phone={pendingUser.phone} onCancel={() => setStep("form")} onVerified={onVerified} />
          </motion.div>
        )}

        {step === "success" && (
          <motion.div key="success" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className="py-12 text-center">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 200, damping: 15 }}
              className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-sage-200"
            >
              <Check size={36} className="text-olive-400" />
            </motion.div>
            <h3 className="mb-2 font-serif text-2xl text-olive-400">Welcome, {pendingUser.name}!</h3>
            <p className="mx-auto max-w-xs text-sm text-olive-400/60">
              Role recognized: <strong className="text-rust-400">{pendingUser.roleLabel}</strong>. Redirecting to your dashboard…
            </p>
          </motion.div>
        )}

        {step === "pending" && (
          <motion.div key="pending" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="space-y-4 py-8 text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-farm-wheat">
              <Clock size={34} className="text-olive-400" />
            </div>
            <h3 className="font-serif text-2xl text-olive-400">Registration received</h3>
            <p className="text-sm text-olive-400/60">
              Thanks, {pendingUser.name}. Your account status is{" "}
              <span className="rounded bg-farm-wheat px-2 py-0.5 font-mono text-xs font-semibold text-farm-soil">PENDING_VERIFICATION</span>. A
              market officer will verify your CNIC before you can list crops.
            </p>
            <button onClick={() => switchMode("login")} className="ff-btn-outline w-full">Back to Sign In</button>
          </motion.div>
        )}

        {step === "form" && mode === "login" && (
          <motion.div key="login" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }}>
            <SignInForm onNext={(u) => { setPendingUser(u); setStep("otp"); }} />
          </motion.div>
        )}

        {step === "form" && mode === "register" && (
          <motion.div key="register" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}>
            <RegisterForm onNext={(u) => { setPendingUser(u); setStep("otp"); }} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SignInForm({ onNext }) {
  const [selected, setSelected] = useState(DEMO_USERS[0]);
  const [identifier, setIdentifier] = useState(DEMO_USERS[0].email);
  const [password, setPassword] = useState(DEMO_USERS[0].password);
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState({});
  const [fails, setFails] = useState(0);
  const [lockLeft, setLockLeft] = useState(0);

  useEffect(() => {
    if (lockLeft <= 0) return;
    const t = setTimeout(() => setLockLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [lockLeft]);

  function pickDemo(u) {
    if (!u.available) return;
    setSelected(u);
    setIdentifier(u.email);
    setPassword(u.password);
    setErrors({});
  }

  function submit(e) {
    e.preventDefault();
    if (lockLeft > 0) return;
    const id = identifier.trim();
    const er = {};
    if (!id) er.identifier = "Email or phone is required.";
    else if (!EMAIL_RE.test(id) && !PHONE_RE.test(id)) er.identifier = "Enter a valid email or a phone like 0300-1234567.";
    if (!password) er.password = "Password is required.";
    setErrors(er);
    if (Object.keys(er).length) return;

    const user = DEMO_USERS.find(
      (u) => u.available && (u.email === id.toLowerCase() || u.phone === normalizePhone(id)) && u.password === password
    );
    if (!user) {
      const n = fails + 1;
      setPassword("");
      if (n >= MAX_LOGIN_ATTEMPTS) {
        setFails(0);
        setLockLeft(LOCK_SECONDS);
        setErrors({ form: `Too many failed attempts. Try again in ${LOCK_SECONDS} seconds.` });
      } else {
        setFails(n);
        // one generic message — never reveal whether the account exists
        setErrors({ form: `Incorrect email/phone or password. ${MAX_LOGIN_ATTEMPTS - n} attempt(s) left.` });
      }
      return;
    }
    onNext(user);
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="space-y-2 rounded-xl border border-sage-200 bg-sage-200/30 p-3.5">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-olive-400">
          <ShieldCheck size={14} className="text-rust-400" />
          Select Demo User Role (Phase 1 Testing):
        </p>
        <div className="grid grid-cols-2 gap-2">
          {DEMO_USERS.map((u) => (
            <button
              key={u.id}
              type="button"
              onClick={() => pickDemo(u)}
              disabled={!u.available}
              className={`rounded-lg border p-2 text-left text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                selected.id === u.id
                  ? "border-rust-400 bg-white font-medium text-rust-400 shadow-sm"
                  : "border-sage-200 bg-white/60 text-olive-400 hover:bg-white"
              }`}
            >
              <p className="truncate font-semibold">{u.emoji} {u.name}</p>
              <p className="text-[10px] text-olive-400/70">Role: {u.roleLabel}{u.available ? "" : " · Phase 2"}</p>
            </button>
          ))}
        </div>
      </div>

      <div>
        <Label>Email or Phone Number</Label>
        <IconInput icon={Mail} value={identifier} onChange={(e) => setIdentifier(e.target.value)} error={errors.identifier}
          placeholder="farmer@fairfarm.pk or 0300-1234567" autoComplete="username" maxLength={100} />
        <FieldError>{errors.identifier}</FieldError>
      </div>

      <div>
        <Label>Password</Label>
        <div className="relative">
          <Lock size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-300" />
          <input
            type={show ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            autoComplete="current-password"
            maxLength={128}
            className={`ff-input pl-11 pr-12 ${errors.password ? "border-red-400" : ""}`}
          />
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-300 hover:text-olive-400">
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        <FieldError>{errors.password}</FieldError>
      </div>

      {errors.form && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" role="alert">{errors.form}</p>}

      <motion.button
        type="submit"
        disabled={lockLeft > 0}
        whileHover={{ scale: lockLeft > 0 ? 1 : 1.01 }}
        whileTap={{ scale: lockLeft > 0 ? 1 : 0.99 }}
        className="ff-btn-primary mt-2 w-full !py-3 text-base"
      >
        {lockLeft > 0 ? `Locked · try again in ${lockLeft}s` : `Sign In as ${selected.roleLabel}`}
      </motion.button>
      <p className="text-center text-xs text-olive-400/50">A one-time code will be sent to your phone after this step.</p>
    </form>
  );
}

function RegisterForm({ onNext }) {
  const [f, setF] = useState({ name: "", phone: "", cnic: "", district: DISTRICTS[0], password: "", confirm: "", terms: false });
  const [doc, setDoc] = useState(null); // { url, name }
  const [errors, setErrors] = useState({});

  useEffect(() => () => doc && URL.revokeObjectURL(doc.url), [doc]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const score = passwordScore(f.password);
  const meter = ["bg-neutral-200", "bg-rust-300", "bg-rust-200", "bg-sage-400", "bg-sage-500"][score];

  function onDoc(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = checkImage(file);
    if (err) {
      setErrors((x) => ({ ...x, doc: err }));
      setDoc(null);
      e.target.value = "";
      return;
    }
    setErrors((x) => ({ ...x, doc: undefined }));
    setDoc({ url: URL.createObjectURL(file), name: file.name });
  }

  function submit(e) {
    e.preventDefault();
    const er = {};
    if (!NAME_RE.test(f.name.trim())) er.name = "Use letters only (2–60 characters).";
    if (!PHONE_RE.test(f.phone.trim())) er.phone = "Format: 03XX-XXXXXXX";
    if (!CNIC_RE.test(f.cnic)) er.cnic = "Format: 12345-1234567-1";
    if (!DISTRICTS.includes(f.district)) er.district = "Choose your district.";
    if (score < 4) er.password = "Password does not meet all rules.";
    if (f.confirm !== f.password) er.confirm = "Passwords do not match.";
    if (!doc) er.doc = "Upload a photo of your CNIC.";
    if (!f.terms) er.terms = "You must accept the terms.";
    setErrors(er);
    if (Object.keys(er).length) return;
    onNext({ name: f.name.trim(), phone: normalizePhone(f.phone), district: f.district, role: "farmer", roleLabel: "Farmer" });
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="flex items-start gap-2.5 rounded-lg border border-rust-200 bg-rust-50 px-4 py-3 text-xs text-rust-600">
        <ShieldAlert size={18} className="mt-0.5 shrink-0 text-rust-500" />
        <div>
          <strong>Farmer KYC Registration:</strong>
          <p className="mt-0.5 text-rust-500/80">
            New farmers start in <span className="font-semibold text-rust-600">PENDING VERIFICATION</span> status. A market officer checks
            your CNIC before you can list crops.
          </p>
        </div>
      </div>

      <div>
        <Label>Full Name *</Label>
        <IconInput icon={User} value={f.name} onChange={set("name")} error={errors.name} placeholder="Chaudhry Ahmed Khan" autoComplete="name" maxLength={60} />
        <FieldError>{errors.name}</FieldError>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label>Phone (SMS OTP) *</Label>
          <IconInput icon={Phone} value={f.phone} onChange={set("phone")} error={errors.phone} placeholder="0300-1234567" inputMode="tel" maxLength={12} />
          <FieldError>{errors.phone}</FieldError>
        </div>
        <div>
          <Label>CNIC *</Label>
          <IconInput icon={IdCard} value={f.cnic} onChange={(e) => setF({ ...f, cnic: formatCnic(e.target.value) })} error={errors.cnic}
            placeholder="35202-1234567-1" inputMode="numeric" />
          <FieldError>{errors.cnic}</FieldError>
        </div>
      </div>

      <div>
        <Label>District / Region *</Label>
        <div className="relative">
          <MapPin size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-300" />
          <select value={f.district} onChange={set("district")} className="ff-input appearance-none pl-11">
            {DISTRICTS.map((d) => <option key={d}>{d}</option>)}
          </select>
        </div>
        <FieldError>{errors.district}</FieldError>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label className="text-xs">Password *</Label>
          <input type="password" value={f.password} onChange={set("password")} placeholder="Min 10 chars" autoComplete="new-password" maxLength={128}
            className={`ff-input text-sm ${errors.password ? "border-red-400" : ""}`} />
        </div>
        <div>
          <Label className="text-xs">Confirm Password *</Label>
          <input type="password" value={f.confirm} onChange={set("confirm")} placeholder="Repeat password" autoComplete="new-password" maxLength={128}
            className={`ff-input text-sm ${errors.confirm ? "border-red-400" : ""}`} />
        </div>
      </div>
      <div>
        <div className="flex gap-1">
          {[1, 2, 3, 4].map((i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= score ? meter : "bg-neutral-100"}`} />
          ))}
        </div>
        <ul className="mt-2 grid grid-cols-2 gap-1 text-xs">
          {passwordChecks(f.password).map((c) => (
            <li key={c.label} className={c.ok ? "text-sage-500" : "text-olive-400/50"}>{c.ok ? "✓" : "○"} {c.label}</li>
          ))}
        </ul>
        <FieldError>{errors.password || errors.confirm}</FieldError>
      </div>

      <div>
        <Label>CNIC Photo (front) *</Label>
        <label className={`flex cursor-pointer items-center gap-3 rounded-lg border border-dashed bg-white px-4 py-3 text-sm transition-colors hover:border-sage-300 ${
          errors.doc ? "border-red-400" : "border-neutral-200"}`}>
          <ImageUp size={18} className="text-olive-400" />
          <span className="truncate text-olive-400/70">{doc ? doc.name : "Upload JPG, PNG or WebP · max 2 MB"}</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onDoc} className="sr-only" />
        </label>
        <FieldError>{errors.doc}</FieldError>
        {doc && (
          // eslint-disable-next-line @next/next/no-img-element -- local blob preview
          <img src={doc.url} alt="CNIC preview" className="mt-2 h-28 w-full rounded-lg border border-neutral-200 object-cover" />
        )}
      </div>

      <label className="flex items-start gap-2 text-sm text-olive-400/70">
        <input type="checkbox" checked={f.terms} onChange={set("terms")} className="mt-1 accent-rust-400" />
        I confirm my details are correct and agree to FairFarm&apos;s terms.
      </label>
      <FieldError>{errors.terms}</FieldError>

      <motion.button type="submit" whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} className="ff-btn-primary mt-2 w-full !py-3 text-base">
        Submit Farmer Registration
      </motion.button>
    </form>
  );
}
