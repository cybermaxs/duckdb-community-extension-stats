#!/bin/sh
# Rebuilds history.js from DuckDB's weekly archive. Optional: index.html fetches
# every week newer than history.js by itself, so this only shortens page loads.
set -eu
out="$(cd "$(dirname "$0")" && pwd)/history.js"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
base=https://community-extensions.duckdb.org/download-stats-weekly
# Week numbers are zero-padded in older files only, so try both spellings.
for y in $(seq 2024 "$(date +%Y)"); do for w in $(seq 1 53); do
  echo "$y $w"; [ "$w" -lt 10 ] && echo "$y 0$w" || true
done; done | xargs -P 8 -L1 sh -c 'curl -sf "$2/$3/$4.json" -o "$1/$3_$4.json" || true' _ "$tmp" "$base"
cd "$tmp"
duckdb -no-init -noheader -list > "$out.new" <<'SQL'
create table r as select filename f, k ext, json->>k v
  from (select filename, json, unnest(json_keys(json)) k from read_json_objects('*.json', filename=true));
create table d as
  select u.v::timestamp::date d, ext, try_cast(r.v as bigint) n
  from r join (select f, v from r where ext='_last_update') u using (f)
  where regexp_full_match(ext, '[a-z0-9][a-z0-9_]*')
    -- Complete weeks end on Sunday; the two others are the last files before gaps in the archive.
    and (dayofweek(d) = 0 or d in ('2025-05-21','2025-10-02'));
select 'window.HISTORY=' || json_object(
  'weeks', (select json_group_object(d::varchar, j) from
     (select d, json_group_object(ext, n) j from d where n is not null group by d order by d)))::varchar || ';';
SQL
mv "$out.new" "$out"
