"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import vnMapRaw from "@svg-maps/vietnam";
import { normalizeProvince } from "@/lib/provinces";

// Ban do 3D dang "cot tren ban do": ca nuoc la 1 mat phang mong (ranh gioi @svg-maps/vietnam),
// tinh co diem ban to vang (vach vang trong logo), giua tinh nho len 1 cot tron cao theo so suat.
// Bien la nen navy cua trang. Nhan tinh xep cot ben trai (phia tay, de trong phia dong cho
// 2 quan dao), co duong dan ve dinh cot.

type SvgMapData = { viewBox: string; locations: { id: string; name: string; path: string }[] };
const vnMap = vnMapRaw as unknown as SvgMapData;

export type TerrainDatum = { province: string; portions: number; locations?: number };
/** target: diem nhin (toa do SVG 812x873); fit: le quanh ban do (1 = vua khit). */
export type TerrainView = { target: [number, number]; fit: number };
const DEFAULT_VIEW: TerrainView = { target: [318, 436], fit: 1.04 };

const UNIT = 0.02; // 1 don vi SVG = 0.02 don vi the gioi (ca nuoc ~16 x 17)
const BASE_H = 6; // do day mat dat lien (don vi SVG) -> co mep day, net sac
const COL_MIN = 10; // cot thap nhat (tinh it suat van thay)
const COL_MAX = 210; // cot cua tinh nhieu suat nhat
const COL_R = 10; // ban kinh cot

const COLOR = {
  land: new THREE.Color("#e6edf7"),
  landSide: new THREE.Color("#7f9cc6"),
  landEdge: new THREE.Color("#a9bcd8"),
  served: new THREE.Color("#f6d68f"),
  servedSide: new THREE.Color("#c8953a"),
  servedEdge: new THREE.Color("#d9ab55"),
  columnSide: new THREE.Color("#eaa733"),
  columnTop: new THREE.Color("#ffe3a3"),
  island: new THREE.Color("#e6edf7"),
};

