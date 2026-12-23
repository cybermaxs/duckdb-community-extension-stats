-- The 7-day windows that make up "last 7, 30 and 90 days", and what each is compared with.
-- DuckDB only publishes 7-day totals, so 30 days is 4 windows and 90 days is 13.
create or replace table period_windows as
with periods as (
    select * from (values (7, 1), (30, 4), (90, 13)) as p (period_days, windows)
),

snapshots as (
    select distinct snapshot_date from stg_downloads
),

-- The newest date for which every window exists. Usually last Sunday, or today
-- once daily snapshots go back far enough.
ends as (
    select p.period_days, p.windows, s.snapshot_date as last_day
    from periods as p
    cross join snapshots as s
    inner join snapshots as w
        on w.snapshot_date <= s.snapshot_date
        and w.snapshot_date > s.snapshot_date - 7 * p.windows
        and date_diff('day', w.snapshot_date, s.snapshot_date) % 7 = 0
    group by p.period_days, p.windows, s.snapshot_date
    having count(*) = p.windows
    qualify row_number() over (partition by p.period_days order by s.snapshot_date desc) = 1
),

windows as (
    select
        e.period_days,
        e.last_day,
        s.snapshot_date,
        s.snapshot_date > e.last_day - 7 * e.windows as is_current
    from ends as e
    inner join snapshots as s
        on s.snapshot_date <= e.last_day
        and s.snapshot_date > e.last_day - 14 * e.windows
        and date_diff('day', s.snapshot_date, e.last_day) % 7 = 0
    where e.period_days > 7 or s.snapshot_date = e.last_day

    union all

    -- One week is too noisy to compare with, so 7 days is compared with 4 normal weeks.
    select 7, e.last_day, w.week_date, false
    from weeks as w
    cross join ends as e
    where w.is_typical and e.period_days = 7
)

select
    w.*,
    -- Distorted windows count in totals but not in comparisons.
    (w.period_days = 7 and w.is_current) or not exists (
        select 1 from weeks as k
        where k.distortion is not null and abs(date_diff('day', k.week_date, w.snapshot_date)) <= 3
    ) as is_comparable
from windows as w;
