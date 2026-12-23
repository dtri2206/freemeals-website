import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { serviceRpc, serviceSelect } from "@/lib/supabaseServer";
import { vnToday } from "@/lib/vnTime";
import { CARD_MEALS_PER_MONTH, isTacVienCode, provinceOfMemberCode, TEST_MEMBER_CODES } from "@/lib/memberCards";

const UNASSIGNED_PROVINCE = "Chưa phân loại";

/** Che do "Tat ca": canh bao xet 30 ngay gan nhat (tinh ca hom nay). */
const ALERT_RECENT_DAYS = 30;

// Gia mac dinh toan quy, dung khi 1 diem ban chua duoc admin nhap gia rieng
// (locations.meal_unit_price_vnd is null). Dat qua bien moi truong
// MEAL_UNIT_PRICE_VND; thieu bien thi dung 30.000d (quy chot 12/2026).
// Phep nhan tien lam o server, khong dua vao DB.
const FALLBACK_UNIT_PRICE_VND = 30_000;
function defaultUnitPriceVnd(): number {
  const env = process.env.MEAL_UNIT_PRICE_VND;
  const raw = Number(env);
  return env && Number.isFinite(raw) && raw >= 0 ? raw : FALLBACK_UNIT_PRICE_VND;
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

type CasualRow = { location_code: string; phone: string | null; full_name: string | null; registered_at: string };

// --- Canh bao vang lai ---------------------------------------------------------
// Khong canh bao theo "so luot/ngay" (quan dong khach thi ngay nao cung vuot) ma
// theo dau hieu that su dang ngo, tinh rieng cho tung diem ban trong khung xet:
//  1. 1 so dien thoai dung cho nhieu ten khac nhau (dang ky ho / do so),
//  2. 1 ngay tang dot bien so voi ngay thuong cua chinh quan do,
//  3. cung 1 ten dang ky 2 lan trong 1 ngay.
/** SDT "dung chung": >= 5 luot va >= 3 ten khac nhau. */
const SHARED_MIN_SIGNUPS = 5;
const SHARED_MIN_NAMES = 3;
/** "Can kiem tra" khi 1 SDT chiem >= 30% so luot (va >= 5 ten). */
const TOP_PHONE_SHARE = 0.3;
/** Ngay dot bien: >= 2 lan trung vi ngay co luot, va >= 15 luot. */
const SPIKE_RATIO = 2;
const SPIKE_MIN = 15;
/** Trung ten trong ngay: 1 lan co the la 2 nguoi trung ten -> chi bao tu 2 lan, "Can kiem tra" tu 3. */
const DUP_MIN = 2;
const DUP_HIGH = 3;

type AlertLevel = "high" | "watch";
type AlertItem = {
  code: string;
  name: string;
  province: string;
  level: AlertLevel;
  total: number;
  phones: number;
  days: number;
  /** So luot moi ngay, tu alerts.from den alerts.to. */
  daily: number[];
  /** Vi tri cac ngay dot bien trong mang daily. */
  spikes: number[];
  /** text: ngan, hien tren the; hint: giai thich day du (hien khi re chuot). */
  reasons: { text: string; hint: string }[];
};

const nf = (n: number) => n.toLocaleString("vi-VN");
const foldName = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
const dm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

function median(xs: number[]): number {
  if (!xs.length) return 0;
  const a = xs.slice().sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

function detectAlerts(
  rows: CasualRow[],
  from: string,
  to: string,
  info: (code: string) => { name: string; province: string }
): AlertItem[] {
  const dayList: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) dayList.push(d);
  const dayIdx = new Map(dayList.map((d, i) => [d, i]));

  type Acc = { daily: number[]; phones: Map<string, { n: number; names: Set<string> }>; dayNames: Map<string, number> };
  const byLoc = new Map<string, Acc>();
  for (const r of rows) {
    const day = vnToday(new Date(r.registered_at));
    const i = dayIdx.get(day);
    if (i === undefined) continue;
    let a = byLoc.get(r.location_code);
    if (!a) {
      a = { daily: dayList.map(() => 0), phones: new Map(), dayNames: new Map() };
      byLoc.set(r.location_code, a);
    }
    a.daily[i] += 1;
    const name = foldName(r.full_name ?? "");
    const phone = (r.phone ?? "").replace(/\D/g, "");
    if (phone) {
      const ph = a.phones.get(phone) ?? { n: 0, names: new Set<string>() };
      ph.n += 1;
      if (name) ph.names.add(name);
      a.phones.set(phone, ph);
    }
    if (name) a.dayNames.set(`${day}|${name}`, (a.dayNames.get(`${day}|${name}`) ?? 0) + 1);
  }

  const out: AlertItem[] = [];
  for (const [code, a] of byLoc) {
    const total = a.daily.reduce((x, y) => x + y, 0);
    const active = a.daily.filter((n) => n > 0);
    const reasons: { text: string; hint: string }[] = [];
    let high = false;
    let watch = false;

    // 1. SDT dung chung
    const shared = [...a.phones.entries()]
      .filter(([, v]) => v.n >= SHARED_MIN_SIGNUPS && v.names.size >= SHARED_MIN_NAMES)
      .sort((x, y) => y[1].n - x[1].n);
    if (shared.length) {
      const [tail, top] = [shared[0][0].slice(-3), shared[0][1]];
      const share = top.n / total;
      reasons.push({
        text: `SĐT …${tail}: ${nf(top.n)} lượt, ${nf(top.names.size)} tên`,
        hint:
          `Số điện thoại đuôi …${tail} đứng tên ${nf(top.n)} lượt (${Math.round(share * 100)}%) với ${nf(top.names.size)} tên khác nhau.` +
          (shared.length > 1 ? ` Thêm ${shared.length - 1} SĐT khác cũng dùng cho nhiều tên.` : ""),
      });
      if (share >= TOP_PHONE_SHARE && top.names.size >= 5) high = true;
      else watch = true;
    }

    // 2. Ngay dot bien
    const med = median(active);
    const spikes = a.daily
      .map((n, i) => ({ n, i }))
      .filter((x) => x.n >= SPIKE_MIN && x.n >= med * SPIKE_RATIO && active.length >= 5);
    if (spikes.length) {
      const peak = spikes.reduce((p, x) => (x.n > p.n ? x : p));
      reasons.push({
        text: `Đột biến ${dm(dayList[peak.i])}: ${nf(peak.n)} lượt`,
        hint:
          `${spikes.length > 1 ? `${spikes.length} ngày tăng đột biến, cao nhất` : "Tăng đột biến"} ngày ${dm(dayList[peak.i])}: ` +
          `${nf(peak.n)} lượt, ngày thường khoảng ${nf(Math.round(med))} lượt.`,
      });
      high = true;
    }

    // 3. Trung ten trong ngay
    const dups = [...a.dayNames.values()].reduce((x, n) => x + (n > 1 ? n - 1 : 0), 0);
    if (dups >= DUP_MIN) {
      reasons.push({ text: `${nf(dups)} lần trùng tên`, hint: `${nf(dups)} lần cùng một tên đăng ký lại trong cùng ngày.` });
      if (dups >= DUP_HIGH) high = true;
      else watch = true;
    }

    if (!high && !watch) continue;
    const { name, province } = info(code);
    out.push({
      code,
      name,
      province,
      level: high ? "high" : "watch",
      total,
      phones: a.phones.size,
      days: active.length,
      daily: a.daily,
      spikes: spikes.map((x) => x.i),
      reasons,
    });
  }
  return out.sort((x, y) => (x.level === y.level ? y.total - x.total : x.level === "high" ? -1 : 1));
}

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
    const [overview, manualRows, casualRows, memberRows] = await Promise.all([
      serviceRpc<DashboardOverview>("dashboard_overview_v2", { p_month: monthKey }),
      serviceSelect<ManualRow[]>(
        "manual_location_totals",
        "select=id,name,province,portions,unit_price_vnd,note&order=id.asc&limit=1000"
      ),
      alertFrom < alertToExclusive
        ? serviceSelect<CasualRow[]>(
            "casual_meal_signups",
            [
              "select=location_code,phone,full_name,registered_at",
              `registered_at=gte.${encodeURIComponent(vnMidnightIso(alertFrom))}`,
              `registered_at=lt.${encodeURIComponent(vnMidnightIso(alertToExclusive))}`,
              "limit=50000",
            ].join("&")
          )
        : Promise.resolve([] as CasualRow[]),
      // The thanh vien dang co trong tab "Thanh Vien" (is_active), chi lay ma the.
      serviceSelect<{ code: string }[]>("members", "select=code&is_active=eq.true&limit=20000"),
    ]);

    // --- Canh bao vang lai theo dau hieu (xem detectAlerts) ---------------------
    const locByCode = new Map(overview.locations.map((l) => [l.code, l]));
    const alertTo = addDays(alertToExclusive, -1);
    const alertItems = detectAlerts(casualRows, alertFrom, alertTo, (code) => {
      const loc = locByCode.get(code);
      return { name: loc?.name ?? code, province: loc?.province?.trim() || UNASSIGNED_PROVINCE };
    });
    const alertLevelByCode = new Map(alertItems.map((it) => [it.code, it.level]));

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
      alertLevel: AlertLevel | null;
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
      // Tac vien (ma TV...) khong phai diem ban: suat (neu co) van vao tong, nhung khong liet ke/dem.
      if (isTacVienCode(loc.code)) continue;
      const level = alertLevelByCode.get(loc.code) ?? null;
      const flagged = level !== null;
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
        alertLevel: level,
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
        alertLevel: null,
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

    // --- The thanh vien theo tinh + chi phi du tinh thang hien tai --------------
    // So the = thanh vien dang hoat dong, bo the test; tinh suy ra tu tien to ma
    // the (SG, GL, DN, NT). Du tinh = so the x 10 suat x gia mac dinh.
    const cardsByProvince = new Map<string, number>();
    let cardTotal = 0;
    for (const m of memberRows) {
      if (TEST_MEMBER_CODES.has(m.code)) continue;
      const prov = provinceOfMemberCode(m.code) ?? UNASSIGNED_PROVINCE;
      cardsByProvince.set(prov, (cardsByProvince.get(prov) ?? 0) + 1);
      cardTotal += 1;
    }
    // Tinh co diem ban nhung chua co the nao (vd Nghe An) van hien voi 0 the.
    for (const p of provinces) {
      if (p.province !== UNASSIGNED_PROVINCE && !cardsByProvince.has(p.province)) cardsByProvince.set(p.province, 0);
    }
    const perCard = CARD_MEALS_PER_MONTH * defaultUnitPrice;
    const [curY, curM] = today.slice(0, 7).split("-");
    const cards = {
      total: cardTotal,
      mealsPerCard: CARD_MEALS_PER_MONTH,
      unitPrice: defaultUnitPrice,
      forecastLabel: `Tháng ${Number(curM)}/${curY}`,
      forecastAmount: cardTotal * perCard,
      byProvince: Array.from(cardsByProvince, ([province, n]) => ({ province, cards: n, forecastAmount: n * perCard })).sort(
        (a, b) => b.cards - a.cards
      ),
    };

    // Ngay quy bat dau hoat dong = ngay co suat an dau tien o bat ky diem nao.
    const firstDays = overview.locations.map((l) => l.first_day).filter((d): d is string => !!d).sort();
    const projectStart = firstDays[0] ?? null;
    const servedLocations =
      overview.locations.filter(
        (l) => !isTacVienCode(l.code) && Number(l.cumulative_meal) + Number(l.cumulative_casual) > 0
      ).length +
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
      cards,
      alerts: {
        from: alertFrom,
        to: alertTo,
        items: alertItems,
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
