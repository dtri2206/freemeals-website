"use client";

import { useEffect, useRef, useState } from "react";
import vnMapRaw from "@svg-maps/vietnam";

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
  anomalyFlag: boolean;
};

function normalizeName(raw: string): string {
  return raw
    .replace(/đ/gi, "d")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function mixColor(a: [number, number, number], b: [number, number, number], t: number) {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

const PRIMARY_LIGHT: [number, number, number] = [227, 242, 253]; // #e3f2fd
const PRIMARY_DARK: [number, number, number] = [13, 71, 161]; // #0d47a1
const NEUTRAL = "#eef1f3";

type Pin = {
  id: string;
  name: string;
  portions: number;
  anomalyFlag: boolean;
  xPct: number;
  yPct: number;
};

export default function VietnamMap({
  data,
  selectedProvince,
  onSelectProvince,
}: {
  data: ProvinceDatum[];
  selectedProvince: string | null;
  onSelectProvince: (province: string) => void;
}) {
  const byNormalizedName = new Map<string, ProvinceDatum>();
  for (const d of data) byNormalizedName.set(normalizeName(d.province), d);

  const maxPortions = Math.max(1, ...data.map((d) => d.portions));

  const [vbX, vbY, vbW, vbH] = vnMap.viewBox.split(/\s+/).map(Number);
  const pathRefs = useRef(new Map<string, SVGPathElement>());
  const [pins, setPins] = useState<Pin[]>([]);

  useEffect(() => {
    const next: Pin[] = [];
    for (const loc of vnMap.locations) {
      const matched = byNormalizedName.get(normalizeName(loc.name));
      if (!matched || matched.portions <= 0) continue;
      const el = pathRefs.current.get(loc.id);
      if (!el) continue;
      const box = el.getBBox();
      next.push({
        id: loc.id,
        name: matched.province,
        portions: matched.portions,
        anomalyFlag: matched.anomalyFlag,
        xPct: ((box.x + box.width / 2 - vbX) / vbW) * 100,
        yPct: ((box.y + box.height / 2 - vbY) / vbH) * 100,
      });
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- can only read real layout (getBBox) after render
    setPins(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  return (
    <div className="relative">
      <svg
        viewBox={vnMap.viewBox}
        role="img"
        aria-label="Bản đồ Việt Nam theo tỉnh/thành"
        className="w-full h-auto"
      >
        {vnMap.locations.map((loc) => {
          const matched = byNormalizedName.get(normalizeName(loc.name));
          const isSelected = matched && matched.province === selectedProvince;
          const intensity = matched ? matched.portions / maxPortions : 0;
          const fill = matched ? mixColor(PRIMARY_LIGHT, PRIMARY_DARK, intensity) : NEUTRAL;

          return (
            <path
              key={loc.id}
              ref={(el) => {
                if (el) pathRefs.current.set(loc.id, el);
              }}
              d={loc.path}
              fill={fill}
              stroke={isSelected ? "#ef6c00" : "#ffffff"}
              strokeWidth={isSelected ? 2 : 0.6}
              className={matched ? "cursor-pointer" : undefined}
              onClick={() => matched && onSelectProvince(matched.province)}
            >
              <title>
                {loc.name}
                {matched ? ` · ${matched.portions} suất${matched.anomalyFlag ? " · bất thường" : ""}` : " · chưa có dữ liệu"}
              </title>
            </path>
          );
        })}
      </svg>

      {pins.map((p) => (
        <button
          key={p.id}
          onClick={() => onSelectProvince(p.name)}
          className="absolute flex flex-col items-start"
          style={{ left: `${p.xPct}%`, top: `${p.yPct}%`, transform: "translate(-6px, -6px)" }}
        >
          <span
            className="block w-3 h-3 rounded-full border-2 border-white shadow-[0_1px_4px_rgba(13,71,161,0.5)]"
            style={{ background: p.anomalyFlag ? "var(--color-warn)" : "var(--color-primary-dark)" }}
          />
          <span className="mt-1 whitespace-nowrap rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-[var(--color-primary-dark)] shadow-[0_2px_8px_rgba(13,71,161,0.25)]">
            {p.name} · {p.portions.toLocaleString("vi-VN")}
          </span>
        </button>
      ))}
    </div>
  );
}
