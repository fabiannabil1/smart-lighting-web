import type { Metadata, Viewport } from "next";
import { Lexend } from "next/font/google";
import "./globals.css";
import RegisterSW from "@/components/RegisterSW";

// Lexend dirancang untuk memudahkan membaca, dan angka nolnya polos (tidak bercoret).
const font = Lexend({ subsets: ["latin"], variable: "--font", display: "swap" });

export const metadata: Metadata = {
  title: "Lampu Kos",
  description: "Nyalakan dan matikan lampu kos",
  robots: { index: false, follow: false },
  applicationName: "Lampu Kos",
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Lampu", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1f6460",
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
