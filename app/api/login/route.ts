import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { createSessionToken, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";
import { bad, readJson } from "@/lib/auth";

// Rate limit sederhana per IP. Di Vercel ini per instance fungsi, cukup untuk
// memperlambat tebakan; bcrypt cost 12 juga menambah jeda per percobaan.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const attempts = new Map<string, { count: number; resetAt: number }>();

function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export async function POST(req: Request) {
  const ip = clientIp(req);
  const now = Date.now();
  const entry = attempts.get(ip);
  if (entry && entry.resetAt > now && entry.count >= MAX_ATTEMPTS) {
    const retry = Math.ceil((entry.resetAt - now) / 1000);
    return NextResponse.json(
      { ok: false, error: "too_many_attempts" },
      { status: 429, headers: { "Retry-After": String(retry) } },
    );
  }

  const body = await readJson(req);
  const password = typeof body?.password === "string" ? body.password : "";
  const hash = process.env.DASH_PASSWORD_HASH;
  if (!hash) return bad("server_not_configured", 500);

  const ok = password.length > 0 && (await bcrypt.compare(password, hash));
  if (!ok) {
    const e = entry && entry.resetAt > now ? entry : { count: 0, resetAt: now + WINDOW_MS };
    e.count += 1;
    attempts.set(ip, e);
    return bad("invalid_password", 401);
  }

  attempts.delete(ip);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await createSessionToken(), sessionCookieOptions);
  return res;
}
