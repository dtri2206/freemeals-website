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

function formatTime(iso: string) {
  return new Date(iso).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    day: "2-digit",
    month: "2-digit",
  });
}

function currentVnHour(): number {
  return Number(
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", hour12: false }).format(
      new Date()
    )
  ) % 24;
}

function todayLabel() {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })
    .format(new Date())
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

  const { data: locData } = useCachedJson<{ locations: LocationOption[] }>(isAdmin ? "/api/locations" : null);
  const locationOptions = useMemo(
    () => [
      { value: "", label: "Tất cả quán" },
      ...(locData?.locations ?? []).map((l) => ({ value: l.code, label: l.name })),
    ],
    [locData]
  );

  const locationParam = isAdmin && selectedLocation ? selectedLocation : "";

  // Danh sach quet: poll moi POLL_MS, hook tu dam bao khong chong request va
  // huy request cu khi doi quan.
  const tracking = useCachedJson<TrackingState>(
    locationParam ? `/api/tracking?location=${encodeURIComponent(locationParam)}` : "/api/tracking",
    { pollMs: POLL_MS, errorMessage: "Không tải được dữ liệu.", offlineMessage: "Mất kết nối, đang thử lại..." }
  );
  const state = tracking.data;
  const error = tracking.error;

  const statsParams = new URLSearchParams({ days: "7" });
  if (locationParam) statsParams.set("location", locationParam);
  const statsQuery = useCachedJson<StatsState>(`/api/stats?${statsParams.toString()}`, { pollMs: 30_000 });
  const stats = statsQuery.data;

  const heroStale = statsQuery.stale;
  const loadingIndicator = tracking.busy || statsQuery.busy;

  const sparklineData = stats?.dayTrend.map((d) => d.portions) ?? [];
  const sameTime = !!stats?.yesterdayUntilNow;
  const vsYesterday = sameTime ? "so với cùng giờ hôm qua" : "so với hôm qua";
  const todayDelta = stats
    ? pctDelta(stats.today.portions, (stats.yesterdayUntilNow ?? stats.yesterday).portions)
    : null;
  const membersDelta = stats
    ? pctDelta(stats.activeMembersToday, stats.activeMembersYesterdayUntilNow ?? stats.activeMembersYesterday)
    : null;

  return (
    <div>
      <section className="hero-band" aria-label="Tổng quan hôm nay">
        <div className="hero-top">
          <div>
            <p className="hero-title">Theo dõi 24h</p>
            <p className="hero-sub">{todayLabel()} — hoạt động cập nhật theo thời gian thực</p>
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

        {isAdmin && (
          <div style={{ marginTop: 14, position: "relative", zIndex: 1 }}>
            <Dropdown
              value={selectedLocation}
              options={locationOptions}
              onChange={setSelectedLocation}
              ariaLabel="Chọn quán"
              variant="onDark"
            />
          </div>
        )}

        <div className={`hero-row ${heroStale ? "is-stale" : ""}`} aria-busy={heroStale}>
          <article className="glass-hero">
            <div className="glass-hero-top">
              <p className="glass-label">Suất ăn hôm nay</p>
              {todayDelta && (
                <span className={`glass-delta ${todayDelta.up ? "" : "down"}`} title={vsYesterday}>
                  {todayDelta.text}
                </span>
              )}
            </div>
            <p className="glass-value mono">{stats?.today.portions ?? "…"}</p>
            {sparklineData.length > 1 && <Sparkline data={sparklineData} partialLast />}
          </article>
          <article className="glass-chip">
            <p className="chip-label">Khách vãng lai 24h</p>
            <p className="chip-value mono">{casualCount ?? "…"}</p>
          </article>
          <article className="glass-chip">
            <p className="chip-label">Suất ăn 7 ngày</p>
            <p className="chip-value mono">{stats?.windowTotal.portions ?? "…"}</p>
          </article>
          <article className="glass-chip">
            <p className="chip-label">Thành viên hoạt động hôm nay</p>
            <p className="chip-value mono">{stats?.activeMembersToday ?? "…"}</p>
            {membersDelta && (
              <p className={`chip-delta ${membersDelta.up ? "up" : "down"}`}>
                {membersDelta.text} {vsYesterday}
              </p>
            )}
          </article>
        </div>
      </section>

      {stats &&
        (() => {
          // Chi ve den gio hien tai -- cac gio con lai trong ngay CHUA XAY RA
          // (khong phai "0 suat"), ve het 24h se gay hieu lam highlight "gan
          // day" rot vao nhung gio tuong lai.
          const hoursSoFar = stats.todayHourDistribution.slice(0, currentVnHour() + 1);
          const showProvinceDonut = isAdmin && !!stats.todayProvinceTotals?.length;
          return (
            <section
              className={`bento ${heroStale ? "is-stale" : ""}`}
              aria-label="Biểu đồ"
              aria-busy={heroStale}
              style={{ marginTop: 20 }}
            >
              <article className="card" style={!showProvinceDonut ? { gridColumn: "1 / -1" } : undefined}>
                <div className="card-top">
                  <p className="card-title">Xu hướng theo giờ hôm nay</p>
                  <span className="card-tag">Đến {currentVnHour()}h</span>
                </div>
                <AreaTrendChart
                  data={hoursSoFar.map((h) => ({ label: `${h.hour}h`, value: h.portions }))}
                  peakLabel={(p) => `Cao điểm ${p.label} · ${p.value} suất`}
                  unit="suất"
                  partialLast
                />
              </article>
              {showProvinceDonut && (
                <article className="card">
                  <div className="card-top">
                    <p className="card-title">Phân bổ theo tỉnh</p>
                    <span className="card-tag">Hôm nay</span>
                  </div>
                  <DonutChart
                    segments={stats.todayProvinceTotals!.map((p) => ({ label: p.province, value: p.portions }))}
                    centerValue={String(stats.today.portions)}
                    centerCaption="suất · hôm nay"
                  />
                </article>
              )}
            </section>
          );
        })()}

      <section className="bottom-row" aria-label="Hoạt động và điểm bán" style={{ marginTop: 20 }}>
        <article className={`card ${tracking.stale ? "is-stale" : ""}`} aria-busy={tracking.stale}>
          <div className="card-top">
            <p className="card-title">Hoạt động gần đây</p>
            <span className="card-tag mono">{state?.rows.length ?? 0} dòng</span>
          </div>
          {error && <p className="text-[var(--color-error)] text-sm mb-3">{error}</p>}
          {!state && !error ? (
            <p className="text-center text-[var(--color-text-muted)] py-6">Đang tải...</p>
          ) : state && state.rows.length === 0 ? (
            <p className="text-center text-[var(--color-text-muted)] py-6">
              Chưa có khách nào quẹt suất ăn trong 24 giờ qua.
            </p>
          ) : (
            state?.rows.slice(0, 8).map((row) => (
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
            ))
          )}
        </article>

        <article className={`card ${heroStale ? "is-stale" : ""}`}>
          <p className="card-title" style={{ marginBottom: 12 }}>
            {isAdmin ? "Top điểm bán hôm nay" : "Hôm nay tại quán"}
          </p>
          {!isAdmin ? (
            <p className="text-sm text-[var(--color-text-muted)]">
              {stats?.today.portions ?? 0} suất ăn tại quán của bạn hôm nay.
            </p>
          ) : !stats?.todayLocationTotals || stats.todayLocationTotals.length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">Chưa có suất ăn nào hôm nay.</p>
          ) : (
            (() => {
              const top = stats.todayLocationTotals.slice(0, 5);
              const max = Math.max(...top.map((l) => l.portions), 1);
              return top.map((loc) => (
                <div className="mini-stat" key={loc.location_code}>
                  <p className="mini-name">
                    <span>{loc.location_name}</span>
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
        <CasualMealsCard onCountChange={setCasualCount} isAdmin={isAdmin} locationFilter={selectedLocation} />
      </div>
      {!!casualCount && (
        <p className="text-xs text-[var(--color-text-muted)] mt-2">
          + {casualCount} suất vãng lai trong 24 giờ qua (chưa tính vào biểu đồ hôm nay ở trên).
        </p>
      )}
    </div>
  );
}
