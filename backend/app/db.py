"""Database engine and session handling (SQLite via SQLAlchemy 2.x)."""

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import get_settings


class Base(DeclarativeBase):
    pass


def make_engine(url: str):
    engine = create_engine(url, connect_args={"check_same_thread": False} if url.startswith("sqlite") else {})

    if url.startswith("sqlite"):

        @event.listens_for(engine, "connect")
        def _sqlite_pragmas(dbapi_conn, _):
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA foreign_keys=ON")
            cur.close()

    return engine


engine = make_engine(get_settings().database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


APPEND_ONLY_TRIGGERS = [
    """CREATE TRIGGER IF NOT EXISTS price_entries_no_update BEFORE UPDATE ON price_entries
       BEGIN SELECT RAISE(ABORT, 'price history is append-only'); END""",
    """CREATE TRIGGER IF NOT EXISTS price_entries_no_delete BEFORE DELETE ON price_entries
       BEGIN SELECT RAISE(ABORT, 'price history is append-only'); END""",
    """CREATE TRIGGER IF NOT EXISTS audit_log_no_update BEFORE UPDATE ON audit_log
       BEGIN SELECT RAISE(ABORT, 'audit log is append-only'); END""",
    """CREATE TRIGGER IF NOT EXISTS audit_log_no_delete BEFORE DELETE ON audit_log
       BEGIN SELECT RAISE(ABORT, 'audit log is append-only'); END""",
]


def install_triggers(bind) -> None:
    """Make price history and the audit log tamper-resistant at the database level."""
    if not str(bind.url).startswith("sqlite"):
        return
    from sqlalchemy import text

    with bind.begin() as conn:
        for sql in APPEND_ONLY_TRIGGERS:
            conn.execute(text(sql))


def upgrade_schema(bind) -> None:
    """Add columns introduced after a database was created (create_all never alters tables)."""
    from sqlalchemy import inspect, text

    cols = {c["name"] for c in inspect(bind).get_columns("login_throttle")}
    if "lock_count" not in cols:
        with bind.begin() as conn:
            conn.execute(text("ALTER TABLE login_throttle ADD COLUMN lock_count INTEGER DEFAULT 0"))
