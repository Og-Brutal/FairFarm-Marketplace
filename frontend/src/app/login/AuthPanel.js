"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check, Clock, Eye, EyeOff, IdCard, ImageUp, Lock, Mail, MapPin, ShieldCheck, Sprout, User,
} from "lucide-react";
import OtpStep from "@/components/OtpStep";
import { homeFor, setSignedIn, useSession } from "@/lib/session";
import { get, post } from "@/lib/api";
import { DISTRICTS } from "@/lib/options";
import {
  CNIC_RE, NAME_RE, checkImage, formatCnic, isCommonPassword, passwordChecks, passwordScore, passwordStrength,
} from "@/lib/validation";

const ROLE_LABEL = { farmer: "Farmer", buyer: "Buyer", officer: "Market Officer" };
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
  return children ? <p data-field-error className="mt-1 text-xs text-red-500">{children}</p> : null;
}

const FIELD_LABELS = {
  name: "Full name", email: "Email", cnic: "CNIC", district: "District", password: "Password",
  confirm: "Confirm password", doc: "CNIC photo", terms: "Terms",
};

// After a failed submit on a long form, the field errors can be off-screen, so the
// user sees "nothing happen". Bring the first problem into view and focus it.
function revealFirstError(form) {
  // runs after React has rendered the new error messages
  setTimeout(() => {
    const first = form?.querySelector("[data-field-error]");
    if (!first) return;
    first.scrollIntoView({ behavior: "smooth", block: "center" });
    const field = first.parentElement?.querySelector("input, select, textarea");
    field?.focus({ preventScroll: true });
  }, 0);
}

