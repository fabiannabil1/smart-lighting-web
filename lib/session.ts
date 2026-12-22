import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "sl_session";
// Sesi persisten: bertahan sampai logout. 400 hari = batas maksimum cookie di Chrome.
// Selama dipakai, proxy.ts memperbarui cookie (sliding) sehingga tidak pernah habis.
export const SESSION_MAX_AGE = 60 * 60 * 24 * 400;
export const SESSION_REFRESH_AFTER = 60 * 60 * 24 * 7;

function key(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET belum di-set atau kurang dari 32 karakter");
  }
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(): Promise<string> {
  return new SignJWT({ sub: "dashboard" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(key());
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  return (await readSession(token)) !== null;
}

/** Umur token dalam detik, atau null bila tidak valid. */
export async function readSession(token: string | undefined): Promise<{ age: number } | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    const age = payload.iat ? Math.floor(Date.now() / 1000) - payload.iat : 0;
    return { age };
  } catch {
    return null;
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  // lax: link/PWA yang membuka dari luar tetap membawa cookie (strict memaksa login ulang).
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_MAX_AGE,
};
