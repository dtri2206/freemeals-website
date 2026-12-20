// Tao lib/halftoneGrid.ts: luoi cham kieu in lua (halftone) phu len lanh tho
// Viet Nam, moi cham biet minh thuoc tinh nao. Chay 1 lan khi doi buoc luoi:
//   node scripts/build-halftone.mjs
// Trang dang nhap chi doc file ket qua (vai chuc KB), khong tinh lai luc chay.
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const raw = require("@svg-maps/vietnam");
const map = raw.default ?? raw;

const STEP = 7.2; // khoang cach 2 cham (don vi viewBox 812x873)
const ROW = STEP * 0.866; // luoi luc giac: hang le lech nua buoc

// --- doc path SVG (chi co m/M/l/L/c/z) thanh cac da giac --------------------
function parsePath(d) {
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g);
  const polys = [];
  let cur = null;
  let x = 0, y = 0, sx = 0, sy = 0, cmd = "";
  let i = 0;
  const num = () => parseFloat(tokens[i++]);
  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) cmd = tokens[i++];
    switch (cmd) {
      case "m": case "M": {
        const nx = num(), ny = num();
        if (cmd === "m") { x += nx; y += ny; } else { x = nx; y = ny; }
        sx = x; sy = y;
        cur = [[x, y]];
        polys.push(cur);
        cmd = cmd === "m" ? "l" : "L"; // cap so tiep theo la duong thang
        break;
      }
      case "l": case "L": {
        const nx = num(), ny = num();
        if (cmd === "l") { x += nx; y += ny; } else { x = nx; y = ny; }
        cur.push([x, y]);
        break;
      }
      case "c": case "C": {
        num(); num(); num(); num();
        const nx = num(), ny = num();
        if (cmd === "c") { x += nx; y += ny; } else { x = nx; y = ny; }
        cur.push([x, y]);
        break;
      }
      case "z": case "Z":
        x = sx; y = sy;
        break;
      default:
        throw new Error("lenh path chua ho tro: " + cmd);
    }
  }
  return polys.filter((p) => p.length > 2);
}

function inside(px, py, polys) {
  let hit = false;
  for (const p of polys) {
    for (let a = 0, b = p.length - 1; a < p.length; b = a++) {
      const [xa, ya] = p[a], [xb, yb] = p[b];
      if (ya > py !== yb > py && px < ((xb - xa) * (py - ya)) / (yb - ya) + xa) hit = !hit;
    }
  }
  return hit;
}

const ISLANDS = new Set(["hoangsa", "truongsa"]);
const [, , vbW, vbH] = map.viewBox.split(" ").map(Number);

const names = [];
const dots = []; // x, y, chi so tinh
map.locations.forEach((loc, pi) => {
  names.push(loc.name);
  const polys = parsePath(loc.path);
  const xs = polys.flat().map((q) => q[0]);
  const ys = polys.flat().map((q) => q[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];

  if (ISLANDS.has(loc.id)) {
    // Dao rat nho, luoi khong bat duoc: moi cum dao 1 cham o trong tam,
    // gop cac dao sat nhau (< 1 buoc luoi) lai thanh 1 cham.
    const pts = [];
    for (const p of polys) {
      const cx = p.reduce((s, q) => s + q[0], 0) / p.length;
      const cy = p.reduce((s, q) => s + q[1], 0) / p.length;
      if (!pts.some(([ax, ay]) => Math.hypot(ax - cx, ay - cy) < STEP)) pts.push([cx, cy]);
    }
    for (const [cx, cy] of pts) dots.push(Math.round(cx * 10) / 10, Math.round(cy * 10) / 10, pi);
    return;
  }

  for (let r = Math.floor(y0 / ROW); r * ROW <= y1; r++) {
    const py = r * ROW;
    const off = r % 2 ? STEP / 2 : 0;
    for (let c = Math.floor((x0 - off) / STEP); c * STEP + off <= x1; c++) {
      const px = c * STEP + off;
      if (inside(px, py, polys)) dots.push(Math.round(px * 10) / 10, Math.round(py * 10) / 10, pi);
    }
  }
  // Tinh qua nho khong co cham nao (vd. Bac Ninh): them 1 cham o tam.
  if (!dots.some((_, k) => k % 3 === 2 && dots[k] === pi)) {
    dots.push(Math.round(((x0 + x1) / 2) * 10) / 10, Math.round(((y0 + y1) / 2) * 10) / 10, pi);
  }
});

const ids = map.locations.map((l) => l.id);
const out = `// FILE TU SINH boi scripts/build-halftone.mjs -- khong sua tay.
// Luoi cham halftone tren viewBox ${vbW}x${vbH} cua @svg-maps/vietnam, buoc ${STEP}.
// dots = [x, y, chi so tinh, x, y, chi so tinh, ...]
export const HALFTONE: {
  width: number;
  height: number;
  step: number;
  ids: string[];
  names: string[];
  dots: number[];
} = {
  width: ${vbW},
  height: ${vbH},
  step: ${STEP},
  ids: ${JSON.stringify(ids)},
  names: ${JSON.stringify(names)},
  dots: [${dots.join(",")}],
};
`;
writeFileSync(new URL("../lib/halftoneGrid.ts", import.meta.url), out);
console.log(`${dots.length / 3} cham, ${(out.length / 1024).toFixed(1)} KB`);
