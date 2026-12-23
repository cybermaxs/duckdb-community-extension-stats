"""Build the tables: run sql/*.sql in order, then sql/checks.sql.

All in one transaction, so a failed model or check leaves yesterday's tables in place.
"""
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parent.parent
DATABASE = ROOT / "data" / "extension_stats.duckdb"


def main() -> None:
    with duckdb.connect(str(DATABASE)) as db:
        db.execute("begin")
        for model in sorted((ROOT / "sql").glob("[0-9]*.sql")):
            db.execute(model.read_text())
            print(f"built   {model.stem}")
        failed = 0
        for name, problems in db.execute((ROOT / "sql" / "checks.sql").read_text()).fetchall():
            print(f"{'FAILED ' if problems else 'passed '} {name}" + (f": {problems}" if problems else ""))
            failed += bool(problems)
        if failed:
            db.execute("rollback")
            raise SystemExit(f"{failed} checks failed: tables not updated")
        db.execute("commit")
    compact()


def compact() -> None:
    """Rebuilding tables leaves unused space, and the file is committed daily, so rewrite it."""
    smaller = DATABASE.with_suffix(".tmp")
    smaller.unlink(missing_ok=True)
    with duckdb.connect() as db:
        db.execute(f"attach '{DATABASE}' as old (read_only)")
        # A format that older versions of DuckDB can read, since people download this file.
        db.execute(f"attach '{smaller}' as new (storage_version 'v1.4.0')")
        db.execute("copy from database old to new")
    smaller.replace(DATABASE)


if __name__ == "__main__":
    main()
