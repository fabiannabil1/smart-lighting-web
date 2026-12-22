"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const MESSAGES: Record<string, string> = {
  invalid_password: "Kata sandi salah. Coba ketik ulang dengan teliti.",
  too_many_attempts: "Terlalu banyak percobaan. Coba lagi dalam 15 menit.",
  server_not_configured: "Server belum dikonfigurasi (DASH_PASSWORD_HASH).",
};

export default function LoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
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
      setError(MESSAGES[data.error ?? ""] ?? "Login gagal.");
    } catch {
      setError("Tidak bisa menghubungi server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <form onSubmit={submit} className="login-card">
        <h1>Lampu Rumah</h1>
        <p className="muted">Ketik kata sandi, lalu tekan Masuk.</p>
        <label htmlFor="pw" className="field-label">
          Kata sandi
        </label>
        <input
          id="pw"
          type={show ? "text" : "password"}
          autoComplete="current-password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <label className="check">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
          Tampilkan kata sandi
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" className="btn big primary" disabled={busy || !password}>
          {busy ? "Memeriksa…" : "Masuk"}
        </button>
      </form>
    </main>
  );
}
