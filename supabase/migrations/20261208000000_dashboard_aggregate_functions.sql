-- Dashboard aggregate functions for quan-dashboard (/api/stats, /api/overview).
--
-- Truoc day 2 API nay keo TOAN BO (overview) hoac 2x so ngay (stats) dong
-- meal_log ve Node roi tu cong -- ~2.6s moi lan bam 7/30/90 ngay hay doi thang.
-- Gio Postgres tu gom nhom va chi tra ve 1 object jsonb nho.
--
-- Moi phep chia ngay/gio deu theo GIO VIET NAM:
--   (created_at at time zone 'Asia/Ho_Chi_Minh')  -> timestamp gio VN
--   (d::timestamp at time zone 'Asia/Ho_Chi_Minh') -> moc 00:00 ngay d gio VN
-- Bien moc ngay VN thanh timestamptz roi so sanh truc tiep voi created_at de
-- index (created_at) / (location_code, created_at) dung duoc.
--
-- Bao mat: security invoker + chi grant cho service_role (server Next.js).
-- anon/authenticated khong goi duoc. RLS meal_log/locations khong co policy
-- nen ke ca co goi duoc cung khong doc duoc gi -- 2 lop chan.

create index if not exists idx_meal_log_created_at on public.meal_log (created_at);
-- (location_code, created_at) da co san: idx_meal_log_location_month
create index if not exists idx_meal_log_location_month on public.meal_log (location_code, created_at);

