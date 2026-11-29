# FairFarm — Final Activity 8

**Final Project Completion, Security Testing and Validation**
Group: Abdul Wahab (23F-3043), Ahmad Fareed (23F-3008)
Stack: Next.js 16 · FastAPI · SQLite

---

## Module ownership

| Member | Module | What it covers |
|---|---|---|
| **Abdul Wahab** | **Module 1 — Crop Listings & Sealed Bidding** | Farmer listings (create, edit, cancel, photos); the buyer marketplace; sealed bids; server-side deadline and winner selection; releasing contacts after a sale |
| **Ahmad Fareed** | **Module 2 — Price Transparency & Market Oversight** | Officer price board; append-only price history; public price charts; farmer/buyer KYC verification; officer listings monitor |
| Both | Shared | Authentication (password + OTP + JWT), role-based access, security testing and fixes (Part B) |

---

## PART A — Individual module completion

### Task 1: Review — issues found in the existing implementation

| # | Module | Issue found | Type |
|---|---|---|---|
| A1 | Listings & Bidding | There was **no Buyer role**. Bids existed only as seed data, so the core sealed-bid flow could not be used. | Missing feature |
| A2 | Listings & Bidding | After the deadline a listing stayed `OPEN` forever. No winner was selected. | Incomplete logic |
| A3 | Listings & Bidding | The farmer and the winning buyer never received each other's contact details, so a sale could not be completed. | Missing feature |
| A4 | Listings & Bidding | A listing could not be **edited**. The only option was to cancel it. | Missing update operation |
| A5 | Price & Oversight | Officers could verify **farmers only**. Buyers had no KYC path. | Incomplete RBAC |
| A6 | Price & Oversight | Officers could not **monitor the marketplace**; there was no view of all listings or their outcomes. | Missing feature |
| A7 | Price & Oversight | The CNIC photo and verification routes were farmer-specific (`/officer/farmers`), which blocked buyers. | Integration problem |

### Task 2: Missing work that was completed

**Module 1 — Crop Listings & Sealed Bidding (Abdul Wahab)**

- **Buyer role**
  - Buyers register (role picker on the sign-up form) and are verified by an officer.
  - A buyer dashboard at `/buyer` has two parts: *Marketplace* and *My bids*.
- **Sealed bidding** (`PUT/DELETE /market/listings/{id}/bid`)
  - Each buyer has one bid per listing and can change or withdraw it before the deadline.
  - The server checks, using its own clock, that the buyer is verified, the listing is open, the deadline hasn't passed, and the bid is at least the minimum price.
  - Bid amounts are never returned to other buyers, to the farmer or to officers before the deadline. Bid amounts are also kept out of the audit log.
- **Winner selection** (`app/bidding.py: close_due_listings`)
  - At the deadline, the highest bid at or above the minimum wins (on a tie, the earliest bid). The listing becomes `SOLD`.
  - With no valid bid the listing becomes `EXPIRED`.
  - This runs on the server before every listing or bid read and write, so it never depends on the browser.
- **Contact release:** only after a sale does the farmer see the winning buyer's name and phone, and the winning buyer see the farmer's. Losing bidders never see either.
- **Edit listing** (`PATCH /listings/{id}`): only while the listing is open **and has no bids**, so a farmer can't change the terms (for example, raise the minimum) under a bid that has already been placed.
- **Buyer photo access:** buyers can see photos of open listings and of listings they won, nothing else.

**Module 2 — Price Transparency & Market Oversight (Ahmad Fareed)**

- **Verification for farmers and buyers** (`/officer/users?role=&status=`), with role filters on the officer dashboard and audited CNIC viewing.
- **Marketplace monitor** (`GET /officer/listings`): every listing with farmer, bid count, deadline and status. The winning amount is shown only after the sale.
- Officer-only access was re-checked on all of the officer routes above (see the test cases below).

### Task 3: Verification

