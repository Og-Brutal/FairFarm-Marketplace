"""Consistent online backup of the SQLite database (Activity 4 failure-handling strategy).

    cd backend && .venv/bin/python -m scripts.backup_db            # keeps the newest 7 backups

Uses SQLite's backup API, so it is safe while the server is running. Schedule it
(e.g. a daily cron job) and test a restore by pointing DATABASE_URL at a backup.
"""

import sqlite3
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
KEEP = 7


def main(db_path: Path = ROOT / "fairfarm.db", out_dir: Path = ROOT / "backups") -> Path:
    if not db_path.exists():
        sys.exit(f"Database not found: {db_path}")
    out_dir.mkdir(exist_ok=True)
    target = out_dir / f"fairfarm-{datetime.now():%Y%m%d-%H%M%S}.db"
    with sqlite3.connect(db_path) as src, sqlite3.connect(target) as dst:
        src.backup(dst)
        ok = dst.execute("PRAGMA integrity_check").fetchone()[0]
    if ok != "ok":
        target.unlink(missing_ok=True)
        sys.exit("Backup failed the integrity check")
    for old in sorted(out_dir.glob("fairfarm-*.db"))[:-KEEP]:
        old.unlink()
    print(f"Backup written: {target.name}")
    return target


if __name__ == "__main__":
    main()
