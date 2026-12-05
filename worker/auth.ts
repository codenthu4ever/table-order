import type { Env } from "./env";

export type Role = "kitchen" | "admin";

/**
 * Checks the PIN sent in the "X-Pin" header against the secret for that screen.
 * Returns an error response, or null when the PIN is correct.
 * If the secret has not been set, every request is refused.
 */
export async function requirePin(request: Request, env: Env, role: Role): Promise<Response | null> {
  const secret = role === "kitchen" ? env.KITCHEN_PIN : env.ADMIN_PIN;
  if (!secret) {
    const name = role === "kitchen" ? "KITCHEN_PIN" : "ADMIN_PIN";
    return Response.json({ error: `The ${role} PIN has not been set up. Add the ${name} secret.` }, { status: 503 });
  }
  const given = request.headers.get("X-Pin") ?? "";
  if (!given || !(await sameText(given, secret))) {
    return Response.json({ error: "Wrong PIN." }, { status: 401 });
  }
  return null;
}

/** Compares two strings in constant time by comparing their SHA-256 hashes. */
async function sameText(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  return crypto.subtle.timingSafeEqual(ha, hb);
}
