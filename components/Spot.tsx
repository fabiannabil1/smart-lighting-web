import type { Area } from "@/lib/rooms";

interface Props {
  label: string;
  area: Area;
  on: boolean;
  reachable: boolean;
  connected: boolean;
  busy: boolean;
  failed: boolean;
  hours: string;
  onPress: () => void;
}

/** Satu lampu = satu baris yang bisa ditekan, dengan saklar di kanan. Kerai turun: tidak tersambung. */
export default function Spot({ label, area, on, reachable, connected, busy, failed, hours, onPress }: Props) {
  let text = on ? "Menyala" : "Mati";
  if (!connected) text = "Menunggu…";
  else if (!reachable) text = "Tidak tersambung";
  else if (busy) text = on ? "Mematikan…" : "Menyalakan…";
  else if (failed) text = "Gagal, tekan lagi";

  const lit = on && reachable;
  return (
    <button
      className={`spot ${lit ? "lit" : ""} ${reachable ? "open" : ""} ${busy ? "busy" : ""} ${failed && reachable ? "failed" : ""}`}
      aria-pressed={lit}
      aria-label={`${label}: ${text}`}
      disabled={!reachable || busy}
      onClick={onPress}
    >
      <span className="view" aria-hidden="true">
        <img src={`/art/${area}-mati.webp`} alt="" width={480} height={560} />
        <img className="light" src={`/art/${area}-nyala.webp`} alt="" width={480} height={560} />
        <span className="blind" />
      </span>
      <span className="spot-body">
        <span className="spot-name">{label}</span>
        <span className="spot-state">{text}</span>
        {hours && <span className="spot-hours">Jam {hours}</span>}
      </span>
      <span className="rocker" aria-hidden="true">
        <span />
      </span>
    </button>
  );
}
