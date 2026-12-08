import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";

// Be Vietnam Pro: font thiet ke rieng cho tieng Viet (dau ro, can doi) --
// thay Inter + IBM Plex Mono (Plex Mono khong co dau tieng Viet nen chu bi
// lan sang font khac, nhin chap va).
const beVietnam = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "Dashboard Quán — Mì Sài Gòn",
  description: "Theo dõi suất ăn thời gian thực và xuất báo cáo cho quán.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={`h-full antialiased ${beVietnam.variable}`}>
      <body className="min-h-full flex flex-col" style={{ fontFamily: "var(--font-sans), system-ui, sans-serif" }}>
        {children}
      </body>
    </html>
  );
}
