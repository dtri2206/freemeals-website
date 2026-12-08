import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // App này toàn bộ là dynamic (session cookie, dữ liệu realtime) -- không
  // có trang nào cần prerender tĩnh, nên tắt Cache Components/PPR cho đơn giản.
  // Moi API tra du lieu rieng theo cookie dang nhap -> cam moi tang trung gian
  // (CDN, proxy, trinh duyet) luu lai, tranh tai khoan nay thay du lieu tai khoan kia.
  async headers() {
    return [
      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0" }],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
