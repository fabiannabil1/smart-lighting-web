import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE,
  SESSION_REFRESH_AFTER,
  createSessionToken,
  readSession,
  sessionCookieOptions,
} from "@/lib/session";

// Next.js 16: "middleware" sekarang bernama "proxy". Melindungi semua route
// kecuali /login dan /api/login.
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/login" || pathname === "/api/login") return NextResponse.next();

  const session = await readSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (session) {
    const res = NextResponse.next();
    // Sliding: perpanjang sesi selama masih dipakai.
    if (session.age > SESSION_REFRESH_AFTER) {
      res.cookies.set(SESSION_COOKIE, await createSessionToken(), sessionCookieOptions);
    }
    return res;
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest|sw.js|icons/|art/).*)"],
};
