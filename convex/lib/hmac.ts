const encoder = new TextEncoder();

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

/**
 * Constant-time string comparison to avoid timing side-channels on HMAC tags.
 */
export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Compute HMAC-SHA256 hex digest over `${timestamp}.${payload}`.
 */
export async function signPayload(
  secret: string,
  timestamp: string,
  payload: string
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`${timestamp}.${payload}`)
  );
  return `sha256=${toHex(sig)}`;
}

export interface VerifyResult {
  ok: boolean;
  reason?: string;
}

/**
 * Verify an inbound HMAC-SHA256 webhook signature and enforce a replay window.
 */
export async function verifySignedPayload(params: {
  secret: string;
  timestamp: string | null;
  signature: string | null;
  payload: string;
  nowMs?: number;
  maxAgeSeconds?: number;
}): Promise<VerifyResult> {
  const {
    secret,
    timestamp,
    signature,
    payload,
    nowMs = Date.now(),
    maxAgeSeconds = 300,
  } = params;

  if (!secret) {
    return { ok: false, reason: "Webhook secret is not configured" };
  }
  if (!timestamp || !signature) {
    return { ok: false, reason: "Missing signature or timestamp header" };
  }

  const tsSeconds = Number(timestamp);
  if (!Number.isFinite(tsSeconds)) {
    return { ok: false, reason: "Invalid timestamp format" };
  }

  const skew = Math.abs(Math.floor(nowMs / 1000) - tsSeconds);
  if (skew > maxAgeSeconds) {
    return { ok: false, reason: "Timestamp outside replay window" };
  }

  const expected = await signPayload(secret, timestamp, payload);
  if (!timingSafeEqualHex(expected, signature.trim())) {
    return { ok: false, reason: "Invalid HMAC signature" };
  }

  return { ok: true };
}
