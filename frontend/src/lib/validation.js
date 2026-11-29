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

export function formatPhone(p) {
  const d = String(p || "").replace(/\D/g, "");
  return d.length === 11 ? `${d.slice(0, 4)}-${d.slice(4)}` : d;
}
