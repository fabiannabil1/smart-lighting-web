export type Waktu = "pagi" | "siang" | "sore" | "malam";
export type Jendela = "nyala" | "mati" | "putus";

const WARNA: Record<Waktu, { wall: string; shade: string; trim: string; roof: string; ridge: string; dark: string }> = {
  pagi: { wall: "#fff4dc", shade: "#ecd9b4", trim: "#ffffff", roof: "#c9523a", ridge: "#a33f2b", dark: "#46698f" },
  siang: { wall: "#fff8e8", shade: "#ead9b8", trim: "#ffffff", roof: "#cf5a40", ridge: "#a8432e", dark: "#46698f" },
  sore: { wall: "#ffd9a8", shade: "#e8ae78", trim: "#fff0d6", roof: "#b8432f", ridge: "#8f3021", dark: "#4a3f66" },
  malam: { wall: "#45619a", shade: "#36507f", trim: "#7f9acb", roof: "#8a3d3c", ridge: "#6b2e33", dark: "#16244a" },
};

// Dari atas ke bawah: lantai 3, 2, 1. `lampu` = nomor lampu di tiap jendela, kiri ke kanan.
// Lampu 3 (gudang) dan 4 (teras) memang ada di lantai 3; sisanya urut nomor.
const LANTAI = [
  { lampu: [3, 4], jarak: 44, y: 38, h: 30 },
  { lampu: [1, 2, 5, 6, 7, 8], jarak: 50, y: 93, h: 33 },
  { lampu: [9, 10, 11, 12, 13, 14], jarak: 50, y: 141, h: 35 },
];
const TENGAH = 179;
const JENDELA = LANTAI.flatMap(({ lampu, jarak, y, h }) =>
  lampu.map((n, i) => ({ n, x: TENGAH + (i - (lampu.length - 1) / 2) * jarak - 11, y, h })),
);

/** Rumah kos tiga lantai: satu jendela untuk satu lampu. `jendela` urut nomor lampu. */
export default function House({ jendela, waktu }: { jendela: Jendela[]; waktu: Waktu }) {
  const c = WARNA[waktu];
  return (
    <svg className="house" viewBox="0 0 358 176" aria-hidden="true">
      <defs>
        <radialGradient id="sinar">
          <stop offset="0" stopColor="#ffd76a" stopOpacity="0.85" />
          <stop offset="1" stopColor="#ffd76a" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* Atap lantai 2 */}
      <path d="M8 82 36 50H322L350 82Z" fill={c.roof} />
      <path d="M17.6 71H340.4M27.2 60H330.8" stroke={c.ridge} strokeWidth="2" fill="none" />
      <rect x="32" y="46" width="294" height="6" rx="3" fill={c.ridge} />
      {/* Lantai 3 */}
      <rect x="125" y="26" width="108" height="56" fill={c.wall} />
      <rect x="125" y="26" width="108" height="5" fill={c.shade} />
      <rect x="120" y="74" width="118" height="5" rx="1" fill={c.trim} />
      <path d="M111 27 130 6H228L247 27Z" fill={c.roof} />
      <path d="M120 17H238" stroke={c.ridge} strokeWidth="2" fill="none" />
      <rect x="126" y="2" width="106" height="6" rx="3" fill={c.ridge} />
      {/* Lantai 1 dan 2 */}
      <rect x="22" y="82" width="314" height="94" fill={c.wall} />
      <rect x="22" y="82" width="314" height="5" fill={c.shade} />
      <rect x="16" y="126" width="326" height="6" fill={c.trim} />
      <rect x="22" y="132" width="314" height="5" fill={c.shade} />
      {JENDELA.map(({ n, x, y, h }) => {
        const j = jendela[n - 1];
        return (
          <g key={n}>
            {j === "nyala" && <ellipse cx={x + 11} cy={y + 14} rx="27" ry="26" fill="url(#sinar)" />}
            <rect x={x - 2.5} y={y - 2.5} width="27" height={h + 2.5} rx="2" fill={c.trim} />
            <rect x={x} y={y} width="22" height={h} fill={j === "nyala" ? "#ffc83d" : j === "putus" ? "#b98f52" : c.dark} />
            {j === "nyala" && <circle cx={x + 11} cy={y + 7} r="3.5" fill="#fffbe0" />}
            {j === "putus" ? (
              <path d={`M${x} ${y + 7}h22M${x} ${y + 14}h22M${x} ${y + 21}h22M${x} ${y + 28}h22`} stroke="#8a6532" strokeWidth="1.5" />
            ) : (
              <path d={`M${x + 11} ${y + 13}V${y + h}M${x} ${y + 13}h22`} stroke={c.trim} strokeWidth="1.5" />
            )}
          </g>
        );
      })}
      <path d={Array.from({ length: 53 }, (_, i) => `M${23 + i * 6} 115V126`).join("")} stroke={c.trim} strokeWidth="1.6" />
      <rect x="20" y="113" width="318" height="3" rx="1.5" fill={c.trim} />
    </svg>
  );
}
