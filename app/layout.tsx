import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import RegisterSW from "@/components/RegisterSW";

// Huruf besar dan terbuka, angka nolnya polos (tidak bercoret).
const font = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font", display: "swap" });

export const metadata: Metadata = {
  title: "Lampu Kos",
  description: "Nyalakan dan matikan lampu kos",
  robots: { index: false, follow: false },
  applicationName: "Lampu Kos",
  // iPhone suka mengubah deretan angka menjadi tautan telepon.
  formatDetection: { telephone: false },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Lampu", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Tanpa "cover", env(safe-area-inset-*) selalu 0 di iPhone.
  viewportFit: "cover",
  themeColor: "#101a3d",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={font.variable}>
      <body>
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
