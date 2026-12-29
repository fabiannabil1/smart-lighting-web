"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Page from "@/components/Page";

const MESSAGES: Record<string, string> = {
  invalid_password: "Kata sandi salah. Coba ketik ulang dengan teliti.",
  too_many_attempts: "Terlalu banyak percobaan. Coba lagi dalam 15 menit.",
  server_not_configured: "Aplikasi belum selesai dipasang. Hubungi yang memasang lampu.",
};

export default function LoginPage() {
  const router = useRouter();
  // Dibaca langsung dari isian: isi otomatis iPhone bisa terjadi sebelum halaman siap,
  // sehingga perubahan lewat onChange tidak pernah terdengar.
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const password = input.current?.value ?? "";
    if (!password) {
      setError("Ketik kata sandi dulu.");
      input.current?.focus();
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.ok && data.ok) {
        router.replace("/");
        router.refresh();
        return;
      }
      setError(MESSAGES[data.error ?? ""] ?? "Belum bisa masuk. Coba lagi.");
    } catch {
      setError("Tidak ada sambungan. Periksa internet HP.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Lampu Kos" subtitle="Masukkan kata sandi untuk membuka.">
      <form onSubmit={submit} className="login">
        <img src="/art/gerbang-nyala.webp" alt="" width={480} height={560} />
        <label htmlFor="pw" className="field-label">
          Kata sandi
        </label>
        <input
          id="pw"
          type={show ? "text" : "password"}
          autoComplete="current-password"
          autoCapitalize="none"
          autoCorrect="off"
          enterKeyHint="go"
          autoFocus
          ref={input}
        />
        <label className="check">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
          Tampilkan kata sandi
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? "Memeriksa…" : "Masuk"}
        </button>
      </form>
    </Page>
  );
}
