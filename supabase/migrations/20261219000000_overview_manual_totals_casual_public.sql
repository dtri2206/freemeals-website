-- Tong quan toan quy, dot sua 19/12/2026:
--   1) Bang manual_location_totals: admin nhap tay so suat + don gia cua cac
--      diem ban da ngung hop tac (bi xoa khoi Google Sheet) ma KHONG co du lieu
--      quet QR trong he thong, de tong tien tu khi thanh lap van dung.
--      (Diem da ngung NHUNG co meal_log thi van duoc tinh tu dong: sync tu
--      sheet chi dat is_active=false, khong xoa dong locations/meal_log.)
--   2) dashboard_overview_v2 (ten moi de ban demo dang chay -- van goi
--      dashboard_overview cu -- khong bi hong truoc khi deploy lai): cong them suat vang lai (casual_meal_signups, 1 dong
--      = 1 suat, giong bao cao xuat) vao tung diem ban; tra them is_active; bo
--      quy tac "lech 50% so voi du kien" (so suat chi tang theo thoi gian nen
--      luon bao dong gia). Canh bao moi (vang lai > 7 suat/ngay) tinh o
--      app/api/overview/route.ts.
--   3) public_overview(): so lieu CONG KHAI cho trang dang nhap (khong can dang
--      nhap) -- CHI gom theo tinh: so diem ban dang hoat dong + tong suat.
--      Khong co tien, ten/ma diem ban, thanh vien, SDT.
--
-- Bao mat giu nguyen triet ly cu: RLS bat, khong policy; ham security invoker,
-- chi grant cho service_role (server Next.js). anon/authenticated khong doc
-- duoc bang moi va khong goi duoc 2 ham.

-- ---------------------------------------------------------------------------
-- 1) manual_location_totals
-- ---------------------------------------------------------------------------
create table if not exists public.manual_location_totals (
  id             bigint generated always as identity primary key,
  name           text        not null check (char_length(btrim(name)) between 1 and 200),
  province       text        not null check (char_length(btrim(province)) between 1 and 100),
  portions       integer     not null check (portions between 0 and 10000000),
  unit_price_vnd integer     not null check (unit_price_vnd between 0 and 10000000),
  note           text        check (note is null or char_length(note) <= 500),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

alter table public.manual_location_totals enable row level security;
revoke all on public.manual_location_totals from public, anon, authenticated;
grant select, insert, update, delete on public.manual_location_totals to service_role;

comment on table public.manual_location_totals is
  'So suat + don gia nhap tay cho diem ban da ngung hop tac KHONG co du lieu quet QR trong he thong. Chi cong vao so lieu "tu khi thanh lap" (luy ke), khong vao so lieu theo thang. Admin sua qua quan-dashboard (tab Tong quan, /api/manual-locations).';

-- ---------------------------------------------------------------------------
-- 2) dashboard_overview_v2 (thay cho dashboard_overview cua 20261208000000;
--    ban cu xoa sau khi code moi len production)
-- ---------------------------------------------------------------------------
create or replace function public.dashboard_overview_v2(p_month text)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_today        date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_month_start  date;
  v_month_end    date; -- ngay dau thang ke tiep (exclusive)
  v_ms           timestamptz;
  v_me           timestamptz;
  v_days_elapsed int;
  v_result       jsonb;
