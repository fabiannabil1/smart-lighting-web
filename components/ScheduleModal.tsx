"use client";

import { useEffect, useState } from "react";
import { jam } from "@/lib/rooms";
import Track from "./Track";
import { RE_TIME, schedEqual, type ChannelConfig, type Sched } from "@/lib/nodes";

export interface ModalResult extends Sched {
  label: string;
}

interface Props {
  title: string;
  initial: ModalResult;
  sheet?: ChannelConfig;
  canSaveSched: boolean;
  canSaveLabel: boolean;
  onClose: () => void;
  onSave: (r: ModalResult) => Promise<void>;
}

/** Geser jam per 15 menit, dibulatkan ke kelipatan 15, berputar di tengah malam. */
function shift(t: string, dir: 1 | -1) {
  const [h, m] = t.split(":").map(Number);
  const q = (h * 60 + m) / 15;
  const next = ((dir === 1 ? Math.floor(q) + 1 : Math.ceil(q) - 1) * 15 + 1440) % 1440;
  return `${String(Math.floor(next / 60)).padStart(2, "0")}:${String(next % 60).padStart(2, "0")}`;
}

const two = (n: number) => String(n).padStart(2, "0");
const HOURS = Array.from({ length: 24 }, (_, i) => two(i));
const MINUTES = Array.from({ length: 60 }, (_, i) => two(i));

// Pilihan jam sendiri, bukan input type="time", supaya selalu format 24 jam di semua HP.
function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [h, m] = value.split(":");
  return (
    <div role="group" aria-label={label}>
      <p className="field-label">{label}</p>
      <div className="stepper">
        <button type="button" aria-label={`${label}, mundur 15 menit`} onClick={() => onChange(shift(value, -1))}>
          −
        </button>
        <div className="clock">
          <select aria-label="Jam" value={h} onChange={(e) => onChange(`${e.target.value}:${m}`)}>
            {HOURS.map((x) => <option key={x}>{x}</option>)}
          </select>
          <span aria-hidden="true">.</span>
          <select aria-label="Menit" value={m} onChange={(e) => onChange(`${h}:${e.target.value}`)}>
            {MINUTES.map((x) => <option key={x}>{x}</option>)}
          </select>
        </div>
        <button type="button" aria-label={`${label}, maju 15 menit`} onClick={() => onChange(shift(value, 1))}>
          +
        </button>
      </div>
    </div>
  );
}

export default function ScheduleModal({ title, initial, sheet, canSaveSched, canSaveLabel, onClose, onSave }: Props) {
  const [label, setLabel] = useState(initial.label);
  const [en, setEn] = useState(initial.en);
  const [on, setOn] = useState(RE_TIME.test(initial.on) ? initial.on : "18:00");
  const [off, setOff] = useState(RE_TIME.test(initial.off) ? initial.off : "05:00");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Halaman di belakang lembar tidak ikut tergulir (Safari iPhone).
  useEffect(() => {
    document.documentElement.classList.add("locked");
    return () => document.documentElement.classList.remove("locked");
  }, []);

  const sched: Sched = { en, on, off };
  const sameTime = en && on === off;
  const timesValid = RE_TIME.test(on) && RE_TIME.test(off);
  const schedDirty = !schedEqual(sched, initial) || (!!sheet && !schedEqual(sched, sheet));
  const labelDirty = label.trim() !== initial.label;
  const labelValid = label.trim().length > 0 && label.trim().length <= 40;

  const blockedSched = schedDirty && !canSaveSched;
  const blockedLabel = labelDirty && (!canSaveLabel || !labelValid);
  const canSubmit = (schedDirty || labelDirty) && timesValid && !sameTime && !blockedSched && !blockedLabel && !busy;

  const crossesMidnight = en && on > off;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    try {
      await onSave({ label: label.trim(), en, on, off });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <h3 id="modal-title">{title}</h3>

        <label className="field-label" htmlFor="label">
          Nama lampu
        </label>
        <input id="label" value={label} maxLength={40} autoComplete="off" enterKeyHint="done" placeholder="Contoh: Lantai 2 tangga" onChange={(e) => setLabel(e.target.value)} />

        <p className="field-label">Jadwal otomatis</p>
        <div className="choice" role="radiogroup" aria-label="Jadwal otomatis">
          <button type="button" role="radio" aria-checked={en} className={en ? "selected" : ""} onClick={() => setEn(true)}>
            Pakai jadwal
          </button>
          <button type="button" role="radio" aria-checked={!en} className={!en ? "selected" : ""} onClick={() => setEn(false)}>
            Tidak pakai
          </button>
        </div>

        {en && (
          <div className="times">
            <TimeField label="Jam menyala" value={on} onChange={setOn} />
            <TimeField label="Jam mati" value={off} onChange={setOff} />
            <Track on={on} off={off} />
          </div>
        )}

        {en && timesValid && !sameTime && (
          <p className="explain">
            Setiap hari lampu menyala jam <b>{jam(on)}</b> dan mati jam <b>{jam(off)}</b>
            {crossesMidnight ? " besoknya" : ""}.
          </p>
        )}
        {!en && <p className="explain">Lampu hanya menyala dan mati kalau tombolnya ditekan.</p>}
        {sameTime && <p className="error">Jam menyala dan jam mati tidak boleh sama.</p>}
        {blockedSched && <p className="error">Lampu sedang tidak terhubung, jadwal belum bisa disimpan.</p>}
        {labelDirty && !canSaveLabel && <p className="error">Nama lampu belum bisa disimpan saat ini.</p>}
        {labelDirty && canSaveLabel && !labelValid && <p className="error">Nama lampu tidak boleh kosong.</p>}

        <div className="modal-actions">
          <button type="submit" className="btn primary" disabled={!canSubmit}>
            {busy ? "Menyimpan…" : "Simpan"}
          </button>
          <button type="button" className="btn plain" onClick={onClose}>
            Batal
          </button>
        </div>
      </form>
    </div>
  );
}
