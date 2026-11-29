# FairFarm

Farmer marketplace with price transparency. Verified farmers list crops, buyers place **sealed bids**, and market officers publish **append-only reference prices**. Built for the Secure Software Development course (Abdul Wahab & Ahmad Fareed).

## Stack

| Layer | Tech |
|---|---|
| Frontend | Next.js 16 (App Router), Tailwind CSS v4, framer-motion, Recharts (`frontend/`) |
| Backend | FastAPI, SQLAlchemy 2, Pydantic v2, bcrypt, PyJWT (`backend/`) |
| Database | SQLite (`backend/fairfarm.db`, created and seeded on first start) |

The browser only talks to the Next.js origin. Next forwards `/api/*` to FastAPI, so the JWT can live in an **httpOnly, SameSite=Strict cookie** and no CORS is needed.

## Repository layout

```
brand/      FairFarm theme tokens, logo, original project description
frontend/   Next.js app
backend/    FastAPI app (app/), tests (tests/)
docs/       Phase notes
```

## Phases

- [x] **Phase 1**: Landing page, Sign in / Register with OTP, Farmer dashboard. See [docs/PHASE1.md](docs/PHASE1.md).
- [x] **Phase 2**: FastAPI + SQLite backend.
  - Auth: bcrypt passwords, server-side OTP, JWT cookie, login lockout.
  - Roles: Farmer and Market Officer, with RBAC.
  - Officer verification dashboard; masked personal data.
- [x] **Phase 3**: two backend modules.
  - **Crop Listings**: create with photo, sealed bid counts, cancel, ownership checks.
  - **Price Transparency**: officer price board, append-only history, live landing-page prices.
- [x] **Phase 4**: security hardening and failure handling.
  - CSP and security headers, Origin check against CSRF, request size limit.
  - Logout wipes all in-memory state; an expired session sends the user back to login.
  - Common-password block plus a Weak/Moderate/Strong meter.
  - Outage banner when the backend is down, with graceful fallbacks.

## Run it locally

Backend (port 8000):

```bash
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt -r requirements-dev.txt
cp .env.example .env   # then set JWT_SECRET
.venv/bin/uvicorn app.main:app --reload --port 8000
```

Frontend (port 3000), in another terminal:

```bash
cd frontend && npm install && npm run dev
```

Open http://localhost:3000. In development the login page offers one-click demo users, served by the backend; there are no passwords in the frontend code:

| User | Role | Login |
|---|---|---|
| Ahmed Khan | Farmer | `farmer@fairfarm.pk` / `Farmer@2026` |
| Tariq Mahmood | Market Officer | `officer@fairfarm.pk` / `Officer@2026` |

The OTP is shown on screen as a "mock SMS" (development only). To reset the data, delete `backend/fairfarm.db` and restart the backend.

Run the backend tests:

```bash
cd backend && .venv/bin/python -m pytest -q
```

## API

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/health` | public | Liveness check |
| POST | `/auth/register` | public | Multipart: name, phone, CNIC, district, password and CNIC photo. Creates a `PENDING_VERIFICATION` farmer and sends an OTP |
| POST | `/auth/login` | public | Email/phone + password → OTP challenge. Generic error; locks for 60 s after 5 failures |
| POST | `/auth/verify-otp` | public | Checks the code (max 3 tries, 5 min). On login, sets the JWT cookie |
| POST | `/auth/resend-otp` | public | New code, 30 s cooldown |
| POST | `/auth/logout` | any | Clears the cookie |
| GET | `/auth/me` | signed in | Name, role, status, district |
| GET | `/auth/demo-accounts` | dev only | Demo logins for the login page (404 in production) |
| GET | `/users/me` | signed in | Own profile, phone and CNIC **masked** |
| GET | `/officer/farmers?status=` | officer | Farmers with full CNIC/phone (others get 403) |
| POST | `/officer/farmers/{id}/verify` · `/reject` | officer | Review a pending farmer (audited) |
| GET | `/officer/farmers/{id}/cnic-photo` | officer | View the uploaded CNIC image (audited) |
| POST | `/listings` | verified farmer | Multipart listing with optional photo. The deadline comes from the server clock |
| GET | `/listings/mine` | farmer | Own listings with bid **count**; the highest bid shows only after the deadline |
| GET | `/listings/{id}` | owner | One listing. Anyone else gets 404 (IDOR protection) |
| POST | `/listings/{id}/cancel` | owner | Cancel an open listing that has no bids |
| GET | `/listings/{id}/photo` | owner, officer | Listing photo |
| POST | `/prices` | officer | Publish a reference price (PKR / 40kg). There is no edit/delete route |
| GET | `/prices/latest` | public | Per crop: average of each district's latest price, with change % |
| GET | `/prices/history?crop=&district=&limit=` | public | Published entries, newest first |

## Security controls so far

- Passwords are stored as bcrypt hashes. Logins for unknown users run against a dummy hash, so response time doesn't reveal which accounts exist.
- OTP codes are stored only as HMAC hashes. They are single-use and expire; wrong attempts and resends are limited.
- JWT (HS256, algorithm pinned, 30 min) travels in an httpOnly + SameSite=Strict cookie. Missing, tampered, forged or `alg:none` tokens get 401.
- Roles are checked on the server from the database (`require_role`). A farmer calling officer routes gets 403. Public registration can only create farmers.
- Every input is validated on the server (Pydantic, unknown fields rejected). All queries go through the ORM with bound parameters. Errors never include stack traces or echo the input back.
- Uploads: extension allow-list, 2 MB limit, a check that the file really is an image (Pillow), and random file names. CNIC images can only be opened by an officer.
- Security headers:
  - Pages (Next.js) get a Content-Security-Policy, `X-Frame-Options: DENY`, `nosniff`, a `Referrer-Policy` and a `Permissions-Policy`. HSTS is added in production, and `X-Powered-By` is removed.
  - The API sends `default-src 'none'`, `no-store`, `nosniff` and `DENY`.
- CSRF defence in depth: on top of the SameSite=Strict cookie, the API rejects POST/PUT/PATCH/DELETE from an `Origin` or `Referer` that is not in `ALLOWED_ORIGINS`.
- Requests larger than 3 MB are refused with 413 before they are processed.
- Logout clears the cookie on the server, then fully reloads `/login`. This throws away all in-memory UI state, so nothing from one user's session is left for the next person.
- A 401 from any protected call (expired 30-minute token) signs the user out of the UI.
- Passwords: at least 10 characters, mixed case, a number and a symbol, and not on the common-password list. This is checked on both client and server, and the form shows a Weak/Moderate/Strong label.
- Failure handling:
  - If the backend is unreachable, the app shows a banner and checks `/health` every 10 s; the banner disappears on its own once the backend is back.
  - Public pages stay usable with fallback states. Only signed-in features stop working.
- Audit log for register, login, failed login, verify/reject, CNIC views, listing create/cancel and price publish.
- Append-only data: SQLite triggers reject any `UPDATE`/`DELETE` on `price_entries` and `audit_log`.
- Sealed bids: amounts never leave the server before the listing deadline; only the count does.
- User text (listing descriptions, price notes) is stored as plain text and rendered by React as text, so it is never treated as HTML. Tests check that XSS payloads don't run.
