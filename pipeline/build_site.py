"""Turn the dbt models into a static site in build/.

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
SITE_URL = os.environ.get("SITE_URL", "http://localhost:8000").rstrip("/")


def main() -> None:
    shutil.rmtree(BUILD, ignore_errors=True)
    shutil.copytree(ROOT / "site", BUILD)
    page = BUILD / "index.html"
    page.write_text(page.read_text().replace("__SITE_URL__", SITE_URL))

    with duckdb.connect(str(ROOT / "warehouse.duckdb"), read_only=True) as db:
        weeks = db.sql(
            "select week_date::varchar, total_downloads::bigint, background_level, distortion, is_typical from weeks order by week_date"
        ).fetchall()
        extensions = db.sql(
            """
            select extension, first_seen::varchar, is_new, downloads_now, downloads_typical,
                   change_ratio, times_background, best_normal_week
            from extensions order by downloads_now desc, extension
            """
        ).fetchall()
        position = {week[0]: i for i, week in enumerate(weeks)}
        series: dict[str, list] = {}
        for week, extension, downloads in db.sql(
            "select week_date::varchar, extension, downloads from weekly_downloads order by week_date"
        ).fetchall():
            # Each series starts at its first week, so new extensions stay short.
            start, *values = series.setdefault(extension, [position[week]])
            series[extension].extend([None] * (position[week] - start - len(values)) + [downloads])
        db.sql("select * from weekly_downloads order by week_date, extension").write_parquet(
            str(BUILD / "weekly_downloads.parquet"), compression="zstd"
        )

    data = {
        "weeks": [dict(zip(("d", "total", "bg", "flag", "typical"), w)) for w in weeks],
        "extensions": [
            dict(zip(("name", "first", "isNew", "now", "typ", "chg", "x", "best"), e), series=series[e[0]])
            for e in extensions
        ],
    }
    (BUILD / "data.json").write_text(json.dumps(data, separators=(",", ":")))
    print(f"Built {len(extensions)} extensions over {len(weeks)} weeks, up to {weeks[-1][0]}")


if __name__ == "__main__":
    main()
