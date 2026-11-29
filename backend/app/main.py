"""FairFarm API — FastAPI application entry point."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from .config import get_settings
from . import db as dbmod
from .db import Base, install_triggers
from .routers import auth, listings, prices, users
from .seed import seed

log = logging.getLogger("fairfarm")


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(dbmod.engine)
    install_triggers(dbmod.engine)
    with dbmod.SessionLocal() as db:
        seed(db)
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


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = "no-store"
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


@app.get("/health", tags=["system"])
def health():
    return {"status": "ok"}


app.include_router(auth.router)
app.include_router(users.router)
app.include_router(listings.router)
app.include_router(prices.router)
