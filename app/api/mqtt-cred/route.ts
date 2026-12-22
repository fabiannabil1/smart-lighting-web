import { NextResponse } from "next/server";
import { bad, requireSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await requireSession();
  if (denied) return denied;

  const url = process.env.MQTT_WSS_URL;
  // User/pass boleh kosong untuk broker publik (mis. broker.hivemq.com).
  const username = process.env.MQTT_WEB_USER ?? "";
  const password = process.env.MQTT_WEB_PASS ?? "";
  // Topic root rahasia, sama dengan TOPIC_ROOT di firmware. Tidak ada default
  // supaya tidak jatuh ke topik yang mudah ditebak di broker publik.
  const topicRoot = (process.env.MQTT_TOPIC_ROOT ?? "").trim().replace(/\/+$/, "");
  if (!url || !topicRoot || /[#+]/.test(topicRoot)) return bad("server_not_configured", 500);

  return NextResponse.json(
    { ok: true, url, username, password, topicRoot },
    { headers: { "Cache-Control": "no-store" } },
  );
}
