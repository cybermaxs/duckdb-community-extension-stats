-- One row per extension per week. Names that never reached 20 downloads are noise.
create or replace table weekly_downloads as
select
    d.snapshot_date as week_date,
    d.extension,
    d.downloads
from stg_downloads as d
inner join weeks as w on w.week_date = d.snapshot_date
qualify max(d.downloads) over (partition by d.extension) >= 20;
