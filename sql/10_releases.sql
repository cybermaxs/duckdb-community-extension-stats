-- DuckDB releases since the figures start. Each one needs new builds of every
-- extension, so downloads often jump. Fixes for older versions are left out.
create or replace table releases as
with versions as (
    select
        version,
        released_on,
        list_transform(string_split(version, '.'), lambda part: part::int) as parts
    from raw.releases
)

select version, released_on
from versions
qualify parts = max(parts) over (order by released_on, parts rows between unbounded preceding and current row)
    and released_on >= (select min(week_date) from weeks)
order by released_on;
