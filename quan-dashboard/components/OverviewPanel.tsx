"use client";

import { useMemo, useState } from "react";
import VietnamMap from "@/components/VietnamMap";
import LocationPriceEditor from "@/components/LocationPriceEditor";
import Dropdown from "@/components/Dropdown";
import { useCachedJson } from "@/components/useCachedJson";

type Counter = { portions: number; amount: number };

type LocationRow = {
  code: string;
  name: string;
  month: Counter;
  cumulative: Counter;
  anomalyFlag: boolean;
  /** Suat du kien thang da chon theo toc do trung binh truoc do. */
  expectedPortions: number | null;
  /** % lech so voi du kien (duong = nhieu hon). */
  deviationPct: number | null;
};

type ProvinceRow = {
  province: string;
  portions: number;
  amount: number;
  cumulativePortions: number;
  cumulativeAmount: number;
  anomalyFlag: boolean;
  locations: LocationRow[];
};

type OverviewState = {
  monthKey: string;
  monthLabel: string;
  daysElapsed: number;
  projectStart: string | null;
  servedLocations: number;
  unitPriceVnd: number;
  fundTotal: Counter;
  fundCumulative: Counter;
  provinces: ProvinceRow[];
};

const UNASSIGNED_PROVINCE = "Chưa phân loại";
/** Mac dinh: toan bo so lieu tu khi du an thanh lap. */
const ALL_TIME = "all";

function formatVnd(n: number) {
  return n.toLocaleString("vi-VN") + "đ";
}

/** Bo dau de tim "yersin", "dinh tien hoang" khong can go dau. */
function foldVi(s: string) {
  return s
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function deviationText(pct: number) {
  return pct >= 0 ? `Tăng ${pct}% so với dự kiến` : `Giảm ${Math.abs(pct)}% so với dự kiến`;
}

function vnDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function currentVnMonthKey(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit" })
    .format(new Date())
    .slice(0, 7);
}

function todayVnIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
}

