-- One row per period (7, 30 or 90 days) for all extensions together.
create or replace table period_totals as
with per_window as (
    select
        w.period_days, w.last_day, w.snapshot_date, w.is_current, w.is_comparable,
        sum(d.downloads) as downloads,
        median(d.downloads) as background_level
    from period_windows as w
    inner join stg_downloads as d using (snapshot_date)
    where d.downloads >= 5
    group by all
)

select
    period_days,
    min(snapshot_date) filter (where is_current) - 6 as first_day,
    last_day,
    sum(downloads) filter (where is_current) as total_downloads,
    median(downloads) filter (where is_current and is_comparable)
        / median(downloads) filter (where not is_current and is_comparable) - 1 as change_ratio,
    median(background_level) filter (where is_current and is_comparable) as background_level,
    count(*) filter (where is_current and not is_comparable) as distorted_weeks
from per_window
group by period_days, last_day;
