"""Turn the tables into a static site in build/.

SITE_URL is the public address, used by link previews. GitHub Actions passes the
address configured in the Pages settings, so a custom domain needs no code change.
"""
import json
import os
import shutil
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "build"
DATABASE = ROOT / "data" / "extension_stats.duckdb"
SITE_URL = os.environ.get("SITE_URL", "http://localhost:8000").rstrip("/")


def top_six_by_colour(db: duckdb.DuckDBPyConnection) -> list[str]:
    """Return the top six extensions, in the order of the page's colours.

    Whoever enters the top six takes the colour of one that left it, and the others keep theirs.
    Going through the days in order gives the same answer every time, so there is nothing to store.
    """
    days = db.sql(
        """
        select list(extension order by downloads desc, extension)[:6]
        from raw.snapshots
        where extension in (select extension from extensions)
          -- The top six of this day got the colours by rank. A later day would hand them out again.
          and snapshot_date >= date '2026-12-26'
        group by snapshot_date
        order by snapshot_date
        """
    ).fetchall()
    colours: list[str] = []
    for (top,) in days:
        new = iter([extension for extension in top if extension not in colours])
        colours = [extension if extension in top else next(new) for extension in colours] or top
    return colours


def main() -> None:
    shutil.rmtree(BUILD, ignore_errors=True)
    shutil.copytree(ROOT / "site", BUILD)
    shutil.copy(DATABASE, BUILD)
    page = BUILD / "index.html"
    page.write_text(page.read_text().replace("__SITE_URL__", SITE_URL))

    with duckdb.connect(str(DATABASE), read_only=True) as db:
        weeks = db.sql(
            "select week_date::varchar, total_downloads::bigint, background_level, distortion, is_typical from weeks order by week_date"
        ).fetchall()
        periods = db.sql(
            """
            select period_days, first_day::varchar, last_day::varchar, total_downloads::bigint,
                   change_ratio, background_level, distorted_weeks
            from period_totals order by period_days
            """
        ).fetchall()
        releases = db.sql("select version, released_on::varchar from releases order by released_on").fetchall()
        extensions = db.sql(
            """
            select extension, first_seen::varchar, first_seen_is_exact, best_normal_week, is_listed, description,
                   language, github_repo
            from extensions order by downloads_now desc, extension
            """
        ).fetchall()
        figures: dict[str, dict] = {}
        for extension, period, *values in db.sql(
            """
            select extension, period_days, downloads::bigint, round(share, 6), rank, weekly_now, weekly_before,
                   round(change_ratio, 4), round(times_background, 3), round(times_background_before, 3), is_new
            from extension_periods
            """
        ).fetchall():
            figures.setdefault(extension, {})[period] = values
        position = {week[0]: i for i, week in enumerate(weeks)}
        series: dict[str, list] = {}
        for week, extension, downloads in db.sql(
            "select week_date::varchar, extension, downloads from weekly_downloads order by week_date"
        ).fetchall():
            # Each series starts at its first week, so new extensions stay short.
            start, *values = series.setdefault(extension, [position[week]])
            series[extension].extend([None] * (position[week] - start - len(values)) + [downloads])
        colours = top_six_by_colour(db)

    data = {
        "weeks": [dict(zip(("d", "total", "bg", "flag", "typical"), w)) for w in weeks],
        "periods": {p[0]: dict(zip(("from", "to", "total", "chg", "bg", "odd"), p[1:])) for p in periods},
        "releases": releases,
        "colours": colours,
        # Each period holds: now, share, rank, weekly, before, change, x, xBefore, isNew
        "extensions": [
            dict(
                zip(("name", "first", "firstExact", "best", "listed", "desc", "lang", "repo"), e),
                p=figures.get(e[0], {}),  # Empty if it had no downloads in any period, or the one before.
                series=series[e[0]],
            )
            for e in extensions
        ],
    }
    (BUILD / "data.json").write_text(json.dumps(data, separators=(",", ":")))
    print(f"Built {len(extensions)} extensions over {len(weeks)} weeks, up to {weeks[-1][0]}")


if __name__ == "__main__":
    main()
