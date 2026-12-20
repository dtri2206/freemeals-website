"use client";

import { useEffect, useMemo, useState } from "react";
import { HALFTONE } from "@/lib/halftoneGrid";
import { normalizeProvince } from "@/lib/provinces";

export type ReportProvince = { province: string; locations: number; portions: number };

const n = (v: number) => Number(v).toLocaleString("vi-VN");

// Mau cham: dat lien chua co diem ban = xanh nhat; co suat = vang soi mi.
const LAND: [number, number, number] = [96, 132, 199]; // #6084c7
const HOT: [number, number, number] = [244, 186, 0]; // #f4ba00
function mix(t: number) {
  const c = LAND.map((v, i) => Math.round(v + (HOT[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

const ISLAND_LABELS = [
  { id: "hoangsa", text: "Quần đảo Hoàng Sa", dy: -16 },
  { id: "truongsa", text: "Quần đảo Trường Sa", dy: -18 },
];

type Hot = { idx: number; key: string; name: string; locations: number; portions: number; cx: number; cy: number; w: number };

/**
 * Ban do "in lua" (halftone): Viet Nam ve bang ~1.800 cham. Tinh co suat thi
 * cham chuyen vang va to ra; quanh tinh do cham vang loang ra theo so suat
 * (cang nhieu suat loang cang rong), giong mot vet muc in. Ben canh la danh
 * sach tinh; bam/re chuot vao tinh nao thi ban do va o so lieu goc tren phai
 * cung doi theo. Khong bam gi thi tu chuyen lan luot tung tinh.
 * Chi nhan so lieu tong hop theo tinh (khong tien, khong ten diem ban).
 */
export default function PublicReport({ provinces }: { provinces: ReportProvince[] }) {
  const { dots, hots, box, islandPos } = useMemo(() => build(provinces), [provinces]);
  const [active, setActive] = useState(0);
  const [pinned, setPinned] = useState(false);

  // Tu chuyen tinh moi 3,2 giay cho toi khi nguoi xem tu chon (bo qua neu
  // may dat "giam chuyen dong").
  useEffect(() => {
    if (pinned || hots.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => setActive((a) => (a + 1) % hots.length), 3200);
    return () => window.clearInterval(t);
  }, [pinned, hots.length]);

  const choose = (i: number) => {
    setActive(i);
    setPinned(true);
  };

  const cur = hots[active];
  const maxP = hots[0]?.portions || 1;
  const pct = (x: number, y: number) => ({
    left: `${((x - box.x) / box.w) * 100}%`,
    top: `${((y - box.y) / box.h) * 100}%`,
  });

  return (
    <>
      <section className="lp-map" aria-labelledby="lp-map-title">
        <h2 id="lp-map-title" className="lp-map-title">
          Có mặt ở {hots.length} tỉnh thành
        </h2>

        <div
          className="lp-map-box"
          style={{ aspectRatio: `${box.w} / ${box.h}`, "--ar": box.w / box.h } as React.CSSProperties}
        >
          <svg
            viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
            className="lp-dots"
            role="img"
            aria-label={`Bản đồ Việt Nam, gồm quần đảo Hoàng Sa và Trường Sa; các tỉnh có điểm bán: ${hots
              .map((h) => h.name)
              .join(", ")}.`}
          >
            {dots.map((d, k) => (
              <circle
                key={k}
                cx={d.x}
                cy={d.y}
                r={d.r}
                fill={d.fill}
                className={d.heat > 0 ? (d.owner === cur?.idx ? "is-hot is-on" : "is-hot") : undefined}
                style={d.heat > 0 ? ({ "--d": `${d.delay}ms` } as React.CSSProperties) : undefined}
              />
            ))}
            {/* vung bam tren ban do (vo hinh), danh sach ben canh moi la nut chinh */}
            {hots.map((h, i) => (
              <circle
                key={h.key}
                cx={h.cx}
                cy={h.cy}
                r={Math.max(18, h.w)}
                className="lp-hit"
                onMouseEnter={() => choose(i)}
                onClick={() => choose(i)}
                aria-hidden="true"
              />
            ))}
          </svg>

          {ISLAND_LABELS.map((l) =>
            islandPos[l.id] ? (
              <span key={l.id} className="lp-island" style={pct(islandPos[l.id].x, islandPos[l.id].y + l.dy)}>
                {l.text}
              </span>
            ) : null
          )}

          {cur && (
            <div className="lp-readout" aria-live="polite" key={cur.key}>
              <span className="lp-readout-num">{n(cur.portions)}</span>
              <span className="lp-readout-name">suất ở {cur.name}</span>
              <span className="lp-readout-sub">{n(cur.locations)} điểm bán</span>
            </div>
          )}
        </div>
      </section>

      <section className="lp-list" aria-labelledby="lp-list-title">
        <h2 id="lp-list-title" className="lp-list-title">
          Suất mì theo tỉnh thành
        </h2>
        <ul>
          {hots.map((h, i) => {
            const bar = Math.max(1, Math.round((h.portions / maxP) * 20));
            return (
              <li key={h.key}>
                <button
                  type="button"
                  className={i === active ? "lp-row is-on" : "lp-row"}
                  aria-pressed={i === active}
                  onMouseEnter={() => choose(i)}
                  onFocus={() => choose(i)}
                  onClick={() => choose(i)}
                >
                  <span className="lp-row-name">{h.name}</span>
                  <span className="lp-row-num">{n(h.portions)}</span>
                  <span className="lp-row-bar" aria-hidden="true">
                    {Array.from({ length: bar }, (_, k) => (
                      <i key={k} />
                    ))}
                  </span>
                  <span className="lp-row-sub">{n(h.locations)} điểm bán</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

function build(provinces: ReportProvince[]) {
  const { dots: flat, names, ids, step } = HALFTONE;
  const byKey = new Map(provinces.map((p) => [normalizeProvince(p.province), p]));

  // Tam (trung binh cac cham) va do rong cua tung tinh.
  const acc = names.map(() => ({ sx: 0, sy: 0, c: 0, x0: Infinity, x1: -Infinity }));
  for (let k = 0; k < flat.length; k += 3) {
    const a = acc[flat[k + 2]];
    a.sx += flat[k];
    a.sy += flat[k + 1];
    a.c++;
    a.x0 = Math.min(a.x0, flat[k]);
    a.x1 = Math.max(a.x1, flat[k]);
  }

  const hots: Hot[] = [];
  names.forEach((name, idx) => {
    const p = byKey.get(normalizeProvince(name));
    if (!p || !acc[idx].c) return;
    hots.push({
      idx,
      key: ids[idx],
      name: p.province,
      locations: Number(p.locations),
      portions: Number(p.portions),
      cx: acc[idx].sx / acc[idx].c,
      cy: acc[idx].sy / acc[idx].c,
      w: (acc[idx].x1 - acc[idx].x0) / 2,
    });
  });
  hots.sort((a, b) => b.portions - a.portions);
  const maxP = hots[0]?.portions || 1;
  const hotByIdx = new Map(hots.map((h) => [h.idx, h]));

  const islandIdx = new Set(["hoangsa", "truongsa"].map((id) => ids.indexOf(id)));
  const dots: { x: number; y: number; r: number; fill: string; heat: number; owner: number; delay: number }[] = [];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const islandAcc: Record<string, { x: number; y: number; c: number }> = {};

  for (let k = 0; k < flat.length; k += 3) {
    const x = flat[k], y = flat[k + 1], pi = flat[k + 2];
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);

    if (islandIdx.has(pi)) {
      const id = ids[pi];
      const ia = (islandAcc[id] ??= { x: 0, y: 0, c: 0 });
      ia.x += x; ia.y += y; ia.c++;
      dots.push({ x, y, r: step * 0.34, fill: "#a9bde6", heat: 0, owner: pi, delay: 0 });
      continue;
    }

    // Do "nong": tinh co suat thi day; quanh do loang ra theo can bac 2 so suat.
    let heat = 0, owner = pi, dist = 0;
    const own = hotByIdx.get(pi);
    if (own) {
      heat = 0.55 + 0.45 * Math.sqrt(own.portions / maxP);
      dist = Math.hypot(x - own.cx, y - own.cy);
    }
    for (const h of hots) {
      if (h.idx === pi) continue;
      const s = Math.sqrt(h.portions / maxP);
      const R = 12 + 62 * s;
      const d = Math.hypot(x - h.cx, y - h.cy);
      if (d >= R) continue;
      const v = Math.pow(1 - d / R, 1.4) * (0.25 + 0.5 * s);
      if (v > heat) {
        heat = v;
        owner = h.idx;
        dist = d;
      }
    }
    dots.push({
      x,
      y,
      r: step * (0.27 + 0.25 * heat),
      fill: heat > 0 ? mix(Math.min(1, 0.35 + heat)) : mix(0),
      heat,
      owner: heat > 0 ? owner : -1,
      delay: Math.round(250 + dist * 9),
    });
  }

  const islandPos: Record<string, { x: number; y: number }> = {};
  for (const [id, a] of Object.entries(islandAcc)) islandPos[id] = { x: a.x / a.c, y: a.y / a.c };

  const pad = step;
  const box = { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
  return { dots, hots, box, islandPos };
}
