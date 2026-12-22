// Proxy server-side ke Google Apps Script. Hanya dipakai di API routes.
import "server-only";

const TIMEOUT_MS = 15000;

export interface GasResult {
  ok: boolean;
  error?: string;
  [k: string]: unknown;
}

function env() {
  const url = process.env.GAS_URL;
  const secret = process.env.GAS_SECRET;
  if (!url || !secret) throw new Error("GAS_URL / GAS_SECRET belum di-set");
  return { url, secret };
}

async function parse(res: Response): Promise<GasResult> {
  const text = await res.text();
  try {
    return JSON.parse(text) as GasResult;
  } catch {
    // GAS mengembalikan HTML jika deploy salah atau script error
    return { ok: false, error: `gas_non_json_${res.status}` };
  }
}

export async function gasGetConfig(opts: { fresh?: boolean } = {}): Promise<GasResult> {
  const { url, secret } = env();
  const qs = new URLSearchParams({ action: "config", secret });
  if (opts.fresh) qs.set("nocache", "1");
  const res = await fetch(`${url}?${qs}`, {
    redirect: "follow",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    ...(opts.fresh ? { cache: "no-store" as const } : { next: { revalidate: 60 } }),
  });
  return parse(res);
}

export async function gasPost(action: string, body: Record<string, unknown>): Promise<GasResult> {
  const { url, secret } = env();
  // GAS membalas 302 ke googleusercontent; fetch mengikuti redirect dengan GET
  // dan mengambil hasil doPost yang sudah dijalankan.
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ ...body, action, secret }),
    redirect: "follow",
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return parse(res);
}
