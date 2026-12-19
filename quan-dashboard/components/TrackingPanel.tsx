"use client";

import { useMemo, useState } from "react";
import CasualMealsCard from "@/components/CasualMealsCard";
import { Sparkline, AreaTrendChart, DonutChart } from "@/components/charts";
import Dropdown from "@/components/Dropdown";
import { useCachedJson } from "@/components/useCachedJson";

type MealLogRow = {
  id: number;
  member_code: string;
  member_name: string;
  portions: number;
  created_at: string;
  location_name?: string | null;
};

type TrackingState = {
  day: string;
  rows: MealLogRow[];
  totalPortions: number;
  totalVisits: number;
  serverTime: string;
};

type Counter = { visits: number; portions: number };
type HourPoint = { hour: number; visits: number; portions: number };
type LocationTotal = { location_code: string; location_name: string; visits: number; portions: number };
type ProvinceTotal = { province: string; visits: number; portions: number };

type StatsState = {
  today: Counter;
  yesterday: Counter;
  /** Hom qua tinh den cung gio hien tai. */
  yesterdayUntilNow?: Counter;
  windowTotal: Counter;
  activeMembersToday: number;
  activeMembersYesterday: number;
  activeMembersYesterdayUntilNow?: number;
  todayHourDistribution: HourPoint[];
  todayLocationTotals: LocationTotal[] | null;
  todayProvinceTotals: ProvinceTotal[] | null;
  dayTrend: { day: string; visits: number; portions: number }[];
};

type LocationOption = {
  code: string;
  name: string;
};

const POLL_MS = 8000;

/** "yyyy-MM-dd" -> "dd/MM/yyyy" */
function formatDay(day: string) {
  const [y, m, d] = day.split("-");
  return `${d}/${m}/${y}`;
}

