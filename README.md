# DuckDB community extension stats

An unofficial dashboard of [DuckDB community extension](https://duckdb.org/community_extensions/) downloads. See what is popular, new, rising or falling, search by name or purpose, and follow the trend of any extension.

**[Open the dashboard](https://cybermaxs.github.io/duckdb-community-extension-stats/)**

![Dashboard preview](site/og.png)

## How it works

GitHub Actions runs this every morning, after DuckDB updates its numbers:

1. **Ingest** (`pipeline/ingest.py`): adds DuckDB's latest numbers to `data/extension_stats.duckdb`, plus any recent weeks it lacks. It also saves each extension's description from the [community repository](https://github.com/duckdb/community-extensions).
2. **Transform** (`pipeline/transform.py`): runs the numbered files in `sql/`, which clean the data, mark distorted weeks and compare each extension with its typical week. Then it runs `sql/checks.sql`. If a check fails, the site keeps yesterday's version.
3. **Publish** (`pipeline/build_site.py`): writes the results next to the static page in `site/` and deploys to GitHub Pages.

`data/extension_stats.duckdb` holds everything, and the updated file is committed daily:

| Table | One row per |
|---|---|
| `raw.snapshots` | extension and published file, as published |
| `raw.extension_info` | extension, with what it does |
| `weeks` | week, with totals and distorted weeks marked |
| `weekly_downloads` | extension and week |
| `period_totals` | period: last 7, 30 or 90 days |
| `extension_periods` | extension and period |
| `extensions` | extension, with its rank, share and change against a typical week |

## Run it locally

You need [uv](https://docs.astral.sh/uv/).

```sh
uv sync
uv run python pipeline/ingest.py
uv run python pipeline/transform.py
uv run python pipeline/build_site.py
uv run python -m http.server -d build
```

Then open http://localhost:8000.

## Use a custom domain

1. In your DNS, add a `CNAME` from your subdomain to `cybermaxs.github.io`. On Cloudflare, set it to "DNS only".
2. In the repository settings, under Pages, enter the domain.
3. Run the "Refresh and publish" workflow. Link previews pick up the new address, with no code change.

## Share a view

Add options to the address, for example `?compare=gsheets,h3&range=6m&scale=linear`

- `ext`: open one extension, such as `?ext=h3`
- `show`: open a ranking: `new`, `up` or `down`
- `compare`: up to five extension names
- `period`: `7`, `30` or `90` days, for the cards and rankings
- `range`: `3m`, `6m` or `all` (since Nov 2025), for the trends
- `scale`: `linear` (the default is logarithmic)

## Reading the numbers

- They count downloads, not users. CI jobs and mirrors are included.
- Most extensions get a similar number of downloads each week, probably from automated traffic. The page calls the median the "background level" and compares new extensions with it.
- Weeks when nearly every extension jumped or dropped together are marked, and left out of "typical week" figures.
- Everything starts on 16 November 2025, because DuckDB's archive has holes before that.
- DuckDB only publishes 7-day totals, so "30 days" is really the last 4 full weeks and "90 days" the last 13.

## Query the data in DuckDB

```sql
ATTACH 'https://cybermaxs.github.io/duckdb-community-extension-stats/extension_stats.duckdb' AS stats;

SELECT week_date, downloads
FROM stats.weekly_downloads
WHERE extension = 'h3'
ORDER BY week_date;
```

## License

The code is under the [MIT license](LICENSE). The download data comes from DuckDB. This project is not affiliated with DuckDB.
