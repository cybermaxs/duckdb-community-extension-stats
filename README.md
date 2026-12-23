# DuckDB community extension stats

An unofficial dashboard of [DuckDB community extension](https://duckdb.org/community_extensions/) downloads: what is popular now, which new extensions are taking off, and weekly trends.

**[Open the dashboard](https://cybermaxs.github.io/-duckdb-community-extension-stats/)**

![Dashboard preview](og.png)

## How it works

It is a static page with no backend. Your browser reads the JSON files DuckDB publishes:

- `downloads-last-week.json`: the last 7 days, updated daily
- `download-stats-weekly/<year>/<week>.json`: one file per week

`history.js` holds past weeks so the page loads fast. Newer weeks are fetched automatically. Run `./build_history.sh` (needs `duckdb` and `curl`) to refresh it; this is optional.

To run it locally, open `index.html`.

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

## Query the history in DuckDB

```sql
WITH f AS (
  SELECT json FROM read_json_objects(list_transform(
    generate_series(DATE '2025-11-16', DATE '2026-12-20', INTERVAL 7 DAY),
    lambda d: 'https://community-extensions.duckdb.org/download-stats-weekly/'
              || year(d) || '/' || weekofyear(d) || '.json'))
), k AS (
  SELECT (json->>'_last_update')::TIMESTAMP::DATE AS week, json,
         unnest(json_keys(json)) AS ext FROM f
)
SELECT week, ext, (json->>ext)::BIGINT AS downloads
FROM k WHERE ext <> '_last_update';
```

## License

The code is under the [MIT license](LICENSE). The download data comes from DuckDB. This project is not affiliated with DuckDB.
