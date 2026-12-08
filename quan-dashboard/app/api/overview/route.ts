import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { serviceRpc } from "@/lib/supabaseServer";

const UNASSIGNED_PROVINCE = "Chưa phân loại";

// Gia mac dinh toan quy, dung khi 1 diem ban chua duoc admin nhap gia rieng
// (locations.meal_unit_price_vnd is null). Gia nay chi nam o bien moi truong
// cua Next.js nen phep nhan tien lam o day, khong dua vao DB.
function defaultUnitPriceVnd(): number {
  const raw = Number(process.env.MEAL_UNIT_PRICE_VND);
  return Number.isFinite(raw) && raw >= 0 ? raw : 0;
}

function currentVnMonthKey(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value])) as Record<string, string>;
  return `${p.year}-${p.month}`;
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

// Ket qua cua public.dashboard_overview() (xem migration
// 20261208000000_dashboard_aggregate_functions.sql). Postgres tra ve so suat
// theo tung diem ban (ke ca diem active chua co suat nao) va da tinh san co
// "bat thuong":
//   toc do/ngay = suat truoc thang da chon / so ngay tu ngay hoat dong dau tien
//   ky vong     = toc do/ngay x so ngay da qua cua thang da chon
//   bat thuong  = lich su >= 14 ngay, ky vong >= 20 suat, lech > 50%.
type OverviewLocationRow = {
  code: string;
  name: string;
  province: string | null;
  meal_unit_price_vnd: number | null;
  month_portions: number;
  cumulative_portions: number;
  prior_portions: number;
  first_day: string | null;
  history_days: number;
  expected_portions: number | null;
  anomaly_flag: boolean;
};

type DashboardOverview = {
  month: string;
  days_elapsed: number;
  days_in_month: number;
  locations: OverviewLocationRow[];
};

type Counter = { portions: number; amount: number };

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ result: "error", message: "Chưa đăng nhập." }, { status: 401 });
  }
  if (!session.isAdmin) {
    return NextResponse.json({ result: "error", message: "Không có quyền." }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const monthParam = searchParams.get("month") ?? "";
  const monthKey = MONTH_RE.test(monthParam) ? monthParam : currentVnMonthKey();
  const [yearStr, monthStr] = monthKey.split("-");
  const monthLabel = `Tháng ${Number(monthStr)}/${yearStr}`;

  const defaultUnitPrice = defaultUnitPriceVnd();

  try {
    const overview = await serviceRpc<DashboardOverview>("dashboard_overview", { p_month: monthKey });

    const toCounter = (portions: number, price: number): Counter => ({
      portions,
      amount: portions * price,
    });

    const provinceBuckets = new Map<
      string,
      {
        province: string;
        month: Counter;
        cumulative: Counter;
        anomalyFlag: boolean;
        locations: {
          code: string;
          name: string;
          unitPrice: number;
          month: Counter;
          cumulative: Counter;
          anomalyFlag: boolean;
          expectedPortions: number | null;
          deviationPct: number | null;
        }[];
      }
    >();

    const fundMonth: Counter = { portions: 0, amount: 0 };
    const fundCumulative: Counter = { portions: 0, amount: 0 };

    for (const loc of overview.locations) {
      const unitPrice = loc.meal_unit_price_vnd ?? defaultUnitPrice;
      const province = loc.province?.trim() || UNASSIGNED_PROVINCE;
      const monthPortions = Number(loc.month_portions);
      const cumulativePortions = Number(loc.cumulative_portions);

      fundMonth.portions += monthPortions;
      fundMonth.amount += monthPortions * unitPrice;
      fundCumulative.portions += cumulativePortions;
      fundCumulative.amount += cumulativePortions * unitPrice;

      let bucket = provinceBuckets.get(province);
      if (!bucket) {
        bucket = {
          province,
          month: { portions: 0, amount: 0 },
          cumulative: { portions: 0, amount: 0 },
          anomalyFlag: false,
          locations: [],
        };
        provinceBuckets.set(province, bucket);
      }
      bucket.month.portions += monthPortions;
      bucket.month.amount += monthPortions * unitPrice;
      bucket.cumulative.portions += cumulativePortions;
      bucket.cumulative.amount += cumulativePortions * unitPrice;
      bucket.anomalyFlag = bucket.anomalyFlag || loc.anomaly_flag;
      bucket.locations.push({
        code: loc.code,
        name: loc.name,
        unitPrice,
        month: toCounter(monthPortions, unitPrice),
        cumulative: toCounter(cumulativePortions, unitPrice),
        anomalyFlag: loc.anomaly_flag,
        // Du kien thang nay theo toc do trung binh truoc do (xem quy tac o tren) +
        // muc lech %, de UI giai thich vi sao bi danh dau "bat thuong".
        expectedPortions: loc.expected_portions === null ? null : Number(loc.expected_portions),
        deviationPct:
          loc.expected_portions && Number(loc.expected_portions) > 0
            ? Math.round(((monthPortions - Number(loc.expected_portions)) / Number(loc.expected_portions)) * 100)
            : null,
      });
    }

    const provinces = Array.from(provinceBuckets.values())
      .map((b) => ({
        province: b.province,
        portions: b.month.portions,
        amount: b.month.amount,
        cumulativePortions: b.cumulative.portions,
        cumulativeAmount: b.cumulative.amount,
        anomalyFlag: b.anomalyFlag,
        locations: b.locations.sort((a, b2) => b2.month.portions - a.month.portions),
      }))
      .sort((a, b) => b.portions - a.portions);

    // Ngay quy bat dau hoat dong = ngay co suat an dau tien o bat ky diem nao.
    const firstDays = overview.locations.map((l) => l.first_day).filter((d): d is string => !!d).sort();
    const projectStart = firstDays[0] ?? null;
    const servedLocations = overview.locations.filter((l) => Number(l.cumulative_portions) > 0).length;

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
      provinces,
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
