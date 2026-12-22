import { NextResponse } from "next/server";
import { waitUntil } from "@vercel/functions";
import { bad, readJson, requireSession } from "@/lib/auth";
import { gasPost } from "@/lib/gas";
import { isValidTarget } from "@/lib/nodes";

const EVENTS = new Set(["toggle", "on", "off", "sync"]);

// Log dikirim di latar belakang; UI tidak menunggu GAS (1-3 detik).
export async function POST(req: Request) {
  const denied = await requireSession();
  if (denied) return denied;

  const b = await readJson(req);
  if (!b || !isValidTarget(b.device_id, b.ch)) return bad("invalid_target");
  const event = typeof b.event === "string" ? b.event : "";
  if (!EVENTS.has(event)) return bad("invalid_event");

  waitUntil(
    gasPost("log", {
      device_id: b.device_id,
      ch: b.ch,
      event,
      value: typeof b.value === "string" ? b.value.slice(0, 100) : "",
      source: "web",
    }).catch(() => undefined),
  );
  return NextResponse.json({ ok: true }, { status: 202 });
}
