import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getPublicOverview } from "@/lib/publicOverview";
import LoginForm from "@/components/LoginForm";
import BrandLogo from "@/components/BrandLogo";
import PublicPresence from "@/components/PublicPresence";

export default async function HomePage() {
  const session = await getSession();
  if (session) redirect("/dashboard");

  // So lieu cong khai (theo tinh, khong tien) -- cache 5 phut tren server.
  const presence = await getPublicOverview();

  return (
    <div className="login-shell">
      {/* May tinh: cot trai navy (logo + ban do cong khai).
          Dien thoai: logo o dai tren, form, roi ban do o duoi (xem CSS order). */}
      <aside className="login-aside">
        <div className="login-brand">
          <BrandLogo className="brand-logo-login" priority />
          <span className="brand-text">
            <span className="brand-name">Quỹ Bông Sen</span>
            <span className="brand-sub">Chương trình từ thiện Mì Sài Gòn 0đ</span>
          </span>
        </div>

        <PublicPresence data={presence} />

        <p className="login-aside-foot">Chương trình từ thiện Mì Sài Gòn 0đ &copy; 2026</p>
      </aside>

      <main className="login-main">
        <div className="login-panel">
          <h2 className="login-title">Đăng nhập</h2>
          <p className="login-sub">
            <span className="login-sub-app">Dashboard quán · </span>
            Dùng mã quán và mật khẩu do quỹ cấp.
          </p>
          <LoginForm />
          <p className="login-help">Quên mật khẩu? Vui lòng liên hệ người phụ trách của quỹ.</p>
        </div>
      </main>
    </div>
  );
}