-- ---------------------------------------------------------------------------
-- dashboard_stats: thay cho vong lap JS trong app/api/stats/route.ts.
--   p_days              so ngay VN cua khung hien tai (route chi cho 7/30/90)
--   p_location          null = toan quy, hoac 1 ma quan
--   p_include_breakdown true = tra them locationTotals / todayLocationTotals /
--                       todayProvinceTotals (chi admin xem toan quy)
-- ---------------------------------------------------------------------------
create or replace function public.dashboard_stats(
  p_days int,
  p_location text,
  p_include_breakdown boolean
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_now_local  timestamp := now() at time zone 'Asia/Ho_Chi_Minh';
  v_today      date      := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_yesterday  date      := (now() at time zone 'Asia/Ho_Chi_Minh')::date - 1;
  v_win_start  date;
  v_prev_start date;
  v_since      timestamptz;
  v_result     jsonb;
begin
  if p_days is null or p_days < 1 or p_days > 366 then
    raise exception 'p_days must be between 1 and 366' using errcode = '22023';
  end if;

  -- Khung hien tai = p_days ngay VN gan nhat tinh ca hom nay;
  -- ky truoc = p_days ngay VN lien truoc do (dung de so sanh %).
  v_win_start  := v_today - (p_days - 1);
  v_prev_start := v_today - (2 * p_days - 1);
  v_since      := v_prev_start::timestamp at time zone 'Asia/Ho_Chi_Minh';

  with base as materialized (
    select
      m.member_code,
      m.member_name,
      m.location_code,
      m.location_name,
      m.portions,
      m.created_at,
      (m.created_at at time zone 'Asia/Ho_Chi_Minh')                          as local_ts,
      (m.created_at at time zone 'Asia/Ho_Chi_Minh')::date                    as day,
      extract(hour from (m.created_at at time zone 'Asia/Ho_Chi_Minh'))::int  as hour
    from public.meal_log m
    where m.created_at >= v_since
      and (p_location is null or m.location_code = p_location)
  ),
  win as (
    select * from base where day >= v_win_start
  ),
  today_rows as (
    select * from base where day = v_today
  ),
  totals as (
    select
      count(*) filter (where day = v_today)                                     as today_visits,
      coalesce(sum(portions) filter (where day = v_today), 0)                   as today_portions,
      count(*) filter (where day = v_yesterday)                                 as yday_visits,
      coalesce(sum(portions) filter (where day = v_yesterday), 0)               as yday_portions,
      -- Hom qua tinh den CUNG gio phut hien tai -> so sanh cong bang voi
      -- "hom nay" dang chay do (khong bi "giam 98%" luc 1h sang).
      count(*) filter (where day = v_yesterday
                         and local_ts <= v_now_local - interval '1 day')        as yday_until_visits,
      coalesce(sum(portions) filter (where day = v_yesterday
                         and local_ts <= v_now_local - interval '1 day'), 0)    as yday_until_portions,
      count(*) filter (where day >= v_win_start)                                as win_visits,
      coalesce(sum(portions) filter (where day >= v_win_start), 0)              as win_portions,
      count(*) filter (where day < v_win_start)                                 as prev_visits,
      coalesce(sum(portions) filter (where day < v_win_start), 0)               as prev_portions,
      count(distinct member_code) filter (where day = v_today)                  as active_today,
      count(distinct member_code) filter (where day = v_yesterday)              as active_yday,
      count(distinct member_code) filter (where day = v_yesterday
                         and local_ts <= v_now_local - interval '1 day')        as active_yday_until
    from base
  ),
  day_trend as (
    select coalesce(jsonb_agg(jsonb_build_object(
             'day', to_char(d.day, 'YYYY-MM-DD'),
             'visits', coalesce(w.visits, 0),
             'portions', coalesce(w.portions, 0)
           ) order by d.day), '[]'::jsonb) as j
    from (select g::date as day
          from generate_series(v_win_start::timestamp, v_today::timestamp, interval '1 day') g) d
    left join (select day, count(*) as visits, sum(portions) as portions
               from win group by day) w on w.day = d.day
  ),
  hour_dist as (
    select coalesce(jsonb_agg(jsonb_build_object(
             'hour', h.hour,
             'visits', coalesce(w.visits, 0),
             'portions', coalesce(w.portions, 0)
           ) order by h.hour), '[]'::jsonb) as j
    from generate_series(0, 23) as h(hour)
    left join (select hour, count(*) as visits, sum(portions) as portions
               from win group by hour) w on w.hour = h.hour
  ),
  today_hour_dist as (
    select coalesce(jsonb_agg(jsonb_build_object(
             'hour', h.hour,
             'visits', coalesce(t.visits, 0),
             'portions', coalesce(t.portions, 0)
           ) order by h.hour), '[]'::jsonb) as j
    from generate_series(0, 23) as h(hour)
    left join (select hour, count(*) as visits, sum(portions) as portions
               from today_rows group by hour) t on t.hour = h.hour
  ),
  -- Ten quan lay theo dong dau tien trong khung (giong code JS cu); thu tu
  -- phu (first_at) giu dung thu tu "xuat hien truoc" khi bang so suat.
  location_totals as (
    select jsonb_agg(jsonb_build_object(
             'location_code', location_code,
             'location_name', location_name,
             'visits', visits,
             'portions', portions
           ) order by portions desc, first_at) as j
    from (select location_code,
                 (array_agg(location_name order by created_at))[1] as location_name,
                 count(*) as visits, sum(portions) as portions, min(created_at) as first_at
          from win group by location_code) x
  ),
  today_location_totals as (
    select jsonb_agg(jsonb_build_object(
             'location_code', location_code,
             'location_name', location_name,
             'visits', visits,
             'portions', portions
           ) order by portions desc, first_at) as j
    from (select location_code,
                 (array_agg(location_name order by created_at))[1] as location_name,
                 count(*) as visits, sum(portions) as portions, min(created_at) as first_at
          from today_rows group by location_code) x
  ),
  today_province_totals as (
    select jsonb_agg(jsonb_build_object(
             'province', province,
             'visits', visits,
             'portions', portions
           ) order by portions desc, first_at) as j
    from (select coalesce(nullif(btrim(l.province), ''), 'Chưa phân loại') as province,
                 count(*) as visits, sum(t.portions) as portions, min(t.created_at) as first_at
          from today_rows t
          left join public.locations l on l.code = t.location_code
          group by 1) x
  ),
  -- Quet trung: 2 lan quet lien tiep cua CUNG 1 thanh vien trong khung hien
  -- tai cach nhau <= 15 giay. Cat ve mili-giay truoc khi tru de khop cach
  -- JS Date cu tinh (Date chi giu ms).
  scans as (
    select
      member_code, member_name, location_code, location_name, created_at,
      lag(created_at) over (partition by member_code order by created_at, location_code) as prev_at
    from win
  ),
  anomalies as (
    select coalesce(jsonb_agg(jsonb_build_object(
             'member_code', member_code,
             'member_name', member_name,
             'location_code', location_code,
             'location_name', location_name,
             'first_at', to_char(prev_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"+00:00"'),
             'second_at', to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"+00:00"'),
             'gap_seconds', gap_seconds
           ) order by created_at desc), '[]'::jsonb) as j
    from (select *,
                 round(extract(epoch from (date_trunc('milliseconds', created_at)
                                           - date_trunc('milliseconds', prev_at))))::int as gap_seconds
          from scans
          where prev_at is not null) s
    where gap_seconds <= 15
  )
  select jsonb_build_object(
    'windowDays', p_days,
    'today', jsonb_build_object('visits', t.today_visits, 'portions', t.today_portions),
    'yesterday', jsonb_build_object('visits', t.yday_visits, 'portions', t.yday_portions),
    'yesterdayUntilNow', jsonb_build_object('visits', t.yday_until_visits, 'portions', t.yday_until_portions),
    'windowTotal', jsonb_build_object('visits', t.win_visits, 'portions', t.win_portions),
    'previousWindowTotal', jsonb_build_object('visits', t.prev_visits, 'portions', t.prev_portions),
    'activeMembersToday', t.active_today,
    'activeMembersYesterday', t.active_yday,
    'activeMembersYesterdayUntilNow', t.active_yday_until,
    'dayTrend', (select j from day_trend),
    'hourDistribution', (select j from hour_dist),
    'todayHourDistribution', (select j from today_hour_dist),
    'locationTotals', case when p_include_breakdown
                           then coalesce((select j from location_totals), '[]'::jsonb) end,
    'todayLocationTotals', case when p_include_breakdown
                                then coalesce((select j from today_location_totals), '[]'::jsonb) end,
    'todayProvinceTotals', case when p_include_breakdown
                                then coalesce((select j from today_province_totals), '[]'::jsonb) end,
    'anomalies', (select j from anomalies)
  )
  into v_result
  from totals t;

  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- dashboard_overview: thay cho vong lap JS trong app/api/overview/route.ts.
--   p_month 'YYYY-MM' (thang VN)
-- Tra ve tung diem ban (moi diem dang active HOAC da tung co meal_log, ke ca
-- diem chua co suat nao), KHONG tinh tien -- gia mac dinh nam trong bien moi
-- truong cua Next.js nen phep nhan tien de o Node.
--
-- Quy tac "bat thuong" (anomaly_flag):
--   rate      = suat truoc thang da chon / so ngay tu ngay hoat dong dau tien
--               cua diem den het ngay truoc thang da chon
--   D         = so ngay da qua cua thang da chon (thang hien tai: den hom nay;
--               thang cu: ca thang; thang tuong lai: 0)
--   expected  = rate * D
--   flag khi: lich su >= 14 ngay VA expected >= 20 VA |thuc te - expected| / expected > 0.5
-- So sanh "cung so ngay" nen dau thang khong con bao dong gia, va thang dau
-- tien chi co vai ngay (quy bat dau 23/09) khong keo trung binh xuong.
-- ---------------------------------------------------------------------------
create or replace function public.dashboard_overview(p_month text)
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

  with agg as (
    select
      m.location_code,
      min(m.created_at)                                                        as first_at,
      (array_agg(m.location_name order by m.created_at))[1]                    as first_name,
      sum(m.portions)                                                          as cumulative_portions,
      coalesce(sum(m.portions) filter (where m.created_at >= v_ms and m.created_at < v_me), 0) as month_portions,
      coalesce(sum(m.portions) filter (where m.created_at < v_ms), 0)          as prior_portions
    from public.meal_log m
    group by m.location_code
  ),
  per_loc as (
    select
      l.code,
      coalesce(nullif(btrim(l.name), ''), a.first_name, l.code)                as name,
      nullif(btrim(l.province), '')                                            as province,
      l.meal_unit_price_vnd,
      coalesce(a.month_portions, 0)                                            as month_portions,
      coalesce(a.cumulative_portions, 0)                                       as cumulative_portions,
      coalesce(a.prior_portions, 0)                                            as prior_portions,
      (a.first_at at time zone 'Asia/Ho_Chi_Minh')::date                       as first_day,
      a.first_at,
      greatest(v_month_start - (a.first_at at time zone 'Asia/Ho_Chi_Minh')::date, 0) as history_days
    from public.locations l
    left join agg a on a.location_code = l.code
    where l.is_active or a.location_code is not null
  ),
  scored as (
    select
      p.*,
      case when p.history_days > 0
           then p.prior_portions::numeric / p.history_days * v_days_elapsed
      end as expected_portions
    from per_loc p
  )
  select jsonb_build_object(
    'month', p_month,
    'days_elapsed', v_days_elapsed,
    'days_in_month', v_month_end - v_month_start,
    'locations', coalesce(jsonb_agg(jsonb_build_object(
      'code', s.code,
      'name', s.name,
      'province', s.province,
      'meal_unit_price_vnd', s.meal_unit_price_vnd,
      'month_portions', s.month_portions,
      'cumulative_portions', s.cumulative_portions,
      'prior_portions', s.prior_portions,
      'first_day', to_char(s.first_day, 'YYYY-MM-DD'),
      'history_days', coalesce(s.history_days, 0),
      'expected_portions', round(s.expected_portions, 1),
      'anomaly_flag', coalesce(
        s.history_days >= 14
        and s.expected_portions >= 20
        -- nullif: Postgres khong dam bao thu tu danh gia AND, tranh chia 0
        and abs(s.month_portions - s.expected_portions) / nullif(s.expected_portions, 0) > 0.5,
        false)
    ) order by s.first_at nulls last, s.code), '[]'::jsonb)
  )
  into v_result
  from scored s;

  return v_result;
end;
$$;

revoke all on function public.dashboard_stats(int, text, boolean) from public, anon, authenticated;
revoke all on function public.dashboard_overview(text) from public, anon, authenticated;
grant execute on function public.dashboard_stats(int, text, boolean) to service_role;
grant execute on function public.dashboard_overview(text) to service_role;
