-- Replaces sql/00_source.sql: community and core extensions together.

-- Only days that both have: with one missing, the totals would be far too low.
-- A few names are in both. Their downloads are added up.
create or replace temp view source_snapshots as
select
    snapshot_date,
    extension,
    sum(downloads)::bigint as downloads
from raw.snapshots
where snapshot_date in (select snapshot_date from raw.snapshots where source = 'community')
  and snapshot_date in (select snapshot_date from raw.snapshots where source = 'core')
group by snapshot_date, extension;

-- INSTALL looks in the core extensions first, so those win if both list a name.
create or replace temp view source_extension_info as
select extension, description, language, github_repo
from raw.extension_info
qualify row_number() over (partition by extension order by source = 'core' desc) = 1;