- **68 automated backend tests** (`backend/tests/`) pass, including the new `test_market.py` (bidding rules, sealed amounts, winner selection, contact release, edit rules, buyer registration).
- End-to-end check in the browser:
  - A buyer opens the marketplace, a bid below the minimum is rejected, a valid bid updates, and *My bids* shows *Sealed* / *Not selected*.
  - The farmer sees **"Sold to Sana Rafiq · 0311-1222333"** on the sold Cotton listing, and *Ended — no valid bid* on the expired Rice listing.
  - The officer sees pending farmers **and** buyers, plus the listings monitor.
- Frontend `npm run lint` and `npm run build` pass.

---

## PART B — Final security testing and validation

Testing was done with an automated probe that runs against the real running API (`backend/scripts/security_probe.py`), plus the pytest suite.

- **Before** the fixes: [evidence/security_probe_BEFORE.txt](evidence/security_probe_BEFORE.txt), **16 passed, 3 failed**
- **After** the fixes: [evidence/security_probe_AFTER.txt](evidence/security_probe_AFTER.txt), **19 passed, 0 failed**

### Task 1 & 2: Security test cases

| # | Area | Test (input / action) | Expected | Before | After |
|---|---|---|---|---|---|
| 1 | Authentication | Call `/listings/mine` without logging in | 401 | 401 ✅ | 401 ✅ |
| 2 | Authentication | Call a protected API with a JWT whose signature was changed | 401 | 401 ✅ | 401 ✅ |
| 3 | Authorization | Farmer calls the officer-only `/officer/users` | 403 | 403 ✅ | 403 ✅ |
| 4 | Authorization | Farmer tries to publish an official price | 403 | 403 ✅ | 403 ✅ |
| 5 | IDOR | Another farmer opens and cancels listing id 1 by changing the id | 404 | 404 ✅ | 404 ✅ |
| 6 | Session | Re-use a copied JWT **after logout** | 401 | **200 ❌** | 401 ✅ |
| 7 | Input | Submit an empty listing form / a 5,000-character description | 422 | 422 ✅ | 422 ✅ |
| 8 | XSS | Description `<script>alert(1)</script><img src=x onerror=alert(2)>` | Stored and shown as plain text, never executed | ✅ | ✅ |
| 9 | SQL injection | Login with `admin' OR '1'='1' --`; price filter `Wheat' OR '1'='1` | No login; `[]` | ✅ | ✅ |
| 10 | Upload | `.php` file, fake `.jpg`, file over 2 MB | 422 | ✅ | ✅ |
| 11 | Privacy | Upload a phone photo containing **GPS EXIF** coordinates | GPS removed from the stored file | **GPS present ❌** | stripped ✅ |
| 12 | Exposure | Own profile / login response | Masked phone and CNIC only; no account data | ✅ | ✅ |
| 13 | Brute force | 5 wrong passwords by **email**, then try by **phone** | 429 locked | **401 ❌** | 429 ✅ |
| 14 | Bidding (pytest) | Bid below the minimum, bid after the deadline, unverified buyer bids, farmer bids | 422 / 404 / 403 / 403 | — (new) | ✅ |
| 15 | Bidding (pytest) | Another buyer, the farmer or an officer tries to see bid amounts before the deadline | No amounts anywhere | — (new) | ✅ |

The browser checks (test 8 in the UI, storage) are recorded in Activity 6/Phase 4: `localStorage`/`sessionStorage` are empty, and the JWT is in an httpOnly cookie, so `document.cookie` is empty.

### Task 3: Weaknesses identified and corrected

