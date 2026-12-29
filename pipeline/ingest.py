"""Add DuckDB's published download counts to the database, for each source.

Every snapshot covers the 7 days before its date. DuckDB overwrites its daily
file, so raw.snapshots is the only daily history.

  python pipeline/ingest.py              today's file, plus recent weeks we lack
  python pipeline/ingest.py --backfill   the whole weekly archive, as for a new database
"""
import argparse
import http.client
import io
import json
import os
import re
import tarfile
import time
import urllib.error
import urllib.request
import zlib
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

import duckdb
import yaml

from sources import CORE, DATABASE, SOURCES, Source

DESCRIPTIONS = "https://codeload.github.com/duckdb/community-extensions/tar.gz/refs/heads/main"
RELEASES = "https://api.github.com/repos/duckdb/duckdb/releases?per_page=100"


def fetch(url: str) -> bytes | None:
    """Return the file, or None if there is none. Other errors stop the run."""
    headers = {"User-Agent": "extension-stats"}
    # GitHub allows few anonymous API calls, and its own runners share that allowance.
    if url.startswith("https://api.github.com/") and os.environ.get("GITHUB_TOKEN"):
        headers["Authorization"] = f"Bearer {os.environ['GITHUB_TOKEN']}"
    request = urllib.request.Request(url, headers=headers)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return None
            if attempt == 2:
                raise
        except (OSError, http.client.HTTPException):  # Also a connection that breaks half way.
            if attempt == 2:
                raise
        time.sleep(5 * (attempt + 1))


def snapshot_date(body: bytes) -> date:
    return date.fromisoformat(json.loads(body)["_last_update"][:10])


def save(db: duckdb.DuckDBPyConnection, source: Source, body: bytes) -> bool:
    """Store one file. Returns False if we already have exactly these numbers."""
    day = snapshot_date(body)
    published = {k: v for k, v in json.loads(body).items() if isinstance(v, int)}
    stored = dict(
        db.execute(
            "select extension, downloads from raw.snapshots where source = ? and snapshot_date = ?", [source.name, day]
        ).fetchall()
    )
    # An empty file must not replace good data. One old archive file is empty.
    if not published or published == stored:
        return False
    db.execute("begin")
    db.execute("delete from raw.snapshots where source = ? and snapshot_date = ?", [source.name, day])
    db.execute(
        "insert into raw.snapshots select ?, ?, unnest(?::varchar[]), unnest(?::bigint[])",
        [source.name, day, list(published), list(published.values())],
    )
    db.execute("commit")
    return True


def save_community_descriptions(db: duckdb.DuckDBPyConnection) -> None:
    """Store what each community extension does. Nice to have, so problems keep yesterday's version."""
    rows = []
    try:
        with tarfile.open(fileobj=io.BytesIO(fetch(DESCRIPTIONS) or b""), mode="r:gz") as archive:
            for member in archive:
                parts = member.name.split("/")
                if len(parts) != 4 or parts[1] != "extensions" or parts[3] != "description.yml":
                    continue
                try:
                    content = yaml.safe_load(archive.extractfile(member).read())
                    about = content["extension"]
                    row = (about.get("description"), about.get("language"), content["repo"].get("github"))
                except (yaml.YAMLError, KeyError, TypeError, AttributeError) as error:
                    print(f"Skipped the description of {parts[2]}: {error!r}")
                    continue
                rows.append([parts[2], *(None if value is None else str(value).strip() for value in row)])
    except (OSError, EOFError, zlib.error, http.client.HTTPException, tarfile.TarError) as error:
        print(f"::warning::Descriptions not updated: {error!r}")
        return
    if len(rows) < 200:
        print(f"::warning::Descriptions not updated: only {len(rows)} found")
        return
    db.execute("begin")
    db.execute("delete from raw.extension_info where source = 'community'")
    db.executemany("insert into raw.extension_info values ('community', ?, ?, ?, ?)", rows)
    db.execute("commit")


def save_core_descriptions(db: duckdb.DuckDBPyConnection) -> None:
    """Store what each core extension does. DuckDB itself comes with that list."""
    db.execute("begin")
    db.execute("delete from raw.extension_info where source = 'core'")
    db.execute(
        """
        insert into raw.extension_info (source, extension, description)
        select 'core', extension_name, description
        from duckdb_extensions()
        -- It also has the community extensions installed on this computer.
        where installed_from is distinct from 'community'
        """
    )
    db.execute("commit")


