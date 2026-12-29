const menit = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
/** Letak jam pada garis siang-ke-siang (12.00 sampai 12.00), supaya malam tidak terpotong. */
const posisi = (m: number) => (((m - 720 + 1440) % 1440) / 1440) * 100;

/** Garis waktu satu hari: kuning = lampu menyala, garis merah = sekarang. */
export default function Track({ on, off, now }: { on?: string; off?: string; now?: Date | null }) {
  const parts: { left: number; width: number }[] = [];
  if (on && off && on !== off) {
    const left = posisi(menit(on));
    const width = (((menit(off) - menit(on) + 1440) % 1440) / 1440) * 100;
    parts.push({ left, width: Math.min(width, 100 - left) });
    // Jadwal yang melewati jam 12 siang berlanjut di ujung kiri.
    if (left + width > 100) parts.push({ left: 0, width: left + width - 100 });
  }
  return (
    <span className="track" aria-hidden="true">
      {parts.map((p) => (
        <span key={p.left} className="track-on" style={{ left: `${p.left}%`, width: `${p.width}%` }} />
      ))}
      {now && <span className="track-now" style={{ left: `${posisi(now.getHours() * 60 + now.getMinutes())}%` }} />}
    </span>
  );
}
