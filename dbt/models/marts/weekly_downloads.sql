-- One row per extension per week. Names that never reached 20 downloads are noise.
select
    d.snapshot_date as week_date,
    d.extension,
    d.downloads
from {{ ref('stg_downloads') }} as d
inner join {{ ref('weeks') }} as w on w.week_date = d.snapshot_date
qualify max(d.downloads) over (partition by d.extension) >= 20