/** Cac thang tu thang bat dau du an den thang hien tai, moi nhat truoc. */
function monthKeysSince(start: string | null, current: string): string[] {
  if (!start) return [current];
  let [y, m] = start.slice(0, 7).split("-").map(Number);
  const [cy, cm] = current.split("-").map(Number);
  const keys: string[] = [];
  while (y < cy || (y === cy && m <= cm)) {
    keys.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return keys.reverse();
}

function monthLabelOf(key: string) {
  const [y, m] = key.split("-");
  return `Tháng ${Number(m)}/${y}`;
}

export default function OverviewPanel() {
  const [period, setPeriod] = useState<string>(ALL_TIME);
  const [selectedProvince, setSelectedProvince] = useState<string | null>(null);
  const [showPriceEditor, setShowPriceEditor] = useState(false);
  const [locQuery, setLocQuery] = useState("");
  const [showIdle, setShowIdle] = useState(false);

  const isAll = period === ALL_TIME;
  // Che do "tu khi thanh lap" van goi thang hien tai: API luon tra kem so lieu
  // luy ke tu dau du an, con canh bao bat thuong thi tinh cho thang nay.
  const { data: state, stale, busy, error, reload: refresh } = useCachedJson<OverviewState>(
    isAll ? "/api/overview" : `/api/overview?month=${period}`
  );

  const currentMonth = currentVnMonthKey();
  const periodOptions = useMemo(
    () => [
      { value: ALL_TIME, label: "Tất cả" },
      ...monthKeysSince(state?.projectStart ?? null, currentMonth).map((k) => ({ value: k, label: monthLabelOf(k) })),
    ],
    [state?.projectStart, currentMonth]
  );

  // So suat theo tinh/diem ban dung cho ban do + xep hang: luy ke (mac dinh) hoac theo thang da chon.
  const provinceValue = (p: ProvinceRow) => (isAll ? p.cumulativePortions : p.portions);

  const mapData = useMemo(
    () =>
      state?.provinces.map((p) => ({
        province: p.province,
        portions: isAll ? p.cumulativePortions : p.portions,
        anomalyFlag: p.anomalyFlag,
      })) ?? [],
    [state, isAll]
  );

  // Danh sach diem ban ke ben ban do (loc theo tinh dang chon), xep theo so suat cua ky dang xem.
  const allLocations = useMemo(
    () => state?.provinces.flatMap((p) => p.locations.map((l) => ({ ...l, province: p.province }))) ?? [],
    [state]
  );
  const locValue = (l: LocationRow) => (isAll ? l.cumulative.portions : l.month.portions);
  const q = foldVi(locQuery.trim());
  const listLocations = allLocations
    .filter((l) => !selectedProvince || l.province === selectedProvince)
    .filter((l) => !q || foldVi(l.name).includes(q))
    .sort((a, b) => locValue(b) - locValue(a));
  const activeLocations = listLocations.filter((l) => locValue(l) > 0);
  const idleLocations = listLocations.filter((l) => locValue(l) === 0);
  const listTotal = activeLocations.reduce(
    (acc, l) => {
      const c = isAll ? l.cumulative : l.month;
      return { portions: acc.portions + c.portions, amount: acc.amount + c.amount };
    },
    { portions: 0, amount: 0 }
  );
  const anomalyLocations = allLocations
    .filter((l) => l.anomalyFlag)
    .sort((a, b) => Math.abs(b.deviationPct ?? 0) - Math.abs(a.deviationPct ?? 0));
  const rankedProvinces = state?.provinces.slice().sort((a, b) => provinceValue(b) - provinceValue(a)) ?? [];
  const provinceOptions = [
    { value: "", label: "Tất cả tỉnh" },
    ...rankedProvinces.map((p) => ({ value: p.province, label: p.province })),
  ];
  const provinceCount = state?.provinces.filter((p) => p.province !== UNASSIGNED_PROVINCE).length ?? 0;
  const daysSinceStart = state?.projectStart
    ? Math.max(1, Math.round((Date.parse(todayVnIso()) - Date.parse(state.projectStart)) / 86_400_000) + 1)
    : 0;
  const periodLabel = isAll ? "từ khi thành lập" : state?.monthLabel.toLowerCase() ?? "";

  return (
    <div>
      <section className="hero-band" aria-label="Tổng quan toàn quỹ">
        <div className="hero-top">
          <div>
            <p className="hero-title">Tổng quan toàn quỹ</p>
            <p className="hero-sub">
              {isAll
                ? state?.projectStart
                  ? `Toàn bộ số liệu từ ngày ${vnDate(state.projectStart)} đến nay`
                  : "Toàn bộ số liệu từ khi thành lập"
                : `${state?.monthLabel ?? "..."} — toàn bộ các tỉnh`}
            </p>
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
          <Dropdown value={period} options={periodOptions} onChange={setPeriod} ariaLabel="Chọn kỳ xem" variant="onDark" />
          <button
            type="button"
            onClick={refresh}
            className="pill-select"
            style={{ background: "rgba(255,255,255,.14)", border: "1px solid rgba(255,255,255,.22)", color: "#fff", cursor: "pointer", fontFamily: "inherit" }}
          >
            ⟳ Làm mới
          </button>
        </div>

        {error && (
          <p className="text-sm mt-3" style={{ color: "#ffd4d1", position: "relative", zIndex: 1 }}>
            {error}
          </p>
        )}

        {state &&
          (isAll ? (
            <div className={`hero-row ${stale ? "is-stale" : ""}`} aria-busy={stale}>
              <article className="glass-hero">
                <div className="glass-hero-top">
                  <p className="glass-label">Tổng suất ăn từ khi thành lập</p>
                </div>
                <p className="glass-value mono">{state.fundCumulative.portions.toLocaleString("vi-VN")}</p>
                {daysSinceStart > 0 && (
                  <p className="card-tag" style={{ margin: 0 }}>
                    {daysSinceStart} ngày · TB{" "}
                    {(state.fundCumulative.portions / daysSinceStart).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}{" "}
                    suất/ngày
                  </p>
                )}
              </article>
              <article className="glass-chip">
                <p className="chip-label">Tổng tiền từ khi thành lập</p>
                <p className="chip-value mono">{formatVnd(state.fundCumulative.amount)}</p>
              </article>
              <article className="glass-chip">
                <p className="chip-label">Điểm bán đã phục vụ</p>
                <p className="chip-value mono">{state.servedLocations}</p>
              </article>
              <article className="glass-chip">
                <p className="chip-label">Tỉnh / thành</p>
                <p className="chip-value mono">{provinceCount}</p>
              </article>
            </div>
          ) : (
            <div className={`hero-row ${stale ? "is-stale" : ""}`} aria-busy={stale}>
              <article className="glass-hero">
                <div className="glass-hero-top">
                  <p className="glass-label">Suất ăn {state.monthLabel.toLowerCase()}</p>
                </div>
                <p className="glass-value mono">{state.fundTotal.portions.toLocaleString("vi-VN")}</p>
                {state.daysElapsed > 0 && (
                  <p className="card-tag" style={{ margin: 0 }}>
                    {state.daysElapsed} ngày · TB{" "}
                    {(state.fundTotal.portions / state.daysElapsed).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}{" "}
                    suất/ngày
                  </p>
                )}
              </article>
              <article className="glass-chip">
                <p className="chip-label">Tiền {state.monthLabel.toLowerCase()}</p>
                <p className="chip-value mono">{formatVnd(state.fundTotal.amount)}</p>
              </article>
              <article className="glass-chip">
                <p className="chip-label">Lũy kế từ khi thành lập · suất</p>
                <p className="chip-value mono">{state.fundCumulative.portions.toLocaleString("vi-VN")}</p>
              </article>
              <article className="glass-chip">
                <p className="chip-label">Lũy kế từ khi thành lập · tiền</p>
                <p className="chip-value mono">{formatVnd(state.fundCumulative.amount)}</p>
              </article>
            </div>
          ))}
      </section>

      {state?.unitPriceVnd === 0 && (
        <p className="text-xs text-[var(--color-text-muted)] mt-3 text-center">
          Chưa đặt đơn giá/suất mặc định (MEAL_UNIT_PRICE_VND) — điểm bán chưa nhập giá riêng sẽ hiển thị 0đ.
        </p>
      )}

      {!state && !error ? (
        <p className="text-center text-[var(--color-text-muted)] py-8">Đang tải...</p>
      ) : state ? (
        <div className={stale ? "is-stale" : undefined} aria-busy={stale}>
          <section className="bento overview-bento" aria-label="Bản đồ và danh sách điểm bán" style={{ marginTop: 20 }}>
            <article className="card">
              <div className="card-top">
                <p className="card-title">Bản đồ theo tỉnh</p>
                <span className="card-tag">Suất ăn {periodLabel} · đậm hơn = nhiều hơn</span>
              </div>
              <VietnamMap data={mapData} selectedProvince={selectedProvince} onSelectProvince={setSelectedProvince} />
            </article>

            <article className="card loc-panel">
              <div className="loc-head">
                <p className="card-title">Điểm bán</p>
                <Dropdown
                  value={selectedProvince ?? ""}
                  options={provinceOptions}
                  onChange={(v) => setSelectedProvince(v || null)}
                  ariaLabel="Lọc theo tỉnh"
                  variant="light"
                />
              </div>

              {allLocations.length > 8 && (
                <input
                  type="search"
                  className="loc-search"
                  placeholder="Tìm điểm bán…"
                  value={locQuery}
                  onChange={(e) => setLocQuery(e.target.value)}
                  aria-label="Tìm điểm bán"
                />
              )}

              <p className="loc-summary">
                {activeLocations.length} điểm có suất ăn {isAll ? "từ khi thành lập" : `trong ${state.monthLabel.toLowerCase()}`}
                {" — "}
                <span className="mono">{listTotal.portions.toLocaleString("vi-VN")}</span> suất,{" "}
                <span className="mono">{formatVnd(listTotal.amount)}</span>
              </p>

              <div className="loc-scroll">
                <table className="loc-table">
                  <thead>
                    <tr>
                      <th>Điểm bán</th>
                      <th className="num">Suất</th>
                      <th className="num">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeLocations.length === 0 && (
                      <tr>
                        <td colSpan={3} className="loc-empty">
                          Không có điểm bán nào phù hợp.
                        </td>
                      </tr>
                    )}
                    {activeLocations.map((loc) => {
                      const main = isAll ? loc.cumulative : loc.month;
                      return (
                        <tr key={loc.code}>
                          <td>
                            <span className="loc-name" title={loc.name}>
                              {loc.name}
                            </span>
                            {!selectedProvince && <span className="loc-sub">{loc.province}</span>}
                            {loc.anomalyFlag && loc.deviationPct !== null && (
                              <span
                                className="loc-flag"
                                title={`${state.monthLabel}: ${loc.month.portions} suất, dự kiến khoảng ${Math.round(loc.expectedPortions ?? 0)} suất`}
                              >
                                {deviationText(loc.deviationPct)}
                              </span>
                            )}
                          </td>
                          <td className="num mono strong">{main.portions.toLocaleString("vi-VN")}</td>
                          <td className="num mono">{formatVnd(main.amount)}</td>
                        </tr>
                      );
                    })}
                    {showIdle &&
                      idleLocations.map((loc) => (
                        <tr key={loc.code} className="loc-idle-row">
                          <td>
                            <span className="loc-name" title={loc.name}>
                              {loc.name}
                            </span>
                          </td>
                          <td className="num">–</td>
                          <td className="num">–</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>

              {idleLocations.length > 0 && (
                <button type="button" className="loc-more" onClick={() => setShowIdle((v) => !v)}>
                  {showIdle ? "Ẩn" : "Hiện"} {idleLocations.length} điểm chưa có suất ăn
                </button>
              )}
            </article>
          </section>

          <article className="card" style={{ marginTop: 20 }}>
            <div className="card-top">
              <p className="card-title">
                Điểm bán bất thường trong {state.monthLabel.toLowerCase()}
              </p>
            </div>
            <p className="anomaly-note">
              Số dự kiến = trung bình mỗi ngày của điểm bán trước tháng này, nhân với số ngày đã qua trong tháng. Điểm bán
              lệch quá 50% so với dự kiến sẽ hiện ở đây (chỉ xét điểm đã hoạt động từ 14 ngày và dự kiến từ 20 suất). Tăng
              mạnh thường là do quán đông khách lên, nên đây là gợi ý để kiểm tra, không có nghĩa là sai.
            </p>
            {anomalyLocations.length === 0 ? (
              <p className="loc-empty">Không có điểm bán nào lệch quá 50% trong {state.monthLabel.toLowerCase()}.</p>
            ) : (
              <div className="loc-scroll" style={{ maxHeight: "none" }}>
                <table className="loc-table">
                  <thead>
                    <tr>
                      <th>Điểm bán</th>
                      <th className="num">Thực tế</th>
                      <th className="num col-exp">Dự kiến</th>
                      <th className="num">Lệch</th>
                    </tr>
                  </thead>
                  <tbody>
                    {anomalyLocations.map((loc) => (
                      <tr key={loc.code}>
                        <td>
                          <span className="loc-name">{loc.name}</span>
                          <span className="loc-sub">{loc.province}</span>
                        </td>
                        <td className="num mono strong">{loc.month.portions.toLocaleString("vi-VN")}</td>
                        <td className="num mono col-exp">{Math.round(loc.expectedPortions ?? 0).toLocaleString("vi-VN")}</td>
                        <td className="num mono warn">
                          {(loc.deviationPct ?? 0) >= 0 ? "+" : "−"}
                          {Math.abs(loc.deviationPct ?? 0)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>

          <article className="card" style={{ marginTop: 20 }}>
            <div className="card-top">
              <p className="card-title">Đơn giá/suất theo quán</p>
              <button onClick={() => setShowPriceEditor((v) => !v)} className="view-all">
                {showPriceEditor ? "Thu gọn ▲" : "Quản lý ▼"}
              </button>
            </div>
            {showPriceEditor && <LocationPriceEditor defaultUnitPriceVnd={state.unitPriceVnd} onSaved={refresh} />}
          </article>
        </div>
      ) : null}
    </div>
  );
}
