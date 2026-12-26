-- One row per extension: what it is, and its last 7 days against a typical recent week.
create or replace table extensions as
with history as (
    select
        d.extension,
        max(d.downloads) filter (where w.distortion is distinct from 'bulk') as best_normal_week
    from weekly_downloads as d
    inner join weeks as w using (week_date)
    group by d.extension
)

select
    h.extension,
    i.description,
    i.language,
    i.github_repo,
    i.extension is not null as is_listed,
    f.first_seen,
    f.is_exact as first_seen_is_exact,
    coalesce(p.downloads, 0) as downloads_now,
    p.weekly_before as downloads_typical,
    p.change_ratio,
    coalesce(p.times_background, 0) as times_background,
    coalesce(p.share, 0) as share_now,
    p.rank as rank_now,
    h.best_normal_week
from history as h
inner join stg_first_seen as f using (extension)
left join extension_periods as p on p.extension = h.extension and p.period_days = 7
left join stg_extension_info as i on i.extension = h.extension;
