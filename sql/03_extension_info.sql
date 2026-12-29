-- What each extension does, from its description.yml.
create or replace temp view stg_extension_info as
select
    extension,
    regexp_replace(description, '\s+', ' ', 'g') as description,
    case
        when language ilike '%rust%' and language ilike '%c%' then 'Rust and C++'
        when language ilike 'c++' then 'C++'
        else language
    end as language,
    case when regexp_full_match(github_repo, '[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+') then github_repo end as github_repo
from source_extension_info;
