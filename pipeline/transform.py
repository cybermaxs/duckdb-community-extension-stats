"""Build the tables of each page, in its own schema: run sql/*.sql in order, then sql/checks.sql.

For all extensions together, the files in sql/all/ are added, or replace the one with the same name.

It is one transaction per page, so a failed model or check leaves yesterday's tables in place.
"""
from pathlib import Path

import duckdb

from sources import ALL, DATABASE, PAGES, ROOT, Source


def models(source: Source) -> list[Path]:
    files = {file.name: file for file in (ROOT / "sql").glob("[0-9]*.sql")}
    if source is ALL:
        files |= {file.name: file for file in (ROOT / "sql" / "all").glob("[0-9]*.sql")}
    return [files[name] for name in sorted(files)]


def choose(db: duckdb.DuckDBPyConnection, source: Source) -> None:
    """Read and write the tables of this source from now on."""
    db.execute(f"set schema = '{source.schema}'")
    db.execute(f"set variable source = '{source.name}'")
    # The first model selects the raw data of the source.
    db.execute(models(source)[0].read_text())


def transform(source: Source) -> None:
    print(f"{source.name}:")
    with duckdb.connect(str(DATABASE)) as db:
        db.execute(f"create schema if not exists {source.schema}")
        choose(db, source)
        # For sql/checks.sql.
        db.execute(f"set variable min_extensions = {source.min_extensions}")
        db.execute(f"set variable min_downloads = {source.min_downloads}")
        db.execute("begin")
        for model in models(source)[1:]:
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


def main() -> None:
    for source in PAGES:
        transform(source)
    compact()


if __name__ == "__main__":
    main()
