import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ระบบบันทึกรถเข้า-ออก | Vehicle Access Log System",
  description:
    "ระบบบันทึกรถเข้า-ออกสำนักงานสำหรับเจ้าหน้าที่ รปภ. แบบดิจิทัล รองรับ PDPA และติดตั้งบน VM ภายในองค์กร",
  icons: {
    icon: "/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#0f172a",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
