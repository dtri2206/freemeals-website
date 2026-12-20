"use client";

import { useEffect, useRef, useState } from "react";
import vnMapRaw from "@svg-maps/vietnam";
import { normalizeProvince } from "@/lib/provinces";

// @svg-maps/vietnam ships a .d.ts that imports an unpublished "svg-maps__common"
// type package, so its default export resolves to `any` — re-type it locally
// against the real JSON shape (viewBox + locations[{id,name,path}]) instead.
type SvgMapData = {
  viewBox: string;
  locations: { id: string; name: string; path: string }[];
};
const vnMap = vnMapRaw as unknown as SvgMapData;

export type ProvinceDatum = {
  province: string;
  portions: number;
  anomalyFlag?: boolean;
  /** So diem ban (ban cong khai hien "N điểm" thay vi so suat tren nhan). */
  locations?: number;
};

// 2 quan dao co san trong du lieu ban do nhung chi la vai cham nho -- ve rieng
// cho ro (mau dam hon, vien day hon) va gan nhan ten. Toa do nhan theo don vi
// viewBox 812x873 (Hoang Sa ~ x529-619 y374-445, Truong Sa ~ x381-812 y645-871).
const ISLANDS: Record<string, { label: string; x: number; y: number }> = {
  hoangsa: { label: "Quần đảo Hoàng Sa", x: 574, y: 362 },
  truongsa: { label: "Quần đảo Trường Sa", x: 690, y: 712 },
};

function mix(a: [number, number, number], b: [number, number, number], t: number) {
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

const THEMES = {
  light: {
    fill: (t: number) => mix([227, 242, 253], [13, 71, 161], t), // #e3f2fd -> #0d47a1
    neutral: "#e6ebf0",
    stroke: "#ffffff",
    island: "#78909c",
    islandText: "#546e7a",
    halo: "#ffffff",
    selected: "#ef6c00",
  },
  // Nen navy cua trang dang nhap (cung tong sidebar): tinh co diem ban to xanh
  // sang dan theo so suat, con lai mo nhat.
  paper: {
    fill: (t: number) => mix([86, 156, 232], [214, 236, 255], t),
    neutral: "rgba(255, 255, 255, 0.08)",
    stroke: "rgba(255, 255, 255, 0.18)",
    island: "rgba(255, 255, 255, 0.75)",
    islandText: "rgba(255, 255, 255, 0.72)",
    halo: "#0c3373",
    selected: "#ffffff",
  },
} as const;

type Pin = { id: string; datum: ProvinceDatum; xPct: number; yPct: number };

export default function VietnamMap({
  data,
  selectedProvince = null,
  onSelectProvince,
  variant = "light",
  pinLabel,
}: {
  data: ProvinceDatum[];
  selectedProvince?: string | null;
  /** Bo trong = ban do chi de xem. null = bo chon (ve so lieu tong). */
  onSelectProvince?: (province: string | null) => void;
  variant?: "light" | "paper";
  pinLabel?: (d: ProvinceDatum) => string;
}) {
  const theme = THEMES[variant];
  const byName = new Map<string, ProvinceDatum>();
  for (const d of data) byName.set(normalizeProvince(d.province), d);
  const maxPortions = Math.max(1, ...data.map((d) => d.portions));
  const label = pinLabel ?? ((d: ProvinceDatum) => `${d.province} · ${d.portions.toLocaleString("vi-VN")}`);
  const interactive = !!onSelectProvince;

  const [vbX, vbY, vbW, vbH] = vnMap.viewBox.split(/\s+/).map(Number);
  const pathRefs = useRef(new Map<string, SVGPathElement>());
  const [pins, setPins] = useState<Pin[]>([]);

  useEffect(() => {
    const next: Pin[] = [];
    for (const loc of vnMap.locations) {
      const matched = byName.get(normalizeProvince(loc.name));
      if (!matched || (matched.portions <= 0 && !matched.locations)) continue;
      const el = pathRefs.current.get(loc.id);
      if (!el) continue;
      const box = el.getBBox();
      next.push({
        id: loc.id,
        datum: matched,
        xPct: ((box.x + box.width / 2 - vbX) / vbW) * 100,
        yPct: ((box.y + box.height / 2 - vbY) / vbH) * 100,
      });
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- can only read real layout (getBBox) after render
    setPins(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  return (
    <div
      className={`vn-map vn-map-${variant}`}
      onClick={
        interactive
          ? (e) => {
              // Bam vao bat ky cho nao khong phai tinh co so lieu -> bo chon tinh.
              if (!(e.target as Element).closest("[data-prov]")) onSelectProvince!(null);
            }
          : undefined
      }
    >
      <svg viewBox={vnMap.viewBox} role="img" aria-label="Bản đồ Việt Nam theo tỉnh/thành, gồm quần đảo Hoàng Sa và Trường Sa" className="w-full h-auto">
        {vnMap.locations.map((loc) => {
          const island = ISLANDS[loc.id];
          if (island) {
            return (
              <path key={loc.id} d={loc.path} fill={theme.island} stroke={theme.island} strokeWidth={1.6} strokeLinejoin="round">
                <title>{`${island.label} (Việt Nam)`}</title>
              </path>
            );
          }
          const matched = byName.get(normalizeProvince(loc.name));
          const active = !!matched && (matched.portions > 0 || !!matched.locations);
          const isSelected = !!matched && matched.province === selectedProvince;
          return (
            <path
              key={loc.id}
              ref={(el) => {
                if (el) pathRefs.current.set(loc.id, el);
              }}
              d={loc.path}
              fill={active ? theme.fill(matched!.portions / maxPortions) : theme.neutral}
              stroke={isSelected ? theme.selected : theme.stroke}
              strokeWidth={isSelected ? 2 : 0.6}
              className={interactive && active ? "cursor-pointer" : undefined}
              data-prov={interactive && active ? "" : undefined}
              onClick={interactive && active ? () => onSelectProvince!(isSelected ? null : matched!.province) : undefined}
            >
              <title>{matched ? label(matched) : `${loc.name} · chưa có điểm bán`}</title>
            </path>
          );
        })}
        {Object.entries(ISLANDS).map(([id, il]) => (
          <text
            key={id}
            x={il.x}
            y={il.y}
            textAnchor="middle"
            fontSize={17}
            fontStyle="italic"
            fontWeight={600}
            fill={theme.islandText}
            stroke={theme.halo}
            strokeWidth={5}
            strokeLinejoin="round"
            paintOrder="stroke"
            style={{ pointerEvents: "none" }}
          >
            {il.label}
          </text>
        ))}
      </svg>

      {pins.map((p) => {
        const content = (
          <>
            <span className={`vn-pin-dot ${p.datum.anomalyFlag ? "is-flag" : ""}`} />
            <span className="vn-pin-label">{label(p.datum)}</span>
          </>
        );
        const style = { left: `${p.xPct}%`, top: `${p.yPct}%` };
        return interactive ? (
          <button
            key={p.id}
            type="button"
            className="vn-pin"
            style={style}
            data-prov=""
            aria-pressed={p.datum.province === selectedProvince}
            onClick={() => onSelectProvince!(p.datum.province === selectedProvince ? null : p.datum.province)}
          >
            {content}
          </button>
        ) : (
          <span key={p.id} className="vn-pin" style={style}>
            {content}
          </span>
        );
      })}
    </div>
  );
}
