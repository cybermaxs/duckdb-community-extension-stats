-- Each row is one check. Any problem stops the update before it is published.
-- pipeline/transform.py sets the variables, which differ between community and core extensions.
select 'the current week looks complete' as check_name, count(*) as problems
from weeks where is_current and (extensions < getvariable('min_extensions') or total_downloads < getvariable('min_downloads'))

union all
select 'there is exactly one current week', abs(count(*) - 1) from weeks where is_current

union all
select 'weeks are unique', count(*) - count(distinct week_date) from weeks

union all
select 'every week has a background level', count(*) from weeks where background_level is null

union all
select 'one row per extension and week', count(*) - count(distinct (week_date, extension)) from weekly_downloads

union all
select 'one row per extension', count(*) - count(distinct extension) from extensions

union all
select 'every extension with downloads is described in extensions', count(*)
from weekly_downloads where extension not in (select extension from extensions)

union all
select 'one row per extension and period', count(*) - count(distinct (period_days, extension)) from extension_periods

union all
select 'the periods are 7, 30 and 90 days',
    case when list_sort(list(period_days)) = [7, 30, 90] then 0 else 1 end
from period_totals

union all
-- 1, 4 and 13 windows, one week apart.
select 'every period is complete', count(*)
from (
    select period_days
    from period_windows
    where is_current
    group by period_days
    having count(*) <> case period_days when 7 then 1 when 30 then 4 else 13 end
        or date_diff('day', min(snapshot_date), max(snapshot_date)) <> 7 * (count(*) - 1)
)

union all
select 'releases are unique', count(*) - count(distinct version) from releases

union all
select 'shares add up to 100%', count(*)
from (select period_days from extension_periods group by period_days having abs(sum(share) - 1) > 0.01);
