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
import { LAMPS, areaOf, isDefaultLabel, jam, lampName } from "@/lib/rooms";
import Page from "./Page";
import ScheduleModal, { type ModalResult } from "./ScheduleModal";
import Spot from "./Spot";

const PENDING_TIMEOUT_MS = 5000;

type Toast = { id: number; kind: "info" | "warn" | "error"; text: string };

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
  const [tab, setTab] = useState<"lampu" | "jadwal">("lampu");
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
    } catch {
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
    const labelChanged = r.label !== "" && r.label !== current?.label;

    if (schedChanged) {
      try {
        await publish(topics.sched(id, ch), schedPayload(sched), { qos: 1, retain: true });
      } catch {
        toast("error", "Jadwal belum tersimpan. Periksa internet lalu coba lagi.");
        return false;
      }
      try {
        await api("/api/sched", { method: "POST", body: JSON.stringify({ device_id: id, ch, ...sched }) });
        setConfig((c) => (c ? { ...c, [key]: { ...(c[key] ?? { label: key }), ...sched } } : c));
        toast("info", "Jadwal tersimpan.");
      } catch {
        toast("warn", "Jadwal sudah masuk ke lampu, tapi salinannya di Google Sheet gagal disimpan.");
      }
    }

    if (labelChanged) {
      try {
        await api("/api/label", { method: "POST", body: JSON.stringify({ device_id: id, ch, label: r.label }) });
        setConfig((c) => (c ? { ...c, [key]: { ...(c[key] ?? sched), label: r.label } } : c));
        if (!schedChanged) toast("info", "Nama lampu tersimpan.");
      } catch {
        toast("error", "Nama lampu belum tersimpan. Coba lagi sebentar.");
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
      toast("info", `${n} jadwal sudah diambil ulang.`);
    } catch {
      toast("error", "Jadwal gagal diambil ulang. Coba lagi sebentar.");
    } finally {
      setSyncing(false);
    }
  }

  async function logout() {
    await fetch("/api/logout", { method: "POST" }).catch(() => undefined);
    window.location.href = "/login";
  }

  const onCount = lampsOn().length;
  const editingKey = editing ? chKey(editing.id, editing.ch) : "";

  const lamps = LAMPS.map((l) => {
    const key = chKey(l.id, l.ch);
    return { ...l, key, label: lampName(config?.[key]?.label, l.n), sched: live.sched[key] ?? config?.[key] };
  });

  let summary = onCount === 0 ? "Semua lampu mati" : `${onCount} lampu menyala`;
  if (status === "offline") summary = "Tidak ada sambungan. Periksa internet HP.";
  else if (!connected) summary = "Menyambungkan ke lampu…";

  return (
    <>
      <Page
        title={tab === "lampu" ? undefined : "Jadwal lampu"}
        subtitle={tab === "lampu" ? summary : "Lampu menyala dan mati sendiri pada jam ini."}
        action={
          tab === "lampu" && connected && onCount > 0 ? (
            <button className={`btn all-off ${confirmAllOff ? "confirm" : ""}`} onClick={allOff}>
              {confirmAllOff ? "Yakin? Tekan sekali lagi" : "Matikan semua"}
            </button>
          ) : null
        }
      >
        {configError && (
          <p className="notice">Nama dan jadwal lampu belum bisa dimuat. Lampu tetap bisa dinyalakan dan dimatikan.</p>
        )}

        {tab === "lampu" ? (
          <main className="spots">
                  {lamps.map(({ id, ch, n, key, label, sched }) => {
                    const isOn = live.state[key] === "ON";
                    return (
                      <Spot
                        key={key}
                        label={label}
                        area={areaOf(label, n)}
                        on={isOn}
                        reachable={connected && live.online[id] === true}
                        connected={connected}
                        busy={!!pending[key]}
                        failed={!!failed[key]}
                        hours={sched?.en && sched.on !== sched.off ? `${jam(sched.on)}–${jam(sched.off)}` : ""}
                        onPress={() => setLamp(id, ch, isOn ? "OFF" : "ON")}
                      />
                    );
                  })}
          </main>
        ) : (
          <main>
                <ul className="hours">
                  {lamps.map(({ id, ch, n, key, label, sched }) => {
                    const active = !!sched?.en && sched.on !== sched.off;
                    const outOfSync = !!config && connected && !schedEqual(live.sched[key], config[key]);
                    return (
                      <li key={key}>
                        <button className="hour-row" onClick={() => setEditing({ id, ch })}>
                          <img src={`/art/${areaOf(label, n)}-${active ? "nyala" : "mati"}.webp`} alt="" width={60} height={70} />
                          <span className="hour-text">
                            <span className="hour-name">{label}</span>
                            <span>{active ? `Nyala ${jam(sched!.on)}–${jam(sched!.off)}` : "Tidak pakai jadwal"}</span>
                            {outOfSync && active && <span className="hour-warn">Belum masuk ke lampu. Ubah lalu simpan lagi.</span>}
                          </span>
                          <span className="hour-edit">Ubah</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
            <div className="extras">
              <button className="btn quiet" onClick={syncFromSheet} disabled={!connected || syncing}>
                {syncing ? "Mengambil jadwal…" : "Ambil ulang jadwal"}
              </button>
              <button className="btn quiet" onClick={logout}>
                Keluar
              </button>
            </div>
          </main>
        )}
      </Page>

      <nav className="tabs" aria-label="Halaman">
        {(["lampu", "jadwal"] as const).map((t) => (
          <button
            key={t}
            aria-current={tab === t ? "page" : undefined}
            onClick={() => {
              setTab(t);
              window.scrollTo(0, 0);
            }}
          >
            <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {t === "lampu" ? <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3Z" /> : <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7.5V12l3.5 2" />}
            </svg>
            {t === "lampu" ? "Lampu" : "Jadwal"}
          </button>
        ))}
      </nav>

      {editing && (
        <ScheduleModal
          title={lampName(config?.[editingKey]?.label, LAMPS.find((l) => l.id === editing.id && l.ch === editing.ch)!.n)}
          initial={{
            ...(live.sched[editingKey] ?? config?.[editingKey] ?? { en: false, on: "18:00", off: "05:00" }),
            label: isDefaultLabel(config?.[editingKey]?.label) ? "" : config![editingKey].label,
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
    </>
  );
}
