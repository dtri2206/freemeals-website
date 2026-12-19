import Image from "next/image";

/**
 * Logo chu "Mi Sai Gon 0vnd" (anh PNG nen trong suot) dat tren 1 the mau kem --
 * logo do/xanh la dam se chim tren nen navy neu dat truc tiep.
 * next/image tu xuat ban WebP/AVIF dung kich thuoc can hien, khong tai ca file goc.
 */
export default function BrandLogo({ className = "", priority = false }: { className?: string; priority?: boolean }) {
  return (
    <span className={`brand-logo ${className}`}>
      <Image
        src="/logo-mi-sai-gon.png"
        alt="Mì Sài Gòn 0đ"
        width={560}
        height={481}
        sizes="(max-width: 760px) 64px, 160px"
        priority={priority}
      />
    </span>
  );
}
