-- Downloads in the 7 days before snapshot_date, without malformed names.
-- DuckDB's archive has holes before 16 November 2025, so everything starts there.
create or replace temp view stg_downloads as
select
    snapshot_date,
    extension,
    downloads
from source_snapshots
where downloads is not null
  and regexp_full_match(extension, '[a-z0-9][a-z0-9_]*')
  and snapshot_date >= date '2025-11-16';
