"use client";

import { useEffect, useState } from "react";

const KEY = "petunjuk-pasang-ditutup";

/** iPhone dan iPad tidak pernah menawarkan pemasangan sendiri, jadi caranya ditulis di sini. */
export default function InstallHint() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    // iPad modern mengaku sebagai Mac, bedanya punya layar sentuh.
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    let closed = false;
    try {
      closed = localStorage.getItem(KEY) === "1";
    } catch {}
    setShow(ios && !window.matchMedia("(display-mode: standalone)").matches && !closed);
  }, []);

  if (!show) return null;
  return (
    <section className="install" aria-labelledby="install-title">
      <h2 id="install-title">Pasang di layar depan</h2>
      <ol>
        <li>
          Tekan tombol Bagikan{" "}
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 15V3M8 6.5 12 3l4 3.5M8 10H5v11h14V10h-3" />
          </svg>{" "}
          di Safari.
        </li>
        <li>Pilih “Tambah ke Layar Utama”.</li>
        <li>Buka Lampu dari layar depan, lalu masuk sekali lagi.</li>
      </ol>
      <button
        className="btn soft"
        onClick={() => {
          try {
            localStorage.setItem(KEY, "1");
          } catch {}
          setShow(false);
        }}
      >
        Tutup petunjuk
      </button>
    </section>
  );
}
