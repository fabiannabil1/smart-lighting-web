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
  type RelayState,
  type Sched,
} from "@/lib/nodes";
import { LAMPS, areaOf, isDefaultLabel, jam, lampName } from "@/lib/rooms";
import InstallHint from "./InstallHint";
import Page from "./Page";
import ScheduleModal, { type ModalResult } from "./ScheduleModal";
import Spot from "./Spot";
import Track from "./Track";

/** Selama ini lampu boleh belum menjawab. Lewat dari itu, tampilan kembali ke status aslinya. */
const PENDING_TIMEOUT_MS = 4000;

type Toast = { id: number; kind: "info" | "warn" | "error"; text: string };

function without<T>(rec: Record<string, T>, k: string) {
  if (!(k in rec)) return rec;
  const next = { ...rec };
  delete next[k];
  return next;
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
  // Status yang diminta tapi belum dijawab lampu. Langsung ditampilkan supaya saklar terasa tanpa jeda.
  const [wanted, setWanted] = useState<Record<string, RelayState>>({});
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<{ id: string; ch: number } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [tab, setTab] = useState<"lampu" | "jadwal">("lampu");
  const [now, setNow] = useState<Date | null>(null);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  /** Permintaan terakhir per lampu, dan berapa jawaban yang masih ditunggu (satu untuk tiap ketukan). */
  const waiting = useRef<Record<string, { want: RelayState; left: number }>>({});
  const seen = useRef<Record<string, RelayState>>({});
  const silent = useRef<string[]>([]);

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

  /** Berhenti menunggu satu lampu; sesudahnya yang tampil adalah status aslinya. */
  const settle = useCallback((key: string) => {
    clearTimeout(timers.current[key]);
    delete timers.current[key];
    delete waiting.current[key];
    setWanted((w) => without(w, key));
  }, []);

  // Lampu menjawab sekali untuk tiap perintah. Kalau saklarnya diketuk berkali-kali, tunggu jawaban
  // terakhir dulu, supaya jawaban ketukan sebelumnya tidak membuat saklarnya berkedip.
  useEffect(
    () =>
      onState((key, value) => {
        seen.current[key] = value;
        const w = waiting.current[key];
        if (w && --w.left > 0) return;
        if (w) settle(key);
        setFailed((f) => (f[key] ? { ...f, [key]: false } : f));
      }),
    [onState, settle],
  );

  useEffect(() => {
    const t = timers.current;
    return () => Object.values(t).forEach(clearTimeout);
  }, []);

  // Jam untuk garis merah di halaman jadwal. Dihitung ulang saat aplikasi dibuka lagi,
  // karena iPhone menghentikan timer selama aplikasi di latar belakang.
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const t = setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  /** Status yang ditampilkan: permintaan terakhir kalau belum dijawab, selain itu status asli lampu. */
  const shown = (key: string) => wanted[key] ?? live.state[key];

  // Kirim ON/OFF eksplisit (bukan TOGGLE) agar tombol selalu melakukan apa yang tertulis.
  async function setLamp(id: string, ch: number, want: RelayState) {
    const key = chKey(id, ch);
    const before = shown(key);
    waiting.current[key] = { want, left: (waiting.current[key]?.left ?? 0) + 1 };
    setWanted((w) => ({ ...w, [key]: want }));
    setFailed((f) => (f[key] ? { ...f, [key]: false } : f));
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(() => {
      settle(key);
      if (seen.current[key] === want) return; // ada jawaban yang hilang di jalan, tapi lampunya sudah benar
      setFailed((f) => ({ ...f, [key]: true }));
      noAnswer(key);
    }, PENDING_TIMEOUT_MS);

    try {
      await publish(topics.set(id, ch), want, { qos: 1, retain: false });
    } catch {
      if (waiting.current[key]?.want !== want) return; // sudah ditekan lagi, atau sudah dianggap gagal
      settle(key);
      setFailed((f) => ({ ...f, [key]: true }));
      toast("error", "Perintah tidak terkirim. Periksa internet lalu coba lagi.");
      return;
    }

    fetch("/api/log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ device_id: id, ch, event: want === "ON" ? "on" : "off", value: before ? `from ${before}` : "" }),
      keepalive: true,
    }).catch(() => undefined);
  }

  /** Lampu yang tidak menjawab dikumpulkan sebentar, supaya "Hidupkan semua" tidak memunculkan 14 pesan. */
  function noAnswer(key: string) {
    silent.current.push(key);
    if (silent.current.length > 1) return;
    setTimeout(() => {
      const keys = silent.current.splice(0);
      const lamp = LAMPS.find((l) => chKey(l.id, l.ch) === keys[0])!;
      const who = keys.length === 1 ? lampName(config?.[keys[0]]?.label, lamp.n) : `${keys.length} lampu`;
      toast("error", `${who} tidak menjawab, saklarnya dikembalikan.`);
    }, 150);
  }

  /** Lampu tersambung yang masih perlu perintah `want`. */
  function targets(want: RelayState) {
    return LAMPS.filter(({ id, ch }) => live.online[id] === true && (shown(chKey(id, ch)) === "ON") !== (want === "ON"));
  }

  function setAll(want: RelayState) {
    targets(want).forEach(({ id, ch }) => void setLamp(id, ch, want));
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

  const onCount = LAMPS.filter(({ id, ch }) => live.online[id] === true && shown(chKey(id, ch)) === "ON").length;
  const toTurnOn = targets("ON").length;
  const toTurnOff = targets("OFF").length;
  const editingKey = editing ? chKey(editing.id, editing.ch) : "";

  const lamps = LAMPS.map((l) => {
    const key = chKey(l.id, l.ch);
    return { ...l, key, label: lampName(config?.[key]?.label, l.n), sched: live.sched[key] ?? config?.[key] };
  });

  const reachable = lamps.filter((l) => live.online[l.id] === true).length;
  const lost = lamps.length - reachable;
  const canAll = tab === "lampu" && connected && reachable > 0;

  let title = onCount > 0 ? `${onCount} lampu menyala` : lost > 0 ? "Tidak ada yang menyala" : "Semua lampu mati";
  let subtitle = [
    onCount > 0 && reachable > onCount ? (lost > 0 ? `${reachable - onCount} mati` : `${reachable - onCount} lampu lainnya mati`) : "",
    lost > 0 ? `${lost} tidak tersambung` : "",
  ].filter(Boolean).join(", ");
  subtitle = subtitle ? `${subtitle}.` : "Tekan saklar untuk menyalakan atau mematikan.";
  if (status === "offline") {
    title = "Tidak ada sambungan";
    subtitle = "Periksa internet HP.";
  } else if (!connected) {
    title = "Menyambungkan…";
    subtitle = "Sebentar, sedang menghubungi lampu.";
  }
  if (tab === "jadwal") {
    title = "Jadwal lampu";
    subtitle = now ? `Garis merah: sekarang jam ${jam(now.toTimeString().slice(0, 5))}.` : "Tekan lampu untuk mengubah jamnya.";
  }

  return (
    <>
      <Page
        title={title}
        subtitle={subtitle}
        jendela={
          tab === "lampu"
            ? lamps.map((l) => (!connected || live.online[l.id] !== true ? "putus" : shown(l.key) === "ON" ? "nyala" : "mati"))
            : undefined
        }
        action={
          canAll ? (
            <div className="all" role="group" aria-label="Semua lampu">
              <button className="btn primary" disabled={toTurnOn === 0} onClick={() => setAll("ON")}>
                Hidupkan semua
              </button>
              <button className="btn light" disabled={toTurnOff === 0} onClick={() => setAll("OFF")}>
                Matikan semua
              </button>
            </div>
          ) : null
        }
      >
        {configError && (
          <p className="notice">Nama dan jadwal lampu belum bisa dimuat. Lampu tetap bisa dinyalakan dan dimatikan.</p>
        )}

        {tab === "lampu" ? (
          <main>
            <div className="spots">
              {lamps.map(({ id, ch, n, key, label, sched }) => {
                const isOn = shown(key) === "ON";
                return (
                  <Spot
                    key={key}
                    label={label}
                    area={areaOf(label, n)}
                    on={isOn}
                    reachable={connected && live.online[id] === true}
                    connected={connected}
                    busy={key in wanted}
                    failed={!!failed[key]}
                    hours={sched?.en && sched.on !== sched.off ? `${jam(sched.on)}–${jam(sched.off)}` : ""}
                    onPress={() => setLamp(id, ch, isOn ? "OFF" : "ON")}
                  />
                );
              })}
            </div>
            <InstallHint />
          </main>
        ) : (
          <main className="narrow">
            <div className="axis" aria-hidden="true">
              {["12.00", "18.00", "00.00", "06.00", "12.00"].map((t, i) => (
                <span key={i} style={{ left: `${i * 25}%` }}>{t}</span>
              ))}
            </div>
            <ul className="hours">
              {lamps.map(({ id, ch, n, key, label, sched }) => {
                const active = !!sched?.en && sched.on !== sched.off;
                const outOfSync = !!config && connected && !schedEqual(live.sched[key], config[key]);
                return (
                  <li key={key}>
                    <button className="hour-row" onClick={() => setEditing({ id, ch })}>
                      <img src={`/art/${areaOf(label, n)}-${active ? "nyala" : "mati"}.webp`} alt="" width={48} height={48} />
                      <span className="hour-text">
                        <span className="hour-name">{label}</span>
                        <span>{active ? `${jam(sched!.on)} sampai ${jam(sched!.off)}` : "Tidak pakai jadwal"}</span>
                        {outOfSync && active && <span className="hour-warn">Belum masuk ke lampu. Ubah lalu simpan lagi.</span>}
                      </span>
                      <span className="hour-edit">Ubah</span>
                      <Track on={active ? sched!.on : undefined} off={active ? sched!.off : undefined} now={now} />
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
            <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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
