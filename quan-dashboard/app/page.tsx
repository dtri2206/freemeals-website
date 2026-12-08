import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import LoginForm from "@/components/LoginForm";
import BrandMark from "@/components/BrandMark";

export default async function HomePage() {
  const session = await getSession();
  if (session) redirect("/dashboard");

  return (
    <div className="login-shell">
      {/* Ben trai (may tinh) / dai tren cung (dien thoai): cung tong navy voi sidebar dashboard. */}
      <aside className="login-aside">
        <div className="login-brand">
          <BrandMark />
          <span className="brand-text">
            <span className="brand-name">Mì Sài Gòn 0đ</span>
            <span className="brand-sub">Quỹ Bông Sen</span>
          </span>
        </div>

        <div className="login-hero">
          <BrandMark className="login-lotus" />
          <h1 className="login-hero-title">Dashboard quán</h1>
          <p className="login-hero-text">
            Theo dõi suất ăn trong ngày, xem thống kê và xuất báo cáo cho từng điểm bán của chương trình.
          </p>
        </div>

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
