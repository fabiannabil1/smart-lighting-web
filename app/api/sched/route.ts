import { NextResponse } from "next/server";
import { waitUntil } from "@vercel/functions";
import { bad, readJson, requireSession } from "@/lib/auth";
import { gasPost } from "@/lib/gas";
import { isValidSched, isValidTarget } from "@/lib/nodes";

export async function POST(req: Request) {
  const denied = await requireSession();
  if (denied) return denied;

  const b = await readJson(req);
  if (!b || !isValidTarget(b.device_id, b.ch)) return bad("invalid_target");
  const sched = { en: b.en, on: b.on, off: b.off };
  if (!isValidSched(sched)) return bad("invalid_sched");

  try {
    const r = await gasPost("updateSched", { device_id: b.device_id, ch: b.ch, ...sched, by: "web" });
    if (!r.ok) return bad(r.error || "gas_error", 502);
  } catch (e) {
    return bad(`gas_unreachable: ${(e as Error).message}`, 502);
  }

  waitUntil(
    gasPost("log", {
      device_id: b.device_id,
      ch: b.ch,
      event: "sched",
      value: sched.en ? `${sched.on}-${sched.off}` : "disabled",
      source: "web",
    }).catch(() => undefined),
  );
  return NextResponse.json({ ok: true });
}