export default function AuthPanel() {
  const params = useSearchParams();
  const router = useRouter();
  const [mode, setMode] = useState(params.get("mode") === "register" ? "register" : "login");
  const [step, setStep] = useState("form"); // form | otp | success | pending
  const [challenge, setChallenge] = useState(null); // OTP challenge from the server
  const [who, setWho] = useState(null); // { name, role, ... } after OTP
  const session = useSession();

  // Next keeps this page's state alive in the client router cache. After the
  // user logs out and comes back, reset the old "Welcome" screen to the form.
  if (step === "success" && session === null) {
    setStep("form");
    setWho(null);
    setChallenge(null);
  }

  // Someone already signed in has no reason to be on /login.
  useEffect(() => {
    if (session && step !== "success") router.replace(homeFor(session.role));
  }, [session, step, router]);

  function switchMode(m) {
    setMode(m);
    setStep("form");
  }

  function startOtp(ch) {
    setChallenge(ch);
    setStep("otp");
  }

  // Throws ApiError on a wrong/expired code; OtpStep shows the message.
  // Signed in: show the welcome screen, then go to the role's dashboard.
  function finishSignIn(user) {
    setWho(user);
    setStep("success");
    setSignedIn(user);
    setTimeout(() => router.push(homeFor(user.role)), 1200);
  }

  // The emailed code confirms the email address, and signs the user in.
  async function verifyCode(code) {
    const r = await post("/auth/verify-otp", { challenge_id: challenge.challenge_id, code });
    finishSignIn(r.user);
  }

  async function resendCode() {
    setChallenge(await post("/auth/resend-otp", { challenge_id: challenge.challenge_id }));
  }

  const heading =
    mode === "login"
      ? { title: "Sign In", sub: "Access your FairFarm marketplace account" }
      : { title: "Join FairFarm", sub: "Register as a farmer to sell, or as a buyer to bid on fresh produce" };

  return (
    <div className="w-full max-w-lg">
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
            Sign In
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
            <Sprout size={15} /> New Registration
          </button>
        </div>
      )}

      <AnimatePresence mode="wait">
        {step === "otp" && (
          <motion.div key="otp" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}>
            <OtpStep challenge={challenge} onVerify={verifyCode} onResend={resendCode} onCancel={() => setStep("form")} />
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
            <h3 className="mb-2 font-serif text-2xl text-olive-400">Welcome, {who.name}!</h3>
            <p className="mx-auto max-w-xs text-sm text-olive-400/60">
              Role recognized: <strong className="text-rust-400">{ROLE_LABEL[who.role]}</strong>. Redirecting to your dashboard…
            </p>
            {who.status === "PENDING_VERIFICATION" && (
              <p className="mx-auto mt-3 max-w-xs rounded-lg bg-farm-wheat/50 px-3 py-2 text-xs text-farm-soil">
                Email verified ✓ — a market officer will now check your CNIC before you can {who.role === "buyer" ? "bid" : "list crops"}.
              </p>
            )}
          </motion.div>
        )}

        {step === "pending" && (
          <motion.div key="pending" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="space-y-4 py-8 text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-farm-wheat">
              <Clock size={34} className="text-olive-400" />
            </div>
            <h3 className="font-serif text-2xl text-olive-400">Registration received</h3>
            <p className="text-sm text-olive-400/60">
              Thanks, {who.name}. Your account status is{" "}
              <span className="rounded bg-farm-wheat px-2 py-0.5 font-mono text-xs font-semibold text-farm-soil">PENDING_VERIFICATION</span>. A
              market officer will verify your CNIC before you can {who.role === "buyer" ? "place bids" : "list crops"}.
            </p>
            <button onClick={() => switchMode("login")} className="ff-btn-outline w-full">Back to Sign In</button>
          </motion.div>
        )}

        {step === "form" && mode === "login" && (
          <motion.div key="login" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }}>
            <SignInForm onChallenge={startOtp} onSignedIn={finishSignIn} />
          </motion.div>
        )}

        {step === "form" && mode === "register" && (
          <motion.div key="register" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}>
            <RegisterForm onChallenge={startOtp} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const DEMO_EMOJI = { farmer: "👨‍🌾", buyer: "🧾", officer: "🛡️" };

function SignInForm({ onChallenge, onSignedIn }) {
  // Demo users come from the backend's development-only endpoint, so no
  // password is ever compiled into the frontend bundle.
  const [demos, setDemos] = useState([]);
  const [selectedRole, setSelectedRole] = useState("farmer");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [lockLeft, setLockLeft] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    get("/auth/demo-accounts", { signal: ctrl.signal })
      .then((list) => {
        setDemos(list);
        const first = list[0];
        if (first) {
          setSelectedRole(first.role);
          setIdentifier(first.identifier);
          setPassword(first.password);
        }
      })
      .catch(() => {}); // not available in production — the box just stays hidden
    return () => ctrl.abort();
  }, []);

  useEffect(() => {
    if (lockLeft <= 0) return;
    const t = setTimeout(() => setLockLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [lockLeft]);

  function pickDemo(d) {
    setSelectedRole(d.role);
    setIdentifier(d.identifier);
    setPassword(d.password);
    setErrors({});
  }

  async function submit(e) {
    e.preventDefault();
    if (lockLeft > 0 || busy) return;
    const id = identifier.trim();
    const er = {};
    if (!id) er.identifier = "Email is required."; 
    else if (id.length > 120) er.identifier = "Too long.";
    else if (!EMAIL_RE.test(id)) er.identifier = "Enter a valid email address.";
    if (!password) er.password = "Password is required.";
    setErrors(er);
    if (Object.keys(er).length) return;

    setBusy(true);
    try {
      const r = await post("/auth/login", { identifier: id, password });
      // verified email → signed in by password; unverified → a code was just emailed
      if (r.otp_required) onChallenge(r);
      else onSignedIn(r.user);
    } catch (err) {
      setPassword("");
      if (err.status === 429) {
        const secs = Number(err.message.match(/(\d+) seconds/)?.[1] || 60);
        setLockLeft(secs);
      }
      setErrors({ form: err.message });
    } finally {
      setBusy(false);
    }
  }

  const roleLabel = ROLE_LABEL[selectedRole] || "User";

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {demos.length > 0 && (
        <div className="space-y-2 rounded-xl border border-sage-200 bg-sage-200/30 p-3.5">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-olive-400">
            <ShieldCheck size={14} className="text-rust-400" />
            Select Demo User Role (development only):
          </p>
          <div className="grid grid-cols-3 gap-2">
            {demos.map((d) => (
              <button
                key={d.role}
                type="button"
                onClick={() => pickDemo(d)}
                className={`rounded-lg border p-2 text-left text-xs transition-colors ${
                  selectedRole === d.role && identifier === d.identifier
                    ? "border-rust-400 bg-white font-medium text-rust-400 shadow-sm"
                    : "border-sage-200 bg-white/60 text-olive-400 hover:bg-white"
                }`}
              >
                <p className="truncate font-semibold">{DEMO_EMOJI[d.role]} {d.name}</p>
                <p className="text-[10px] text-olive-400/70">Role: {ROLE_LABEL[d.role]}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        <Label>Email</Label>
        <IconInput icon={Mail} value={identifier} onChange={(e) => setIdentifier(e.target.value)} error={errors.identifier}
          type="email" placeholder="you@example.com" autoComplete="username" maxLength={120} />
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
        disabled={lockLeft > 0 || busy}
        whileHover={{ scale: lockLeft > 0 ? 1 : 1.01 }}
        whileTap={{ scale: lockLeft > 0 ? 1 : 0.99 }}
        className="ff-btn-primary mt-2 w-full !py-3 text-base"
      >
        {lockLeft > 0 ? `Locked · try again in ${lockLeft}s` : busy ? "Checking…" : demos.length ? `Sign In as ${roleLabel}` : "Sign In"}
      </motion.button>
      <p className="text-center text-xs text-olive-400/50">New here? Register first — we email you a code once to verify your address.</p>
    </form>
  );
}

function RegisterForm({ onChallenge }) {
  const [f, setF] = useState({ role: "farmer", name: "", email: "", cnic: "", district: DISTRICTS[0], password: "", confirm: "", terms: false });
  const [doc, setDoc] = useState(null); // { url, name }
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const formRef = useRef(null);

  useEffect(() => () => doc && URL.revokeObjectURL(doc.url), [doc]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const strength = passwordStrength(f.password);
  const score = isCommonPassword(f.password) ? 1 : passwordScore(f.password);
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
    setDoc({ url: URL.createObjectURL(file), name: file.name, file });
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const er = {};
    if (!NAME_RE.test(f.name.trim())) er.name = "Use letters only (2–60 characters).";
    if (!EMAIL_RE.test(f.email.trim()) || f.email.trim().length > 120) er.email = "Enter a valid email, e.g. name@example.com";
    if (!CNIC_RE.test(f.cnic)) er.cnic = "Format: 12345-1234567-1";
    if (!DISTRICTS.includes(f.district)) er.district = "Choose your district.";
    if (isCommonPassword(f.password)) er.password = "This password is too common. Choose another one.";
    else if (score < 4) er.password = "Password does not meet all rules.";
    if (f.confirm !== f.password) er.confirm = "Passwords do not match.";
    if (!doc) er.doc = "Upload a photo of your CNIC.";
    if (!f.terms) er.terms = "You must accept the terms.";
    if (Object.keys(er).length) {
      const names = Object.keys(er).map((k) => FIELD_LABELS[k]).join(", ");
      setErrors({ ...er, form: `Please fix ${Object.keys(er).length === 1 ? "this field" : "these fields"}: ${names}.` });
      revealFirstError(formRef.current);
      return;
    }
    setErrors({});
    const fd = new FormData();
    fd.append("role", f.role);
    fd.append("name", f.name.trim());
    fd.append("email", f.email.trim().toLowerCase());
    fd.append("cnic", f.cnic);
    fd.append("district", f.district);
    fd.append("password", f.password);
    fd.append("cnic_photo", doc.file);
    setBusy(true);
    try {
      onChallenge(await post("/auth/register", fd));
    } catch (err) {
      // server-side validation messages map back onto the same fields
      setErrors({ ...err.fields, doc: err.fields?.cnic_photo, form: err.message });
      revealFirstError(formRef.current);
    } finally {
      setBusy(false);
    }
  }

  const checks = passwordChecks(f.password);
  const action = f.role === "buyer" ? "bid on crops" : "list crops";

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="space-y-6">
      {/* account type */}
      <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Account type">
        {[
          ["farmer", "👨‍🌾", "Sell my crops", "I'm a farmer"],
          ["buyer", "🧾", "Buy crops", "Trader / retailer"],
        ].map(([r, icon, title, sub]) => {
          const on = f.role === r;
          return (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setF({ ...f, role: r })}
              className={`relative flex items-center gap-3 rounded-2xl border-2 p-4 text-left transition-all ${
                on ? "border-rust-400 bg-rust-50/60 shadow-sm" : "border-sage-200 bg-white hover:border-sage-300"
              }`}
            >
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-2xl ${on ? "bg-white" : "bg-farm-sand"}`}>{icon}</span>
              <span>
                <span className={`block font-semibold ${on ? "text-rust-400" : "text-olive-400"}`}>{title}</span>
                <span className="block text-xs text-olive-400/60">{sub}</span>
              </span>
              {on && (
                <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-rust-400 text-white">
                  <Check size={12} strokeWidth={3} />
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="space-y-6 rounded-2xl border border-sage-100 bg-white p-5 shadow-sm sm:p-6">
        {/* 1. details */}
        <Section n="1" title="Your details">
          <div>
            <Label>Full name</Label>
            <IconInput icon={User} value={f.name} onChange={set("name")} error={errors.name} placeholder="Chaudhry Ahmed Khan" autoComplete="name" maxLength={60} />
            <FieldError>{errors.name}</FieldError>
          </div>
          <div>
            <Label>Email</Label>
            <IconInput icon={Mail} type="email" value={f.email} onChange={set("email")} error={errors.email}
              placeholder="you@example.com" autoComplete="email" maxLength={120} />
            <FieldError>{errors.email}</FieldError>
            {!errors.email && <p className="mt-1 text-xs text-olive-400/50">We&apos;ll email you a 6-digit code to confirm it.</p>}
          </div>
        </Section>

        {/* 2. identity */}
        <Section n="2" title="Identity check" hint={`A market officer reviews your CNIC before you can ${action}.`}>
          <div className="grid gap-4 sm:grid-cols-5">
            <div className="sm:col-span-3">
              <Label>CNIC number</Label>
              <IconInput icon={IdCard} value={f.cnic} onChange={(e) => setF({ ...f, cnic: formatCnic(e.target.value) })} error={errors.cnic}
                placeholder="35202-1234567-1" inputMode="numeric" />
              <FieldError>{errors.cnic}</FieldError>
            </div>
            <div className="sm:col-span-2">
              <Label>District</Label>
              <div className="relative">
                <MapPin size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-300" />
                <select value={f.district} onChange={set("district")} className="ff-input appearance-none pl-11">
                  {DISTRICTS.map((d) => <option key={d}>{d}</option>)}
                </select>
              </div>
              <FieldError>{errors.district}</FieldError>
            </div>
          </div>
          <div>
            <Label>CNIC photo (front side)</Label>
            <label
              className={`group flex cursor-pointer items-center gap-4 rounded-xl border-2 border-dashed p-3 transition-colors ${
                errors.doc ? "border-red-300 bg-red-50/40" : doc ? "border-sage-300 bg-sage-50/60" : "border-neutral-200 bg-farm-cream hover:border-sage-300"
              }`}
            >
              {doc ? (
                // eslint-disable-next-line @next/next/no-img-element -- local blob preview
                <img src={doc.url} alt="CNIC preview" className="h-14 w-20 shrink-0 rounded-lg object-cover" />
              ) : (
                <span className="flex h-14 w-20 shrink-0 items-center justify-center rounded-lg bg-white text-olive-400 group-hover:text-rust-400">
                  <ImageUp size={22} />
                </span>
              )}
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-olive-400">{doc ? doc.name : "Click to upload"}</span>
                <span className="block text-xs text-olive-400/50">{doc ? "Click to choose a different photo" : "JPG, PNG or WebP · up to 2 MB"}</span>
              </span>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onDoc} className="sr-only" />
            </label>
            <FieldError>{errors.doc}</FieldError>
          </div>
        </Section>

        {/* 3. password */}
        <Section n="3" title="Password">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Password</Label>
              <input type="password" value={f.password} onChange={set("password")} placeholder="At least 10 characters" autoComplete="new-password" maxLength={128}
                className={`ff-input ${errors.password ? "border-red-400" : ""}`} />
            </div>
            <div>
              <Label>Confirm password</Label>
              <input type="password" value={f.confirm} onChange={set("confirm")} placeholder="Type it again" autoComplete="new-password" maxLength={128}
                className={`ff-input ${errors.confirm ? "border-red-400" : ""}`} />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-3">
              <div className="flex flex-1 gap-1">
                {[1, 2, 3, 4].map((i) => (
                  <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${i <= score ? meter : "bg-neutral-100"}`} />
                ))}
              </div>
              {strength.label && <span className={`shrink-0 text-xs font-semibold ${strength.tone}`} aria-live="polite">{strength.label}</span>}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {checks.map((c) => (
                <span
                  key={c.label}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    c.ok ? "bg-sage-100 text-olive-400" : "bg-farm-sand text-olive-400/50"
                  }`}
                >
                  {c.ok ? <Check size={11} strokeWidth={3} /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                  {c.label}
                </span>
              ))}
            </div>
            <FieldError>{errors.password || errors.confirm}</FieldError>
          </div>
        </Section>
      </div>

      <div className="space-y-4">
        <label className="flex cursor-pointer items-start gap-3 rounded-xl px-1 text-sm text-olive-400/80">
          <input type="checkbox" checked={f.terms} onChange={set("terms")} className="mt-0.5 h-4 w-4 accent-rust-400" />
          <span>I confirm my details are correct and agree to FairFarm&apos;s terms.</span>
        </label>
        <FieldError>{errors.terms}</FieldError>

        {errors.form && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600" role="alert">{errors.form}</p>}

        <motion.button type="submit" disabled={busy} whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} className="ff-btn-primary w-full !rounded-xl !py-3.5 text-base">
          {busy ? "Creating your account…" : f.role === "buyer" ? "Create buyer account" : "Create farmer account"}
        </motion.button>
        <p className="flex items-center justify-center gap-1.5 text-xs text-olive-400/50">
          <ShieldCheck size={13} /> Your CNIC is visible only to market officers.
        </p>
      </div>
    </form>
  );
}

function Section({ n, title, hint, children }) {
  return (
    <section className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-olive-400 text-xs font-bold text-white">{n}</span>
        <div>
          <h3 className="font-semibold text-olive-400">{title}</h3>
          {hint && <p className="text-xs text-olive-400/60">{hint}</p>}
        </div>
      </div>
      <div className="space-y-4 sm:pl-10">{children}</div>
    </section>
  );
}
