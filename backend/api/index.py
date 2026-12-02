"""Vercel entrypoint for the FairFarm API (Vercel project Root Directory = backend).

Vercel runs this file as a Python serverless function and serves the ASGI
`app` below; vercel.json sends every path here.

Only /tmp is writable on Vercel, so set DATABASE_URL=sqlite:////tmp/fairfarm.db
and UPLOAD_DIR=/tmp/uploads. /tmp is wiped when an instance goes cold, and each
instance has its own copy, so accounts and listings do not persist. The start-up
bootstrap (OFFICER_* and SEED_REFERENCE_PRICES) re-creates the officer and the
price board on every cold start.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import db as dbmod  # noqa: E402
from app.bootstrap import bootstrap  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.db import Base, install_triggers, upgrade_schema  # noqa: E402
from app.main import app  # noqa: E402,F401  (the ASGI app Vercel serves)
from app.seed import seed  # noqa: E402

# Serverless platforms may not run ASGI lifespan events, so prepare the
# database here as well. Every step is idempotent.
Base.metadata.create_all(dbmod.engine)
install_triggers(dbmod.engine)
upgrade_schema(dbmod.engine)
with dbmod.SessionLocal() as _db:
    seed(_db)
    bootstrap(_db, get_settings())
