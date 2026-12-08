"use client";

import { useMemo, useState } from "react";
import { Sparkline, AreaTrendChart, DonutChart } from "@/components/charts";
import Dropdown from "@/components/Dropdown";
import { useCachedJson } from "@/components/useCachedJson";

type Counter = { visits: number; portions: number };

type DayTrendPoint = { day: string; visits: number; portions: number };
type LocationTotal = { location_code: string; location_name: string; visits: number; portions: number };
type Anomaly = {
  member_code: string;
  member_name: string;
  location_code: string;
  location_name: string;
  first_at: string;
  second_at: string;
  gap_seconds: number;
};

type StatsState = {
  windowDays: 7 | 30 | 90;
  today: Counter;
  yesterday: Counter;
  /** Hom qua tinh den cung gio hien tai (so sanh cong bang voi "hom nay" dang dien ra). */
  yesterdayUntilNow?: Counter;
  windowTotal: Counter;
  previousWindowTotal: Counter;
  activeMembersToday: number;
  activeMembersYesterday: number;
  activeMembersYesterdayUntilNow?: number;
  dayTrend: DayTrendPoint[];
  locationTotals: LocationTotal[] | null;
  anomalies: Anomaly[];
  serverTime: string;
};

type LocationOption = { code: string; name: string };

const WINDOW_OPTIONS: { value: 7 | 30 | 90; label: string }[] = [
  { value: 7, label: "7 ngày" },
  { value: 30, label: "30 ngày" },
  { value: 90, label: "90 ngày" },
];

function formatDay(day: string) {
  const [, month, date] = day.split("-");
  return `${date}/${month}`;
}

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

function pctDelta(current: number, previous: number): { text: string; up: boolean } | null {
  if (previous <= 0) return null;
  const pct = Math.round(((current - previous) / previous) * 100);
  return { text: `${pct >= 0 ? "▲" : "▼"} ${Math.abs(pct)}%`, up: pct >= 0 };
}

