# FairFarm

Farmer marketplace with price transparency. Verified farmers list crops, verified buyers place **sealed bids** (the highest valid bid wins at a server-enforced deadline), and market officers verify accounts and publish **append-only reference prices**. Built for the Secure Software Development course (Abdul Wahab & Ahmad Fareed).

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
- [x] **Final Activity 8**: Buyer role with real sealed bidding and server-side winner selection; listing edit; officer KYC for buyers; marketplace monitor. Security testing found and fixed 3 weaknesses: logout token reuse, photo GPS leak and lockout bypass. See [docs/FINAL_ACTIVITY8.md](docs/FINAL_ACTIVITY8.md).
- [x] **Phase 4**: security hardening and failure handling.
  - CSP and security headers, Origin check against CSRF, request size limit.
  - Logout wipes all in-memory state; an expired session sends the user back to login.
  - Common-password block plus a Weak/Moderate/Strong meter.
  - Outage banner when the backend is down, with graceful fallbacks.

## Run it (production mode)

**1. Backend (one-time setup)**

```bash
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env
```

Edit `backend/.env`:
- `ENV=production`
- Set a random `JWT_SECRET`: `python3 -c "import secrets; print(secrets.token_urlsafe(48))"`
- Fill `SMTP_*` with a Gmail address and an **App Password**. Enable 2-Step Verification first, then create the password at https://myaccount.google.com/apppasswords.

Create the first Market Officer. Public sign-up can only create farmers and buyers. The password is typed in and stored as a bcrypt hash.

```bash
.venv/bin/python -m scripts.create_officer
```

**2. Start the backend**

```bash
cd backend && .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
```

**3. Start the frontend** (production build)

```bash
cd frontend && npm install && npm run build && npm run start
```

Open http://localhost:3000. Users register with their **email**. A 6-digit code is **emailed once** to prove they own the address (it expires in 5 minutes and works once). After that they sign in with email and password. Every new farmer or buyer must also be verified by the officer before they can list crops or bid.

What production mode switches off:
- demo accounts and demo seed data
- on-screen OTP codes
- the `/docs` API explorer

If the email server is not configured, sign-in and registration return a clear "couldn't send the verification email" error instead of silently failing.

When serving over HTTPS on a real domain:
- set `COOKIE_SECURE=true` and add the site to `ALLOWED_ORIGINS` in `backend/.env`
- build the frontend with `HTTPS=true` (this turns on HSTS)

### Deploy online (Vercel + Render)

**Backend on Render** (free). In Render choose *New → Blueprint* and pick this repo; `render.yaml` creates the `fairfarm-api` service from `backend/`. Fill in the values it asks for:
- `OFFICER_EMAIL`, `OFFICER_PASSWORD`, `OFFICER_CNIC`, `OFFICER_NAME`: the officer account is created from these at every start
- `SMTP_USER`, `SMTP_PASSWORD` (Gmail App Password), `SMTP_FROM`

The free plan wipes its disk when the service restarts or sleeps, so accounts and listings reset. The officer and the sample price board (`SEED_REFERENCE_PRICES=true`) come back automatically. The first request after a sleep takes about a minute.

**Frontend on Vercel.** In the project's *Settings*:
- *Build and Deployment* → Root Directory = `frontend`, Framework = Next.js
- *Environment Variables*:
  - `BACKEND_URL` = the Render URL, e.g. `https://fairfarm-api.onrender.com`
  - `HTTPS` = `true`

Then redeploy. If the Vercel domain differs from `fair-farm-marketplace.vercel.app`, update `ALLOWED_ORIGINS` on Render.

### Development mode (demo data)

Set `ENV=development` in `backend/.env`. The backend then:
- seeds demo users and data
- shows the OTP on screen, even without email configured

Run the frontend with `npm run dev`. Demo logins are listed below. To reset the data, delete `backend/fairfarm.db` and restart.

| User | Role | Login |
|---|---|---|
| Ahmed Khan | Farmer | `farmer@fairfarm.pk` / `Farmer@2026` |
| Usman Ali | Buyer | `buyer@fairfarm.pk` / `Buyer@2026x` |
| Tariq Mahmood | Market Officer | `officer@fairfarm.pk` / `Officer@2026` |

### Tests

```bash
cd backend && .venv/bin/pip install -r requirements-dev.txt && .venv/bin/python -m pytest -q
```

The security probe (`scripts/security_probe.py`) needs a development-mode backend, because it uses the demo users.

## API

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/health` | public | Liveness check |
| POST | `/auth/register` | public | Multipart: role (farmer/buyer), name, email, CNIC, district, password and CNIC photo. Creates a `PENDING_VERIFICATION` account and **emails** an OTP |
| POST | `/auth/login` | public | Email + password. A verified email signs in straight away (sets the cookie); an unverified email gets a new code instead. Generic error; locks for 60 s after 5 failures |
| POST | `/auth/verify-otp` | public | Checks the emailed code (max 3 tries, 5 min), marks the email verified and signs in |
| POST | `/auth/resend-otp` | public | New code, 30 s cooldown |
| POST | `/auth/logout` | any | Clears the cookie |
| GET | `/auth/me` | signed in | Name, role, status, district |
| GET | `/auth/demo-accounts` | dev only | Demo logins for the login page (404 in production) |
| GET | `/users/me` | signed in | Own profile, email and CNIC **masked** |
| GET | `/officer/users?role=&status=` | officer | Farmers and buyers with full CNIC/email (others get 403) |
| POST | `/officer/users/{id}/verify` · `/reject` | officer | Review a pending account (audited) |
| GET | `/officer/users/{id}/cnic-photo` | officer | View the uploaded CNIC image (audited) |
| GET | `/officer/listings?status=` | officer | Marketplace monitor (bid amounts sealed until the deadline) |
| GET | `/market/listings?crop=&district=` | buyer | Open listings without the farmer's identity, plus your own bid |
| PUT / DELETE | `/market/listings/{id}/bid` | verified buyer | Place, change or withdraw your sealed bid. Server checks deadline and minimum |
| GET | `/market/my-bids` | buyer | Your bids: SEALED / WON / LOST / CANCELLED. The farmer's contact is shown only if you won |
| PATCH | `/listings/{id}` | owner | Edit an open listing that has no bids yet |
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
- Logout revokes **every** token for the user on the server (`token_version`), so a copied JWT stops working right away.
- Uploaded images are re-encoded, which strips EXIF/GPS metadata. Very large "decompression bomb" images are refused.
- The login lockout counts failures per account, whatever capitalisation of the email is used.
- Sealed bids: one per buyer per listing. Deadline, minimum price and verification are enforced on the server. Nobody sees any amount before the deadline, and amounts are never written to the audit log.
- Audit log for register, login, failed login, verify/reject, CNIC views, listing create/cancel and price publish.
- Append-only data: SQLite triggers reject any `UPDATE`/`DELETE` on `price_entries` and `audit_log`.
- Sealed bids: amounts never leave the server before the listing deadline; only the count does.
- User text (listing descriptions, price notes) is stored as plain text and rendered by React as text, so it is never treated as HTML. Tests check that XSS payloads don't run.
