-- Whether each extension is a core or a community one: where DuckDB lists it,
-- or else where most of its downloads come from.
create or replace table extension_sources as
with candidates as (
    select
        source,
        extension,
        sum(downloads) as downloads,
        (source, extension) in (select (source, extension) from raw.extension_info) as is_listed
    from raw.snapshots
    group by source, extension
)

select extension, source
from candidates
where extension in (select extension from extensions)
-- Core first if both list it, as in sql/all/00_source.sql.
qualify row_number() over (
    partition by extension
    order by is_listed desc, is_listed and source = 'core' desc, downloads desc, source
) = 1;
