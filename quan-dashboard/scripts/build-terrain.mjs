// Tao lai du lieu ban do 3D o trang dang nhap (public/terrain/*). Chay 1 lan, khong chay luc build.
// Cach dung:
//   1) tai o terrarium z8, x 200..211, y 110..122 tu
//      https://s3.amazonaws.com/elevation-tiles-prod/terrarium/8/{x}/{y}.png  -> <thu muc>/8_{x}_{y}.png
//   2) xuat bbox (getBBox) cua tung tinh trong @svg-maps/vietnam ra bboxes.json {id: [x0,y0,x1,y1]}
//   3) node scripts/build-terrain.mjs <thu muc o> public/terrain <bboxes.json>
// Ban do dia hinh "chan thuc": terrarium z8 (AWS Terrain Tiles) + ranh gioi tinh (@svg-maps/vietnam)
// -> shade.webp (to mau theo do cao + do bong nhieu huong + bien theo do sau), height.png, meta.json
import { createRequire } from "node:module";
import { writeFileSync, readFileSync } from "node:fs";
const req = createRequire(import.meta.url);
const sharp = req("sharp");
const mapData = req("@svg-maps/vietnam"); const vn = mapData.default || mapData;
const [tilesDir, outDir, bboxFile] = process.argv.slice(2);
const Z = 8, X0 = 200, X1 = 211, Y0 = 110, Y1 = 122, T = 256;
const W = (X1 - X0 + 1) * T, H = (Y1 - Y0 + 1) * T;
const elev = new Float32Array(W * H);
for (let x = X0; x <= X1; x++) for (let y = Y0; y <= Y1; y++) {
  const { data } = await sharp(`${tilesDir}/8_${x}_${y}.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
    const k = (j * T + i) * 3;
    elev[((y - Y0) * T + j) * W + (x - X0) * T + i] = data[k] * 256 + data[k + 1] + data[k + 2] / 256 - 32768;
  }
}
const WORLD = T * 2 ** Z;
const px = (lon) => ((lon + 180) / 360) * WORLD - X0 * T;
const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 180 / 2));
const py = (lat) => ((1 - merc(lat) / Math.PI) / 2) * WORLD - Y0 * T;
const ox = px(102.144), oy = py(23.3925);
const sx = WORLD / 360 / 51.98087, sy = WORLD / (2 * Math.PI) / 2961.518;
const isl = (id) => id === "hoangsa" || id === "truongsa";
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><g transform="translate(${ox} ${oy}) scale(${sx} ${sy})">${vn.locations.map((l) => `<path d="${l.path}" fill="${isl(l.id) ? "#808080" : "#fff"}" stroke="${isl(l.id) ? "#808080" : "#fff"}" stroke-width="${isl(l.id) ? 0.9 : 0.3}"/>`).join("")}</g></svg>`;
const mask = await sharp(Buffer.from(svg)).greyscale().raw().toBuffer(); // 255 dat lien, ~128 dao

const lerpRamp = (ramp, v) => {
  if (v <= ramp[0][0]) return ramp[0][1];
  for (let i = 1; i < ramp.length; i++) if (v <= ramp[i][0]) {
    const [a, ca] = ramp[i - 1], [b, cb] = ramp[i], t = (v - a) / (b - a);
    return ca.map((c, k) => c + (cb[k] - c) * t);
  }
  return ramp[ramp.length - 1][1];
};
// Mau theo do cao (kieu ban do dia hinh in): dong bang xanh -> trung du vang -> nui nau -> dinh da xam
const LAND = [[0, [80, 118, 78]], [3, [96, 134, 82]], [8, [112, 146, 86]], [20, [124, 154, 90]], [60, [132, 160, 94]], [150, [142, 164, 98]], [250, [152, 164, 102]], [600, [196, 182, 124]], [1100, [182, 146, 100]], [1700, [150, 116, 86]], [2300, [160, 146, 132]], [2900, [232, 228, 220]]];
// Bien theo do sau that: them luc dia sang, bien sau navy
const SEA = [[0, [58, 122, 180]], [30, [38, 96, 160]], [120, [22, 70, 134]], [400, [15, 54, 112]], [2000, [11, 42, 92]], [4500, [7, 28, 66]]];

// Loc nhieu vung thap: (1) nuoc = vung <=0m lien manh >= 3x3 diem (mo/opening hinh thai hoc),
// (2) do cao lam min (box blur) de to mau vung thap khong bi lom dom/soc cheo.
const le0 = new Uint8Array(W * H);
for (let i = 0; i < W * H; i++) le0[i] = elev[i] <= 0 && mask[i] > 200 ? 1 : 0;
const morph = (src, keepIfAll) => {
  const dst = new Uint8Array(W * H);
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    let n = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) n += src[(j + dj) * W + i + di];
    dst[j * W + i] = keepIfAll ? (n === 9 ? 1 : 0) : (n > 0 ? 1 : 0);
  }
  return dst;
};
const water = morph(morph(le0, true), false);
const boxBlur = (src, r) => {
  const tmp = new Float32Array(W * H), dst = new Float32Array(W * H);
  for (let j = 0; j < H; j++) { let acc = 0; for (let i = -r; i <= r; i++) acc += Math.max(0, src[j * W + Math.min(W - 1, Math.max(0, i))]);
    for (let i = 0; i < W; i++) { tmp[j * W + i] = acc / (2 * r + 1); acc += Math.max(0, src[j * W + Math.min(W - 1, i + r + 1)]) - Math.max(0, src[j * W + Math.max(0, i - r)]); } }
  for (let i = 0; i < W; i++) { let acc = 0; for (let j = -r; j <= r; j++) acc += tmp[Math.min(H - 1, Math.max(0, j)) * W + i];
    for (let j = 0; j < H; j++) { dst[j * W + i] = acc / (2 * r + 1); acc += tmp[Math.min(H - 1, j + r + 1) * W + i] - tmp[Math.max(0, j - r) * W + i]; } }
  return dst;
};
const smooth = boxBlur(elev, 8);
const cell = 600, ex = 2.4;
const dirs = [[315, 0.55], [270, 0.2], [0, 0.15], [225, 0.1]].map(([az, w]) => {
  const a = (az * Math.PI) / 180, alt = (40 * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(alt), -Math.cos(a) * Math.cos(alt), Math.sin(alt), w];
});
const at = (i, j) => elev[Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))];
const out = Buffer.alloc(W * H * 3), hgt = Buffer.alloc(W * H);
let maxE = 0;
for (let i = 0; i < W * H; i++) if (mask[i] > 200 && elev[i] > maxE) maxE = elev[i];
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const k = j * W + i, e = elev[k], m = mask[k];
  const inVn = m > 200, island = m > 60 && m <= 200;
  const land = e > 0 || (inVn && !water[k]) || (island && e > 0);
  const ee = (x, y) => (land ? Math.max(0, at(x, y)) : at(x, y));
  // Horn: gradient 3x3
  const dzdx = ((ee(i + 1, j - 1) + 2 * ee(i + 1, j) + ee(i + 1, j + 1)) - (ee(i - 1, j - 1) + 2 * ee(i - 1, j) + ee(i - 1, j + 1))) / (8 * cell);
  const dzdy = ((ee(i - 1, j + 1) + 2 * ee(i, j + 1) + ee(i + 1, j + 1)) - (ee(i - 1, j - 1) + 2 * ee(i, j - 1) + ee(i + 1, j - 1))) / (8 * cell);
  const nx = -dzdx * ex, ny = -dzdy * ex, nn = Math.hypot(nx, ny, 1);
  let shade = 0;
  for (const [lx, ly, lz, w] of dirs) shade += w * Math.max(0, (nx * lx + ny * ly + lz) / nn);
  const flat = dirs.reduce((s, [, , lz, w]) => s + w * lz, 0);
  const rel = shade / flat; // 1 = mat phang
  let c;
  if (!land && !island) {
    c = lerpRamp(SEA, -e).map((v) => v * (0.9 + 0.12 * (rel - 1) * 3));
  } else if (inVn && water[k]) {
    // song, ho, pha, cua song trong dat lien: cung bang mau voi bien nong
    c = lerpRamp(SEA, Math.max(0, -e) + 8).map((v) => v * 1.04);
  } else if (island && e <= 0) {
    c = [196, 214, 200]; // ran san hô / dao nho: sang nhe
  } else if (inVn || island) {
    const te = e < 40 ? smooth[k] : e; // vung thap: dung do cao da lam min
    const tint = lerpRamp(LAND, Math.max(0, te));
    const s = Math.min(1.35, Math.max(0.35, 0.18 + 0.82 * rel));
    c = tint.map((v) => v * s + (rel > 1 ? (rel - 1) * 40 : 0));
  } else {
    // nuoc lang gieng: cung dia hinh nhung nhat, nghieng ve navy de Viet Nam noi len
    const tint = lerpRamp(LAND, Math.max(0, e)).map((v, q) => v * 0.42 + [30, 58, 98][q] * 0.58);
    const s = Math.min(1.25, Math.max(0.5, 0.35 + 0.65 * rel));
    c = tint.map((v) => v * s);
  }
  out[k * 3] = Math.max(0, Math.min(255, Math.round(c[0])));
  out[k * 3 + 1] = Math.max(0, Math.min(255, Math.round(c[1])));
  out[k * 3 + 2] = Math.max(0, Math.min(255, Math.round(c[2])));
  const ep = Math.max(0, e);
  hgt[k] = inVn ? Math.min(255, Math.round((ep / maxE) * 255)) : land ? Math.min(255, Math.round((ep / maxE) * 255 * 0.5)) : 0;
}
await sharp(out, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 86 }).toFile(`${outDir}/shade.webp`);
await sharp(hgt, { raw: { width: W, height: H, channels: 1 } }).resize(W / 2, H / 2, { kernel: "lanczos3" }).blur(1.3).png({ compressionLevel: 9 }).toFile(`${outDir}/height.png`);
const bb = JSON.parse(readFileSync(bboxFile, "utf8"));
const regions = vn.locations.map((l) => { const b = bb[l.id]; return { id: l.id, name: l.name, cx: +((b[0] + b[2]) / 2).toFixed(1), cy: +((b[1] + b[3]) / 2).toFixed(1) }; });
writeFileSync(`${outDir}/meta.json`, JSON.stringify({ width: W, height: H, maxElevation: Math.round(maxE), svgToTexture: { ox, oy, sx, sy }, source: "AWS Terrain Tiles (terrarium, z8) + @svg-maps/vietnam", regions }));
console.log("W,H", W, H, "maxE", Math.round(maxE));