export default function StatsPanel({ isAdmin }: { isAdmin: boolean }) {
  const [windowDays, setWindowDays] = useState<7 | 30 | 90>(30);
  const [selectedLocation, setSelectedLocation] = useState("");

  const { data: locData } = useCachedJson<{ locations: LocationOption[] }>(isAdmin ? "/api/locations" : null);
  const locationOptions = useMemo(
    () => [
      { value: "", label: "Tất cả quán" },
      ...(locData?.locations ?? []).map((l) => ({ value: l.code, label: l.name })),
    ],
    [locData]
  );

  const params = new URLSearchParams({ days: String(windowDays) });
  if (isAdmin && selectedLocation) params.set("location", selectedLocation);
  const { data: state, stale, busy, error, reload } = useCachedJson<StatsState>(`/api/stats?${params.toString()}`);

  // Nhan cua so lieu lay tu chinh du lieu dang hien (co the con la ky cu trong luc tai).
  const shownDays = state?.windowDays ?? windowDays;
  const sparklineData = state?.dayTrend.map((d) => d.portions) ?? [];
  const windowDelta = state ? pctDelta(state.windowTotal.portions, state.previousWindowTotal.portions) : null;
  const sameTime = !!state?.yesterdayUntilNow;
  const yesterdayRef = state ? state.yesterdayUntilNow ?? state.yesterday : null;
  const membersYesterdayRef = state ? state.activeMembersYesterdayUntilNow ?? state.activeMembersYesterday : 0;
  const todayPortionsDelta = state && yesterdayRef ? pctDelta(state.today.portions, yesterdayRef.portions) : null;
  const membersDelta = state ? pctDelta(state.activeMembersToday, membersYesterdayRef) : null;
  const avgPerDay = state ? state.windowTotal.portions / state.windowDays : 0;
  const busiestDay = state?.dayTrend.reduce<{ day: string; portions: number } | null>(
    (best, d) => (!best || d.portions > best.portions ? d : best),
    null
  );
  const vsYesterday = sameTime ? "so với cùng giờ hôm qua" : "so với hôm qua";

  return (
    <div>
      <section className="hero-band" aria-label={`Tổng quan ${windowDays} ngày`}>
        <div className="hero-top">
          <div>
            <p className="hero-title">Thống kê</p>
            <p className="hero-sub">Xu hướng {windowDays} ngày gần nhất</p>
          </div>
          <span className="hero-status" role="status" aria-live="polite">
            {busy && (
              <>
                <span className="spinner" aria-hidden="true" />
                Đang tải…
              </>
            )}
          </span>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 14, position: "relative", zIndex: 1 }}>
          <div
            className="pill-select"
            role="group"
            aria-label="Khoảng thời gian"
            style={{ background: "rgba(255,255,255,.14)", border: "1px solid rgba(255,255,255,.22)", color: "#fff", padding: 4, gap: 2 }}
          >
            {WINDOW_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={windowDays === opt.value}
                onClick={() => setWindowDays(opt.value)}
                style={{
                  padding: "7px 12px",
                  borderRadius: 7,
                  fontSize: 12,
                  fontWeight: 700,
                  fontFamily: "inherit",
                  border: "none",
                  cursor: "pointer",
                  background: windowDays === opt.value ? "#fff" : "transparent",
                  color: windowDays === opt.value ? "var(--color-primary)" : "rgba(255,255,255,.85)",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {isAdmin && (
            <Dropdown
              value={selectedLocation}
              options={locationOptions}
              onChange={setSelectedLocation}
              ariaLabel="Chọn quán"
              variant="onDark"
            />
          )}
          <button
            type="button"
            onClick={reload}
            className="icon-btn"
            style={{
              width: "auto",
              height: "auto",
              padding: "9px 14px",
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 700,
              fontFamily: "inherit",
              background: "rgba(255,255,255,.14)",
              border: "1px solid rgba(255,255,255,.22)",
              color: "#fff",
              cursor: "pointer",
            }}
          >
            ⟳ Làm mới
          </button>
        </div>

        {error && (
          <p className="text-sm mt-3" style={{ color: "#ffd4d1", position: "relative", zIndex: 1 }}>
            {error}
          </p>
        )}

        {state && (
          <div className={`hero-row ${stale ? "is-stale" : ""}`} aria-busy={stale}>
            <article className="glass-hero">
              <div className="glass-hero-top">
                <p className="glass-label">Suất ăn · {shownDays} ngày</p>
                {windowDelta && <span className={`glass-delta ${windowDelta.up ? "" : "down"}`}>{windowDelta.text}</span>}
              </div>
              <p className="glass-value mono">{state.windowTotal.portions.toLocaleString("vi-VN")}</p>
              {sparklineData.length > 1 && <Sparkline data={sparklineData} partialLast />}
            </article>
            <article className="glass-chip">
              <p className="chip-label">Hôm nay · suất ăn</p>
              <p className="chip-value mono">{state.today.portions}</p>
              {todayPortionsDelta && (
                <p className={`chip-delta ${todayPortionsDelta.up ? "up" : "down"}`}>
                  {todayPortionsDelta.text} {vsYesterday}
                </p>
              )}
            </article>
            <article className="glass-chip">
              <p className="chip-label">Thành viên hôm nay</p>
              <p className="chip-value mono">{state.activeMembersToday}</p>
              {membersDelta && (
                <p className={`chip-delta ${membersDelta.up ? "up" : "down"}`}>
                  {membersDelta.text} {vsYesterday}
                </p>
              )}
            </article>
            <article className="glass-chip">
              <p className="chip-label">TB suất / ngày · {shownDays} ngày</p>
              <p className="chip-value mono">
                {avgPerDay.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
              </p>
              {busiestDay && busiestDay.portions > 0 && (
                <p className="chip-delta">
                  Cao nhất {busiestDay.portions.toLocaleString("vi-VN")} suất · {formatDay(busiestDay.day)}
                </p>
              )}
            </article>
          </div>
        )}
      </section>

      {!state && !error ? (
        <p className="text-center text-[var(--color-text-muted)] py-8">Đang tải...</p>
      ) : state ? (
        <div className={stale ? "is-stale" : undefined} aria-busy={stale}>
          {(() => {
            const showComparisonDonut = !!state.locationTotals?.length;
            return (
              <section className="bento" aria-label="Biểu đồ" style={{ marginTop: 20 }}>
                <article className="card" style={!showComparisonDonut ? { gridColumn: "1 / -1" } : undefined}>
                  <div className="card-top">
                    <p className="card-title">Xu hướng theo ngày ({shownDays} ngày)</p>
                    <span className="card-tag">Suất ăn / ngày</span>
                  </div>
                  <AreaTrendChart
                    data={state.dayTrend.map((d) => ({ label: formatDay(d.day), value: d.portions }))}
                    peakLabel={(p) => `Cao điểm ${p.label} · ${p.value} suất`}
                    unit="suất"
                    partialLast
                  />
                </article>
                {showComparisonDonut && (
                  <article className="card">
                    <div className="card-top">
                      <p className="card-title">So sánh giữa các quán</p>
                      <span className="card-tag">{shownDays} ngày</span>
                    </div>
                    <DonutChart
                      segments={state.locationTotals!.map((l) => ({ label: l.location_name, value: l.portions }))}
                      centerValue={state.windowTotal.portions.toLocaleString("vi-VN")}
                      centerCaption={`suất · ${shownDays} ngày`}
                    />
                  </article>
                )}
              </section>
            );
          })()}

          <article className="card" style={{ marginTop: 20 }}>
            <p className="card-title" style={{ marginBottom: 5 }}>
              Phát hiện quẹt trùng lặp (≤15 giây)
            </p>
            {state.anomalies.length === 0 ? (
              <p className="card-tag" style={{ margin: 0 }}>
                Không phát hiện bất thường trong {shownDays} ngày gần nhất.
              </p>
            ) : (
              <div className="divide-y divide-[var(--color-border)] mt-2">
                {state.anomalies.map((a, i) => (
                  <div key={i} className="py-2">
                    <div className="font-semibold">
                      {a.member_name} · {a.member_code}
                    </div>
                    <div className="text-sm text-[var(--color-text-muted)]">
                      {formatTime(a.first_at)} → {formatTime(a.second_at)} · cách nhau {a.gap_seconds} giây
                      {isAdmin && ` · ${a.location_name}`}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </article>
        </div>
      ) : null}
    </div>
  );
}
