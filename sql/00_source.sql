-- The raw data of one source: community or core extensions.
-- pipeline/transform.py sets the variable.
create or replace temp view source_snapshots as
select snapshot_date, extension, downloads
from raw.snapshots
where source = getvariable('source');

create or replace temp view source_extension_info as
select extension, description, language, github_repo
from raw.extension_info
where source = getvariable('source');
