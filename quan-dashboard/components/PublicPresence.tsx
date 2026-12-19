"use client";

import VietnamMap from "@/components/VietnamMap";
import type { PublicOverview } from "@/lib/publicOverview";

function vnDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/**
 * Khoi CONG KHAI o trang dang nhap: chuong trinh da co mat o nhung tinh nao,
 * moi tinh bao nhieu diem ban / suat an. Chi nhan so lieu tong hop theo tinh
 * (khong tien, khong ten diem ban) tu server component.
 */
export default function PublicPresence({ data }: { data: PublicOverview | null }) {
  if (!data) {
    return (
      <section className="presence" aria-label="Chương trình đã có mặt tại">
        <p className="presence-kicker">Mì Sài Gòn 0đ · Quỹ Bông Sen</p>
        <h1 className="presence-title">Dashboard quán</h1>
        <p className="presence-note">Chưa tải được bản đồ, vui lòng tải lại trang sau ít phút.</p>
      </section>
    );
  }

  const provinces = data.provinces;
  const mapData = provinces.map((p) => ({ province: p.province, portions: p.portions, locations: p.locations }));

  return (
    <section className="presence" aria-label="Chương trình đã có mặt tại">
      <p className="presence-kicker">Mì Sài Gòn 0đ đã có mặt tại</p>

      <dl className="presence-stats">
        <div>
          <dt>Tỉnh / thành</dt>
          <dd className="mono">{provinces.length}</dd>
        </div>
        <div>
          <dt>Điểm bán</dt>
          <dd className="mono">{data.active_locations}</dd>
        </div>
        <div>
          <dt>Suất ăn đã trao</dt>
          <dd className="mono">{Number(data.total_portions).toLocaleString("vi-VN")}</dd>
        </div>
      </dl>

      <div className="presence-body">
        <div className="presence-map">
          <VietnamMap
            data={mapData}
            variant="dark"
            pinLabel={(d) => `${d.province} · ${d.locations ?? 0} điểm`}
          />
        </div>
        <ul className="presence-list">
          {provinces.map((p) => (
            <li key={p.province}>
              <span className="presence-prov">{p.province}</span>
              <span className="presence-meta">
                <span className="mono">{p.locations}</span> điểm bán ·{" "}
                <span className="mono">{Number(p.portions).toLocaleString("vi-VN")}</span> suất
              </span>
            </li>
          ))}
        </ul>
      </div>

      <p className="presence-note">
        {data.since ? `Số liệu từ ${vnDate(data.since)} đến nay · ` : ""}cập nhật mỗi 5 phút
      </p>
    </section>
  );
}
