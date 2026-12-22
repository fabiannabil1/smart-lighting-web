"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMqtt, type MqttCred } from "@/lib/mqtt";
import {
  CHANNELS,
  NODE_IDS,
  chKey,
  schedEqual,
  schedPayload,
  topics,
  type ChannelConfig,
  type Sched,
} from "@/lib/nodes";
import ScheduleModal, { type ModalResult } from "./ScheduleModal";

const PENDING_TIMEOUT_MS = 5000;

type Toast = { id: number; kind: "info" | "warn" | "error"; text: string };

function nodeName(id: string) {
  return `Kelompok Lampu ${Number(id.replace(/\D/g, "")) || id}`;
}

function Bulb() {
  return (
    <svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true">
      <path
        d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3Z"
        fill="currentColor"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

async function api<T = { ok: boolean; error?: string }>(path: string, init?: RequestInit) {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  if (res.status === 401) {
    window.location.href = "/login";
    throw new Error("unauthorized");
  }
  const data = (await res.json().catch(() => ({ ok: false, error: `http_${res.status}` }))) as T & {
    ok: boolean;
    error?: string;
  };
  if (!res.ok || !data.ok) throw new Error(data.error || `http_${res.status}`);
  return data;
}

export default function Dashboard() {
  const [cred, setCred] = useState<MqttCred | null>(null);
  const [config, setConfig] = useState<Record<string, ChannelConfig> | null>(null);
  const [configError, setConfigError] = useState("");
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<{ id: string; ch: number } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirmAllOff, setConfirmAllOff] = useState(false);
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const { status, live, publish, onState } = useMqtt(cred);
  const connected = status === "connected";

  const toast = useCallback((kind: Toast["kind"], text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => (t.some((x) => x.text === text) ? t : [...t, { id, kind, text }]));
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "info" ? 5000 : 9000);
  }, []);

  // Muat halaman: config dari Sheet dan kredensial MQTT secara paralel.
  useEffect(() => {
    api<{ ok: boolean; config: Record<string, ChannelConfig> }>("/api/config")
      .then((d) => setConfig(d.config))
      .catch((e: Error) => setConfigError(e.message));
    api<MqttCred & { ok: boolean }>("/api/mqtt-cred")
      .then((d) => setCred({ url: d.url, username: d.username, password: d.password, topicRoot: d.topicRoot }))
      .catch((e: Error) => toast("error", e.message === "unauthorized" ? "Sesi habis, silakan masuk lagi." : "Tidak bisa terhubung ke server lampu."));
  }, [toast]);

  // `state` diterima -> tombol keluar dari status pending.
  useEffect(
    () =>
      onState((key) => {
        if (timers.current[key]) {
          clearTimeout(timers.current[key]);
          delete timers.current[key];
        }
        setPending((p) => (p[key] ? { ...p, [key]: false } : p));
        setFailed((f) => (f[key] ? { ...f, [key]: false } : f));
      }),
    [onState],
  );

  useEffect(() => {
    const t = timers.current;
    return () => {
      Object.values(t).forEach(clearTimeout);
      if (confirmTimer.current) clearTimeout(confirmTimer.current);
    };
  }, []);

  // Kirim ON/OFF eksplisit (bukan TOGGLE) agar tombol selalu melakukan apa yang tertulis.
  async function setLamp(id: string, ch: number, want: "ON" | "OFF") {
    const key = chKey(id, ch);
    if (pending[key]) return;
    setPending((p) => ({ ...p, [key]: true }));
    setFailed((f) => ({ ...f, [key]: false }));
    try {
      await publish(topics.set(id, ch), want, { qos: 1, retain: false });
    } catch (e) {
      setPending((p) => ({ ...p, [key]: false }));
      setFailed((f) => ({ ...f, [key]: true }));
      toast("error", "Perintah tidak terkirim. Periksa internet lalu coba lagi.");
      return;
    }
    timers.current[key] = setTimeout(() => {
      delete timers.current[key];
      setPending((p) => ({ ...p, [key]: false }));
      setFailed((f) => ({ ...f, [key]: true }));
    }, PENDING_TIMEOUT_MS);

    const before = live.state[key];
    fetch("/api/log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ device_id: id, ch, event: want === "ON" ? "on" : "off", value: before ? `from ${before}` : "" }),
      keepalive: true,
    }).catch(() => undefined);
  }

  function lampsOn() {
    const out: { id: string; ch: number }[] = [];
    for (const id of NODE_IDS)
      for (const ch of CHANNELS) if (live.state[chKey(id, ch)] === "ON" && live.online[id] === true) out.push({ id, ch });
    return out;
  }

  // Dua langkah: tekan sekali untuk minta konfirmasi, tekan lagi untuk menjalankan.
  function allOff() {
    if (!confirmAllOff) {
      setConfirmAllOff(true);
      if (confirmTimer.current) clearTimeout(confirmTimer.current);
      confirmTimer.current = setTimeout(() => setConfirmAllOff(false), 5000);
      return;
    }
    if (confirmTimer.current) clearTimeout(confirmTimer.current);
    setConfirmAllOff(false);
    const list = lampsOn();
    list.forEach(({ id, ch }) => void setLamp(id, ch, "OFF"));
    if (list.length) toast("info", `Mematikan ${list.length} lampu…`);
  }

  async function saveModal(id: string, ch: number, r: ModalResult) {
    const key = chKey(id, ch);
    const current = config?.[key];
    const sched: Sched = { en: r.en, on: r.on, off: r.off };
    const schedChanged = !schedEqual(live.sched[key], sched) || !schedEqual(current, sched);
    const labelChanged = r.label !== (current?.label ?? "");

    if (schedChanged) {
      try {
        await publish(topics.sched(id, ch), schedPayload(sched), { qos: 1, retain: true });
      } catch (e) {
        toast("error", `Jadwal tidak terkirim: ${(e as Error).message}`);
        return false;
      }
      try {
        await api("/api/sched", { method: "POST", body: JSON.stringify({ device_id: id, ch, ...sched }) });
        setConfig((c) => (c ? { ...c, [key]: { ...(c[key] ?? { label: key }), ...sched } } : c));
        toast("info", "Jadwal tersimpan.");
      } catch {
        toast("warn", "Jadwal tersimpan di perangkat, tapi gagal backup ke Sheet.");
      }
    }

    if (labelChanged) {
      try {
        await api("/api/label", { method: "POST", body: JSON.stringify({ device_id: id, ch, label: r.label }) });
        setConfig((c) => (c ? { ...c, [key]: { ...(c[key] ?? sched), label: r.label } } : c));
        if (!schedChanged) toast("info", "Label tersimpan.");
      } catch (e) {
        toast("error", `Label gagal disimpan: ${(e as Error).message}`);
        return false;
      }
    }
    return true;
  }

  async function syncFromSheet() {
    setSyncing(true);
    try {
      const d = await api<{ ok: boolean; config: Record<string, ChannelConfig> }>("/api/config?fresh=1");
      setConfig(d.config);
      setConfigError("");
      let n = 0;
      for (const id of NODE_IDS) {
        for (const ch of CHANNELS) {
          const c = d.config[chKey(id, ch)];
          if (!c) continue;
          await publish(topics.sched(id, ch), schedPayload(c), { qos: 1, retain: true });
          n++;
        }
      }
      toast("info", `${n} jadwal sudah diperbarui dari Sheet.`);
    } catch (e) {
      toast("error", "Gagal memperbarui jadwal dari Sheet.");
    } finally {
      setSyncing(false);
    }
  }

  async function logout() {
    await fetch("/api/logout", { method: "POST" }).catch(() => undefined);
    window.location.href = "/login";
  }

  const onCount = Object.values(live.state).filter((s) => s === "ON").length;
  const editingKey = editing ? chKey(editing.id, editing.ch) : "";

  return (
    <div className="shell">
      <header className="topbar">
        <h1>Lampu Rumah</h1>
        <p className="summary">
          {onCount === 0 ? "Semua lampu sedang mati" : `${onCount} lampu sedang menyala`}
        </p>
        {onCount > 0 && (
          <button className={`btn big ${confirmAllOff ? "danger" : "dark"}`} onClick={allOff} disabled={!connected}>
            {confirmAllOff ? "Yakin? Tekan sekali lagi" : "Matikan semua lampu"}
          </button>
        )}
      </header>

      {status !== "connected" && (
        <p className={`banner ${status === "offline" ? "err" : "warn"}`} role="status">
          {status === "offline"
            ? "Aplikasi tidak terhubung ke lampu. Periksa internet HP, lalu tunggu sebentar."
            : "Sedang menghubungkan ke lampu, mohon tunggu…"}
        </p>
      )}

      {configError && (
        <p className="banner warn">
          Nama lampu dan jadwal belum bisa dimuat. Lampu tetap bisa dinyalakan dan dimatikan.
        </p>
      )}

      <main className="grid">
        {NODE_IDS.map((id) => {
          const online = live.online[id] === true;
          const anyOn = CHANNELS.some((ch) => live.state[chKey(id, ch)] === "ON");
          return (
            <section key={id} className={`card ${online ? "" : "is-offline"} ${anyOn ? "has-on" : ""}`}>
              <div className="card-head">
                <h2>{nodeName(id)}</h2>
                {!online && <span className="status off">Tidak terhubung</span>}
              </div>

              <div className="lamps">
                {CHANNELS.map((ch) => {
                  const key = chKey(id, ch);
                  const cfg = config?.[key];
                  const brokerSched = live.sched[key];
                  const shown = brokerSched ?? cfg;
                  const isOn = live.state[key] === "ON";
                  const outOfSync = !!config && connected && !schedEqual(brokerSched, cfg);
                  const label = cfg?.label || `Lampu ${ch}`;
                  const hasSched = !!shown?.en && shown.on !== shown.off;
                  const busy = !!pending[key];
                  const canPress = online && connected && !busy;

                  let stateText = isOn ? "Menyala" : "Mati";
                  if (!online) stateText = "Tidak terhubung";
                  else if (busy) stateText = isOn ? "Sedang mematikan…" : "Sedang menyalakan…";
                  else if (failed[key]) stateText = "Tidak merespons";

                  return (
                    <div key={ch} className={`lamp ${isOn ? "on" : ""} ${failed[key] ? "failed" : ""}`}>
                      <button
                        className={`lamp-main ${busy ? "pending" : ""}`}
                        aria-pressed={isOn}
                        aria-label={`${label}, sekarang ${isOn ? "menyala" : "mati"}. Tekan untuk ${isOn ? "mematikan" : "menyalakan"}.`}
                        disabled={!canPress}
                        onClick={() => setLamp(id, ch, isOn ? "OFF" : "ON")}
                      >
                        <span className="bulb">
                          <Bulb />
                        </span>
                        <span className="lamp-label">{label}</span>
                        <span className="lamp-state">{stateText}</span>
                        {online && !busy && (
                          <span className="lamp-hint">Tekan untuk {isOn ? "mematikan" : "menyalakan"}</span>
                        )}
                      </button>
                      <button className="lamp-sched" onClick={() => setEditing({ id, ch })} aria-label={`Atur jadwal ${label}`}>
                        <ClockIcon />
                        <span>
                          {hasSched ? `${shown!.on} – ${shown!.off}` : "Atur jadwal"}
                          {outOfSync && <span className="note warn"> (belum tersimpan)</span>}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </main>

      <footer className="footer">
        <button className="btn" onClick={syncFromSheet} disabled={!connected || syncing}>
          {syncing ? "Memperbarui jadwal…" : "Ambil ulang jadwal dari Sheet"}
        </button>
        <button className="btn" onClick={logout}>
          Keluar dari aplikasi
        </button>
      </footer>

      {editing && (
        <ScheduleModal
          title={`${nodeName(editing.id)} · ${config?.[editingKey]?.label || `Lampu ${editing.ch}`}`}
          initial={{
            label: config?.[editingKey]?.label ?? "",
            ...(live.sched[editingKey] ?? config?.[editingKey] ?? { en: false, on: "18:00", off: "05:00" }),
          }}
          sheet={config?.[editingKey]}
          canSaveSched={connected && live.online[editing.id] === true}
          canSaveLabel={!!config}
          onClose={() => setEditing(null)}
          onSave={async (r) => {
            const ok = await saveModal(editing.id, editing.ch, r);
            if (ok) setEditing(null);
          }}
        />
      )}

      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
