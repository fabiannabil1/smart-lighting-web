"use client";

import { useEffect, useState, type ReactNode } from "react";

type Waktu = "pagi" | "siang" | "sore" | "malam";

function sekarang(): Waktu {
  const h = new Date().getHours();
  if (h >= 4 && h < 11) return "pagi";
  if (h >= 11 && h < 15) return "siang";
  if (h >= 15 && h < 18) return "sore";
  return "malam";
}

/** Bingkai semua halaman: langit sesuai jam di atas, lalu konten. */
export default function Page({ title, subtitle, action, children }: {
  title?: string;
  subtitle: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const [waktu, setWaktu] = useState<Waktu | null>(null);
  useEffect(() => {
    setWaktu(sekarang());
    const t = setInterval(() => setWaktu(sekarang()), 60_000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className={`scene ${waktu ?? "malam"}`}>
      <header className="sky">
        <span className="orb" aria-hidden="true" />
        <span className="palm" aria-hidden="true" />
        <div className="sky-text">
          <h1>{title ?? (waktu ? `Selamat ${waktu}` : "Lampu Kos")}</h1>
          <p role="status">{subtitle}</p>
          {action}
        </div>
      </header>
      <div className="content">{children}</div>
    </div>
  );
}
