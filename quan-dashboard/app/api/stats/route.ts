import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { serviceRpc } from "@/lib/supabaseServer";

const ALLOWED_DAYS = [7, 30, 90] as const;
type WindowDays = (typeof ALLOWED_DAYS)[number];

type Counter = { visits: number; portions: number };
type DayBucket = { day: string } & Counter;
type HourBucket = { hour: number } & Counter;
type LocationTotal = { location_code: string; location_name: string } & Counter;
type ProvinceTotal = { province: string } & Counter;
type ScanAnomaly = {
  member_code: string;
  member_name: string;
  location_code: string;
  location_name: string;
  first_at: string;
  second_at: string;
  gap_seconds: number;
};

// Ket qua cua public.dashboard_stats() (xem migration
// 20261208000000_dashboard_aggregate_functions.sql). Moi phep dem/gom nhom
// (theo ngay/gio VN, theo quan/tinh, quet trung <= 15s) deu chay trong
// Postgres -- route nay chi kiem tra quyen roi chuyen tiep ket qua.
type DashboardStats = {
  windowDays: number;
  today: Counter;
  yesterday: Counter;
  // Hom qua tinh den cung gio phut hien tai (so sanh cong bang voi "hom nay"
  // dang chay do).
  yesterdayUntilNow: Counter;
  windowTotal: Counter;
  previousWindowTotal: Counter;
  activeMembersToday: number;
  activeMembersYesterday: number;
  activeMembersYesterdayUntilNow: number;
  dayTrend: DayBucket[];
  hourDistribution: HourBucket[];
  todayHourDistribution: HourBucket[];
  locationTotals: LocationTotal[] | null;
  todayLocationTotals: LocationTotal[] | null;
  todayProvinceTotals: ProvinceTotal[] | null;
  anomalies: ScanAnomaly[];
};

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ result: "error", message: "Chưa đăng nhập." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const daysParam = Number(searchParams.get("days"));
  const windowDays: WindowDays = ALLOWED_DAYS.includes(daysParam as WindowDays)
    ? (daysParam as WindowDays)
    : 30;

  const requestedLocation = session.isAdmin
    ? searchParams.get("location")?.trim() || null
    : null;
  const locationFilter = session.isAdmin ? requestedLocation : session.code;
  const showFundWideBreakdown = session.isAdmin && !locationFilter;

  try {
    const stats = await serviceRpc<DashboardStats>("dashboard_stats", {
      p_days: windowDays,
      p_location: locationFilter,
      p_include_breakdown: showFundWideBreakdown,
    });

    return NextResponse.json({
      result: "success",
      windowDays,
      today: stats.today,
      yesterday: stats.yesterday,
      yesterdayUntilNow: stats.yesterdayUntilNow,
      windowTotal: stats.windowTotal,
      previousWindowTotal: stats.previousWindowTotal,
      activeMembersToday: stats.activeMembersToday,
      activeMembersYesterday: stats.activeMembersYesterday,
      activeMembersYesterdayUntilNow: stats.activeMembersYesterdayUntilNow,
      dayTrend: stats.dayTrend,
      hourDistribution: stats.hourDistribution,
      todayHourDistribution: stats.todayHourDistribution,
      locationTotals: stats.locationTotals,
      todayLocationTotals: stats.todayLocationTotals,
      todayProvinceTotals: stats.todayProvinceTotals,
      anomalies: stats.anomalies,
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    console.error("stats error:", err);
    return NextResponse.json(
      { result: "error", message: "Không tải được số liệu, vui lòng thử lại." },
      { status: 500 }
    );
  }
}
