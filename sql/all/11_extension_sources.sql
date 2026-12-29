-- Whether each extension is a core or a community one: where DuckDB lists it,
-- or else where most of its downloads come from.
create or replace table extension_sources as
with candidates as (
    select
        'core' as source,
        extension,
        sum(downloads) as downloads,
        extension in (select extension from core.raw.extension_info) as is_listed
    from core.raw.snapshots
    group by extension

    union all

    select
        'community',
        extension,
        sum(downloads),
        extension in (select extension from community.raw.extension_info)
    from community.raw.snapshots
    group by extension
)

select extension, source
from candidates
where extension in (select extension from extensions)
-- Core first if both list it, as in raw.extension_info.
qualify row_number() over (
    partition by extension
    order by is_listed desc, is_listed and source = 'core' desc, downloads desc, source
) = 1;
