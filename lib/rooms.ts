// Tampilan lampu kos: nomor urut, nama yang enak dibaca, dan gambar areanya.
import { CHANNELS, NODE_IDS } from "./nodes";

export const LAMPS = NODE_IDS.flatMap((id, i) => CHANNELS.map((ch) => ({ id, ch, n: i * CHANNELS.length + ch })));

/** Nama bawaan sheet ("node01 CH1") bukan nama untuk manusia. */
export function isDefaultLabel(label: string | undefined) {
  return !label || /^node\s*\d+\s*(\/|-)?\s*ch\s*\d$/i.test(label.trim());
}

/** Nama awal untuk lampu yang letaknya sudah pasti. Nama yang disimpan lewat "Ubah" tetap menang. */
const NAMES: Record<number, string> = { 3: "Lantai 3 Gudang", 4: "Lantai 3 Teras" };

export const lampName = (label: string | undefined, n: number) =>
  isDefaultLabel(label) ? (NAMES[n] ?? `Lampu ${n}`) : label!;

export type Area = "selasar" | "balkon" | "tangga" | "teras" | "parkir" | "gerbang" | "jemuran" | "taman" | "gudang" | "teras-atas";

// Urutan penting: kata yang lebih khusus dicek lebih dulu.
const WORDS: [RegExp, Area][] = [
  [/gudang/i, "gudang"],
  [/tangga/i, "tangga"],
  [/jemur|rooftop|\batap\b|\bdak\b/i, "jemuran"],
  [/parkir|garasi|motor|mobil|carport/i, "parkir"],
  [/gerbang|pagar|jalan|masuk/i, "gerbang"],
  [/taman|kebun|halaman|samping|belakang|sumur/i, "taman"],
  [/balkon/i, "balkon"],
  [/(lantai|lt)\.?\s*[2-9].*teras|teras.*(lantai|lt)\.?\s*[2-9]/i, "teras-atas"],
  [/teras|depan/i, "teras"],
  [/selasar|lorong|koridor/i, "selasar"],
];
const ORDER: Area[] = ["teras", "gerbang", "parkir", "selasar", "tangga", "balkon", "taman", "jemuran"];

export function areaOf(label: string, n: number): Area {
  const hit = WORDS.find(([re]) => re.test(label))?.[1];
  if (hit) return hit;
  if (/\b(lantai|lt)\b/i.test(label)) return n % 2 ? "selasar" : "balkon";
  return ORDER[(n - 1) % ORDER.length];
}

/** "18:00" -> "18.00", penulisan jam bahasa Indonesia. */
export const jam = (t: string) => t.replace(":", ".");
