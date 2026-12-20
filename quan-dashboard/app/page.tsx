import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getPublicOverview } from "@/lib/publicOverview";
import LoginForm from "@/components/LoginForm";
import BrandLogo from "@/components/BrandLogo";
import PublicReport from "@/components/PublicReport";

const n = (v: number) => Number(v).toLocaleString("vi-VN");
function vnDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/**
 * Trang dang nhap = 1 to "bao cao in 2 mau": 3 khoi mau dat sat nhau.
 *  - xanh dam: ban do cham halftone (tinh co suat = vang soi mi)
 *  - giay trang: logo, con so lon, danh sach theo tinh
 *  - vang: o dang nhap cho quan + chu "0đ" (gia cua 1 to mi) that lon
 * Dien thoai xep doc: logo -> dang nhap -> con so -> ban do -> danh sach.
 */
export default async function HomePage() {
  const session = await getSession();
  if (session) redirect("/dashboard");

  // So lieu cong khai (theo tinh, khong tien) -- cache 5 phut tren server.
  const data = await getPublicOverview();

  return (
    <div className="lp">
      <header className="lp-brand">
        <BrandLogo className="lp-logo" priority />
        <span className="lp-brand-text">
          <span className="lp-brand-name">Quỹ Bông Sen</span>
          <span className="lp-brand-sub">Chương trình Mì Sài Gòn 0đ</span>
        </span>
      </header>

      <section className="lp-report" aria-labelledby="lp-title">
        {data ? (
          <>
            <h1 id="lp-title" className="lp-title">
              <span className="lp-line">
                <span className="lp-title-num">{n(data.total_portions)}</span>
              </span>
              <span className="lp-line">
                <span>suất mì 0 đồng</span>
              </span>
            </h1>
            <p className="lp-standfirst">
              đã được trao tại <b>{n(data.active_locations)}&nbsp;điểm bán</b> ở{" "}
              <b>{data.provinces.length}&nbsp;tỉnh thành</b>
              {data.since ? <>, kể từ ngày {vnDate(data.since)}.</> : "."}
            </p>
          </>
        ) : (
          <>
            <h1 id="lp-title" className="lp-title">
              <span className="lp-line">
                <span>Mì Sài Gòn 0 đồng</span>
              </span>
            </h1>
            <p className="lp-standfirst">Chưa tải được số liệu, vui lòng tải lại trang sau ít phút.</p>
          </>
        )}
      </section>

      {data && <PublicReport provinces={data.provinces} />}

      <section className="lp-login" aria-labelledby="lp-login-title">
        <div className="lp-login-inner">
          <h2 id="lp-login-title" className="lp-login-title">
            Đăng nhập
          </h2>
          <p className="lp-login-sub">Dành cho quán đối tác. Dùng mã quán và mật khẩu do quỹ cấp.</p>
          <LoginForm />
          <p className="lp-login-help">Quên mật khẩu? Liên hệ người phụ trách của quỹ.</p>
        </div>
        <p className="lp-price" aria-hidden="true">
          0đ
        </p>
      </section>
    </div>
  );
}
