"use client";

import { useEffect, useState } from "react";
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

export default function ScheduleModal({ title, initial, sheet, canSaveSched, canSaveLabel, onClose, onSave }: Props) {
  const [label, setLabel] = useState(initial.label);
  const [en, setEn] = useState(initial.en);
  const [on, setOn] = useState(initial.on);
  const [off, setOff] = useState(initial.off);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const sched: Sched = { en, on, off };
  const timesValid = RE_TIME.test(on) && RE_TIME.test(off);
  const schedDirty = !schedEqual(sched, initial) || (!!sheet && !schedEqual(sched, sheet));
  const labelDirty = label.trim() !== initial.label;
  const labelValid = label.trim().length > 0 && label.trim().length <= 40;

  const blockedSched = schedDirty && !canSaveSched;
  const blockedLabel = labelDirty && (!canSaveLabel || !labelValid);
  const canSubmit = (schedDirty || labelDirty) && timesValid && !blockedSched && !blockedLabel && !busy;

  const crossesMidnight = en && on > off;
  const sameTime = en && on === off;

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
        <input id="label" value={label} maxLength={40} placeholder="Contoh: Teras depan" onChange={(e) => setLabel(e.target.value)} />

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
            <div>
              <label className="field-label" htmlFor="on">
                Jam menyala
              </label>
              <input id="on" type="time" value={on} onChange={(e) => setOn(e.target.value)} required />
            </div>
            <div>
              <label className="field-label" htmlFor="off">
                Jam mati
              </label>
              <input id="off" type="time" value={off} onChange={(e) => setOff(e.target.value)} required />
            </div>
          </div>
        )}

        {en && timesValid && !sameTime && (
          <p className="explain">
            Setiap hari lampu menyala jam <b>{on}</b> dan mati jam <b>{off}</b>
            {crossesMidnight ? " keesokan paginya" : ""}.
          </p>
        )}
        {!en && <p className="explain">Lampu hanya menyala dan mati kalau tombolnya ditekan.</p>}
        {sameTime && <p className="error">Jam menyala dan jam mati tidak boleh sama.</p>}
        {blockedSched && <p className="error">Lampu sedang tidak terhubung, jadwal belum bisa disimpan.</p>}
        {labelDirty && !canSaveLabel && <p className="error">Nama lampu belum bisa disimpan saat ini.</p>}
        {labelDirty && canSaveLabel && !labelValid && <p className="error">Nama lampu tidak boleh kosong.</p>}

        <div className="modal-actions">
          <button type="submit" className="btn big primary" disabled={!canSubmit}>
            {busy ? "Menyimpan…" : "Simpan"}
          </button>
          <button type="button" className="btn big" onClick={onClose}>
            Batal
          </button>
        </div>
      </form>
    </div>
  );
}
