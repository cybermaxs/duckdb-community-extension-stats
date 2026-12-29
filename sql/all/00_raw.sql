-- Community and core extensions together, from their own databases, which
-- pipeline/transform.py attaches. The files in sql/ then run on these tables.
create schema if not exists raw;

-- Only days that both have: with one missing, the totals would be far too low.
-- A few names are in both. Their downloads are added up.
create or replace table raw.snapshots as
select
    snapshot_date,
    extension,
    sum(downloads)::bigint as downloads
from (from community.raw.snapshots union all from core.raw.snapshots)
where snapshot_date in (select snapshot_date from community.raw.snapshots)
  and snapshot_date in (select snapshot_date from core.raw.snapshots)
group by snapshot_date, extension;

-- INSTALL looks in the core extensions first, so those win if both list a name.
create or replace table raw.extension_info as
from core.raw.extension_info
union all
from community.raw.extension_info
where extension not in (select extension from core.raw.extension_info);

create or replace table raw.releases as
from community.raw.releases;
