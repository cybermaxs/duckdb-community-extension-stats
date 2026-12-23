# DuckDB community extension stats

An unofficial dashboard of [DuckDB community extension](https://duckdb.org/community_extensions/) downloads: what is popular now, which new extensions are taking off, and weekly trends.

**[Open the dashboard](https://cybermaxs.github.io/duckdb-community-extension-stats/)**

![Dashboard preview](site/og.png)

## How it works

GitHub Actions runs this every morning, after DuckDB updates its numbers:

1. **Ingest** (`pipeline/ingest.py`): saves DuckDB's JSON file to `data/raw/<date>.json`, fills in any missing recent weeks, and loads everything into a local DuckDB file. The new snapshot is committed, so this repository is the database.
2. **Model** (`dbt/`): dbt v2 cleans the data, marks distorted weeks, compares each extension with its typical week, and runs tests. If a test fails, the site keeps yesterday's version.
3. **Publish** (`pipeline/build_site.py`): writes the results next to the static page in `site/` and deploys to GitHub Pages.

| dbt model | One row per |
|---|---|
| `weeks` | week, with totals and distorted weeks marked |
| `weekly_downloads` | extension and week |
| `extensions` | extension, comparing now with a typical week |

## Run it locally

You need [uv](https://docs.astral.sh/uv/).

```sh
uv sync
uv run python pipeline/ingest.py
(cd dbt && uv run dbt build --profiles-dir .)
uv run python pipeline/build_site.py
uv run python -m http.server -d build
```

Then open http://localhost:8000.

## Use a custom domain

1. In your DNS, add a `CNAME` from your subdomain to `cybermaxs.github.io`. On Cloudflare, set it to "DNS only".
2. In the repository settings, under Pages, enter the domain.
3. Run the "Refresh and publish" workflow. Link previews pick up the new address, with no code change.

## Share a view

Add options to the address: `?compare=gsheets,h3&range=6m&scale=linear`

- `compare`: up to five extension names
- `range`: `3m`, `6m`, `cont` (since Nov 2025) or `all`
- `scale`: `linear` (the default is logarithmic)

## Reading the numbers

- They count downloads, not users. CI jobs and mirrors are included.
- Most extensions get a similar number of downloads each week, probably from automated traffic. The page calls the median the "background level" and compares new extensions with it.
- Weeks when nearly every extension jumped or dropped together are marked, and left out of "typical week" figures.
- The archive has gaps in 2025 and is continuous from mid-November 2025.

## Query the data in DuckDB

```sql
SELECT week_date, downloads
FROM 'https://cybermaxs.github.io/duckdb-community-extension-stats/weekly_downloads.parquet'
WHERE extension = 'h3'
ORDER BY week_date;
```

## License

The code is under the [MIT license](LICENSE). The download data comes from DuckDB. This project is not affiliated with DuckDB.
