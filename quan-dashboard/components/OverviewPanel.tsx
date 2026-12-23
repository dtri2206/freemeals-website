"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import VietnamMap from "@/components/VietnamMap";
import LocationPriceEditor from "@/components/LocationPriceEditor";
import ManualLocationsEditor from "@/components/ManualLocationsEditor";
import Dropdown from "@/components/Dropdown";
import { useCachedJson } from "@/components/useCachedJson";

/** portions da gom ca suat vang lai (casual = phan vang lai trong do). */
type Counter = { portions: number; amount: number; casual: number };

type LocationRow = {
  code: string;
  name: string;
  isActive: boolean;
  /** Diem da ngung, so suat do admin nhap tay (chi co so lieu tu khi thanh lap). */
  isManual: boolean;
  note: string | null;
  month: Counter;
  cumulative: Counter;
  /** Co dau hieu bat thuong o suat vang lai trong khung canh bao. */
  anomalyFlag: boolean;
  alertLevel: AlertLevel | null;
};

type AlertLevel = "high" | "watch";
type AlertItem = {
  code: string;
  name: string;
  province: string;
  level: AlertLevel;
  total: number;
  phones: number;
  days: number;
  daily: number[];
  spikes: number[];
  reasons: { text: string; hint: string }[];
};
const LEVEL_LABEL: Record<AlertLevel, string> = { high: "Cần kiểm tra", watch: "Theo dõi" };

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
  manualTotal: { portions: number; amount: number; entries: number };
  provinces: ProvinceRow[];
  alerts: { from: string; to: string; items: AlertItem[] };
  cards: {
    total: number;
    mealsPerCard: number;
    unitPrice: number;
    forecastLabel: string;
    forecastAmount: number;
    byProvince: { province: string; cards: number; forecastAmount: number }[];
  };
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

function vnDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function shortDate(iso: string) {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

function casualNote(c: Counter) {
  return c.casual > 0 ? `gồm ${c.casual.toLocaleString("vi-VN")} suất vãng lai` : "";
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
  const [showManualEditor, setShowManualEditor] = useState(false);
  const [locQuery, setLocQuery] = useState("");
  const [showIdle, setShowIdle] = useState(false);

  // Bam ra ngoai ban do + danh sach diem ban (hoac Esc) -> bo chon tinh, ve so lieu tong.
  const bentoRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!selectedProvince) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element;
      // Menu cua Dropdown nam trong portal (ngoai section) -> khong tinh la "bam ra ngoai".
      if (bentoRef.current && !bentoRef.current.contains(t) && !t.closest(".dd-pop")) setSelectedProvince(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedProvince(null);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [selectedProvince]);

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
  // "Chua co suat an" chi tinh diem dang hoat dong -- diem da ngung/nhap tay khong co so lieu theo thang.
  const idleLocations = listLocations.filter((l) => locValue(l) === 0 && l.isActive && !l.isManual);
  const listTotal = activeLocations.reduce(
    (acc, l) => {
      const c = isAll ? l.cumulative : l.month;
      return { portions: acc.portions + c.portions, amount: acc.amount + c.amount };
    },
    { portions: 0, amount: 0 }
  );
  const alertItems = state?.alerts.items ?? [];
  const alertRange = state ? `${vnDate(state.alerts.from)} – ${vnDate(state.alerts.to)}` : "";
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
                <p className="card-tag" style={{ margin: 0 }}>
                  {[
                    casualNote(state.fundCumulative),
                    state.manualTotal.portions > 0
                      ? `${state.manualTotal.portions.toLocaleString("vi-VN")} suất nhập tay`
                      : "",
                    daysSinceStart > 0 ? `${daysSinceStart} ngày` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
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
                    {[
                      casualNote(state.fundTotal),
                      `${state.daysElapsed} ngày · TB ${(state.fundTotal.portions / state.daysElapsed).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} suất/ngày`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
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
          <section ref={bentoRef} className="bento overview-bento" aria-label="Bản đồ và danh sách điểm bán" style={{ marginTop: 20 }}>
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
                            {loc.isManual ? (
                              <span className="loc-badge">Đã ngừng · nhập tay</span>
                            ) : (
                              !loc.isActive && <span className="loc-badge">Đã ngừng</span>
                            )}
                            {(!selectedProvince || main.casual > 0) && (
                              <span className="loc-sub">
                                {[!selectedProvince ? loc.province : "", casualNote(main)].filter(Boolean).join(" · ")}
                              </span>
                            )}
                            {loc.alertLevel && (
                              <span className={`loc-flag is-${loc.alertLevel}`}>
                                {LEVEL_LABEL[loc.alertLevel]} suất vãng lai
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

          <MemberCards cards={state.cards} selectedProvince={selectedProvince} />

          <article className="card" style={{ marginTop: 20 }}>
            <div className="card-top">
              <p className="card-title">Cảnh báo suất vãng lai</p>
              <span className="card-tag">{alertRange}</span>
            </div>
            {alertItems.length === 0 ? (
              <p className="loc-empty">Không có dấu hiệu bất thường trong khoảng {alertRange}.</p>
            ) : (
              <ul className="al-list">
                {alertItems.map((it) => (
                  <li key={it.code} className={`al-item is-${it.level}`}>
                    <div className="al-text">
                      <p className="al-head">
                        <span className="al-level">{LEVEL_LABEL[it.level]}</span>
                        <span className="al-name">{it.name}</span>
                      </p>
                      <p className="al-meta">
                        {it.total.toLocaleString("vi-VN")} lượt · {it.phones.toLocaleString("vi-VN")} SĐT
                      </p>
                      <ul className="al-reasons">
                        {it.reasons.map((r) => (
                          <li key={r.text} title={r.hint}>
                            {r.text}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <DailyBars daily={it.daily} spikes={it.spikes} from={state.alerts.from} to={state.alerts.to} />
                  </li>
                ))}
              </ul>
            )}
          </article>

          <article className="card" style={{ marginTop: 20 }}>
            <div className="card-top">
              <p className="card-title">Điểm bán đã ngừng hợp tác (nhập tay)</p>
              <button onClick={() => setShowManualEditor((v) => !v)} className="view-all">
                {showManualEditor ? "Thu gọn ▲" : "Quản lý ▼"}
              </button>
            </div>
            {!showManualEditor && (
              <p className="loc-summary" style={{ margin: 0 }}>
                {state.manualTotal.entries > 0
                  ? `${state.manualTotal.entries} điểm · ${state.manualTotal.portions.toLocaleString("vi-VN")} suất · ${formatVnd(state.manualTotal.amount)} (đã cộng vào tổng từ khi thành lập)`
                  : "Chưa nhập điểm nào. Bấm “Quản lý” để thêm số suất và đơn giá của điểm đã ngừng."}
              </p>
            )}
            {showManualEditor && <ManualLocationsEditor defaultUnitPriceVnd={state.unitPriceVnd} onSaved={refresh} />}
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

/** Cot luot vang lai moi ngay trong khung canh bao; ngay dot bien to cam. */
function DailyBars({ daily, spikes, from, to }: { daily: number[]; spikes: number[]; from: string; to: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...daily);
  const spikeSet = new Set(spikes);
  const W = 6; // moi ngay 6 don vi: cot 4 + khe 2
  const H = 56;
  const dayAt = (i: number) => {
    const d = new Date(`${from}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  };
  const h = hover !== null ? { i: hover, day: dayAt(hover), n: daily[hover] } : null;
  return (
    <figure className="al-chart">
      <div className="al-chart-top">
        <span>Mỗi ngày</span>
        <span className="mono">{h ? `${shortDate(h.day)}: ${h.n} lượt` : `cao nhất ${max}`}</span>
      </div>
      <svg
        viewBox={`0 0 ${daily.length * W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Lượt vãng lai mỗi ngày từ ${shortDate(from)} đến ${shortDate(to)}, cao nhất ${max} lượt`}
        onMouseLeave={() => setHover(null)}
      >
        <line x1={0} x2={daily.length * W} y1={H - 0.5} y2={H - 0.5} className="al-base" />
        {daily.map((n, i) => {
          const bh = n > 0 ? Math.max(2, (n / max) * (H - 2)) : 0;
          return (
            <g key={i} onMouseEnter={() => setHover(i)}>
              <rect x={i * W} y={0} width={W} height={H} fill="transparent" />
              {bh > 0 && (
                <path
                  d={roundTopBar(i * W + 1, H - bh, 4, bh, 1.5)}
                  className={`al-bar${spikeSet.has(i) ? " is-spike" : ""}${hover === i ? " is-hover" : ""}`}
                />
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="al-chart-axis">
        <span>{shortDate(from)}</span>
        <span>{shortDate(to)}</span>
      </figcaption>
    </figure>
  );
}

/** Cot bo tron 2 goc tren, day phang sat truc. */
function roundTopBar(x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

/** So the thanh vien theo tinh + chi phi du tinh thang hien tai (so the x suat/the x don gia). */
function MemberCards({ cards, selectedProvince }: { cards: OverviewState["cards"]; selectedProvince: string | null }) {
  const max = Math.max(1, ...cards.byProvince.map((p) => p.cards));
  const n = (v: number) => v.toLocaleString("vi-VN");
  return (
    <article className="card" style={{ marginTop: 20 }} aria-label="Thẻ thành viên">
      <div className="card-top">
        <p className="card-title">Thẻ thành viên</p>
        <span className="card-tag">Thẻ đang dùng, không tính thẻ test</span>
      </div>
      <div className="cd-grid">
        <div className="cd-sum">
          <p className="cd-total mono">{n(cards.total)}</p>
          <p className="cd-total-label">thẻ đã làm</p>
          <div className="cd-forecast">
            <p className="cd-fc-label">Chi phí dự tính {cards.forecastLabel.toLowerCase()}</p>
            <p className="cd-fc-value mono">{formatVnd(cards.forecastAmount)}</p>
            <p className="cd-fc-formula mono">
              {n(cards.total)} thẻ × {cards.mealsPerCard} suất × {formatVnd(cards.unitPrice)}
            </p>
          </div>
        </div>
        <table className="cd-table">
          <thead>
            <tr>
              <th>Tỉnh</th>
              <th className="num">Số thẻ</th>
              <th className="num">Dự tính {cards.forecastLabel.toLowerCase()}</th>
            </tr>
          </thead>
          <tbody>
            {cards.byProvince.map((p) => (
              <tr key={p.province} className={selectedProvince === p.province ? "is-sel" : undefined}>
                <td>
                  <span className="cd-prov">{p.province}</span>
                  <span className="cd-bar" aria-hidden="true">
                    <span style={{ width: `${(p.cards / max) * 100}%` }} />
                  </span>
                </td>
                <td className="num mono strong">{p.cards > 0 ? n(p.cards) : "–"}</td>
                <td className="num mono">{p.cards > 0 ? formatVnd(p.forecastAmount) : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}
