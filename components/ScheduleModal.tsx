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
          Label
        </label>
        <input id="label" value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} />

        <label className="check">
          <input type="checkbox" checked={en} onChange={(e) => setEn(e.target.checked)} />
          Jadwal aktif
        </label>

        <div className="times">
          <div>
            <label className="field-label" htmlFor="on">
              Nyala
            </label>
            <input id="on" type="time" value={on} disabled={!en} onChange={(e) => setOn(e.target.value)} required />
          </div>
          <div>
            <label className="field-label" htmlFor="off">
              Mati
            </label>
            <input id="off" type="time" value={off} disabled={!en} onChange={(e) => setOff(e.target.value)} required />
          </div>
        </div>

        {crossesMidnight && <p className="muted small">Melewati tengah malam: mati keesokan harinya.</p>}
        {sameTime && <p className="error small">Jam nyala dan mati sama, jadwal dianggap nonaktif.</p>}
        {blockedSched && <p className="error small">Node offline atau broker terputus. Jadwal belum bisa dikirim.</p>}
        {labelDirty && !canSaveLabel && <p className="error small">Sheet tidak tersedia, label belum bisa disimpan.</p>}
        <p className="muted small">
          Perintah manual tetap berlaku sampai batas jadwal berikutnya.
        </p>

        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="btn primary" disabled={!canSubmit}>
            {busy ? "Menyimpan…" : "Simpan"}
          </button>
        </div>
      </form>
    </div>
  );
}
