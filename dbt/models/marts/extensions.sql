-- One row per extension: how it is doing now against a typical recent week.
with current_week as (
    select week_date, background_level from {{ ref('weeks') }} where is_current
),

first_seen as (
    select extension, min(snapshot_date) as first_seen
    from {{ ref('stg_downloads') }}
    where downloads >= 5
    group by extension
),

measured as (
    select
        d.extension,
        coalesce(max(d.downloads) filter (where w.is_current), 0) as downloads_now,
        median(d.downloads) filter (where w.is_typical) as downloads_typical,
        max(d.downloads) filter (where w.distortion is distinct from 'bulk') as best_normal_week
    from {{ ref('weekly_downloads') }} as d
    inner join {{ ref('weeks') }} as w using (week_date)
    group by d.extension
)

select
    m.extension,
    f.first_seen,
    f.first_seen > c.week_date - 91 as is_new,
    m.downloads_now,
    m.downloads_typical,
    m.downloads_now / nullif(m.downloads_typical, 0) - 1 as change_ratio,
    m.downloads_now / c.background_level as times_background,
    m.best_normal_week
from measured as m
inner join first_seen as f using (extension)
cross join current_week as c