type Callout = { key: string; name: string; detail: string };
const ISLANDS = [
  { key: "hoangsa", name: "Hoàng Sa" },
  { key: "truongsa", name: "Trường Sa" },
];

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
  view?: TerrainView;
  /** Khung nhin khi khung hep (< 600px, dien thoai). */
  narrowView?: TerrainView;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const calloutRefs = useRef(new Map<string, HTMLSpanElement>());
  const lineRefs = useRef(new Map<string, SVGPolylineElement>());
  const islandRefs = useRef(new Map<string, HTMLSpanElement>());
  const [failed, setFailed] = useState(false);
  // Danh sach nhan tinh tinh thang tu du lieu; vi tri (anchor) do effect 3D tinh.
  const callouts = useMemo<Callout[]>(() => {
    const byName = new Map(data.map((d) => [normalizeProvince(d.province), d]));
    return vnMap.locations.flatMap((loc) => {
      const d = byName.get(normalizeProvince(loc.name));
      if (!d || (d.portions <= 0 && !d.locations)) return [];
      return [{ key: loc.id, name: d.province, detail: `${d.portions.toLocaleString("vi-VN")} suất${d.locations ? ` · ${d.locations} điểm bán` : ""}` }];
    });
  }, [data]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer | null = null;
    let raf = 0;
    const disposables: { dispose: () => void }[] = [];
    let ro: ResizeObserver | null = null;
    let controls: OrbitControls | null = null;

    try {
      const narrow = host.clientWidth < 600;
      const view = narrow ? narrowView : wideView;

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      if (!renderer.getContext()) throw new Error("no webgl");
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      host.prepend(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);

      // Anh sang mem kieu do choi: troi trang / dat navy + 1 nguon nang tu tay bac co bong.
      // Anh sang ro canh (khong bong mo): troi + 1 nguon nang tu tay bac lam mat ben toi hon.
      scene.add(new THREE.HemisphereLight(0xffffff, 0x2a4d86, 2.2));
      const sun = new THREE.DirectionalLight(0xffffff, 1.6);
      sun.position.set(-6, 10, 3);
      scene.add(sun);

      const byName = new Map(data.map((d) => [normalizeProvince(d.province), d]));
      const maxPortions = Math.max(1, ...data.map((d) => d.portions));
      const [, , vbW, vbH] = vnMap.viewBox.split(/\s+/).map(Number);
      const cx0 = vbW / 2;
      const cy0 = vbH / 2;
      // SVG (x phai, y xuong) -> the gioi (x phai, z ve phia nguoi xem, y len)
      const toWorld = (x: number, y: number, h: number) =>
        new THREE.Vector3((x - cx0) * UNIT, h * UNIT, (y - cy0) * UNIT);

      const loader = new SVGLoader();
      const map = new THREE.Group();
      map.rotation.x = Math.PI / 2; // mat phang XY cua SVG -> mat dat XZ, khoi dung len tren
      map.scale.set(UNIT, UNIT, -UNIT);
      map.position.set(-cx0 * UNIT, 0, -cy0 * UNIT);
      scene.add(map);

      const anchors = new Map<string, THREE.Vector3>();

      for (const loc of vnMap.locations) {
        const isIsland = loc.id === "hoangsa" || loc.id === "truongsa";
        const d = isIsland ? undefined : byName.get(normalizeProvince(loc.name));
        const served = !!d && (d.portions > 0 || !!d.locations);
        const height = isIsland ? 2 : BASE_H;

        const parsed = loader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${loc.path}"/></svg>`);
        const shapes = parsed.paths.flatMap((p) => SVGLoader.createShapes(p));
        if (!shapes.length) continue;
        const geo = new THREE.ExtrudeGeometry(shapes, {
          depth: height,
          bevelEnabled: false,
          curveSegments: 4,
        });
        // ExtrudeGeometry: nhom 0 = mat tren/duoi, nhom 1 = thanh ben (mep day mau dam hon)
        const capMat = new THREE.MeshLambertMaterial({ color: served ? COLOR.served : isIsland ? COLOR.island : COLOR.land, side: THREE.DoubleSide });
        const sideMat = new THREE.MeshLambertMaterial({ color: served ? COLOR.servedSide : COLOR.landSide, side: THREE.DoubleSide });
        const mesh = new THREE.Mesh(geo, [capMat, sideMat]);
        map.add(mesh);
        // Duong ranh tinh: canh tren + cac goc, mau dam hon mat khoi mot chut.
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(geo, 35),
          new THREE.LineBasicMaterial({ color: served ? COLOR.servedEdge : COLOR.landEdge }),
        );
        map.add(edges);
        disposables.push(geo, capMat, sideMat, edges.geometry, edges.material as THREE.Material);

        geo.computeBoundingBox();
        const bb = geo.boundingBox!;
        const cx = (bb.min.x + bb.max.x) / 2;
        const cy = (bb.min.y + bb.max.y) / 2;
        if (isIsland) anchors.set(loc.id, toWorld(cx, cy, height + 2));
        if (served && d) {
          // Cot tron giua tinh, cao theo so suat (tuyen tinh de so sanh dung ti le).
          const colH = COL_MIN + (COL_MAX - COL_MIN) * (d.portions / maxPortions);
          const colGeo = new THREE.CylinderGeometry(COL_R * UNIT, COL_R * UNIT, colH * UNIT, 48);
          // CylinderGeometry: nhom 0 = than, 1 = mat tren, 2 = mat duoi
          const colSide = new THREE.MeshLambertMaterial({ color: COLOR.columnSide });
          const colTop = new THREE.MeshBasicMaterial({ color: COLOR.columnTop });
          const col = new THREE.Mesh(colGeo, [colSide, colTop, colSide]);
          col.position.copy(toWorld(cx, cy, BASE_H + colH / 2));
          scene.add(col);
          disposables.push(colGeo, colSide, colTop);
          anchors.set(loc.id, toWorld(cx, cy, BASE_H + colH));
        }
      }

      // Camera: huong nhin co dinh tu phia nam; lui ra vua du de ca ban do (ke ca 2 quan dao
      // va cot cao nhat) nam gon trong khung, du khung rong hay hep.
      const target = toWorld(view.target[0], view.target[1], 0);
      const viewDir = new THREE.Vector3(0.6, 12.5, 11.5).normalize(); // nghieng ~43 do de cot ra dang cot
      const mapW = vbW * UNIT + 3.8; // rong ca nuoc + le ben trai cho cot nhan tinh
      const mapH = vbH * UNIT * 0.74 + COL_MAX * UNIT * 0.6; // sau (nhin nghieng) + cot
      const fitCamera = (aspect: number) => {
        const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        const dist = (view.fit * Math.max(mapH, mapW / aspect)) / (2 * tan);
        camera.position.copy(target).addScaledVector(viewDir, dist);
      };
      fitCamera(1.6);

      controls = new OrbitControls(camera, renderer.domElement);
      controls.target.copy(target);
      controls.enableDamping = true;
      controls.enablePan = false;
      controls.enableZoom = zoomable;
      controls.minPolarAngle = 0.2;
      controls.maxPolarAngle = 1.1;
      if (window.matchMedia("(pointer: coarse)").matches) {
        // Man hinh cam ung: tat xoay de vuot ngon tay van cuon duoc trang.
        controls.enabled = false;
        renderer.domElement.style.touchAction = "auto";
        host.classList.add("is-static");
      }
      controls.update();

      const resize = () => {
        const w = host.clientWidth;
        const h = host.clientHeight;
        if (!w || !h) return;
        renderer!.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        fitCamera(camera.aspect);
        controls!.minDistance = camera.position.distanceTo(target) * 0.6;
        controls!.maxDistance = camera.position.distanceTo(target) * 1.4;
      };
      resize();
      ro = new ResizeObserver(resize);
      ro.observe(host);

      const v = new THREE.Vector3();
      const GAP = narrow ? 34 : 42; // khoang cach doc toi thieu giua 2 nhan
      const LABEL_W = narrow ? 150 : 190;
      const tick = () => {
        controls!.update();
        renderer!.render(scene, camera);
        const w = host.clientWidth;
        const h = host.clientHeight;
        const toScreen = (p: THREE.Vector3) => {
          v.copy(p).project(camera);
          return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, ok: v.z < 1 };
        };
        // Nhan tinh: xep thanh 1 cot ben trai, can le phai, cach diem xa nhat ve phia tay.
        const pts = callouts
          .filter((c) => anchors.has(c.key))
          .map((c) => ({ c, ...toScreen(anchors.get(c.key)!) }))
          .sort((a, b) => a.y - b.y); // theo dinh cot -> duong dan khong cat nhau
        const colX = Math.max(LABEL_W, Math.min(...pts.map((p) => p.x)) - (narrow ? 26 : 40));
        let lastY = -Infinity;
        for (const p of pts) {
          const y = Math.max(p.y, lastY + GAP);
          lastY = y;
          const el = calloutRefs.current.get(p.c.key);
          const line = lineRefs.current.get(p.c.key);
          if (el) {
            el.style.opacity = p.ok ? "1" : "0";
            el.style.transform = `translate(${colX - 8}px, ${y}px) translateX(-100%)`;
          }
          if (line) line.setAttribute("points", `${p.x},${p.y} ${colX + 10},${y} ${colX - 2},${y}`);
        }
        for (const il of ISLANDS) {
          const el = islandRefs.current.get(il.key);
          const a = anchors.get(il.key);
          if (!el || !a) continue;
          const s = toScreen(a);
          el.style.opacity = s.ok ? "1" : "0";
          el.style.transform = `translate(${s.x}px, ${s.y}px)`;
        }
        raf = requestAnimationFrame(tick);
      };
      tick();
    } catch (err) {
      console.error("terrain 3d error:", err);
      queueMicrotask(() => setFailed(true)); // loi WebGL chi biet duoc luc chay

    }

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      controls?.dispose();
      disposables.forEach((d) => d.dispose());
      if (renderer) {
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }, [data, callouts, zoomable, wideView, narrowView]);

  return (
    <div
      ref={hostRef}
      className={`terrain3d ${className}`}
      role="img"
      aria-label="Bản đồ 3D Việt Nam, gồm quần đảo Hoàng Sa và Trường Sa; tỉnh có điểm bán được dựng cao theo số suất"
    >
      {failed && (fallback ?? <p className="terrain3d-fail">Trình duyệt không hỗ trợ bản đồ 3D.</p>)}
      <svg className="terrain3d-lines" aria-hidden="true">
        {callouts.map((c) => (
          <polyline
            key={c.key}
            ref={(el) => {
              if (el) lineRefs.current.set(c.key, el);
            }}
          />
        ))}
      </svg>
      {callouts.map((c) => (
        <span
          key={c.key}
          ref={(el) => {
            if (el) calloutRefs.current.set(c.key, el);
          }}
          className="terrain3d-callout"
        >
          <b>{c.name}</b>
          <small>{c.detail}</small>
        </span>
      ))}
      {ISLANDS.map((l) => (
        <span
          key={l.key}
          ref={(el) => {
            if (el) islandRefs.current.set(l.key, el);
          }}
          className="terrain3d-island"
        >
          <span className="q-long">Quần đảo </span>
          <span className="q-short">QĐ. </span>
          {l.name}
        </span>
      ))}
    </div>
  );
}
