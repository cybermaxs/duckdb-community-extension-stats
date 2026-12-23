-- Stops a broken or truncated source file from reaching the site.
select * from {{ ref('weeks') }} where is_current and (extensions < 200 or total_downloads < 100000)
