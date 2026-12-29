-- When each extension first appeared. Uses the older, incomplete archive too:
-- otherwise every older extension would seem to date from 16 November 2025.
create or replace temp view stg_first_seen as
with snapshots as (
    select snapshot_date, lag(snapshot_date) over (order by snapshot_date) as previous_date
    from (select distinct snapshot_date from source_snapshots)
),

first_seen as (
    select extension, min(snapshot_date) as first_seen
    from source_snapshots
    where downloads >= 5
    group by extension
)

select
    f.extension,
    f.first_seen,
    -- After a hole in the archive, or at its start, the extension may be older.
    -- Two weeks allow for one missing file.
    coalesce(f.first_seen - s.previous_date <= 14, false) as is_exact
from first_seen as f
inner join snapshots as s on s.snapshot_date = f.first_seen;
