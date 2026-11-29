# FairFarm

Farmer marketplace with price transparency. Verified farmers list crops, buyers place **sealed bids**, and market officers publish **append-only reference prices**. Built for the Secure Software Development course (Abdul Wahab & Ahmad Fareed).

## Stack

| Layer | Tech |
|---|---|
| Frontend | Next.js 16 (App Router), Tailwind CSS v4 (`frontend/`) |
| Backend | FastAPI (`backend/`, from Phase 2) |
| Database | SQLite (from Phase 2) |

## Repository layout

```
brand/      FairFarm theme tokens, logo, original project description
frontend/   Next.js app
docs/       Phase submissions (PHASE1.md, …)
```

## Phases

- [x] **Phase 1**: Landing (old site design), Sign in/Register with OTP, protected Farmer dashboard (mock data). See [docs/PHASE1.md](docs/PHASE1.md).
- [ ] Phase 2: FastAPI + SQLite backend, real auth (hashed passwords, OTP, JWT), RBAC

## Run the frontend

```bash
cd frontend && npm install && npm run dev
```
