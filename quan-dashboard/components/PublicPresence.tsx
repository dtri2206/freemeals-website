"use client";

import VietnamMap from "@/components/VietnamMap";
import type { PublicOverview } from "@/lib/publicOverview";

function vnDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

const n = (v: number) => Number(v).toLocaleString("vi-VN");

/**
 * Khoi CONG KHAI o trang dang nhap, trinh bay nhu 1 trang so minh bach cua
 * chuong trinh: 1 con so lon (suat da trao), 1 cau ve quy mo, ban do to cac
 * tinh co diem ban, va bang ke theo tinh. Chi nhan so lieu tong hop theo tinh
 * (khong tien, khong ten diem ban) tu server component.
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
  const totalLocations = provinces.reduce((s, p) => s + Number(p.locations), 0);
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
        <figure className="presence-map">
          <VietnamMap data={mapData} variant="paper" pinLabel={(d) => d.province} />
          <figcaption>Tô đỏ: tỉnh thành đang có điểm bán. Màu càng đậm, số suất càng nhiều.</figcaption>
        </figure>

        <table className="ledger">
          <caption className="sr-only">Số điểm bán và suất ăn theo tỉnh thành</caption>
          <thead>
            <tr>
              <th scope="col">Tỉnh thành</th>
              <th scope="col" className="num">
                Điểm bán
              </th>
              <th scope="col" className="num">
                Suất đã trao
              </th>
            </tr>
          </thead>
          <tbody>
            {provinces.map((p) => (
              <tr key={p.province}>
                <th scope="row">{p.province}</th>
                <td className="num mono">{n(p.locations)}</td>
                <td className="num mono">{n(p.portions)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Cộng</th>
              <td className="num mono">{n(totalLocations)}</td>
              <td className="num mono">{n(data.total_portions)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <p className="presence-note">Số liệu lấy trực tiếp từ hệ thống quét suất ăn, cập nhật 5 phút một lần.</p>
    </section>
  );
}