begin
  if p_month is null or p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'p_month must be YYYY-MM' using errcode = '22023';
  end if;

  v_month_start := to_date(p_month || '-01', 'YYYY-MM-DD');
  v_month_end   := (v_month_start + interval '1 month')::date;
  v_ms          := v_month_start::timestamp at time zone 'Asia/Ho_Chi_Minh';
  v_me          := v_month_end::timestamp at time zone 'Asia/Ho_Chi_Minh';
  v_days_elapsed := case
    when v_today >= v_month_end then v_month_end - v_month_start
    when v_today <  v_month_start then 0
    else v_today - v_month_start + 1
  end;

  with meals as (
    select
      m.location_code,
      min(m.created_at)                                                        as first_at,
      (array_agg(m.location_name order by m.created_at))[1]                    as first_name,
      sum(m.portions)                                                          as cumulative_portions,
      coalesce(sum(m.portions) filter (where m.created_at >= v_ms and m.created_at < v_me), 0) as month_portions
    from public.meal_log m
    group by m.location_code
  ),
  casual as (
    select
      c.location_code,
      min(c.registered_at)                                                     as first_at,
      count(*)                                                                 as cumulative_portions,
      count(*) filter (where c.registered_at >= v_ms and c.registered_at < v_me) as month_portions
    from public.casual_meal_signups c
    group by c.location_code
  ),
  per_loc as (
    select
      l.code,
      coalesce(nullif(btrim(l.name), ''), a.first_name, l.code)                as name,
      nullif(btrim(l.province), '')                                            as province,
      l.is_active,
      l.meal_unit_price_vnd,
      coalesce(a.month_portions, 0)                                            as month_meal,
      coalesce(a.cumulative_portions, 0)                                       as cumulative_meal,
      coalesce(c.month_portions, 0)                                            as month_casual,
      coalesce(c.cumulative_portions, 0)                                       as cumulative_casual,
      least(a.first_at, c.first_at)                                            as first_at
    from public.locations l
    left join meals  a on a.location_code = l.code
    left join casual c on c.location_code = l.code
    where l.is_active or a.location_code is not null or c.location_code is not null
  )
  select jsonb_build_object(
    'month', p_month,
    'days_elapsed', v_days_elapsed,
    'days_in_month', v_month_end - v_month_start,
    'locations', coalesce(jsonb_agg(jsonb_build_object(
      'code', p.code,
      'name', p.name,
      'province', p.province,
      'is_active', p.is_active,
      'meal_unit_price_vnd', p.meal_unit_price_vnd,
      'month_meal', p.month_meal,
      'month_casual', p.month_casual,
      'cumulative_meal', p.cumulative_meal,
      'cumulative_casual', p.cumulative_casual,
      'first_day', to_char((p.first_at at time zone 'Asia/Ho_Chi_Minh')::date, 'YYYY-MM-DD')
    ) order by p.first_at nulls last, p.code), '[]'::jsonb)
  )
  into v_result
  from per_loc p;

  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3) public_overview: chi so lieu tong hop theo tinh, khong tien/ten/ma.
--    locations = so diem ban DANG hoat dong cua tinh (is_active).
--    portions  = tong suat tu khi thanh lap (quet QR + vang lai + nhap tay).
-- ---------------------------------------------------------------------------
create or replace function public.public_overview()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with loc as (
    select l.code, nullif(btrim(l.province), '') as province, l.is_active
    from public.locations l
  ),
  per_loc as (
    select
      loc.province,
      loc.is_active,
      coalesce((select sum(m.portions) from public.meal_log m where m.location_code = loc.code), 0)
        + coalesce((select count(*) from public.casual_meal_signups c where c.location_code = loc.code), 0) as portions
    from loc
  ),
  rows as (
    select province, is_active, portions from per_loc
    union all
    select nullif(btrim(t.province), ''), false, t.portions from public.manual_location_totals t
  ),
  by_province as (
    select
      province,
      count(*) filter (where is_active)  as locations,
      sum(portions)                      as portions
    from rows
    where province is not null
    group by province
    having count(*) filter (where is_active) > 0 or sum(portions) > 0
  )
  select jsonb_build_object(
    'provinces', coalesce((select jsonb_agg(jsonb_build_object(
        'province', province, 'locations', locations, 'portions', portions
      ) order by portions desc, province) from by_province), '[]'::jsonb),
    'total_portions', coalesce((select sum(portions) from rows), 0),
    'active_locations', (select count(*) from loc where is_active),
    'since', (select to_char((min(m.created_at) at time zone 'Asia/Ho_Chi_Minh')::date, 'YYYY-MM-DD') from public.meal_log m)
  );
$$;

revoke all on function public.dashboard_overview_v2(text) from public, anon, authenticated;
revoke all on function public.public_overview() from public, anon, authenticated;
grant execute on function public.dashboard_overview_v2(text) to service_role;
grant execute on function public.public_overview() to service_role;
