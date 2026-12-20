"use client";

import dynamic from "next/dynamic";
import VietnamMap from "@/components/VietnamMap";
import type { PublicOverview } from "@/lib/publicOverview";

// three.js chi tai o trinh duyet (WebGL), khong render phia server.
const VietnamTerrain3D = dynamic(() => import("@/components/VietnamTerrain3D"), { ssr: false });

// Ban do lap kin phan con lai cua cot trai (duoi so lon); camera tu thu phong vua khung.
// Lech tam sang phai ~90 don vi SVG de chua cho cot nhan tinh o phia tay.
const MAP_VIEW = { target: [318, 480] as [number, number], fit: 0.94 };
const MAP_VIEW_NARROW = { target: [406, 436] as [number, number], fit: 0.92 };

function vnDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

const n = (v: number) => Number(v).toLocaleString("vi-VN");

/**
 * Khoi CONG KHAI o trang dang nhap: 1 con so lon (suat da trao), 1 cau ve quy
 * mo, va ban do dia hinh 3D phu kin nua trai voi so suat ghi tren nhan tung tinh. Chi nhan so lieu tong hop theo tinh (khong tien, khong ten diem ban).
 */
export default function PublicPresence({ data }: { data: PublicOverview | null }) {
  if (!data) {
    return (
      <section className="presence" aria-label="Chương trình đã có mặt tại">
        <p className="presence-lede">Chưa tải được số liệu, vui lòng tải lại trang sau ít phút.</p>
      </section>
    );
  }

  const provinces = data.provinces;
  const mapData = provinces.map((p) => ({ province: p.province, portions: Number(p.portions), locations: p.locations }));

  return (
    <section className="presence" aria-label="Chương trình đã có mặt tại">
      <div className="presence-head">
        <p className="presence-figure mono">{n(data.total_portions)}</p>
        <p className="presence-lede">
          suất mì 0 đồng đã trao tại <strong>{n(data.active_locations)} điểm bán</strong> ở{" "}
          <strong>{provinces.length} tỉnh thành</strong>
          {data.since ? `, tính từ ngày ${vnDate(data.since)}.` : "."}
        </p>
      </div>

      <div className="presence-map">
        <VietnamTerrain3D
          data={mapData}
          zoomable={false}
          view={MAP_VIEW}
          narrowView={MAP_VIEW_NARROW}
          className="presence-terrain"
          fallback={<VietnamMap data={mapData} variant="paper" pinLabel={(d) => d.province} />}
        />
      </div>

      <ul className="presence-list" aria-label="Suất ăn theo tỉnh thành">
        {provinces.map((p) => (
          <li key={p.province}>
            <b>{p.province}</b>
            <span>{n(p.locations)} điểm bán</span>
            <span className="mono">{n(p.portions)} suất</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
