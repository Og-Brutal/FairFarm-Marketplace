// Client-side validation helpers. These improve UX only — the backend
// (Phase 2+) must repeat every check, because browser checks can be bypassed.

export const PHONE_RE = /^03\d{2}-?\d{7}$/; // 03XX-XXXXXXX
export const CNIC_RE = /^\d{5}-\d{7}-\d$/; // 12345-1234567-1
export const NAME_RE = /^[A-Za-z][A-Za-z .'-]{1,59}$/;

export function normalizePhone(v) {
  return v.replace(/[^\d]/g, "");
}

// Auto-insert dashes while the user types a CNIC
export function formatCnic(v) {
  const d = v.replace(/\D/g, "").slice(0, 13);
  if (d.length <= 5) return d;
  if (d.length <= 12) return `${d.slice(0, 5)}-${d.slice(5)}`;
  return `${d.slice(0, 5)}-${d.slice(5, 12)}-${d.slice(12)}`;
}

export function passwordChecks(pw) {
  return [
    { label: "At least 10 characters", ok: pw.length >= 10 },
    { label: "Upper and lower case letters", ok: /[a-z]/.test(pw) && /[A-Z]/.test(pw) },
    { label: "At least one number", ok: /\d/.test(pw) },
    { label: "At least one symbol", ok: /[^A-Za-z0-9]/.test(pw) },
  ];
}

export function passwordScore(pw) {
  return passwordChecks(pw).filter((c) => c.ok).length; // 0..4
}

// Frequently used passwords that pass the character rules but are guessed first.
// The server keeps the same list (backend/app/schemas.py) and is the real check.
const COMMON = [
  "password@123", "password@1234", "pakistan@123", "pakistan@1234", "welcome@123", "admin@12345",
  "qwerty@12345", "abcd@123456", "farmer@12345", "fairfarm@123", "p@ssw0rd123", "iloveyou@123",
];

export function isCommonPassword(pw) {
  return COMMON.includes(pw.trim().toLowerCase());
}

// Weak / Moderate / Strong rating shown under the password field.
export function passwordStrength(pw) {
  if (!pw) return { score: 0, label: "", tone: "" };
  if (isCommonPassword(pw)) return { score: 1, label: "Weak — this is a very common password", tone: "text-rust-400" };
  let score = passwordScore(pw);
  if (score === 4 && pw.length >= 14) score = 5;
  if (score <= 2) return { score, label: "Weak", tone: "text-rust-400" };
  if (score === 3) return { score, label: "Moderate", tone: "text-rust-200" };
  return { score, label: score === 5 ? "Strong" : "Strong enough", tone: "text-sage-500" };
}

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

export function checkImage(file) {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return "Only JPG, PNG or WebP images are allowed.";
  if (file.size > MAX_IMAGE_BYTES) return "Image must be 2 MB or smaller.";
  return null;
}

// Display masking for personal data (CNIC / phone) — see Activity 2 "security-aware display".
export function maskPhone(p) {
  const d = String(p || "").replace(/\D/g, "");
  return d.length >= 6 ? `${d.slice(0, 4)}•••••${d.slice(-2)}` : "•••";
}

export function maskCnic(c) {
  return /^\d{5}-\d{7}-\d$/.test(c || "") ? `${c.slice(0, 5)}-•••••••-${c.slice(-1)}` : "•••";
}

export function maskEmail(e) {
  const [local, domain] = String(e || "").split("@");
  return domain ? `${local.slice(0, 2)}•••@${domain}` : "•••";
}

export function formatPhone(p) {
  const d = String(p || "").replace(/\D/g, "");
  return d.length === 11 ? `${d.slice(0, 4)}-${d.slice(4)}` : d;
}