| | W1 — Logout did not end the session on the server | W2 — Photos leaked the farm's GPS location | W3 — Brute-force limit could be bypassed |
|---|---|---|---|
| **Module** | Authentication (shared) | Listings (Module 1) and CNIC uploads | Authentication (shared) |
| **Weakness** | Logout only deleted the browser cookie. A copied JWT (stolen through XSS, a shared computer or proxy logs) kept working for up to 30 minutes. | Uploaded images were stored byte-for-byte, so EXIF metadata — GPS coordinates, device model, time — was served to whoever could view the photo. The project brief lists farm location as sensitive data (middlemen use it to pressure farmers). | The 5-failure lockout was counted per *identifier string*. Alternating email and phone gave an attacker twice the guesses, and more after every lock. |
| **How it was found** | Security probe test 6: after logout, the old token still returned **200** on `/auth/me`. | Security probe test 11: uploaded a JPEG with GPS EXIF and read it back, and GPS was still present. | Security probe test 13: after 5 failures by email, the phone login still returned **401** (not locked). |
| **Impact** | Session hijacking continues after the user believes they have logged out. | Exposes the farm's physical location and device details; physical risk to farmers. | Faster password guessing against farmer accounts. |
| **Correction** | Added `token_version` to each user and a `ver` claim to each JWT. Logout increments the version, so **every earlier token is rejected**. Tokens without `ver` are refused. (`app/security.py`, `routers/auth.py`) | Every image is **re-encoded from its pixels only**, which drops EXIF, GPS, ICC profiles and any trailing hidden data. Orientation is preserved. Also added a decompression-bomb guard (pixel limit). (`app/uploads.py`) | The lockout key is now the **account** (`user:<id>`), whatever identifier is used. Unknown identifiers keep their own counter. (`routers/auth.py`) |
| **Verified by** | Probe test 6 → 401; `test_logout_revokes_copied_token`, `test_token_without_version_is_rejected` | Probe test 11 → stripped; `test_uploaded_photo_has_gps_and_exif_removed`, `test_decompression_bomb_rejected` | Probe test 13 → 429; `test_lockout_counts_per_account_not_per_identifier` |

Controls that **passed** testing are recorded above as evidence, not reported as vulnerabilities. These were: auth, RBAC, IDOR, validation, XSS, SQL injection, uploads, data exposure, the CSRF Origin check, the request-size limit and security headers.

### Known residual risks (accepted for this project)

- **Registration rate limiting.** Registration is not rate-limited per IP: behind the Next.js proxy every request arrives from `127.0.0.1`. A production deployment should rate-limit at the edge (reverse proxy or WAF).
- **Account existence on sign-up.** Registration answers *"An account with this phone number or CNIC already exists"*. This tells someone that the account exists, but it is needed for usability on sign-up. Login itself does not reveal it.
- **CSP allows inline scripts.** CSP uses `'unsafe-inline'` for scripts because the pages are statically prerendered (Next.js nonces require dynamic rendering). React's escaping, and never using `dangerouslySetInnerHTML`, remain the XSS defence.
- **Development-only conveniences.** The OTP is shown on screen and the demo accounts endpoint exists only when `ENV=development`; `test_production_hides_demo_accounts_and_dev_otp` verifies both are off in production.

### Task 4: Final verification

After the corrections:

- The probe was re-run: **19/19 pass** (`evidence/security_probe_AFTER.txt`).
- The full suite was re-run: **68/68 pass**.

Reproduce with:

```bash
cd backend && .venv/bin/python -m pytest -q
```

Then, with the backend running:

```bash
cd backend && .venv/bin/python scripts/security_probe.py
```

> The probe's brute-force check locks the officer demo account for 60 seconds.

---

## Screenshots to attach (taken by the group)

1. Buyer marketplace and the *Place sealed bid* dialog showing the "must be at least Rs …" error
2. *My bids* tab (Sealed / Not selected / You won with farmer contact)
3. Farmer dashboard: the sold listing showing **Sold to … phone**, and the *Ended — no valid bid* listing
4. Officer dashboard: pending farmers **and** buyers, plus the *Marketplace listings* monitor
5. Terminal: `security_probe_BEFORE.txt` (3 FAIL) next to `security_probe_AFTER.txt` (19 PASS)
6. Terminal: `pytest -q` → 68 passed
