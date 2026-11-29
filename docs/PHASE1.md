# FairFarm — Phase 1 Submission

**Farmer Marketplace with Price Transparency** · Secure Software Development project

## 1. Project information

| | |
|---|---|
| Project name | FairFarm — Farmer Marketplace with Price Transparency |
| Group members | Abdul Wahab (23F-3043), Ahmad Fareed (23F-3008) |
| Primary user role (Phase 1) | Farmer. Registration UI already shows all 5 roles (Buyer, Market Officer, Transport Provider, System Admin are marked "coming soon"). |
| Tech stack | Next.js 16 (App Router) + Tailwind CSS v4 · FastAPI + SQLite from Phase 2 |

## 2. Live website

- Public URL: _add the Vercel URL after deploying `frontend/`_
- GitHub: https://github.com/Og-Brutal/FairFarm-Marketplace

## 3. Developed pages

1. **Landing page (`/`)**: logo splash screen, a scroll-aware navbar with an animated active-section indicator, and these sections:
   - Hero with platform stats
   - Live "Market Activity" price cards
   - Animated "How FairFarm Works" timeline (4 steps)
   - Interactive "Price History & Trends" chart (Recharts)
   - Wave footer
2. **Sign in / Register (`/login`)**: split-screen page with an olive brand panel and two tabs.
   - *Demo Sign In (Role-Based)*: demo-user role cards, email or phone + password, then phone OTP. Market Officer is shown but enabled only in Phase 2.
   - *New Farmer Registration*: KYC notice, name, phone, auto-formatted CNIC, district, password with a strength meter, CNIC photo upload with preview, and the OTP step. A new account ends in the `PENDING_VERIFICATION` status until a market officer approves it.
3. **Farmer dashboard (`/farmer`)**: protected page for signed-in farmers. It shows:
   - stats cards
   - search plus status filters (Open / Ending soon / Sold / Ended)
   - listing cards with live countdowns and a sealed-bid count (amounts stay hidden until the deadline)
   - the mandi reference price shown next to the farmer's own minimum
   - a "New crop listing" modal

## 4. JavaScript / React interactions

1. **Live auction countdown.** One shared 1-second clock (`useSyncExternalStore`) drives every listing card. When a deadline passes, the card moves from *Open* → *Ending soon* (< 2 h) → *Ended* by itself, and the stats update too.
2. **Interactive price-transparency chart.** A Recharts area chart. Crop tabs switch the data series, a hover tooltip shows each month's price, and the month-over-month % change updates. The Market Activity cards above it simulate live price movement every 4 s.
3. **Phone OTP verification.** Six digit boxes with auto-advance, backspace and paste support, a limit of 3 wrong attempts, and a 30-second resend cooldown. The sign-in form locks for 60 s after 5 failed attempts.
4. **Validated forms with live feedback.**
   - Password strength meter
   - CNIC auto-formatting
   - Image type/size check (JPG/PNG/WebP, ≤ 2 MB) with preview
   - Listing form that warns when the minimum price is >10% below the mandi reference
   - New listings appear at the top of the grid straight away
5. **Search + filters** on the farmer dashboard, combined with the live status.

## 5. Security thinking already in Phase 1

- Bid amounts are never shown before the deadline. Only the bid count is visible.
- Sign-in uses one generic error message ("Incorrect email/phone or password"), so attackers can't find out which accounts exist.
- Brute-force friction: a 5-attempt lockout on sign-in, and 3 attempts plus a resend cooldown on OTP.
- The phone number is masked on the OTP screen (`0300•••••67`).
- Uploads are restricted to an image allow-list with a size limit.
- The session holds no secrets (only name, role and district) and lives in `sessionStorage`, so it is cleared when the tab closes.
- These checks are **client-side only for now**. Phase 2 moves auth, OTP, the route guard and validation to FastAPI, because browser checks can be bypassed.

## 6. Testing & debugging

**Problem discovered:** We first built the countdown timers by setting the current time and the seed deadlines inside a `useEffect` (`setNow(Date.now())`), with a separate `setInterval` running in every card.

- `next lint` (React Compiler rules) reported `react-hooks/set-state-in-effect`: calling `setState` synchronously inside an effect causes cascading re-renders.
- The OTP component had the same pattern for generating the first code.
- We also could not just call `Date.now()` during render: the page is prerendered on the server, so the server's time and the browser's time would differ and cause a **hydration mismatch**.

**Improvement made:**

- Added `src/lib/useClock.js`: a single shared clock built on `useSyncExternalStore`.
  - Its server snapshot is `null`, so no timestamp is ever written into the server HTML.
  - In the browser, one `setInterval` updates every subscribed card.
  - The interval stops when nothing is subscribed.
- Sample deadlines are stored as relative offsets and turned into real times against the clock's start time.
- The OTP code now uses a lazy `useState` initializer. This is safe because that step only ever renders after a user action in the browser.
- Result: lint passes with 0 problems, the build prerenders all pages, there are no console errors, and the timers stay in sync across cards.

Other checks:

- The protected route redirects to `/login` when signed out.
- Wrong OTP and lockout paths were tested.
- No horizontal scroll at a 375 px mobile width.

## 7. How to run

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000. Demo farmer: `farmer@fairfarm.pk` (or `0300-1234567`) / `Farmer@2026`, already filled in when you open the page. The OTP is shown on screen as a "mock SMS".
