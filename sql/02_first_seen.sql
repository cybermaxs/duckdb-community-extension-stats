-- When each extension first appeared. Uses the older, incomplete archive too:
-- otherwise every older extension would seem to date from 16 November 2025.
create or replace temp view stg_first_seen as
select extension, min(snapshot_date) as first_seen
from raw.snapshots
where downloads >= 5
group by extension;
