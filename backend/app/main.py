"""FairFarm API — FastAPI application entry point."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from .config import get_settings
from . import db as dbmod
from .db import Base, install_triggers, upgrade_schema
from .routers import auth, listings, market, prices, users
from .bootstrap import bootstrap
from .seed import seed

log = logging.getLogger("fairfarm")


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(dbmod.engine)
    install_triggers(dbmod.engine)
    upgrade_schema(dbmod.engine)
    with dbmod.SessionLocal() as db:
        seed(db)
        bootstrap(db, get_settings())
    yield


settings = get_settings()
app = FastAPI(
    title="FairFarm API",
    version="0.2.0",
    lifespan=lifespan,
    # interactive docs only in development
    docs_url="/docs" if settings.is_dev else None,
    redoc_url=None,
    openapi_url="/openapi.json" if settings.is_dev else None,
)


UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}  # all state-changing verbs
DOCS_PATHS = ("/docs", "/openapi.json")


def _origin_allowed(request: Request) -> bool:
    """Reject cross-site writes. Browsers always send Origin (or Referer) on these
    requests; non-browser clients (curl, tests) send neither and are allowed —
    they can't ride on a victim's cookies anyway."""
    origin = request.headers.get("origin")
    if origin is None:
        referer = request.headers.get("referer")
        if referer is None:
            return True
        origin = "/".join(referer.split("/", 3)[:3])
    return origin in settings.allowed_origins


@app.middleware("http")
async def request_guards(request: Request, call_next):
    if request.method in UNSAFE_METHODS:
        if not _origin_allowed(request):
            return JSONResponse({"detail": "Cross-site request blocked."}, status_code=403)
        length = request.headers.get("content-length")
        if length and length.isdigit() and int(length) > settings.max_body_bytes:
            return JSONResponse({"detail": "The request is too large."}, status_code=413)
    return await call_next(request)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers.setdefault("Cache-Control", "no-store")
    if not request.url.path.startswith(DOCS_PATHS):  # Swagger UI (dev only) needs its own assets
        response.headers["Content-Security-Policy"] = "default-src 'none'; img-src 'self'; frame-ancestors 'none'"
    return response


# ---- error handling: clear messages for users, no internals leaked ----

@app.exception_handler(StarletteHTTPException)
async def http_error(_: Request, exc: StarletteHTTPException):
    return JSONResponse({"detail": exc.detail}, status_code=exc.status_code, headers=getattr(exc, "headers", None))


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError):
    fields = {}
    for err in exc.errors():
        loc = [str(p) for p in err.get("loc", []) if p not in ("body", "query", "path")]
        msg = err.get("msg", "Invalid value").removeprefix("Value error, ")
        fields[".".join(loc) or "request"] = msg
    # the submitted values are deliberately not echoed back
    return JSONResponse({"detail": "Please correct the highlighted fields.", "fields": fields}, status_code=422)


@app.exception_handler(Exception)
async def unhandled_error(_: Request, exc: Exception):
    log.exception("Unhandled error", exc_info=exc)
    return JSONResponse({"detail": "Something went wrong. Please try again."}, status_code=status.HTTP_500_INTERNAL_SERVER_ERROR)


@app.get("/", tags=["system"])
def root():
    # A plain landing response, so opening the API's base URL isn't a bare 404.
    return {"service": "FairFarm API", "status": "running", "health": "/health"}


@app.get("/health", tags=["system"])
def health():
    """Liveness + database check. The frontend's outage banner and any external
    monitor poll this; a database failure now shows up here instead of only as
    errors on individual pages."""
    try:
        with dbmod.engine.connect() as conn:
            conn.exec_driver_sql("SELECT 1")
    except Exception:
        log.error("Health check: database unreachable")
        return JSONResponse({"status": "unavailable", "database": "down"}, status_code=503)
    return {"status": "ok", "database": "ok"}


app.include_router(auth.router)
app.include_router(users.router)
app.include_router(listings.router)
app.include_router(prices.router)
app.include_router(market.router)
