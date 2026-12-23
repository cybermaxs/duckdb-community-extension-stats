-- One row per extension and period (7, 30 or 90 days).
create or replace table extension_periods as
with measured as (
    select
        w.period_days,
        d.extension,
        coalesce(sum(d.downloads) filter (where w.is_current), 0) as downloads,
        coalesce(median(d.downloads) filter (where w.is_current and w.is_comparable), 0) as weekly_now,
        median(d.downloads) filter (where not w.is_current and w.is_comparable) as weekly_before
    from period_windows as w
    inner join stg_downloads as d using (snapshot_date)
    -- Names that never reached 20 downloads in a week are noise.
    where d.extension in (select extension from weekly_downloads)
    group by w.period_days, d.extension
)

select
    m.period_days,
    m.extension,
    m.downloads,
    m.downloads / t.total_downloads as share,
    rank() over (partition by m.period_days order by m.downloads desc) as rank,
    m.weekly_now,
    m.weekly_before,
    m.weekly_now / nullif(m.weekly_before, 0) - 1 as change_ratio,
    m.weekly_now / t.background_level as times_background,
    m.weekly_before / t.background_level as times_background_before,
    f.first_seen >= t.first_day as is_new
from measured as m
inner join period_totals as t using (period_days)
inner join stg_first_seen as f using (extension);
