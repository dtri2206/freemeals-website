"use client";

import { useEffect, useMemo, useState } from "react";
import { HALFTONE } from "@/lib/halftoneGrid";
import { normalizeProvince } from "@/lib/provinces";

export type MapProvince = { province: string; locations: number; portions: number };

const n = (v: number) => Number(v).toLocaleString("vi-VN");

// Dat lien = cham xanh mo; noi co quan = cham hoa phach (nhu den quan luc toi).
const LAND = "rgba(150, 178, 228, 0.3)";
const LIGHT: [number, number, number] = [255, 200, 92]; // #ffc85c
const DIM: [number, number, number] = [120, 140, 180];
function amber(t: number) {
  const c = DIM.map((v, i) => Math.round(v + (LIGHT[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

const ISLAND_LABELS = [
  { id: "hoangsa", text: "Quần đảo Hoàng Sa", dy: -6 },
  { id: "truongsa", text: "Quần đảo Trường Sa", dy: -6 },
];

type Hot = { idx: number; key: string; name: string; locations: number; portions: number; cx: number; cy: number; w: number; tx: number };
type Dot = { x: number; y: number; r: number; fill: string; lit: boolean; owner: number; delay: number; tw: number };

/**
 * Ban do cham (halftone) tren tam xanh dem. Moi tinh co quan:
 *  - vien tinh sang len (biet la "da co mat"),
 *  - ben trong lap day tu tam ra theo so suat: it suat thi gan nhu rong
 *    (vd. Nghe An 3 suat), nhieu suat thi day kin,
 *  - quanh tinh nhieu suat anh sang loang nhe ra.
 * Ten tinh + so suat hien lan luot tung tinh; re chuot/cham vao tinh de xem.
 * Chi so lieu tong hop theo tinh (khong tien, khong ten diem ban).
 */
export default function PresenceMap({ provinces }: { provinces: MapProvince[] }) {
  const { dots, hots, box, islandPos } = useMemo(() => build(provinces), [provinces]);
  const [active, setActive] = useState(0);
  const [pinned, setPinned] = useState(false);

  useEffect(() => {
    if (pinned || hots.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => setActive((a) => (a + 1) % hots.length), 3600);
    return () => window.clearInterval(t);
  }, [pinned, hots.length]);

  const cur = hots[active];
  const at = (x: number, y: number) => ({
    left: `${((x - box.x) / box.w) * 100}%`,
    top: `${((y - box.y) / box.h) * 100}%`,
  });

  return (
    <div className="pm" style={{ aspectRatio: `${box.w} / ${box.h}`, "--ar": box.w / box.h } as React.CSSProperties}>
      <svg
        viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
        className="pm-svg"
        role="img"
        aria-label={`Bản đồ Việt Nam gồm quần đảo Hoàng Sa và Trường Sa. Nơi đã có quán: ${hots
          .map((h) => `${h.name} ${n(h.portions)} suất, ${n(h.locations)} điểm bán`)
          .join("; ")}.`}
      >
        {dots.map((d, k) => (
          <circle
            key={k}
            cx={d.x}
            cy={d.y}
            r={d.r}
            fill={d.fill}
            className={d.lit ? `is-lit${d.tw ? " tw" : ""}${d.owner === cur?.idx ? " is-on" : ""}` : undefined}
            style={d.lit ? ({ "--d": `${d.delay}ms`, "--tw": `${d.tw}ms` } as React.CSSProperties) : undefined}
          />
        ))}
        {hots.map((h, i) => (
          <circle
            key={h.key}
            cx={h.cx}
            cy={h.cy}
            r={Math.max(20, h.w)}
            className="pm-hit"
            onMouseEnter={() => {
              setActive(i);
              setPinned(true);
            }}
            onClick={() => {
              setActive(i);
              setPinned(true);
            }}
            aria-hidden="true"
          />
        ))}
      </svg>

      {ISLAND_LABELS.map((l) =>
        islandPos[l.id] ? (
          <span key={l.id} className="pm-island" style={at(islandPos[l.id].x, islandPos[l.id].y + l.dy)}>
            {l.text}
          </span>
        ) : null
      )}

      {cur && (
        <div
          key={cur.key}
          className="pm-tip"
          style={{ "--x": at(cur.tx, cur.cy).left, top: at(cur.tx, cur.cy).top } as React.CSSProperties}
          aria-hidden="true"
        >
          <b>{cur.name}</b>
          <span>
            {n(cur.portions)} suất · {n(cur.locations)} điểm bán
          </span>
        </div>
      )}
    </div>
  );
}

function build(provinces: MapProvince[]) {
  const { dots: flat, names, ids, step } = HALFTONE;
  const half = step / 2;
  const row = step * 0.866;
  const byKey = new Map(provinces.map((p) => [normalizeProvince(p.province), p]));
  const islandIdx = new Set(["hoangsa", "truongsa"].map((id) => ids.indexOf(id)));

  // Gom cham theo tinh + tam, do rong; khoa luoi luc giac de tim cham vien.
  const per = names.map(() => ({ pts: [] as number[], sx: 0, sy: 0, x0: Infinity, x1: -Infinity, keys: new Set<string>() }));
  const gk = (x: number, y: number) => `${Math.round(x / half)},${Math.round(y / row)}`;
  for (let k = 0; k < flat.length; k += 3) {
    const a = per[flat[k + 2]];
    a.pts.push(k);
    a.sx += flat[k];
    a.sy += flat[k + 1];
    a.x0 = Math.min(a.x0, flat[k]);
    a.x1 = Math.max(a.x1, flat[k]);
    a.keys.add(gk(flat[k], flat[k + 1]));
  }

  const hots: Hot[] = [];
  names.forEach((name, idx) => {
    const p = byKey.get(normalizeProvince(name));
    const a = per[idx];
    if (!p || !a.pts.length || islandIdx.has(idx)) return;
    hots.push({
      idx,
      key: ids[idx],
      name: p.province,
      locations: Number(p.locations),
      portions: Number(p.portions),
      cx: a.sx / a.pts.length,
      cy: a.sy / a.pts.length,
      w: (a.x1 - a.x0) / 2,
      tx: 0,
    });
  });
  hots.sort((a, b) => b.portions - a.portions);
  const maxP = hots[0]?.portions || 1;

  // Nhan tinh dat o phia tay, ngay ngoai bien gioi (vung Lao/Campuchia trong),
  // de khong bao gio che dat lien hay 2 quan dao o phia dong.
  for (const h of hots) {
    let mx = h.cx;
    for (let k = 0; k < flat.length; k += 3) {
      if (islandIdx.has(flat[k + 2]) || Math.abs(flat[k + 1] - h.cy) > row * 1.5) continue;
      mx = Math.min(mx, flat[k]);
    }
    h.tx = mx - step * 1.5;
  }

  // Trang thai tung cham cua tinh co quan: vien / da lap day / rong.
  const state = new Map<number, { s: number; edge: boolean; filled: boolean; dist: number; owner: number }>();
  for (const h of hots) {
    const a = per[h.idx];
    const s = Math.sqrt(h.portions / maxP);
    const interior: { k: number; d: number }[] = [];
    for (const k of a.pts) {
      const x = flat[k], y = flat[k + 1];
      const i = Math.round(x / half), r = Math.round(y / row);
      const nb = [`${i - 2},${r}`, `${i + 2},${r}`, `${i - 1},${r - 1}`, `${i + 1},${r - 1}`, `${i - 1},${r + 1}`, `${i + 1},${r + 1}`];
      const d = Math.hypot(x - h.cx, y - h.cy);
      if (nb.some((q) => !a.keys.has(q))) state.set(k, { s, edge: true, filled: false, dist: d, owner: h.idx });
      else interior.push({ k, d });
    }
    interior.sort((p, q) => p.d - q.d);
    const fill = Math.max(1, Math.round(interior.length * Math.min(1, Math.pow(s, 1.15))));
    interior.forEach((it, j) => state.set(it.k, { s, edge: false, filled: j < fill, dist: it.d, owner: h.idx }));
  }

  const dots: Dot[] = [];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const islandAcc: Record<string, { x: number; y: number; c: number }> = {}; // y = cham cao nhat
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  for (let k = 0; k < flat.length; k += 3) {
    const x = flat[k], y = flat[k + 1], pi = flat[k + 2];
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);

    if (islandIdx.has(pi)) {
      const ia = (islandAcc[ids[pi]] ??= { x: 0, y: Infinity, c: 0 });
      ia.x += x; ia.y = Math.min(ia.y, y); ia.c++;
      dots.push({ x, y, r: step * 0.3, fill: "rgba(200, 216, 244, 0.7)", lit: false, owner: -1, delay: 0, tw: 0 });
      continue;
    }

    const st = state.get(k);
    if (st && (st.edge || st.filled)) {
      dots.push({
        x, y,
        r: step * (st.edge ? 0.36 : 0.4 + 0.08 * st.s),
        fill: amber(1),
        lit: true,
        owner: st.owner,
        delay: Math.round(200 + st.dist * 8),
        tw: Math.round(2600 + rand() * 3400),
      });
      continue;
    }

    // Anh sang loang quanh tinh nhieu suat (chi tren dat chua co quan).
    let heat = 0, owner = -1, dist = 0;
    if (!st) {
      for (const h of hots) {
        const s = Math.sqrt(h.portions / maxP);
        const R = 6 + 52 * s * s;
        const d = Math.hypot(x - h.cx, y - h.cy);
        if (d >= R) continue;
        const v = Math.pow(1 - d / R, 1.6) * 0.55 * s;
        if (v > heat) { heat = v; owner = h.idx; dist = d; }
      }
    }
    if (heat > 0.04) {
      dots.push({ x, y, r: step * (0.26 + 0.1 * heat), fill: amber(0.25 + heat), lit: true, owner, delay: Math.round(400 + dist * 8), tw: 0 });
    } else {
      dots.push({ x, y, r: step * 0.26, fill: LAND, lit: false, owner: -1, delay: 0, tw: 0 });
    }
  }

  const islandPos: Record<string, { x: number; y: number }> = {};
  for (const [id, a] of Object.entries(islandAcc)) islandPos[id] = { x: a.x / a.c, y: a.y };

  const pad = step;
  const box = { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
  return { dots, hots, box, islandPos };
}
