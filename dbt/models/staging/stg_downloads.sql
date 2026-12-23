-- Downloads in the 7 days before snapshot_date, without malformed names.
select
    snapshot_date,
    extension,
    downloads
from {{ source('raw', 'snapshots') }}
where downloads is not null
  and regexp_full_match(extension, '[a-z0-9][a-z0-9_]*')
