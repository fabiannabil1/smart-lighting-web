import { NextResponse } from "next/server";
import { bad, requireSession } from "@/lib/auth";
import { gasGetConfig } from "@/lib/gas";
import { rowsToConfig } from "@/lib/nodes";

export const dynamic = "force-dynamic";

// ?fresh=1 melewati cache (dipakai tombol "Sinkron dari Sheet").
export async function GET(req: Request) {
  const denied = await requireSession();
  if (denied) return denied;

  const fresh = new URL(req.url).searchParams.get("fresh") === "1";
  try {
    const r = await gasGetConfig({ fresh });
    if (!r.ok || !Array.isArray(r.rows)) return bad(r.error || "gas_error", 502);
    return NextResponse.json(
      { ok: true, config: rowsToConfig(r.rows as unknown[][]) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return bad(`gas_unreachable: ${(e as Error).message}`, 502);
  }
}
