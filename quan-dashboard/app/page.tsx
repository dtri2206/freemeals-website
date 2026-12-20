import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getPublicOverview } from "@/lib/publicOverview";
import LoginForm from "@/components/LoginForm";
import BrandLogo from "@/components/BrandLogo";
import PresenceMap from "@/components/PresenceMap";

const n = (v: number) => Number(v).toLocaleString("vi-VN");
function vnDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/**
 * Trang dang nhap: o dang nhap la chinh (nen trang, ben trai); ban do cac noi
 * da co quan di kem tren 1 tam xanh nhat bo goc ben phai. Dien thoai: chi o dang
 * nhap + 1 dong so lieu tong o duoi (an ban do cho gon).
 */
export default async function HomePage() {
  const session = await getSession();
  if (session) redirect("/dashboard");

  // So lieu cong khai (theo tinh, khong tien) -- cache 5 phut tren server.
  const data = await getPublicOverview();

  return (
    <div className="auth">
      <main className="auth-side">
        <header className="auth-brand">
          <BrandLogo className="auth-logo" priority />
          <span className="auth-brand-text">
            <span className="auth-brand-name">Quỹ Bông Sen</span>
            <span className="auth-brand-sub">Chương trình Mì Sài Gòn 0đ</span>
          </span>
        </header>

        <div className="auth-form">
          <h1 className="auth-title">Đăng nhập</h1>
          <p className="auth-sub">Dành cho quán đối tác. Dùng mã quán và mật khẩu do quỹ cấp.</p>
          <LoginForm />
          <p className="auth-help">Quên mật khẩu? Liên hệ người phụ trách của quỹ.</p>
        </div>
      </main>

      {data && data.provinces.length > 0 && (
        <aside className="auth-map" aria-labelledby="auth-map-title">
          <div className="auth-map-head">
            <h2 id="auth-map-title">Đã có mặt ở {data.provinces.length} tỉnh thành</h2>
            <p className="auth-map-total">
              {n(data.total_portions)} suất · {n(data.active_locations)} điểm bán
            </p>
            {data.since && <p>Mì Sài Gòn 0 đồng, từ ngày {vnDate(data.since)}</p>}
          </div>
          <PresenceMap provinces={data.provinces} total={data.total_portions} locations={data.active_locations} />
        </aside>
      )}
    </div>
  );
}
