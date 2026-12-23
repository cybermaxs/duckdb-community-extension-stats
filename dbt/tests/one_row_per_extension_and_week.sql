select week_date, extension from {{ ref('weekly_downloads') }} group by all having count(*) > 1
