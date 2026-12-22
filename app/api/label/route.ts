import { NextResponse } from "next/server";
import { bad, readJson, requireSession } from "@/lib/auth";
import { gasPost } from "@/lib/gas";
import { isValidTarget } from "@/lib/nodes";

export async function POST(req: Request) {
  const denied = await requireSession();
  if (denied) return denied;

  const b = await readJson(req);
  if (!b || !isValidTarget(b.device_id, b.ch)) return bad("invalid_target");
  const label = typeof b.label === "string" ? b.label.trim() : "";
  if (!label || label.length > 40) return bad("invalid_label");

  try {
    const r = await gasPost("updateLabel", { device_id: b.device_id, ch: b.ch, label, by: "web" });
    if (!r.ok) return bad(r.error || "gas_error", 502);
  } catch (e) {
    return bad(`gas_unreachable: ${(e as Error).message}`, 502);
  }
  return NextResponse.json({ ok: true });
}