/** Ngay hom nay theo gio VN, dang "yyyy-MM-dd". */
function vnTodayClient() {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Ngay hom qua theo gio VN, dang "yyyy-MM-dd". */
function vnYesterdayClient() {
  return new Date(Date.now() + 7 * 60 * 60 * 1000 - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Gio (0-23) theo gio VN cua 1 moc ISO. */
function vnHourOf(iso: string) {
  return new Date(new Date(iso).getTime() + 7 * 60 * 60 * 1000).getUTCHours();
}

function currentVnHour(): number {
  return vnHourOf(new Date().toISOString());
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function weekdayLabel(day: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })
    .format(new Date(`${day}T12:00:00+07:00`))
    .replace(/^./, (c) => c.toUpperCase());
}

function pctDelta(current: number, previous: number): { text: string; up: boolean } | null {
  if (previous <= 0) return null;
  const pct = Math.round(((current - previous) / previous) * 100);
  return { text: `${pct >= 0 ? "▲" : "▼"} ${Math.abs(pct)}%`, up: pct >= 0 };
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return (parts.length > 1 ? parts[parts.length - 2][0] + parts[parts.length - 1][0] : name.slice(0, 2)).toUpperCase();
}

export default function TrackingPanel({ isAdmin }: { isAdmin: boolean }) {
  // TAM THOI (khuyen mai): so suat an vang lai do CasualMealsCard bao len --
  // bo state nay + <CasualMealsCard /> khi het dot khuyen mai. null = chua tai xong.
  const [casualCount, setCasualCount] = useState<number | null>(null);
  const [selectedLocation, setSelectedLocation] = useState("");
  // Mac dinh xem HOM QUA: so lieu hom nay bat dau lai tu 0 luc 00:00 nen ca
  // buoi sang gan nhu trong. "" = hom nay (server tu tinh theo gio VN).
  const [selectedDate, setSelectedDate] = useState(vnYesterdayClient);

  const { data: locData } = useCachedJson<{ locations: LocationOption[] }>(isAdmin ? "/api/locations" : null);
  const locationOptions = useMemo(
    () => [
      { value: "", label: "Tất cả quán" },
      ...(locData?.locations ?? []).map((l) => ({ value: l.code, label: l.name })),
    ],
    [locData]
  );

  const today = vnTodayClient();
  const yesterday = vnYesterdayClient();
  const isToday = !selectedDate || selectedDate === today;
  const isYesterday = selectedDate === yesterday;
  const locationParam = isAdmin && selectedLocation ? selectedLocation : "";

  // Danh sach quet cua 1 ngay tron (00:00 -> 24:00 gio VN). Chi tu lam moi
  // khi dang xem hom nay -- ngay cu khong doi nua.
  const trackingParams = new URLSearchParams();
  if (locationParam) trackingParams.set("location", locationParam);
  if (!isToday) trackingParams.set("date", selectedDate);
  const tq = trackingParams.toString();
  const tracking = useCachedJson<TrackingState>(tq ? `/api/tracking?${tq}` : "/api/tracking", {
    pollMs: isToday ? POLL_MS : undefined,
    ttlMs: isToday ? 60_000 : 10 * 60_000,
    errorMessage: "Không tải được dữ liệu.",
    offlineMessage: "Mất kết nối, đang thử lại...",
  });
  const state = tracking.data;
  const error = tracking.error;
  const shownDay = state?.day ?? (isToday ? today : selectedDate);

  // So lieu 7 ngay + so sanh cung gio hom qua -- chi dung khi xem hom nay.
  const statsParams = new URLSearchParams({ days: "7" });
  if (locationParam) statsParams.set("location", locationParam);
  const statsQuery = useCachedJson<StatsState>(`/api/stats?${statsParams.toString()}`, { pollMs: 30_000 });
  const stats = statsQuery.data;

  const stale = tracking.stale;
  const loadingIndicator = tracking.busy || statsQuery.busy;

  // Moi so lieu cua "ngay dang xem" tinh tu chinh danh sach quet cua ngay do,
  // nen xem ngay cu cung dung, khong lech voi danh sach ben duoi.
  const rows = useMemo(() => state?.rows ?? [], [state]);
  const dayPortions = state?.totalPortions ?? 0;
  const dayMembers = useMemo(() => new Set(rows.map((r) => r.member_code)).size, [rows]);
  const hourly = useMemo(() => {
    const buckets = Array.from({ length: 24 }, (_, hour) => ({ hour, portions: 0 }));
    for (const r of rows) buckets[vnHourOf(r.created_at)].portions += r.portions;
    return buckets;
  }, [rows]);
  const topLocations = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) if (r.location_name) m.set(r.location_name, (m.get(r.location_name) ?? 0) + r.portions);
    return [...m.entries()].map(([name, portions]) => ({ name, portions })).sort((a, b) => b.portions - a.portions);
  }, [rows]);

  const sparklineData = stats?.dayTrend.map((d) => d.portions) ?? [];
  const sameTime = !!stats?.yesterdayUntilNow;
  const vsYesterday = sameTime ? "so với cùng giờ hôm qua" : "so với hôm qua";
  const todayDelta =
    isToday && stats ? pctDelta(stats.today.portions, (stats.yesterdayUntilNow ?? stats.yesterday).portions) : null;
  // Xem ngay cu: so voi ngay lien truoc (lay tu xu huong 7 ngay, cung nguon meal_log).
  const pastDelta = (() => {
    if (isToday || !stats) return null;
    const i = stats.dayTrend.findIndex((d) => d.day === shownDay);
    return i > 0 ? pctDelta(stats.dayTrend[i].portions, stats.dayTrend[i - 1].portions) : null;
  })();
  const membersDelta =
    isToday && stats
      ? pctDelta(stats.activeMembersToday, stats.activeMembersYesterdayUntilNow ?? stats.activeMembersYesterday)
      : null;

  const hoursShown = isToday ? hourly.slice(0, currentVnHour() + 1) : hourly;
  const showProvinceDonut = isToday && isAdmin && !locationParam && !!stats?.todayProvinceTotals?.length;
  const dayWord = isToday ? "hôm nay" : isYesterday ? "hôm qua" : `ngày ${formatDay(shownDay)}`;

  return (
    <div>
      <section className="hero-band" aria-label="Theo dõi theo ngày">
        <div className="hero-top">
          <div>
            <p className="hero-title">Theo dõi theo ngày</p>
            <p className="hero-sub">
              {weekdayLabel(shownDay)} · từ 00:00 đến 24:00
              {isToday ? " · tự cập nhật" : ""}
            </p>
          </div>
          <span className="hero-status" role="status" aria-live="polite">
            {loadingIndicator && (
              <>
                <span className="spinner" aria-hidden="true" />
                Đang tải…
              </>
            )}
          </span>
        </div>

        <div className="hero-controls">
          <div className="day-quick" role="group" aria-label="Chọn nhanh ngày">
            <button type="button" aria-pressed={isYesterday} onClick={() => setSelectedDate(yesterday)}>
              Hôm qua
            </button>
            <button type="button" aria-pressed={isToday} onClick={() => setSelectedDate("")}>
              Hôm nay
            </button>
          </div>
          <label className="pill-select day-field">
            Ngày
            <input
              type="date"
              value={selectedDate || today}
              max={today}
              onChange={(e) => setSelectedDate(!e.target.value || e.target.value === today ? "" : e.target.value)}
            />
          </label>
          {isAdmin && (
            <Dropdown
              value={selectedLocation}
              options={locationOptions}
              onChange={setSelectedLocation}
              ariaLabel="Chọn quán"
              variant="onDark"
            />
          )}
        </div>

        <div className={`hero-row ${stale ? "is-stale" : ""}`} aria-busy={stale}>
          <article className="glass-hero">
            <div className="glass-hero-top">
              <p className="glass-label">Suất ăn {dayWord}</p>
              {todayDelta && (
                <span className={`glass-delta ${todayDelta.up ? "" : "down"}`} title={vsYesterday}>
                  {todayDelta.text}
                </span>
              )}
              {pastDelta && (
                <span className={`glass-delta ${pastDelta.up ? "" : "down"}`} title="so với ngày liền trước">
                  {pastDelta.text}
                </span>
              )}
            </div>
            <p className="glass-value mono">{state ? dayPortions.toLocaleString("vi-VN") : "…"}</p>
            {isToday && sparklineData.length > 1 && <Sparkline data={sparklineData} partialLast />}
          </article>
          <article className="glass-chip">
            <p className="chip-label">Khách vãng lai {dayWord}</p>
            <p className="chip-value mono">{casualCount ?? "…"}</p>
          </article>
          <article className="glass-chip">
            <p className="chip-label">Suất ăn 7 ngày gần nhất</p>
            <p className="chip-value mono">{stats ? stats.windowTotal.portions.toLocaleString("vi-VN") : "…"}</p>
          </article>
          <article className="glass-chip">
            <p className="chip-label">Thành viên đến ăn {dayWord}</p>
            <p className="chip-value mono">{state ? dayMembers : "…"}</p>
            {membersDelta && (
              <p className={`chip-delta ${membersDelta.up ? "up" : "down"}`}>
                {membersDelta.text} {vsYesterday}
              </p>
            )}
          </article>
        </div>
      </section>

      {state && (
        <section className={`bento ${stale ? "is-stale" : ""}`} aria-label="Biểu đồ" style={{ marginTop: 20 }}>
          <article className="card" style={!showProvinceDonut ? { gridColumn: "1 / -1" } : undefined}>
            <div className="card-top">
              <p className="card-title">Suất ăn theo giờ, {dayWord}</p>
              <span className="card-tag">{isToday ? `Đến ${currentVnHour()}h` : "Cả ngày"}</span>
            </div>
            <AreaTrendChart
              data={hoursShown.map((h) => ({ label: `${h.hour}h`, value: h.portions }))}
              peakLabel={(p) => `Cao điểm ${p.label}: ${p.value} suất`}
              unit="suất"
              partialLast={isToday}
            />
          </article>
          {showProvinceDonut && stats?.todayProvinceTotals && (
            <article className="card">
              <div className="card-top">
                <p className="card-title">Phân bổ theo tỉnh</p>
                <span className="card-tag">Hôm nay</span>
              </div>
              <DonutChart
                segments={stats.todayProvinceTotals.map((p) => ({ label: p.province, value: p.portions }))}
                centerValue={String(stats.today.portions)}
                centerCaption="suất hôm nay"
              />
            </article>
          )}
        </section>
      )}

      <section className="bottom-row" aria-label="Danh sách quẹt và điểm bán" style={{ marginTop: 20 }}>
        <article className={`card ${stale ? "is-stale" : ""}`} aria-busy={stale}>
          <div className="card-top">
            <p className="card-title">Lượt quẹt {dayWord}</p>
            <span className="card-tag mono">{rows.length} lượt</span>
          </div>
          {error && <p className="text-[var(--color-error)] text-sm mb-3">{error}</p>}
          {!state && !error ? (
            <p className="text-center text-[var(--color-text-muted)] py-6">Đang tải...</p>
          ) : state && rows.length === 0 ? (
            <p className="text-center text-[var(--color-text-muted)] py-6">
              {isToday ? "Hôm nay chưa" : "Ngày này không"} có khách nào quẹt suất ăn.
            </p>
          ) : (
            <div className="act-scroll">
              {rows.map((row) => (
                <div className="act-row" key={row.id}>
                  <span className="act-icon mono">{initials(row.member_name)}</span>
                  <span>
                    <p className="act-name">{row.member_name}</p>
                    <p className="act-sub mono">
                      {row.member_code}
                      {isAdmin && row.location_name ? ` · ${row.location_name}` : ""}
                    </p>
                  </span>
                  <span className="act-right">
                    <p className="act-time mono">{formatTime(row.created_at)}</p>
                    <p className="act-value mono">{row.portions} suất</p>
                  </span>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className={`card ${stale ? "is-stale" : ""}`}>
          <p className="card-title" style={{ marginBottom: 12 }}>
            {isAdmin && !locationParam ? `Top điểm bán ${dayWord}` : `Tại quán ${dayWord}`}
          </p>
          {!isAdmin || locationParam ? (
            <p className="text-sm text-[var(--color-text-muted)]">
              {dayPortions.toLocaleString("vi-VN")} suất ăn, {dayMembers} thành viên.
            </p>
          ) : topLocations.length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">Chưa có suất ăn nào.</p>
          ) : (
            (() => {
              const top = topLocations.slice(0, 6);
              const max = Math.max(...top.map((l) => l.portions), 1);
              return top.map((loc) => (
                <div className="mini-stat" key={loc.name}>
                  <p className="mini-name">
                    <span>{loc.name}</span>
                    <span className="mono">{loc.portions} suất</span>
                  </p>
                  <div className="track">
                    <div className="track-fill" style={{ width: `${Math.max(6, (loc.portions / max) * 100)}%` }} />
                  </div>
                </div>
              ));
            })()
          )}
        </article>
      </section>

      <div style={{ marginTop: 20 }}>
        <CasualMealsCard
          onCountChange={setCasualCount}
          isAdmin={isAdmin}
          locationFilter={selectedLocation}
          date={isToday ? "" : selectedDate}
        />
      </div>
      {!!casualCount && (
        <p className="text-xs text-[var(--color-text-muted)] mt-2">
          + {casualCount} suất vãng lai {dayWord} (chưa tính vào các số ở trên).
        </p>
      )}
    </div>
  );
}
