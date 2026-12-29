"use client";

import { useEffect, useState, type ReactNode } from "react";
import House, { type Jendela, type Waktu } from "./House";

function sekarang(): Waktu {
  const h = new Date().getHours();
  if (h >= 4 && h < 11) return "pagi";
  if (h >= 11 && h < 15) return "siang";
  if (h >= 15 && h < 18) return "sore";
  return "malam";
}

// Sama dengan --sky-a di globals.css, untuk warna bilah status HP.
const LANGIT: Record<Waktu, string> = { pagi: "#8fd0ea", siang: "#6fc1ea", sore: "#f7b267", malam: "#101a3d" };

/** Bingkai semua halaman: langit sesuai jam dan rumah kos di atas, dinding cat biru di bawah. */
export default function Page({ title, subtitle, action, jendela, children }: {
  title: string;
  subtitle: string;
  action?: ReactNode;
  jendela?: Jendela[];
  children: ReactNode;
}) {
  const [waktu, setWaktu] = useState<Waktu>("malam");
  useEffect(() => {
    const tick = () => setWaktu(sekarang());
    tick();
    const t = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", LANGIT[waktu]);
    document.documentElement.style.background = LANGIT[waktu];
  }, [waktu]);

  return (
    // onTouchStart kosong: tanpa ini Safari iPhone tidak menjalankan gaya :active saat tombol ditekan.
    <div className={`page ${waktu}`} onTouchStart={() => undefined}>
      <header className={`head ${jendela ? "with-house" : ""}`}>
        <span className="orb" aria-hidden="true" />
        <span className="stars" aria-hidden="true" />
        <h1>{title}</h1>
        <p role="status">{subtitle}</p>
        {action}
        {jendela && (
          <div className="yard">
            <span className="palm" aria-hidden="true" />
            <House jendela={jendela} waktu={waktu} />
          </div>
        )}
      </header>
      <div className="content">{children}</div>
    </div>
  );
}
