"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import vnMapRaw from "@svg-maps/vietnam";
import { normalizeProvince } from "@/lib/provinces";

// Ban do 3D dia hinh that cua Viet Nam: luoi do cao tu AWS Terrain Tiles (z7)
// va anh do bong nui da dung san trong public/terrain (scripts tao 1 lan, tu
// host -- trinh duyet khong goi ra ngoai). Tinh co diem ban duoc to sang them
// tren texture bang ranh gioi tinh cua @svg-maps/vietnam (cung phep chieu Mercator).

type Meta = {
  width: number;
  height: number;
  svgToTexture: { ox: number; oy: number; sx: number; sy: number };
  regions: { id: string; name: string; cx: number; cy: number }[];
};
type SvgMapData = { locations: { id: string; name: string; path: string }[] };
const vnMap = vnMapRaw as unknown as SvgMapData;

export type TerrainDatum = { province: string; portions: number; locations?: number };

export type TerrainView = { target: [number, number]; fit: number; dir?: [number, number, number] };
const DEFAULT_VIEW: TerrainView = { target: [1600, 1860], fit: 1.08 };

type Label = { key: string; text: string; detail?: string; kind: "province" | "island"; pos: THREE.Vector3 };

const PLANE_W = 15.36; // don vi the gioi, ti le theo anh 3072x3328
const PLANE_H = 16.64;
const RELIEF = 0.7; // phong dai do cao (dinh cao nhat ~0.7 don vi)

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export default function VietnamTerrain3D({
  data,
  className = "",
  zoomable = true,
  fallback,
  view: wideView = DEFAULT_VIEW,
  narrowView = DEFAULT_VIEW,
}: {
  data: TerrainDatum[];
  className?: string;
  /** Cuon chuot de phong to; tat o trang dang nhap de khong chan cuon trang. */
  zoomable?: boolean;
  /** Hien khi trinh duyet khong chay duoc WebGL. */
  fallback?: ReactNode;
  /** Diem camera nhin vao (toa do anh dia hinh) va he so lui camera theo ti le khung. */
  view?: TerrainView;
  /** Khung nhin khi khung hep (< 600px, dien thoai). */
  narrowView?: TerrainView;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef(new Map<string, HTMLSpanElement>());
  const [labels, setLabels] = useState<Label[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let renderer: THREE.WebGLRenderer | null = null;
    let raf = 0;
    const cleanups: (() => void)[] = [];

    (async () => {
      try {
        const [meta, shadeImg, heightImg] = await Promise.all([
          fetch("/terrain/meta.json").then((r) => r.json() as Promise<Meta>),
          loadImage("/terrain/shade.webp"),
          loadImage("/terrain/height.png"),
        ]);
        if (disposed) return;

        const narrow = host.clientWidth < 600;
        const view = narrow ? narrowView : wideView;

        // --- texture: anh do bong nui + to sang tinh co diem ban -------------
        const byName = new Map(data.map((d) => [normalizeProvince(d.province), d]));
        const maxPortions = Math.max(1, ...data.map((d) => d.portions));
        const tex = document.createElement("canvas");
        tex.width = meta.width;
        tex.height = meta.height;
        const ctx = tex.getContext("2d")!;
        ctx.drawImage(shadeImg, 0, 0);
        const { ox, oy, sx, sy } = meta.svgToTexture;
        ctx.save();
        ctx.translate(ox, oy);
        ctx.scale(sx, sy);
        // Ranh gioi tinh mo (nhu ban do in), roi tinh co diem ban: sang nhe + vien sang ro.
        for (const loc of vnMap.locations) {
          if (loc.id === "hoangsa" || loc.id === "truongsa") continue;
          ctx.lineWidth = 0.35;
          ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
          ctx.stroke(new Path2D(loc.path));
        }
        for (const loc of vnMap.locations) {
          const d = byName.get(normalizeProvince(loc.name));
          if (!d || (d.portions <= 0 && !d.locations)) continue;
          const t = d.portions / maxPortions;
          const p = new Path2D(loc.path);
          // Do (mau logo) khong co trong bang mau dia hinh nen luon noi tren nui/dong bang.
          ctx.fillStyle = `rgba(214, 40, 46, ${0.1 + 0.14 * t})`;
          ctx.fill(p);
          ctx.lineWidth = 2.6;
          ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
          ctx.stroke(p);
          ctx.lineWidth = 1.3;
          ctx.strokeStyle = "#d6282e";
          ctx.stroke(p);
        }
        ctx.restore();

        // Mo dan ra 4 canh de tam ban do tan vao nen, khong lo mep hinh chu nhat.
        ctx.globalCompositeOperation = "destination-in";
        const fade = 0.14;
        const gx = ctx.createLinearGradient(0, 0, tex.width, 0);
        gx.addColorStop(0, "rgba(0,0,0,0)");
        gx.addColorStop(fade, "rgba(0,0,0,1)");
        gx.addColorStop(1 - fade, "rgba(0,0,0,1)");
        gx.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = gx;
        ctx.fillRect(0, 0, tex.width, tex.height);
        const gy = ctx.createLinearGradient(0, 0, 0, tex.height);
        gy.addColorStop(0, "rgba(0,0,0,0)");
        gy.addColorStop(fade * 0.8, "rgba(0,0,0,1)");
        gy.addColorStop(1 - fade * 0.6, "rgba(0,0,0,1)");
        gy.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = gy;
        ctx.fillRect(0, 0, tex.width, tex.height);
        ctx.globalCompositeOperation = "source-over";

        // --- do cao: doc lai tu height.png de dat nhan dung tren mat dat -----
        const hc = document.createElement("canvas");
        hc.width = heightImg.width;
        hc.height = heightImg.height;
        const hctx = hc.getContext("2d", { willReadFrequently: true })!;
        hctx.drawImage(heightImg, 0, 0);
        const hdata = hctx.getImageData(0, 0, hc.width, hc.height).data;
        const heightAt = (tx: number, ty: number) => {
          const x = Math.min(hc.width - 1, Math.max(0, Math.round((tx / meta.width) * hc.width)));
          const y = Math.min(hc.height - 1, Math.max(0, Math.round((ty / meta.height) * hc.height)));
          return (hdata[(y * hc.width + x) * 4] / 255) * RELIEF;
        };
        const toWorld = (tx: number, ty: number, lift = 0) =>
          new THREE.Vector3((tx / meta.width - 0.5) * PLANE_W, heightAt(tx, ty) + lift, (ty / meta.height - 0.5) * PLANE_H);

        // --- scene ---------------------------------------------------------
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        if (!renderer.getContext()) throw new Error("no webgl");
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        host.prepend(renderer.domElement);
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);

        const small = Math.min(window.innerWidth, window.innerHeight) < 700;
        const segX = small ? 420 : 840;
        const geo = new THREE.PlaneGeometry(PLANE_W, PLANE_H, segX, Math.round((segX * meta.height) / meta.width));
        geo.rotateX(-Math.PI / 2);
        const colorTex = new THREE.CanvasTexture(tex);
        colorTex.colorSpace = THREE.SRGBColorSpace;
        colorTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        const dispTex = new THREE.Texture(heightImg);
        dispTex.needsUpdate = true;
        const mat = new THREE.MeshLambertMaterial({ map: colorTex, displacementMap: dispTex, displacementScale: RELIEF, transparent: true });
        scene.add(new THREE.Mesh(geo, mat));
        scene.add(new THREE.AmbientLight(0xffffff, Math.PI));

        // Khung nhin: nhin xuong Viet Nam tu phia nam, nghieng ~50 do.
        const target = toWorld(view.target[0], view.target[1], 0);
        target.y = 0;
        // Huong nhin co dinh; khoang cach tinh theo ti le khung de man hinh hep
        // (dien thoai) van thay du ca nuoc + 2 quan dao.
        const viewDir = new THREE.Vector3(...(view.dir ?? [1.5, 17.2, 14.2]));
        const baseDist = viewDir.length();
        viewDir.normalize();
        const fitCamera = (aspect: number) => {
          const d = baseDist * Math.min(2.4, Math.max(0.7, view.fit / aspect));
          camera.position.copy(target).addScaledVector(viewDir, d);
        };
        fitCamera(1.6);
        const controls = new OrbitControls(camera, renderer.domElement);
        controls.target.copy(target);
        controls.enableDamping = true;
        controls.enablePan = false;
        controls.enableZoom = zoomable;
        // Man hinh cam ung: tat xoay de vuot ngon tay van cuon duoc trang.
        if (window.matchMedia("(pointer: coarse)").matches) {
          controls.enabled = false;
          renderer.domElement.style.touchAction = "auto";
          host.classList.add("is-static");
        }
        controls.minDistance = 7;
        controls.maxDistance = 30;
        controls.minPolarAngle = 0.15;
        controls.maxPolarAngle = 1.15;
        controls.update();

        // --- nhan: tinh co diem ban + 2 quan dao ---------------------------
        const svgToTex = (cx: number, cy: number) => [ox + cx * sx, oy + cy * sy] as const;
        const next: Label[] = [];
        for (const r of meta.regions) {
          if (r.id === "hoangsa" || r.id === "truongsa") {
            const [tx, ty] = svgToTex(r.cx, r.cy);
            next.push({ key: r.id, kind: "island", text: `${narrow ? "QĐ." : "Quần đảo"} ${r.id === "hoangsa" ? "Hoàng Sa" : "Trường Sa"}`, pos: toWorld(tx, ty, 0.05) });
            continue;
          }
          const d = byName.get(normalizeProvince(r.name));
          if (!d || (d.portions <= 0 && !d.locations)) continue;
          const [tx, ty] = svgToTex(r.cx, r.cy);
          next.push({
            key: r.id,
            kind: "province",
            text: d.province,
            detail: `${d.portions.toLocaleString("vi-VN")} suất${d.locations ? ` · ${d.locations} điểm bán` : ""}`,
            pos: toWorld(tx, ty, 0.12),
          });
        }
        setLabels(next);

        const resize = () => {
          if (!host.clientWidth || !host.clientHeight) return;
          const w = host.clientWidth;
          const h = host.clientHeight;
          renderer!.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          fitCamera(camera.aspect);
          controls.maxDistance = Math.max(30, camera.position.distanceTo(target) * 1.3);
        };
        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(host);
        cleanups.push(() => ro.disconnect());

        const v = new THREE.Vector3();
        const tick = () => {
          controls.update();
          renderer!.render(scene, camera);
          const w = host.clientWidth;
          const h = host.clientHeight;
          for (const l of next) {
            const el = labelRefs.current.get(l.key);
            if (!el) continue;
            v.copy(l.pos).project(camera);
            const visible = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
            el.style.opacity = visible ? "1" : "0";
            el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
          }
          raf = requestAnimationFrame(tick);
        };
        tick();
        cleanups.push(() => {
          controls.dispose();
          geo.dispose();
          mat.dispose();
          colorTex.dispose();
          dispTex.dispose();
        });
      } catch (err) {
        console.error("terrain 3d error:", err);
        if (!disposed) setFailed(true);
      }
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      cleanups.forEach((f) => f());
      if (renderer) {
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }, [data, zoomable, wideView, narrowView]);

  return (
    <div ref={hostRef} className={`terrain3d ${className}`} aria-label="Bản đồ địa hình 3D Việt Nam, gồm quần đảo Hoàng Sa và Trường Sa" role="img">
      {failed && (fallback ?? <p className="terrain3d-fail">Trình duyệt không hỗ trợ bản đồ 3D.</p>)}
      {labels.map((l) => (
        <span
          key={l.key}
          ref={(el) => {
            if (el) labelRefs.current.set(l.key, el);
          }}
          className={`terrain3d-label is-${l.kind}`}
        >
          {l.kind === "province" && <i aria-hidden="true" />}
          {l.detail ? (
            <span className="terrain3d-label-text">
              <b>{l.text}</b>
              <small>{l.detail}</small>
            </span>
          ) : (
            l.text
          )}
        </span>
      ))}
    </div>
  );
}
