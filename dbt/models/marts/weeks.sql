-- One row per week: its last snapshot, normally Sunday's, or today's for the current week.
with ranked as (
    select
        snapshot_date as week_date,
        sum(downloads) as total_downloads,
        count(*) as extensions,
        -- What the median extension gets. Most sit near it, probably from automated traffic.
        median(downloads) as background_level
    from {{ ref('stg_downloads') }}
    where downloads >= 5
    group by snapshot_date
    qualify row_number() over (partition by date_trunc('week', snapshot_date) order by snapshot_date desc) = 1
),

numbered as (
    select *, row_number() over (order by week_date) as position from ranked
),

neighbours as (
    select
        w.week_date,
        count(*) as weeks_compared,
        median(n.total_downloads) as usual_total,
        median(n.background_level) as usual_background
    from numbered as w
    inner join numbered as n
        on n.position between w.position - 5 and w.position + 5
        and n.position <> w.position
        and abs(date_diff('day', w.week_date, n.week_date)) < 43
    group by w.week_date
),

flagged as (
    select
        w.*,
        w.week_date = max(w.week_date) over () as is_current,
        case
            -- Earlier volumes are too small and patchy to judge.
            when w.week_date < date '2025-11-16' or coalesce(n.weeks_compared, 0) < 4 then null
            when w.background_level > 3 * n.usual_background then 'bulk'
            when w.total_downloads < 0.6 * n.usual_total then 'low'
        end as distortion
    from numbered as w
    left join neighbours as n using (week_date)
),

comparable as (
    -- The last 4 undistorted weeks that do not overlap the current 7 days.
    select week_date
    from flagged
    where distortion is null
      and week_date <= (select max(week_date) - 7 from flagged)
    order by week_date desc
    limit 4
)

select
    week_date,
    total_downloads,
    extensions,
    background_level,
    distortion,
    is_current,
    week_date in (select week_date from comparable) as is_typical
from flagged
