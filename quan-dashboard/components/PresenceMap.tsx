"use client";

import { useMemo, useState } from "react";
import { HALFTONE } from "@/lib/halftoneGrid";
import { normalizeProvince } from "@/lib/provinces";

export type MapProvince = { province: string; locations: number; portions: number };

const n = (v: number) => Number(v).toLocaleString("vi-VN");

// Mot ho mau duy nhat: dat lien xam-xanh nhat, noi co quan xanh duong cua quy.
// Vung "loang" quanh tinh la cung sac xanh, chi nhat dan -> khong bi bet mau.
const LAND: [number, number, number] = [196, 208, 226]; // #c4d0e2
const BLUE: [number, number, number] = [31, 79, 163]; //   #1f4fa3 (mau quy)
const EDGE = "#173f8f"; //   vien tinh co quan: dam hon phan ben trong -> ro ranh gioi
const ACTIVE = "#0f347c"; // tinh dang xem: xanh dam hon
const ISLAND = "#a9b8d0";
function mix(t: number) {
  const c = LAND.map((v, i) => Math.round(v + (BLUE[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

// Hoang Sa: nhan nam duoi dao (phia tren la so lieu tinh); Truong Sa: nhan nam tren dao.
// Ten ngan tren ban do (cho hep tren dien thoai); o so lieu van ghi ten day du.
const SHORT: Record<string, string> = { [normalizeProvince("Hồ Chí Minh")]: "TP.HCM" };

const ISLAND_LABELS = [
  { id: "hoangsa", text: "Quần đảo Hoàng Sa", below: true },
  { id: "truongsa", text: "Quần đảo Trường Sa", below: false },
];

type Hot = { idx: number; key: string; name: string; locations: number; portions: number; cx: number; cy: number; w: number };
type Kind = "land" | "island" | "lit" | "halo";
type Dot = { x: number; y: number; r: number; fill: string; kind: Kind; owner: number; dist: number };

/**
 * Ban do cham (halftone). Moi tinh co quan:
 *  - vien tinh xanh dam (thay ro ranh gioi), ben trong lap day tu tam ra theo
 *    so suat: it suat thi gan nhu rong (vd. Nghe An 3 suat), nhieu suat day kin,
 *  - mau xanh loang ra vung dat xung quanh, cang nhieu suat loang cang xa
 *    (nhu bong sen lan ra),
 *  - 1 cham trang + ten tinh dat ngay tren ban do, nhap nhay nhe de moi nguoi
 *    re chuot / cham vao.
 * Mac dinh hien TONG so suat; re chuot hoac cham vao tinh thi hien so cua tinh.
 * Chi so lieu tong hop theo tinh (khong tien, khong ten diem ban).
 */
export default function PresenceMap({ provinces, total, locations }: { provinces: MapProvince[]; total: number; locations: number }) {
  const { dots, hots, box, islandPos } = useMemo(() => build(provinces), [provinces]);
  const [active, setActive] = useState(-1); // -1 = dang xem tong

  const cur = active >= 0 ? hots[active] : undefined;
  const toggle = (i: number) => setActive((a) => (a === i ? -1 : i));
  const pct = (x: number, y: number) => ({ x: ((x - box.x) / box.w) * 100, y: ((y - box.y) / box.h) * 100 });
  const at = (x: number, y: number) => {
    const p = pct(x, y);
    return { left: `${p.x}%`, top: `${p.y}%` };
  };
  const mine = cur ? dots.filter((d) => d.owner === cur.idx) : [];

  return (
    <div className="pm-wrap" style={{ "--ar": box.w / box.h } as React.CSSProperties}>
      <div className="pm" style={{ aspectRatio: `${box.w} / ${box.h}` }} onMouseLeave={() => setActive(-1)}>
        <svg
          viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
          className="pm-svg"
          role="img"
          aria-label={`Bản đồ Việt Nam gồm quần đảo Hoàng Sa và Trường Sa. Nơi đã có quán: ${hots
            .map((h) => `${h.name} ${n(h.portions)} suất, ${n(h.locations)} điểm bán`)
            .join("; ")}.`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setActive(-1); // cham vao vung trong -> ve tong
          }}
        >
          <g>
            {dots.map((d, k) => (
              <circle
                key={k}
                cx={d.x}
                cy={d.y}
                r={d.r}
                fill={d.fill}
                className={d.kind === "lit" || d.kind === "halo" ? "is-in" : undefined}
                style={d.kind === "lit" || d.kind === "halo" ? ({ "--d": `${Math.round(240 + d.dist * 9)}ms` } as React.CSSProperties) : undefined}
              />
            ))}
          </g>

          {/* Lop tinh dang xem: cham dam hon + vong song lan ra tu tam. Doi key -> chay lai. */}
          {cur && (
            <g key={cur.key} className="pm-now" aria-hidden="true">
              {mine.map((d, k) =>
                d.kind === "lit" ? (
                  <circle key={k} cx={d.x} cy={d.y} r={d.r} fill={ACTIVE} className="is-now" style={{ "--d": `${Math.round(d.dist * 6)}ms` } as React.CSSProperties} />
                ) : (
                  <circle key={k} cx={d.x} cy={d.y} r={d.r} fill={mix(0.85)} className="is-wave" style={{ "--d": `${Math.round(120 + d.dist * 9)}ms` } as React.CSSProperties} />
                )
              )}
            </g>
          )}

          {hots.map((h, i) => (
            <circle key={h.key} cx={h.cx} cy={h.cy} r={Math.max(22, h.w)} className="pm-hit" onMouseEnter={() => setActive(i)} onClick={() => toggle(i)} aria-hidden="true" />
          ))}
        </svg>

        {ISLAND_LABELS.map((l) =>
          islandPos[l.id] ? (
            <span
              key={l.id}
              className={`pm-island${l.below ? " is-below" : ""}`}
              style={at(islandPos[l.id].x, l.below ? islandPos[l.id].y1 : islandPos[l.id].y0)}
            >
              {l.text}
            </span>
          ) : null
        )}

        {/* Cham danh dau + ten tinh. Ten nam phia bien (dong); tinh o goc tren phai thi sang tay
            de khong de len o so lieu. */}
        {hots.map((h, i) => {
          const p = pct(h.cx, h.cy);
          const west = p.x > 40 && p.y < 42;
          // Man hep chu to hon so voi ban do: neu ten phia dong dung nhan quan dao thi sang tay.
          const westSm =
            west ||
            Object.values(islandPos).some((ip) => {
              const q = pct(ip.x, ip.y0);
              return p.y > q.y - 6 && p.y < q.y + 3 && p.x + 24 > q.x - 22;
            });
          return (
            <button
              key={h.key}
              type="button"
              className={`pm-mark${west ? " is-w" : ""}${westSm ? " is-w-sm" : ""}${i === active ? " is-on" : ""}`}
              style={{ ...at(h.cx, h.cy), "--i": i } as React.CSSProperties}
              aria-pressed={i === active}
              aria-label={`${h.name}: ${n(h.portions)} suất, ${n(h.locations)} điểm bán`}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onClick={() => toggle(i)}
            >
              <span className="pm-mark-dot" aria-hidden="true" />
              <span className="pm-mark-name" aria-hidden="true">
                {SHORT[normalizeProvince(h.name)] ?? h.name}
              </span>
            </button>
          );
        })}

        {/* So lieu: tong ca nuoc, hoac tinh dang xem. Nam o vung bien trong phia dong mien Bac. */}
        <div className="pm-read" aria-live="polite">
          <div key={cur?.key ?? "all"} className="pm-read-now">
            <p className="pm-read-name">{cur ? cur.name : "Tổng cộng"}</p>
            <p className="pm-read-num">
              <span>{n(cur ? cur.portions : total)}</span> suất
            </p>
            <p className="pm-read-meta">{cur ? `${n(cur.locations)} điểm bán` : `${n(locations)} điểm bán`}</p>
          </div>
        </div>
      </div>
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
    });
  });
  hots.sort((a, b) => b.portions - a.portions);
  const maxP = hots[0]?.portions || 1;

  // Trang thai tung cham cua tinh co quan: vien / da lap day / rong.
  const state = new Map<number, { s: number; on: boolean; edge: boolean; dist: number; owner: number }>();
  for (const h of hots) {
    const a = per[h.idx];
    const s = Math.sqrt(h.portions / maxP);
    const interior: { k: number; d: number }[] = [];
    for (const k of a.pts) {
      const x = flat[k], y = flat[k + 1];
      const i = Math.round(x / half), r = Math.round(y / row);
      const nb = [`${i - 2},${r}`, `${i + 2},${r}`, `${i - 1},${r - 1}`, `${i + 1},${r - 1}`, `${i - 1},${r + 1}`, `${i + 1},${r + 1}`];
      const d = Math.hypot(x - h.cx, y - h.cy);
      if (nb.some((q) => !a.keys.has(q))) state.set(k, { s, on: true, edge: true, dist: d, owner: h.idx });
      else interior.push({ k, d });
    }
    interior.sort((p, q) => p.d - q.d);
    const fill = Math.max(1, Math.round(interior.length * Math.min(1, Math.pow(s, 1.15))));
    interior.forEach((it, j) => state.set(it.k, { s, on: j < fill, edge: false, dist: it.d, owner: h.idx }));
  }

  const dots: Dot[] = [];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const islandAcc: Record<string, { x: number; y0: number; y1: number; c: number }> = {}; // y0/y1 = cham cao/thap nhat

  for (let k = 0; k < flat.length; k += 3) {
    const x = flat[k], y = flat[k + 1], pi = flat[k + 2];
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);

    if (islandIdx.has(pi)) {
      const ia = (islandAcc[ids[pi]] ??= { x: 0, y0: Infinity, y1: -Infinity, c: 0 });
      ia.x += x; ia.y0 = Math.min(ia.y0, y); ia.y1 = Math.max(ia.y1, y); ia.c++;
      dots.push({ x, y, r: step * 0.28, fill: ISLAND, kind: "island", owner: -1, dist: 0 });
      continue;
    }

    const st = state.get(k);
    if (st?.on) {
      dots.push({ x, y, r: step * (0.36 + 0.06 * st.s), fill: st.edge ? EDGE : mix(1), kind: "lit", owner: st.owner, dist: st.dist });
      continue;
    }

    // Mau xanh loang ra dat xung quanh (ca phan rong ben trong tinh it suat).
    let heat = 0, owner = -1, dist = 0;
    for (const h of hots) {
      const s = Math.sqrt(h.portions / maxP);
      const R = 20 + 84 * s;
      const d = Math.hypot(x - h.cx, y - h.cy);
      if (d >= R) continue;
      const v = Math.pow(1 - d / R, 1.1) * (0.5 + 0.4 * s);
      if (v > heat) { heat = v; owner = h.idx; dist = d; }
    }
    if (heat > 0.06) {
      dots.push({ x, y, r: step * (0.27 + 0.1 * heat), fill: mix(0.1 + heat * 0.6), kind: "halo", owner, dist });
    } else {
      dots.push({ x, y, r: step * 0.26, fill: mix(0), kind: "land", owner: -1, dist: 0 });
    }
  }

  const islandPos: Record<string, { x: number; y0: number; y1: number }> = {};
  for (const [id, a] of Object.entries(islandAcc)) islandPos[id] = { x: a.x / a.c, y0: a.y0 - step, y1: a.y1 + step };

  const pad = step;
  const box = { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
  return { dots, hots, box, islandPos };
}
