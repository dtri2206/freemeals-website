"use client";

import VietnamMap from "@/components/VietnamMap";
import type { PublicOverview } from "@/lib/publicOverview";

function vnDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

const n = (v: number) => Number(v).toLocaleString("vi-VN");

/**
 * Khoi CONG KHAI o trang dang nhap: 1 con so lon (suat da trao), 1 cau ve quy
 * mo, ban do to cac tinh co diem ban, va danh sach tinh co thanh dai theo so
 * suat. Chi nhan so lieu tong hop theo tinh (khong tien, khong ten diem ban).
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
  const maxPortions = Math.max(1, ...provinces.map((p) => Number(p.portions)));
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

      <div className="presence-body">
        <div className="presence-map">
          <VietnamMap data={mapData} variant="paper" pinLabel={(d) => d.province} />
        </div>

        <ol className="tally" aria-label="Suất ăn theo tỉnh thành">
          {provinces.map((p) => (
            <li key={p.province}>
              <div className="tally-top">
                <span className="tally-name">{p.province}</span>
                <span className="tally-count">{n(p.locations)} điểm bán</span>
                <span className="tally-value mono">
                  {n(p.portions)} <small>suất</small>
                </span>
              </div>
              <div className="tally-bar" aria-hidden="true">
                <span style={{ width: `${(Number(p.portions) / maxPortions) * 100}%` }} />
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
