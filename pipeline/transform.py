"""Build the tables of each page: run sql/*.sql in order, then sql/checks.sql.

For all extensions together, the files in sql/all/ are added, or replace the one with the same name.

It is one transaction per page, so a failed model or check leaves yesterday's tables in place.
"""
from pathlib import Path

import duckdb

from sources import ALL, PAGES, ROOT, SOURCES, Source


def models(source: Source) -> list[Path]:
    files = {file.name: file for file in (ROOT / "sql").glob("[0-9]*.sql")}
    if source is ALL:
        files |= {file.name: file for file in (ROOT / "sql" / "all").glob("[0-9]*.sql")}
    return [files[name] for name in sorted(files)]


def transform(source: Source) -> None:
    print(f"{source.name}:")
    source.database.parent.mkdir(exist_ok=True)
    with duckdb.connect(str(source.database)) as db:
        if source is ALL:
            for part in SOURCES:
                db.execute(f"attach '{part.database}' as {part.name} (read_only)")
        # For sql/checks.sql.
        db.execute(f"set variable min_extensions = {source.min_extensions}")
        db.execute(f"set variable min_downloads = {source.min_downloads}")
        db.execute("begin")
        for model in models(source):
            db.execute(model.read_text())
            print(f"built   {model.stem}")
        failed = 0
        for name, problems in db.execute((ROOT / "sql" / "checks.sql").read_text()).fetchall():
            print(f"{'FAILED ' if problems else 'passed '} {name}" + (f": {problems}" if problems else ""))
            failed += bool(problems)
        if failed:
            db.execute("rollback")
            raise SystemExit(f"{failed} checks failed: {source.name} tables not updated")
        db.execute("commit")
    compact(source.database)


def compact(database: Path) -> None:
    """Rebuilding tables leaves unused space, and the file is committed daily, so rewrite it."""
    smaller = database.with_suffix(".tmp")
    smaller.unlink(missing_ok=True)
    with duckdb.connect() as db:
        db.execute(f"attach '{database}' as old (read_only)")
        # A format that older versions of DuckDB can read, since people download this file.
        db.execute(f"attach '{smaller}' as new (storage_version 'v1.4.0')")
        db.execute("copy from database old to new")
    smaller.replace(database)


def main() -> None:
    for source in PAGES:
        transform(source)


if __name__ == "__main__":
    main()