def save_releases(db: duckdb.DuckDBPyConnection) -> None:
    """Store DuckDB's release dates. Nice to have, so problems keep yesterday's version."""
    try:
        rows = [
            [release["tag_name"][1:], release["published_at"][:10]]
            for release in json.loads(fetch(RELEASES) or b"[]")
            if re.fullmatch(r"v\d+\.\d+\.\d+", release["tag_name"]) and not release["draft"] and not release["prerelease"]
        ]
    except (OSError, http.client.HTTPException, ValueError, KeyError, TypeError) as error:
        print(f"::warning::Releases not updated: {error!r}")
        return
    if not rows:
        print("::warning::Releases not updated: none found")
        return
    db.execute("begin")
    db.execute("delete from raw.releases")
    db.executemany("insert into raw.releases values (?, ?)", rows)
    db.execute("commit")


def stored_days(db: duckdb.DuckDBPyConnection, source: Source) -> set[date]:
    days = db.execute("select distinct snapshot_date from raw.snapshots where source = ?", [source.name]).fetchall()
    return {day for (day,) in days}


def archive_urls(db: duckdb.DuckDBPyConnection, source: Source, today: date, backfill: bool) -> list[str]:
    if backfill:
        # Older files zero-pad the week number, so try both spellings.
        weeks = [(y, w) for y in range(2024, today.year + 1) for w in range(1, 54)]
        names = dict.fromkeys(f"{y}/{w}" for y, w in weeks) | dict.fromkeys(f"{y}/{w:02}" for y, w in weeks)
    else:
        # Archive files are named after calendar year + ISO week, which disagree around New Year.
        stored = stored_days(db, source)
        sundays = [today - timedelta(days=today.isoweekday() % 7 + 7 * i) for i in range(8)]
        names = [f"{d.year}/{d.isocalendar().week}" for d in sundays if d not in stored]
    return [f"{source.url}/download-stats-weekly/{name}.json" for name in names]


def ingest(db: duckdb.DuckDBPyConnection, source: Source, backfill: bool = False) -> int:
    """Add the numbers of one source. Returns how many files had new ones."""
    latest = fetch(f"{source.url}/downloads-last-week.json")
    if latest is None:
        raise SystemExit(f"{source.url}/downloads-last-week.json is gone: has DuckDB moved it?")

    if source is CORE:
        save_core_descriptions(db)
    else:
        save_community_descriptions(db)
    backfill = backfill or not stored_days(db, source)
    with ThreadPoolExecutor(8) as pool:
        bodies = [b for b in pool.map(fetch, archive_urls(db, source, snapshot_date(latest), backfill)) if b]
    added = sum([save(db, source, body) for body in sorted([*bodies, latest], key=snapshot_date)])

    days = stored_days(db, source)
    print(f"{source.name}: {added} new, {len(days)} snapshots, newest {max(days)}")
    return added


def create_tables(db: duckdb.DuckDBPyConnection) -> None:
    """For a new database."""
    db.execute("create schema if not exists raw")
    db.execute(
        "create table if not exists raw.snapshots"
        " (source varchar, snapshot_date date, extension varchar, downloads bigint)"
    )
    db.execute(
        "create table if not exists raw.extension_info"
        " (source varchar, extension varchar, description varchar, language varchar, github_repo varchar)"
    )
    db.execute("create table if not exists raw.releases (version varchar, released_on date)")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--backfill", action="store_true")
    args = parser.parse_args()

    DATABASE.parent.mkdir(exist_ok=True)
    # People download this file, so create it in a format that older versions of DuckDB can read.
    with duckdb.connect(str(DATABASE), config={"storage_compatibility_version": "v1.4.0"}) as db:
        create_tables(db)
        save_releases(db)
        added = sum([ingest(db, source, args.backfill) for source in SOURCES])
    if "GITHUB_OUTPUT" in os.environ:
        with open(os.environ["GITHUB_OUTPUT"], "a") as output:
            output.write(f"added={added}\n")


if __name__ == "__main__":
    main()
