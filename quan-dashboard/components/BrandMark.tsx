"use client";

import { useId } from "react";

export default function BrandMark({ className = "brand-mark" }: { className?: string }) {
  // Logo xuat hien 2 lan (topbar mobile + sidebar): id gradient phai rieng,
  // neu trung id thi gradient nam trong ban dang display:none se lam ban kia mat mau.
  const uid = useId().replace(/:/g, "");
  return (
    // Logo hoa sen Quy Bong Sen, ve lai bang vector tu anh goc (anh goc mo,
    // dinh nen) de net o moi kich thuoc. Moi canh: xanh o dinh -> trang o goc.
    <svg className={className} viewBox="10 25 475 268" aria-hidden="true">
      <defs>
        <linearGradient
          id={`${uid}-g1`}
          gradientUnits="userSpaceOnUse"
          x1="20"
          y1="113"
          x2="210"
          y2="285"
        >
          <stop offset="0" stopColor="#4fa3d8" />
          <stop offset=".55" stopColor="#7cc4e6" />
          <stop offset="1" stopColor="#eef8fd" />
        </linearGradient>
        <linearGradient
          id={`${uid}-g2`}
          gradientUnits="userSpaceOnUse"
          x1="105"
          y1="180"
          x2="205"
          y2="275"
        >
          <stop offset="0" stopColor="#3f9ad6" />
          <stop offset=".6" stopColor="#7cc6e6" />
          <stop offset="1" stopColor="#e6f5fc" />
        </linearGradient>
        <linearGradient
          id={`${uid}-g3`}
          gradientUnits="userSpaceOnUse"
          x1="195"
          y1="35"
          x2="210"
          y2="285"
        >
          <stop offset="0" stopColor="#4ea6dc" />
          <stop offset=".5" stopColor="#8fcfec" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <linearGradient
          id={`${uid}-g4`}
          gradientUnits="userSpaceOnUse"
          x1="343"
          y1="47"
          x2="245"
          y2="255"
        >
          <stop offset="0" stopColor="#5fb6e3" />
          <stop offset=".6" stopColor="#a4dbf1" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <linearGradient
          id={`${uid}-g5`}
          gradientUnits="userSpaceOnUse"
          x1="318"
          y1="93"
          x2="215"
          y2="282"
        >
          <stop offset="0" stopColor="#3d9bd8" />
          <stop offset=".55" stopColor="#86cbea" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <linearGradient
          id={`${uid}-g6`}
          gradientUnits="userSpaceOnUse"
          x1="475"
          y1="72"
          x2="225"
          y2="286"
        >
          <stop offset="0" stopColor="#3f9ed9" />
          <stop offset=".5" stopColor="#78c1e6" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${uid}-g4)`}
        d="M240 262C228 180 262 96 343 47C354 112 330 192 240 262Z"
      />
      <path
        fill={`url(#${uid}-g3)`}
        d="M210 286C174 242 160 152 171 98C176 70 186 48 195 35C228 62 256 100 259 142C263 200 240 250 210 286Z"
      />
      <path
        fill={`url(#${uid}-g6)`}
        d="M211 287C236 196 318 98 475 72C446 128 384 226 211 287Z"
      />
      <path
        fill={`url(#${uid}-g5)`}
        opacity=".92"
        d="M214 283C188 220 220 140 318 93C326 150 300 222 214 283Z"
      />
      <path
        fill={`url(#${uid}-g1)`}
        opacity=".95"
        d="M214 287C140 284 52 212 20 113C92 140 162 164 177 198C190 228 205 260 214 286Z"
      />
      <path
        fill={`url(#${uid}-g2)`}
        d="M206 278C160 266 116 230 101 179C136 172 166 186 181 211C193 233 201 256 206 278Z"
      />
      {/* Lap khe giua cac goc canh (lo ra tren nen toi cua sidebar). */}
      <ellipse cx="213" cy="281" rx="9" ry="5" fill="#f4fbfe" />
    </svg>
  );
}
