"""Save DuckDB's published download counts, then load them into the warehouse.

Every snapshot covers the 7 days before its date and is kept as
data/raw/<date>.json, exactly as published. DuckDB overwrites its daily file,
so these copies are the only daily history.

  python pipeline/ingest.py              today's file, plus recent weeks we lack
  python pipeline/ingest.py --backfill   the whole weekly archive
"""
import argparse
import json
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path

import duckdb

BASE = "https://community-extensions.duckdb.org"
ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
WAREHOUSE = ROOT / "warehouse.duckdb"


def fetch(path: str) -> bytes | None:
    """Return the file, or None if DuckDB does not have it. Other errors stop the run."""
    request = urllib.request.Request(f"{BASE}/{path}", headers={"User-Agent": "extension-stats"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return None
            if attempt == 2:
                raise
        except (urllib.error.URLError, TimeoutError):
            if attempt == 2:
                raise


def save(body: bytes) -> date:
    content = json.loads(body)
    day = date.fromisoformat(content["_last_update"][:10])
    # A half-written or empty file must not replace good data. One old archive file is empty.
    if len(content) > 1:
        (RAW / f"{day}.json").write_bytes(body)
    return day


def archive_paths(today: date, backfill: bool) -> list[str]:
    if backfill:
        # Older files zero-pad the week number, so try both spellings.
        weeks = [(y, w) for y in range(2024, today.year + 1) for w in range(1, 54)]
        names = dict.fromkeys(f"{y}/{w}" for y, w in weeks) | dict.fromkeys(f"{y}/{w:02}" for y, w in weeks)
    else:
        # Archive files are named after calendar year + ISO week, which disagree around New Year.
        sundays = [today - timedelta(days=today.isoweekday() % 7 + 7 * i) for i in range(8)]
        names = [f"{d.year}/{d.isocalendar().week}" for d in sundays if not (RAW / f"{d}.json").exists()]
    return [f"download-stats-weekly/{name}.json" for name in names]


def load() -> tuple:
    # Rebuilt from data/raw every time. dbt bundles an older DuckDB than ours, which
    # cannot read the newest file format, so write one that both understand.
    WAREHOUSE.unlink(missing_ok=True)
    with duckdb.connect(str(WAREHOUSE), config={"storage_compatibility_version": "v1.4.0"}) as db:
        db.execute("create schema raw")
        db.execute(
            """
            create or replace table raw.snapshots as
            select strptime(parse_filename(filename, true), '%Y-%m-%d')::date as snapshot_date,
                   key as extension,
                   try_cast(json->>key as bigint) as downloads
            from (
                select filename, json, unnest(json_keys(json)) as key
                from read_json_objects(?, filename = true)
            )
            where key <> '_last_update'
            """,
            [str(RAW / "*.json")],
        )
        return db.execute("select count(distinct snapshot_date), count(*), max(snapshot_date) from raw.snapshots").fetchone()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--backfill", action="store_true")
    args = parser.parse_args()
    RAW.mkdir(parents=True, exist_ok=True)

    latest = fetch("downloads-last-week.json")
    if latest is None:
        raise SystemExit("downloads-last-week.json is gone: has DuckDB moved it?")
    today = date.fromisoformat(json.loads(latest)["_last_update"][:10])
    with ThreadPoolExecutor(8) as pool:
        for body in pool.map(fetch, archive_paths(today, args.backfill)):
            if body:
                save(body)
    save(latest)
    snapshots, rows, newest = load()
    print(f"{snapshots} snapshots, {rows} rows, newest {newest}")


if __name__ == "__main__":
    main()
