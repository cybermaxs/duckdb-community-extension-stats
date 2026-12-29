-- Replaces sql/02_first_seen.sql: when each extension first appeared in either source.
-- Their archives have different holes, so work it out for each before combining them.
create or replace temp view stg_first_seen as
with downloads as (
    select 'community' as source, * from community.raw.snapshots
    union all
    select 'core' as source, * from core.raw.snapshots
),

snapshots as (
    select
        source,
        snapshot_date,
        lag(snapshot_date) over (partition by source order by snapshot_date) as previous_date
    from (select distinct source, snapshot_date from downloads)
),

first_seen as (
    select source, extension, min(snapshot_date) as first_seen
    from downloads
    where downloads >= 5
    group by source, extension
)

select
    f.extension,
    f.first_seen,
    coalesce(f.first_seen - s.previous_date <= 14, false) as is_exact
from first_seen as f
inner join snapshots as s on s.source = f.source and s.snapshot_date = f.first_seen
qualify row_number() over (partition by f.extension order by f.first_seen, is_exact) = 1;
