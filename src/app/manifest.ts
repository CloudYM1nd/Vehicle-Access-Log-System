import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ระบบบันทึกรถเข้า-ออกสำนักงาน",
    short_name: "บันทึกรถเข้า-ออก",
    description:
      "ระบบบันทึกรถเข้า-ออกดิจิทัลสำหรับเจ้าหน้าที่ รปภ. ใช้งานไวบนมือถือและแท็บเล็ต",
    start_url: "/check-in",
    display: "standalone",
    background_color: "#f4f6f9",
    theme_color: "#0f172a",
    lang: "th",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
