-- Ma "TV..." la tac vien, khong phai diem ban: van cong suat (neu co) vao tong,
-- nhung khong dem vao so diem ban (active_locations, locations theo tinh).
create or replace function public.public_overview()
 returns jsonb
 language sql
 stable
 set search_path to ''
as $function$
  with loc as (
    select l.code, nullif(btrim(l.province), '') as province, l.is_active,
           l.code !~* '^TV' as is_outlet
    from public.locations l
  ),
  per_loc as (
    select
      loc.province,
      loc.is_active and loc.is_outlet as counts_as_outlet,
      coalesce((select sum(m.portions) from public.meal_log m where m.location_code = loc.code), 0)
        + coalesce((select count(*) from public.casual_meal_signups c where c.location_code = loc.code), 0) as portions
    from loc
  ),
  rows as (
    select province, counts_as_outlet, portions from per_loc
    union all
    select nullif(btrim(t.province), ''), false, t.portions from public.manual_location_totals t
  ),
  by_province as (
    select
      province,
      count(*) filter (where counts_as_outlet) as locations,
      sum(portions)                            as portions
    from rows
    where province is not null
    group by province
    having count(*) filter (where counts_as_outlet) > 0 or sum(portions) > 0
  )
  select jsonb_build_object(
    'provinces', coalesce((select jsonb_agg(jsonb_build_object(
        'province', province, 'locations', locations, 'portions', portions
      ) order by portions desc, province) from by_province), '[]'::jsonb),
    'total_portions', coalesce((select sum(portions) from rows), 0),
    'active_locations', (select count(*) from loc where is_active and is_outlet),
    'since', (select to_char((min(m.created_at) at time zone 'Asia/Ho_Chi_Minh')::date, 'YYYY-MM-DD') from public.meal_log m)
  );
$function$;
