import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { serviceRpc, serviceSelect } from "@/lib/supabaseServer";
import { vnToday } from "@/lib/vnTime";

const UNASSIGNED_PROVINCE = "Chưa phân loại";

/** Canh bao khi 1 diem ban co NHIEU HON so suat vang lai nay trong 1 ngay. */
const CASUAL_ALERT_THRESHOLD = 7;
/** Che do "Tat ca": canh bao xet 30 ngay gan nhat (tinh ca hom nay). */
const ALERT_RECENT_DAYS = 30;

// Gia mac dinh toan quy, dung khi 1 diem ban chua duoc admin nhap gia rieng
// (locations.meal_unit_price_vnd is null). Gia nay chi nam o bien moi truong
// cua Next.js nen phep nhan tien lam o day, khong dua vao DB.
function defaultUnitPriceVnd(): number {
  const raw = Number(process.env.MEAL_UNIT_PRICE_VND);
  return Number.isFinite(raw) && raw >= 0 ? raw : 0;
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** "yyyy-MM-dd" gio VN -> moc ISO luc 00:00 gio VN. */
function vnMidnightIso(day: string): string {
  return new Date(`${day}T00:00:00+07:00`).toISOString();
}

// Ket qua cua public.dashboard_overview_v2() (migration
// 20261219000000_overview_manual_totals_casual_public.sql): so suat quet QR
// (meal) va suat vang lai (casual, 1 lan dang ky = 1 suat, giong bao cao xuat)
// cua tung diem ban, theo thang da chon va tu khi thanh lap.
type OverviewLocationRow = {
  code: string;
  name: string;
  province: string | null;
  is_active: boolean;
  meal_unit_price_vnd: number | null;
  month_meal: number;
  month_casual: number;
  cumulative_meal: number;
  cumulative_casual: number;
  first_day: string | null;
};

type DashboardOverview = {
  month: string;
  days_elapsed: number;
  days_in_month: number;
  locations: OverviewLocationRow[];
};

type ManualRow = {
  id: number;
  name: string;
  province: string;
  portions: number;
  unit_price_vnd: number;
  note: string | null;
};

type CasualRow = { location_code: string; phone: string | null; registered_at: string };

type Counter = { portions: number; amount: number; casual: number };

const zero = (): Counter => ({ portions: 0, amount: 0, casual: 0 });

function addTo(target: Counter, c: Counter) {
  target.portions += c.portions;
  target.amount += c.amount;
  target.casual += c.casual;
}

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ result: "error", message: "Chưa đăng nhập." }, { status: 401 });
  }
  if (!session.isAdmin) {
    return NextResponse.json({ result: "error", message: "Không có quyền." }, { status: 403 });
  }

  const today = vnToday();
  const { searchParams } = new URL(request.url);
  const monthParam = searchParams.get("month") ?? "";
  const isAllTime = !MONTH_RE.test(monthParam);
  const monthKey = isAllTime ? today.slice(0, 7) : monthParam;
  const [yearStr, monthStr] = monthKey.split("-");
  const monthLabel = `Tháng ${Number(monthStr)}/${yearStr}`;

  // Khung xet canh bao vang lai: thang da chon (toi het hom nay neu la thang
  // hien tai), hoac 30 ngay gan nhat o che do "Tat ca".
  const monthStart = `${monthKey}-01`;
  const next = new Date(`${monthStart}T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const nextMonthStart = next.toISOString().slice(0, 10);
  const tomorrow = addDays(today, 1);
  const alertFrom = isAllTime ? addDays(today, -(ALERT_RECENT_DAYS - 1)) : monthStart;
  const alertToExclusive = isAllTime || nextMonthStart > tomorrow ? tomorrow : nextMonthStart;

  const defaultUnitPrice = defaultUnitPriceVnd();

  try {
    const [overview, manualRows, casualRows] = await Promise.all([
      serviceRpc<DashboardOverview>("dashboard_overview_v2", { p_month: monthKey }),
      serviceSelect<ManualRow[]>(
        "manual_location_totals",
        "select=id,name,province,portions,unit_price_vnd,note&order=id.asc&limit=1000"
      ),
      alertFrom < alertToExclusive
        ? serviceSelect<CasualRow[]>(
            "casual_meal_signups",
            [
              "select=location_code,phone,registered_at",
              `registered_at=gte.${encodeURIComponent(vnMidnightIso(alertFrom))}`,
              `registered_at=lt.${encodeURIComponent(vnMidnightIso(alertToExclusive))}`,
              "limit=50000",
            ].join("&")
          )
        : Promise.resolve([] as CasualRow[]),
    ]);

    // --- Canh bao: (ngay, diem ban) co > 7 suat vang lai ---------------------
    const dayLoc = new Map<string, { day: string; code: string; count: number; phones: Set<string> }>();
    for (const r of casualRows) {
      const day = vnToday(new Date(r.registered_at));
      const key = `${day}|${r.location_code}`;
      let e = dayLoc.get(key);
      if (!e) {
        e = { day, code: r.location_code, count: 0, phones: new Set() };
        dayLoc.set(key, e);
      }
      e.count += 1;
      const phone = (r.phone ?? "").replace(/\D/g, "");
      if (phone) e.phones.add(phone);
    }
    const locByCode = new Map(overview.locations.map((l) => [l.code, l]));
    const alertCodes = new Set<string>();
    const alertsByDay = new Map<string, { code: string; name: string; province: string; count: number; phones: number }[]>();
    for (const e of dayLoc.values()) {
      if (e.count <= CASUAL_ALERT_THRESHOLD) continue;
      const loc = locByCode.get(e.code);
      alertCodes.add(e.code);
      const list = alertsByDay.get(e.day) ?? [];
      list.push({
        code: e.code,
        name: loc?.name ?? e.code,
        province: loc?.province?.trim() || UNASSIGNED_PROVINCE,
        count: e.count,
        phones: e.phones.size,
      });
      alertsByDay.set(e.day, list);
    }
    const alertDays = Array.from(alertsByDay.entries())
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([day, items]) => ({ day, items: items.sort((a, b) => b.count - a.count) }));
    const alertDayCountByCode = new Map<string, number>();
    for (const d of alertDays) for (const it of d.items) alertDayCountByCode.set(it.code, (alertDayCountByCode.get(it.code) ?? 0) + 1);

    // --- Gom theo tinh ---------------------------------------------------------
    type LocOut = {
      code: string;
      name: string;
      unitPrice: number;
      isActive: boolean;
      isManual: boolean;
      note: string | null;
      month: Counter;
      cumulative: Counter;
      anomalyFlag: boolean;
      alertDays: number;
    };
    const buckets = new Map<string, { province: string; month: Counter; cumulative: Counter; anomalyFlag: boolean; locations: LocOut[] }>();
    const bucketOf = (province: string) => {
      let b = buckets.get(province);
      if (!b) {
        b = { province, month: zero(), cumulative: zero(), anomalyFlag: false, locations: [] };
        buckets.set(province, b);
      }
      return b;
    };

    const fundMonth = zero();
    const fundCumulative = zero();
    let manualPortions = 0;
    let manualAmount = 0;

    for (const loc of overview.locations) {
      const unitPrice = loc.meal_unit_price_vnd ?? defaultUnitPrice;
      const monthCasual = Number(loc.month_casual);
      const cumCasual = Number(loc.cumulative_casual);
      const monthPortions = Number(loc.month_meal) + monthCasual;
      const cumPortions = Number(loc.cumulative_meal) + cumCasual;
      const month: Counter = { portions: monthPortions, amount: monthPortions * unitPrice, casual: monthCasual };
      const cumulative: Counter = { portions: cumPortions, amount: cumPortions * unitPrice, casual: cumCasual };
      addTo(fundMonth, month);
      addTo(fundCumulative, cumulative);

      const b = bucketOf(loc.province?.trim() || UNASSIGNED_PROVINCE);
      addTo(b.month, month);
      addTo(b.cumulative, cumulative);
      const flagged = alertCodes.has(loc.code);
      b.anomalyFlag ||= flagged;
      b.locations.push({
        code: loc.code,
        name: loc.name,
        unitPrice,
        isActive: loc.is_active,
        isManual: false,
        note: null,
        month,
        cumulative,
        anomalyFlag: flagged,
        alertDays: alertDayCountByCode.get(loc.code) ?? 0,
      });
    }

    // Diem da ngung nhap tay: chi cong vao "tu khi thanh lap", khong vao thang.
    for (const m of manualRows) {
      const cumulative: Counter = { portions: m.portions, amount: m.portions * m.unit_price_vnd, casual: 0 };
      manualPortions += m.portions;
      manualAmount += cumulative.amount;
      addTo(fundCumulative, cumulative);
      const b = bucketOf(m.province.trim() || UNASSIGNED_PROVINCE);
      addTo(b.cumulative, cumulative);
      b.locations.push({
        code: `manual-${m.id}`,
        name: m.name,
        unitPrice: m.unit_price_vnd,
        isActive: false,
        isManual: true,
        note: m.note,
        month: zero(),
        cumulative,
        anomalyFlag: false,
        alertDays: 0,
      });
    }

    const provinces = Array.from(buckets.values())
      .map((b) => ({
        province: b.province,
        portions: b.month.portions,
        amount: b.month.amount,
        cumulativePortions: b.cumulative.portions,
        cumulativeAmount: b.cumulative.amount,
        anomalyFlag: b.anomalyFlag,
        locations: b.locations.sort((x, y) => y.month.portions - x.month.portions),
      }))
      .sort((a, b) => b.portions - a.portions);

    // Ngay quy bat dau hoat dong = ngay co suat an dau tien o bat ky diem nao.
    const firstDays = overview.locations.map((l) => l.first_day).filter((d): d is string => !!d).sort();
    const projectStart = firstDays[0] ?? null;
    const servedLocations =
      overview.locations.filter((l) => Number(l.cumulative_meal) + Number(l.cumulative_casual) > 0).length +
      manualRows.filter((m) => m.portions > 0).length;

    return NextResponse.json({
      result: "success",
      monthKey,
      monthLabel,
      daysElapsed: overview.days_elapsed,
      projectStart,
      servedLocations,
      unitPriceVnd: defaultUnitPrice,
      fundTotal: fundMonth,
      fundCumulative,
      manualTotal: { portions: manualPortions, amount: manualAmount, entries: manualRows.length },
      provinces,
      alerts: {
        threshold: CASUAL_ALERT_THRESHOLD,
        from: alertFrom,
        to: addDays(alertToExclusive, -1),
        days: alertDays,
      },
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    console.error("overview error:", err);
    return NextResponse.json(
      { result: "error", message: "Không tải được số liệu tổng quan, vui lòng thử lại." },
      { status: 500 }
    );
  }
}
