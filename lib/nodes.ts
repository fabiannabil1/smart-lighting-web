// Data dan aturan bersama untuk 7 node × 2 channel (dipakai server dan client).

export const NODE_IDS = ["node01", "node02", "node03", "node04", "node05", "node06", "node07"] as const;
export const CHANNELS = [1, 2] as const;

export type NodeId = (typeof NODE_IDS)[number];
export type Ch = (typeof CHANNELS)[number];
export type RelayState = "ON" | "OFF";

export interface Sched {
  en: boolean;
  on: string; // "HH:MM"
  off: string;
}

export interface ChannelConfig extends Sched {
  label: string;
}

export interface NodeInfo {
  ip?: string;
  rssi?: number;
  t_ok?: boolean;
  up?: number;
  heap?: number;
}

export const RE_DEVICE = /^node0[1-7]$/;
export const RE_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const chKey = (id: string, ch: number) => `${id}/ch${ch}`;

/** Topik relatif terhadap topic root; useMqtt menambahkan root-nya. */
export const topics = {
  set: (id: string, ch: number) => `${id}/ch${ch}/set`,
  state: (id: string, ch: number) => `${id}/ch${ch}/state`,
  sched: (id: string, ch: number) => `${id}/ch${ch}/sched`,
  status: (id: string) => `${id}/status`,
  info: (id: string) => `${id}/info`,
  webSubscriptions: ["+/+/state", "+/+/sched", "+/status", "+/info"],
};

export function isValidTarget(id: unknown, ch: unknown): id is NodeId {
  return typeof id === "string" && RE_DEVICE.test(id) && (ch === 1 || ch === 2);
}

export function isValidSched(s: unknown): s is Sched {
  if (!s || typeof s !== "object") return false;
  const o = s as Record<string, unknown>;
  return (
    typeof o.en === "boolean" &&
    typeof o.on === "string" &&
    typeof o.off === "string" &&
    RE_TIME.test(o.on) &&
    RE_TIME.test(o.off)
  );
}

export function schedEqual(a?: Sched, b?: Sched): boolean {
  if (!a || !b) return false;
  return a.en === b.en && a.on === b.on && a.off === b.off;
}

export function schedPayload(s: Sched): string {
  return JSON.stringify({ en: s.en, on: s.on, off: s.off });
}

/** Ubah baris GAS `[id, ch, label, en, on, off]` menjadi map per channel. */
export function rowsToConfig(rows: unknown[][]): Record<string, ChannelConfig> {
  const out: Record<string, ChannelConfig> = {};
  for (const r of rows) {
    const [id, ch, label, en, on, off] = r as [string, number, string, boolean, string, string];
    if (!isValidTarget(id, Number(ch))) continue;
    out[chKey(id, Number(ch))] = {
      label: String(label || `${id} CH${ch}`),
      en: en === true,
      on: String(on),
      off: String(off),
    };
  }
  return out;
}
