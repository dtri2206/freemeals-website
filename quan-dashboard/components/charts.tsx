"use client";

import { useId, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";

/*
 * Bieu do SVG tu viet (khong dung thu vien).
 *
 * Luu y ve preserveAspectRatio="none": SVG bi keo gian theo CHIEU NGANG de lap
 * day card, nen moi thu "co hinh dang" (chu, cham tron) neu ve trong SVG se bi
 * meo. Vi vay: SVG chi ve duong/vung (stroke dung vector-effect
 * non-scaling-stroke de do day net khong doi), con chu + cham + tooltip la HTML
 * dat chong len, dinh vi bang % theo truc X va px theo truc Y (chieu doc khong
 * bi gian vi viewBox cao dung bang chieu cao that).
 */

const PRIMARY = "#1565c0";
const PRIMARY_DARK = "#0d47a1";
const MUTED = "var(--color-text-muted)";
const EMPTY_TEXT = "Chưa có dữ liệu trong khoảng này.";

const fmt = (n: number) => n.toLocaleString("vi-VN");

type Pt = readonly [number, number];
const toPath = (pts: readonly Pt[]) => pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");

/** Lam tron len "so dep" (1, 1.5, 2, 3, 5, 8, 10 x 10^k) de vach luoi tren cung de doc. So nguyen khi < 10. */
function niceCeil(v: number): number {
  if (!(v > 0)) return 1;
  const exp = 10 ** Math.floor(Math.log10(v));
  const f = v / exp;
  const steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  const nice = (steps.find((s) => f <= s + 1e-9) ?? 10) * exp;
  return exp < 10 ? Math.ceil(nice) : nice;
}

/**
 * Max dung cho truc Y. Khi partialLast, diem cuoi (dang dien ra) khong duoc tinh
 * -- tru khi no lon hon tat ca diem da xong, luc do van phai tinh de khong ve
 * tran ra ngoai bieu do.
 */
function scaleMax(values: number[], partialLast: boolean): number {
  const done = partialLast ? values.slice(0, -1) : values;
  const doneMax = done.length ? Math.max(...done) : 0;
  const last = values[values.length - 1] ?? 0;
  return Math.max(doneMax, partialLast ? last : 0, 0);
}

/** Sparkline nhỏ gọn trong 1 glass-hero tile — area + line, tự co giãn theo min/max của data. */
export function Sparkline({
  data,
  width = 300,
  height = 34,
  partialLast = false,
}: {
  data: number[];
  width?: number;
  height?: number;
  /** Diem cuoi la ky chua ket thuc (vd. "hom nay"): ve net dut, nhat hon, cham rong. */
  partialLast?: boolean;
}) {
  const gradId = useId();
  if (data.length < 2) return null;
  if (data.every((v) => v === 0)) {
    return (
      <p style={{ height, margin: 0, display: "flex", alignItems: "center", fontSize: 11.5, color: MUTED }}>{EMPTY_TEXT}</p>
    );
  }

  const n = data.length;
  const partial = partialLast && n >= 2;
  const max = Math.max(scaleMax(data, partial), 1);
  const min = Math.min(...data, 0);
  const span = max - min || 1;
  const pad = 3; // chua cho net ve o dinh khong bi cat
  const stepX = width / (n - 1);
  const points: Pt[] = data.map((v, i) => [i * stepX, pad + (height - pad) - ((v - min) / span) * (height - pad)]);

  const lastSolid = partial ? n - 2 : n - 1;
  const solid = points.slice(0, lastSolid + 1);
  const tail = partial ? points.slice(n - 2) : [];
  const areaOf = (pts: readonly Pt[]) => `${toPath(pts)} L${pts[pts.length - 1][0]} ${height} L${pts[0][0]} ${height} Z`;
  const [lastX, lastY] = points[n - 1];

  return (
    <div style={{ position: "relative", height }}>
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Biểu đồ xu hướng nhỏ, ${n} mốc, mới nhất ${fmt(data[n - 1])}${partial ? " (đang cập nhật)" : ""}`}
        style={{ display: "block", overflow: "visible" }}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={PRIMARY} stopOpacity=".35" />
            <stop offset="1" stopColor={PRIMARY} stopOpacity="0" />
          </linearGradient>
        </defs>
        {solid.length >= 2 && <path d={areaOf(solid)} fill={`url(#${gradId})`} />}
        {tail.length === 2 && <path d={areaOf(tail)} fill={`url(#${gradId})`} opacity=".4" />}
        {solid.length >= 2 && (
          <path
            d={toPath(solid)}
            fill="none"
            stroke={PRIMARY}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {tail.length === 2 && (
          <path
            d={toPath(tail)}
            fill="none"
            stroke={PRIMARY}
            strokeOpacity=".5"
            strokeWidth="2"
            strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      {partial && <Dot xPct={(lastX / width) * 100} y={lastY} size={7} hollow />}
    </div>
  );
}

/** Cham tron HTML (khong bi meo nhu <circle> trong SVG preserveAspectRatio="none"). */
function Dot({ xPct, y, size, hollow, color = PRIMARY }: { xPct: number; y: number; size: number; hollow?: boolean; color?: string }) {
  return (
    <span
      aria-hidden
      style={{
        position: "absolute",
        left: `${xPct}%`,
        top: y,
        width: size,
        height: size,
        transform: "translate(-50%, -50%)",
        borderRadius: 999,
        boxSizing: "border-box",
        background: hollow ? "#fff" : color,
        border: hollow ? `2px solid ${color}` : "2.5px solid #fff",
        boxShadow: hollow ? undefined : `0 0 0 1px ${color}`,
        pointerEvents: "none",
      }}
    />
  );
}

const axisText: CSSProperties = { fontSize: 10.5, color: MUTED, lineHeight: 1, whiteSpace: "nowrap" };

/** Area chart lớn trong card bento: trục X/Y, tooltip khi rê/chạm, đánh dấu điểm cao nhất. */
export function AreaTrendChart({
  data,
  width = 640,
  height = 190,
  peakLabel,
  highlightFrom: highlightFromProp,
  partialLast = false,
  unit,
}: {
  data: { label: string; value: number }[];
  width?: number;
  height?: number;
  peakLabel?: (point: { label: string; value: number }) => string;
  /** Chỉ số bắt đầu đoạn "gần đây" được tô đậm + glow. Mặc định ~30% cuối (dùng cho trục thời gian, nơi cuối mảng = gần nhất). */
  highlightFrom?: number;
  /** Diem cuoi la ky chua ket thuc (vd. "hom nay", "gio hien tai"): net dut nhat, cham rong, chu "đang cập nhật", khong tinh vao dinh/truc Y. */
  partialLast?: boolean;
  /** Don vi hien trong tooltip, vd. "suất". */
  unit?: string;
}) {
  const fillId = useId();
  const glowId = useId();
  const [hover, setHover] = useState<number | null>(null);

  const n = data.length;
  if (n === 0 || data.every((d) => d.value === 0)) {
    return <p style={{ fontSize: 13, color: MUTED, padding: "32px 0", textAlign: "center", margin: 0 }}>{EMPTY_TEXT}</p>;
  }
  if (n === 1) {
    return (
      <p style={{ fontSize: 13, color: MUTED, padding: "32px 0", textAlign: "center", margin: 0 }}>
        Mới có 1 mốc: {data[0].label} · <strong className="mono">{fmt(data[0].value)}</strong>
        {unit ? ` ${unit}` : ""}. Chưa đủ để vẽ xu hướng.
      </p>
    );
  }

  const values = data.map((d) => d.value);
  const partial = partialLast && n >= 2;
  const yMax = niceCeil(scaleMax(values, partial));
  const padTop = 10; // vach luoi yMax nam o y = padTop
  const base = height - 1;
  const plotH = base - padTop;
  const stepX = width / (n - 1);
  const xPct = (i: number) => (i / (n - 1)) * 100;

  const points: Pt[] = data.map((d, i) => [i * stepX, base - (d.value / yMax) * plotH]);
  const lastSolid = partial ? n - 2 : n - 1;

  // Diem cao nhat -- bo qua diem dang cap nhat.
  let peakIdx = 0;
  for (let i = 1; i <= lastSolid; i++) if (data[i].value > data[peakIdx].value) peakIdx = i;
  const hasPeak = data[peakIdx].value > 0;
  const [, peakY] = points[peakIdx];
  const peakEnd = xPct(peakIdx) > 60;

  // To diem gan day (~30% cuoi) de nhan manh xu huong gan nhat.
  const hlFrom = Math.max(0, Math.min(highlightFromProp ?? Math.floor(n * 0.7), lastSolid));
  const basePts = points.slice(0, hlFrom + 1);
  const hlPts = points.slice(hlFrom, lastSolid + 1);
  const solidPts = points.slice(0, lastSolid + 1);
  const tailPts = partial ? points.slice(n - 2) : [];
  const areaOf = (pts: readonly Pt[]) => `${toPath(pts)} L${pts[pts.length - 1][0]} ${base} L${pts[0][0]} ${base} Z`;

  const midIdx = Math.round((n - 1) / 2);
  const xTicks = n >= 3 ? [0, midIdx, n - 1] : [0, n - 1];

  const hi = hover !== null && hover < n ? hover : null;
  const idxAt = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const f = r.width > 0 ? (e.clientX - r.left) / r.width : 0;
    return Math.max(0, Math.min(n - 1, Math.round(f * (n - 1))));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const d = e.key === "ArrowLeft" ? -1 : 1;
      setHover((h) => Math.max(0, Math.min(n - 1, (h ?? (d > 0 ? -1 : n)) + d)));
    } else if (e.key === "Escape") setHover(null);
  };

  const [lastX, lastY] = points[n - 1];
  const summary =
    `Biểu đồ xu hướng ${n} mốc từ ${data[0].label} đến ${data[n - 1].label}` +
    (hasPeak ? `, cao nhất ${fmt(data[peakIdx].value)} lúc ${data[peakIdx].label}` : "") +
    (partial ? `, mốc cuối đang cập nhật` : "");

  return (
    <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 6 }}>
      {/* Truc Y: chi ghi gia tri vach tren cung va 0 */}
      <div aria-hidden style={{ position: "relative", height, minWidth: 18 }}>
        <span className="mono" style={{ ...axisText, position: "absolute", right: 0, top: padTop, transform: "translateY(-50%)" }}>
          {fmt(yMax)}
        </span>
        <span className="mono" style={{ ...axisText, position: "absolute", right: 0, top: base, transform: "translateY(-50%)" }}>
          0
        </span>
      </div>

      <div style={{ position: "relative", height }}>
        <svg
          width="100%"
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          aria-hidden
          style={{ display: "block", overflow: "visible" }}
        >
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={PRIMARY} stopOpacity=".28" />
              <stop offset="1" stopColor={PRIMARY} stopOpacity="0" />
            </linearGradient>
            <filter id={glowId} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="6" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <line x1="0" x2={width} y1={padTop} y2={padTop} stroke="#dfe7f2" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
          <line x1="0" x2={width} y1={base} y2={base} stroke="#dfe7f2" vectorEffect="non-scaling-stroke" />
          {solidPts.length >= 2 && <path d={areaOf(solidPts)} fill={`url(#${fillId})`} />}
          {tailPts.length === 2 && <path d={areaOf(tailPts)} fill={`url(#${fillId})`} opacity=".4" />}
          {basePts.length >= 2 && (
            <path
              d={toPath(basePts)}
              fill="none"
              stroke="#bcd9f5"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {hlPts.length >= 2 && (
            <path
              d={toPath(hlPts)}
              fill="none"
              stroke={PRIMARY}
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              filter={`url(#${glowId})`}
            />
          )}
          {tailPts.length === 2 && (
            <path
              d={toPath(tailPts)}
              fill="none"
              stroke={PRIMARY}
              strokeOpacity=".5"
              strokeWidth="2.5"
              strokeDasharray="5 5"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>

        {hasPeak && <Dot xPct={xPct(peakIdx)} y={peakY} size={11} color={PRIMARY_DARK} />}
        {hasPeak && peakLabel && hi === null && (
          <span
            className="peak-tag"
            style={{
              position: "absolute",
              top: Math.max(0, peakY - 22),
              ...(peakEnd ? { right: `calc(${100 - xPct(peakIdx)}% + 8px)` } : { left: `calc(${xPct(peakIdx)}% + 8px)` }),
              fontSize: 10.5,
              fontWeight: 800,
              color: "var(--color-primary)",
              whiteSpace: "nowrap",
              background: "rgba(255,255,255,.85)",
              borderRadius: 4,
              padding: "1px 4px",
              pointerEvents: "none",
            }}
          >
            {peakLabel(data[peakIdx])}
          </span>
        )}

        {partial && (
          <>
            <Dot xPct={(lastX / width) * 100} y={lastY} size={9} hollow />
            <span
              style={{
                ...axisText,
                position: "absolute",
                right: 0,
                top: lastY > height / 2 ? lastY - 20 : lastY + 9,
                fontSize: 10,
                pointerEvents: "none",
              }}
            >
              đang cập nhật
            </span>
          </>
        )}

        {hi !== null && (
          <>
            <span
              aria-hidden
              style={{
                position: "absolute",
                left: `${xPct(hi)}%`,
                top: 0,
                bottom: 0,
                width: 1,
                background: "rgba(13,71,161,.25)",
                pointerEvents: "none",
              }}
            />
            <Dot xPct={xPct(hi)} y={points[hi][1]} size={9} hollow={partial && hi === n - 1} color={PRIMARY_DARK} />
            <div
              role="status"
              style={{
                position: "absolute",
                top: 0,
                left: `${xPct(hi)}%`,
                transform: `translateX(${xPct(hi) < 15 ? "6px" : xPct(hi) > 85 ? "calc(-100% - 6px)" : "-50%"})`,
                background: "#fff",
                border: "1px solid #dfe7f2",
                borderRadius: 8,
                boxShadow: "0 4px 14px rgba(13,71,161,.12)",
                padding: "5px 8px",
                whiteSpace: "nowrap",
                pointerEvents: "none",
                zIndex: 2,
              }}
            >
              <div style={{ fontSize: 10.5, color: MUTED }}>
                {data[hi].label}
                {partial && hi === n - 1 ? " · đang cập nhật" : ""}
              </div>
              <div className="mono" style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)" }}>
                {fmt(data[hi].value)}
                {unit ? <span style={{ fontWeight: 500, color: MUTED }}> {unit}</span> : null}
              </div>
            </div>
          </>
        )}

        {/* Lop bat su kien: re chuot / cham / phim mui ten de doc gia tri tung moc */}
        <div
          role="img"
          aria-label={`${summary}. Dùng phím mũi tên trái/phải để xem từng mốc.`}
          tabIndex={0}
          onPointerMove={(e) => setHover(idxAt(e))}
          onPointerDown={(e) => setHover(idxAt(e))}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setHover(null);
          }}
          onKeyDown={onKey}
          onBlur={() => setHover(null)}
          style={{ position: "absolute", inset: 0, cursor: "crosshair", touchAction: "pan-y", outlineOffset: 2, zIndex: 1 }}
        />
      </div>

      {/* Truc X: moc dau / giua / cuoi */}
      <div />
      <div aria-hidden style={{ position: "relative", height: 18, marginTop: 4 }}>
        {xTicks.map((i, k) => (
          <span
            key={i}
            className="mono"
            style={{
              ...axisText,
              position: "absolute",
              top: 2,
              ...(k === 0 ? { left: 0 } : i === n - 1 ? { right: 0 } : { left: `${xPct(i)}%`, transform: "translateX(-50%)" }),
            }}
          >
            {data[i].label}
          </span>
        ))}
      </div>
    </div>
  );
}

/*
 * Bang mau phan loai: cac hue phan biet ro (da chay validator dataviz: dat
 * nguong CVD/normal-vision cho cac cap ke nhau), mo dau bang xanh thuong hieu.
 * Thu tu co dinh, KHONG lap vong -- phan du gom vao "Khác" mau xam.
 */
const DONUT_COLORS = ["#1565c0", "#f47230", "#00a888", "#e3a008", "#6a4ce2", "#ee7fac", "#008a17", "#ec4647"];
const OTHER_COLOR = "#b0bec5";
const RING_GAP = 2.5; // khoang trang giua cac lat (don vi viewBox ~ px)

/** Donut chart + legend, dung chung cho cac the "phan bo theo X". */
export function DonutChart({
  segments,
  centerValue,
  centerCaption,
  maxSegments = 6,
}: {
  segments: { label: string; value: number }[];
  centerValue: string;
  centerCaption: string;
  /** So lat toi da. Vuot qua: giu (maxSegments-1) lat lon nhat + 1 lat "Khác (N)". Toi da 9 (8 mau + xam). */
  maxSegments?: number;
}) {
  const cap = Math.max(2, Math.min(Math.floor(maxSegments) || 6, DONUT_COLORS.length + 1));
  const sorted = segments
    .map((s, i) => ({ ...s, i }))
    .sort((a, b) => b.value - a.value || a.i - b.i);

  type Item = { label: string; value: number; color: string; title: string };
  let items: Item[];
  if (sorted.length > cap) {
    const top = sorted.slice(0, cap - 1);
    const rest = sorted.slice(cap - 1);
    items = top.map((s, k) => ({ label: s.label, value: s.value, color: DONUT_COLORS[k], title: s.label }));
    items.push({
      label: `Khác (${rest.length})`,
      value: rest.reduce((sum, s) => sum + s.value, 0),
      color: OTHER_COLOR,
      title: rest.map((s) => `${s.label}: ${fmt(s.value)}`).join("\n"),
    });
  } else {
    items = sorted.map((s, k) => ({ label: s.label, value: s.value, color: DONUT_COLORS[k], title: s.label }));
  }

  const total = items.reduce((sum, s) => sum + s.value, 0);
  const r = 50;
  const circumference = 2 * Math.PI * r;
  const nonZero = items.filter((s) => s.value > 0).length;
  const gap = nonZero > 1 ? RING_GAP : 0;

  // Co chu giua vong tu thu nho theo do dai (vong trong ~84px).
  const valueSize = Math.min(24, Math.floor(64 / (Math.max(centerValue.length, 1) * 0.62)));
  const captionSize = Math.min(10.5, 78 / (Math.max(centerCaption.length, 1) * 0.55));

  let offset = 0;
  return (
    <div className="ring-wrap">
      <svg width="128" height="128" viewBox="0 0 128 128" role="img" aria-label={`Biểu đồ phân bổ, tổng ${centerValue}`} style={{ flex: "none" }}>
        <circle cx="64" cy="64" r={r} fill="none" stroke="#eef3fb" strokeWidth="16" />
        {total > 0 &&
          items.map((s, k) => {
            const len = (s.value / total) * circumference;
            const start = offset;
            offset += len;
            if (len <= 0) return null;
            // Lat qua nho van hien toi thieu 1 don vi de khong "bien mat".
            const visible = Math.max(len - gap, Math.min(len, 1));
            return (
              <circle
                key={k}
                cx="64"
                cy="64"
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth="16"
                strokeLinecap="butt"
                strokeDasharray={`${visible} ${circumference - visible}`}
                strokeDashoffset={-(start + (len - visible) / 2)}
                transform="rotate(-90 64 64)"
              >
                <title>{`${s.label}: ${fmt(s.value)} (${Math.round((s.value / total) * 100)}%)`}</title>
              </circle>
            );
          })}
        <text x="64" y="61" textAnchor="middle" className="ring-total mono" style={{ fontSize: valueSize }}>
          {centerValue}
        </text>
        <text x="64" y="77" textAnchor="middle" className="ring-caption" style={{ fontSize: captionSize }}>
          {centerCaption}
        </text>
      </svg>
      <div className="ring-legend" style={{ minWidth: 0 }}>
        {items.map((s, k) => (
          <div className="ring-row" key={k} title={s.title}>
            <span className="ring-left" style={{ minWidth: 0, flex: 1 }}>
              <span className="ring-dot" style={{ background: s.color }} />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{s.label}</span>
            </span>
            <span style={{ display: "flex", alignItems: "baseline", gap: 6, flex: "none" }}>
              <strong className="mono" style={{ textAlign: "right" }}>
                {fmt(s.value)}
              </strong>
              {total > 0 && (
                <span className="mono" style={{ fontSize: 11, color: MUTED, minWidth: 30, textAlign: "right" }}>
                  {Math.round((s.value / total) * 100)}%
                </span>
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
